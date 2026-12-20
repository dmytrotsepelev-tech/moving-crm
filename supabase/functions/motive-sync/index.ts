import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
// Copies Motive (fleet GPS) data into Supabase for the CRM's Fleet & GPS page:
//  now      -> vehicles + current location of every truck (every 2 minutes)
//  history  -> every GPS point of today and yesterday per truck: moving, stopped, engine on/off (every 15 minutes)
//  faults   -> engine fault codes / check engine (every 15 minutes)
//  hos      -> driver HOS logs, last 14 days (every hour)
//  extra    -> drivers, HOS clocks, trips (driving periods), idling, fuel purchases, safety events, inspections, IFTA trips, geofences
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
      if (!pg || list.length < 100 || p * 100 >= Number(pg.total || 0)) break;
    }
    return all;
  };
  const counts: Record<string, any> = {};
  const errors: string[] = [];
  const today = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  const yest = new Date(today.getTime() - 86400000);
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
      const s = ymd(new Date(today.getTime() - 30 * 86400000)), e = ymd(today), skipped: Record<string, string> = {};
      const pick = (o: any, ...ks: string[]) => { for (const k of ks) { const v = k.split(".").reduce((a: any, p) => (a == null ? a : a[p]), o); if (v != null && v !== "") return v; } return null; };
      const SRC: [string, string, string, string, number][] = [
        ["users", "/v1/users?status=active", "users", "user", 5],
        ["driving_periods", `/v1/driving_periods?start_date=${s}&end_date=${e}`, "driving_periods", "driving_period", 20],
        ["idle_events", `/v1/idle_events?start_date=${s}&end_date=${e}`, "idle_events", "idle_event", 20],
        ["fuel_purchases", `/v1/fuel_purchases?start_date=${s}&end_date=${e}`, "fuel_purchases", "fuel_purchase", 10],
        ["driver_performance_events", `/v1/driver_performance_events?start_date=${s}&end_date=${e}`, "driver_performance_events", "driver_performance_event", 10],
        ["inspection_reports", `/v1/inspection_reports?start_date=${s}&end_date=${e}`, "inspection_reports", "inspection_report", 10],
        ["ifta_trips", `/v1/ifta/trips?start_date=${s}&end_date=${e}`, "ifta_trips", "ifta_trip", 10],
        ["geofences", "/v1/geofences", "geofences", "geofence", 5],
        ["available_time", "/v1/available_time", "users", "user", 5],
      ];
      // drivers' license numbers, phones and emails stay in Motive; only names, roles, duty status and HOS clocks are copied
      const scrub = (x: any) => { for (const k of Object.keys(x)) if (/license|phone|email|password|ssn|birth/i.test(k)) delete x[k]; return x; };
      for (const [kind, path, lk, ik, max] of SRC) {
        try {
          const list = (await pages(path, lk, max)).map((x: any) => unwrap(x, ik)).filter((x: any) => x && x.id != null)
            .map((x: any) => (kind === "users" || kind === "available_time" ? scrub(x) : x));
          const rows = list.map((x: any) => ({ kind, id: String(x.id),
            at: pick(x, "start_time", "start_date", "purchased_at", "transaction_time", "time", "date", "created_at", "updated_at"),
            vehicle_id: num(pick(x, "vehicle.id", "vehicle_id")), driver_name: nm(x.driver) ?? (kind === "users" || kind === "available_time" ? nm(x) : null), data: x, updated_at: new Date().toISOString() }));
          for (let i = 0; i < rows.length; i += 500) { const { error } = await sb.from("motive_records").upsert(rows.slice(i, i + 500)); if (error) errors.push(kind + ": " + error.message); }
          counts[kind] = rows.length;
        } catch (er) { skipped[kind] = String((er as Error).message).slice(0, 120); }
      }
      if (Object.keys(skipped).length) counts.skipped = skipped;
    }
  } catch (e) { errors.push(String((e as Error).message || e)); }
  await sb.from("motive_sync_log").insert({ mode: modes.join(","), ok: !errors.length, message: errors.join(" | ").slice(0, 900) || null, counts });
  await sb.from("motive_sync_log").delete().lt("at", new Date(Date.now() - 7 * 86400000).toISOString());
  return out({ ok: !errors.length, counts, errors });
});
