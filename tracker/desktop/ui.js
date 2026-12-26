const bd = document.getElementById("bd");
const pad = (n) => String(n).padStart(2, "0");
const hms = (s) => pad(Math.floor(s / 3600)) + ":" + pad(Math.floor(s % 3600 / 60)) + ":" + pad(s % 60);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hm = (s) => pad(Math.floor(s / 3600)) + ":" + pad(Math.floor(s % 3600 / 60));
const hm1 = (s) => hm(s).replace(/^0(?=\d:)/, ""); // 4:26, like Tahometer
const pt = (t) => new Date(t).toLocaleTimeString("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" });
const mini = document.getElementById("mini"), go = document.getElementById("mgo"), grip = document.getElementById("mup");
let over = false, V = null, base = 0, at = 0, shownAway = 0;
function render() {
  if (!V) return;
  document.body.classList.toggle("small", !!V.mini);
  go.title = V.run ? "Pause" : "Start"; go.classList.toggle("on", !!V.run); mini.classList.toggle("off", !!V.err);
  mini.title = V.err || ""; document.getElementById("mbag").classList.toggle("none", !V.signedIn || !(V.projects || []).length);
  document.getElementById("mt").textContent = hm1(V.run ? base + Math.floor((Date.now() - at) / 1000) : V.today);
  if (V.mini) { shownAway = 0; return; }
  over = false;
  if (V.away && V.signedIn && !V.needAck) { if (shownAway !== V.away.to) { shownAway = V.away.to; awayForm(); } return; } // never redrawn while someone types
  shownAway = 0;
  if (!V.signedIn) {
    bd.innerHTML = `<div class="st">Sign in with your CRM email and password</div><input id="em" type="email" placeholder="Email"><input id="pw" type="password" placeholder="Password">
      <button class="go" id="si" style="margin-top:8px">Sign in</button><div class="st bad" id="er">${esc(V.err || "")}</div>`;
    document.getElementById("si").onclick = async () => { const r = await window.tt.signin(document.getElementById("em").value.trim(), document.getElementById("pw").value); if (r && r.error) document.getElementById("er").textContent = r.error; };
    document.getElementById("pw").onkeydown = (e) => { if (e.key === "Enter") document.getElementById("si").click(); };
    return;
  }
  if (V.needAck) {
    bd.innerHTML = `<div class="nt"><b>This computer is tracked while the timer runs</b>
      <p>When you press Start, Elite Furniture Moving records:</p>
      <ul><li>your work time</li><li>keyboard and mouse activity (how much, not what you type)</li><li>the name of the window you are using</li>
      <li>a screenshot of <b>all your screens</b> about every ${+V.shotMinutes || 10} minutes</li></ul>
      <p>Your manager sees this in the company CRM. Nothing is recorded while the timer is paused. Use this computer only for work while the timer runs.</p></div>
      <button class="go" id="ok">I understand</button>`;
    document.getElementById("ok").onclick = async () => { set(await window.tt.ack()); };
    return;
  }
  const secs = V.run ? base + Math.floor((Date.now() - at) / 1000) : V.today;
  bd.innerHTML = `<div class="tm" id="tm">${hms(secs)}</div><div class="st${V.err ? " bad" : ""}">${esc(V.err || (V.run ? "Running · screenshots on" : "Paused"))}</div>
    <button class="go${V.run ? " pause" : ""}" id="go">${V.run ? "Pause" : "Start"}</button>
    ${V.projects.length ? `<select id="pr"><option value="">No project</option>${V.projects.map((p) => `<option${p === V.proj ? " selected" : ""}>${esc(p)}</option>`).join("")}</select>` : ""}
    <div class="nm${V.limit && V.limit - V.week <= 3600 ? " near" : ""}">${V.week == null ? "" : "Week " + hm(V.week)}${V.limit ? ` of ${Math.round(V.limit / 36) / 100} h` : ""}</div>
    <div class="nm"><span class="${V.active ? "on" : ""}"><span class="dot"></span></span>${esc(V.name || "")} · <a id="so">Sign out</a></div>`;
  document.getElementById("go").onclick = async () => { set(await window.tt.toggle()); };
  const pr = document.getElementById("pr"); if (pr) pr.onchange = () => window.tt.project(pr.value);
  document.getElementById("so").onclick = async () => set(await window.tt.signout());
}
function awayForm() {
  const a = V.away, m = Math.floor((a.to - a.from) / 60000);
  bd.innerHTML = `<div class="nt"><b>You were away ${pt(a.from)} – ${pt(a.to)}</b><p>Were you working away from the computer?</p></div>
    <input id="an" maxlength="300" placeholder="What were you doing? (call…)"><input id="am" type="number" min="1" max="${m}" value="${m}" title="Minutes">
    <button class="go" id="aa" style="margin-top:8px;background:#2a9fd6">Add time</button><button class="go skip" id="as">Skip</button><div class="st bad" id="ae"></div>`;
  const send = async (x) => { const r = await window.tt.away(x); if (r && r.error) { document.getElementById("ae").textContent = r.error; return; } set(await window.tt.view()); };
  document.getElementById("aa").onclick = () => send({ note: document.getElementById("an").value, minutes: document.getElementById("am").value });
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
