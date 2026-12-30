/* My Account (Dec 27, 2026): a page like Smart Moving's, opened from the name menu. Contact Info, Email & SMS Signature, Notifications, Password.
   The signature is the one a job's Email and Text boxes use (crm_my_signature). Mobile number and the notification switches live in crm_my_account,
   always only the signed-in person's own row; until the database knows it, the switches are kept on this computer and the mobile number is left out.
   Switched off kinds disappear from the flag for this person only (notify.js reads window.crmNotifOff). Nothing here sends anything. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof VIEWS==="undefined")return;
const E=s=>esc(s==null?"":String(s)),LS=()=>"crm_notif_off:"+String((BOOT&&BOOT.me||{}).email||"").toLowerCase();
const KIND=[["task","New task assigned"],["signed","Estimate signed"],["docs","Document signed"],["pay","Payment received"],["crew","Crew payment to confirm"],["inv","Inventory changed"],["claims","Claim needs attention"],["tickets","Overdue service ticket"],["reviews","Bad review"],["fleet","Truck alert"],["fleetmsg","Message from a mover"]];
let D={},SIG={},CAL=null;
/* Calendar on your phone (Dec 30, 2026): a secret link that Google Calendar, an iPhone or Outlook reads by itself (edge function "calendar"). An admin
   gets every booked job, everybody else their own. Boxes: role permission "Sync Calendar". A new link ends the old one. */
const mayCal=()=>typeof window.can!=="function"||window.can("SyncCalendar");
const calUrl=()=>CFG.url+"/functions/v1/calendar?k="+CAL.token;
const calCard=()=>{if(!CAL)return "";const w=calUrl(CAL.token||"").replace(/^https/,"webcal"),what=CAL.all?"All booked jobs, surveys and box deliveries":"Your own booked jobs, surveys and box deliveries";
 return `<div class="card"><h3>Calendar on your phone</h3><p class="mut sml" style="margin:0">${what} show up in your Google or iPhone calendar, with the address and the phone number, and stay up to date by themselves. No prices.</p>
  ${CAL.token?`<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px"><a class="btn pri" target="_blank" rel="noopener" href="https://calendar.google.com/calendar/r?cid=${encodeURIComponent(w)}">Add to Google Calendar</a><a class="btn" href="${E(w)}">Add to iPhone or Mac</a><button class="btn" data-act="mycalcopy">Copy link</button></div>
  <p class="mut sml" style="margin:12px 0 0">Google looks for changes a few times a day, an iPhone about every hour. Keep the link to yourself: whoever has it can see the jobs.${CAL.used_at?" Last read "+E(new Date(CAL.used_at).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}))+".":""} <button class="btn link sml" data-act="mycalnew">Make a new link</button> <button class="btn link sml" data-act="mycaloff">Turn off</button></p>`
  :`<div style="margin-top:14px"><button class="btn pri" data-act="mycalon">Turn on</button></div>`}</div>`};
const calDo=async(a,t)=>{try{CAL=await restCall("crm_calendar_link",{p:{a}},true);const b=$("#my_cal");if(b)b.innerHTML=calCard();toast(t)}catch(e){fail(e)}};const MX=()=>D.sigmax||2000;
/* Two-step sign-in (Dec 30, 2026): Supabase's own second step with a code app. TW = {id: the finished one, on: [people who have it, admins only]}, NEWF = the one being set up.
   The database refuses a sign-in without the code (crm_gate), index.html asks for it (showCode). */
let TW={},NEWF=null;
const adm=()=>BOOT&&BOOT.me&&BOOT.me.role==="admin";
async function twoLoad(){NEWF=null;TW={};if(MODE!=="rest")return;const [u,l]=await Promise.all([authCall("GET","user").catch(()=>null),adm()?restCall("crm_two_step",{p:{}},true).catch(()=>null):null]);
 if(!u){TW.off=true;return}const F=u.factors||[],f=F.find(x=>x.status==="verified"&&x.factor_type==="totp");TW.id=f&&f.id;TW.old=F.filter(x=>x.status!=="verified").map(x=>x.id);TW.on=(l&&l.on)||[]}
const twoCard=()=>{if(TW.off)return "";const mine=String((BOOT.me||{}).email||"").toLowerCase(),L=(TW.on||[]).filter(e=>e!==mine);
 return `<div class="card"><h3>Two-step sign-in</h3><p class="mut sml" style="margin:0">${TW.id?"On. After your password the CRM asks for a code from your phone.":"After your password the CRM asks for a code from your phone, so a stolen password alone opens nothing. You need a free code app, such as Google Authenticator, or the Passwords app on an iPhone."}</p>
 ${NEWF?`<div style="display:flex;gap:20px;flex-wrap:wrap;margin-top:14px;align-items:flex-start"><img alt="Code to scan with your phone" width="180" height="180" style="background:#fff;border-radius:6px;padding:8px" src="data:image/svg+xml;utf8,${encodeURIComponent(NEWF.svg)}"><div style="flex:1;min-width:230px"><p style="margin:0 0 8px">1. Scan the picture with the code app. Or type this key into it:</p><p style="margin:0 0 12px;overflow-wrap:anywhere"><code>${E(NEWF.secret)}</code></p>
   <label>2. Type the 6 numbers the app shows<input id="my_2c" inputmode="numeric" autocomplete="one-time-code" maxlength="7" style="max-width:180px;display:block;margin-top:4px"></label><div id="my_2e" role="alert"></div><div style="display:flex;gap:10px;margin-top:12px"><button class="btn pri" data-act="my2ok">Turn on</button><button class="btn" data-act="my2no">Cancel</button></div></div></div>`
 :`<div style="margin-top:14px">${TW.id?'<button class="btn" data-act="my2off">Turn off</button>':'<button class="btn pri" data-act="my2on">Set up</button>'}</div>`}
 ${L.length?`<h4>Other people who have it on</h4>${L.map(e=>`<div style="display:flex;gap:12px;align-items:center;margin-top:6px"><span>${E(e)}</span><button class="btn sm" data-act="my2reset" data-e="${E(e)}" title="For a person who lost the phone">Take off</button></div>`).join("")}`:""}</div>`};
const twoDraw=()=>{const b=$("#my_two");if(b)b.innerHTML=twoCard()};
ACT.my2on=async el=>{el.disabled=true;try{for(const id of TW.old||[])await authCall("DELETE","factors/"+id).catch(()=>{});TW.old=[];
  const r=await authCall("POST","factors",{factor_type:"totp",friendly_name:"CRM "+new Date().toISOString().slice(0,16).replace("T"," "),issuer:"Elite Furniture CRM"}),t=r.totp||{};
  NEWF={id:r.id,svg:String(t.qr_code||"").replace(/^data:image\/svg\+xml;utf-?8,/,""),secret:t.secret||""};twoDraw();$("#my_2c").focus()}catch(e){el.disabled=false;fail(e)}};
ACT.my2no=()=>{const id=NEWF&&NEWF.id;NEWF=null;twoDraw();if(id)authCall("DELETE","factors/"+id).catch(()=>{})};
ACT.my2ok=async el=>{const c=$("#my_2c").value.replace(/\D/g,"");if(c.length!==6)return toast("Type the 6 numbers from the app",true);el.disabled=true;
  try{await codeOk(NEWF.id,c);TW.id=NEWF.id;NEWF=null;twoDraw();toast("Two-step sign-in is on")}catch(e){el.disabled=false;const b=$("#my_2e");if(b)b.innerHTML=`<div class="banner bad" style="margin-top:8px">${/invalid|code/i.test(e.message)?"That code is not right. Wait for the next one and try again.":E(friendly(e))}</div>`}};
ACT.my2off=async el=>{if(!confirm("Turn two-step sign-in off? Then your password alone opens the CRM."))return;el.disabled=true;try{await authCall("DELETE","factors/"+TW.id);TW.id=null;twoDraw();toast("Turned off")}catch(e){el.disabled=false;fail(e)}};
ACT.my2reset=async el=>{const em=el.dataset.e;if(!confirm("Take two-step sign-in off for "+em+"? They can sign in with the password alone and set it up again."))return;el.disabled=true;try{const r=await restCall("crm_two_step",{p:{a:"reset",email:em}},true);TW.on=r.on||[];twoDraw();toast("Taken off")}catch(e){el.disabled=false;fail(e)}};
const local=()=>{try{const a=JSON.parse(localStorage.getItem(LS())||"[]");return Array.isArray(a)?a:[]}catch(_){return []}};
const keep=a=>{try{localStorage.setItem(LS(),JSON.stringify(a))}catch(_){}};
const me=async p=>{try{const r=await restCall("crm_my_account",{p:p||{}},true);return r&&r.v2?r:null}catch(e){if(p)throw e;return null}};
window.crmNotifOff=()=>BOOT&&BOOT.me?local():[];
/* the choices follow the person to another computer */
let asked=false;const tm=setInterval(async()=>{if(asked||typeof BOOT==="undefined"||!BOOT||!BOOT.me||MODE!=="rest")return;asked=true;clearInterval(tm);const r=await me();if(r&&JSON.stringify(r.off||[])!==JSON.stringify(local())){keep(r.off||[]);window.crmNotifLoad&&window.crmNotifLoad()}},4000);
const css=document.createElement("style");css.textContent=`.my-p{max-width:1570px}.my-p .card{padding:20px;margin-bottom:20px}.my-p h3{margin:0 0 4px;font-size:18px;font-weight:500}.my-g{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:14px}.my-g .w{grid-column:1/3}
.my-g label{display:block;margin:0}.my-g input:not([type=checkbox]),.my-g textarea{width:100%;margin-top:4px}.my-p h4{margin:24px 0 2px;font-size:14px;font-weight:500}.my-sw{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;margin-top:12px}.my-sw label{display:flex;flex-direction:row;gap:10px;align-items:center;justify-content:space-between;margin:0;cursor:pointer;min-height:45px;padding:0 14px;border:1px solid var(--line);border-radius:4px;background:var(--panel2);box-sizing:border-box}.my-lk{position:relative;display:block}.my-lk svg{position:absolute;right:12px;top:calc(50% + 2px);transform:translateY(-50%);width:18px;height:18px;color:var(--muted)}.my-lk input{background:var(--panel2)}.my-sw input{width:18px;height:18px;margin:0;flex:none}
.my-n{float:right;font-size:12px;color:var(--muted)}.my-f{display:flex;gap:10px;justify-content:flex-end;margin:18px 0 0}@media(max-width:700px){.my-g,.my-sw{grid-template-columns:1fr}.my-g .w{grid-column:auto}}`;document.head.appendChild(css);
const phone=v=>{const d=String(v||"").replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:v||""};
VIEWS.myaccount=async()=>{if(!BOOT)await reboot();const [a,s,c]=await Promise.all([me(),restCall("crm_my_signature",{p:{}},true).catch(()=>null),mayCal()?restCall("crm_calendar_link",{p:{}},true).catch(()=>null):null,twoLoad()]);CAL=c;if(location.hash!=="#myaccount")return;
  D=a||{};SIG=s||{};const off=new Set(a?a.off||[]:local()),m=BOOT.me,cnt=(v,n)=>`${String(v||"").length} / ${n}`;
  const lock='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/></svg>',fix=(l,v)=>`<label>${l}<span class="my-lk"><input value="${E(v)}" disabled title="An admin changes this under Settings, Users">${lock}</span></label>`;
  $("#view").innerHTML=ph("","Profile - Update your account details and password")+`<div class="my-p">
  <div class="card"><h3>Contact Info</h3><div class="my-g">${fix("Full Name *",m.name)}${fix("Email",m.email||"")}${fix("Role",m.role==="admin"?"Admin":"Sales")}${a&&"office" in a?`<label>Office Number<input id="my_off" type="tel" maxlength="40" placeholder="(555) 555-5555 ext 555" value="${E(a.office)}"></label>`:""}${a?`<label>Mobile Number<input id="my_mob" type="tel" autocomplete="tel" placeholder="(###) ###-####" value="${E(phone(a.mobile))}"></label>`:""}</div>
   <h4>What should the flag at the top show you?</h4><p class="mut sml" style="margin:0">Overdue follow-ups always show.${a?"":" Saved on this computer."}</p><div class="my-sw">${KIND.map(([k,l])=>`<label><span>${l}</span><input type="checkbox" data-k="${k}" ${off.has(k)?"":"checked"}></label>`).join("")}</div>
   ${ACT.alerts?'<p style="margin:16px 0 0"><button class="btn" data-act="alerts">Desktop Alerts</button> <span class="mut sml">New leads, texts and payments as a small message on this computer.</span></p>':""}</div>
  ${MODE==="rest"?`<div class="card"><h3>Update Password</h3><div class="my-g"><label>New Password *<input id="my_pa" type="password" autocomplete="new-password"></label><label>Confirm Password *<input id="my_pb" type="password" autocomplete="new-password"></label></div><p class="mut sml" style="margin:8px 0 0">At least 10 characters.</p><div id="my_pe" role="alert"></div><div class="my-f"><button class="btn pri" data-act="mypw">Change Password</button></div></div>`:""}
  ${MODE==="rest"?`<div id="my_two">${twoCard()}</div>`:""}
  <div id="my_cal">${calCard()}</div>
  <div class="card"><h3>Email &amp; SMS Signature</h3><p class="mut sml" style="margin:0">Both signatures are used in Sales Templates through the @YourSignature tag, and in the emails and texts you write from a job.</p><div class="my-g">
   <label class="w">Email Signature<span class="my-n" data-for="my_se">${cnt(SIG.email_sig,MX())}</span><textarea id="my_se" rows="8" maxlength="${MX()}">${E(SIG.email_sig)}</textarea></label>
   <label class="w">SMS Signature<span class="my-n" data-for="my_st">${cnt(SIG.text_sig,160)}</span><input id="my_st" maxlength="${Math.max(160,String(SIG.text_sig||"").length)}" value="${E(SIG.text_sig)}"></label>
   <label class="chk w" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="my_sa" ${SIG.auto===false?"":"checked"}> Add it on its own when I start an email or text</label></div>
   <div class="my-f"><button class="btn link" data-act="mycancel">Cancel</button><button class="btn pri" data-act="mysave">Save Changes</button></div></div></div>`};
ACT.mypw=async el=>{const a=$("#my_pa").value,b=$("#my_pb").value,err=t=>{$("#my_pe").innerHTML=t?`<div class="banner bad" style="margin-top:10px">${E(t)}</div>`:""};err("");
  if(a.length<10)return err("Use at least 10 characters.");if(a!==b)return err("The two passwords do not match.");el.disabled=true;
  try{const r=await fetch(CFG.url+"/auth/v1/user",{method:"PUT",headers:{apikey:CFG.key,"Content-Type":"application/json",Authorization:"Bearer "+SESS.access_token},body:JSON.stringify({password:a})}),j=await r.json().catch(()=>({}));
    if(!r.ok)err(j.msg||j.message||j.error_description||"The password could not be changed. Sign out, sign in again and retry.");else{$("#my_pa").value=$("#my_pb").value="";toast("Password changed")}}catch(e){err(friendly(e))}el.disabled=false};
document.addEventListener("input",e=>{const n=e.target.id&&/^my_s[et]$/.test(e.target.id)&&document.querySelector(`.my-n[data-for="${e.target.id}"]`);if(n)n.textContent=e.target.value.length+" / "+(e.target.id==="my_se"?MX():160)});
ACT.mycancel=()=>route();
ACT.mycalon=()=>calDo("new","Your calendar link is ready");
ACT.mycalnew=()=>{if(confirm("Make a new link? The old one stops working, so add the new one to your calendar again."))calDo("new","New link made. The old one no longer works.")};
ACT.mycaloff=()=>{if(confirm("Turn the calendar link off? The jobs disappear from your phone calendar."))calDo("off","Turned off")};
ACT.mycalcopy=async()=>{const u=calUrl();try{await navigator.clipboard.writeText(u);toast("Link copied")}catch(_){window.prompt("Copy this link",u)}};
ACT.mysave=async el=>{const mob=$("#my_mob"),off=[...document.querySelectorAll(".my-sw input")].filter(x=>!x.checked).map(x=>x.dataset.k),had=!!D.v2;
  if(mob&&mob.value.trim()&&mob.value.replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"").length!==10)return toast("Type the full mobile number",true);
  el.disabled=true;try{const s=await restCall("crm_my_signature",{p:{email_sig:$("#my_se").value,text_sig:$("#my_st").value,auto:$("#my_sa").checked}},true);
    SET.signatures=Object.assign({},SET.signatures||{},{[String((BOOT.me||{}).email||"admin").toLowerCase()]:s});
    if(had)await me({mobile:mob?mob.value:"",off,...($("#my_off")?{office:$("#my_off").value}:{})});keep(off);window.crmNotifLoad&&window.crmNotifLoad();toast("Changes saved")}catch(e){fail(e)}el.disabled=false};
})();
