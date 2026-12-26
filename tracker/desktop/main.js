// Elite Time Tracker (desktop). A small always-on-top strip with Start / Pause, like Tahometer: see-through, and clicks go
// through it to the program below (only its two buttons take clicks). It opens to the full square when it needs an answer.
// While running it counts time in 10-minute slots, measures keyboard/mouse use for the whole computer, and takes one
// screenshot of every screen at a random moment inside each N-minute window (N set by the admin in CRM > Time Tracker > Users).
// Data goes to the CRM (tt_api 'beat'); screenshots go through the tt-shot function to Google Drive (or CRM storage).
// Nothing runs until the person signs in with their CRM email and password and presses Start.
const { app, BrowserWindow, ipcMain, powerMonitor, screen, desktopCapturer, Tray, Menu, nativeImage, safeStorage, Notification } = require("electron");
const fs = require("fs"), path = require("path");
const CFG = require("./config");

if (!app.requestSingleInstanceLock()) { app.quit(); }
let win = null, tray = null;
const S = { sess: null, st: null, run: false, slots: {}, proj: "", lastCursor: null, nextShot: 0, lastShot: 0, err: "", queue: [], away: null, open: false, mode: "", pos: null, warned: false, day: "", exact: false };
const store = path.join(app.getPath("userData"), "session.bin");
const ackFile = path.join(app.getPath("userData"), "notice-ok.json");
const keepFile = path.join(app.getPath("userData"), "kept.bin"), posFile = path.join(app.getPath("userData"), "position.json");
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
  if (!r.ok) throw new Error(j.error_description || j.msg || j.message || "Sign-in failed");
  S.sess = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, email: j.user && j.user.email };
  saveSess();
}
async function token() {
  if (!S.sess) throw new Error("Please sign in");
  if (S.sess.expires_at - Date.now() < 120000) await auth("refresh_token", { refresh_token: S.sess.refresh_token });
  return S.sess.access_token;
}
async function rpc(op, p = {}) {
  const r = await fetch(`${CFG.url}/rest/v1/rpc/tt_api`, { method: "POST", headers: { apikey: CFG.key, Authorization: "Bearer " + await token(), "Content-Type": "application/json" }, body: JSON.stringify({ op, p }) });
  const j = await r.json().catch(() => null);
  if (!r.ok) { const e = new Error((j && (j.message || j.error)) || `HTTP ${r.status}`); e.refused = r.status === 400; throw e; }
  return j;
}

/* ---------- state for the window ---------- */
const ymd = (t) => new Date(t).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
/* seconds counted here since the server's last total */
const fresh = (day) => Object.entries(S.slots).reduce((a, [k, v]) => a + (!day || ymd(+k) === day ? v.secs - (v.base || 0) : 0), 0);
function todaySecs() { const t = ymd(Date.now()); return Math.max(0, (S.day === t && S.st && S.st.today_secs || 0) + fresh(t)); }
const weekSecs = () => Math.max(0, ((S.st && S.st.week_secs) || 0) + fresh());
const limitSecs = () => (S.st && +S.st.week_limit > 0 ? +S.st.week_limit * 3600 : 0);
const limitMsg = () => `Weekly limit of ${Math.round(S.st.week_limit * 100) / 100} h reached. Ask the office before working more.`;
function view() {
  return { signedIn: !!S.sess, needAck: !!S.sess && !ackOk(), shotMinutes: (S.st && S.st.shot_min) || 10, name: S.st && S.st.name, tracked: S.st && S.st.tracked, run: S.run, today: todaySecs(), week: S.st && S.st.week_secs != null ? weekSecs() : null, limit: limitSecs(), err: S.err,
    projects: (S.st && S.st.projects) || [], proj: S.proj, shotMin: (S.st && S.st.shot_min) || 10, active: powerMonitor.getSystemIdleTime() < 60, away: S.away && S.away.to ? { from: S.away.from, to: S.away.to } : null, mini: wantMode() === "mini" };
}
const push = () => { layout(); if (win && !win.isDestroyed()) win.webContents.send("state", view()); updateTray(); };

async function loadState() {
  await flushKept();
  S.st = await rpc("state", { source: "desktop" });
  S.slots = {}; S.day = ymd(Date.now());
  (S.st.slots || []).forEach((s) => { S.slots[new Date(s.slot).getTime()] = { secs: s.secs, active: s.active, kb: s.kb, mouse: s.mouse, base: s.secs, kept: s.secs, dirty: false }; });
}

/* ---------- time and pictures the CRM does not have yet are kept on this computer, so nothing is lost without internet ---------- */
const dirtyList = () => Object.entries(S.slots).filter(([, v]) => v.dirty).map(([k, v]) => ({ slot: new Date(+k).toISOString(), secs: v.secs, active: v.active, kb: v.kb, mouse: v.mouse, project: v.proj || null }));
function keep(exact) {
  if (!S.sess) return; const slots = dirtyList();
  if (!slots.length && !S.queue.length && !S.away) { try { fs.unlinkSync(keepFile); } catch (_) {} return; }
  writeSafe(keepFile, { email: S.sess.email, exact: !!exact || S.exact, slots, queue: S.queue.slice(-30), away: S.away });
}
async function flushKept() {
  const k = readSafe(keepFile); if (!k || !S.sess || k.email !== S.sess.email) return;
  if ((k.slots || []).length) {
    try { const b = { source: "desktop", late: "1", slots: k.slots }; if (k.exact) b.exact = true; await rpc("beat", b); }
    catch (e) { if (!e.refused) throw e; } // no internet: stays in the file until the next try
  }
  if (!S.queue.length) S.queue = k.queue || [];
  if (k.away && Date.now() - k.away.from < AWAY_MAX) S.away = k.away;
  S.slots = {}; S.exact = false; keep(); sendQueue();
}

/* ---------- "you were away" question after an idle pause, like Tahometer's: Add counts it as offline time, Skip does not ---------- */
const AWAY_MAX = 12 * 3600000;
function leave(from) { if (S.st && S.st.can_offline) { S.away = { from, to: 0 }; keep(); } }
function back() {
  if (!S.away || S.away.to || S.locked || powerMonitor.getSystemIdleTime() > 4) return;
  const d = Date.now() - S.away.from;
  if (d < 60000 || d > AWAY_MAX) S.away = null; else S.away.to = Date.now();
  keep(); if (S.away) win.show(); push();
}

/* ---------- timer ---------- */
function cur() { const k = slotStart(Date.now()); return S.slots[k] = S.slots[k] || { secs: 0, active: 0, kb: 0, mouse: 0, dirty: true }; }
function tick() {
  if (!S.run) return;
  const idle = powerMonitor.getSystemIdleTime();
  if (idle >= CFG.idlePauseMin * 60) { const from = Date.now() - idle * 1000; takeBack(from); leave(from); pause(`Paused: no keyboard or mouse for ${CFG.idlePauseMin} minutes`, true); notify("Timer paused", "No activity for " + CFG.idlePauseMin + " minutes. Press Start when you're back."); return; }
  const lim = limitSecs(), left = lim - weekSecs();
  if (lim && left <= 0) { pause(limitMsg()); notify("Timer stopped", limitMsg()); return; }
  if (lim && left <= 3600 && !S.warned) { S.warned = true; notify("Weekly limit", `${Math.ceil(left / 60)} minutes left of your ${+S.st.week_limit} hours this week.`); }
  const s = cur(); if (s.secs >= 600) return;
  s.secs++; s.dirty = true; s.proj = S.proj;
  const p = screen.getCursorScreenPoint(), moved = S.lastCursor && (p.x !== S.lastCursor.x || p.y !== S.lastCursor.y); S.lastCursor = p;
  if (idle < 2) { s.active++; if (moved) s.mouse++; else s.kb++; } // input with the pointer still = typing
  if (S.nextShot && Date.now() >= S.nextShot) shot();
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
    const p = { source: "desktop", slots: list, run: S.run ? "1" : "0" }; if (ex) p.exact = true;
    const r = await rpc("beat", p); S.told = S.run; // told = the CRM's "Working now" list still shows this person
    /* only what was sent is settled: seconds counted while the request was on its way stay for the next one */
    for (const x of list) { const v = S.slots[new Date(x.slot).getTime()]; if (v) { v.base = x.secs; if (v.secs === x.secs) v.dirty = false; } }
    if (S.exact === ex) S.exact = false;
    if (r && r.today_secs != null && S.st) { S.day = ymd(Date.now()); S.st.today_secs = r.today_secs; S.st.week_secs = r.week_secs; S.st.week_limit = r.week_limit; }
    if (S.err === OFFLINE) S.err = "";
    for (const k of Object.keys(S.slots)) if (+k < Date.now() - 4 * 3600000 && !S.slots[k].dirty) delete S.slots[k];
  } catch (e) { if (S.run || !S.err) S.err = e.refused ? e.message : OFFLINE; }
  keep(); push();
}
const OFFLINE = "No internet: your time is kept here";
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
      const r = await fetch(`${CFG.url}/functions/v1/tt-shot`, { method: "POST", headers: { apikey: CFG.key, Authorization: "Bearer " + await token(), "Content-Type": "application/json" }, body: JSON.stringify(it) });
      if (r.status >= 500 || r.status === 0) throw new Error("retry");
      S.queue.shift();
    } catch (_) { if (S.queue.length > 30) S.queue.shift(); return; }
  }
}
let T1 = null, T2 = null;
async function start() {
  if (S.run) return;
  if (!ackOk()) { S.err = ""; push(); return; } // the notice must be read first
  if (!S.st || S.day !== ymd(Date.now())) { try { await loadState(); } catch (e) { if (!S.st) { S.err = "No internet. Try again in a minute."; push(); return; } } }
  if (S.run) return;
  if (!S.st.tracked) { S.err = "Time tracking is not turned on for you. Ask the office."; push(); return; }
  if (limitSecs() && weekSecs() >= limitSecs()) { S.err = limitMsg(); push(); return; }
  S.run = true; S.err = ""; S.open = false; S.lastCursor = screen.getCursorScreenPoint(); planShot();
  T1 = setInterval(tick, 1000); T2 = setInterval(() => { beat(); sendQueue(); }, 60000); push(); setTimeout(() => S.run && beat(), 3000);
}
function pause(msg, exact) { S.run = false; clearInterval(T1); clearInterval(T2); S.err = msg || ""; const b = beat(exact); push(); return b; }
function notify(title, body) { try { new Notification({ title, body }).show(); } catch (_) {} }

/* ---------- window and tray ---------- */
/* four sizes: the see-through strip, the full square, the square with the away question, and the first-time notice */
const SIZE = { mini: [143, 40], full: [210, 268], away: [230, 330], notice: [360, 430] };
function wantMode() {
  if (S.sess && !ackOk()) return "notice";
  if (S.away && S.away.to) return "away";
  return !S.sess || S.open || S.err && S.err !== OFFLINE ? "full" : "mini";
}
function place() { // S.pos = how far the window's right and bottom edges are from the screen's corner; kept between starts
  const wa = screen.getPrimaryDisplay().workArea, [w, h] = SIZE[S.mode], p = S.pos || { r: 16, b: 16 };
  const x = Math.round(Math.max(wa.x, Math.min(wa.x + wa.width - w - p.r, wa.x + wa.width - w))), y = Math.round(Math.max(wa.y, Math.min(wa.y + wa.height - h - p.b, wa.y + wa.height - h)));
  win.setBounds({ x, y, width: w, height: h });
}
function layout() {
  const m = wantMode(); if (!win || win.isDestroyed() || m === S.mode) return;
  S.mode = m; win.setResizable(true); place(); win.setResizable(false);
  win.setIgnoreMouseEvents(m === "mini", { forward: true }); // the page says when the pointer is over a button ("hit")
  if (m !== "mini" && !win.isVisible()) win.showInactive(); // hidden by the ✕, but there is a question or a problem to show
}
function moveTo(x, y) {
  const wa = screen.getPrimaryDisplay().workArea, [w, h] = SIZE[S.mode];
  S.pos = { r: Math.max(0, wa.x + wa.width - w - x), b: Math.max(0, wa.y + wa.height - h - y) }; place();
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
    { label: "Open when the computer starts", type: "checkbox", checked: app.getLoginItemSettings().openAtLogin, click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked }) },
    { label: "Sign out", enabled: !!S.sess, click: () => signOut() },
    { label: "Quit", click: () => { app.isQuitting = true; if (S.run) pause(); keep(); setTimeout(() => app.quit(), 1500); } },
  ]);
  tray.on("click", () => { S.open = true; win.show(); push(); });
  tray.on("right-click", () => tray.popUpContextMenu(menu()));
  tray.setContextMenu(menu());
  setInterval(() => tray.setContextMenu(menu()), 5000);
}
async function signOut() { // send what is still here first; what cannot be sent stays in the file for this person's next sign-in
  if (S.run) await pause(); keep(); S.sess = null; S.st = null; S.slots = {}; S.queue = []; S.away = null; S.err = ""; try { fs.unlinkSync(store); } catch (_) {} push(); }

ipcMain.handle("signin", async (_e, { email, password }) => {
  try { await auth("password", { email, password }); await loadState(); S.err = ""; } catch (e) { S.sess = null; return { error: String(e.message || e) }; }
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
    try { const r = await rpc("offline_save", { start: new Date(S.away.from).toISOString(), minutes: m, note, project: ((S.st && S.st.projects) || []).includes(S.proj) ? S.proj : "" }); if (S.st) S.st.week_secs = (S.st.week_secs || 0) + (r.minutes || 0) * 60; }
    catch (e) { return { error: e.refused ? e.message : "No internet. Try again in a minute." }; }
  }
  S.away = null; keep(); push(); return { ok: true };
});
ipcMain.handle("ack", () => { saveAck(); push(); return view(); });
ipcMain.handle("toggle", async () => { if (S.run) pause(); else await start(); return view(); });
ipcMain.handle("project", (_e, p) => { S.proj = p || ""; return view(); });
ipcMain.handle("view", () => view());
ipcMain.handle("hide", () => win.hide());
ipcMain.handle("signout", async () => { await signOut(); return view(); });

app.whenReady().then(async () => {
  app.setAppUserModelId("Elite Time Tracker");
  loadSess(); createWindow(); createTray();
  if (S.sess) { try { await loadState(); } catch (e) { const m = String(e.message || e); if (/sign in|JWT|refresh/i.test(m)) signOut(); else S.err = e.refused ? m : "No internet yet"; } }
  push();
  powerMonitor.on("suspend", () => { if (S.run) pause("Paused: computer went to sleep"); });
  powerMonitor.on("lock-screen", () => { S.locked = true; if (S.run) { leave(Date.now()); pause("Paused: screen locked"); } });
  powerMonitor.on("unlock-screen", () => { S.locked = false; });
  setInterval(back, 2000);
  setInterval(() => { if (!S.run && S.sess && (!S.st || S.day !== ymd(Date.now()) || dirtyList().length)) loadState().then(() => { if (/^No internet/.test(S.err)) S.err = ""; push(); }).catch(() => {}); }, 60000);
  setInterval(push, 15000);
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
  await pic("strip"); S.open = true; await pic("window"); S.away = { from: Date.now() - 1500000, to: Date.now() }; await pic("away"); S.away = null;
  fs.writeFileSync(path.join(dir, "result.json"), JSON.stringify({ view: view(), slots: S.slots, shots: S.queue.length }, null, 1));
  app.isQuitting = true; app.quit();
}
app.on("second-instance", () => { if (win) win.show(); });
app.on("before-quit", () => { app.isQuitting = true; });
app.on("window-all-closed", (e) => e.preventDefault());
