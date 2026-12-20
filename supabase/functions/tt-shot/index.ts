// Time Tracker screenshot upload (CRM page widget and the desktop app call this).
// 1) checks the caller's CRM sign-in and that time tracking is turned on for them (tt_api 'state' with their own token),
// 2) sends the JPEG to Daniel's Google Drive through his Apps Script web app (tracker/drive-uploader.gs; URL in tracker.tt_conf
//    'drive_hook', read with tt_conf_svc). Until that is set up, or if Drive fails, the picture goes to the private storage bucket
//    "tracker" (file storage, not the database) so nothing is lost,
// 3) records it in tracker.tt_shots (tt_shot_svc, service role only): path gdrive:<file id> or sb:<storage path>.
// Demo pictures (test data) need the shared key (tt_conf shot_key) instead of a sign-in.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SB = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
let CONF: Record<string, string> | null = null, CONF_AT = 0;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const safe = (s: string) => String(s || "").replace(/[^\w .&()-]+/g, "").trim().slice(0, 60) || "user";
function pacific(d: Date) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour === "24" ? "00" : p.hour}-${p.minute}`;
}
async function rpc(fn: string, body: unknown, auth: string, apikey: string) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey, Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && (j.message || j.error)) || `HTTP ${r.status}`);
  return j;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return J({ ok: false, error: "POST only" }, 405);
  if (!CONF || Date.now() - CONF_AT > 300_000) { try { CONF = await rpc("tt_conf_svc", {}, "Bearer " + SRK, SRK); CONF_AT = Date.now(); } catch { /* keep last */ } }
  const HOOK = (CONF && CONF.drive_hook) || "", KEY = (CONF && CONF.shot_key) || "";
  let b: any;
  try { b = await req.json(); } catch { return J({ ok: false, error: "Bad request" }, 400); }
  let data = String(b.data || "").replace(/^data:image\/\w+;base64,/, "");
  // demo pictures can be fetched from this repo instead of sent (needs the shared key)
  if (!data && b.demo_url && KEY && b.k === KEY && String(b.demo_url).startsWith("https://raw.githubusercontent.com/dmytrotsepelev-tech/moving-crm/")) {
    const r = await fetch(String(b.demo_url)); if (r.ok) { const u = new Uint8Array(await r.arrayBuffer()); let bin = ""; for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode(...u.subarray(i, i + 0x8000)); data = btoa(bin); }
  }
  if (!data || data.length > 4_500_000 || !/^[A-Za-z0-9+/=]+$/.test(data.slice(0, 200))) return J({ ok: false, error: "Bad picture" }, 400);

  let email = "", name = "";
  if (b.demo_email) {
    if (!KEY || b.k !== KEY) return J({ ok: false, error: "not allowed" }, 401);
    email = String(b.demo_email).toLowerCase(); name = String(b.demo_name || "Demo user");
  } else {
    const auth = req.headers.get("authorization") || "";
    if (!/^Bearer\s+\S+/.test(auth)) return J({ ok: false, error: "Please sign in" }, 401);
    try {
      const st = await rpc("tt_api", { op: "state", p: { source: b.source || "web" } }, auth, req.headers.get("apikey") || ANON);
      if (!st || !st.tracked) return J({ ok: false, error: "Time tracking is not turned on for you." }, 403);
      email = st.email; name = st.name || st.email;
    } catch (e) { return J({ ok: false, error: String((e as Error).message || e) }, 401); }
  }

  const taken = b.taken_at ? new Date(b.taken_at) : new Date();
  if (isNaN(taken.getTime()) || Math.abs(Date.now() - taken.getTime()) > 3 * 86400_000) return J({ ok: false, error: "Bad time" }, 400);
  const mon = safe(b.monitor || "A").slice(0, 10);
  const fname = `${safe(name)} ${pacific(taken)} ${mon}.jpg`;

  let path = "";
  if (HOOK) {
    try {
      const h = await fetch(HOOK, { method: "POST", headers: { "Content-Type": "application/json" }, redirect: "follow",
        body: JSON.stringify({ key: KEY, name: fname, person: safe(name), month: pacific(taken).slice(0, 7), data }) });
      const j = JSON.parse(await h.text());
      if (j && j.ok && j.id) path = "gdrive:" + j.id;
    } catch { /* falls back to storage */ }
  }
  if (!path) {
    const bin = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const sp = `${email.replace(/[^\w.@-]/g, "_")}/${pacific(taken).slice(0, 10)}/${fname.replace(/[^\w .&()-]/g, "_")}`;
    const up = await fetch(`${SB}/storage/v1/object/tracker/${encodeURIComponent(sp).replace(/%2F/g, "/")}`, { method: "POST",
      headers: { apikey: SRK, Authorization: "Bearer " + SRK, "Content-Type": "image/jpeg", "x-upsert": "true" }, body: bin });
    if (!up.ok) return J({ ok: false, error: "Could not save the picture", detail: (await up.text()).slice(0, 200) }, 502);
    path = "sb:" + sp;
  }
  const id = path;

  try {
    await rpc("tt_shot_svc", { p: { email, taken_at: taken.toISOString(), path, monitor: mon, title: String(b.title || "").slice(0, 200),
      source: b.demo_email ? "demo" : String(b.source || "web").slice(0, 10), activity: b.activity ?? null } }, "Bearer " + SRK, SRK);
  } catch (e) { return J({ ok: false, error: "Saved to Drive but not recorded: " + (e as Error).message, id }, 500); }
  return J({ ok: true, id, name: fname });
});
