// Tahometer history import (thread "Tahometer time tracking in the CRM", Dec 20 2026).
// The import page script (tools/tahometer-import.js), run in Daniel's signed-in Tahometer tab, sends one person-day of Tahometer
// activity at a time. This function:
//  1) turns each 10-minute Tahometer record into a tracker.tt_slots row (source "tahometer"): tracked minutes, and keyboard /
//     mouse / active minutes from Tahometer's per-minute counts,
//  2) copies each screenshot (every monitor) from Tahometer's own S3 host into the PRIVATE storage bucket "tracker"
//     (tahometer/<email>/<day>/...), never anywhere public,
//  3) records the screenshots in tracker.tt_shots (ext_id = Tahometer id + monitor, so re-running is safe) and the day in tt_import_days.
// Needs the import key (tracker.tt_conf import_key). Read-only towards Tahometer.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SB = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const S3 = /^https:\/\/tahometer\.s3\.us-east-1\.amazonaws\.com\/\d{4}\/\d{2}\/\d{2}\/\d{2}\/\d{2}_\d+_[0-9a-f]+_\d+_(tb|screen)\.gif$/;
let KEY = "", KEY_AT = 0;
async function rpc(fn: string, body: unknown) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SRK, Authorization: "Bearer " + SRK, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && (j.message || j.error)) || `HTTP ${r.status}`);
  return j;
}
const pt = (iso: string) => {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const p = Object.fromEntries(f.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour === "24" ? "00" : p.hour}-${p.minute}` };
};
async function exists(path: string) {
  const r = await fetch(`${SB}/storage/v1/object/authenticated/tracker/${path}`, { method: "HEAD", headers: { apikey: SRK, Authorization: "Bearer " + SRK } });
  return r.status === 200;
}
async function copy(url: string, path: string, overwrite = false) {
  if (!S3.test(url)) throw new Error("not a Tahometer picture");
  if (!overwrite && await exists(path)) return "had";
  let buf: Uint8Array | null = null, last = "";
  for (let t = 0; t < 3 && !buf; t++) {
    try { const g = await fetch(url); if (!g.ok) { last = "Tahometer " + g.status; if (g.status === 403 || g.status === 404) break; } else buf = new Uint8Array(await g.arrayBuffer()); }
    catch (e) { last = (e as Error).message; }
    if (!buf) await new Promise((r) => setTimeout(r, 800 * (t + 1)));
  }
  if (!buf) throw new Error(last || "Tahometer fetch failed");
  const png = buf[0] === 0x89 && buf[1] === 0x50, jpg = buf[0] === 0xff && buf[1] === 0xd8; // Tahometer serves PNG data under .gif names
  if (!png && !jpg) throw new Error("not a PNG/JPEG picture");
  const up = await fetch(`${SB}/storage/v1/object/tracker/${path}`, { method: "POST",
    headers: { apikey: SRK, Authorization: "Bearer " + SRK, "Content-Type": png ? "image/png" : "image/jpeg", "x-upsert": "true" }, body: buf });
  if (!up.ok) throw new Error("storage " + up.status + " " + (await up.text()).slice(0, 120));
  return "copied";
}
async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return J({ ok: false, error: "POST only" }, 405);
  let b: any; try { b = await req.json(); } catch { return J({ ok: false, error: "bad json" }, 400); }
  if (!KEY || Date.now() - KEY_AT > 300_000) { try { const c = await rpc("tt_conf_svc", {}); KEY = c.import_key || ""; KEY_AT = Date.now(); } catch { /* keep */ } }
  if (!KEY || b.k !== KEY) return J({ ok: false, error: "not allowed" }, 401);
  const k = b.k;
  try {
    if (b.kind === "people") return J(await rpc("tt_import", { k, kind: "people", items: b.items || [] }));
    if (b.kind === "status") return J(await rpc("tt_import", { k, kind: "status", items: [] }));
    if (b.kind !== "day") return J({ ok: false, error: "unknown kind" }, 400);
    const email = String(b.email || "").toLowerCase(), tid = +b.tid, day = String(b.day || "");
    if (!email || !tid || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return J({ ok: false, error: "email, tid, day needed" }, 400);
    const recs: any[] = Array.isArray(b.recs) ? b.recs.slice(0, 400) : [];
    const slots: any[] = [], shots: any[] = [], jobs: { url: string; path: string }[] = [];
    const folder = "tahometer/" + email.replace(/[^\w.@-]/g, "_");
    for (const r of recs) {
      const kk: number[] = (r.k || []).map((x: any) => +x || 0), mm: number[] = (r.m || []).map((x: any) => +x || 0);
      const kbm = kk.filter((x) => x > 0).length, msm = mm.filter((x) => x > 0).length;
      let act = 0; for (let i = 0; i < 10; i++) if ((kk[i] || 0) > 0 || (mm[i] || 0) > 0) act++;
      const mins = Math.max(0, Math.min(10, +r.mins || 0));
      slots.push({ email, slot: r.at, secs: mins * 60, active: Math.min(act, mins || act) * 60, kb: kbm * 60, mouse: msm * 60 });
      const img = String(r.img || "");
      if (!S3.test(img)) continue;
      const when = r.screen_at || r.at, t = pt(when), mc = Math.max(1, Math.min(6, +r.mc || 1));
      for (let mon = 0; mon < mc; mon++) {
        const full = img.replace(/_\d+_(tb|screen)\.gif$/, `_${mon}_screen.gif`); // Tahometer's _tb thumbnails are 89x50 GIFs, not copied
        const base = `${folder}/${t.day}/${t.hm}_${r.id}_${mon}`;
        jobs.push({ url: full, path: base + ".png" });
        shots.push({ email, taken_at: when, path: "sb:" + base + ".png", monitor: String.fromCharCode(65 + mon),
          title: String(r.title || "").slice(0, 200), activity: mins ? Math.round(act * 100 / Math.max(mins, 1)) : 0, ext_id: `taho:${r.id}:${mon}` });
      }
    }
    let copied = 0, had = 0; const fails: string[] = [];
    await pool(jobs, 8, async (j) => { try { const x = await copy(j.url, j.path); x === "copied" ? copied++ : had++; } catch (e) { fails.push(j.path.split("/").pop() + ": " + (e as Error).message); } });
    const failed = new Set(fails.map((f) => f.split(":")[0]));
    const okShots = shots.filter((s) => !failed.has(s.path.split("/").pop()));
    for (let i = 0; i < slots.length; i += 200) await rpc("tt_import", { k, kind: "slots", items: slots.slice(i, i + 200) });
    for (let i = 0; i < okShots.length; i += 200) await rpc("tt_import", { k, kind: "shots", items: okShots.slice(i, i + 200) });
    // Tahometer "offline time" entries (added by hand, e.g. "Lunch time") -> tracker.tt_offline
    const off = (Array.isArray(b.offline) ? b.offline : []).filter((o: any) => o && o.id && o.start_at && +o.duration > 0)
      .map((o: any) => ({ email, day: pt(o.start_at).day, minutes: Math.round(+o.duration), note: String(o.description || "").slice(0, 300), ext_id: "taho-off:" + o.id }));
    if (off.length) await rpc("tt_import", { k, kind: "offline", items: off });
    await rpc("tt_import", { k, kind: "day", items: [{ tid, day, slots: slots.length, shots: shots.length, copied: okShots.length }] });
    return J({ ok: true, day, slots: slots.length, shots: shots.length, saved: okShots.length, offline: off.length, copied, had, fails: fails.slice(0, 5) });
  } catch (e) { return J({ ok: false, error: (e as Error).message }, 500); }
});
