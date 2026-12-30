/* Tell the customer (Dec 27, 2026). Smart Moving offers to notify the customer when a job is booked, confirmed, cancelled or moved to another day, and when a survey or a box delivery is planned.
   Here a small bar does the same after the change is saved: it puts the message in the Sales tab box, and a person reads it and
   presses Send. Nothing goes out by itself. A template in Settings with the same name and kind replaces the wording below. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof api!=="function")return;
const E=s=>esc(String(s==null?"":s));
const T={booked:{name:"Move booked",say:"Job booked.",
  email:{subject:"Your move is booked",body:"Hi @FirstName,\n\nThank you for choosing @CompanyName. Your move is booked for @JobDate. If anything is not right or you have any questions, please call us at @CompanyPhone or reply to this email."},
  text:{body:"Hi @FirstName, this is @CompanyName. Your move is booked for @JobDate. If anything is not right, call or text us at @CompanyPhone."}},
 confirmed:{name:"Move confirmed",say:"Job confirmed.",
  email:{subject:"Your move is confirmed",body:"Hi @FirstName,\n\nYour move with @CompanyName on @JobDate is confirmed. If anything has changed, please call us at @CompanyPhone or reply to this email."},
  text:{body:"Hi @FirstName, this is @CompanyName. Your move on @JobDate is confirmed. If anything has changed, call or text us at @CompanyPhone."}},
 cancel:{name:"Move cancelled",say:"Job cancelled.",
  email:{subject:"Your move has been cancelled",body:"Hi @FirstName,\n\nYour move with @CompanyName is cancelled. If you would like to pick another day or have any questions, please call us at @CompanyPhone or reply to this email."},
  text:{body:"Hi @FirstName, this is @CompanyName. Your move is cancelled. If you would like to pick another day, call or text us at @CompanyPhone."}},
 moved:{name:"Move date changed",say:"Move date changed.",
  email:{subject:"Your move date has changed",body:"Hi @FirstName,\n\nWe changed the date of your move with @CompanyName to @JobDate. If anything is not right, please call us at @CompanyPhone or reply to this email."},
  text:{body:"Hi @FirstName, this is @CompanyName. We changed your move date to @JobDate. If anything is not right, call or text us at @CompanyPhone."}}};
/* surveys and box deliveries (Dec 30, 2026). @VisitDate and @VisitTime are filled in here, also in a template of the same name from Settings */
const V=(name,say,subject,mail,sms)=>({name,say,email:{subject,body:"Hi @FirstName,\n\n"+mail+" please call us at @CompanyPhone or reply to this email."},text:{body:"Hi @FirstName, this is @CompanyName. "+sms+" call or text us at @CompanyPhone."}});
const OTHER=" If another time is better for you,";
Object.assign(T,{
 survey_video:V("Video survey scheduled","Survey saved.","Your video survey","We planned a video call to look at the items of your move on @VisitDate@VisitTime. Please have your phone ready, and we will go through your rooms together."+OTHER,"We planned a video call to look at your items on @VisitDate@VisitTime."+OTHER),
 survey_home:V("Home survey scheduled","Survey saved.","Your in-home survey","We planned a visit to your home on @VisitDate@VisitTime to look at the items of your move."+OTHER,"We planned a visit to your home on @VisitDate@VisitTime to look at your items."+OTHER),
 survey_photos:V("Survey photos requested","Survey saved.","Photos of your items","To give you a better estimate, please send us photos or a short video of the items you are moving by @VisitDate. If you have any questions,","Please send us photos or a short video of the items you are moving by @VisitDate, so we can give you a better estimate. Any questions,"),
 survey_off:V("Survey cancelled","Survey taken off.","Your survey is cancelled","The survey planned for @VisitDate@VisitTime is cancelled. If you would like to pick another time,","The survey planned for @VisitDate@VisitTime is cancelled. To pick another time,"),
 box_on:V("Box delivery scheduled","Box delivery saved.","Your box delivery","We planned to bring your boxes on @VisitDate@VisitTime."+OTHER,"We planned to bring your boxes on @VisitDate@VisitTime."+OTHER),
 box_off:V("Box delivery cancelled","Box delivery taken off.","Your box delivery is cancelled","The box delivery planned for @VisitDate@VisitTime is cancelled. If you would like to pick another day,","The box delivery planned for @VisitDate@VisitTime is cancelled. To pick another day,")});
const day=d=>new Date(d+"T12:00:00Z").toLocaleDateString("en-US",{timeZone:"UTC",weekday:"long",month:"long",day:"numeric"});
const clock=t=>{const m=/^(\d\d):(\d\d)/.exec(t||"");return m?((m[1]%12)||12)+":"+m[2]+(m[1]>11?" PM":" AM"):""};
const put=(s,v)=>String(s||"").replace(/@VisitDate/g,()=>v.d).replace(/@VisitTime/g,()=>v.t);
let N=null,bar=null;
const here=()=>N&&typeof P!=="undefined"&&P&&P.opp&&P.opp.id===N.id;
function hide(){N=null;if(bar){bar.remove();bar=null}}
function show(kind,o,v){N={id:o.id,kind,v:v||null};if(!o.email&&!o.phone)return hide();
 if(!bar){bar=document.createElement("div");bar.id="jn";bar.setAttribute("role","status");document.body.appendChild(bar)}
 bar.innerHTML=`<div class="jn-t"><b>${E(T[kind].say)}</b> Tell ${E(o.customer_name||"the customer")}?</div><div class="jn-b">${o.email?'<button class="btn pri sm" data-act="jnwrite" data-k="email">Write an email</button>':""}${o.phone?'<button class="btn sm" data-act="jnwrite" data-k="text">Write a text</button>':""}<button class="btn sm" data-act="jnno">Not now</button></div>`}
window.crmTell=show;
ACT.jnno=hide;
ACT.jnwrite=async el=>{const k=el.dataset.k;if(!here())return hide();const w=T[N.kind],v=N.v;hide();
 if((location.hash||"").slice(1)!=="opp"){ST.otab="sales";go("opp");await new Promise(ok=>{let n=0;const t=setInterval(()=>{if($("#st-root")||++n>60){clearInterval(t);ok()}},100)});if(!$("#st-root"))return}
 (k==="email"?ACT.stmailto:ACT.sttext)();
 setTimeout(()=>{const b=$(k==="email"?"#st_ed":"#st_body");if(!b)return;
  if($("#mf_dr"))toast("There is a draft in this box already, so it was left as it is",true);
  else{const L=SET.templates=SET.templates||[],at=L.findIndex(t=>t.name===w.name&&t.kind===k),own=L[at],t={...(own||{name:w.name,kind:k,...w[k]})};
   if(v){t.body=put(t.body,v);if(t.subject)t.subject=put(t.subject,v)}
   if(own)L[at]=t;else L.push(t);try{ACT.sttpl({dataset:{n:w.name}})}finally{const i=L.indexOf(t);if(i>=0){if(own)L[i]=own;else L.splice(i,1)}}}
  const f=$(k==="email"?"#st_ed":"#st_body");if(f){f.scrollIntoView({block:"center"});f.focus({preventScroll:true})}},60)};
const real=api;
api=async function(action,p){
 const o=action==="save_opp"&&p&&p.id&&typeof P!=="undefined"&&P&&P.opp&&P.opp.id===p.id?P.opp:null,was=o&&{s:o.status,d:String(o.service_date||"").slice(0,10)};
 const r=await real.apply(this,arguments);
 try{const n=was&&was.s==="booked"&&r&&r.opp;if(n&&n.id===p.id){const d=String(n.service_date||"").slice(0,10),pt=(p.patch||{});
  if(n.status==="cancelled")show("cancel",n);else if(n.status==="booked"&&"service_date" in pt&&d&&was.d&&d!==was.d)show("moved",n)}}catch(_){/* the save itself worked */}
 return r};
/* the two cards on the Estimate tab and the survey calendar: only a new, changed or removed day that is not in the past asks */
[["sxsurvey","survey"],["sxbox","box_delivery"]].forEach(([a,k])=>{const f=ACT[a];if(!f)return;
 const look=o=>{const x=((o||{}).extra||{})[k]||{};return {d:String(x.date||"").slice(0,10),t:k==="survey"?clock(x.time):String(x.win||"").trim(),kind:x.kind||"",done:!!x.done}};
 ACT[a]=async function(){const o=P&&P.opp,was=look(o),r=await f.apply(this,arguments);
  try{const n=P&&P.opp;if(!o||!n||n===o||n.id!==o.id||["cancelled","completed","closed"].includes(n.status))return r;
   const now=look(n),cur=now.d||was.d;if(!cur||now.done||was.done||cur<String(BOOT.today||"").slice(0,10)||(now.d===was.d&&now.t===was.t&&now.kind===was.kind))return r;
   const x=now.d?now:was,tm=x.t?(k==="survey"?" at "+x.t:", "+x.t):"";
   show(k==="survey"?(!now.d?"survey_off":/person/i.test(now.kind)?"survey_home":/photo/i.test(now.kind)?"survey_photos":"survey_video"):now.d?"box_on":"box_off",n,{d:day(x.d),t:tm})}catch(_){/* the save itself worked */}
  return r}});
window.addEventListener("hashchange",()=>setTimeout(()=>{if(N&&!["opp","surveycal"].includes((location.hash||"").slice(1)))hide()},0));
setInterval(()=>{if(N&&!here())hide()},1500);
const st=document.createElement("style");
st.textContent=`#jn{position:fixed;right:20px;bottom:20px;z-index:58;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:8px;box-shadow:0 6px 24px rgba(0,0,0,.18);padding:12px 14px;max-width:360px;font-size:14px}.jn-b{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}body.wq-on #jn{bottom:100px}@media(max-width:700px){#jn{left:12px;right:12px;bottom:76px;max-width:none}}`;
document.head.appendChild(st);
})();
