/* ============ The Payments card on a job's Accounting page, the same card as on the Estimate page (Smart Moving shows one card on both).
   - Transactions: holds, payments (method, Deposit / Balance Due / Tip / Refund, who took it and when), Smart Moving's own rows, voided entries crossed out.
   - Cards: the cards on file and holds that payments.js draws (#pc_box), with Pre-authorize Payment.
   - A payment above the balance says so before it is saved.
   accounting.js calls accPaySync and accPayBody; the rows come from payplus.js (accPayRows). Nothing is charged here. ============ */
(function(){
"use strict";
if(typeof ACT==="undefined"){console.warn("accpay.js: main CRM script not found");return}
const css=document.createElement("style");
css.textContent=`#view .ac-pr.vd b,#view .ac-pr.vd small.x{text-decoration:line-through;opacity:.55}#view .ac-pr .ac-bg.gr{color:var(--muted);border-color:var(--line)}#view .ac-pr .ac-bg.rd{color:var(--bad);border-color:var(--bad)}
.ap-over{margin:10px 16px;padding:10px 12px;border:1px solid #f0c36d;background:#fff6e0;color:#6b4a00;border-radius:4px;font-size:14px;line-height:20px}`;
document.head.appendChild(css);
const N=v=>{const n=Number(v);return isFinite(n)?n:0},R2=n=>Math.round(N(n)*100)/100;
const openJob=id=>typeof P!=="undefined"&&P&&P.opp&&P.opp.id===id;

/* how a payment is written on every card: "cash" recorded by the movers reads Cash, "final" is Balance Due, and the mover who took it is named */
window.payLook=p=>{const c=/Crew app: collected by ([^·]+?)\s*(?=·|$)/.exec(p.note||""),k=String(p.kind||"payment");
  let note=String(p.note||"").replace(/stripe\s*/i,"").replace(/(refund\s+)?(pyr_|re_|cs_|pi_)[A-Za-z0-9_]+(\s+of\s+(cs_|pi_)[A-Za-z0-9_]+)?/ig,"");if(c)note=note.replace(c[0],"");
  note=note.replace(/^[\s·]+|[\s·]+$/g,"").replace(/^confirmed by/,"Confirmed by");
  return {method:String(p.method||"Payment").replace(/\s*\(stripe\)/i,"").replace(/^credit card\b/i,"Credit Card").replace(/^./,x=>x.toUpperCase()),
    tag:N(p.amount)<0||/^refund$/i.test(k)?"Refund":/^(payment|final|balance)$/i.test(k)?"Balance Due":k.replace(/^./,x=>x.toUpperCase()),
    by:c?c[1].trim():(window.payTakenBy&&window.payTakenBy(p))||"",note}};

/* refund and adjustment badges; money given back by hand sits under its payment, so it counts as refunded, not as an adjustment */
window.payBadges=(p,rfd,L)=>{const S=(L||[]).filter(x=>x.adj_of===p.id),sum=q=>R2(-S.filter(q).reduce((t,x)=>t+N(x.amount),0)),ref=R2(N(rfd)+sum(x=>x.kind==="refund")),adj=sum(x=>x.kind!=="refund");
  return [ref>0?(ref>=N(p.amount)-0.004?"Refunded":"Partly refunded"):"",adj>0?"Adjusted":""].filter(Boolean)};
/* the job's tips: the final charges' tip or the tips the customer already paid, whichever is more (the wage calculation in the database uses the same rule) */
window.accTips=d=>{const L=(d&&d.payments)||[],T=new Set(L.filter(p=>p.kind==="tip").map(p=>p.id));return Math.max(N(((d||{}).job||{}).tips),R2(L.filter(p=>T.has(p.id)||T.has(p.adj_of)).reduce((t,p)=>t+N(p.amount),0)))};

/* the open job (used by + Payment, the menus and the other tabs) follows what Accounting just loaded: the final bill, the status and the payments */
window.accPaySync=d=>{if(!d||!d.job||!d.opp||!openJob(d.job.id))return;const was=P.opp.status;["actual_total","payments_total","status"].forEach(k=>{if(k in d.opp)P.opp[k]=d.opp[k]});
  if(Array.isArray(d.payments))P.payments=d.payments.slice().sort((a,b)=>String(b.paid_at).localeCompare(String(a.paid_at))||String(b.created_at).localeCompare(String(a.created_at)));
  /* the status next to the customer's name (Booked, Completed, Closed) is drawn with the job page */
  if(was!==P.opp.status&&(location.hash||"").slice(1)==="opp")setTimeout(()=>{if(openJob(d.job.id)&&ST.otab==="accounting"&&!document.querySelector("#modal.open"))renderOpp()},0)};

const smRow=p=>`<div class="ac-pr ${p.voided?"vd":""}"><b>${esc(p.last4?`${p.brand||"Card"} •••• ${p.last4}`:p.type||p.method||"Payment")}</b>${p.cat?`<i class="ac-bg">${esc(String(p.cat).replace(/([a-z])([A-Z])/g,"$1 $2"))}</i>`:""}${p.voided?'<i class="ac-bg gr">Voided</i>':""}<span class="sp"></span><b>${money(p.amount)}</b><small>${p.at?sdate(String(p.at).slice(0,10)):""}${N(p.refunded)?` · −${money(p.refunded)} refunded`:""}</small>${p.by?`<small>Taken by ${esc(p.by)}</small>`:""}<small>Recorded in Smart Moving</small></div>`;
const voidRow=p=>{const L=window.payLook(p),no=/NOT received/.test(p.note||"");return `<div class="ac-pr vd"><b>${esc(L.method)}</b><i class="ac-bg gr">${no?"Not received":"Voided"}</i><span class="sp"></span><b>${money(p.amount)}</b><small>${sdate(p.paid_at)} · Not counted in the balance</small>${L.note||no?`<small class="nt" title="${esc(L.note)}">${no&&L.by?`Reported by ${esc(L.by)} · `:""}${esc(L.note)}</small>`:""}</div>`};
/* holds are records in Transactions too, like Smart Moving's pre-authorization rows */
window.accPayHolds=()=>{const b=document.getElementById("ac_holds");if(!b)return;const C=window.crmPayCards?window.crmPayCards():{holds:[]},H=C.known?C.holds:[];
  b.innerHTML=H.map(h=>`<div class="ac-pr"><b>${esc(h.card||"Card")}</b><i class="ac-bg">Pre-authorized</i><span class="sp"></span><b>${money(N(h.amount)+N(h.fee))}</b><small>Held ${sdate(String(h.created_at).slice(0,10))}, not charged · expires ${sdate(String(h.expires_at).slice(0,10))}</small><small><a class="ac-sl" data-act="pchcap" data-id="${esc(h.id)}">Charge</a> · <a class="ac-sl" data-act="pchrel" data-id="${esc(h.id)}">Release</a></small></div>`).join("");
  const e=document.getElementById("ac_nopay");if(e)e.hidden=!!H.length};
/* the open tab of the card */
window.accPayBody=(d,tab,emb)=>{const j=d.job,X=emb&&openJob(j.id)?P.smx||null:null,pays=d.payments||[];
  if(emb&&window.crmCardsLoad)setTimeout(()=>{window.crmCardsLoad();window.accPayHolds()},0);
  if(tab==="ec")return '<p class="ac-pe">No E-Check Accounts Added</p>';
  if(tab==="cards"){const C=(X&&X.cards)||[];
    if(!emb)return `<p class="ac-pe"><a class="ac-sl" data-act="open" data-id="${j.id}" data-tab="estimate">Open the job to see its cards</a></p>`;
    return `${C.length?`<p class="sml muted" style="margin:8px 0 0">Saved in Smart Moving</p>`+C.map(c=>`<div class="ac-pr"><b>${esc(c.brand||"Card")} •••• ${esc(c.last4||"----")}</b>${c.isDefault?'<i class="ac-bg">Default</i>':""}</div>`).join(""):""}<div id="pc_box"></div><div style="margin-top:8px"><button class="btn sm" data-act="pchold">Pre-authorize Payment</button></div>`}
  const sm=X&&window.smPays?window.smPays(X,pays):[];
  const L=pays.filter(p=>!p.adj_of).map(p=>({at:p.paid_at,c:p.created_at,h:window.accPayRows(pays,1,p)})).concat(sm.map(p=>({at:p.at,c:p.at,h:smRow(p)})),(d.voided||[]).map(p=>({at:p.paid_at,c:p.created_at,h:voidRow(p)})))
    .sort((a,b)=>String(b.at||"").slice(0,10).localeCompare(String(a.at||"").slice(0,10))||String(b.c||"").localeCompare(String(a.c||"")));
  return `<div id="ac_holds"></div>${L.length?L.map(x=>x.h).join(""):`<p class="ac-pe" id="ac_nopay">${N(j.paid)?money(j.paid)+" paid in Smart Moving":"No Payments Added"}</p>`}`};

/* more than the balance: said under the form before anything is saved or charged */
function over(){const a=document.querySelector("#pp_amt,#ap_amount");let n=document.getElementById("ap_over");if(!a){if(n)n.remove();return}
  const k=(document.querySelector("#pp_kind,#ap_kind")||{}).value,hold=(document.getElementById("pp_hold")||{}).checked,bal=N(a.dataset.bal),x=R2(N(a.value)-bal);
  if(hold||!/^(payment|deposit)$/.test(k||"")||!("bal" in a.dataset)||x<0.01){if(n)n.remove();return}
  if(!n){n=document.createElement("div");n.id="ap_over";n.className="ap-over";n.setAttribute("role","status");
    const s=document.querySelector("#sxpanel"),f=s&&s.contains(a)&&s.children[1]&&s.children[1].lastElementChild;f?f.before(n):(a.closest(".grid")||a.closest("label")||a).after(n)}
  const t=bal>0.005?`This is ${money(x)} more than the balance of ${money(bal)}. The job will show a ${money(x)} credit.`:`This job has no balance left. The job will show a ${money(R2(N(a.value)-N(a.dataset.raw??bal)))} credit.`;if(n.textContent!==t)n.textContent=t}
["input","change"].forEach(e=>document.addEventListener(e,x=>{if(x.target&&/^(pp_amt|pp_kind|pp_hold|ap_amount|ap_kind)$/.test(x.target.id||""))setTimeout(over,0)}));
let seen=null;new MutationObserver(()=>{const a=document.querySelector("#pp_amt,#ap_amount");if(a!==seen){seen=a;over()}}).observe(document.body,{childList:true,subtree:true});
})();
