/* ============ Payments, invoices and signature requests the way Smart Moving works.
   - Move Payment: ⋮ on a payment → pick the right job → Move (role permission "Move Payment").
   - Payment Adjustment: records a chargeback under the payment; no money moves (permission "Refund or Delete Payment").
   - The same ⋮ menu on the Payments card of the Accounting job page.
   - Send Invoice (job page and Accounting): preview, pick text and / or email, send. "Invoice sent" is set only when it was sent.
   - Signature requests: window.sigReqOf(id, isEstimate) tells docpanel.js and documents.js that a request is out.
   Database: RPC crm_payx (migration 20261223040000). smx.js, accounting.js, docpanel.js and documents.js call the
   window.* helpers below. Loads after them. ============ */
(function(){
"use strict";
if(typeof ACT==="undefined"){console.warn("payplus.js: main CRM script not found");return}
const css=document.createElement("style");
css.textContent=`
.px-adj{display:flex;gap:10px;padding:7px 0 7px 14px;margin-left:4px;border-left:3px solid #e2b93b;font-size:13px}
.px-adj>span:first-child{flex:1;min-width:0}.px-adj small{display:block;color:rgba(0,0,0,.55)}.px-adj a{color:#b91c1c;cursor:pointer;font-size:12px}
.px-adj .a{text-align:right;white-space:nowrap}
.px-kb{border:0;background:none;cursor:pointer;font-size:18px;line-height:18px;padding:0 6px;color:rgba(0,0,0,.55)}
#px_menu{position:fixed;z-index:95;background:#fff;border:1px solid #dfe3e8;border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.18);min-width:180px;padding:4px 0}
#px_menu a{display:block;padding:9px 14px;font-size:13px;color:#1f2933;cursor:pointer}#px_menu a:hover{background:#f3f6f9}#px_menu a.bad{color:#b91c1c}#px_menu a svg{vertical-align:-3px;margin-right:4px}.px-new{font-style:normal;font-size:10px;font-weight:600;text-transform:uppercase;background:#306eba;color:#fff;border-radius:3px;padding:1px 5px;margin-left:6px}
.px .res{border:1px solid var(--line,#dfe3e8);border-radius:6px;margin-top:8px;max-height:290px;overflow:auto}
.px .res label{display:flex;flex-direction:row;gap:10px;align-items:center;padding:9px 12px;border-bottom:1px solid var(--line,#eef1f4);margin:0;cursor:pointer;font-weight:400}
.px .res input{width:auto;height:auto;margin:0;flex:none}.px .res small{display:block;opacity:.65}
.px .row{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid var(--line,#eef1f4);font-size:14px}
.px .chk{display:flex;flex-direction:row;gap:9px;align-items:center;font-weight:400;font-size:14px;margin:7px 0;cursor:pointer}.px .chk input{width:auto;height:auto;margin:0;flex:none}
.px .ft{display:flex;gap:8px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap}
.px iframe{width:100%;height:330px;border:1px solid var(--line,#dfe3e8);border-radius:6px;background:#525659}
`;
document.head.appendChild(css);

const N=v=>{const n=Number(v);return isFinite(n)?n:0},R2=n=>Math.round(N(n)*100)/100,el$=id=>document.getElementById(id);
const px=(action,p)=>restCall("crm_payx",{action,p},true);
const may=k=>typeof window.can==="function"?window.can(k):BOOT.me.role==="admin";
const inAcc=()=>(location.hash||"").slice(1)==="accjob";
const REF=/(cs_|pi_)[A-Za-z0-9_]+/;
const refOf=p=>(String(p.note||"").match(REF)||[""])[0];
const isTip=p=>p.kind==="tip";
const accJ=()=>window.accJobApi?window.accJobApi.get():null,accRefresh=()=>window.accJobApi?window.accJobApi.refresh():null;
const list=()=>inAcc()?((accJ()||{}).payments||[]):((P&&P.payments)||[]);
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});

/* ---------- numbers shared with smx.js ---------- */
window.payIsCardTip=isTip;
/* refunds of this payment; a card charge can hold a payment and a tip, so the kind has to match too */
window.payRefunded=(p,L)=>{const r=refOf(p);return r&&N(p.amount)>0?R2(-(L||list()).filter(x=>N(x.amount)<0&&!x.adj_of&&x.kind===p.kind&&String(x.note||"").includes(r)).reduce((t,x)=>t+N(x.amount),0)):0};
window.payAdjusted=(p,L)=>R2(-(L||list()).filter(x=>x.adj_of===p.id).reduce((t,x)=>t+N(x.amount),0));
/* Move Payment / Payment Adjustment items for the ⋮ menu; rfd = refunded so far */
window.payMenuExtra=(p,rfd)=>{if(p.adj_of||N(p.amount)<=0)return "";const adj=window.payAdjusted(p),e=may("RefundOrDeletePayment"),left=R2(N(p.amount)-rfd-adj)>0,id=esc(p.id);
  return (e&&!refOf(p)&&left?`<a data-act="pxcash" data-id="${id}">Refund</a>`:"")
    +(isTip(p)?"":`<a data-act="pxrcpt" data-id="${id}">Resend Receipt</a>`+(e?`<a data-act="pxcat" data-id="${id}">Change Category</a>`:""))
    +(may("RefundOrDeletePayment")&&R2(N(p.amount)-rfd-adj)>0?`<a data-act="pxadj" data-id="${esc(p.id)}">Payment Adjustment <i class="px-new">New</i></a>`:"")
    +(may("MovePayment")&&!(refOf(p)&&rfd>0)?`<a data-act="pxmove" data-id="${esc(p.id)}">Move Payment</a>`:"")};
window.payAdjRows=p=>list().filter(x=>x.adj_of===p.id).map(x=>`<div class="px-adj"><span><b>${x.kind==="refund"?"Refund":"Payment Adjustment"}</b><small>${esc(sdate(x.paid_at))}${x.note?" · "+esc(x.kind==="refund"?String(x.note).replace(/^Refund( · )?/,""):x.note):""}</small><small>${x.kind==="refund"?"Given back to the customer.":"No funds processed."}</small></span><span class="a"><b>−${money(Math.abs(N(x.amount)))}</b>${may("RefundOrDeletePayment")?`<br><a data-act="pxundo" data-id="${esc(x.id)}">Delete</a>`:""}</span></div>`).join("");

/* ---------- show the result on whichever page is open ---------- */
async function done(b){
  if(inAcc()){if(typeof P!=="undefined"&&P&&P.opp&&b&&b.opp&&P.opp.id===b.opp.id)P=b;return accRefresh()}
  if(b)setBundle(b);renderOpp()}
/* the refund pop-ups (smx.js) redraw the job page when they finish; from Accounting, redraw Accounting instead */
if(typeof window.renderOpp==="function"){const prev=window.renderOpp;window.renderOpp=function(...a){return inAcc()?accRefresh():prev.apply(this,a)}}
const closeMenus=()=>{const m=el$("px_menu");if(m)m.remove();if(window.payMenuClose)window.payMenuClose()};
const find=id=>list().find(x=>x.id===id);
const line=p=>`<div class="row"><span>Payment</span><b>${esc(String(p.method||"Payment").replace(/\s*\(stripe\)/i,""))} · ${money(p.amount)} · ${esc(sdate(p.paid_at))}</b></div>`;

/* ---------- Move Payment ---------- */
let MV=null,MVT=0,MVN=0;
ACT.pxmove=el=>{const p=find(el.dataset.id);closeMenus();if(!p)return;MV={p,to:null};
  const r=refOf(p),sib=r?list().filter(x=>x.id!==p.id&&N(x.amount)>0&&String(x.note||"").includes(r)):[];
  modal(`<div class="px"><h2>Move Payment</h2>${line(p)}
   ${sib.length?`<p class="sml mut" style="margin:8px 0 0">${sib.map(x=>`The ${esc(x.kind)} of ${money(x.amount)}`).join(", ")} on the same card charge moves with it.</p>`:""}
   <label style="margin-top:12px">Move it to<input id="px_q" autocomplete="off" placeholder="Search by customer name, quote # or phone"></label>
   <div class="res" id="px_res" style="display:none"></div>
   <p class="sml mut" style="margin:10px 0 0">The balance changes on both jobs. The customer's card is not charged or refunded.</p>
   <div class="ft"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" id="px_mv" data-act="pxmovego" disabled>Move</button></div></div>`);el$("px_q").focus()};
document.addEventListener("input",e=>{if(!e.target||e.target.id!=="px_q"||!MV)return;clearTimeout(MVT);const n=++MVN;MVT=setTimeout(async()=>{const q=e.target.value.trim(),box=el$("px_res");if(!box)return;
  MV.to=null;el$("px_mv").disabled=true;if(q.length<2){box.style.display="none";return}
  try{const L=await px("move_find",{q,not:MV.p.opp_id});if(n!==MVN||!el$("px_res"))return;MV.found=L;box.style.display="";
    box.innerHTML=L.length?L.map(o=>`<label><input type="radio" name="px_to" value="${esc(o.id)}" data-chg="pxpick"><span><b>#${esc(String(o.quote_number))} ${esc(o.customer_name||"(no name)")}</b><small>${o.service_date?esc(sdate(o.service_date)):"No date"} · ${esc(o.status||"")} · total ${money(o.total)} · paid ${money(o.paid)}</small></span></label>`).join(""):'<p class="sml mut" style="padding:10px 12px;margin:0">Nothing found.</p>'}
  catch(x){fail(x)}},300)});
CHG.pxpick=el=>{MV.to=(MV.found||[]).find(o=>o.id===el.value)||null;const b=el$("px_mv");b.disabled=!MV.to;b.textContent=MV.to?"Move to #"+MV.to.quote_number:"Move"};
ACT.pxmovego=async el=>{if(!MV||!MV.to||el.disabled)return;el.disabled=true;const to=MV.to;
  try{const r=await px("move",{id:MV.p.id,to:to.id});closeModal();await done(r.bundle);toast(money(r.moved)+" moved to #"+to.quote_number)}catch(e){el.disabled=false;fail(e)}};

/* ---------- Payment Adjustment ---------- */
ACT.pxadj=el=>{const p=find(el.dataset.id);closeMenus();if(!p)return;const max=R2(N(p.amount)-window.payRefunded(p)-window.payAdjusted(p));
  modal(`<div class="px"><h2>Payment Adjustment</h2>${line(p)}
   <p class="sml mut" style="margin:10px 0">Use this when the bank took the money back (a chargeback). It only corrects the job's balance. No funds are processed.</p>
   <label class="chk"><input type="radio" name="px_k" value="full" checked data-chg="pxkind"> Full amount (${money(max)})</label>
   <label class="chk"><input type="radio" name="px_k" value="part" data-chg="pxkind"> Partial amount</label>
   <label id="px_aw" style="display:none">Amount (up to ${money(max)})<input id="px_amt" type="number" step="0.01" min="0.01" max="${max}"></label>
   <label style="margin-top:8px">Adjustment date<input id="px_dt" type="date" value="${today()}" max="${today()}"></label>
   <label style="margin-top:8px">Reason<select id="px_why"><option value="">Pick a reason</option><option>Credit/Debit Chargeback</option><option>E-Check Chargeback</option><option>Other</option></select></label>
   <label style="margin-top:8px">Notes<textarea id="px_nt" maxlength="400" style="min-height:60px"></textarea></label>
   <div class="ft"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="pxadjgo" data-id="${esc(p.id)}" data-max="${max}">Record Adjustment</button></div></div>`)};
CHG.pxkind=()=>{const part=(document.querySelector("input[name=px_k]:checked")||{}).value==="part";el$("px_aw").style.display=part?"":"none";if(part)el$("px_amt").focus()};
ACT.pxadjgo=async el=>{if(el.disabled)return;const part=(document.querySelector("input[name=px_k]:checked")||{}).value==="part",max=N(el.dataset.max),amount=part?R2(el$("px_amt").value):max,date=el$("px_dt").value,reason=el$("px_why").value;
  if(!(amount>0))return toast("Enter the amount",true);if(amount>max)return toast("The adjustment can't be more than "+money(max),true);
  if(!date)return toast("Pick the adjustment date",true);if(date>today())return toast("The adjustment date can't be in the future",true);if(!reason)return toast("Pick a reason",true);
  el.disabled=true;try{const r=await px("adjust",{id:el.dataset.id,amount,date,reason,notes:el$("px_nt").value});closeModal();await done(r.bundle);toast("Adjustment recorded. The balance went up by "+money(amount))}catch(e){el.disabled=false;fail(e)}};
ACT.pxundo=el=>{const a=find(el.dataset.id);if(!a)return;
  modal(`<div class="px"><h2>Delete this ${a.kind==="refund"?"refund":"adjustment"}?</h2><p class="sml">${money(Math.abs(N(a.amount)))} will count as paid again on this job. No money moves.</p><div class="ft"><button class="btn" data-act="closemodal">Cancel</button><button class="btn bad" data-act="pxundogo" data-id="${esc(a.id)}">Delete</button></div></div>`)};
ACT.pxundogo=async el=>{if(el.disabled)return;el.disabled=true;try{const r=await px("adjust_undo",{id:el.dataset.id});closeModal();await done(r.bundle);toast("Deleted")}catch(e){el.disabled=false;fail(e)}};

/* ---------- Refund of a payment that was not made online, Resend Receipt, Change Category ---------- */
const btns=(a,l,id,x="")=>`<div class="ft"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="${a}" data-id="${esc(id)}" ${x}>${l}</button></div>`;
const leftOf=p=>R2(N(p.amount)-window.payRefunded(p)-window.payAdjusted(p));
ACT.pxcash=el=>{const p=find(el.dataset.id);closeMenus();if(!p)return;const max=leftOf(p);
  modal(`<div class="px"><h2>Refund</h2>${line(p)}<p class="sml mut" style="margin:10px 0">Records money you gave back yourself. The CRM does not send any money for this payment.</p>
   <label>Amount (up to ${money(max)})<input id="px_ra" type="number" step="0.01" min="0.01" max="${max}" value="${max}"></label>
   <label style="margin-top:8px">Refund date<input id="px_rd" type="date" value="${today()}" max="${today()}"></label>
   <label style="margin-top:8px">Notes<textarea id="px_rn" maxlength="400" style="min-height:60px"></textarea></label>${btns("pxcashgo","Record Refund",p.id,`data-max="${max}"`)}</div>`)};
ACT.pxcashgo=async el=>{if(el.disabled)return;const amount=R2(el$("px_ra").value),max=N(el.dataset.max),date=el$("px_rd").value;
  if(!(amount>0))return toast("Enter the amount",true);if(amount>max)return toast("The refund can't be more than "+money(max),true);if(!date||date>today())return toast("Pick the refund date, today or earlier",true);
  el.disabled=true;try{const r=await px("adjust",{id:el.dataset.id,amount,date,reason:"Refund",notes:el$("px_rn").value});closeModal();await done(r.bundle);toast("Refund recorded. The balance went up by "+money(amount))}catch(e){el.disabled=false;fail(e)}};
ACT.pxrcpt=el=>{const p=find(el.dataset.id);closeMenus();if(!p)return;const J=inAcc()?accJ()||{}:P||{},m=String((J.opp||{}).email||(J.job||{}).email||"").trim();
  modal(`<div class="px"><h2>Resend Receipt</h2>${line(p)}${m?`<p style="margin:12px 0 0">The payment receipt will be emailed to <b>${esc(m)}</b>.</p>${btns("pxrcptgo","Send",p.id)}`:'<p style="margin:12px 0 0">There is no email on this job. Add one first.</p><div class="ft"><button class="btn" data-act="closemodal">Close</button></div>'}</div>`)};
ACT.pxrcptgo=async el=>{if(el.disabled)return;el.disabled=true;try{const r=await px("receipt",{id:el.dataset.id});closeModal();toast("Receipt sent to "+r.to)}catch(e){el.disabled=false;fail(e)}};
ACT.pxcat=el=>{const p=find(el.dataset.id);closeMenus();if(!p)return;const k=p.kind==="deposit"?"deposit":"payment";
  modal(`<div class="px"><h2>Change Category</h2>${line(p)}<label style="margin-top:12px">Category<select id="px_ck">${[["payment","Balance Due"],["deposit","Deposit"]].map(o=>`<option value="${o[0]}" ${o[0]===k?"selected":""}>${o[1]}</option>`).join("")}</select></label><p class="sml mut" style="margin:10px 0 0">The amount and the balance stay the same.</p>${btns("pxcatgo","Save",p.id)}</div>`)};
ACT.pxcatgo=async el=>{if(el.disabled)return;el.disabled=true;try{const r=await px("category",{id:el.dataset.id,kind:el$("px_ck").value});closeModal();await done(r.bundle);toast("Category changed")}catch(e){el.disabled=false;fail(e)}};

/* ---------- Payments card on the Accounting job page ---------- */
window.accPayRows=(pays,sm,one)=>(one?[one]:pays.filter(p=>!p.adj_of)).map(p=>{const rfd=window.payRefunded(p,pays),adm=BOOT.me.role==="admin",neg=N(p.amount)<0,items=window.payMenuExtra(p,rfd)||adm;
  const note=String(p.note||"").replace(/stripe\s*/i,"").replace(/(refund\s+)?(pyr_|re_|cs_|pi_)[A-Za-z0-9_]+(\s+of\s+(cs_|pi_)[A-Za-z0-9_]+)?/ig,"").replace(/^[\s·]+|[\s·]+$/g,"");
  /* the Payments card like Smart Moving's: method, kind, amount and menu on one line, date and note under it */
  if(sm){const L=window.payLook(p),adj=window.payAdjusted(p,pays),full=rfd>0&&rfd>=N(p.amount)-0.004;
    return `<div class="ac-pr"><b>${esc(L.method)}</b><i class="ac-bg ${L.tag==="Refund"?"rd":""}">${esc(L.tag)}</i>${rfd>0?`<i class="ac-bg rd">${full?"Refunded":"Partly refunded"}</i>`:""}${adj>0?'<i class="ac-bg rd">Adjusted</i>':""}<span class="sp"></span><b>${money(p.amount)}</b>${items?`<button class="px-kb" data-act="pxkb" data-id="${esc(p.id)}" title="Actions" aria-label="Payment actions">⋮</button>`:""}<small>${esc(window.payWhen?window.payWhen(p):sdate(p.paid_at))}${rfd>0?` · −${money(rfd)} refunded`:""}</small>${L.by?`<small>Taken by ${esc(L.by)}</small>`:""}${L.note?`<small title="${esc(L.note)}" class="nt">${esc(L.note)}</small>`:""}${window.payAdjRows(p)}</div>`}
  return `<tr><td>${sdate(p.paid_at)}<div class="sml muted">${esc([neg?"refund":p.kind,String(p.method||"").replace(/\s*\(stripe\)/i,""),note].filter(Boolean).join(" · "))}</div>${window.payAdjRows(p)}</td><td class="r" style="vertical-align:top">${money(p.amount)}${rfd>0?`<div class="sml muted">−${money(rfd)} refunded</div>`:""}</td><td style="width:26px;vertical-align:top">${items?`<button class="px-kb" data-act="pxkb" data-id="${esc(p.id)}" title="Actions" aria-label="Payment actions">⋮</button>`:""}</td></tr>`}).join("");
ACT.pxkb=(el,e)=>{if(e)e.stopPropagation();const old=el$("px_menu");if(old){const same=old.dataset.id===el.dataset.id;old.remove();if(same)return}
  const p=find(el.dataset.id);if(!p)return;const rfd=window.payRefunded(p),adj=window.payAdjusted(p),adm=BOOT.me.role==="admin",card=!!refOf(p),neg=N(p.amount)<0;
  const h=(adm&&(!card||neg)&&!adj?`<a class="bad" data-act="pxvoid" data-id="${esc(p.id)}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg> Delete</a>`:"")+(adm&&card&&!neg&&R2(N(p.amount)-rfd-adj)>0?`<a data-act="pxrefund" data-id="${esc(p.id)}">Refund</a>`:"")+window.payMenuExtra(p,rfd);
  const m=document.createElement("div");m.id="px_menu";m.dataset.id=p.id;m.innerHTML=h||'<a style="cursor:default;color:#9aa3ad">No actions</a>';document.body.appendChild(m);
  const b=el.getBoundingClientRect();m.style.top=Math.min(b.bottom+4,innerHeight-m.offsetHeight-8)+"px";m.style.left=Math.max(8,b.right-m.offsetWidth)+"px"};
document.addEventListener("click",e=>{if(!e.target.closest("#px_menu,.px-kb")){const m=el$("px_menu");if(m)m.remove()}},true);
/* refund and void use the job page's own pop-ups, which read the open job (P) */
async function viaJob(act,el){closeMenus();try{P=await api("opp",{id:accJ().job.id});ACT[act](el)}catch(e){fail(e)}}
ACT.pxrefund=el=>viaJob("pyrefund",el);
ACT.pxvoid=el=>viaJob("pyvoid",el);

/* ---------- Send Invoice ---------- */
let IV=null;
const phoneTxt=s=>String(s||"").replace(/^\D*1?(\d{3})\D*(\d{3})\D*(\d{4}).*$/,"($1) $2-$3");
async function sendInvoice(oppId,D){
  let I;try{I=await px("invoice_info",{opp_id:oppId})}catch(e){return fail(e)}
  const fn=(String(I.name||"").trim().split(/\s+/)[0])||"there",same=Math.abs(N(D.grand)-N(I.total))<0.015,bal=same?N(I.balance):Math.max(0,N(D.bal));
  let msg=`Hi ${fn}, this is Elite Furniture Moving. Your invoice #${I.quote} is ready. ${bal>=0.01?"Balance due: "+money(bal)+".":"It is paid in full. Thank you!"}`+(same?` ${bal>=1?"View and pay it online":"View it"} here: ${I.link}`:"");
  const edt=typeof SET!=="undefined"&&SET.mail_tpl&&SET.mail_tpl.invoice_msg&&String(SET.mail_tpl.invoice_msg.text||"").trim();
  if(edt&&window.crmMailText)msg=window.crmMailText("invoice_msg",{first_name:fn,company:"Elite Furniture Moving",move_no:I.quote,balance:money(bal),link:same?I.link:""});
  IV={opp:oppId,D,I};
  modal(`<div class="px"><h2>Send Invoice #${esc(String(I.quote))}</h2>
   <div class="row"><span>Grand total ${money(D.grand)}</span><b>Balance due ${money(bal)}</b></div>
   ${I.last?`<p class="sml mut" style="margin:8px 0 0">Last sent ${esc(fts(I.last.at))} by ${esc(I.last.via)} to ${esc(I.last.to)}.</p>`:""}
   ${same?"":`<div class="banner warn" style="margin:10px 0">This invoice is ${money(D.grand)}, but the customer's pay page says ${money(I.total)}. Finalize the job in Accounting to match them. Until then, the invoice goes out without a pay link.</div>`}
   <iframe id="px_if" title="Invoice preview" sandbox="" style="margin-top:10px"></iframe>
   <div style="font-weight:600;margin-top:12px">Send to</div>
   ${I.phone?`<label class="chk"><input type="checkbox" id="px_ph"> ${esc(phoneTxt(I.phone))} (Text)</label>`:'<p class="sml mut" style="margin:6px 0">No phone number on this job.</p>'}
   ${I.email?`<label class="chk"><input type="checkbox" id="px_em" checked> ${esc(I.email)} (Email)</label>`:'<p class="sml mut" style="margin:6px 0">No email on this job.</p>'}
   <p class="sml mut" style="margin:6px 0 0">Emails carry the invoice as a PDF file.</p>
   <label>Another email<input id="px_e2" type="email" placeholder="Optional"></label>
   <label style="margin-top:8px">Message<textarea id="px_msg" maxlength="900" style="min-height:90px">${esc(msg)}</textarea></label>
   <div class="ft"><button class="btn" data-act="closemodal">Cancel</button><button class="btn" data-act="pxinvopen">Open / Print PDF</button><button class="btn pri" data-act="pxinvsend">Send</button></div></div>`,true);
  const f=el$("px_if");if(f)f.srcdoc=window.smInvoiceHtml(D).replace('<div class="bar">','<div class="bar" style="display:none">').replace("html{background:#525659}","html{background:#fff;zoom:.8}")}
ACT.pxinvopen=()=>IV&&window.smInvoiceOpen(IV.D);
/* the invoice as a PDF file, saved with the job's files; the email carries it */
async function invoicePdf(D){const blob=await window.smInvoicePdf(D),q=String(IV.I.quote),name=`Invoice ${q}.pdf`,path=`${q}/invoices/${Date.now()}-invoice-${q}.pdf`;
  const r=await fetch(CFG.url+"/storage/v1/object/crm-files/"+path,{method:"POST",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/pdf"},body:blob});
  if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error("The invoice PDF could not be saved, so nothing was sent: "+(j.message||r.status))}
  return {name,path}}
ACT.pxinvsend=async el=>{if(el.disabled||!IV)return;const c=id=>el$(id)&&el$(id).checked,e2=el$("px_e2").value.trim(),message=el$("px_msg").value.trim(),I=IV.I;
  const to=[];if(c("px_ph")&&!el$("px_ph").disabled)to.push(["text",I.phone,"px_ph"]);if(c("px_em")&&!el$("px_em").disabled)to.push(["email",I.email,"px_em"]);if(e2&&!el$("px_e2").disabled)to.push(["email",e2,"px_e2"]);
  if(!to.length)return toast("Pick who gets the invoice",true);if(!message)return toast("Type a message",true);
  const {jobs,discs,tax,fees,grand,paid,bal,sub,billed,quote,pays}=IV.D,data={jobs,discs,tax,fees,grand,paid,bal,sub,billed,quote,pays};el.disabled=true;el.textContent="Sending…";const sent=[];
  try{if(!IV.pdf&&to.some(x=>x[0]==="email")&&MODE==="rest"&&window.smInvoicePdf){await px("invoice_info",{opp_id:IV.opp}); /* refreshes the sign-in if needed */IV.pdf=await invoicePdf(IV.D)}
    for(const [via,addr,id] of to){const r=await px("invoice_send",{opp_id:IV.opp,via,to:addr,message,data,file:via==="email"?IV.pdf||null:null});sent.push(via+" to "+addr);el$(id).disabled=true;/* a retry after an error does not send this one twice */
      const J=accJ();if(inAcc()&&J&&J.job.id===IV.opp)J.acct={...(J.acct||{}),invoiced_at:r.invoiced_at}}
    closeModal();toast("Invoice sent by "+sent.join(" and "));if(inAcc())await accRefresh();else{setBundle(await api("opp",{id:IV.opp}));renderOpp()}}
  catch(e){if(el.isConnected){el.disabled=false;el.textContent="Send"}fail(sent.length?new Error("Sent by "+sent.join(" and ")+". The rest was not sent: "+e.message):e)}};
ACT.sxinvoice=()=>{if(!P||!P.opp)return;try{return sendInvoice(P.opp.id,window.smInvoiceData())}catch(e){fail(e)}};
ACT.ajinvoice=()=>{const J=accJ();if(!J)return;
  /* like Smart Moving: a non-binding or hourly job has no invoice until its actual charges are entered */
  if(J.job.stage==="pending"&&window.accJobApi&&window.accJobApi.bind&&window.accJobApi.bind(J)!=="Binding")return toast("Finalize the job first. "+({Hourly:"An hourly"}[window.accJobApi.bind(J)]||"A non-binding")+" job is invoiced on its actual charges.",true);
  try{return window.accJobApi.invoice(window.smInvoiceFinalData(J))}catch(e){fail(e)}};

ACT.ajinvsend=()=>{const J=accJ();if(!J)return;try{return sendInvoice(J.job.id,window.smInvoiceFinalData(J))}catch(e){fail(e)}};

/* ---------- signature requests ---------- */
/* the request that is out for a document: {at,n}. The estimate counts as requested once it was sent. */
window.sigReqOf=(id,est)=>{const o=(typeof P!=="undefined"&&P&&P.opp)||{},q=((o.extra||{}).sig_req||{})[id]||null;
  if(est&&o.sent_at&&!o.signed_at&&(!q||String(q.at)<String(o.sent_at)))return {at:o.sent_at,n:1};return q};
window.sigReqSave=async(d,via)=>{const b=await px("sig_requested",{opp_id:P.opp.id,doc_id:d.id,via});if(b&&b.opp&&P&&P.opp.id===b.opp.id)setBundle(b)};

/* ---------- live job page: a new signature or payment shows by itself ---------- */
/* Every half minute, and when the browser tab comes back. The page is redrawn only when nobody is typing or has a panel open;
   otherwise a short message says what happened and the page is redrawn a little later. */
const PU={id:null,v:null,busy:false,told:null};
const idle=()=>{const a=document.activeElement;return !(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))&&!document.querySelector("#modal.open,#sxpanel,#smdocv,#smxdoc")
  &&![...document.querySelectorAll("#view textarea,#view input[type=text]")].some(x=>x.value!==x.defaultValue)&&!(typeof estSaving!=="undefined"&&estSaving)};
async function pulse(){
  if(PU.busy||document.hidden||typeof P==="undefined"||!P||!P.opp||typeof SESS==="undefined"||!SESS||!/^#opp/.test(location.hash))return;
  const id=P.opp.id;PU.busy=true;
  try{const v=await restCall("crm_job_pulse",{p_opp:id},true);if(typeof v!=="string"||!P||P.opp.id!==id)return;
    if(PU.id!==id){PU.id=id;PU.v=v;PU.told=null;return}
    if(v===PU.v)return;
    const a=PU.v.split("|"),b=v.split("|"),signed=a.slice(0,-1).join()!==b.slice(0,-1).join();
    if(PU.told!==v){PU.told=v;toast(signed?"Signatures on this job just changed":"Payments on this job just changed")}
    if(!idle())return;
    const n=await api("opp",{id});if(!P||P.opp.id!==id||!idle())return;PU.v=v;setBundle(n);if(!estTimer&&n.est_rev&&n.est_rev!==EST_REV){loadEst();CALC=calcEstimate(EST,P.opp)}renderOpp();
  }catch(_){}finally{PU.busy=false}}
setInterval(pulse,30000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)pulse()});
})();
