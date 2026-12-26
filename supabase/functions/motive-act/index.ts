import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
// Sends what the office asks for in the CRM's Fleet & GPS page to Motive, one row of crm_fleet_motive_req at a time:
//  video -> ask a truck's dash cam for a past minute; image -> a picture from the camera now; both end up in the private motive-media bucket
//  timeline -> read only: which hours the camera still has, and the month's video minutes left
//  geo_add / geo_edit -> geofences; message -> a message in the Motive Driver app
// {tick:true} (every 2 minutes, only when something is waiting) looks again at videos and pictures Motive had not finished.
// Called only by the database (crm_fleet_motive_send, crm_fleet_motive_tick) with header x-sync-token = MOTIVE_SYNC_TOKEN. The Motive key never leaves the server.
// A row is claimed before anything is sent, so a repeated call can't ask Motive twice.
const out = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
const API = "https://api.gomotive.com";
const CAMS = ["front_facing", "driver_facing", "side_left", "side_right", "rear"];
const HOSTS = /(\.amazonaws\.com|\.gomotive\.com|\.keeptruckin\.com|\.cloudfront\.net)$/;
class Refused extends Error {}
Deno.serve(async (req: Request) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: st } = await sb.from("sm_private_settings").select("name,value").in("name", ["MOTIVE_API_KEY", "MOTIVE_SYNC_TOKEN"]);
  const key = st?.find((x: any) => x.name === "MOTIVE_API_KEY")?.value, tok = st?.find((x: any) => x.name === "MOTIVE_SYNC_TOKEN")?.value;
  if (!tok || req.headers.get("x-sync-token") !== tok) return out({ message: "not allowed" }, 403);
  const body = await req.json().catch(() => ({}));
  const call = async (method: string, path: string, data?: unknown, extra: Record<string, string> = {}) => {
    const r = await fetch(API + path, { method, headers: { "X-Api-Key": key, Accept: "application/json", "Content-Type": "application/json", "X-Time-Zone": "Pacific Time (US & Canada)", ...extra }, body: data === undefined ? undefined : JSON.stringify(data) });
    const t = await r.text(); let j: any = {}; try { j = JSON.parse(t); } catch (_) { /* not JSON */ }
    if (!r.ok) {
      const why = String(j.error_message || j.message || j.error || (Array.isArray(j.errors) ? j.errors.map((e: any) => e.message || e).join("; ") : "") || t).slice(0, 220);
      throw new Refused(r.status === 401 || r.status === 403 ? "Motive does not allow this for your account or key: " + why : r.status === 429 ? "Motive's limit was reached: " + why : `Motive said no (${r.status}): ${why}`);
    }
    return j;
  };
  const set = (id: string, u: Record<string, unknown>) => sb.from("crm_fleet_motive_req").update({ ...u, updated_at: new Date().toISOString() }).eq("id", id);
  // copies one finished video or picture into the CRM's own storage
  const keep = async (row: any, pos: string, url: string, ext: string) => {
    const u = new URL(url); if (u.protocol !== "https:" || !HOSTS.test(u.host)) throw new Error("unexpected file address");
    const r = await fetch(url); if (!r.ok) throw new Error("download " + r.status);
    const buf = new Uint8Array(await r.arrayBuffer()); if (!buf.length || buf.length > 200 * 1024 * 1024) throw new Error("size " + buf.length);
    const kind = pos + (ext === "mp4" ? "_plain" : "_jpg"), path = `${row.vehicle_id}/requests/${row.id}/${kind}.${ext}`;
    const up = await sb.storage.from("motive-media").upload(path, buf, { contentType: ext === "mp4" ? "video/mp4" : "image/jpeg", upsert: true });
    if (up.error) throw new Error(up.error.message);
    const { error } = await sb.from("motive_media").upsert({ event_id: "req-" + row.id, kind, vehicle_id: row.vehicle_id, at: row.p.start || row.at, ev_type: "request", ext, path, bytes: buf.length });
    if (error) throw new Error(error.message);
  };
  const checkVideo = async (row: any) => {
    const j = await call("GET", "/v1/video_recall_requests/" + encodeURIComponent(row.result.motive_id)), v = j.video_recall_request || j.data || j;
    const cams = v.cameras || [], got: string[] = row.result.got || []; let bad = 0; const why: string[] = [];
    for (const c of cams) {
      const pos = CAMS.includes(c.position) ? c.position : "front_facing";
      if (got.includes(pos)) continue;
      if (c.download_url) { try { await keep(row, pos, c.download_url, "mp4"); got.push(pos); } catch (e) { why.push(String((e as Error).message)); } }
      else if (/fail|error|cancel|unavail|expired|not_/i.test(String(c.status || ""))) { bad++; why.push(pos.replace("_", " ") + ": " + c.status); }
    }
    const result = { ...row.result, got, motive_status: v.status, note: why.join("; ").slice(0, 300) || null };
    if (cams.length && got.length === cams.length) await set(row.id, { status: "done", result });
    else if (cams.length && got.length + bad === cams.length || /fail|cancel|expired/i.test(String(v.status || ""))) await set(row.id, got.length ? { status: "done", result } : { status: "failed", result, error: "The camera could not send this video. " + (why.join("; ") || v.status || "") });
    else if (Date.now() - new Date(row.at).getTime() > 7 * 86400000) await set(row.id, { status: got.length ? "done" : "failed", result, error: got.length ? null : "The truck's camera did not send the video within 7 days." });
    else await set(row.id, { status: "waiting", result });
  };
  const checkImage = async (row: any) => {
    const j = await call("GET", `/v1/image_captures/${encodeURIComponent(row.result.camera_type || "dashcam")}/${encodeURIComponent(row.result.motive_id)}`), v = j.image_capture || j.data || j;
    const urls = Object.entries(v.images || {}).filter(([, x]: any) => x && x.url) as [string, any][];
    if (urls.length) { for (const [k, x] of urls) await keep(row, CAMS.includes(k) ? k : row.p.position, x.url, "jpg"); await set(row.id, { status: "done", result: { ...row.result, got: urls.map((u) => u[0]) } }); return true; }
    if (/fail|error|timeout|unavail/i.test(String(v.status || "")) || Date.now() - new Date(row.at).getTime() > 1800000) { await set(row.id, { status: "failed", error: "The camera did not send a picture. The truck is probably switched off." }); return true; }
    return false;
  };
  const run = async (id: string) => {
    const { data: c } = await sb.from("crm_fleet_motive_req").update({ status: "working", updated_at: new Date().toISOString() }).eq("id", id).eq("status", "queued").select("*");
    const row: any = c && c[0]; if (!row) return "skipped";
    try {
      if (!key) throw new Refused("The Motive key is not saved in the CRM yet.");
      const p = row.p || {};
      if (row.kind === "timeline") {
        let j: any = {}, err = ""; try { j = await call("GET", "/v1/video_recall_requests/vehicles/available_timelines?vehicle_number=" + encodeURIComponent(p.number)); } catch (e) { err = (e as Error).message; }
        let q = j.quota_info; if (!q) { const z = await call("GET", "/v1/video_recall_requests/quota"); q = z.quota_info || z; }
        await set(id, { status: "done", result: { quota: q, spans: (j.available_timelines || []).slice(-60), note: err || null } });
      } else if (row.kind === "video") {
        const j = await call("POST", "/v1/video_recall_requests", { start_time: p.start, duration: p.minutes, vehicle_number: p.number, recall_type: "regular", camera_positions: p.cameras });
        const v = j.video_recall_request || j.data || j;
        if (v.id == null) throw new Error("Motive took the request but gave no number for it: " + JSON.stringify(j).slice(0, 160));
        await set(id, { status: "waiting", result: { motive_id: String(v.id), got: [] } });
      } else if (row.kind === "image") {
        const j = await call("POST", "/v1/image_captures", { vehicle_id: row.vehicle_id, position: p.position }), v = j.image_capture || j.data || j;
        if (v.request_id == null) throw new Error("Motive took the request but gave no number for it");
        const result = { motive_id: String(v.request_id), camera_type: v.camera_type || "dashcam" };
        await set(id, { status: "waiting", result });
        for (let i = 0; i < 12; i++) { await new Promise((z) => setTimeout(z, 5000)); try { if (await checkImage({ ...row, result })) break; } catch (_) { /* looked at again by the 2-minute check */ } }
      } else if (row.kind === "geo_add") {
        const j = await call("POST", "/v1/geofences/circular", { name: p.name, category: p.category, address: p.address, radius_in_meters: p.radius, centre_lat: p.lat, centre_lon: p.lon, status: "active", description: p.note || "" }), g = j.geofence || j.data || j;
        if (g.id != null) await sb.from("crm_fleet_geo").update({ motive_id: g.id }).eq("id", p.geo_id);
        await set(id, { status: "done", result: { motive_id: g.id ?? null } });
      } else if (row.kind === "geo_edit") {
        await call("PUT", "/v1/geofences/" + encodeURIComponent(p.motive_id), { name: p.name, category: p.category, address: p.address, status: p.status, description: p.note || "", location_points: p.points });
        await set(id, { status: "done", result: { motive_id: p.motive_id } });
      } else if (row.kind === "message") {
        const j = await call("POST", "/v1/messages", { recipient_id: p.recipient_id, body: p.body }, p.sender_id ? { "X-User-Id": String(p.sender_id) } : {}), m = j.message || j;
        await set(id, { status: "done", result: { motive_id: m && m.id != null ? String(m.id) : null } });
      } else throw new Error("unknown kind");
    } catch (e) {
      // a lost answer is not sent again: Motive may have it already
      await set(id, { status: "failed", error: e instanceof Refused ? e.message : "No clear answer from Motive (" + String((e as Error).message).slice(0, 200) + "). Look in Motive before asking again." });
    }
    return "ok";
  };
  if (body.id && /^[0-9a-f-]{36}$/i.test(String(body.id))) return out({ ok: true, r: await run(String(body.id)) });
  if (body.tick) {
    await sb.from("crm_fleet_motive_req").update({ status: "failed", error: "The CRM lost touch with Motive while sending. Look in Motive before asking again.", updated_at: new Date().toISOString() }).eq("status", "working").lt("updated_at", new Date(Date.now() - 300000).toISOString());
    const { data: q } = await sb.from("crm_fleet_motive_req").select("id").eq("status", "queued").lt("at", new Date(Date.now() - 60000).toISOString()).gt("at", new Date(Date.now() - 1800000).toISOString()).limit(5);
    for (const r of q || []) await run(r.id);
    const { data: w } = await sb.from("crm_fleet_motive_req").select("*").eq("status", "waiting").order("updated_at").limit(6);
    const t0 = Date.now(), errs: string[] = [];
    for (const r of w || []) {
      if (Date.now() - t0 > 100000) break;
      try { if (r.kind === "video") await checkVideo(r); else if (!(await checkImage(r))) await set(r.id, {}); }
      catch (e) { errs.push((e as Error).message); await set(r.id, Date.now() - new Date(r.at).getTime() > 7 * 86400000 ? { status: "failed", error: (e as Error).message } : {}); }
    }
    return out({ ok: true, checked: (w || []).length, errs });
  }
  return out({ message: "nothing to do" }, 400);
});
