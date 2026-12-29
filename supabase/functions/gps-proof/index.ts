import { createClient } from "jsr:@supabase/supabase-js@2";
import { Resvg, initWasm } from "npm:@resvg/resvg-wasm@2.6.2";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";
import * as C from "./core.js";
/* GPS proof of service: a PDF for card chargebacks, saved in the job's Files > Job record. Runs from pg_cron (x-sync-token), a few jobs per run.
   What to do next comes from crm_gps_proof_todo; drawing is in core.js. Real Motive screenshots put in the job's Files > Motive are added as pages. */
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
const UA = { "User-Agent": "MovingCRM-gps-proof/1.0" }, nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const bin = async (u: string) => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(u + " " + r.status); return new Uint8Array(await r.arrayBuffer()); };
let ready: Promise<void> | null = null, FONTS: Uint8Array[] = [], LOGO = "";
const init = () => ready ??= (async () => { const f = (n: string) => bin("https://cdn.jsdelivr.net/npm/@expo-google-fonts/inter@0.4.3/" + n + ".ttf");
  const [, a, b, c, l] = await Promise.all([initWasm(fetch("https://unpkg.com/@resvg/resvg-wasm@2.6.2/index_bg.wasm")), f("400Regular/Inter_400Regular"), f("600SemiBold/Inter_600SemiBold"), f("700Bold/Inter_700Bold"), bin("https://booking.elitefurnituremoving.com/logo-black.png")]);
  FONTS = [a, b, c]; LOGO = "data:image/png;base64," + encodeBase64(l); })().catch((e) => { ready = null; throw e; });
const draw = (svg: string) => new Resvg(svg, { fitTo: { mode: "width", value: C.PX }, font: { fontBuffers: FONTS, loadSystemFonts: false, defaultFontFamily: "Inter" } }).render();
async function census(a: string) { const r = await fetch("https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=" + encodeURIComponent(a), { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error("census " + r.status); const m = (await r.json())?.result?.addressMatches?.[0]?.coordinates; return m ? [+m.y, +m.x] : null; }
async function osm(a: string) { await nap(1100); const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=" + encodeURIComponent(a), { headers: UA, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error("osm " + r.status); const j = await r.json(); return j?.[0] ? [+j[0].lat, +j[0].lon] : null; }
/* undefined = the lookup itself failed, so it is not remembered as "no such address" */
async function geo(q: string) { if (!/^\s*\d/.test(q)) return null; let bad = false; const t = q.replace(/\s+(#|apt\.?|unit|suite|ste\.?)\s*[\w-]+/i, ""); for (const f of [census, osm]) for (const a of [...new Set([t, q])]) { try { const c = await f(a); if (c) return c; } catch (_) { bad = true; } } return bad ? undefined : null; }
const size = (b: Uint8Array) => { if (b[0] === 0x89) { const d = new DataView(b.buffer, b.byteOffset); return [d.getUint32(16), d.getUint32(20), "image/png"] as const; }
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i < b.length - 9;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6], "image/jpeg"] as const; i += 2 + ((b[i + 2] << 8) | b[i + 3]); } return null; };
const CLEAN: Record<string, string> = { Gmc: "GMC", HINO: "Hino", "Conventional Type Truck": "conventional truck" };

const pic = (b: Uint8Array, t: string) => `data:${t};base64,${encodeBase64(b)}`;
/* one page: compressed picture rows for the PDF, or (png) the picture saved over an older one */
async function drawOne(B: any, b: any) {
  await init(); const p = C.plan(b.job, b.truck, b.win, b.pts), o = { ...b.o, logo: LOGO, from: b.no }, img: Record<string, string> = {}; let svg = "";
  if (b.page === "shot") { const { data: d } = await B.download(b.shot.path), u = d && new Uint8Array(await d.arrayBuffer()), z = u && size(u); if (!z) throw new Error("not a picture: " + b.shot.path); svg = C.shotPage(p, o, { w: z[0], h: z[1], url: pic(u, z[2]), at: b.shot.at ? Date.parse(b.shot.at) / 1000 : null }, b.no, b.N); }
  else { const need = C.tilesOf(p, b.page === 2 ? 2 : 1); let miss = 0;
    // OpenStreetMap pictures are kept in our own storage, so each one is asked for once
    const one = async (k: string) => { const at = `maptiles/${k}.png`, { data: d } = await B.download(at); let u = d ? new Uint8Array(await d.arrayBuffer()) : null; if (!u) { const r = await fetch(`https://tile.openstreetmap.org/${k}.png`, { headers: UA, signal: AbortSignal.timeout(10000) }).catch(() => null); if (!r?.ok) { miss++; return; } u = new Uint8Array(await r.arrayBuffer()); await B.upload(at, u, { contentType: "image/png", upsert: true }); } img[k] = pic(u, "image/png"); };
    for (let i = 0; i < need.length; i += 6) await Promise.all(need.slice(i, i + 6).map(one)); if (miss) throw new Error(`${miss} of ${need.length} map pictures missing`);
    svg = b.page === 2 ? C.page2(p, o, img, b.N) : C.page1(p, o, img, b.N); }
  const r = draw(svg); if (b.page === "png") { const u = await B.upload(b.path, r.asPng(), { contentType: "image/png", upsert: true }); if (u.error) throw new Error(u.error.message); return out({ ok: true }); }
  const k = await C.pack({ w: r.width, h: r.height, rgba: r.pixels }); return new Response(k.z, { headers: { "Content-Type": "application/octet-stream", "x-w": String(k.w), "x-h": String(k.h) } });
}

Deno.serve(async (req) => {
  const t0 = Date.now(), log: string[] = [];
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: tk } = await sb.from("sm_private_settings").select("value").eq("name", "JOB_BACKUP_TOKEN").maybeSingle();
    if (!tk || req.headers.get("x-sync-token") !== tk.value) return out({ error: "not allowed" }, 401);
    const qs = new URL(req.url).searchParams, only = Number(qs.get("quote")) || null, kase = only ? String(qs.get("case") || "").replace(/[^\w-]/g, "").slice(0, 40) : ""; /* case: a copy with the bank's case number on every page */ const B = sb.storage.from("crm-files");
    if (qs.get("draw")) return await drawOne(B, await req.json());
    const { data: vs } = await sb.from("motive_vehicles").select("id,number,make,model,year");
    for (let n = 0; n < (only ? 1 : 3) && Date.now() - t0 < 60000; n++) {
      const { data: job, error } = await sb.rpc("crm_gps_proof_todo", { p_quote: only }); if (error) throw new Error(error.message); if (!job) { log.push("nothing left"); break; }
      const save = async (path: string | null, name: string, note: string) => { if (kase && !path) return; const r = await sb.rpc("crm_job_backup_file", { p_opp: job.id, p_kind: "proof", p_ref: kase ? "case " + kase : "proof", p_path: path, p_name: name, p_note: note }); if (r.error) throw new Error(r.error.message); };
      await save(null, "", "started " + job.hash); // a job that stops the run is not tried again for 3 hours
      const places = [] as any[]; let lost = false;
      for (const s of job.stops) { let p = s.lat != null ? [s.lat, s.lon] : null; if (!s.known) { const g = await geo(s.q); if (g === undefined) lost = true; else await sb.from("crm_fleet_place").upsert({ q: s.q.toLowerCase().trim().slice(0, 300), lat: g?.[0] ?? null, lon: g?.[1] ?? null, m: 250 }); p = g ?? null; } places.push({ k: s.k, q: s.q, p }); }
      const { data: tr, error: e1 } = await sb.rpc("crm_gps_proof_trips", { p_day: job.date }); if (e1) throw new Error(e1.message);
      const day0 = job.day0, plans = [] as any[];
      for (const v of vs || []) { const named = job.trucks.includes(v.number), win = C.pick((tr as any[]).filter((t) => t.v === v.id), places, day0, named); if (!win) continue;
        const { data: pts, error: e2 } = await sb.rpc("crm_gps_proof_points", { p_vehicle: v.id, p_from: win.from, p_to: win.to }); if (e2) throw new Error(e2.message); if (!pts || pts.length < 5) continue;
        plans.push({ win, pts, job: { quote: job.quote, customer: job.customer, date: job.date, places }, truck: { number: v.number, name: [v.year, CLEAN[v.make] || v.make, CLEAN[v.model] || v.model].filter(Boolean).join(" ") } }); }
      if (!plans.length) { await save(null, "", `${job.hash} none: ${lost ? "address lookup failed" : !(tr as any[]).length ? "no Motive trips that day" : "no Motive truck stopped at a job address"}`); log.push(`#${job.quote}: none`); continue; }
      // each page is drawn by its own call to gps-proof-page (this same code under a second name): a worker has about two seconds of computing, shared by all its open calls
      const o = { kase, made: Math.round(Date.now() / 1000) }, shots = job.shots || [], N = plans.length * 2 + shots.length, pages = [] as any[];
      const ask = async (b: any) => { for (let i = 0; ; i++) { const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/gps-proof-page?draw=1`, { method: "POST", headers: { "Content-Type": "application/json", "x-sync-token": tk.value }, body: JSON.stringify({ ...b, o, N }) }); if (r.ok) return r; const t = await r.text(); if (i >= 3) throw new Error(`#${job.quote} page: ${r.status} ${t.slice(0, 200)}`); await nap(1500 * (i + 1)); } };
      const page = async (b: any) => { const r = await ask(b); pages.push({ w: +r.headers.get("x-w")!, h: +r.headers.get("x-h")!, z: new Uint8Array(await r.arrayBuffer()) }); };
      for (const [k, p] of plans.entries()) { await page({ ...p, page: 1, no: k * 2 }); await page({ ...p, page: 2, no: k * 2 }); }
      for (const [i, f] of shots.entries()) await page({ ...plans[0], page: "shot", shot: f, no: plans.length * 2 + i + 1 });
      const path = `jobs/${job.quote}/record/gps-proof-${job.quote}${kase ? "-case-" + kase : ""}.pdf`, up = await B.upload(path, C.pdf(pages), { contentType: "application/pdf", upsert: true }); if (up.error) throw new Error("upload: " + up.error.message);
      const note = plans.map((p) => { const c = structuredClone(p); return C.noteOf(C.plan(c.job, c.truck, c.win, c.pts)); }).join(" | "); 
      // the older plain map picture becomes page 1 of this
      if (!kase) for (const [k, p] of plans.entries()) { const old = `jobs/${job.quote}/record/gps-truck${p.truck.number}-${job.date}.png`; if (job.old.includes(old)) { try { await ask({ ...p, page: "png", no: k * 2, path: old }); } catch (e) { log.push(String(e)); } } }
      await save(path, `GPS proof of service ${job.quote}${kase ? " case " + kase : ""}.pdf`, `${job.hash} ${note}`); log.push(`#${job.quote}: ${note}`);
      if (only) log.push((await B.createSignedUrl(path, 3600)).data?.signedUrl || "");
    }
    return out({ ok: true, ms: Date.now() - t0, log });
  } catch (e) { return out({ error: String((e as Error).message || e), at: String((e as Error).stack || "").split("\n").slice(1, 6), log }, 500); }
});
