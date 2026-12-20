// Elite Time Tracker (desktop). A small always-on-top square with Start / Pause, like Tahometer.
// While running it counts time in 10-minute slots, measures keyboard/mouse use for the whole computer, and takes one
// screenshot of every screen at a random moment inside each N-minute window (N set by the admin in CRM > Time Tracker > Users).
// Data goes to the CRM (tt_api 'beat'); screenshots go through the tt-shot function to Google Drive (or CRM storage).
// Nothing runs until the person signs in with their CRM email and password and presses Start.
const { app, BrowserWindow, ipcMain, powerMonitor, screen, desktopCapturer, Tray, Menu, nativeImage, safeStorage, Notification } = require("electron");
const fs = require("fs"), path = require("path");
const CFG = require("./config");

if (!app.requestSingleInstanceLock()) { app.quit(); }
let win = null, tray = null;
const S = { sess: null, st: null, run: false, slots: {}, proj: "", lastCursor: null, nextShot: 0, lastShot: 0, err: "", idleSince: 0, queue: [] };
const store = path.join(app.getPath("userData"), "session.bin");
const ackFile = path.join(app.getPath("userData"), "notice-ok.json");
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
function saveSess() { try { const raw = JSON.stringify(S.sess); fs.writeFileSync(store, safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(raw) : Buffer.from(raw)); } catch (_) {} }
function loadSess() { try { const b = fs.readFileSync(store); S.sess = JSON.parse(safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : b.toString()); } catch (_) { S.sess = null; } }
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
  if (!r.ok) throw new Error((j && (j.message || j.error)) || `HTTP ${r.status}`);
  return j;
}

/* ---------- state for the window ---------- */
function todaySecs() {
  const t = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  let s = (S.st && S.st.today_secs) || 0;
  for (const [k, v] of Object.entries(S.slots)) if (new Date(+k).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }) === t) s += v.secs - (v.base || 0);
  return s;
}
function view() {
  return { signedIn: !!S.sess, needAck: !!S.sess && !ackOk(), shotMinutes: (S.st && S.st.shot_min) || 10, name: S.st && S.st.name, tracked: S.st && S.st.tracked, run: S.run, today: todaySecs(), err: S.err,
    projects: (S.st && S.st.projects) || [], proj: S.proj, shotMin: (S.st && S.st.shot_min) || 10, active: powerMonitor.getSystemIdleTime() < 60 };
}
const push = () => { if (win && !win.isDestroyed()) win.webContents.send("state", view()); updateTray(); };

async function loadState() {
  S.st = await rpc("state", { source: "desktop" });
  S.slots = {};
  (S.st.slots || []).forEach((s) => { S.slots[new Date(s.slot).getTime()] = { secs: s.secs, active: s.active, kb: s.kb, mouse: s.mouse, base: s.secs, dirty: false }; });
}

/* ---------- timer ---------- */
function cur() { const k = slotStart(Date.now()); return S.slots[k] = S.slots[k] || { secs: 0, active: 0, kb: 0, mouse: 0, dirty: true }; }
function tick() {
  if (!S.run) return;
  const idle = powerMonitor.getSystemIdleTime();
  if (idle >= CFG.idlePauseMin * 60) { takeBack(Date.now() - idle * 1000); pause(`Paused: no keyboard or mouse for ${CFG.idlePauseMin} minutes`, true); notify("Timer paused", "No activity for " + CFG.idlePauseMin + " minutes. Press Start when you're back."); return; }
  const s = cur(); if (s.secs >= 600) return;
  s.secs++; s.dirty = true;
  const p = screen.getCursorScreenPoint(), moved = S.lastCursor && (p.x !== S.lastCursor.x || p.y !== S.lastCursor.y); S.lastCursor = p;
  if (idle < 2) { s.active++; if (moved) s.mouse++; else s.kb++; } // input with the pointer still = typing
  if (S.nextShot && Date.now() >= S.nextShot) shot();
  if (Date.now() % 5000 < 1000) push();
}
/* idle pause: take back the seconds counted after the last keyboard or mouse use (the idle minutes) */
function takeBack(from) {
  for (const [k, v] of Object.entries(S.slots)) {
    const a = Math.max(+k, from), b = Math.min(+k + 600000, Date.now()); if (b <= a) continue;
    const n = Math.min(Math.round((b - a) / 1000), v.secs - (v.base || 0)); if (n > 0) { v.secs -= n; v.active = Math.min(v.active, v.secs); v.kb = Math.min(v.kb, v.secs); v.mouse = Math.min(v.mouse, v.secs); v.dirty = true; }
  }
}
function planShot() {
  const n = ((S.st && S.st.shot_min) || 10) * 60000, w = Math.floor(Date.now() / n) * n;
  let at = w + Math.floor(Math.random() * n);
  if (at <= Date.now() + 5000 || at - S.lastShot < n / 2) at = w + n + Math.floor(Math.random() * n);
  S.nextShot = at;
}
async function beat(exact) {
  const list = Object.entries(S.slots).filter(([, v]) => v.dirty).map(([k, v]) => ({ slot: new Date(+k).toISOString(), secs: v.secs, active: v.active, kb: v.kb, mouse: v.mouse, project: S.proj || null }));
  if (!list.length) return;
  try { await rpc("beat", exact ? { source: "desktop", slots: list, exact: true } : { source: "desktop", slots: list }); list.forEach((x) => { const v = S.slots[new Date(x.slot).getTime()]; if (v) v.dirty = false; }); S.err = ""; }
  catch (e) { S.err = "Offline, will retry"; }
  for (const k of Object.keys(S.slots)) if (+k < Date.now() - 4 * 3600000 && !S.slots[k].dirty) delete S.slots[k];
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
      S.queue.push({ data, taken_at: new Date().toISOString(), monitor: String.fromCharCode(65 + i), title, activity: act, source: "desktop" });
    }
    await sendQueue();
  } catch (e) { console.error("screenshot", e); }
}
let sendQueue = async function () {
  while (S.queue.length) {
    const it = S.queue[0];
    try {
      const r = await fetch(`${CFG.url}/functions/v1/tt-shot`, { method: "POST", headers: { apikey: CFG.key, Authorization: "Bearer " + await token(), "Content-Type": "application/json" }, body: JSON.stringify(it) });
      if (r.status >= 500 || r.status === 0) throw new Error("retry");
      S.queue.shift();
    } catch (_) { if (S.queue.length > 30) S.queue.shift(); return; }
  }
};
let T1 = null, T2 = null;
function start() {
  if (!ackOk()) { S.err = ""; push(); return; } // the notice must be read first
  if (!S.st || !S.st.tracked) { S.err = "Time tracking is not turned on for you. Ask the office."; push(); return; }
  S.run = true; S.err = ""; S.lastCursor = screen.getCursorScreenPoint(); planShot();
  T1 = setInterval(tick, 1000); T2 = setInterval(() => { beat(); sendQueue(); }, 60000); push();
}
function pause(msg, exact) { S.run = false; clearInterval(T1); clearInterval(T2); S.err = msg || ""; beat(exact); push(); }
function notify(title, body) { try { new Notification({ title, body }).show(); } catch (_) {} }

/* ---------- window and tray ---------- */
function createWindow() {
  const wa = screen.getPrimaryDisplay().workArea;
  win = new BrowserWindow({ width: 210, height: 236, x: wa.x + wa.width - 226, y: wa.y + wa.height - 252, frame: false, resizable: false,
    alwaysOnTop: true, skipTaskbar: false, maximizable: false, fullscreenable: false, title: "Elite Time Tracker",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false } });
  win.setAlwaysOnTop(true, "floating");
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
    { label: "Show", click: () => win.show() },
    { label: S.run ? "Pause" : "Start", click: () => (S.run ? pause() : start()) },
    { type: "separator" },
    { label: "Open when the computer starts", type: "checkbox", checked: app.getLoginItemSettings().openAtLogin, click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked }) },
    { label: "Sign out", enabled: !!S.sess, click: () => signOut() },
    { label: "Quit", click: () => { app.isQuitting = true; if (S.run) pause(); setTimeout(() => app.quit(), 1500); } },
  ]);
  tray.on("click", () => win.show());
  tray.on("right-click", () => tray.popUpContextMenu(menu()));
  tray.setContextMenu(menu());
  setInterval(() => tray.setContextMenu(menu()), 5000);
}
function signOut() { if (S.run) pause(); S.sess = null; S.st = null; try { fs.unlinkSync(store); } catch (_) {} push(); }

ipcMain.handle("signin", async (_e, { email, password }) => {
  try { await auth("password", { email, password }); await loadState(); S.err = ""; } catch (e) { S.sess = null; return { error: String(e.message || e) }; }
  push(); return { ok: true };
});
ipcMain.handle("big", (_e, on) => { if (!win) return; const wa = screen.getPrimaryDisplay().workArea, w = on ? 360 : 210, h = on ? 430 : 236;
  win.setResizable(true); win.setBounds({ x: wa.x + wa.width - w - 16, y: wa.y + wa.height - h - 16, width: w, height: h }); win.setResizable(false); win.show(); });
ipcMain.handle("ack", () => { saveAck(); push(); return view(); });
ipcMain.handle("toggle", () => { S.run ? pause() : start(); return view(); });
ipcMain.handle("project", (_e, p) => { S.proj = p || ""; return view(); });
ipcMain.handle("view", () => view());
ipcMain.handle("hide", () => win.hide());
ipcMain.handle("signout", () => { signOut(); return view(); });

app.whenReady().then(async () => {
  app.setAppUserModelId("Elite Time Tracker");
  loadSess(); createWindow(); createTray();
  if (S.sess) { try { await loadState(); } catch (e) { S.err = String(e.message || e); if (/sign in|JWT|refresh/i.test(S.err)) signOut(); } }
  push();
  powerMonitor.on("suspend", () => { if (S.run) pause("Paused: computer went to sleep"); });
  powerMonitor.on("lock-screen", () => { if (S.run) pause("Paused: screen locked"); });
  setInterval(push, 15000);
  if (process.env.TT_SELFTEST) selfTest(process.env.TT_SELFTEST);
});
/* developer check with no network: pretend to be signed in, run 4 seconds, take one screenshot, save pictures to a folder */
async function selfTest(dir) {
  S.sess = { access_token: "x", refresh_token: "x", expires_at: Date.now() + 3600e3 }; S.st = { tracked: true, name: "Self test", shot_min: 10, projects: ["Sales"], today_secs: 3600 };
  global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true }), text: async () => "{}" });
  push(); start(); await new Promise((r) => setTimeout(r, 4000));
  S.queue = []; const send = sendQueue; sendQueue = async () => {}; await shot(); sendQueue = send;
  S.queue.forEach((q, i) => fs.writeFileSync(path.join(dir, `shot_${q.monitor}.jpg`), Buffer.from(q.data, "base64")));
  const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(dir, "window.png"), img.toPNG());
  fs.writeFileSync(path.join(dir, "result.json"), JSON.stringify({ view: view(), slots: S.slots, shots: S.queue.length }, null, 1));
  app.isQuitting = true; app.quit();
}
app.on("second-instance", () => { if (win) win.show(); });
app.on("before-quit", () => { app.isQuitting = true; });
app.on("window-all-closed", (e) => e.preventDefault());
