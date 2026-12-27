/* My Account (Dec 27, 2026): a page like Smart Moving's, opened from the name menu. Contact Info, Email & SMS Signature, Notifications, Password.
   The signature is the one a job's Email and Text boxes use (crm_my_signature). Mobile number and the notification switches live in crm_my_account,
   always only the signed-in person's own row; until the database knows it, the switches are kept on this computer and the mobile number is left out.
   Switched off kinds disappear from the flag for this person only (notify.js reads window.crmNotifOff). Nothing here sends anything. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof VIEWS==="undefined")return;
const E=s=>esc(s==null?"":String(s)),LS=()=>"crm_notif_off:"+String((BOOT&&BOOT.me||{}).email||"").toLowerCase();
const KIND=[["task","New task assigned"],["signed","Estimate signed"],["docs","Document signed"],["pay","Payment received"],["crew","Crew payment to confirm"],["inv","Inventory changed"],["claims","Claim needs attention"],["tickets","Overdue service ticket"],["reviews","Bad review"],["fleet","Truck alert"],["fleetmsg","Message from a mover"]];
let D={},SIG={};
const local=()=>{try{const a=JSON.parse(localStorage.getItem(LS())||"[]");return Array.isArray(a)?a:[]}catch(_){return []}};
const keep=a=>{try{localStorage.setItem(LS(),JSON.stringify(a))}catch(_){}};
const me=async p=>{try{const r=await restCall("crm_my_account",{p:p||{}},true);return r&&r.v2?r:null}catch(e){if(p)throw e;return null}};
window.crmNotifOff=()=>BOOT&&BOOT.me?local():[];
/* the choices follow the person to another computer */
let asked=false;const tm=setInterval(async()=>{if(asked||typeof BOOT==="undefined"||!BOOT||!BOOT.me||MODE!=="rest")return;asked=true;clearInterval(tm);const r=await me();if(r&&JSON.stringify(r.off||[])!==JSON.stringify(local())){keep(r.off||[]);window.crmNotifLoad&&window.crmNotifLoad()}},4000);
const css=document.createElement("style");css.textContent=`.my-p{max-width:900px}.my-p .card{padding:20px;margin-bottom:20px}.my-p h3{margin:0 0 4px;font-size:18px;font-weight:500}.my-g{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:14px}.my-g .w{grid-column:1/3}
.my-g label{display:block;margin:0}.my-g input:not([type=checkbox]),.my-g textarea{width:100%;margin-top:4px}.my-sw{display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;margin-top:14px}.my-sw label{display:flex;flex-direction:row;gap:10px;align-items:center;margin:0;cursor:pointer}.my-sw input{width:18px;height:18px;margin:0;flex:none}
.my-n{float:right;font-size:12px;color:var(--muted)}.my-f{display:flex;gap:10px;justify-content:flex-end;margin:0 0 30px}@media(max-width:700px){.my-g,.my-sw{grid-template-columns:1fr}.my-g .w{grid-column:auto}}`;document.head.appendChild(css);
const phone=v=>{const d=String(v||"").replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:v||""};
VIEWS.myaccount=async()=>{if(!BOOT)await reboot();const [a,s]=await Promise.all([me(),restCall("crm_my_signature",{p:{}},true).catch(()=>null)]);if(location.hash!=="#myaccount")return;
  D=a||{};SIG=s||{};const off=new Set(a?a.off||[]:local()),m=BOOT.me,cnt=(v,n)=>`${String(v||"").length} / ${n}`;
  $("#view").innerHTML=`<div class="my-p"><h1 style="margin:0 0 16px">My Account</h1>
  <div class="card"><h3>Contact Info</h3><div class="my-g"><label>Name<input value="${E(m.name)}" disabled></label><label>Role<input value="${m.role==="admin"?"Admin":"Sales"}" disabled></label><label>Email address<input value="${E(m.email||"")}" disabled></label>${a?`<label>Mobile number<input id="my_mob" type="tel" autocomplete="tel" value="${E(phone(a.mobile))}"></label>`:""}</div><p class="mut sml" style="margin:12px 0 0">Your name and email are how the CRM knows you. An admin changes them under Settings, Users.</p></div>
  <div class="card"><h3>Email &amp; SMS Signature</h3><p class="mut sml" style="margin:0">Added to the emails and texts you write from a job. Tags work too, for example @CompanyPhone.</p><div class="my-g">
   <label class="w">Email signature<span class="my-n" data-for="my_se">${cnt(SIG.email_sig,2000)}</span><textarea id="my_se" rows="6" maxlength="2000">${E(SIG.email_sig)}</textarea></label>
   <label class="w">SMS signature<span class="my-n" data-for="my_st">${cnt(SIG.text_sig,160)}</span><input id="my_st" maxlength="${Math.max(160,String(SIG.text_sig||"").length)}" value="${E(SIG.text_sig)}"></label>
   <label class="chk w" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="my_sa" ${SIG.auto===false?"":"checked"}> Add it on its own when I start an email or text</label></div></div>
  <div class="card"><h3>Notifications</h3><p class="mut sml" style="margin:0">What the flag at the top shows you. Overdue follow-ups always show.${a?"":" Saved on this computer."}</p><div class="my-sw">${KIND.map(([k,l])=>`<label><input type="checkbox" data-k="${k}" ${off.has(k)?"":"checked"}>${l}</label>`).join("")}</div>
   ${ACT.alerts?'<p style="margin:16px 0 0"><button class="btn" data-act="alerts">Desktop Alerts</button> <span class="mut sml">New leads, texts and payments as a small message on this computer.</span></p>':""}</div>
  ${MODE==="rest"?'<div class="card"><h3>Password</h3><p style="margin:12px 0 0"><button class="btn" data-act="pwmodal">Change my password</button></p></div>':""}
  <div class="my-f"><button class="btn" data-act="mycancel">Cancel</button><button class="btn pri" data-act="mysave">Save Changes</button></div></div>`};
document.addEventListener("input",e=>{const n=e.target.id&&/^my_s[et]$/.test(e.target.id)&&document.querySelector(`.my-n[data-for="${e.target.id}"]`);if(n)n.textContent=e.target.value.length+" / "+(e.target.id==="my_se"?2000:160)});
ACT.mycancel=()=>route();
ACT.mysave=async el=>{const mob=$("#my_mob"),off=[...document.querySelectorAll(".my-sw input")].filter(x=>!x.checked).map(x=>x.dataset.k),had=!!D.v2;
  if(mob&&mob.value.trim()&&mob.value.replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"").length!==10)return toast("Type the full mobile number",true);
  el.disabled=true;try{const s=await restCall("crm_my_signature",{p:{email_sig:$("#my_se").value,text_sig:$("#my_st").value,auto:$("#my_sa").checked}},true);
    SET.signatures=Object.assign({},SET.signatures||{},{[String((BOOT.me||{}).email||"admin").toLowerCase()]:s});
    if(had)await me({mobile:mob?mob.value:"",off});keep(off);window.crmNotifLoad&&window.crmNotifLoad();toast("Changes saved")}catch(e){fail(e)}el.disabled=false};
})();
