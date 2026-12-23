import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SM_BASE = "https://api-public.smartmoving.com/v1/api";
const BATCH = 400;          // quotes per backfill run
const CONCURRENCY = 4;
const END_GAP = 25;         // consecutive 404s that mean "no more quotes above this"
const START_GUESS = 16850;
const BUDGET_MS = 100000;   // stop fetching well before the 150s edge limit
const ACTIVE_PER_RUN = 120; // recent/upcoming quotes refreshed per run
const OLDER_PER_RUN = 40;   // older quotes re-checked per run (rotation)

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
let deadline = 0;
const timeLeft = () => Date.now() < deadline;

function num(v: unknown) { const n = Number(v); return Number.isFinite(n) ? n : null; }
function sum(arr: any[], k: string) { return arr.reduce((s, x) => s + (Number(x?.[k]) || 0), 0); }

async function getKey(): Promise<string | null> {
  // the key saved from the CRM (Sales > Smart Moving key box) wins over the old env secret
  const { data } = await db.from("sm_private_settings").select("value").eq("name", "SM_API_KEY").maybeSingle();
  return data?.value ?? Deno.env.get("SM_API_KEY") ?? null;
}

async function fetchQuote(key: string, q: number): Promise<{ status: number; row?: any }> {
  for (let attempt = 0; attempt < 4 && timeLeft(); attempt++) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
    let r: Response;
    try { r = await fetch(`${SM_BASE}/opportunities/quote/${q}?IncludePayments=true&IncludeJobAddresses=true&IncludeJobs=true`, { headers: { "x-api-key": key }, signal: ctl.signal }); }
    catch (_) { clearTimeout(t); continue; }
    clearTimeout(t);
    if (r.status === 429 || r.status >= 500) { const ra = Number(r.headers.get("retry-after")); await r.body?.cancel(); await new Promise((s) => setTimeout(s, (Number.isFinite(ra) && ra > 0 ? ra * 1000 : 3000 * (attempt + 1)))); continue; }
    if (r.status === 400 || r.status === 404) { const t2 = await r.text(); if (r.status === 404 || /not found/i.test(t2)) return { status: 404 }; return { status: 400 }; }
    if (r.status !== 200) { await r.body?.cancel(); return { status: r.status }; }
    const d: any = await r.json();
    const jobs = Array.isArray(d.jobs) ? d.jobs : [];
    const pays = Array.isArray(d.payments) ? d.payments : [];
    return {
      status: 200,
      row: {
        quote_number: q,
        http_status: 200,
        opportunity_id: d.id ?? null,
        status: num(d.status),
        lead_status: d.leadStatus ?? null,
        created_at_utc: d.createdAtUtc ?? null,
        service_date: d.serviceDate ? String(d.serviceDate).slice(0, 10) : null,
        final_total: num(d.estimatedTotal?.finalTotal),
        subtotal: num(d.estimatedTotal?.subtotal),
        customer_id: d.customer?.id ?? null,
        customer_name: d.customer?.name ?? null,
        referral_source: d.referralSource ?? null,
        sales_assignee: d.salesAssignee?.name ?? null,
        job_count: jobs.length,
        payments_total: sum(pays, "amount"),
        data: d,
        synced_at: new Date().toISOString(),
      },
    };
  }
  return { status: 599 };
}

// Dec 22, 2026: rows are saved as they arrive (10 at a time) and not kept in memory.
// Holding ~230 full quotes at once ran the function out of memory (WORKER_RESOURCE_LIMIT) from Dec 15.
let savedCount = 0;
async function flush(buf: any[]) {
  if (!buf.length) return;
  const rows = buf.splice(0, buf.length);
  const { error } = await db.from("sm_opportunities").upsert(rows, { onConflict: "quote_number" });
  if (error) throw new Error(error.message);
  savedCount += rows.length;
}
async function fetchMany(key: string, quotes: number[]) {
  const out: { q: number; status: number }[] = [];
  const buf: any[] = [];
  let i = 0;
  async function worker() {
    while (i < quotes.length && timeLeft()) {
      const q = quotes[i++]; const r = await fetchQuote(key, q);
      out.push({ q, status: r.status });
      if (r.row) { buf.push(r.row); if (buf.length >= 10) await flush(buf); }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await flush(buf);
  return out;
}
async function save(_results: { status: number }[]) { const n = savedCount; savedCount = 0; return n; }

// probes upward for new quotes; saves as it goes
async function probeNew(key: string, from: number) {
  let top = from, gap = 0, q = from + 1, saved = 0, fetched = 0;
  while (gap < END_GAP && timeLeft()) {
    const chunk = Array.from({ length: CONCURRENCY }, (_, k) => q + k);
    const res = (await fetchMany(key, chunk)).sort((a, b) => a.q - b.q);
    fetched += res.length;
    for (const r of res) { if (r.status === 200) { top = r.q; gap = 0; } else if (r.status === 404) gap++; }
    if (res.some((r) => r.status === 401 || r.status === 403)) throw new Error("Smart Moving rejected the API key (401). Enter a new key in the CRM.");
    saved += await save(res);
    await db.from("sm_sync_state").update({ max_quote_seen: top }).eq("id", 1);
    q += CONCURRENCY;
  }
  return { top, saved, fetched, finished: gap >= END_GAP };
}

Deno.serve(async (req) => {
  deadline = Date.now() + BUDGET_MS;
  const { data: st } = await db.from("sm_sync_state").select("*").eq("id", 1).single();
  if (!st || req.headers.get("x-sync-token") !== st.run_token) return new Response("unauthorized", { status: 401 });
  const key = await getKey();
  if (!key) {
    await db.from("sm_sync_state").update({ last_run_at: new Date().toISOString(), last_run_note: "waiting for SM_API_KEY secret" }).eq("id", 1);
    return new Response("missing SM_API_KEY", { status: 503 });
  }
  const mode = new URL(req.url).searchParams.get("mode") ?? "refresh";
  if (mode === "ping") {
    const qs = (new URL(req.url).searchParams.get("q") ?? "16880").split(",").map(Number);
    const out: any[] = [];
    for (const q of qs) {
      const t0 = Date.now();
      const path = new URL(req.url).searchParams.get("path");
      const r = await fetch(path ? `${SM_BASE}/${path.replace("{q}", String(q))}` : `${SM_BASE}/opportunities/quote/${q}?IncludePayments=true`, { headers: { "x-api-key": key } });
      const raw = await r.text(); const tk = raw.indexOf("tripInfo");
      const body = path ? (raw.slice(0, 200) + " ... " + (tk >= 0 ? raw.slice(tk, tk + 1500) : "no tripInfo") + " ... jobAddr:" + raw.slice(Math.max(0, raw.indexOf("jobAddresses")), raw.indexOf("jobAddresses") + 600)) : raw.slice(0, 300);
      out.push({ q, status: r.status, ms: Date.now() - t0, ra: r.headers.get("retry-after"), rl: r.headers.get("x-ratelimit-remaining"), body });
    }
    return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
  }
  let fetched = 0, saved = 0, notFound = 0, errors = 0, note = "";
  try {
    let maxSeen: number = st.max_quote_seen ?? START_GUESS - 1;
    if (mode === "backfill") {
      if (st.backfill_done) return new Response(JSON.stringify({ done: true }));
      let cursor: number | null = st.backfill_cursor;
      if (cursor === null) {
        const p = await probeNew(key, maxSeen);
        saved += p.saved; fetched += p.fetched; maxSeen = Math.max(maxSeen, p.top);
        if (!p.finished) { note = `probing new quotes, at ${p.top}`; throw null; }
        cursor = maxSeen;
        await db.from("sm_sync_state").update({ backfill_cursor: cursor }).eq("id", 1);
      }
      const lo = Math.max(1, cursor - BATCH + 1);
      const quotes = Array.from({ length: cursor - lo + 1 }, (_, k) => cursor! - k);
      const res = await fetchMany(key, quotes);
      fetched += res.length; notFound += res.filter((r) => r.status === 404).length; errors += res.filter((r) => r.status !== 200 && r.status !== 404).length;
      saved += await save(res);
      // only advance past quotes actually attempted
      const done = new Set(res.filter((r) => r.status === 200 || r.status === 404).map((r) => r.q));
      let next = cursor; while (next >= lo && done.has(next)) next--;
      await db.from("sm_sync_state").update({ backfill_cursor: next, backfill_done: next < 1, max_quote_seen: maxSeen }).eq("id", 1);
      note = `quotes ${next + 1}-${cursor}, rate-limited ${errors}`;
    } else {
      const p = await probeNew(key, maxSeen);
      saved += p.saved; fetched += p.fetched; maxSeen = Math.max(maxSeen, p.top);
      const today = new Date();
      const past = new Date(today.getTime() - 45 * 864e5).toISOString().slice(0, 10);
      const future = new Date(today.getTime() + 90 * 864e5).toISOString().slice(0, 10);
      const recent = new Date(today.getTime() - 60 * 864e5).toISOString();
      const { data: active } = await db.from("sm_opportunities").select("quote_number")
        .or(`and(service_date.gte.${past},service_date.lte.${future}),created_at_utc.gte.${recent}`)
        .order("synced_at", { ascending: true }).limit(ACTIVE_PER_RUN);
      // rotation through older quotes (last ~18 months), oldest-synced first, so a lost quote
      // that was re-opened and booked for a new date is picked up. Fetched together with the
      // active ones so the time budget is shared.
      const since = new Date(today.getTime() - 550 * 864e5).toISOString();
      const { data: old } = await db.from("sm_opportunities").select("quote_number")
        .gte("created_at_utc", since).order("synced_at", { ascending: true }).limit(OLDER_PER_RUN + ACTIVE_PER_RUN);
      const act = (active ?? []).map((r: any) => r.quote_number);
      const seen = new Set(act);
      const older = (old ?? []).map((r: any) => r.quote_number).filter((q: number) => !seen.has(q)).slice(0, OLDER_PER_RUN);
      // interleave so both groups make progress even if the budget runs out
      const qs: number[] = [];
      for (let i = 0; i < Math.max(act.length, older.length); i++) { if (i < older.length) qs.push(older[i]); if (i < act.length) qs.push(act[i]); }
      const res = await fetchMany(key, qs);
      fetched += res.length; notFound += res.filter((r) => r.status === 404).length; errors += res.filter((r) => r.status !== 200 && r.status !== 404).length;
      saved += await save(res);
      const olderSet = new Set(older);
      note = `new up to ${maxSeen}, refreshed ${res.filter((r) => !olderSet.has(r.q)).length}/${act.length}, older ${res.filter((r) => olderSet.has(r.q)).length}/${older.length}`;
    }
  } catch (e) { if (e !== null) { errors++; note = String(e).slice(0, 300); } }
  await db.from("sm_sync_log").insert({ mode, fetched, saved, not_found: notFound, errors, note });
  await db.from("sm_sync_state").update({ last_run_at: new Date().toISOString(), last_run_note: `${mode}: ${note}` }).eq("id", 1);
  return new Response(JSON.stringify({ mode, fetched, saved, notFound, errors, note }), { headers: { "Content-Type": "application/json" } });
});

