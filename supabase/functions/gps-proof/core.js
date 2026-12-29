/* GPS proof of service: works out a truck's visit to one job from Motive's own trip log and draws the pages.
   No network and no database here, so it can be tested on its own. Every time shown is Motive's own trip start or end. */
export const YARD = [32.6655, -117.1119], TZ = "America/Los_Angeles", W = 1000, H = 1294, PX = 1400; // page units, and the width a page is drawn at
const K = PX / W;
const R0 = 250, YR = 350, LONG = 45 * 60; // metres that count as "at the address", metres that count as our yard, seconds of an unrelated stop that ends the window
const X = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const fT = (t) => new Date(t * 1000).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
export const fD = (t) => new Date(t * 1000).toLocaleDateString("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", year: "numeric" });
const fd = (t) => new Date(t * 1000).toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric" });
export const dur = (s) => { const m = Math.round(s / 60); return m >= 60 ? Math.floor(m / 60) + " h " + (m % 60) + " min" : m + " min"; };
export const dist = (a, b) => { const r = (x) => x * Math.PI / 180, dl = r(b[0] - a[0]), dg = r(b[1] - a[1]), h = Math.sin(dl / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dg / 2) ** 2; return 12742000 * Math.asin(Math.sqrt(h)); };
const feet = (m) => m < 160 ? Math.max(10, Math.round(m * 3.281 / 10) * 10) + " ft" : (m / 1609.34).toFixed(1) + " mi";
const cut = (s, n) => { s = String(s || ""); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };
const street = (a) => { const m = /^\s*(\d+)\s+(?:[NSEW]\.?\s+)?([A-Za-z0-9]{3,})/.exec(a || ""), z = /(\d{5})(?:-\d{4})?\s*$/.exec(a || ""); return m && z ? { no: +m[1], st: m[2].toLowerCase(), z: z[1] } : null; };
const ok = (p) => p && Number.isFinite(p[0]) && Math.abs(p[0]) > 1 && Math.abs(p[1]) > 1;

/* trips: [{s,e,d,la,lo,mi}] of one truck, oldest first, seconds. places: [{k,q,p:[lat,lon]|null}] */
export function visits(trips, places) {
  const seen = new Set(), T = trips.filter((t) => t.e >= t.s && ok([t.la, t.lo]) && !seen.has(t.s) && seen.add(t.s)).sort((a, b) => a.s - b.s);
  const at = (t) => { // which job address a trip ended at: within 250 m, or Motive names the same street and ZIP code close to that house number
    const p = [t.la, t.lo]; if (dist(p, YARD) < YR) return "yard"; let best = null;
    places.forEach((x, i) => { if (x.p && dist(x.p, YARD) < YR) return; const a = street(x.q), b = street(t.d), same = a && b && a.st === b.st && a.z === b.z && Math.abs(a.no - b.no) <= (x.p ? 100 : 300), d = x.p ? dist(p, x.p) : null;
      if ((d != null && d <= R0) || (same && (d == null || d < 1000))) { const v = d == null ? 200 : d; if (!best || v < best.v) best = { i, v }; } });
    return best ? best.i : "other"; };
  const S = []; T.forEach((t, i) => { const n = T[i + 1], w = at(t), l = S[S.length - 1], out = n ? n.s : null;
    if (l && l.w === w && w !== "other") { l.t1 = out; l.miles += t.mi; if (!out || out - t.e > l.best) { l.best = out ? out - t.e : 1e9; l.p = [t.la, t.lo]; l.addr = t.d; } }
    else S.push({ w, t0: t.e, t1: out, p: [t.la, t.lo], addr: t.d, best: out ? out - t.e : 1e9, miles: t.mi }); });
  // a job address counts from 5 minutes on; shorter is only a pause
  S.forEach((s) => { if (typeof s.w === "number" && s.t1 && s.t1 - s.t0 < 300) s.w = "other"; });
  return { T, S };
}
/* cut the day down to this job: back to the yard (or a long unrelated stop) before the first job address, forward the same way after the last */
export function windowOf(v) {
  const J = v.S.map((s, i) => typeof s.w === "number" ? i : -1).filter((i) => i >= 0); if (!J.length) return null;
  const edge = (s) => s.w === "yard" || (s.w === "other" && s.t1 && s.t1 - s.t0 >= LONG);
  let a = J[0], b = J[J.length - 1]; while (a > 0) { a--; if (edge(v.S[a])) break; } while (b < v.S.length - 1) { b++; if (edge(v.S[b])) break; }
  const S = v.S.slice(a, b + 1), from = a === J[0] ? S[0].t0 - 60 : S[0].t1, to = S[S.length - 1].w === "yard" || S[S.length - 1].w === "other" ? S[S.length - 1].t0 : (S[S.length - 1].t1 || S[S.length - 1].t0);
  let from2 = from; if (a === J[0]) { const t = v.T.find((x) => x.e === S[0].t0); if (t) from2 = t.s; }
  return { S, from: from2, to, T: v.T.filter((t) => t.s >= from2 - 1 && t.e <= to + 1) };
}

/* ---------- map ---------- */
const px = (lon, z) => (lon + 180) / 360 * 2 ** z * 256, py = (lat, z) => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z * 256; };
/* w,h in page units; one tile pixel is drawn at 1/K of a unit so street names stay sharp at print size */
export function frame(pts, w, h, K, maxZ = 16, pad = 46) {
  const la = pts.map((p) => p[0]), lo = pts.map((p) => p[1]), a = Math.min(...lo), b = Math.max(...lo), c = Math.max(...la), d = Math.min(...la); let z = maxZ;
  for (; z > 4; z--) if ((px(b, z) - px(a, z)) / K <= w - 2 * pad && (py(d, z) - py(c, z)) / K <= h - 2 * pad) break;
  const ox = (px(a, z) + px(b, z)) / 2 - w * K / 2, oy = (py(c, z) + py(d, z)) / 2 - h * K / 2, tiles = [];
  for (let x = Math.floor(ox / 256); x <= Math.floor((ox + w * K) / 256); x++) for (let y = Math.floor(oy / 256); y <= Math.floor((oy + h * K) / 256); y++) tiles.push({ z, x, y, l: (x * 256 - ox) / K, t: (y * 256 - oy) / K, s: 256 / K });
  return { z, w, h, tiles, P: (p) => [(px(p[1], z) - ox) / K, (py(p[0], z) - oy) / K] };
}
const COL = { P: "#15803d", D: "#7c3aed", M: "#c2410c", yard: "#334155", other: "#64748b", route: "#1d5fe0" };
const T_ = (x, y, s, t, o = {}) => `<text x="${x}" y="${y}" font-size="${s}" font-weight="${o.w || 400}" fill="${o.c || "#0f172a"}"${o.a ? ` text-anchor="${o.a}"` : ""}${o.ls ? ` letter-spacing="${o.ls}"` : ""}>${X(t)}</text>`;
const pin = (x, y, t, col) => `<path d="M${x} ${y} l-11 -17 a14.5 14.5 0 1 1 22 0 z" fill="${col}" stroke="#fff" stroke-width="2.2"/><text x="${x}" y="${y - 21.5}" font-size="14" font-weight="700" fill="#fff" text-anchor="middle">${X(t)}</text>`;
const dot = (x, y, t, col) => `<circle cx="${x}" cy="${y}" r="8.5" fill="${col}" stroke="#fff" stroke-width="2"/><text x="${x}" y="${y + 3.8}" font-size="10.5" font-weight="700" fill="#fff" text-anchor="middle">${X(t)}</text>`;
let CL = 0;
function drawMap(f, img, X0, Y0, inner) { const id = "c" + (++CL);
  return `<clipPath id="${id}"><rect width="${f.w}" height="${f.h}" rx="8"/></clipPath><g transform="translate(${X0} ${Y0})"><g clip-path="url(#${id})"><rect width="${f.w}" height="${f.h}" fill="#e8ecef"/>${f.tiles.map((t) => { const u = img[`${t.z}/${t.x}/${t.y}`]; return u ? `<image x="${t.l}" y="${t.t}" width="${t.s + .3}" height="${t.s + .3}" xlink:href="${u}"/>` : ""; }).join("")}${inner}</g><rect width="${f.w}" height="${f.h}" rx="8" fill="none" stroke="#94a3b8"/><rect x="${f.w - 178}" y="${f.h - 17}" width="177" height="16" fill="#fff" opacity=".85"/>${T_(f.w - 6, f.h - 5.5, 9.5, "Map © OpenStreetMap contributors", { a: "end", c: "#334155" })}</g>`; }
/* small arrows so the direction of travel can be read */
function arrows(xy) { let o = "", acc = 40; for (let i = 1; i < xy.length; i++) { const [x1, y1] = xy[i - 1], [x2, y2] = xy[i], d = Math.hypot(x2 - x1, y2 - y1); acc += d; if (acc > 95 && d > 3) { acc = 0; o += `<path transform="translate(${(x1 + x2) / 2} ${(y1 + y2) / 2}) rotate(${Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI})" d="M-4 -4 L4.5 0 L-4 4 z" fill="#fff" stroke="#0b3b9e" stroke-width=".8"/>`; } } return o; }
const line = (xy, w = 5) => { const p = xy.map((q) => q.map((n) => n.toFixed(1)).join(",")).join(" "); return `<polyline points="${p}" fill="none" stroke="#fff" stroke-width="${w + 3}" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/><polyline points="${p}" fill="none" stroke="${COL.route}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`; };

/* ---------- pages ---------- */
/* job: {quote, customer, date, places:[{k,q,p}]}, truck: {number, name, vin}, win from windowOf, pts: [[lat,lon,t,mph]], logo: data url, made: seconds */
export function plan(job, truck, win, pts) {
  const same = job.places.length > 1 && job.places.every((x) => x.q.toLowerCase() === job.places[0].q.toLowerCase());
  const pl = []; job.places.forEach((x, i) => { const y = pl.find((z) => z.q.toLowerCase() === x.q.toLowerCase()); if (y) y.idx.push(i); else pl.push({ ...x, idx: [i] }); });
  pl.forEach((x) => { const all = x.idx.map((i) => job.places[i].k); x.t = same || (all.includes("Pickup") && all.length > 1) ? "S" : x.k === "Pickup" ? "P" : "D";
    x.name = x.t === "S" ? "Service address" : x.t === "P" ? "Pick-up address" : "Drop-off address"; x.col = x.t === "D" ? COL.D : COL.P; });
  for (const t of ["P", "D"]) { const g = pl.filter((x) => x.t === t); if (g.length > 1) g.forEach((x, i) => { x.t = t + (i + 1); x.name += " " + (i + 1); }); }
  win.S.forEach((s) => { if (typeof s.w === "number") s.pl = pl.find((x) => x.idx.includes(s.w)); });
  pl.forEach((x) => { x.v = win.S.filter((s) => s.pl === x); });
  let n = 0; win.S.forEach((s) => { if (s.w === "other") s.n = ++n; });
  const yds = win.S.filter((s) => s.w === "yard").map((s) => s.p);
  const shown = Math.min(pl.length, 4), mh = Math.max(380, Math.min(690, 1232 - (160 + Math.ceil(shown / 2) * 104) - 17 - 38 - 70 - 24 - Math.min(win.S.length, 12) * 25 - 12));
  const F = frame([...pts, ...win.S.map((s) => s.p), ...yds].map((p) => [p[0], p[1]]), 920, mh, K);
  const near = pl.filter((x) => x.v.length).map((x) => { const c = x.v.reduce((a, b) => (b.best > a.best ? b : a)).p; const g = x.p && dist(x.p, c) < 1000 ? [c, x.p] : [c]; return { x, c, f: null }; });
  const cw = near.length === 1 ? 920 : 450; near.forEach((q) => { const g = q.x.p && dist(q.x.p, q.c) < 1000 ? [q.c, q.x.p] : [q.c]; q.f = frame(g, cw, 300, K, 17, 70); });
  return { job, truck, win, pts, pl, F, near: near.slice(0, 4), same };
}
export const tilesOf = (p, n = 0) => [...new Set([...(n === 2 ? [] : p.F.tiles), ...(n === 1 ? [] : p.near.flatMap((q) => q.f.tiles))].map((t) => `${t.z}/${t.x}/${t.y}`))];

const head = (p, o, title) => `<rect width="${W}" height="${H}" fill="#fff"/><rect width="${W}" height="8" fill="#0b3b9e"/>${o.logo ? `<image x="40" y="26" width="118" height="58" xlink:href="${o.logo}"/>` : ""}
  ${T_(176, 53, 25, title, { w: 700 })}${T_(176, 76, 13.5, "Elite Furniture Moving · truck location recorded by the Motive GPS device in the truck", { c: "#475569" })}
  ${o.kase ? T_(960, 30, 13, "Case " + o.kase, { a: "end", w: 700 }) : ""}${T_(960, 53, 19, "Job #" + p.job.quote, { a: "end", w: 700 })}${T_(960, 76, 13.5, fD(Date.parse(p.job.date + "T20:00:00Z") / 1000), { a: "end", c: "#475569" })}<rect x="40" y="96" width="920" height="1" fill="#cbd5e1"/>`;
const foot = (p, o, n, N) => `<rect x="40" y="1246" width="920" height="1" fill="#cbd5e1"/>${T_(40, 1265, 10.5, "Source: Motive (gomotive.com) GPS fleet tracking, device installed in the truck. All times are Pacific Time.", { c: "#475569" })}${T_(40, 1280, 10.5, `Prepared ${fD(o.made)} from the stored GPS record. Times, positions and parked addresses are the ones the device recorded.`, { c: "#475569" })}${T_(960, 1265, 10.5, `Page ${n} of ${N}`, { a: "end", c: "#475569" })}`;
const svg = (b) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Inter">${b}</svg>`;
const days = (p) => fd(p.win.from) !== fd(p.win.to);
const when = (p, t) => (days(p) ? fd(t) + ", " : "") + fT(t);
const onSite = (x) => x.v.reduce((a, s) => a + (s.t1 ? s.t1 - s.t0 : 0), 0);
const away = (x) => { if (!x.p) return null; const s = x.v.reduce((a, b) => (b.best > a.best ? b : a)); return dist(x.p, s.p); };

export function page1(p, o, img, N) {
  const { job, truck, win, pl } = p, L = []; let b = head(p, o, "GPS Proof of Service");
  const facts = [["CUSTOMER", cut(job.customer, 34)], ["TRUCK", cut(`Truck ${truck.number}${truck.name ? ", " + truck.name : ""}`, 40)], ["GPS POSITIONS RECORDED", String(p.pts.length)], ["MILES DRIVEN FOR THIS JOB", win.T.reduce((a, t) => a + t.mi, 0).toFixed(1)]];
  facts.forEach(([l, v], i) => { const x = [40, 330, 600, 790][i]; b += T_(x, 119, 9.5, l, { c: "#64748b", w: 600, ls: .5 }) + T_(x, 138, 14, v, { w: 600 }); });
  const show = pl.slice(0, 4), cw = (920 - 20 * (Math.min(show.length, 2) - 1)) / Math.min(show.length, 2), rows = Math.ceil(show.length / 2);
  show.forEach((x, i) => { const cx = 40 + (i % 2) * (cw + 20), cy = 154 + Math.floor(i / 2) * 104, hit = x.v.length, d = hit ? away(x) : null, last = x.v[hit - 1];
    b += `<rect x="${cx}" y="${cy}" width="${cw}" height="94" rx="8" fill="${hit ? "#f8fafc" : "#fff"}" stroke="#cbd5e1"/><rect x="${cx}" y="${cy}" width="6" height="94" rx="3" fill="${hit ? x.col : "#94a3b8"}"/>` + T_(cx + 20, cy + 21, 10.5, x.name.toUpperCase(), { w: 700, c: hit ? x.col : "#64748b", ls: .5 }) + T_(cx + 20, cy + 39, 12.5, cut(x.q.replace(", California ", ", CA "), cw > 500 ? 110 : 60), { c: "#334155" });
    b += hit ? T_(cx + 20, cy + 65, 19, "Truck arrived " + when(p, x.v[0].t0), { w: 700 }) + T_(cx + 20, cy + 83, 12.5, (last.t1 ? `Left ${when(p, last.t1)} · ${dur(onSite(x))} at the address` : "Still at the address when the record ends") + (d != null && d < 1000 ? ` · parked about ${feet(d)} from it` : !x.p ? ` · Motive recorded ${cut(last.addr.split(",")[0], 24)}` : ""), { c: "#334155" })
      : T_(cx + 20, cy + 66, 14, x.p ? `No stop by Truck ${truck.number} is recorded at this address in this record.` : "This address could not be placed on the map.", { c: "#475569" }); });
  let y = 154 + rows * 104 + 6; const F = p.F, xy = p.pts.map(F.P); let inner = line(xy) + arrows(xy);
  win.S.filter((s) => s.w === "other").forEach((s) => { const [a, c] = F.P(s.p); inner += dot(a, c, s.n, COL.other); });
  const yd = win.S.find((s) => s.w === "yard"); if (yd) { const [a, c] = F.P(yd.p); inner += pin(a, c, "Y", COL.yard); }
  pl.filter((x) => x.v.length).forEach((x) => { const [a, c] = F.P(x.v.reduce((q, r) => (r.best > q.best ? r : q)).p); inner += pin(a, c, x.t, x.col); });
  b += drawMap(F, img, 40, y, inner); y += F.h + 17;
  const lg = [["line", "Route driven"], ...pl.filter((x) => x.v.length).map((x) => [x.col, `${x.t}  ${x.name.replace(" address", "")}`]), ...(yd ? [[COL.yard, "Y  Our truck yard"]] : []), ...(win.S.some((s) => s.w === "other") ? [[COL.other, "1, 2…  Other stops"]] : [])];
  let lx = 40; lg.forEach(([c, t]) => { b += c === "line" ? `<rect x="${lx}" y="${y - 6}" width="20" height="4.5" rx="2" fill="${COL.route}"/>` : `<circle cx="${lx + 7}" cy="${y - 4}" r="6" fill="${c}"/>`; b += T_(lx + (c === "line" ? 26 : 19), y, 11.5, t, { c: "#334155" }); lx += 40 + t.length * 6.7; });
  y += 26; b += T_(40, y, 14.5, "Timeline", { w: 700 }); y += 12; // the bar
  const a0 = win.from, a1 = Math.max(win.to, a0 + 600), sx = (t) => 40 + (Math.min(Math.max(t, a0), a1) - a0) / (a1 - a0) * 920;
  b += `<rect x="40" y="${y}" width="920" height="30" rx="5" fill="#bfd3fb"/>`; win.S.forEach((s) => { const x1 = sx(s.t0), x2 = sx(s.t1 || a1); if (x2 - x1 < .6) return; const c = s.pl ? s.pl.col : s.w === "yard" ? COL.yard : COL.other, w = x2 - x1; b += `<rect x="${x1}" y="${y}" width="${w}" height="30" fill="${c}"/>`; const t = s.pl ? s.pl.name.replace(" address", "") : ""; if (t && w > t.length * 7.2 + 8) b += T_((x1 + x2) / 2, y + 19.5, 12, t, { c: "#fff", w: 600, a: "middle" }); });
  const span = (a1 - a0) / 3600, st = span <= 3 ? 1800 : span <= 8 ? 3600 : span <= 16 ? 7200 : span <= 36 ? 14400 : 43200;
  for (let t = Math.ceil(a0 / st) * st; t <= a1; t += st) { const x = sx(t); if (x < 60 || x > 940) continue; b += `<rect x="${x}" y="${y + 30}" width="1" height="5" fill="#64748b"/>` + T_(x, y + 47, 10.5, st >= 14400 ? when(p, t) : fT(t), { a: "middle", c: "#475569" }); }
  b += T_(960, y - 5, 10.5, "light blue = driving", { a: "end", c: "#475569" }); y += 70;
  // the stops
  const col = [40, 76, 330, 520, 700, 830]; b += `<rect x="40" y="${y}" width="920" height="24" fill="#0f2a5f"/>` + ["", "STOP", "ARRIVED", "LEFT", "TIME THERE", "FROM ADDRESS"].map((t, i) => T_(col[i], y + 16, 10, t, { c: "#fff", w: 700, ls: .4 })).join(""); y += 24;
  const room = Math.floor((1238 - y) / 25); let rowsL = win.S; if (rowsL.length > room) { const keep = rowsL.filter((s) => s.w !== "other"); rowsL = keep.slice(0, room - 1); }
  rowsL.forEach((s, i) => { const first = i === 0 && s.t0 < win.from, lastR = s === win.S[win.S.length - 1] && !s.pl; if (i % 2) b += `<rect x="40" y="${y}" width="920" height="25" fill="#f1f5f9"/>`;
    const c = s.pl ? s.pl.col : s.w === "yard" ? COL.yard : COL.other; b += `<circle cx="54" cy="${y + 12.5}" r="9" fill="${c}"/>` + T_(54, y + 16.2, s.pl && s.pl.t.length > 1 ? 9 : 10.5, s.pl ? s.pl.t : s.w === "yard" ? "Y" : s.n, { c: "#fff", w: 700, a: "middle" });
    const d = s.pl && s.pl.p ? dist(s.pl.p, s.p) : null, nm = s.pl ? s.pl.name : s.w === "yard" ? "Our truck yard" : "Other stop";
    [nm, first ? "" : when(p, s.t0), s.t1 && !lastR ? when(p, s.t1) : "", first || lastR || !s.t1 ? "" : dur(s.t1 - s.t0), d == null || d > 1000 ? "" : "about " + feet(d)].forEach((t, k) => { b += T_(col[k + 1], y + 17, 12.5, t, { w: s.pl ? 600 : 400 }); }); y += 25; });
  if (rowsL.length < win.S.length) b += T_(40, y + 15, 11, `Short stops on the way are left out of this table. The drives are listed on the next page.`, { c: "#475569" });
  return svg(b + foot(p, o, (o.from || 0) + 1, N));
}

export function page2(p, o, img, N) {
  const { win, truck } = p; let b = head(p, o, "GPS Record Detail"), y = 122;
  b += T_(40, y, 14.5, "Where the truck parked", { w: 700 }) + T_(222, y, 11.5, "Colored pin: the truck. Black dot: the job address on the map.", { c: "#475569" }); y += 12;
  p.near.forEach((q, i) => { const cx = 40 + (i % 2) * 470, cy = y + Math.floor(i / 2) * 342, f = q.f; let inner = ""; if (q.x.p && dist(q.x.p, q.c) < 1000) { const [a, c] = f.P(q.x.p); inner += `<circle cx="${a}" cy="${c}" r="8" fill="#0f172a" stroke="#fff" stroke-width="2.5"/>`; }
    const [a, c] = f.P(q.c); inner += pin(a, c, q.x.t, q.x.col); b += drawMap(f, img, cx, cy, inner) + T_(cx, cy + f.h + 17, 12, `${q.x.name}: truck at ${q.c[0].toFixed(5)}, ${q.c[1].toFixed(5)}`, { w: 600 }); });
  y += Math.ceil(p.near.length / 2) * 342 + 12;
  b += T_(40, y, 14.5, "Motive trip log", { w: 700 }) + T_(168, y, 11.5, `Every drive Truck ${truck.number} made for this job. Motive names the street address nearest to the parked truck, so the house number can differ.`, { c: "#475569" }); y += 12;
  const col = [48, 90, 262, 434, 530], hd = (t) => t.map((s, i) => T_(col[i], y + 16, 10, s, { c: "#fff", w: 700, ls: .4 })).join("");
  b += `<rect x="40" y="${y}" width="920" height="24" fill="#0f2a5f"/>` + hd(["#", "STARTED DRIVING", "PARKED", "MILES", "PARKED AT (RECORDED BY MOTIVE)"]); y += 24;
  // someone else's home is not this customer's business: a stop that is not part of the job shows its city only
  const city = (a) => { const s = String(a || "").split(",").map((v) => v.trim()); return s.length >= 3 ? s.slice(-2).join(", ") + " (other stop)" : a; };
  const owner = (t) => win.S.find((s) => t.e >= s.t0 && (s.t1 == null || t.e < s.t1)), room = Math.min(20, Math.floor((1226 - y) / 24)), rows = win.T.slice(0, room);
  rows.forEach((t, i) => { const s = owner(t); if (i % 2) b += `<rect x="40" y="${y}" width="920" height="24" fill="#f1f5f9"/>`; [i + 1, when(p, t.s), when(p, t.e), t.mi.toFixed(1), cut(s && s.w === "other" ? city(t.d) : t.d, 66)].forEach((v, k) => { b += T_(col[k], y + 16.5, 12, v, { w: s && s.pl ? 600 : 400 }); }); y += 24; });
  if (rows.length < win.T.length) { b += T_(40, y + 15, 11, `${win.T.length - rows.length} more drives are in the Motive record.`, { c: "#475569" }); y += 20; }
  // the device's own positions around each job address, as many as fit
  const G = p.near.map((q) => { const s = q.x.v[0], e = q.x.v[q.x.v.length - 1], L = p.pts.filter((t) => t[2] >= s.t0 - 120 && t[2] <= (e.t1 || e.t0 + 3600) + 60); return { q, L }; }).filter((g) => g.L.length).slice(0, 2);
  y += 28; const fit = Math.floor((1232 - y - 44) / 19);
  if (G.length && fit >= 4) { b += T_(40, y, 14.5, "GPS positions at the address", { w: 700 }) + T_(262, y, 11.5, "As sent by the device, from two minutes before arrival until it left.", { c: "#475569" }); y += 12; const gw = G.length > 1 ? 450 : 920;
    G.forEach((g, i) => { const x = 40 + i * 470, n = g.L.length, show = n <= fit ? g.L : Array.from({ length: fit }, (_, k) => g.L[Math.round(k * (n - 1) / (fit - 1))]), c = [8, gw * .38, gw * .82]; b += `<rect x="${x}" y="${y}" width="${gw}" height="22" fill="${g.q.x.col}"/>` + [g.q.x.name.toUpperCase(), "LATITUDE, LONGITUDE", "SPEED"].map((t, k) => T_(x + c[k], y + 15, 9.5, t, { c: "#fff", w: 700, ls: .3 })).join("");
      show.forEach((t, k) => { const v = y + 22 + k * 19; if (k % 2) b += `<rect x="${x}" y="${v}" width="${gw}" height="19" fill="#f1f5f9"/>`; b += [(days(p) ? fd(t[2]) + " " : "") + new Date(t[2] * 1000).toLocaleTimeString("en-US", { timeZone: TZ }), `${t[0].toFixed(5)}, ${t[1].toFixed(5)}`, Math.round(t[3]) + " mph"].map((u, j) => T_(x + c[j], v + 13.5, 11, u)).join(""); });
      if (show.length < n) b += T_(x, y + 22 + show.length * 19 + 14, 10.5, `${show.length} of ${n} positions shown, evenly spaced.`, { c: "#475569" }); }); }
  return svg(b + foot(p, o, (o.from || 0) + 2, N));
}
/* a real screenshot from Motive, shown whole and unchanged */
export function shotPage(p, o, s, n, N) {
  const mw = 920, mh = 1040, k = Math.min(mw / s.w, mh / s.h), w = s.w * k, h = s.h * k;
  return svg(head(p, o, "Motive Screenshot") + T_(40, 122, 13, `Screen capture taken in Motive${s.at ? " and added to the job file " + fD(s.at) : ""}. Shown whole and unedited.`, { c: "#475569" }) + `<rect x="${39 + (mw - w) / 2}" y="137" width="${w + 2}" height="${h + 2}" fill="none" stroke="#94a3b8"/><image x="${40 + (mw - w) / 2}" y="138" width="${w}" height="${h}" xlink:href="${s.url}"/>` + foot(p, o, n, N));
}
export function noteOf(p) { return `Truck ${p.truck.number}: ` + p.pl.map((x) => x.v.length ? `${x.name.toLowerCase()} ${when(p, x.v[0].t0)}${x.v[x.v.length - 1].t1 ? " to " + when(p, x.v[x.v.length - 1].t1) : ""}` : `${x.name.toLowerCase()} not visited`).join("; "); }

/* ---------- a plain PDF: one full-page picture per page ---------- */
/* rows are stored PNG style ("up"), which packs far smaller than plain ones */
export async function pack({ w, h, rgba }) { const raw = new Uint8Array(h * (w * 3 + 1));
  for (let y = 0, k = 0; y < h; y++) { raw[k++] = y ? 2 : 0; for (let x = 0, q = y * w * 4; x < w; x++, q += 4) { if (y) { const u = q - w * 4; raw[k++] = rgba[q] - rgba[u]; raw[k++] = rgba[q + 1] - rgba[u + 1]; raw[k++] = rgba[q + 2] - rgba[u + 2]; } else { raw[k++] = rgba[q]; raw[k++] = rgba[q + 1]; raw[k++] = rgba[q + 2]; } } }
  return { w, h, z: new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()) }; }
export function pdf(pages) { // pages from pack()
  const enc = new TextEncoder(), parts = []; let len = 0; const off = [], put = (x) => { const u = typeof x === "string" ? enc.encode(x) : x; parts.push(u); len += u.length; }, obj = (n, x) => { off[n] = len; put(`${n} 0 obj\n`); put(x); };
  put("%PDF-1.5\n%\xE2\xE3\n"); const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" "); obj(1, "<</Type/Catalog/Pages 2 0 R>>\nendobj\n"); obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${kids}]>>\nendobj\n`);
  for (let i = 0; i < pages.length; i++) { const { w, h, z } = pages[i], n = 3 + i * 3, c = "q 612 0 0 792 0 0 cm /I Do Q";
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>\nendobj\n`); obj(n + 1, `<</Length ${c.length}>>stream\n${c}\nendstream\nendobj\n`);
    obj(n + 2, `<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/FlateDecode/DecodeParms<</Predictor 15/Colors 3/Columns ${w}>>/Length ${z.length}>>stream\n`); put(z); put("\nendstream\nendobj\n"); }
  const x = len, n = off.length; put(`xref\n0 ${n}\n0000000000 65535 f \n` + off.slice(1).map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer<</Size ${n}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  const r = new Uint8Array(len); let q = 0; for (const u of parts) { r.set(u, q); q += u.length; } return r;
}

/* picks the days to look at. trips: one truck, from the service day on. named: this truck is the one written on the job.
   A move can be delivered up to 4 days later, but only when nothing else was worked in between. */
export function pick(trips, places, day0, named) {
  const count = (v) => new Set(v.S.filter((s) => typeof s.w === "number").map((s) => places[s.w].q.toLowerCase())).size; let best = null, bn = 0;
  for (let h = 0; h <= (named ? 4 : 0); h++) { const v = visits(trips.filter((t) => t.s >= day0 && t.s < day0 + (h + 1) * 86400 + 6 * 3600), places), n = count(v); if (n <= bn) continue;
    const J = v.S.map((s, i) => typeof s.w === "number" ? i : -1).filter((i) => i >= 0);
    if (h && v.S.slice(J[0], J[J.length - 1]).some((s) => { const hr = +new Date(s.t0 * 1000).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit" }).slice(0, 2); return s.w === "other" && s.t1 - s.t0 >= LONG && s.t1 - s.t0 < 5 * 3600 && dist(s.p, YARD) < 60000 && hr >= 6 && hr < 18; })) break;
    best = v; bn = n; }
  if (!best) return null;
  if (!named) { // a truck nobody wrote down has to have really worked there: 20 minutes or more, on the service day, within 150 m
    const good = best.S.some((s) => typeof s.w === "number" && s.t0 < day0 + 86400 && s.t1 && s.t1 - s.t0 >= 1200 && places[s.w].p && dist(places[s.w].p, s.p) <= 150); if (!good) return null; }
  return windowOf(best);
}
