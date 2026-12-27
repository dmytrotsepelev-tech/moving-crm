const bd = document.getElementById("bd");
const pad = (n) => String(n).padStart(2, "0");
const hms = (s) => pad(Math.floor(s / 3600)) + ":" + pad(Math.floor(s % 3600 / 60)) + ":" + pad(s % 60);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hm = (s) => pad(Math.floor(s / 3600)) + ":" + pad(Math.floor(s % 3600 / 60));
const hm1 = (s) => hm(s).replace(/^0(?=\d:)/, ""); // 4:26, like Tahometer
const pt = (t) => new Date(t).toLocaleTimeString("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" });
const mini = document.getElementById("mini"), go = document.getElementById("mgo"), grip = document.getElementById("mup");
let over = false, V = null, base = 0, at = 0, shownAway = 0, shown = "";
/* the square is only drawn again when something in it changed, never under someone who is typing or picking */
function paint(html) { if (shown === html) return false; const a = document.activeElement; if (shown && a && bd.contains(a) && /^(INPUT|SELECT)$/.test(a.tagName) && html.slice(0, 40) === shown.slice(0, 40)) return false; shown = html; bd.innerHTML = html; return true; }
function render() {
  if (!V) return;
  document.body.classList.toggle("small", !!V.mini);
  go.title = V.run ? "Pause" : "Start"; go.classList.toggle("on", !!V.run); mini.classList.toggle("off", !!V.err); mini.classList.toggle("wait", !!V.net || !!V.other);
  mini.style.background = V.err ? "" : `rgba(38,40,43,${(V.prefs.opacity || 50) / 100})`;
  mini.title = V.err || (V.net ? "No internet, but everything is OK: your time is kept here" : V.other ? "Your timer also runs on another computer or in the browser" : ""); document.getElementById("mbag").classList.toggle("none", !V.signedIn || !(V.projects || []).length);
  document.getElementById("mt").textContent = hm1(V.run ? base + Math.floor((Date.now() - at) / 1000) : V.today);
  if (V.mini) { shownAway = 0; shown = ""; return; }
  over = false;
  if (V.away && V.signedIn && !V.needAck) { if (shownAway !== V.away.to) { shownAway = V.away.to; shown = ""; awayForm(); } return; } // never redrawn while someone types
  shownAway = 0;
  if (!V.signedIn) {
    if (!paint(`<div class="st">${V.expired ? "Please sign in again. Your time is kept here." : "Sign in with your CRM email and password"}</div><input id="em" type="email" placeholder="Email" value="${esc(V.email || "")}"><input id="pw" type="password" placeholder="Password">
      <button class="go" id="si" style="margin-top:8px">Sign in</button><div class="st bad" id="er">${esc(V.err || "")}</div>`)) return;
    document.getElementById("si").onclick = async () => { const r = await window.tt.signin(document.getElementById("em").value.trim(), document.getElementById("pw").value); if (r && r.error) document.getElementById("er").textContent = r.error; };
    document.getElementById("pw").onkeydown = (e) => { if (e.key === "Enter") document.getElementById("si").click(); };
    return;
  }
  if (V.needAck) {
    if (!paint(`<div class="nt"><b>This computer is tracked while the timer runs</b>
      <p>When you press Start, Elite Furniture Moving records:</p>
      <ul><li>your work time</li><li>keyboard and mouse activity (how much, not what you type)</li><li>the name of the window you are using</li>
      <li>a screenshot of <b>all your screens</b> about every ${+V.shotMinutes || 10} minutes</li></ul>
      <p>Your manager sees this in the company CRM. Nothing is recorded while the timer is paused. Use this computer only for work while the timer runs.</p></div>
      <button class="go" id="ok">I understand</button>`)) return;
    document.getElementById("ok").onclick = async () => { set(await window.tt.ack()); };
    return;
  }
  if (V.panel) { settings(); return; }
  const secs = V.run ? base + Math.floor((Date.now() - at) / 1000) : V.today;
  const note = V.err || (V.net ? "No internet, but everything is OK: your time is kept here" : V.other ? "Also running on another computer or in the browser. The same minutes count once." : V.run ? "Running · screenshots on" : "Paused");
  const fresh = paint(`<div class="tm" id="tm"></div><div class="st${V.err ? " bad" : V.net || V.other ? " warn" : ""}">${esc(note)}</div>
    <button class="go${V.run ? " pause" : ""}" id="go">${V.run ? "Pause" : "Start"}</button>
    ${V.projects.length ? `<select id="pr"><option value="">No project</option>${V.projects.map((p) => `<option${p === V.proj ? " selected" : ""}>${esc(p)}</option>`).join("")}</select>` : ""}
    <div class="nm${V.limit && V.limit - V.week <= 3600 ? " near" : ""}">${V.week == null ? "" : "Week " + hm(V.week)}${V.limit ? ` of ${Math.round(V.limit / 36) / 100} h` : ""}</div>
    ${V.update ? `<div class="nm"><a id="up"><b>Update to version ${esc(V.update)}</b></a></div>` : ""}
    <div class="nm"><a id="my">My time</a> · <a id="se">Settings</a></div>
    <div class="nm"><span class="${V.active ? "on" : ""}"><span class="dot"></span></span>${esc(V.name || "")} · <a id="so">Sign out</a></div>`);
  document.getElementById("tm").textContent = hms(secs);
  if (!fresh) return;
  document.getElementById("my").onclick = () => window.tt.link("time");
  document.getElementById("se").onclick = async () => set(await window.tt.panel(true));
  if (V.update) document.getElementById("up").onclick = () => window.tt.link("update");
  document.getElementById("go").onclick = async () => { set(await window.tt.toggle()); };
  const pr = document.getElementById("pr"); if (pr) pr.onchange = () => window.tt.project(pr.value);
  document.getElementById("so").onclick = async () => set(await window.tt.signout());
}
/* the settings of Tahometer's control panel */
function settings() {
  const p = V.prefs, box = (k, t) => `<label class="ck"><input type="checkbox" data-k="${k}"${p[k] ? " checked" : ""}> ${t}</label>`;
  if (!paint(`<div class="nt set"><b>Settings</b>
    <label class="ck">Show screenshot preview <input type="number" min="0" max="30" data-k="preview" value="${+p.preview}"> sec</label>
    <label class="ck">Size of the timer <select data-k="size">${["small", "standard", "large"].map((s) => `<option value="${s}"${s === p.size ? " selected" : ""}>${s[0].toUpperCase() + s.slice(1)}</option>`).join("")}</select></label>
    <label class="ck">See-through <input type="range" min="20" max="100" step="5" data-k="opacity" value="${120 - p.opacity}"></label>
    ${box("autoStart", "Start tracking when the app opens")}${box("atLogin", "Open when the computer starts")}
    ${box("keys", "Hot keys")}<div class="keys">Start Ctrl+Alt+W<br>Stop Ctrl+Alt+S<br>My time Ctrl+Alt+X</div></div>
    <button class="go" id="sd">Done</button><div class="nm">Version ${esc(V.version)}</div>`)) return;
  bd.querySelectorAll("[data-k]").forEach((e) => { e.onchange = () => window.tt.pref(e.dataset.k, e.type === "checkbox" ? e.checked : e.dataset.k === "opacity" ? 120 - e.value : e.value); });
  document.getElementById("sd").onclick = async () => set(await window.tt.panel(false));
}
function awayForm() {
  const a = V.away, m = Math.floor((a.to - a.from) / 60000);
  bd.innerHTML = `<div class="nt"><b>You were away ${pt(a.from)} – ${pt(a.to)}</b><p>Were you working away from the computer?</p></div>
    <input id="an" maxlength="300" placeholder="What were you doing? (call…)"><input id="am" type="number" min="1" max="${m}" value="${m}" title="Minutes">
    ${V.projects.length ? `<select id="ap"><option value="">No project</option>${V.projects.map((p) => `<option${p === V.proj ? " selected" : ""}>${esc(p)}</option>`).join("")}</select>` : ""}
    <button class="go" id="aa" style="margin-top:8px;background:#2a9fd6">Add time</button><button class="go skip" id="as">Skip</button><div class="st bad" id="ae"></div>`;
  const send = async (x) => { const r = await window.tt.away(x); if (r && r.error) { document.getElementById("ae").textContent = r.error; return; } set(await window.tt.view()); };
  document.getElementById("aa").onclick = () => send({ note: document.getElementById("an").value, minutes: document.getElementById("am").value, project: (document.getElementById("ap") || {}).value || "" });
  document.getElementById("as").onclick = () => send(null);
}
function set(v) { V = v; base = v.today; at = Date.now(); render(); }
document.getElementById("hide").onclick = () => window.tt.hide();
document.getElementById("less").onclick = () => window.tt.open(false);
/* the strip: drag it by any part of it; around it clicks go to the program below */
let down = null, dragged = false;
document.addEventListener("mousemove", (e) => { if (!V || !V.mini || down) return; const h = !!(e.target.closest && e.target.closest("#mini")); if (h !== over) { over = h; window.tt.hit(h); } });
document.addEventListener("mouseleave", () => { if (over && !down) { over = false; window.tt.hit(false); } });
mini.addEventListener("click", (e) => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }, true);
go.onclick = async () => set(await window.tt.toggle());
document.getElementById("mhide").onclick = () => { over = false; window.tt.hit(false); window.tt.hide(); };
document.getElementById("mbag").onclick = async () => { over = false; await window.tt.open(true); setTimeout(() => { const p = document.getElementById("pr"); if (p) p.focus(); }, 150); };
grip.onclick = () => { over = false; window.tt.open(true); };
mini.onpointerdown = (e) => { if (e.button) return; down = { x: e.screenX, y: e.screenY }; dragged = false; window.tt.drag(true); };
mini.onpointermove = (e) => { if (!down) return; if (!dragged) { if (Math.hypot(e.screenX - down.x, e.screenY - down.y) < 5) return; dragged = true; mini.setPointerCapture(e.pointerId); } window.tt.dragmove(); };
mini.onpointerup = mini.onpointercancel = () => { if (!down) return; down = null; window.tt.drag(false); if (dragged) setTimeout(() => { dragged = false; }, 50); };
window.tt.onState(set);
window.tt.view().then(set);
setInterval(() => { if (V && V.run) { const el = document.getElementById("tm"); const n = base + Math.floor((Date.now() - at) / 1000); if (el) el.textContent = hms(n); document.getElementById("mt").textContent = hm1(n); } }, 1000);
