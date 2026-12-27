/* Missing details (Dec 26, 2026). What the office still has to find out before a move: full addresses, property types, the item list, the
   custom fields, the signature, the deposit, a truck and crew.
   - Sales tab: a card in the right column for a lead, an open quote or a booked job (salestab.js calls window.crmMissingCard)
   - Tasks, Missing details (#missing): every upcoming job with something missing, filter by salesperson and by what is missing
   Reads only: crm_api calendar for the dates, then crm_api opp for each job, five at a time, kept for ten minutes. Nothing is sent. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),street=s=>/^\s*\d+[\w-]*\s+\S*[a-z]/i.test(String(s||"")),blank=v=>v==null||v==="";
const CF=()=>SET["smx:custom-information-fields"]||{};
/* returns [group, text, tab that has the field] */
/* a price without an estimate: nothing of the CRM's own, and no email or text with the estimate among Smart Moving's. "Quote for Your Upcoming Move" is only a request to call */
const EST=/your moving estimate|sign contract|here.{0,40}(estimate|quote)|smartmoving\.com\/(home\/estimate|e\/)|[?&]e=[0-9a-f-]{36}/i;
const all=a=>(a.subject||"")+" "+(a.body||"");
/* our own emails and texts with the price or the estimate link count as sent, also a follow-up email; so does a customer who opened the link */
const OPENED=/^Customer opened the estimate link/i,ownSent=a=>a&&!a.deleted&&/^(email|text)$/.test(a.kind||"")&&/\$\d|[?&]e=[0-9a-f-]{36}|^Estimate (emailed|texted|sent)/i.test(a.body||"");
const smSent=a=>a&&a.direction==="outbound"&&/^(email|text)$/.test(a.kind||"")&&EST.test(all(a));
const unsent=(o,sm,acts)=>o.status==="opportunity"&&num(o.est_total)>0&&!o.sent_at&&!o.signed_at&&Array.isArray(sm)&&Array.isArray(acts)&&!sm.some(smSent)&&!acts.some(a=>ownSent(a)||OPENED.test(a.body||""));
/* the estimate went out by email a day or more ago and nobody opened it: not the email (Smart Moving tells us) and not the link. In 200 days 10% of these booked, 26% of the others */
const old=t=>t&&Date.now()-Date.parse(t)>864e5;
function unopened(o,sm,acts){if(o.status!=="opportunity"||!(num(o.est_total)>0)||o.signed_at||!Array.isArray(sm)||!Array.isArray(acts)||acts.some(a=>OPENED.test(a.body||"")))return false;
  const m=sm.filter(a=>a&&a.kind==="email"&&smSent(a)),c=acts.filter(a=>a.kind==="email"&&ownSent(a)&&/[?&]e=[0-9a-f-]{36}|^Estimate emailed/i.test(a.body||""));
  if(m.some(a=>a.opened))return false;const L=[...m.map(a=>a.at),...c.map(a=>a.created_at)];return L.length>0&&L.some(old)}
/* a long-distance move with a local price. Of 166 long-distance moves booked in 18 months one was under $1,000, and nineteen of twenty were $1,750 or more */
const lowLong=o=>typeof isLDMove==="function"&&isLDMove(o)&&num(o.est_total)>0&&num(o.est_total)<1000&&!o.signed_at;
window.crmLowLong=lowLong;
function missing(o,cal,sm,acts){const L=[],ex=o.extra||{},est=o.estimate||{},booked=o.status==="booked";
  if(blank(o.phone))L.push(["contact","Phone number","profile"]);
  if(blank(o.email))L.push(["contact","Email","profile"]);
  const far=window.crmFar?window.crmFar(o):null;if(far)L.push(["type",far.say,"sales"]);
  if(lowLong(o))L.push(["price",`Price ${money(o.est_total)} is too low for a long-distance move`,"estimate"]);
  if(unsent(o,sm,acts))L.push(["unsent","Estimate has a price but was never sent","estimate"]);
  if(unopened(o,sm,acts))L.push(["unopened","Customer never opened the estimate email","sales"]);
  if(blank(o.service_date))L.push(["date","Move date","sales"]);
  if(!street(o.origin_address))L.push(["address","Pickup street address","sales"]);
  if(!street(o.dest_address))L.push(["address","Drop-off street address","sales"]);
  const ty=[["origin","Pickup"],["dest","Drop-off"]].filter(x=>blank(o[x[0]+"_type"])).map(x=>x[1]);
  if(ty.length)L.push(["property",(ty.length===2?"Property type at both stops":ty[0]+" property type"),"sales"]);
  if(!(est.rooms||[]).some(r=>r&&(r.items||[]).length))L.push(["items","Item list","inventory"]);
  const c=CF();[["items_to_assemble",1,"Items to take apart"],["glass_items",2,"Glass items"]].forEach(([k,n,t])=>{if(c["customField"+n+"Enabled"]!==false&&blank(ex[k]))L.push(["custom",t,"sales"])});
  if(booked){if(!o.signed_at)L.push(["paper","Signature on the estimate in the CRM","documents"]);
    if(!(num(o.payments_total)>0))L.push(["paper","Deposit","payments"]);
    if(blank(ex.arrival_window))L.push(["date","Arrival window","sales"]);
    if(cal){const w=[cal.truck_names?"":"truck",cal.crew_names?"":"crew"].filter(Boolean);if(w.length)L.push(["crew","No "+w.join(" or ")+" assigned","sales"])}}
  return L}
window.crmMissing=missing;
window.crmMissingCard=o=>{if(!/^(lead|opportunity|booked)$/.test(o.status||""))return "";const me=typeof P!=="undefined"&&P&&P.opp&&P.opp.id===o.id,L=missing(o,null,me?P.sm:null,me?P.activities:null);
  return L.length?`<div class="st-card" id="ms_card"><h3>Missing Details <span class="mut" style="font-weight:400;font-size:12px">${L.length}</span></h3><ul class="ms-u">${L.map(x=>`<li>${E(x[1])}</li>`).join("")}</ul>${L.some(x=>x[0]==="type")?`<button class="ms-a" data-act="farfix">Set job type to ${E(window.crmFar(o).type)}</button>`:""}${L.some(x=>x[0]==="items")&&(o.phone||o.email)&&o.portal_token&&ask()?`<p style="margin:10px 0 0">Ask the customer for the item list: ${o.phone&&ask("text")?'<button class="btn" data-act="msask" data-k="text">Write a text</button> ':""}${o.email&&ask("email")?'<button class="btn" data-act="msask" data-k="email">Write an email</button>':""}</p>`:""}</div>`:""};
/* fills the text or email box with the "Ask for the item list" template and its link. Nothing is sent until someone presses Send */
const ask=k=>(SET.templates||[]).find(t=>t.name==="Ask for the item list"&&(!k||t.kind===k));
const askBtns=r=>r.tok&&r.m.some(x=>x[0]==="items")?[["text",r.ph],["email",r.em]].filter(x=>x[1]&&ask(x[0])).map(x=>`<button class="ms-a" data-act="msaskrow" data-id="${E(r.id)}" data-k="${x[0]}">Write ${x[0]==="text"?"a text":"an email"}</button>`).join(""):"";
/* from the list: open the job first, then fill the box */
ACT.msaskrow=async el=>{const id=el.dataset.id,k=el.dataset.k;try{await openOpp(id,"sales");for(let i=0;i<40&&!(P&&P.opp&&P.opp.id===id&&$("#st-root"));i++)await new Promise(r=>setTimeout(r,150));if(P&&P.opp&&P.opp.id===id&&(location.hash||"").slice(1)==="opp")ACT.msask({dataset:{k}})}catch(e){fail(e)}};
ACT.msask=el=>{const k=el.dataset.k;(k==="email"?ACT.stmailto:ACT.sttext)();setTimeout(()=>{ACT.sttpl({dataset:{n:"Ask for the item list"}});const b=$(k==="email"?"#st_ed":"#st_body");if(b){b.scrollIntoView({block:"center"});b.focus()}},0)};
const st=document.createElement("style");
st.textContent=`.ms-a{border:0;background:none;color:var(--link);padding:4px 6px;font:inherit;font-size:13px;cursor:pointer;text-decoration:underline}.ms-u{margin:0;padding-left:18px;font-size:13px;line-height:1.7}.ms-f{display:flex;gap:10px;align-items:end;flex-wrap:wrap;margin:12px 0}.ms-f label{font-size:12px}.ms-f select{min-width:150px}.ms-c{display:inline-block;background:var(--panel2);border:1px solid var(--line);border-radius:4px;padding:1px 7px;margin:2px 4px 2px 0;font-size:12px}
@media(max-width:700px){.ms-t thead{display:none}.ms-t tr{display:block;padding:8px 0;border-bottom:1px solid var(--line)}.ms-t td{display:block;border:0!important;padding:2px 10px!important}.ms-f label{flex:1 1 40%}.ms-f select{width:100%;min-width:0}}`;
document.head.appendChild(st);
const G=[["","Anything"],["address","Street address"],["property","Property type"],["items","Item list"],["custom","Take apart and glass counts"],["type","Job type looks wrong"],["price","Price too low"],["unsent","Estimate never sent"],["unopened","Estimate email never opened"],["paper","Signature or deposit"],["crew","Truck or crew"],["contact","Phone or email"],["date","Date or arrival window"]];
let SHOWN=[];
/* one after another, with a template (writequeue.js). The item list has a template of its own */
ACT.mswrite=()=>window.crmWriteTo(SHOWN.map(r=>({id:r.id,q:r.q,name:r.cust,phone:r.ph,email:r.em,st:r.status})),S.g==="items"?{k:"text",t:"Ask for the item list"}:null);
const S={days:30,st:"",rep:"",g:"",rows:[],at:0,run:0,done:0,all:0,bad:0};
const here=()=>(location.hash||"").slice(1)==="missing";
async function load(){const run=++S.run;S.rows=[];S.done=0;S.bad=0;S.all=0;
  const cal=(await api("calendar",{from:BOOT.today,to:addDays(BOOT.today,S.days)})).filter(x=>x.status==="booked"||x.status==="opportunity");
  if(run!==S.run)return;S.all=cal.length;S.at=Date.now();draw();const q=cal.slice();
  await Promise.all([1,2,3,4,5].map(async()=>{while(q.length&&run===S.run&&here()){const c=q.shift();
    try{const B=await api("opp",{id:c.id}),o=B.opp;if(run!==S.run)return;S.rows.push({id:o.id,q:o.quote_number,cust:o.customer_name,sd:o.service_date,rep:o.sales_rep||"",status:o.status,ph:!!o.phone,em:!!o.email,tok:!!o.portal_token,m:missing(o,c,B.sm,B.activities)})}catch(_){S.bad++}
    S.done++;if(run===S.run)rows()}}));
  if(run===S.run&&S.done<S.all)S.at=0}
function rows(){const b=$("#ms_b");if(!b||!here())return;
  const L=S.rows.filter(r=>(!S.st||r.status===S.st)&&(!S.rep||r.rep===S.rep)&&(S.g?r.m.some(x=>x[0]===S.g):r.m.length)).sort((a,b)=>String(a.sd).localeCompare(String(b.sd))||a.q-b.q);
  SHOWN=L;const wb=$("#ms_w");if(wb)wb.hidden=S.done<S.all||!L.some(r=>r.ph||r.em);
  b.innerHTML=`<p class="mut" style="margin:0 0 8px">${S.done<S.all?`Checked ${S.done} of ${S.all} jobs…`:`${L.length} of ${S.all} upcoming jobs`}${S.bad?`. ${S.bad} could not be opened, press Check again.`:""}</p>`
   +(L.length?`<div class="tw"><table class="ms-t"><thead><tr><th>Move date</th><th>Job</th><th>Salesperson</th><th>Missing</th></tr></thead><tbody>${L.map(r=>`<tr class="row" data-act="open" data-id="${E(r.id)}"><td class="nw">${sdate(r.sd)}</td><td><b>#${E(r.q)} ${E(r.cust)}</b> ${bdg(r.status)}</td><td>${E(r.rep||"Not assigned")}</td><td>${r.m.map(x=>`<span class="ms-c">${E(x[1])}</span>`).join("")}${askBtns(r)}</td></tr>`).join("")}</tbody></table></div>`:S.done<S.all?"":'<p>Nothing is missing here.</p>')}
function draw(){const o=(L,v)=>L.map(x=>`<option value="${E(x[0])}" ${String(x[0])===String(v)?"selected":""}>${E(x[1])}</option>`).join("");
  $("#view").innerHTML=ph("Tasks","Missing details",(window.crmWriteTo?'<button class="btn" data-act="mswrite" id="ms_w" hidden>Write to them</button> ':"")+'<button class="btn" data-act="msre">Check again</button>')+(window.crmTaskTabs?window.crmTaskTabs("missing"):"")
   +`<div class="ms-f"><label>Move date<select data-chg="msf" data-k="days">${o([[14,"Next 14 days"],[30,"Next 30 days"],[60,"Next 60 days"]],S.days)}</select></label><label>Jobs<select data-chg="msf" data-k="st">${o([["","Booked and open quotes"],["booked","Booked"],["opportunity","Open quotes"]],S.st)}</select></label>
    <label>Salesperson<select data-chg="msf" data-k="rep">${o([["","Everyone"],...repNames().map(n=>[n,n])],S.rep)}</select></label><label>Missing<select data-chg="msf" data-k="g">${o(G,S.g)}</select></label></div><div id="ms_b"></div>`;rows()}
VIEWS.missing=async()=>{await reboot();if(!here())return;
  if(window.can&&!window.can("Tasks")){$("#view").innerHTML=ph("Tasks","Missing details")+'<p>Your role does not have access to tasks.</p>';return}
  draw();if(Date.now()-S.at>6e5)await load()};
CHG.msf=async el=>{S[el.dataset.k]=el.dataset.k==="days"?+el.value:el.value;if(el.dataset.k==="days"){try{await load()}catch(e){fail(e)}}else rows()};
if($("#view")&&here()&&typeof route==="function"&&BOOT)route();
ACT.msre=async()=>{try{await load()}catch(e){fail(e)}};
})();
