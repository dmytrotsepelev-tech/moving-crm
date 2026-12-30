import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { createHash } from "node:crypto";
// Mailchimp connection for the CRM (Marketing, Mailchimp).
//  ?do=copy      -> copies the list, automatic series and recent emails into the CRM. mode=full also reads every contact; mode=archived&offset=N reads old archived ones
//  ?do=add       -> adds people picked on the Email lists page. Only when the "add" switch is on, never someone Mailchimp already knows
//  ?do=push      -> updates the SM_ tags of people whose job status changed. Only when the "push" switch is on
//  ?do=unsub     -> takes the customer of one job ({opp}) off the marketing emails; any signed-in office user, only for somebody who is subscribed
// Allowed: a signed-in CRM admin, or the daily timer (x-sync-token = MC_SYNC_TOKEN; copy and push only).
// Mailchimp is reached through two Make webhooks that hold its sign-in: MC_HOOK only reads, MC_ADD_HOOK can only add to our list or send a batch of tags.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST,OPTIONS", "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const PLAN = 2500;
const EM = /^[^@\s,;<>]+@[^@\s,;<>]+\.[a-z]{2,}$/;
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return J({ error: "POST only" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: rows } = await db.from("sm_private_settings").select("name,value").in("name", ["MC_HOOK", "MC_KEY", "MC_LIST", "MC_ADD_HOOK", "MC_ADD_KEY", "MC_SYNC_TOKEN"]);
  const cfg: Record<string, string> = {};
  for (const r of rows || []) cfg[r.name] = r.value;
  const timer = !!cfg.MC_SYNC_TOKEN && req.headers.get("x-sync-token") === cfg.MC_SYNC_TOKEN;
  let who = "Daily timer";
  if (!timer) {
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u, error } = tok ? await db.auth.getUser(tok) : { data: null, error: true } as any;
    const me = String(u?.user?.email || "").toLowerCase();
    if (error || !me) return J({ error: "Please sign in" }, 401);
    const { data: cu } = await db.from("crm_users").select("name,active,role").eq("email", me).maybeSingle();
    if (!cu || !cu.active || (cu.role !== "admin" && new URL(req.url).searchParams.get("do") !== "unsub")) return J({ error: "Only an admin can use the Mailchimp page" }, 403);
    who = cu.name || "Admin";
  }
  const q = new URL(req.url).searchParams, act = q.get("do") || "copy", mode = q.get("mode") || "light", at = new Date().toISOString();
  const call = async (hook: string, body: unknown) => {
    const r = await fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(100000) });
    const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch (_) { /* not json */ }
    if (!r.ok || !j) throw new Error("Mailchimp did not answer (" + r.status + ")");
    if (j.status && typeof j.status === "number" && j.status >= 400) throw new Error(String(j.detail || j.title).slice(0, 200));
    return j;
  };
  const get = (path: string, extra: Record<string, string> = {}) => call(cfg.MC_HOOK, { secret: cfg.MC_KEY, path, ...extra });
  const send = (path: string, body: unknown) => call(cfg.MC_ADD_HOOK, { secret: cfg.MC_ADD_KEY, path, body: JSON.stringify(body) });
  const save = async (p: unknown) => { const { data, error } = await db.rpc("crm_mc_save", { p }); if (error) throw new Error(error.message); return data; };
  const log = (kind: string, n: number, detail: string) => db.from("crm_mc_log").insert({ by_name: who, kind, n, detail });
  const L = "/lists/" + cfg.MC_LIST;
  const MF = "total_items,members.email_address,members.status,members.tags.name,members.stats.avg_open_rate,members.member_rating,members.last_changed";
  const slim = (m: any) => ({ e: m.email_address, s: m.status, t: (m.tags || []).map((x: any) => x.name), r: m.member_rating, l: m.last_changed });
  const { data: state } = await db.from("crm_mc_state").select("*").eq("id", 1).single();
  try {
    if (!cfg.MC_HOOK || !cfg.MC_KEY || !cfg.MC_LIST) return J({ error: "Mailchimp is not set up" }, 500);
    if (act === "copy" && mode === "archived") {
      const off = Math.max(0, parseInt(q.get("offset") || "0") || 0);
      const r = await get(`${L}/members?status=archived&offset=${off}`, { count: "1000", fields: "total_items,members.email_address,members.last_changed" });
      await save({ kind: "archived", at, rows: (r.members || []).map((m: any) => ({ e: m.email_address, l: m.last_changed })) });
      const next = off + (r.members || []).length, done = !(r.members || []).length || next >= r.total_items;
      if (done) await db.from("crm_mc_state").update({ archived_at: at }).eq("id", 1);
      return J({ next, total: r.total_items, done });
    }
    if (act === "copy") {
      const [list, jr, camp] = await Promise.all([
        get(L, { fields: "name,stats.member_count,stats.unsubscribe_count,stats.cleaned_count,stats.open_rate,stats.click_rate,stats.member_count_since_send,stats.last_sub_date,stats.last_unsub_date" }),
        get("/customer-journeys/journeys", { count: "100" }).catch(() => null),
        get("/campaigns?sort_field=send_time&sort_dir=DESC&status=sent", { count: "15", fields: "campaigns.id,campaigns.type,campaigns.send_time,campaigns.emails_sent,campaigns.settings.subject_line,campaigns.settings.title,campaigns.report_summary" }),
      ]);
      let n = 0;
      // full = every contact on the list; light = only what changed since the last copy (with an hour of overlap)
      const full = mode === "full" || !state.full_at, since = state.copied_at ? new Date(Date.parse(state.copied_at) - 3600000).toISOString().slice(0, 19) + "+00:00" : "";
      if (full) {
        let total = 0;
        for (const s of ["subscribed", "unsubscribed", "cleaned"]) {
          for (let off = 0; off < 20000; off += 1000) {
            const r = await get(`${L}/members?status=${s}&offset=${off}`, { count: "1000", fields: MF });
            const ms = r.members || [];
            if (ms.length) await save({ kind: "members", at, rows: ms.map(slim) });
            n += ms.length; if (!off) total += r.total_items;
            if (off + ms.length >= r.total_items || !ms.length) break;
          }
        }
        await save({ kind: "full_done", at, expect: total });
      } else {
        for (let off = 0; off < 5000; off += 1000) {
          const r = await get(`${L}/members?since_last_changed=${encodeURIComponent(since)}&offset=${off}`, { count: "1000", fields: MF });
          const ms = r.members || [];
          await save({ kind: "members", at, rows: ms.filter((m: any) => m.status !== "archived").map(slim) });
          await save({ kind: "archived", at, rows: ms.filter((m: any) => m.status === "archived").map((m: any) => ({ e: m.email_address, l: m.last_changed })) });
          n += ms.length; if (off + ms.length >= r.total_items || !ms.length) break;
        }
      }
      const s = list.stats || {};
      const patch: Record<string, unknown> = { stats: { name: list.name, subscribed: s.member_count, unsubscribed: s.unsubscribe_count, cleaned: s.cleaned_count, open_rate: s.open_rate, click_rate: s.click_rate, plan: PLAN }, copied_at: at, error: null,
        emails: (camp.campaigns || []).map((c: any) => ({ id: c.id, at: c.send_time, sent: c.emails_sent, subject: c.settings?.subject_line, title: c.settings?.title, opens: c.report_summary?.unique_opens, open_rate: c.report_summary?.open_rate, clicks: c.report_summary?.subscriber_clicks, click_rate: c.report_summary?.click_rate })) };
      const js = jr && (jr.journeys || jr.customer_journeys);
      if (Array.isArray(js)) patch.journeys = js.map((x: any) => ({ id: x.id, name: x.journey_name || x.name || x.title, status: x.status, started: x.stats?.started ?? x.started ?? null, active: x.stats?.in_progress ?? x.in_progress ?? null, done: x.stats?.completed ?? x.completed ?? null }));
      await db.from("crm_mc_state").update(patch).eq("id", 1);
      if (!timer) await log("copy", n, full ? "Full copy" : "Copy of changes");
      return J({ ok: true, n, full });
    }
    if (act === "add") {
      if (timer) return J({ error: "not allowed" }, 403);
      if (!state.add_on) return J({ error: "Adding people to Mailchimp is switched off. Turn it on under Marketing, Mailchimp." }, 409);
      const b = await req.json().catch(() => ({}));
      const want = [...new Set((Array.isArray(b.emails) ? b.emails : []).map((e: any) => String(e).trim().toLowerCase()).filter((e: string) => EM.test(e)))].slice(0, 500) as string[];
      if (!want.length) return J({ error: "Nobody to add" }, 400);
      const list = await get(L, { fields: "stats.member_count,stats.unsubscribe_count" });
      const room = PLAN - (list.stats.member_count + list.stats.unsubscribe_count);
      const { data: ok, error } = await db.rpc("crm_mc_add_ok", { emails: want }); if (error) throw new Error(error.message);
      if (!ok.length) return J({ error: "Everyone picked is already known to Mailchimp or should not get marketing emails" }, 400);
      if (ok.length > room) return J({ error: `Your Mailchimp plan has room for ${Math.max(0, room)} more contacts and this list has ${ok.length}. Narrow the list first.` }, 409);
      const r = await send(L + "?skip_merge_validation=true", { update_existing: false, members: ok.map((o: any) => { const p = String(o.name || "").trim().split(/\s+/); return { email_address: o.email, status: "subscribed", tags: ["CRM_ADDED"], merge_fields: { FNAME: p[0] || "", LNAME: p.slice(1).join(" "), ...(o.phone ? { PHONE: o.phone } : {}) } }; }) });
      const made = (r.new_members || []).map((m: any) => ({ e: m.email_address, s: m.status, t: ["CRM_ADDED"], l: at }));
      if (made.length) await save({ kind: "members", at, rows: made });
      await log("add", r.total_created || 0, (r.error_count ? r.error_count + " not accepted by Mailchimp" : "Tag CRM_ADDED"));
      return J({ ok: true, added: r.total_created || 0, refused: r.error_count || 0, errors: (r.errors || []).slice(0, 5).map((x: any) => x.error) });
    }
    if (act === "unsub") {
      if (timer) return J({ error: "not allowed" }, 403);
      const b = await req.json().catch(() => ({})), id = String(b.opp || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return J({ error: "bad job id" }, 400);
      const { data: o } = await db.from("crm_opportunities").select("email").eq("id", id).maybeSingle();
      const em = String(o?.email || "").trim().toLowerCase();
      if (!EM.test(em)) return J({ error: "This job has no email address" }, 400);
      // looked up in Mailchimp itself first: nobody is added to the list by this call
      const m = await get(`${L}/members/${createHash("md5").update(em).digest("hex")}`, { fields: "email_address,status,tags.name,member_rating" }).catch((e) => { if (/not found|could not be found/i.test(String(e?.message))) return { status: "" }; throw e; });
      if (m.status !== "subscribed") return J({ error: "Mailchimp does not send emails to this address" }, 409);
      const r = await send(L + "?skip_merge_validation=true", { update_existing: true, members: [{ email_address: m.email_address, status: "unsubscribed" }] });
      if (r.error_count || !(r.updated_members || []).length) throw new Error(String(r.errors?.[0]?.error || "Mailchimp did not take the change"));
      await save({ kind: "members", at, rows: [{ ...slim(m), s: "unsubscribed", l: at }] });
      await log("unsub", 1, "Unsubscribed from a job");
      await db.from("crm_activities").insert({ opp_id: id, kind: "note", body: "Unsubscribed from Mailchimp emails", created_by: who });
      return J({ ok: true });
    }
    if (act === "push") {
      if (!state.push_on) return J({ ok: true, off: true });
      const { data: next, error } = await db.rpc("crm_mc_push_next"); if (error) throw new Error(error.message);
      if (!next.length) return J({ ok: true, n: 0 });
      const list = await get(L, { fields: "stats.member_count,stats.unsubscribe_count" });
      let room = PLAN - (list.stats.member_count + list.stats.unsubscribe_count);
      const ops: any[] = [], add: any[] = [], done: any[] = [], fresh: any[] = [];
      for (const x of next) {
        const p = String(x.name || "").trim().split(/\s+/), mf: Record<string, string> = { FNAME: p[0] || "", LNAME: p.slice(1).join(" ") };
        if (x.phone) mf.PHONE = x.phone; if (x.dt) mf.SM_JOBDATE = x.dt; if (x.svc) mf.SM_SVCTYPE = x.svc;
        if (x.known) ops.push({ method: "POST", path: `${L}/members/${createHash("md5").update(x.email).digest("hex")}/tags`, body: JSON.stringify({ tags: [{ name: x.tag, status: "active" }, ...(x.old || []).map((t: string) => ({ name: t, status: "inactive" }))] }) });
        else if (room-- > 0) { add.push({ email_address: x.email, status: "subscribed", tags: [x.tag], merge_fields: mf }); fresh.push({ e: x.email, s: "subscribed", t: [x.tag], l: at }); } else continue;
        done.push({ email: x.email, tag: x.tag, opp_id: x.id, at, sent: true });
      }
      if (add.length) await send(L + "?skip_merge_validation=true", { update_existing: false, members: add });
      if (ops.length) await send("/batches", { operations: ops });
      if (fresh.length) await save({ kind: "members", at, rows: fresh });
      if (done.length) { const { error: e2 } = await db.from("crm_mc_push").upsert(done); if (e2) throw new Error(e2.message); await log("push", done.length, `${add.length} new, ${ops.length} updated`); }
      return J({ ok: true, n: done.length });
    }
    return J({ error: "Unknown request" }, 400);
  } catch (e) {
    const m = String((e as Error)?.message || e).slice(0, 200);
    await db.from("crm_mc_state").update({ error: at.slice(0, 16).replace("T", " ") + " UTC: " + m }).eq("id", 1);
    return J({ error: m }, 502);
  }
});
