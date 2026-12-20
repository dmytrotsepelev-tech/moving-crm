const bd = document.getElementById("bd");
const pad = (n) => String(n).padStart(2, "0");
const hms = (s) => pad(Math.floor(s / 3600)) + ":" + pad(Math.floor(s % 3600 / 60)) + ":" + pad(s % 60);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let V = null, base = 0, at = 0;
function render() {
  if (!V) return;
  if (!V.signedIn) {
    bd.innerHTML = `<div class="st">Sign in with your CRM email and password</div><input id="em" type="email" placeholder="Email"><input id="pw" type="password" placeholder="Password">
      <button class="go" id="si" style="margin-top:8px">Sign in</button><div class="st bad" id="er">${esc(V.err || "")}</div>`;
    document.getElementById("si").onclick = async () => { const r = await window.tt.signin(document.getElementById("em").value.trim(), document.getElementById("pw").value); if (r && r.error) document.getElementById("er").textContent = r.error; };
    document.getElementById("pw").onkeydown = (e) => { if (e.key === "Enter") document.getElementById("si").click(); };
    return;
  }
  if (V.needAck) {
    window.tt.big && window.tt.big(true);
    bd.innerHTML = `<div class="nt"><b>This computer is tracked while the timer runs</b>
      <p>When you press Start, Elite Furniture Moving records:</p>
      <ul><li>your work time</li><li>keyboard and mouse activity (how much, not what you type)</li><li>the name of the window you are using</li>
      <li>a screenshot of <b>all your screens</b> about every ${+V.shotMinutes || 10} minutes</li></ul>
      <p>Your manager sees this in the company CRM. Nothing is recorded while the timer is paused. Use this computer only for work while the timer runs.</p></div>
      <button class="go" id="ok">I understand</button>`;
    document.getElementById("ok").onclick = async () => { window.tt.big && window.tt.big(false); set(await window.tt.ack()); };
    return;
  }
  const secs = V.run ? base + Math.floor((Date.now() - at) / 1000) : V.today;
  bd.innerHTML = `<div class="tm" id="tm">${hms(secs)}</div><div class="st${V.err ? " bad" : ""}">${esc(V.err || (V.run ? "Running · screenshots on" : "Paused"))}</div>
    <button class="go${V.run ? " pause" : ""}" id="go">${V.run ? "Pause" : "Start"}</button>
    ${V.projects.length ? `<select id="pr"><option value="">No project</option>${V.projects.map((p) => `<option${p === V.proj ? " selected" : ""}>${esc(p)}</option>`).join("")}</select>` : ""}
    <div class="nm"><span class="${V.active ? "on" : ""}"><span class="dot"></span></span>${esc(V.name || "")} · <a id="so">Sign out</a></div>`;
  document.getElementById("go").onclick = async () => { set(await window.tt.toggle()); };
  const pr = document.getElementById("pr"); if (pr) pr.onchange = () => window.tt.project(pr.value);
  document.getElementById("so").onclick = async () => set(await window.tt.signout());
}
function set(v) { V = v; base = v.today; at = Date.now(); render(); }
document.getElementById("hide").onclick = () => window.tt.hide();
window.tt.onState(set);
window.tt.view().then(set);
setInterval(() => { if (V && V.run) { const el = document.getElementById("tm"); if (el) el.textContent = hms(base + Math.floor((Date.now() - at) / 1000)); } }, 1000);
