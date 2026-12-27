import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
// Movers' page (crewfleet.js): one picture for a truck inspection or a fuel receipt, saved in the private crm-files bucket under fleet/crew/.
// Auth: the mover's private crew link token, checked by the database function crm_crew_fleet. Only JPG and PNG pictures.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const out = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return out({ message: "POST only" }, 405);
  try {
    const b = await req.json();
    const token = String(b.token || "");
    if (!/^[0-9a-f-]{36}$/i.test(token)) return out({ message: "Bad link" }, 400);
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: me, error: e1 } = await sb.rpc("crm_crew_fleet", { token, action: "get", p: {} });
    if (e1 || !me) return out({ message: e1?.message || "This crew link is not active." }, 403);
    // Truck papers: a link that opens one picture of the truck's own papers for ten minutes. The database says which file; drivers' and company papers never come back from it.
    if (b.doc) {
      const { data: d, error: e3 } = await sb.rpc("crm_crew_fleet", { token, action: "paper", p: { id: String(b.doc), i: Number(b.i) || 0 } });
      if (e3 || !d?.path) return out({ message: "This paper is not here any more. Go back and open the list again." }, 404);
      const { data: u, error: e4 } = await sb.storage.from("crm-files").createSignedUrl(d.path, 600);
      if (e4 || !u) return out({ message: "The paper did not open. Call the office." }, 500);
      return out({ url: u.signedUrl });
    }
    const b64 = String(b.b64 || "").replace(/^data:image\/\w+;base64,/, "");
    if (!b64 || b64.length > 9_000_000) return out({ message: "The picture is missing or too large." }, 400);
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const isJpg = bin[0] === 0xff && bin[1] === 0xd8, isPng = bin[0] === 0x89 && bin[1] === 0x50;
    if (!isJpg && !isPng) return out({ message: "Only pictures can be uploaded." }, 400);
    const day = new Date().toISOString().slice(0, 10);
    const { data: had } = await sb.storage.from("crm-files").list(`fleet/crew/${day}`, { limit: 1000 });
    if ((had || []).length >= 300) return out({ message: "Too many truck pictures today. Call the office." }, 429);
    const path = `fleet/crew/${day}/${crypto.randomUUID()}.${isJpg ? "jpg" : "png"}`;
    const { error: e2 } = await sb.storage.from("crm-files").upload(path, bin, { contentType: isJpg ? "image/jpeg" : "image/png", upsert: false });
    if (e2) return out({ message: "Upload failed: " + e2.message }, 500);
    return out({ path });
  } catch (e) {
    return out({ message: String((e as Error)?.message || e) }, 500);
  }
});
