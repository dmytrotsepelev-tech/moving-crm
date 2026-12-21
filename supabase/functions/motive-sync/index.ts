import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
// Copies Motive (fleet GPS) data into Supabase for the CRM's Fleet & GPS page:
//  now      -> vehicles + current location of every truck (every 2 minutes)
//  history  -> every GPS point of today and yesterday per truck: moving, stopped, engine on/off (every 15 minutes)
//  faults   -> engine fault codes / check engine (every 15 minutes)
//  hos      -> driver HOS logs, last 14 days (every hour)
//  backfill -> past GPS breadcrumbs (see below)
//  clips    -> dashcam videos/pictures of safety events copied into the private motive-media bucket (see below)
//  extra    -> drivers, HOS clocks, trips (driving periods), idling, fuel purchases, safety events, inspections, IFTA trips, geofences
//              + speeding events, vehicles, ELD devices, dispatches, documents, forms, per-day fuel/idle (vutil_day), safety score (scorecard_4w / scorecard_wk)
//              into motive_records (kind,id). Each endpoint is optional: one the plan/key doesn't allow is noted in counts.skipped.
// The Motive API key lives in sm_private_settings (MOTIVE_API_KEY) and never leaves the server.
// Called by pg_cron with header x-sync-token = MOTIVE_SYNC_TOKEN.
// X-Time-Zone must be a Rails time zone name ("Pacific Time (US & Canada)"); Motive rejects IANA names like America/Los_Angeles with 400 "invalid time zone".
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
const API = "https://api.gomotive.com";
const num = (v: any) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));
const nm = (d: any) => (d ? [d.first_name, d.last_name].filter(Boolean).join(" ") || d.username || null : null);
const unwrap = (x: any, k: string) => (x && x[k]) || x;
Deno.serve(async (req: Request) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: st } = await sb.from("sm_private_settings").select("name,value").in("name", ["MOTIVE_API_KEY", "MOTIVE_SYNC_TOKEN"]);
  const key = st?.find((x: any) => x.name === "MOTIVE_API_KEY")?.value, tok = st?.find((x: any) => x.name === "MOTIVE_SYNC_TOKEN")?.value;
  if (!tok || req.headers.get("x-sync-token") !== tok) return out({ message: "not allowed" }, 403);
  if (!key) return out({ ok: false, message: "Motive API key is not set yet" });
  const modes = (new URL(req.url).searchParams.get("mode") || "now").split(",");
  const get = async (path: string) => {
    const r = await fetch(API + path, { headers: { "X-Api-Key": key, Accept: "application/json", "X-Time-Zone": "Pacific Time (US & Canada)" } });
    const t = await r.text();
    if (!r.ok) throw new Error(`Motive ${r.status} on ${path.split("?")[0]}: ${t.slice(0, 200)}`);
    return JSON.parse(t);
  };
  const pages = async (path: string, listKey: string, max = 20) => {
    const all: any[] = [];
    for (let p = 1; p <= max; p++) {
      const j = await get(path + (path.includes("?") ? "&" : "?") + `per_page=100&page_no=${p}`);
      const list = j[listKey] || [];
      all.push(...list);
      const pg = j.pagination;
      if (list.length < 100 || (pg && p * 100 >= Number(pg.total || 0))) break; // a full page with no paging info: ask for the next one
    }
    return all;
  };
  const counts: Record<string, any> = {};
  const errors: string[] = [];
  const today = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  const yest = new Date(today.getTime() - 86400000);
  const pick = (o: any, ...ks: string[]) => { for (const k of ks) { const v = k.split(".").reduce((a: any, p) => (a == null ? a : a[p]), o); if (v != null && v !== "") return v; } return null; };
  // drivers' license numbers, phones and emails stay in Motive (removed at any depth); plates and VINs of trucks are kept
  const scrub = (x: any): any => { if (Array.isArray(x)) return x.map(scrub); if (x && typeof x === "object") { for (const k of Object.keys(x)) { if (/license_number|drivers_license|phone|email|password|ssn|birth/i.test(k)) delete x[k]; else x[k] = scrub(x[k]); } } return x; };
  const pullKind = async (kind: string, path: string, lk: string, ik: string, max: number) => {
    const list = (await pages(path, lk, max)).map((x: any) => unwrap(x, ik)).filter((x: any) => x && x.id != null).map(scrub);
    const rows = list.map((x: any) => ({ kind, id: String(x.id),
      at: pick(x, "start_time", "start_date", "purchased_at", "transaction_time", "time", "date", "created_at", "updated_at"),
      vehicle_id: num(pick(x, "vehicle.id", "vehicle_id")), driver_name: nm(x.driver) ?? (kind === "users" || kind === "available_time" ? nm(x) : null), data: x, updated_at: new Date().toISOString() }));
    for (let i = 0; i < rows.length; i += 500) { const { error } = await sb.from("motive_records").upsert(rows.slice(i, i + 500)); if (error) throw new Error(kind + ": " + error.message); }
    return rows.length;
  };
  // trips, idling, safety and speeding events of a past date range (Motive allows 30 days per ask) -> the truck History timeline for older days
  const pullPast = async (a: string, b: string) => {
    const r: Record<string, number> = {};
    for (const [kind, path, lk, ik] of [["driving_periods", "/v1/driving_periods", "driving_periods", "driving_period"], ["idle_events", "/v1/idle_events", "idle_events", "idle_event"],
      ["driver_performance_events", "/v2/driver_performance_events", "driver_performance_events", "driver_performance_event"], ["speeding_events", "/v1/speeding_events", "speeding_events", "speeding_event"]]) {
      try { r[kind] = await pullKind(kind, `${path}?start_date=${a}&end_date=${b}`, lk, ik, 20); } catch (e) { r[kind] = -1; errors.push(String((e as Error).message).slice(0, 160)); }
    }
    return r;
  };
  try {
    if (modes.includes("now") || modes.includes("history")) {
      const vs = await pages("/v2/vehicle_locations", "vehicles");
      const rows = vs.map((x: any) => {
        const v = unwrap(x, "vehicle"), c = v.current_location || {}, d = v.current_driver;
        return { id: v.id, number: v.number ?? null, make: v.make ?? null, model: v.model ?? null, year: v.year != null ? String(v.year) : null, vin: v.vin ?? null,
          plate: v.license_plate_number ?? null, status: v.status ?? null, driver_name: nm(d), last_lat: num(c.lat), last_lon: num(c.lon), last_speed: num(c.speed),
          last_bearing: num(c.bearing), last_type: c.type ?? null, last_description: c.description ?? null, last_located_at: c.located_at ?? null,
          odometer: num(c.odometer ?? c.true_odometer), engine_hours: num(c.engine_hours ?? c.true_engine_hours), fuel_pct: num(c.fuel_primary_remaining_percentage ?? c.fuel),
          raw: v, updated_at: new Date().toISOString() };
      });
      if (rows.length) { const { error } = await sb.from("motive_vehicles").upsert(rows); if (error) errors.push(error.message); }
      const pts = rows.filter((r: any) => r.last_lat != null && r.last_located_at).map((r: any) => ({ vehicle_id: r.id, located_at: r.last_located_at, lat: r.last_lat, lon: r.last_lon,
        speed: r.last_speed, bearing: r.last_bearing, odometer: r.odometer, engine_hours: r.engine_hours, fuel_pct: r.fuel_pct, type: r.last_type, description: r.last_description, driver_name: r.driver_name }));
      if (pts.length) { const { error } = await sb.from("motive_locations").upsert(pts, { ignoreDuplicates: true }); if (error) errors.push(error.message); }
      counts.vehicles = rows.length;
      if (modes.includes("history")) {
        let n = 0;
        for (const r of rows) {
          let list: any[] = [];
          try {
            const j = await get(`/v3/vehicle_locations/${r.id}?start_date=${ymd(yest)}&end_date=${ymd(today)}`);
            list = j.vehicle_locations || j.locations || [];
          } catch (_) {
            for (const d of [yest, today]) {
              try { const j = await get(`/v1/vehicle_locations/${r.id}?date=${ymd(d)}`); list.push(...(Array.isArray(j) ? j : j.vehicle_locations || [])); } catch (e) { errors.push(String((e as Error).message)); }
            }
          }
          const ps = list.map((x: any) => unwrap(x, "vehicle_location")).filter((l: any) => l && l.lat != null && l.located_at).map((l: any) => ({
            vehicle_id: r.id, located_at: l.located_at, lat: num(l.lat), lon: num(l.lon), speed: num(l.speed), bearing: num(l.bearing), odometer: num(l.odometer ?? l.true_odometer),
            engine_hours: num(l.engine_hours ?? l.true_engine_hours), fuel_pct: num(l.fuel_primary_remaining_percentage ?? l.fuel), battery_voltage: num(l.battery_voltage),
            type: l.type ?? null, description: l.description ?? null, driver_name: nm(l.driver) ?? r.driver_name, raw: l }));
          for (let i = 0; i < ps.length; i += 500) { const { error } = await sb.from("motive_locations").upsert(ps.slice(i, i + 500)); if (error) errors.push(error.message); }
          n += ps.length;
        }
        counts.history_points = n;
      }
    }
    // backfill -> past GPS breadcrumbs from Motive, one truck-day per call to Motive, thinned to one point every 20 s (plus every stop/start), no raw copy.
    //   ?mode=backfill&vid=..&from=YYYY-MM-DD&to=YYYY-MM-DD  -> those days for one truck (used by the History page when a day has no route yet)
    //   ?mode=backfill (no vid)                               -> walks every truck back to the day it joined Motive (motive_backfill keeps the place)
    if (modes.includes("backfill")) {
      const u = new URL(req.url), t0 = Date.now(), per: Record<string, number> = {};
      const fetchDay = async (vid: number, day: string) => {
        const j = await get(`/v3/vehicle_locations/${vid}?start_date=${day}&end_date=${day}`);
        const list = (j.vehicle_locations || j.locations || []).map((x: any) => unwrap(x, "vehicle_location"))
          .filter((l: any) => l && l.located_at && num(l.lat) != null && num(l.lon) != null && Math.abs(Number(l.lat)) > 1 && Math.abs(Number(l.lon)) > 1 && Math.abs(Number(l.lat)) <= 90 && Math.abs(Number(l.lon)) <= 180)
          .sort((a: any, b: any) => new Date(a.located_at).getTime() - new Date(b.located_at).getTime());
        const keep: any[] = []; let lastT = 0;
        list.forEach((l: any, i: number) => { const t = new Date(l.located_at).getTime();
          if (i === 0 || i === list.length - 1 || l.type !== "breadcrumb" || t - lastT >= 20000) { keep.push(l); lastT = t; } });
        const rows = keep.map((l: any) => ({ vehicle_id: vid, located_at: l.located_at, lat: num(l.lat), lon: num(l.lon), speed: num(l.speed), bearing: num(l.bearing),
          odometer: num(l.odometer ?? l.true_odometer), engine_hours: num(l.engine_hours ?? l.true_engine_hours), type: l.type ?? null, description: l.description ?? null, driver_name: nm(l.driver), raw: null }));
        for (let i = 0; i < rows.length; i += 500) { const { error } = await sb.from("motive_locations").upsert(rows.slice(i, i + 500), { ignoreDuplicates: true }); if (error) throw new Error(error.message); }
        return rows.length;
      };
      const vid = num(u.searchParams.get("vid"));
      if (vid) {
        const from = u.searchParams.get("from") || ymd(yest), to = u.searchParams.get("to") || from;
        for (let d = new Date(from + "T12:00:00Z"); ymd(d) <= to && Date.now() - t0 < 120000; d = new Date(d.getTime() + 86400000)) {
          try { per[ymd(d)] = await fetchDay(vid, ymd(d)); } catch (e) { per[ymd(d)] = -1; errors.push(String((e as Error).message).slice(0, 160)); }
        }
        counts.backfill = per;
        if (u.searchParams.get("trips") !== "0") counts.past = await pullPast(from, to);
      } else {
        let { data: st } = await sb.from("motive_backfill").select("*");
        if (!st || !st.length) {
          const { data: vs } = await sb.from("motive_records").select("id,data").eq("kind", "vehicles");
          const init = (vs || []).map((v: any) => ({ vehicle_id: Number(v.id), cursor_day: ymd(new Date(today.getTime() - 2 * 86400000)), floor_day: String(v.data?.created_at || "2025-01-01").slice(0, 10) }));
          if (init.length) await sb.from("motive_backfill").upsert(init);
          st = init as any;
        }
        // row 0 walks Motive's trips and events back 30 days per run
        let tc = (st || []).find((x: any) => Number(x.vehicle_id) === 0);
        if (!tc) { const fl = (st || []).map((x: any) => String(x.floor_day)).sort()[0] || "2025-01-01"; tc = { vehicle_id: 0, cursor_day: ymd(new Date(today.getTime() - 31 * 86400000)), floor_day: fl, points: 0, days_done: 0, done: false } as any; await sb.from("motive_backfill").upsert(tc); }
        if (!tc.done) { const b = String(tc.cursor_day), a0 = ymd(new Date(new Date(b + "T12:00:00Z").getTime() - 29 * 86400000)), a = a0 < String(tc.floor_day) ? String(tc.floor_day) : a0;
          counts.past = await pullPast(a, b); const nc = ymd(new Date(new Date(a + "T12:00:00Z").getTime() - 86400000));
          await sb.from("motive_backfill").update({ cursor_day: nc, days_done: Number(tc.days_done || 0) + 30, done: nc < String(tc.floor_day), updated_at: new Date().toISOString() }).eq("vehicle_id", 0); }
        let n = 0;
        for (const r of (st || []).filter((x: any) => !x.done && Number(x.vehicle_id) !== 0)) {
          let cur = String(r.cursor_day), pts = 0, days = 0, err: string | null = null;
          while (cur >= String(r.floor_day) && Date.now() - t0 < 110000) {
            try { pts += await fetchDay(Number(r.vehicle_id), cur); days++; } catch (e) { err = String((e as Error).message).slice(0, 200); break; }
            cur = ymd(new Date(new Date(cur + "T12:00:00Z").getTime() - 86400000));
          }
          await sb.from("motive_backfill").update({ cursor_day: cur, points: Number(r.points || 0) + pts, days_done: Number(r.days_done || 0) + days, done: cur < String(r.floor_day), last_error: err, updated_at: new Date().toISOString() }).eq("vehicle_id", r.vehicle_id);
          n += days; if (Date.now() - t0 >= 110000) break;
        }
        counts.backfill_days = n;
      }
    }
    // media -> read-only look at what Motive returns for one safety event's camera clip (keys and hosts only, no links kept)
    if (modes.includes("media")) {
      const eid = new URL(req.url).searchParams.get("eid") || "", vq = new URL(req.url).searchParams.get("vid") || "", dq = new URL(req.url).searchParams.get("day") || "", out2: Record<string, any> = {};
      const shape = (o: any, d = 0): any => (o && typeof o === "object" && d < 4 ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" && /^https?:/.test(v) ? "url:" + new URL(v).host : shape(v, d + 1)])) : typeof o);
      if (vq && dq) {
        for (const mr of ["true", "false"]) {
          try { const j = await get(`/v2/driver_performance_events?vehicle_ids[]=${vq}&start_date=${dq}&end_date=${dq}&media_required=${mr}&per_page=5`);
            const l = (j.driver_performance_events || []).map((x: any) => unwrap(x, "driver_performance_event"));
            out2["list_media_" + mr] = l.slice(0, 2).map((x: any) => ({ id: x.id, cm: shape(x.camera_media) })); } catch (e) { out2["list_media_" + mr] = String((e as Error).message).slice(0, 120); }
        }
      } else for (const path of [`/v2/driver_performance_events/${eid}`, `/v2/camera_media/${eid}`]) {
        try { const j = await get(path); out2[path.split("?")[0]] = shape(j.driver_performance_event?.camera_media ?? j.camera_media ?? j); } catch (e) { out2[path.split("?")[0]] = String((e as Error).message).slice(0, 120); }
      }
      counts.media = out2;
    }
    // clips -> copy the dashcam videos and pictures of safety events into the private motive-media bucket, so the CRM plays them without Motive's site.
    // with vid/from/to: that truck and those days; with recent=1: the last 3 days; otherwise one 30-day window further back each run (motive_media_state)
    if (modes.includes("clips")) {
      const u = new URL(req.url), t1 = Date.now(), vq = num(u.searchParams.get("vid"));
      let a = u.searchParams.get("from"), b = u.searchParams.get("to") || a, state: any = null;
      if (!a && u.searchParams.get("recent") === "1") { a = ymd(new Date(today.getTime() - 3 * 86400000)); b = ymd(today); }
      if (!a) { const { data } = await sb.from("motive_media_state").select("*").eq("id", 1).maybeSingle(); state = data;
        if (state && !state.done) { b = String(state.cursor_day); const a0 = ymd(new Date(new Date(b + "T12:00:00Z").getTime() - 29 * 86400000)); a = a0 < String(state.floor_day) ? String(state.floor_day) : a0; } }
      const { data: tot } = await sb.from("motive_media_state").select("bytes").eq("id", 1).maybeSingle();
      let used = Number(tot?.bytes || 0); const CAP = 40 * 1024 * 1024 * 1024; // stop well inside the plan's included storage
      const res: Record<string, any> = { from: a, to: b, events: 0, with_media: 0, copied: 0, bytes: 0, failed: 0, complete: true };
      if (a && b && used < CAP) {
        const evs = (await pages(`/v2/driver_performance_events?start_date=${a}&end_date=${b}&media_required=true${vq ? `&vehicle_ids[]=${vq}` : ""}`, "driver_performance_events", 30))
          .map((x: any) => unwrap(x, "driver_performance_event")).filter((x: any) => x && x.id != null);
        res.events = evs.length;
        const jobs: any[] = [];
        for (const ev of evs) {
          const cm = ev.camera_media || {}; let hasM = false;
          for (const [grp, ext] of [["downloadable_videos", "mp4"], ["downloadable_images", "jpg"]]) {
            const o = cm[grp] || {}, ks = Object.keys(o).filter((k) => typeof o[k] === "string" && /^https:\/\//.test(o[k]));
            for (const k of ks) {
              if (/enhanced/.test(k) && ks.includes(k.replace("enhanced", "plain"))) continue; // the plain copy is enough
              let host = ""; try { host = new URL(o[k]).host; } catch (_) { continue; }
              if (!/(\.amazonaws\.com|\.gomotive\.com|\.keeptruckin\.com|\.cloudfront\.net)$/.test(host)) continue;
              hasM = true; jobs.push({ ev, kind: k.replace(/_url$/, ""), ext, url: o[k] });
            }
          }
          if (hasM) res.with_media++;
        }
        const have = new Set<string>();
        const ids = [...new Set(jobs.map((j) => String(j.ev.id)))];
        for (let i = 0; i < ids.length; i += 200) { const { data } = await sb.from("motive_media").select("event_id,kind").in("event_id", ids.slice(i, i + 200)); (data || []).forEach((r: any) => have.add(r.event_id + "|" + r.kind)); }
        const todo = jobs.filter((j) => !have.has(String(j.ev.id) + "|" + j.kind));
        const one = async (j: any) => {
          try {
            const r = await fetch(j.url); if (!r.ok) throw new Error("download " + r.status);
            const buf = new Uint8Array(await r.arrayBuffer()); if (!buf.length || buf.length > 50 * 1024 * 1024) throw new Error("size " + buf.length);
            const st0 = String(j.ev.start_time || "").slice(0, 10) || "unknown", vid = num(j.ev.vehicle?.id ?? j.ev.vehicle_id);
            const path = `${vid || "x"}/${st0}/${j.ev.id}/${j.kind}.${j.ext}`;
            const up = await sb.storage.from("motive-media").upload(path, buf, { contentType: j.ext === "mp4" ? "video/mp4" : "image/jpeg", upsert: true });
            if (up.error) throw new Error(up.error.message);
            const { error } = await sb.from("motive_media").upsert({ event_id: String(j.ev.id), kind: j.kind, vehicle_id: vid, at: j.ev.start_time ?? null, ev_type: j.ev.type ?? null, ext: j.ext, path, bytes: buf.length });
            if (error) throw new Error(error.message);
            res.copied++; res.bytes += buf.length; used += buf.length;
          } catch (e) { res.failed++; if (errors.length < 8) errors.push("clip " + j.ev.id + ": " + String((e as Error).message).slice(0, 120)); }
        };
        for (let i = 0; i < todo.length; i += 4) {
          if (Date.now() - t1 > 95000 || used >= CAP) { res.complete = false; break; }
          await Promise.all(todo.slice(i, i + 4).map(one));
        }
      }
      if (used >= CAP) res.capped = true;
      const { data: s2 } = await sb.from("motive_media_state").select("copied,bytes").eq("id", 1).maybeSingle();
      const upd: any = { bytes: Number(s2?.bytes || 0) + res.bytes, copied: Number(s2?.copied || 0) + res.copied, updated_at: new Date().toISOString() };
      if (state && !state.done && res.complete && a) { const nc = ymd(new Date(new Date(a + "T12:00:00Z").getTime() - 86400000)); upd.cursor_day = nc; upd.done = nc < String(state.floor_day); }
      if (state && !res.complete && res.failed && !res.copied) upd.last_error = errors[errors.length - 1] || null;
      await sb.from("motive_media_state").update(upd).eq("id", 1);
      counts.clips = res;
    }
    if (modes.includes("faults")) {
      const fs = await pages(`/v1/fault_codes?start_date=${ymd(new Date(today.getTime() - 30 * 86400000))}&end_date=${ymd(today)}`, "fault_codes");
      const rows = fs.map((x: any) => { const f = unwrap(x, "fault_code"); return { id: f.id, vehicle_id: f.vehicle?.id ?? null, code: f.code ?? null, code_label: f.code_label ?? null,
        description: f.code_description ?? f.description ?? null, status: f.status ?? null, type: f.type ?? null, source: f.source_address_label ?? f.source ?? null,
        first_observed_at: f.first_observed_at ?? null, last_observed_at: f.last_observed_at ?? null, raw: f, updated_at: new Date().toISOString() }; }).filter((r: any) => r.id);
      if (rows.length) { const { error } = await sb.from("motive_faults").upsert(rows); if (error) errors.push(error.message); }
      counts.faults = rows.length;
    }
    if (modes.includes("hos")) {
      const ls = await pages(`/v1/logs?start_date=${ymd(new Date(today.getTime() - 14 * 86400000))}&end_date=${ymd(today)}`, "logs");
      const rows = ls.map((x: any) => { const l = unwrap(x, "log"); return { id: l.id, driver_id: l.driver?.id ?? null, driver_name: nm(l.driver), log_date: l.date ?? null,
        vehicle_numbers: (l.vehicles || []).map((v: any) => unwrap(v, "vehicle")?.number).filter(Boolean).join(", ") || null, distance: num(l.total_miles ?? l.distance), raw: l,
        updated_at: new Date().toISOString() }; }).filter((r: any) => r.id);
      if (rows.length) { const { error } = await sb.from("motive_hos_logs").upsert(rows); if (error) errors.push(error.message); }
      counts.hos_logs = rows.length;
    }
    if (modes.includes("extra")) {
      const s = ymd(new Date(today.getTime() - 30 * 86400000)), s88 = ymd(new Date(today.getTime() - 88 * 86400000)), e = ymd(today), skipped: Record<string, string> = {};
      const full = new URL(req.url).searchParams.get("full") === "1" || (today.getHours() === 3 && today.getMinutes() < 30);
      const sl = full ? ymd(new Date(today.getTime() - 90 * 86400000)) : s; // the nightly full run reaches 90 days back (Motive's coaching list goes back that far); trips allow 30 days at most
      const SRC: [string, string, string, string, number][] = [
        ["users", "/v1/users?status=active", "users", "user", 5],
        ["driving_periods", `/v1/driving_periods?start_date=${s}&end_date=${e}`, "driving_periods", "driving_period", 20],
        ["idle_events", `/v1/idle_events?start_date=${sl}&end_date=${e}`, "idle_events", "idle_event", 20],
        ["fuel_purchases", `/v1/fuel_purchases?start_date=${s}&end_date=${e}`, "fuel_purchases", "fuel_purchase", 10],
        ["driver_performance_events", `/v2/driver_performance_events?start_date=${sl}&end_date=${e}`, "driver_performance_events", "driver_performance_event", 10],
        ["speeding_events", `/v1/speeding_events?start_date=${sl}&end_date=${e}`, "speeding_events", "speeding_event", 10],
        ["vehicles", "/v1/vehicles", "vehicles", "vehicle", 5],
        ["eld_devices", "/v1/eld_devices", "eld_devices", "eld_device", 5],
        ["dispatches", `/v1/dispatches`, "dispatches", "dispatch", 5],
        ["documents", `/v1/documents`, "documents", "document", 5],
        ["form_entries", `/v1/form_entries?start_date=${s}&end_date=${e}`, "form_entries", "form_entry", 5],
        ["inspection_reports", `/v1/inspection_reports?start_date=${s}&end_date=${e}`, "inspection_reports", "inspection_report", 10],
        ["ifta_trips", `/v1/ifta/trips?start_date=${s88}&end_date=${e}`, "ifta_trips", "ifta_trip", 20],
        ["geofences", "/v1/geofences", "geofences", "geofence", 5],
        ["available_time", "/v1/available_time", "users", "user", 5],
      ];
      for (const [kind, path, lk, ik, max] of SRC) {
        try { counts[kind] = await pullKind(kind, path, lk, ik, max); } catch (er) { skipped[kind] = String((er as Error).message).slice(0, 120); }
      }
      // fuel + idle per truck per day (Motive's Fuel pages), and the safety score (Motive's Safety pages)
      const days = full ? 35 : 3; let nu = 0, ns = 0;
      for (let i = 0; i < days; i++) {
        const d = ymd(new Date(today.getTime() - i * 86400000));
        try {
          // v1 honors the dates (v2 always answers the last 7 days)
          const list = (await pages(`/v1/vehicle_utilization?start_date=${d}&end_date=${d}`, "vehicle_idle_rollups", 3)).map((x: any) => unwrap(x, "vehicle_idle_rollup"));
          const rows = list.filter((x: any) => x && x.vehicle && x.vehicle.id).map((x: any) => ({ kind: "vutil_day", id: x.vehicle.id + ":" + d, at: d + "T12:00:00-08:00", vehicle_id: x.vehicle.id, driver_name: null, data: { ...x, date: d }, updated_at: new Date().toISOString() }));
          if (rows.length) { const { error } = await sb.from("motive_records").upsert(rows); if (error) errors.push("vutil: " + error.message); }
          nu += rows.length;
        } catch (er) { skipped.vutil_day = String((er as Error).message).slice(0, 120); break; }
      }
      counts.vutil_day = nu;
      const monday = (d: Date) => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
      const wk0 = monday(today), weeks = full ? 13 : 2;
      const sc: [string, string, string][] = [["scorecard_4w", ymd(new Date(today.getTime() - 27 * 86400000)), e]];
      for (let w = 0; w < weeks; w++) { const a = new Date(wk0.getTime() - w * 7 * 86400000), b = new Date(a.getTime() + 6 * 86400000); sc.push(["scorecard_wk", ymd(a), ymd(b)]); }
      for (const [kind, a, b] of sc) {
        try {
          const list = (await pages(`/v1/scorecard_summary?start_date=${a}&end_date=${b}`, "driver_performance_rollups", 3)).map((x: any) => unwrap(x, "driver_performance_rollup"));
          const rows = list.map((x: any) => ({ kind, id: (kind === "scorecard_4w" ? "" : a + ":") + String(x.driver?.id ?? "unidentified"), at: a + "T12:00:00-08:00", vehicle_id: null,
            driver_name: nm(x.driver) ?? "Unidentified", data: { ...x, driver: x.driver ? { id: x.driver.id, first_name: x.driver.first_name, last_name: x.driver.last_name } : null, start: a, end: b }, updated_at: new Date().toISOString() }));
          if (rows.length) { const { error } = await sb.from("motive_records").upsert(rows); if (error) errors.push("score: " + error.message); }
          ns += rows.length;
        } catch (er) { skipped.scorecard = String((er as Error).message).slice(0, 120); break; }
      }
      counts.scorecard = ns;
      if (Object.keys(skipped).length) counts.skipped = skipped;
    }
  } catch (e) { errors.push(String((e as Error).message || e)); }
  await sb.from("motive_sync_log").insert({ mode: modes.join(","), ok: !errors.length, message: errors.join(" | ").slice(0, 900) || null, counts });
  await sb.from("motive_sync_log").delete().lt("at", new Date(Date.now() - 7 * 86400000).toISOString());
  return out({ ok: !errors.length, counts, errors });
});
