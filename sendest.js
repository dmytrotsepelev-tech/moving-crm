/* Send Estimate side panel laid out like Smart Moving's (Dec 28, 2026).
   Order: Pricing Display and the customer page link, the blue price box, Deposit Amount, Offer Card on File, then one checkbox row per email and phone. Nothing is ticked, and Send works only after a tick.
   Our own message, link and buttons come after that. The window that index.html builds stays the source of the link and the message (same saving, same words): this file only draws it again.
   - Email ticked: Send runs ACT.emailest, the same call as before.
   - Phone ticked: nothing is sent from here. The message goes into the Text box on the Sales tab, and Send Text there runs its own checks (stop texts, price, same message twice, Undo).
   Deposit and pricing display are kept on the estimate (deposit_set, pricing_display) and only when a person changed them. They are saved when something is sent or copied, not on Cancel.
   Loads before sendcheck.js, so "Check before sending" still comes first. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof CHG==="undefined"||!ACT.sendest||typeof calcEstimate!=="function")return;
const E=s=>esc(s==null?"":String(s)),PD=[["HourlyRate","Hourly Rate"],["EstimatedPrice","Estimated Price"],["PriceRange","Price Range"],["HourlyRange","Hourly Range"]];

/* a deposit typed here replaces the usual one of Settings. No price changes */
const calc0=window.calcEstimate;
window.calcEstimate=function(est){const r=calc0.apply(this,arguments),d=num(est&&est.deposit_set);if(!r||!(d>0))return r;return {...r,deposit:num(r.total)>0?Math.min(num(r.total),d):d}};

let D=null,BUSY=false,BAD=0; /* what the open panel holds */
/* what the customer's page shows: hourly jobs show the rate and truck fee jobs the fee with the rate, whatever is picked. Only the other jobs can choose */
function facts(){const o=oppFull(),c=CALC||{},ctx=docContext(o,SET,portalLink()||""),tf=truckFee(o,c);return {o,c,ctx,tf,hourly:!!ctx.__hourly,nb:!!(ctx.__hourly||ctx.__nb||tf)}}
function usual(f){if(f.hourly||f.tf)return "HourlyRate";
  const s=SET["smx:customer-portal-types"],L=(Array.isArray(s)?s:s&&s["/settings/customer-portal-types"])||[],t=["Intrastate","Interstate"].includes(f.o.move_type)?f.o.move_type:"Local";
  const x=(Array.isArray(L)?L:[]).find(x=>x&&(x.appliesToOpportunityTypes||[]).includes(t)&&!!x.appliesToBindingJobs);return x&&x.pricingDisplay==="PriceRange"?"PriceRange":"EstimatedPrice"}
const saved=()=>(P&&P.opp&&P.opp.estimate)||{};
const locked=()=>num(P.opp.payments_total)>0||!!P.opp.signed_at;
const dirty=()=>D&&(D.dep!==num(saved().deposit_set)||D.pd!==(saved().pricing_display||""));

function blue(){const f=D.f,c=f.c,r=c.total?crmPriceRange(c.total):null,pick=D.pd||D.usual,n=v=>num(v).toLocaleString("en-US");
  const price=f.hourly?f.ctx.HourlyRate:f.tf?f.tf.short:pick==="PriceRange"&&r?money(r[0])+" - "+money(r[1]):money(c.total);
  return [price,f.o.move_size||"No move size",`${n(parseFloat(f.ctx.Volume))} cuft / ${n(num(c.weight)||parseFloat(String(f.ctx.Weight).replace(/,/g,"")))} lbs`,f.nb?"Non-Binding Estimate":"Binding Estimate"].map(x=>`<div>${E(x)}</div>`).join("")}
const depNow=()=>D.dep>0?D.dep:D.std;
const depView=()=>locked()?`<span>${money(D.f.c.deposit)}</span>`:`<button type="button" class="sep-dv" data-act="sepdep" title="Change the deposit">${money(depNow())}</button>`;
const row=(k,v,label,off)=>`<label class="sep-c${off?" off":""}"><span>${E(label)}</span><input type="checkbox" data-chg="septick" data-k="${k}" ${off?"disabled":""} aria-label="${E(v)}"></label>`;
function contacts(){const o=D.f.o,mail=String(o.email||"").trim(),L=[],seen=[String(o.phone||"").replace(/\D/g,"").slice(-10)];
  if(mail)L.push(row("email",mail,mail,!D.link));
  if(o.phone)L.push(row("phone",o.phone,`${tel(o.phone)} (${(o.extra||{}).phone_type||"Mobile"})`));
  (window.crmPhones?window.crmPhones(o):[]).forEach(p=>{const d=String(p.n).replace(/\D/g,"").slice(-10);if(!d||seen.includes(d))return;seen.push(d);L.push(row("other",p.n,`${tel(p.n)} (${p.type||"Other"})`,true))});
  return L.join("")||'<p class="sep-g">No email and no phone number on this job.</p>'}
const tel=p=>{const d=String(p||"").replace(/\D/g,"").slice(-10);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(p||"")};

function draw(){const f=D.f,o=f.o,only=f.hourly||f.tf,cur=D.pd||D.usual,can=k=>only?k==="HourlyRate":k==="EstimatedPrice"||k==="PriceRange";
  const m=modal(`<div class="nl-h"><b>Send Estimate</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div>
   <div class="sep">
    <div class="sep-t"><label>Pricing Display:<select id="se_pd" data-chg="seppd" ${o.signed_at?"disabled":""}>${PD.map(x=>`<option value="${x[0]}" ${x[0]===cur?"selected":""} ${can(x[0])?"":"disabled"}>${x[1]}</option>`).join("")}</select></label>
     <a ${D.link?`href="${E(D.link)}" target="_blank" rel="noopener" id="se_open"`:'href="#" data-act="preview"'}>Preview customer portal<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg></a></div>
    <div class="sep-b" id="se_blue">${blue()}</div>
    <div class="sep-d"><div><span>Deposit Amount</span><span id="se_dep">${depView()}</span></div><small>The card used for the deposit is saved on file automatically.</small></div>
    <div class="sep-o" aria-disabled="true"><div><b>Offer Card on File</b><i>$0 Deposit</i><span class="sep-sw" title="Not available in the CRM yet"></span></div>
     <p>Available only when the deposit amount is $0. The customer will be asked to securely store a card after signing the estimate.</p><p class="sep-w">Not available in the CRM yet. The customer is not offered this.</p></div>
    <h3>Send the estimate to:</h3><h4>Opportunity Contacts</h4><div class="sep-n">${E(o.customer_name||"Customer")}</div>
    <div class="sep-l">${contacts()}</div>
    ${D.warn?`<div class="banner warn">${E(D.warn)}</div>`:""}
    <div id="se_own" ${o.phone||o.email&&D.link?"hidden":""}>
     <label>Message<textarea id="se_msg">${E(D.msg)}</textarea></label><p class="sep-g" id="se_h1">${E(D.hint)}</p>
     ${D.link?`<label>Customer link<input id="se_url" readonly value="${E(D.link)}"></label>`:""}
     <div class="sep-x">${D.link?`<button class="btn sm" data-act="sepcopy" data-src="se_url">Copy link</button>`:""}<button class="btn sm" data-act="sepcopy" data-src="se_msg">Copy message</button><button class="btn sm" data-act="seplog">Log as sent</button></div>
     <p class="sep-g" id="se_h2"></p></div>
   </div>
   <div class="nl-foot"><button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" id="se_go" data-act="sepgo" disabled>Send</button></div>`);
  const b=$(".mbox",m);b.classList.add("nl-side");b.tabIndex=-1;b.style.outline="none";b.focus({preventScroll:true})}

const on=k=>{const e=$(`.sep-c input[data-k="${k}"]`);return !!(e&&e.checked)};
CHG.septick=()=>{const em=on("email"),ph=on("phone"),any=em||ph,own=$("#se_own"),go=$("#se_go");if(any)own.hidden=false;
  if(go&&!BUSY){go.disabled=!any;go.textContent=ph&&!em?"Put in Text box":"Send"}
  $("#se_h2").textContent=[em?"The email goes out from info@elitefurnituremoving.com with the link.":"",ph?"The text is not sent from here. The message goes into the Text box on the Sales tab, and you press Send Text there.":""].filter(Boolean).join(" ")};
CHG.seppd=el=>{D.pd=el.value===D.usual?"":el.value;$("#se_blue").innerHTML=blue()};
ACT.sepdep=()=>{const b=$("#se_dep");b.innerHTML=`<span class="sep-in">$<input id="se_dv" type="number" min="1" step="0.01" inputmode="decimal" value="${depNow().toFixed(2)}" aria-label="Deposit Amount"></span>`;const i=$("#se_dv");i.focus();i.select();
  i.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();i.blur()}else if(e.key==="Escape"){e.stopPropagation();i.dataset.off="1";i.blur()}});
  i.addEventListener("blur",()=>{if(!i.dataset.off)takeDep(i.value);if($("#se_dep"))$("#se_dep").innerHTML=depView()})};
/* a zero deposit cannot be kept: the customer's page and Stripe read 0 as "use the usual deposit" */
function takeDep(v){const n=Math.round(num(v)*100)/100,t=num(D.f.c.total),was=depNow();if(n===was)return;
  if(!(n>=1)||t>0&&n>t)BAD=Date.now(); /* the click on Send that took the cursor out of the box must not go on with the old amount */
  if(!(n>=1))return toast("The deposit has to be at least $1.00. With $0 the customer would still be asked for the usual deposit.",true);
  if(t>0&&n>t)return toast(`The deposit cannot be more than the estimate, ${money(t)}.`,true);
  D.dep=n===D.std?0:n;const m=$("#se_msg");if(m&&m.value.includes(money(was)))toast(`Check the message: it still says ${money(was)}.`,true)}

/* save what was changed in the panel. false = not saved, so nothing may go out */
async function keep(){if(!dirty())return true;const id=P.opp.id,dep=D.dep,pd=D.pd,old=[EST.deposit_set,EST.pricing_display],put=(k,v)=>{if(v)EST[k]=v;else delete EST[k]};
  for(let i=0;i<100&&estSaving;i++)await new Promise(r=>setTimeout(r,100));
  if(!P||P.opp.id!==id||EST_ID!==id)return false; /* another job was opened while waiting */
  put("deposit_set",dep);put("pricing_display",pd);await saveEstimate(true);
  if(P&&P.opp.id===id&&num(saved().deposit_set)===dep&&(saved().pricing_display||"")===pd){CALC=calcEstimate(EST,P.opp);return true}
  if(EST_ID===id){put("deposit_set",old[0]);put("pricing_display",old[1]);CALC=calcEstimate(EST,P.opp)}
  toast("Nothing was sent: the new deposit or pricing display could not be saved. Please try again.",true);return false}
const alone=f=>async el=>{if(BUSY||!D||!P||P.opp.id!==D.id)return;BUSY=true;const bs=$$("#modal .nl-foot .pri,#modal .sep-x button").map(b=>[b,b.disabled]);bs.forEach(b=>b[0].disabled=true);
  try{await f(el)}finally{BUSY=false;bs.forEach(b=>{b[0].disabled=b[1]});if($("#se_go")&&$("#se_own"))CHG.septick()}};
ACT.sepcopy=alone(async el=>{if(await keep())await ACT.copyfrom(el)});
ACT.seplog=alone(async el=>{if(await keep())await ACT.logsent(el)});
ACT.sepgo=alone(async el=>{if(Date.now()-BAD<600)return;const em=on("email"),ph=on("phone"),id=P.opp.id,msg=$("#se_msg").value;if(!em&&!ph)return;
  if(!await keep()||!el.isConnected)return;
  if(em){await ACT.emailest(el);if(el.isConnected)return} /* still open = the email did not go out, and the reason is on the screen */
  if(ph){closeModal();await toText(id,msg,em)}});
/* like Send Customer Confirmation (schedflow.js): the message waits in the Text box, a person presses Send Text */
async function toText(id,msg,mailed){if(!P||P.opp.id!==id)return;ST.otab="sales";renderOpp();
  for(let i=0;i<40&&!$("#st-root");i++)await new Promise(r=>setTimeout(r,150));
  if(!P||P.opp.id!==id||!$("#st-root")||!ACT.stcomp)return toast("The Text box did not open. Nothing was put in it.",true);
  ACT.stcomp({dataset:{t:"text"}});await new Promise(r=>setTimeout(r,200));const b=$("#st_body"),s=$('[data-act="stsms"]');if(!b||!P||P.opp.id!==id)return;
  const was=b.value;if(was.trim()&&!/^\s*\n/.test(was))return toast("There is already a text in the box, so the estimate message was not put in.",true); /* only a signature starts with an empty line */
  b.value=msg.replace(/\s+$/,"")+(was.trim()?was:"");b.dispatchEvent(new Event("input",{bubbles:true}));b.focus();
  if(!s||s.disabled)return toast("This customer cannot be texted. Nothing was sent to the phone.",true);
  if(!mailed)await estSent(); /* the same as Copy message */
  toast(mailed?"The email is sent. The text is not: check it and press Send Text.":"Not sent yet: check the text and press Send Text.",true)}
document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("#se_open")&&dirty())toast("The page shows the saved estimate. Your changes here are saved when you send.")},true);

const base=ACT.sendest;
ACT.sendest=async function(){await base.apply(this,arguments);const t=$("#modal #se_msg");if(!t||!P||!P.opp)return;
  const u=$("#modal #se_url"),w=$("#modal .banner.warn"),h=$("#modal p.mut"),f=facts(),e=saved();
  D={id:P.opp.id,f,link:u?u.value:"",msg:t.defaultValue,hint:h?h.textContent:"",warn:w?w.textContent:"",usual:usual(f),pd:e.pricing_display||"",dep:num(e.deposit_set),std:num(calc0(EST,P.opp).deposit)};draw()};

const st=document.createElement("style");
st.textContent=`#modal .sep{font-size:16px;line-height:24px;color:var(--text);padding:5px 0 25px}#modal .sep [hidden]{display:none!important}
.sep-t{display:flex;justify-content:space-between;align-items:center;gap:6px 4px;margin-bottom:16px}@media(max-width:520px){.sep-t{flex-wrap:wrap}}#modal.open .nl-side .sep-t label,#modal .sep-t label{white-space:nowrap;display:flex;flex-direction:row;align-items:center;gap:4px;font-size:16px!important;font-weight:400!important;color:var(--text)}#modal .sep-t select{width:auto!important;field-sizing:content;height:24px!important;min-height:0!important;margin:0!important;padding:0 16px 0 0!important;max-width:none!important;appearance:none;-webkit-appearance:none;border:0!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='%23306eba' stroke-width='1.8'%3E%3Cpath d='M2 4l4 4 4-4'/%3E%3C/svg%3E") right 1px center/11px no-repeat!important;color:var(--link)!important;font-size:16px!important;line-height:24px;cursor:pointer}#modal .sep-t select option{color:var(--text);background:var(--panel)}
.sep-t a{white-space:nowrap;display:inline-flex;align-items:center;gap:6px;color:var(--link);text-decoration:none}.sep-t a svg{width:18px;height:18px}
.sep-b{background:#306eba;color:#fff;padding:16px;text-align:right;min-height:128px;box-sizing:border-box}
.sep-d{background:var(--panel2);padding:16px;margin-top:16px;min-height:81px;box-sizing:border-box}.sep-d>div{display:flex;justify-content:space-between;align-items:center;min-height:24px;gap:10px}.sep-d small{display:block;font-size:14px;line-height:21px;color:var(--muted);margin-top:4px}
#modal .sep-dv{background:none;border:0;padding:0;color:var(--link);font:inherit;cursor:pointer}.sep-in{display:inline-flex;align-items:center;gap:4px}#modal .sep-in input{width:110px;height:30px;min-height:0;margin:-3px 0;padding:2px 8px;font-size:16px;text-align:right}
.sep-o{background:rgba(0,0,0,.05);border:1px solid var(--line);border-radius:4px;padding:16px;margin-top:16px}.sep-o>div{display:flex;align-items:center;gap:8px}.sep-o b{font-weight:700}.sep-o i{font-style:normal;font-size:12px;font-weight:500;line-height:12px;color:#306eba;background:#b3d5ff;border-radius:4px;padding:3px 5px}
.sep-sw{margin-left:auto;width:36px;height:20px;border-radius:10px;background:#999;opacity:.5;position:relative;flex:none}.sep-sw::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff}
.sep-o p{margin:8px 0 0;color:var(--muted);font-size:14px;line-height:21px}#modal .sep-o .sep-w{background:#f9e5da;border:1px solid #f7dbcb;color:#7e4a2d;border-radius:4px;padding:8px 12px}
#modal .sep h3{font-size:20px;font-weight:400;line-height:30px;margin:24px 0 8px}#modal .sep h4{font-size:16px;font-weight:500;line-height:24px;margin:0 0 8px;color:var(--text)}.sep-n{margin-bottom:8px;overflow-wrap:anywhere}
#modal .sep-c{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:10px;height:47px;box-sizing:border-box;background:rgba(0,0,0,.05);border:1.5px solid #999;border-radius:3px;padding:0 11px;margin-bottom:8px;font-size:14px;font-weight:600;color:var(--text);cursor:pointer}.sep-c span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#modal .sep-c input{width:18px;height:18px;min-height:0;margin:0;flex:none;accent-color:#306eba}#modal .sep-c.off{opacity:.5;cursor:default}
.sep-g{font-size:14px;line-height:21px;color:var(--muted);margin:4px 0 0}#se_own{border-top:1px solid var(--line);margin-top:24px;padding-top:16px}#modal #se_own label{display:block;font-size:14px;font-weight:600;margin-top:10px}#modal #se_own :is(input,textarea){width:100%;font-size:16px;margin-top:6px}#modal #se_own textarea{height:150px}.sep-x{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
:root[data-ui=dark] .sep-o,:root[data-ui=dark] #modal .sep-c{background:rgba(255,255,255,.06)}`;
document.head.appendChild(st);
})();
