import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
// Background checks through Checkr for the CRM's Background Checks page. Signed-in CRM admins only.
//  ?do=state   -> is a key saved and accepted, the switch, the packages, the checks ordered from the CRM
//  ?do=switch  -> turns ordering on or off
//  ?do=order   -> orders one check. Costs money and Checkr emails the person, so it needs the switch on
//  ?do=refresh -> asks Checkr for the state of every check that is not finished
// The key is the one pasted under Settings, Integrations with the name "Checkr" (crm_integrations); it is never sent to the browser.
// Only the outcome is kept (clear or consider), never what a report says.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST,OPTIONS", "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
class Say extends Error {}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return J({ error: "POST only" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = tok ? await db.auth.getUser(tok) : { data: null } as any;
  const mail = String(u?.user?.email || "").toLowerCase();
  if (!mail) return J({ error: "Please sign in" }, 401);
  const { data: me } = await db.from("crm_users").select("name,role,active").eq("email", mail).maybeSingle();
  if (!me || !me.active || me.role !== "admin") return J({ error: "Only an admin can use background checks" }, 403);
  const act = new URL(req.url).searchParams.get("do") || "state", b = await req.json().catch(() => ({}));
  const { data: ks } = await db.from("crm_integrations").select("key_value").ilike("name", "%checkr%").is("removed_at", null).order("created_at", { ascending: false }).limit(1);
  const key = String(ks?.[0]?.key_value || "").trim();
  const ck = async (path: string, body?: unknown) => {
    const r = await fetch("https://api.checkr.com/v1" + path, { method: body ? "POST" : "GET", headers: { Authorization: "Basic " + btoa(key + ":"), Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(25000) });
    const j = await r.json().catch(() => null);
    if (r.status === 401) throw new Say("Checkr did not accept the key. Paste a new one under Settings, Integrations.");
    if (!r.ok) { const e = j && (j.error || j.errors || j.message); throw new Say("Checkr: " + (Array.isArray(e) ? e.join(". ") : e || "error " + r.status)); }
    return j;
  };
  const rows = async () => (await db.from("crm_bg_checks").select("id,crew_id,crew_name,package,state,result,invite_url,ordered_by,ordered_at,completed_at").order("ordered_at", { ascending: false }).limit(200)).data || [];
  const packs = async () => ((await ck("/packages?per_page=100")).data || []).map((p: any) => ({ slug: p.slug, name: p.name, price: typeof p.price === "number" ? p.price / 100 : null }));
  try {
    const { data: st, error } = await db.from("crm_checkr").select("order_on").eq("id", 1).single(); if (error) throw new Say("This connection is waiting for its database update.");
    if (act === "switch") {
      const { error: e } = await db.from("crm_checkr").update({ order_on: b.on === true }).eq("id", 1); if (e) throw new Error(e.message);
      return J({ order_on: b.on === true });
    }
    if (act === "state") {
      if (!key) return J({ key: false, order_on: st.order_on, packages: [], checks: await rows() });
      try { return J({ key: true, ok: true, test: key.startsWith("test_"), order_on: st.order_on, packages: await packs(), checks: await rows() }); }
      catch (e) { if (!(e instanceof Say)) throw e; return J({ key: true, ok: false, error: e.message, order_on: st.order_on, packages: [], checks: await rows() }); }
    }
    if (!key) throw new Say("Add your Checkr key under Settings, Integrations first.");
    if (act === "order") {
      if (!st.order_on) throw new Say("Ordering checks is switched off.");
      const s = (k: string) => String(b[k] || "").trim();
      if (!s("crew_id") || !s("first") || !s("last")) throw new Say("Enter the first and last name.");
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s("email"))) throw new Say("Enter the person's email address.");
      if (!/^[A-Z]{2}$/.test(s("state"))) throw new Say("Pick the state where the person works.");
      if (!(await packs()).some((p: any) => p.slug === s("package"))) throw new Say("Pick a package.");
      const { data: open } = await db.from("crm_bg_checks").select("id").eq("crew_id", s("crew_id")).in("state", ["ordering", "invited", "running"]).limit(1);
      if (open?.length) throw new Say("A check for this person is already open.");
      // the row is saved first, so a lost answer can never lead to a second paid order
      const { data: row, error: e1 } = await db.from("crm_bg_checks").insert({ crew_id: s("crew_id"), crew_name: s("first") + " " + s("last"), package: s("package"), state: "ordering", ordered_by: me.name }).select("id").single(); if (e1) throw new Error(e1.message);
      const work_locations = [{ country: "US", state: s("state") }];
      try {
        const cand = await ck("/candidates", { first_name: s("first"), last_name: s("last"), email: s("email"), work_locations });
        await db.from("crm_bg_checks").update({ candidate_id: cand.id }).eq("id", row.id);
        const inv = await ck("/invitations", { candidate_id: cand.id, package: s("package"), work_locations });
        const { error: e2 } = await db.from("crm_bg_checks").update({ invitation_id: inv.id, invite_url: inv.invitation_url || null, state: "invited", updated_at: new Date().toISOString() }).eq("id", row.id); if (e2) throw new Error(e2.message);
      } catch (e) { if (e instanceof Say) await db.from("crm_bg_checks").update({ state: "failed" }).eq("id", row.id); throw e; }
      return J({ ok: true, checks: await rows() });
    }
    if (act === "refresh") {
      const { data: open } = await db.from("crm_bg_checks").select("*").in("state", ["ordering", "invited", "running"]).limit(50);
      const done: any[] = [];
      for (const c of open || []) {
        const up: Record<string, unknown> = { updated_at: new Date().toISOString() };
        let rep = c.report_id;
        if (!c.invitation_id && c.candidate_id) { const l = await ck("/invitations?candidate_id=" + c.candidate_id); const i = (l.data || [])[0]; if (i) { c.invitation_id = up.invitation_id = i.id; up.invite_url = i.invitation_url || null; up.state = "invited"; } }
        if (!rep && c.invitation_id) { const i = await ck("/invitations/" + c.invitation_id); rep = i.report_id || null; if (i.status === "expired" || i.deleted_at) up.state = "expired"; else if (i.status === "completed") up.state = "running"; if (rep) up.report_id = rep; }
        if (rep) { const r = await ck("/reports/" + rep); up.state = "running"; if (r.status === "complete") { up.state = "complete"; up.result = r.result || null; up.completed_at = r.completed_at || new Date().toISOString(); } else if (r.status === "canceled") up.state = "canceled"; }
        const { error: e } = await db.from("crm_bg_checks").update(up).eq("id", c.id); if (e) throw new Error(e.message);
        if (up.state === "complete") done.push({ crew_id: c.crew_id, name: c.crew_name, result: up.result, date: String(up.completed_at).slice(0, 10) });
      }
      return J({ ok: true, done, checks: await rows() });
    }
    throw new Say("Unknown request");
  } catch (e) {
    return J({ error: e instanceof Say ? e.message : "Something went wrong: " + String((e as Error)?.message || e).slice(0, 160) }, 400);
  }
});
