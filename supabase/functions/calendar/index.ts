import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
// Jobs, surveys and box deliveries as a calendar that Google Calendar, an iPhone or Outlook can subscribe to.
// The link holds a long secret (My Account, Calendar on your phone); a new link or "Turn off" ends the old one. Read only, no prices.
const esc = (s: unknown) => String(s ?? "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
const enc = new TextEncoder();
// a line may hold 75 bytes; the rest goes on the next line after a space
const fold = (l: string) => { let out = "", n = 0; for (const c of l) { const b = enc.encode(c).length; if (n + b > 73) { out += "\r\n "; n = 1; } out += c; n += b; } return out; };
const ymd = (d: string) => d.slice(0, 10).replace(/-/g, "");
const next = (d: string) => { const x = new Date(d.slice(0, 10) + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString(); };
Deno.serve(async (req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("GET only", { status: 405 });
  const k = (new URL(req.url).searchParams.get("k") || "").replace(/\.ics$/, "");
  const gone = () => new Response("This calendar link is no longer in use.", { status: 404 });
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(k)) return gone();
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await db.rpc("crm_calendar_feed", { p_token: k });
  if (error) { console.error(error.message); return new Response("Please try again later.", { status: 503 }); }
  if (!data) return gone();
  const now = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Moving CRM//Jobs//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:" + esc(data.name), "X-WR-TIMEZONE:America/Los_Angeles", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
  for (const e of data.events) {
    L.push("BEGIN:VEVENT", "UID:" + e.uid + "@moving-crm", "DTSTAMP:" + now);
    if (e.start) L.push("DTSTART:" + e.start, "DTEND:" + e.end); else L.push("DTSTART;VALUE=DATE:" + ymd(e.d), "DTEND;VALUE=DATE:" + ymd(next(e.d2 || e.d)), "TRANSP:TRANSPARENT");
    L.push("SUMMARY:" + esc(e.title));
    if (e.loc) L.push("LOCATION:" + esc(e.loc));
    if (e.txt) L.push("DESCRIPTION:" + esc(e.txt));
    L.push("END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return new Response(req.method === "HEAD" ? null : L.map(fold).join("\r\n") + "\r\n", { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=300", "X-Robots-Tag": "noindex" } });
});
