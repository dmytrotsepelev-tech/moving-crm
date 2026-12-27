// Elite Time Tracker (desktop). A small always-on-top strip with Start / Pause, like Tahometer: see-through, and clicks go
// through it to the program below (only its two buttons take clicks). It opens to the full square when it needs an answer.
// While running it counts time in 10-minute slots, measures keyboard/mouse use for the whole computer, and takes one
// screenshot of every screen at a random moment inside each N-minute window (N set by the admin in CRM > Time Tracker > Users).
// Data goes to the CRM (tt_api 'beat'); screenshots go through the tt-shot function to Google Drive (or CRM storage).
// Nothing runs until the person signs in with their CRM email and password and presses Start.
const { app, BrowserWindow, ipcMain, powerMonitor, screen, desktopCapturer, Tray, Menu, nativeImage, safeStorage, Notification, globalShortcut, shell, systemPreferences } = require("electron");
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const CFG = require("./config");

if (!app.requestSingleInstanceLock()) { app.quit(); }
let win = null, tray = null;
const S = { sess: null, st: null, run: false, slots: {}, proj: "", lastCursor: null, nextShot: 0, lastShot: 0, err: "", queue: [], away: null, open: false, mode: "", pos: null, warned: "", day: "", exact: false, old: null, expired: false, panel: false, update: "" };
const store = path.join(app.getPath("userData"), "session.bin");
const ackFile = path.join(app.getPath("userData"), "notice-ok.json");
const oldKeepFile = path.join(app.getPath("userData"), "kept.bin"), prefsFile = path.join(app.getPath("userData"), "settings.json"), posFile = path.join(app.getPath("userData"), "position.json");
/* settings of this computer, the same ones Tahometer's control panel has. run = the timer was running (it goes on after a restart) */
const PREF0 = { autoStart: false, atLogin: true, preview: 5, size: "standard", opacity: 50, keys: true, proj: "", run: 0, dev: "", loginSet: false };
let PREF = { ...PREF0 };
function loadPrefs() { try { PREF = { ...PREF0, ...JSON.parse(fs.readFileSync(prefsFile, "utf8")) }; } catch (_) {} if (!PREF.dev) { PREF.dev = crypto.randomBytes(6).toString("hex"); savePrefs(); } S.proj = PREF.proj || ""; }
function savePrefs() { try { fs.writeFileSync(prefsFile, JSON.stringify(PREF)); } catch (_) {} }
const NOTICE_V = 1; // bump when the notice text changes, so everyone sees it again
function ackOk() { try { const j = JSON.parse(fs.readFileSync(ackFile, "utf8")); return j.v === NOTICE_V && j.email === (S.sess && S.sess.email); } catch (_) { return false; } }
function saveAck() { try { fs.writeFileSync(ackFile, JSON.stringify({ v: NOTICE_V, email: S.sess && S.sess.email, at: new Date().toISOString() })); } catch (_) {} }
/* title of the window in front (what Tahometer shows under each screenshot). Windows: a short PowerShell call; Mac: AppleScript
   (asks once for permission); otherwise blank. */
const { execFile } = require("child_process");
const PS_TITLE = `Add-Type -Name W -Namespace U -MemberDefinition '[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow(); [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(System.IntPtr h, System.Text.StringBuilder s, int n); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint p);'; $h=[U.W]::GetForegroundWindow(); $b=New-Object System.Text.StringBuilder 512; [void][U.W]::GetWindowText($h,$b,512); $p=0; [void][U.W]::GetWindowThreadProcessId($h,[ref]$p); $n=''; try{$n=(Get-Process -Id $p).ProcessName}catch{}; Write-Output ($n + ' | ' + $b.ToString())`;
function frontTitle() {
  return new Promise((res) => {
    const done = (e, out) => res(e ? "" : String(out || "").trim().slice(0, 200));
    if (process.platform === "win32") execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", PS_TITLE], { timeout: 4000, windowsHide: true }, done);
    else if (process.platform === "darwin") execFile("osascript", ["-e", 'tell application "System Events" to set p to first application process whose frontmost is true', "-e", 'set n to name of p', "-e", 'try', "-e", 'set t to name of front window of p', "-e", 'on error', "-e", 'set t to ""', "-e", 'end try', "-e", 'return n & " | " & t'], { timeout: 4000 }, done);
    else res("");
  });
}
const slotStart = (t) => Math.floor(t / 600000) * 600000;

/* ---------- sign-in (kept encrypted on this computer with the system's own key) ---------- */
function writeSafe(file, data) { try { const raw = JSON.stringify(data); fs.writeFileSync(file, safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(raw) : Buffer.from(raw)); } catch (_) {} }
function readSafe(file) { try { const b = fs.readFileSync(file); return JSON.parse(safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : b.toString()); } catch (_) { return null; } }
function saveSess() { writeSafe(store, S.sess); }
function loadSess() { S.sess = readSafe(store); }
async function auth(grant, body) {
  const r = await fetch(`${CFG.url}/auth/v1/token?grant_type=${grant}`, { method: "POST", headers: { apikey: CFG.key, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error_description || j.msg || j.message || "Sign-in failed"); e.auth = r.status >= 400 && r.status < 500 && r.status !== 429; throw e; }
  S.sess = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, email: j.user && j.user.email || S.sess && S.sess.email };
  S.expired = false; saveSess();
}
/* one renewal at a time. A renewal the server refuses means: sign in again. The time goes on being kept here until then */
let renewing = null;
async function renew() {
  if (!renewing) renewing = auth("refresh_token", { refresh_token: S.sess.refresh_token }).finally(() => { renewing = null; });
  try { await renewing; } catch (e) { if (e.auth && !S.expired) { S.expired = true; notify("Please sign in again", "Your time is kept on this computer until you do."); push(); } throw e; }
}
async function token() {
  if (!S.sess || S.expired) { const e = new Error("Please sign in"); e.auth = true; throw e; }
  if (S.sess.expires_at - Date.now() < 120000) await renew();
  return S.sess.access_token;
}
async function rpc(op, p = {}, again) {
  const r = await fetch(`${CFG.url}/rest/v1/rpc/tt_api`, { method: "POST", headers: { apikey: CFG.key, Authorization: "Bearer " + await token(), "Content-Type": "application/json" }, body: JSON.stringify({ op, p }) });
  const j = await r.json().catch(() => null);
  if (r.status === 401 && !again) { await renew(); return rpc(op, p, true); }
  if (!r.ok) { const e = new Error((j && (j.message || j.error)) || `HTTP ${r.status}`); e.refused = r.status === 400; throw e; }
  return j;
}

/* ---------- state for the window ---------- */
const ymd = (t) => new Date(t).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
/* seconds counted here since the server's last total */
const fresh = (day) => Object.entries(S.slots).reduce((a, [k, v]) => a + (!day || ymd(+k) === day ? v.secs - (v.base || 0) : 0), 0)
  + ((S.old && S.old.slots) || []).reduce((a, x) => { const k = Date.parse(x.slot); return a + (S.slots[k] || (day && ymd(k) !== day) ? 0 : Math.max(0, x.secs - (x.base || 0))); }, 0);
function todaySecs() { const t = ymd(Date.now()); return Math.max(0, (S.day === t && S.st && S.st.today_secs || 0) + fresh(t)); }
const weekSecs = () => Math.max(0, ((S.st && S.st.week_secs) || 0) + fresh());
const limitSecs = () => (S.st && +S.st.week_limit > 0 ? +S.st.week_limit * 3600 : 0);
const limitMsg = () => `Weekly limit of ${Math.round(S.st.week_limit * 100) / 100} h reached. Ask the office before working more.`;
function view() {
  return { signedIn: !!S.sess && !S.expired, email: S.sess && S.sess.email, expired: S.expired, panel: S.panel, prefs: PREF, version: app.getVersion(), update: S.update, net: S.net === false, unsent: !!S.old || S.net === false, needAck: !!S.sess && !ackOk(), shotMinutes: (S.st && S.st.shot_min) || 10, name: S.st && S.st.name, tracked: S.st && S.st.tracked, run: S.run, today: todaySecs(), week: S.st && S.st.week_secs != null ? weekSecs() : null, limit: limitSecs(), err: S.err,
    projects: (S.st && S.st.projects) || [], proj: S.proj, shotMin: (S.st && S.st.shot_min) || 10, active: powerMonitor.getSystemIdleTime() < 60, away: S.away && S.away.to ? { from: S.away.from, to: S.away.to } : null, mini: wantMode() === "mini" };
}
const push = () => { layout(); if (win && !win.isDestroyed()) win.webContents.send("state", view()); updateTray(); };

let loading = null;
const loadState = () => loading || (loading = loadNow().finally(() => { loading = null; }));
async function loadNow() {
  await flushKept();
  const st = await rpc("state", { source: "desktop" });
  if (S.run) return; // Start was pressed meanwhile: its seconds must not be replaced
  adopt(); // seconds counted since the last send go with the kept time
  S.st = st; S.net = true; checkClock(st.now);
  S.slots = {}; S.day = ymd(Date.now());
  (st.slots || []).forEach((s) => { S.slots[new Date(s.slot).getTime()] = { secs: s.secs, active: s.active, kb: s.kb, mouse: s.mouse, base: s.secs, kept: s.secs, dirty: false, pj: { [s.project || ""]: s.secs } }; });
  seedOld(); fixProj(); saveCache(); if (S.old) flushKept().catch(() => {});
}
/* the last answer of the CRM is kept too, so Start also works after a restart without internet */
const cacheFile = path.join(app.getPath("userData"), "state.bin");
function saveCache() { if (S.sess && S.st) writeSafe(cacheFile, { email: S.sess.email, at: Date.now(), st: S.st, day: S.day, slots: Object.entries(S.slots).filter(([k, v]) => +k > Date.now() - 1200000 && v.secs === v.base) }); }
function loadCache() {
  const c = readSafe(cacheFile); if (!c || !S.sess || c.email !== S.sess.email) return false;
  const t = ymd(Date.now()), d = c.day || ymd(c.at); S.st = c.st; S.day = t; S.slots = {};
  for (const [k, v] of c.slots || []) if (+k > Date.now() - 1200000) S.slots[k] = { ...v, kept: v.secs, dirty: false };
  readKept(); seedOld();
  if (d !== t) S.st.today_secs = 0; if (weekOf(d) !== weekOf(t) && S.st.week_secs != null) S.st.week_secs = 0;
  return true;
}
/* a block that was already begun before the restart goes on from where it stood */
function seedOld() {
  for (const x of (S.old && S.old.slots) || []) {
    const k = Date.parse(x.slot), v = S.slots[k]; if (k < Date.now() - 1200000 || v && v.secs >= x.secs) continue;
    S.slots[k] = { secs: x.secs, active: x.active, kb: x.kb, mouse: x.mouse, proj: x.project || "", pj: { [x.project || ""]: x.secs }, base: v ? v.base : x.base || 0, kept: x.secs, dirty: false };
  }
}
const weekOf = (d) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.toISOString().slice(0, 10); };
/* the CRM keeps the clock: a computer that is far off would put the time on the wrong hours */
function checkClock(now) {
  const off = now ? Math.round((Date.now() - new Date(now).getTime()) / 60000) : 0; S.clockBad = Math.abs(off) > 10;
  if (S.clockBad) { const m = `This computer's clock is ${Math.abs(off)} minutes ${off > 0 ? "ahead" : "behind"}. Set it right, then press Start.`; if (S.run) pause(m); else S.err = m; notify("Timer stopped", m); }
  else if (/^This computer's clock/.test(S.err)) S.err = "";
}
/* a project that was archived is no longer counted on; the CRM answers with the name it has now */
function fixProj(name) {
  const l = (S.st && S.st.projects) || []; if (!S.proj || l.includes(S.proj)) return;
  if (!l.length && name === undefined) return; S.proj = name || ""; PREF.proj = S.proj; savePrefs();
}

/* ---------- time and pictures the CRM does not have yet are kept on this computer, so nothing is lost without internet ---------- */
/* a block belongs to the project that had most of it */
const projOf = (v) => { let b = v.proj || "", n = -1; for (const [k, s] of Object.entries(v.pj || {})) if (s > n || s === n && k === v.proj) { b = k; n = s; } return b; };
const dirtyList = () => Object.entries(S.slots).filter(([, v]) => v.dirty).map(([k, v]) => ({ slot: new Date(+k).toISOString(), secs: v.secs, active: v.active, kb: v.kb, mouse: v.mouse, project: projOf(v), base: v.base || 0 }));
/* every person has their own file, so two people on one computer never touch each other's time */
const keepFile = (email) => path.join(app.getPath("userData"), `kept-${crypto.createHash("sha256").update(String(email).toLowerCase()).digest("hex").slice(0, 16)}.bin`);
const QMAX = 60;
/* S.old = what an earlier run (or a stretch without internet) left behind. Nothing of it is dropped before the CRM has taken it */
function readKept() {
  if (!S.sess || S.keptFor === S.sess.email) return; // read once per sign-in: after that the memory is newer than the file
  S.keptFor = S.sess.email;
  const f = keepFile(S.sess.email); let k = readSafe(f);
  if (!k) { k = readSafe(oldKeepFile); if (k && k.email === S.sess.email) { try { fs.renameSync(oldKeepFile, f); } catch (_) {} } else k = null; }
  if (!k) return;
  if (k.away && !S.away && Date.now() - k.away.from < AWAY_MAX) S.away = k.away;
  if ((k.queue || []).length) S.queue = [...k.queue, ...S.queue].slice(-QMAX);
  if ((k.slots || []).length) S.old = { exact: !!k.exact, slots: k.slots };
}
/* the seconds counted here join the kept ones: the same block is never listed twice */
const merged = () => { const now = dirtyList(), has = new Set(Object.keys(S.slots).filter((k) => S.slots[k].dirty).map((k) => new Date(+k).toISOString())); return [...((S.old && S.old.slots) || []).filter((x) => !has.has(new Date(x.slot).toISOString())), ...now]; };
function adopt() { const l = merged(); if (l.length) S.old = { exact: S.exact || !!(S.old && S.old.exact), slots: l }; for (const v of Object.values(S.slots)) v.dirty = false; S.exact = false; }
function keep(exact) {
  if (!S.sess) return; readKept(); const slots = merged(), f = keepFile(S.sess.email);
  if (!slots.length && !S.queue.length && !S.away) { try { fs.unlinkSync(f); } catch (_) {} return; }
  writeSafe(f, { email: S.sess.email, exact: !!exact || S.exact || !!(S.old && S.old.exact), slots, queue: S.queue.slice(-QMAX), away: S.away });
}
async function flushKept() {
  if (!S.sess) return; readKept(); if (!S.run) adopt();
  const o = S.old;
  if (o) {
    const settled = (v) => v && (v.dirty || v.secs === v.base), mine = o.slots.filter((x) => !settled(S.slots[Date.parse(x.slot)])), b = { source: "desktop", late: "1", dev: PREF.dev, slots: mine }; if (o.exact) b.exact = true;
    try { if (mine.length) { const r = await rpc("beat", b); if (r && r.late) notify("Some time was too old", `${r.late} ten-minute blocks from more than 30 days ago were not taken. Tell the office.`); } if (S.old === o) S.old = null; for (const x of mine) { const v = S.slots[Date.parse(x.slot)]; if (v && !v.dirty) v.base = v.secs; } }
    catch (e) { if (!e.refused) throw e; } // refused (tracking is off): stays in the file and is offered again next time
  }
  keep(); sendQueue().then(() => keep());
}

/* ---------- "you were away" question after an idle pause, like Tahometer's: Add counts it as offline time, Skip does not ---------- */
const AWAY_MAX = 12 * 3600000;
function leave(from) { if (S.st && S.st.can_offline) { S.away = { from, to: 0 }; keep(); } }
function back() {
  if (!S.away || S.away.to || S.locked || powerMonitor.getSystemIdleTime() > 4) return;
  const d = Date.now() - S.away.from;
  if (d < 60000 || d > AWAY_MAX) S.away = null; else S.away.to = Date.now();
  keep(); if (S.away) win.showInactive(); push();
}

/* ---------- timer ---------- */
function cur() { const k = slotStart(Date.now()); return S.slots[k] = S.slots[k] || { secs: 0, active: 0, kb: 0, mouse: 0, dirty: true, pj: {} }; }
function tick() {
  if (!S.run) return;
  /* counted by the clock, so a busy computer loses no seconds; a long gap means the computer slept */
  const now = Date.now(), was = S.lastTick || now, d = Math.round((now - was) / 1000); if (d < 1) return; S.lastTick = now;
  if (d > CFG.idlePauseMin * 60) { leave(was); pause("Paused: the computer was asleep"); return; }
  const idle = powerMonitor.getSystemIdleTime();
  if (idle >= CFG.idlePauseMin * 60) { const from = Date.now() - idle * 1000; takeBack(from); leave(from); pause(`Paused: no keyboard or mouse for ${CFG.idlePauseMin} minutes`, true); notify("Timer paused", "No activity for " + CFG.idlePauseMin + " minutes. Press Start when you're back."); return; }
  const lim = limitSecs(), left = lim - weekSecs();
  if (lim && left <= 0) { pause(limitMsg()); notify("Timer stopped", limitMsg()); return; }
  if (lim && left <= 3600 && S.warned !== weekOf(S.day)) { S.warned = weekOf(S.day); notify("Weekly limit", `${Math.ceil(left / 60)} minutes left of your ${+S.st.week_limit} hours this week.`); }
  const p = screen.getCursorScreenPoint(), moved = S.lastCursor && (p.x !== S.lastCursor.x || p.y !== S.lastCursor.y); S.lastCursor = p;
  for (let i = d - 1; i >= 0; i--) {
    const k = slotStart(now - i * 1000), s = S.slots[k] = S.slots[k] || { secs: 0, active: 0, kb: 0, mouse: 0, dirty: true, pj: {} };
    if (s.secs >= 600) continue;
    s.secs++; s.dirty = true; s.proj = S.proj; s.pj = s.pj || {}; s.pj[S.proj] = (s.pj[S.proj] || 0) + 1;
    if (idle < 2 + i) { s.active++; if (moved) s.mouse++; else s.kb++; } // input with the pointer still = typing
  }
  if (S.nextShot && Date.now() >= S.nextShot) shot();
  if (now - (S.keptAt || 0) > 15000 && S.queue.length < 6) { S.keptAt = now; keep(); } // a crash loses seconds, not minutes
  if (Date.now() % 5000 < 1000) push();
}
/* idle pause: take back the seconds counted after the last keyboard or mouse use (the idle minutes) */
function takeBack(from) {
  for (const [k, v] of Object.entries(S.slots)) {
    const a = Math.max(+k, from), b = Math.min(+k + 600000, Date.now()); if (b <= a) continue;
    const n = Math.min(Math.round((b - a) / 1000), v.secs - (v.kept || 0)); if (n > 0) { v.secs -= n; v.active = Math.min(v.active, v.secs); v.kb = Math.min(v.kb, v.secs); v.mouse = Math.min(v.mouse, v.secs); v.dirty = true; }
  }
}
function planShot() {
  const n = ((S.st && S.st.shot_min) || 10) * 60000, w = Math.floor(Date.now() / n) * n;
  let at = w + Math.floor(Math.random() * n);
  if (at <= Date.now() + 5000 || at - S.lastShot < n / 2) at = w + n + Math.floor(Math.random() * n);
  S.nextShot = at;
}
async function beat(exact) {
  if (exact) S.exact = true;
  const list = dirtyList(), ex = S.exact; keep();
  if (!list.length && !S.run && !S.told) return;
  try {
    const p = { source: "desktop", dev: PREF.dev, proj: S.proj, slots: list, run: S.run ? "1" : "0" }; if (ex) p.exact = true;
    const r = await rpc("beat", p); S.told = S.run; // told = the CRM's "Working now" list still shows this person
    /* only what was sent is settled: seconds counted while the request was on its way stay for the next one */
    for (const x of list) { const v = S.slots[new Date(x.slot).getTime()]; if (v) { v.base = x.secs; if (v.secs === x.secs) v.dirty = false; } }
    if (S.exact === ex) S.exact = false;
    if (S.net === false && S.old == null) notify("Back online", "The time kept on this computer was sent.");
    S.net = true;
    if (r && r.today_secs != null && S.st) { // new limits, projects and permissions reach a running timer with every answer
      S.day = ymd(Date.now()); for (const k of ["today_secs", "week_secs", "week_limit", "shot_min", "can_offline", "projects"]) if (r[k] !== undefined && !(r[k] === null && k !== "week_limit")) S.st[k] = r[k];
      if ("proj" in r) fixProj(r.proj || "");
      S.other = !!r.other; checkClock(r.now);
    }
    if (S.old) flushKept().catch(() => {});
    for (const k of Object.keys(S.slots)) if (+k < Date.now() - 4 * 3600000 && !S.slots[k].dirty) delete S.slots[k];
    saveCache();
  } catch (e) {
    if (e.refused) { if (S.run) { keep(); pause(e.message); return; } if (!S.err) S.err = e.message; }
    else if (!S.expired) { if (S.net !== false && S.run) notify("No internet, but everything is OK", "The timer keeps counting. Your time is kept on this computer and sent later."); S.net = false; }
  }
  keep(); push();
}
async function shot() {
  S.lastShot = Date.now(); planShot();
  try {
    const displays = screen.getAllDisplays();
    const big = displays.reduce((m, d) => Math.max(m, d.size.width * d.scaleFactor), 0);
    const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: Math.min(1600, big), height: Math.round(Math.min(1600, big) * 0.75) } });
    const s = cur(), act = s.secs ? Math.round(s.active * 100 / s.secs) : 0, title = await frontTitle();
    for (let i = 0; i < sources.length; i++) {
      const img = sources[i].thumbnail; if (img.isEmpty()) continue;
      const data = img.toJPEG(60).toString("base64");
      if (i === 0) preview(sources[i].thumbnail);
      S.queue.push({ data, taken_at: new Date().toISOString(), monitor: String.fromCharCode(65 + i), title, activity: act, source: "desktop" });
    }
    await sendQueue(); keep();
  } catch (e) { console.error("screenshot", e); }
}
let sendQueue = async function () {
  if (S.sending) return; S.sending = true;
  try { await sendAll(); } finally { S.sending = false; }
};
async function sendAll() {
  while (S.queue.length) {
    const it = S.queue[0];
    try {
      const r = await fetch(`${CFG.url}/functions/v1/tt-shot`, { method: "POST", headers: { apikey: CFG.key, Authorization: "Bearer " + await token(), "Content-Type": "application/json" }, body: JSON.stringify({ ...it, n: undefined }) });
      if (!r.ok && r.status !== 400 && r.status !== 403 && r.status !== 413) { // busy server or sign-in: the picture is tried again, but not for ever
        if (r.status === 401 && !S.expired) await renew(); it.n = (it.n || 0) + 1; if (it.n <= 20) throw new Error("retry");
      }
      if (S.queue[0] === it) S.queue.shift();
    } catch (_) { while (S.queue.length > QMAX) S.queue.shift(); return; }
  }
}
let T1 = null, T2 = null;
async function start() {
  if (S.run) return;
  if (!ackOk()) { S.err = ""; push(); return; } // the notice must be read first
  if (S.starting) return; S.starting = true;
  try { await Promise.race([loadState(), new Promise((_r, no) => setTimeout(() => no(new Error("slow")), 8000))]); } // fresh limits and permissions with every Start
  catch (e) {
    if (S.expired) { push(); return; }
    if (!S.st) loadCache(); if (!e.refused) S.net = false;
    if (!S.st) { S.err = "No internet. Connect once, then the timer also works without it."; push(); return; }
    if (S.day !== ymd(Date.now())) { const t = ymd(Date.now()); S.st.today_secs = 0; if (weekOf(S.day || t) !== weekOf(t) && S.st.week_secs != null) S.st.week_secs = 0; adopt(); S.slots = {}; S.day = t; }
  } finally { S.starting = false; }
  if (S.run) return;
  if (S.clockBad) { push(); return; }
  if (!S.st.tracked) { S.err = "Time tracking is not turned on for you. Ask the office."; push(); return; }
  if (limitSecs() && weekSecs() >= limitSecs()) { S.err = limitMsg(); push(); return; }
  if (!macAllowed()) { push(); return; }
  S.run = true; S.err = ""; S.open = false; S.lastTick = Date.now(); S.lastCursor = screen.getCursorScreenPoint(); planShot(); PREF.run = Date.now(); savePrefs();
  T1 = setInterval(tick, 1000); T2 = setInterval(() => { PREF.run = Date.now(); savePrefs(); beat(); sendQueue(); }, 60000); push(); setTimeout(() => S.run && beat(), 3000);
}
function pause(msg, exact) { S.run = false; clearInterval(T1); clearInterval(T2); S.err = msg || ""; S.other = false; PREF.run = 0; savePrefs(); const b = beat(exact); push(); return b; }
function notify(title, body) { try { new Notification({ title, body }).show(); } catch (_) {} }

/* a Mac only gives pictures of the screen after the person allows it in System Settings */
function macAllowed() {
  if (process.platform !== "darwin" || systemPreferences.getMediaAccessStatus("screen") === "granted") return true;
  desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 1, height: 1 } }).catch(() => {}); // puts the app in the list
  S.err = "Allow Elite Time Tracker under Screen Recording, then quit and open the app again.";
  shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"); return false;
}
/* the picture that was just taken, shown for a few seconds like Tahometer's preview */
let pv = null;
function preview(img) {
  const n = Math.min(30, Math.max(0, +PREF.preview || 0)); if (!n) return;
  try {
    if (pv && !pv.isDestroyed()) pv.destroy();
    const wa = screen.getPrimaryDisplay().workArea, w = 260, h = 176, b = win.getBounds(), up = b.y + b.height > wa.y + wa.height - h - 20 && b.x + b.width > wa.x + wa.width - w - 20;
    pv = new BrowserWindow({ x: wa.x + wa.width - w - 16, y: wa.y + wa.height - h - 16 - (up ? b.height + 8 : 0), width: w, height: h, frame: false, resizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, show: false, backgroundColor: "#26282b" });
    pv.setIgnoreMouseEvents(true); const me = pv;
    pv.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(`<body style="margin:0;background:#26282b;color:#fff;font:12px 'Segoe UI',system-ui,sans-serif;overflow:hidden"><img src="data:image/jpeg;base64,${img.resize({ width: 260 }).toJPEG(70).toString("base64")}" style="display:block;width:260px;height:148px;object-fit:cover"><div style="padding:6px 10px">Screenshot taken</div></body>`));
    pv.once("ready-to-show", () => { if (!me.isDestroyed()) me.showInactive(); });
    setTimeout(() => { if (!me.isDestroyed()) me.destroy(); }, n * 1000 + 300);
  } catch (e) { console.error("preview", e); }
}
/* a newer app on the CRM's download page: say so once a day, the click downloads it */
const REPO = "dmytrotsepelev-tech/moving-crm", FILE = () => `https://github.com/${REPO}/releases/download/time-tracker-app/` + (process.platform === "darwin" ? "Elite-Time-Tracker.dmg" : "Elite-Time-Tracker-Setup.exe");
async function checkUpdate() {
  try {
    const r = await fetch(`https://github.com/${REPO}/releases/download/time-tracker-app/version-${process.platform === "darwin" ? "mac" : "win"}.txt`, { cache: "no-store" }); if (!r.ok) return;
    const v = (await r.text()).trim(), n = (x) => x.split(".").reduce((a, y) => a * 1000 + (+y || 0), 0);
    if (/^\d+\.\d+\.\d+$/.test(v) && n(v) > n(app.getVersion()) && S.update !== v) { S.update = v; notify("New version of the time tracker", "Open the timer and click Update."); push(); }
  } catch (_) {}
}
const openTime = () => shell.openExternal(CFG.crm + "/#tracker");
/* Tahometer's hot keys: Ctrl+Alt+W starts, Ctrl+Alt+S stops, Ctrl+Alt+X shows the statistics */
function applyPrefs() {
  globalShortcut.unregisterAll();
  if (PREF.keys) for (const [k, f] of [["W", () => start()], ["S", () => { if (S.run) pause(); }], ["X", openTime]]) try { globalShortcut.register("Control+Alt+" + k, f); } catch (_) {}
  if (app.isPackaged && PREF.loginSet) app.setLoginItemSettings({ openAtLogin: !!PREF.atLogin });
}
function setPref(k, v) {
  if (!["autoStart", "atLogin", "preview", "size", "opacity", "keys"].includes(k)) return;
  if (k === "preview") v = Math.min(30, Math.max(0, Math.round(+v || 0))); else if (k === "opacity") v = Math.min(100, Math.max(20, Math.round(+v || 50))); else if (k === "size") v = ZOOM[v] ? v : "standard"; else v = !!v;
  PREF[k] = v; if (k === "atLogin") PREF.loginSet = true; savePrefs(); applyPrefs(); if (k === "size") { S.mode = ""; } push();
}

/* ---------- window and tray ---------- */
const ZOOM = { small: 0.75, standard: 1, large: 1.25 }; // of the strip, like Tahometer's three sizes
/* four sizes: the see-through strip, the full square, the square with the away question, and the first-time notice */
const SIZE = { mini: [143, 40], full: [210, 290], away: [230, 366], notice: [360, 430], settings: [290, 372] };
const sizeOf = (m) => (m === "mini" ? SIZE.mini.map((x) => Math.ceil(x * ZOOM[PREF.size])) : SIZE[m]);
function wantMode() {
  if (S.expired) return "full";
  if (S.sess && !ackOk()) return "notice";
  if (S.away && S.away.to) return "away";
  if (S.panel && S.sess) return "settings";
  return !S.sess || S.open || S.err ? "full" : "mini";
}
/* S.pos = the screen it is on and how far its right and bottom edges are from that screen's corner; kept between starts */
function place() {
  const p = S.pos || { r: 16, b: 16 }, dsp = screen.getAllDisplays().find((d) => d.id === p.d) || screen.getPrimaryDisplay(), wa = dsp.workArea, [w, h] = sizeOf(S.mode);
  const x = Math.round(Math.max(wa.x, Math.min(wa.x + wa.width - w - p.r, wa.x + wa.width - w))), y = Math.round(Math.max(wa.y, Math.min(wa.y + wa.height - h - p.b, wa.y + wa.height - h)));
  win.setBounds({ x, y, width: w, height: h });
}
function layout() {
  const m = wantMode(); if (!win || win.isDestroyed() || m === S.mode) return;
  S.mode = m; win.setResizable(true); place(); win.setResizable(false);
  win.webContents.setZoomFactor(m === "mini" ? ZOOM[PREF.size] : 1);
  win.setIgnoreMouseEvents(m === "mini", { forward: true }); // the page says when the pointer is over a button ("hit")
  if (m !== "mini" && !win.isVisible()) win.showInactive(); // hidden by the ✕, but there is a question or a problem to show
}
function moveTo(x, y) {
  const [w, h] = sizeOf(S.mode), dsp = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()), wa = dsp.workArea;
  S.pos = { d: dsp.id, r: Math.max(0, wa.x + wa.width - w - x), b: Math.max(0, wa.y + wa.height - h - y) }; place();
  clearTimeout(S.posT); S.posT = setTimeout(() => { try { fs.writeFileSync(posFile, JSON.stringify(S.pos)); } catch (_) {} }, 500);
}
function createWindow() {
  try { const p = JSON.parse(fs.readFileSync(posFile, "utf8")); if (p.r >= 0 && p.b >= 0) S.pos = p; } catch (_) {}
  win = new BrowserWindow({ width: 210, height: 268, frame: false, resizable: false, transparent: true, hasShadow: false, backgroundColor: "#00000000",
    alwaysOnTop: true, skipTaskbar: false, maximizable: false, fullscreenable: false, title: "Elite Time Tracker",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false } });
  win.setAlwaysOnTop(true, "floating");
  layout();
  win.loadFile("index.html");
  win.webContents.on("did-finish-load", () => { S.mode = ""; push(); }); // the page forgets its zoom while loading
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.on("close", (e) => { if (!app.isQuitting) { e.preventDefault(); win.hide(); } });
}
function updateTray() {
  if (!tray) return;
  const h = Math.floor(todaySecs() / 3600), m = Math.floor(todaySecs() % 3600 / 60);
  tray.setToolTip(`Elite Time Tracker · ${S.run ? "running" : "paused"} · today ${h}:${String(m).padStart(2, "0")}`);
}
function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, "icon.png")).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  const menu = () => Menu.buildFromTemplate([
    { label: "Show", click: () => { S.open = true; win.show(); push(); } },
    { label: S.run ? "Pause" : "Start", click: () => (S.run ? pause() : start()) },
    { type: "separator" },
    { label: "My time in the CRM", click: openTime },
    { label: "Settings", enabled: !!S.sess, click: () => { S.panel = true; win.show(); push(); } },
    ...(S.update ? [{ label: `Update to ${S.update}`, click: () => shell.openExternal(FILE()) }] : []),
    { label: "Sign out", enabled: !!S.sess, click: () => signOut() },
    { label: "Quit", click: () => { app.isQuitting = true; if (S.run) pause(); keep(); saveCache(); setTimeout(() => app.quit(), 1500); } },
  ]);
  tray.on("click", () => { S.open = true; win.show(); push(); });
  tray.on("right-click", () => tray.popUpContextMenu(menu()));
  tray.setContextMenu(menu());
  setInterval(() => tray.setContextMenu(menu()), 5000);
}
function forget() { S.sess = null; S.expired = false; S.st = null; S.slots = {}; S.queue = []; S.away = null; S.old = null; S.exact = false; S.err = ""; S.panel = false; S.net = true; S.day = ""; S.keptFor = ""; }
async function signOut() { // send what is still here first; what cannot be sent stays in the file for this person's next sign-in
  if (S.run) await pause(); keep(); forget(); try { fs.unlinkSync(store); } catch (_) {} push(); }

ipcMain.handle("signin", async (_e, { email, password }) => {
  /* "sign in again" by the same person: the running timer simply goes on. Somebody else: the first person's time stays in their file */
  const was = S.sess, same = was && String(was.email).toLowerCase() === String(email).toLowerCase();
  if (was && !same) { if (S.run) pause(); keep(); forget(); }
  try { await auth("password", { email, password }); } catch (e) { return { error: String(e.message || e) }; }
  if (!PREF.loginSet) { PREF.loginSet = true; savePrefs(); applyPrefs(); }
  try { if (S.run) await beat(); else await loadState(); S.err = S.clockBad ? S.err : ""; } catch (e) { if (e.refused) S.err = e.message; else S.net = false; }
  push(); return { ok: true };
});
ipcMain.handle("hit", (_e, on) => { if (S.mode === "mini") win.setIgnoreMouseEvents(!on, { forward: true }); });
ipcMain.handle("open", (_e, on) => { S.open = !!on; if (!on && !S.run) S.err = ""; push(); });
ipcMain.handle("drag", (_e, on) => { if (on) { const c = screen.getCursorScreenPoint(), b = win.getBounds(); S.grab = { dx: c.x - b.x, dy: c.y - b.y }; } else S.grab = null; });
ipcMain.handle("dragmove", () => { if (S.grab) { const c = screen.getCursorScreenPoint(); moveTo(c.x - S.grab.dx, c.y - S.grab.dy); } });
ipcMain.handle("away", async (_e, a) => {
  if (!S.away || !S.away.to) return { ok: true };
  if (a) {
    const max = Math.floor((S.away.to - S.away.from) / 60000), m = Math.floor(+a.minutes || 0), note = String(a.note || "").trim();
    if (!note) return { error: "Say what you were doing" };
    if (m < 1 || m > max) return { error: `Enter the minutes you worked, at most ${max}` };
    try { const r = await rpc("offline_save", { start: new Date(S.away.from).toISOString(), minutes: m, note, project: ((S.st && S.st.projects) || []).includes(a.project) ? a.project : "" }); if (S.st) S.st.week_secs = (S.st.week_secs || 0) + (r.minutes || 0) * 60; }
    catch (e) { return { error: e.refused ? e.message : "No internet. Try again in a minute." }; }
  }
  S.away = null; keep(); push(); return { ok: true };
});
ipcMain.handle("ack", () => { saveAck(); push(); return view(); });
ipcMain.handle("toggle", async () => { if (S.run) pause(); else await start(); return view(); });
ipcMain.handle("project", (_e, p) => { S.proj = p || ""; PREF.proj = S.proj; savePrefs(); return view(); });
ipcMain.handle("pref", (_e, k, v) => { setPref(k, v); return view(); });
ipcMain.handle("panel", (_e, on) => { S.panel = !!on; if (!on) S.open = true; push(); return view(); });
ipcMain.handle("link", (_e, w) => { if (w === "time") openTime(); if (w === "update") shell.openExternal(FILE()); });
ipcMain.handle("view", () => view());
ipcMain.handle("hide", () => win.hide());
ipcMain.handle("signout", async () => { await signOut(); return view(); });

app.whenReady().then(async () => {
  app.setAppUserModelId("Elite Time Tracker");
  loadPrefs(); loadSess(); createWindow(); createTray(); applyPrefs();
  const goOn = PREF.run && Date.now() - PREF.run < 30 * 60000; // it was running when the computer restarted or the app stopped
  if (S.sess) { try { await loadState(); } catch (e) { if (e.refused) S.err = String(e.message || e); else if (!S.expired) { S.net = false; loadCache(); } } }
  keep(); if (S.sess && !S.expired && ackOk() && (goOn || PREF.autoStart) && !S.run && !(S.away && S.away.to)) { await start(); if (S.run && goOn) notify("Timer running again", "It was running before the restart."); }
  push();
  powerMonitor.on("suspend", () => { if (S.run) { leave(Date.now()); pause("Paused: computer went to sleep"); } });
  powerMonitor.on("lock-screen", () => { S.locked = true; if (S.run) { leave(Date.now()); pause("Paused: screen locked"); } });
  powerMonitor.on("unlock-screen", () => { S.locked = false; });
  setInterval(back, 2000);
  setInterval(() => { if (!S.run && S.sess && !S.expired && (!S.st || S.net === false || S.old || S.day !== ymd(Date.now()) || dirtyList().length)) loadState().then(() => { if (/^No internet/.test(S.err)) S.err = ""; push(); }).catch(() => {}); }, 60000);
  setInterval(push, 15000); checkUpdate(); setInterval(checkUpdate, 6 * 3600000);
  screen.on("display-removed", () => { if (win && !win.isDestroyed()) place(); });
  if (process.env.TT_SELFTEST) selfTest(process.env.TT_SELFTEST);
});
/* developer check with no network: pretend to be signed in, run 4 seconds, take one screenshot, save pictures to a folder */
async function selfTest(dir) {
  S.sess = { access_token: "x", refresh_token: "x", expires_at: Date.now() + 3600e3, email: "self@test" }; saveAck(); S.day = ymd(Date.now()); S.st = { tracked: true, name: "Self test", shot_min: 10, projects: ["Sales"], today_secs: 3600 };
  global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true }), text: async () => "{}" });
  push(); start(); await new Promise((r) => setTimeout(r, 4000));
  S.queue = []; const send = sendQueue; sendQueue = async () => {}; await shot(); sendQueue = send;
  S.queue.forEach((q, i) => fs.writeFileSync(path.join(dir, `shot_${q.monitor}.jpg`), Buffer.from(q.data, "base64")));
  const pic = async (n) => { push(); await new Promise((r) => setTimeout(r, 700)); fs.writeFileSync(path.join(dir, n + ".png"), (await win.webContents.capturePage()).toPNG()); };
  await pic("strip"); S.open = true; await pic("window"); S.away = { from: Date.now() - 1500000, to: Date.now() }; await pic("away"); S.away = null; S.panel = true; await pic("settings"); S.panel = false;
  fs.writeFileSync(path.join(dir, "result.json"), JSON.stringify({ view: view(), slots: S.slots, shots: S.queue.length }, null, 1));
  app.isQuitting = true; app.quit();
}
app.on("second-instance", () => { if (win) win.show(); });
app.on("before-quit", () => { app.isQuitting = true; });
app.on("window-all-closed", (e) => e.preventDefault());
