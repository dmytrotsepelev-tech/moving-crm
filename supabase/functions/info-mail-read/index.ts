// Read-only copy of the info@elitefurnituremoving.com mailbox (SiteGround IMAP) into public.info_mail.
// Opens folders with EXAMINE (read-only): no flags change, nothing is sent, moved or deleted.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { ImapFlow } from "npm:imapflow@1.0.164";
import { createClient } from "jsr:@supabase/supabase-js@2";

const J = (o: unknown, s = 200) => new Response(JSON.stringify(o, (_k, v) => typeof v === "bigint" ? Number(v) : v), { status: s, headers: { "Content-Type": "application/json" } });
const addr = (a: any) => (a && a[0] && a[0].address) || "";
const list = (a: any) => (a || []).map((x: any) => x.address).filter(Boolean).join(", ");

function walk(node: any, out: { text?: string; html?: string; files: string[] }) {
  if (!node) return;
  if (node.childNodes && node.childNodes.length) { for (const c of node.childNodes) walk(c, out); return; }
  const t = String(node.type || "").toLowerCase();
  const disp = String(node.disposition || "").toLowerCase();
  const name = (node.dispositionParameters && node.dispositionParameters.filename) || (node.parameters && node.parameters.name);
  if (disp === "attachment" || (name && !t.startsWith("text/"))) { if (name) out.files.push(String(name)); return; }
  const part = node.part || "1";
  if (t === "text/plain" && !out.text) out.text = part;
  else if (t === "text/html" && !out.html) out.html = part;
}
async function readPart(client: ImapFlow, uid: number, part: string): Promise<string> {
  const { content } = await client.download(String(uid), part, { uid: true, maxBytes: 300000 });
  const chunks: Uint8Array[] = [];
  for await (const c of content as any) chunks.push(c);
  const n = chunks.reduce((s, c) => s + c.length, 0); const b = new Uint8Array(n); let o = 0;
  for (const c of chunks) { b.set(c, o); o += c.length; }
  return new TextDecoder().decode(b);
}
const strip = (h: string) => h.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li|h\d)>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&quot;/g, '"')
  .replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*/g, "\n\n").trim();

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return J({ ok: false, error: "POST only" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const tok = req.headers.get("x-ingest-token") || "";
  const { data: st } = await db.from("comm_sync_state").select("value").eq("name", "cust_ingest_token").maybeSingle();
  if (!st?.value || tok !== st.value) return J({ ok: false, error: "not allowed" }, 401);
  let b: any = {};
  try { b = await req.json(); } catch (_) { return J({ ok: false, error: "bad json" }, 400); }
  const { data: rows } = await db.from("sm_private_settings").select("name,value").in("name", ["MAIL_SMTP_PASS", "MAIL_SMTP_HOST", "MAIL_SMTP_USER"]);
  const cfg: Record<string, string> = {}; for (const r of rows || []) cfg[r.name] = r.value;
  if (!cfg.MAIL_SMTP_PASS) return J({ ok: false, error: "no mailbox password saved" });
  const client = new ImapFlow({ host: cfg.MAIL_SMTP_HOST || "giow1125.siteground.us", port: 993, secure: true,
    auth: { user: cfg.MAIL_SMTP_USER || "info@elitefurnituremoving.com", pass: cfg.MAIL_SMTP_PASS }, logger: false });
  try {
    await client.connect();
    if (b.list) {
      const fl = await client.list();
      const out = [];
      for (const f of fl) {
        try { const s = await client.status(f.path, { messages: true, uidNext: true, uidValidity: true }); out.push({ path: f.path, special: f.specialUse, ...s }); }
        catch (e) { out.push({ path: f.path, err: String(e) }); }
      }
      await client.logout(); return J({ ok: true, folders: out });
    }
    const folder = b.folder || "INBOX";
    const mb = await client.mailboxOpen(folder, { readOnly: true });
    // Hourly mode: new INBOX mail since the last copied one, with bodies, then match to jobs.
    if (b.sync) {
      const { data: last } = await db.from("info_mail").select("uid").like("id", `${folder}|${String(mb.uidValidity)}|%`)
        .order("uid", { ascending: false }).limit(1).maybeSingle();
      b.fromUid = last?.uid || 0;
      b.since = b.since || new Date(Date.now() - 3 * 864e5).toISOString();
      b.headersOnly = false; b.max = b.max || 120;
    }
    const since = b.since ? new Date(b.since) : new Date(Date.now() - 365 * 864e5);
    let uids = (await client.search({ since }, { uid: true })) || [];
    uids = uids.filter((u: number) => u > Number(b.fromUid || 0)).sort((x: number, y: number) => x - y);
    const ho = !!b.headersOnly;
    const max = Math.min(Number(b.max || 40), ho ? 2000 : 120);
    const take = Array.isArray(b.uids) ? b.uids.map(Number).slice(0, max) : uids.slice(0, max);
    const recs: any[] = [];
    if (take.length) {
      const metas: any[] = [];
      for await (const m of client.fetch(take.join(","), { uid: true, envelope: true, bodyStructure: true, size: true, internalDate: true }, { uid: true })) metas.push(m);
      for (const m of metas) {
        const e: any = m.envelope || {};
        const p = { files: [] as string[] } as any; walk(m.bodyStructure, p);
        let body = "";
        if (!ho) try {
          if (p.text) body = await readPart(client, m.uid, p.text);
          else if (p.html) body = strip(await readPart(client, m.uid, p.html));
        } catch (_) { body = ""; }
        const d = new Date(e.date || m.internalDate || Date.now());
        recs.push({ id: `${folder}|${String(mb.uidValidity)}|${m.uid}`, msg_id: e.messageId || null, folder, uid: Number(m.uid),
          at: isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString(),
          from_addr: addr(e.from).toLowerCase(), from_name: (e.from && e.from[0] && e.from[0].name) || null,
          to_addr: list(e.to), cc: list(e.cc) || null, subject: e.subject || null,
          ...(ho ? {} : { body: body.replace(/\u0000/g, "").slice(0, 20000) }), files: p.files.length ? p.files : null, synced_at: new Date().toISOString() });
      }
      const { error } = await db.from("info_mail").upsert(recs, { onConflict: "id" });
      if (error) { await client.logout(); return J({ ok: false, error: error.message }); }
    }
    await client.logout();
    let match: unknown = null;
    if (b.sync) { const r = await db.rpc("crm_info_mail_match"); match = r.error ? { error: r.error.message } : r.data; }
    return J({ ok: true, folder, match, total: uids.length, saved: recs.length, lastUid: take.length ? take[take.length - 1] : null, done: uids.length <= max });
  } catch (e) {
    try { await client.logout(); } catch (_) {}
    return J({ ok: false, error: String((e as Error)?.message || e).slice(0, 300) });
  }
});
