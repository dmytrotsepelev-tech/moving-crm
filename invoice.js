/* ============ Invoice document: same layout as Smart Moving's "Invoice" document.
   Smart Moving template (Settings → Documents → Invoice): logo + "@CompanyName - @CompanyPhone" + address,
   "INVOICE @JobNumber" in blue, BILLED TO, INVOICE DATE / INVOICE AMOUNT, @ChargesTableWide (blue header:
   Name, Rate, Subtotal, Discount, Total Cost, one group per job, then Subtotal, Grand Total, Payments,
   Balance Due), "Payment methods accepted", then @PaymentDetailsList ("$200.00 was paid on 12/6/2026 by
   Visa Credit card ending in 0790.").
   Numbers: Smart Moving's charges and totals (read-only copy in P.smx) when the job is in Smart Moving,
   otherwise the Smart Moving estimate copy, otherwise the CRM estimate. Payments = Smart Moving + CRM.
   Opens in a new tab for Print / Save as PDF. Nothing is sent, charged or signed here. ============ */
(function(){
"use strict";
if(typeof ACT==="undefined"){console.warn("invoice.js: main CRM script not found");return}
const LOGO_B="data:image/png;base64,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";
const TZ="America/Los_Angeles";
const N=v=>{const n=parseFloat(v);return isFinite(n)?n:0};
const R=n=>Math.round(N(n)*100)/100;
const M=v=>money(R(v));
const ymd=s=>{s=String(s||"");return /^\d{8}$/.test(s)?s.slice(0,4)+"-"+s.slice(4,6)+"-"+s.slice(6,8):s};
const day=s=>{if(!s)return "";s=ymd(s);if(/^\d{4}-\d{2}-\d{2}$/.test(s))return sdate(s);const d=new Date(s);return isNaN(d)?"":d.toLocaleDateString("en-US",{timeZone:TZ})};
const today=()=>new Date().toLocaleDateString("en-US",{timeZone:TZ});
/* "1720 Cleveland Avenue, National City, California 91950" -> "1720 Cleveland Avenue National City, CA 91950" (Smart Moving's @CompanyAddress) */
const addrSM=a=>{const p=String(a||"").split(/,\s*/);if(p.length<3)return String(a||"");return p.slice(0,-2).join(" ")+" "+p[p.length-2]+", "+p[p.length-1].replace(/^California\b/,"CA")};

/* a crew tip paid on the card page is not part of the job's bill, so it does not lower the balance */
const cardTip=p=>p.kind==="tip"&&/^Tip for the crew, added by the customer/.test(p.note||"");

/* ---------- numbers for the invoice ---------- */
function fromOpp(){
  const o=P.opp,X=P.smx||{},A=X.acc,T=(A&&A.totals)||{},ex=o.extra||{};
  let jobs=[],sub=null,discs=[],tax=0,fees=0,grand=null,src;
  const accJobs=(A&&Array.isArray(A.jobs)?A.jobs:[]).filter(j=>(j.charges||[]).length);
  const line=(name,rate,s,d,t)=>({name:name||"Charge",rate:rate||"",sub:R(s),disc:R(d),total:t!=null&&t!==""?R(t):R(N(s)-N(d))});
  if(accJobs.length){ /* Smart Moving accounting (actual charges) */
    src="Smart Moving";
    jobs=accJobs.map(j=>({title:`Job ${j.number||o.quote_number+"-1"} - ${j.type||"Moving"} ${day(j.date)}`,lines:j.charges.map(c=>line(c.name,c.desc,c.sub,c.disc,c.total))}));
    sub=T.actSubtotal??T.estSubtotal;
    discs=(T.discounts||[]).filter(d=>N(d.amount)).map(d=>({name:d.name||"Discount",amount:R(d.amount)}));
    tax=N(T.actTax??T.estTax);fees=N(T.ccFees);grand=T.actGrand??T.estGrand;
  }else if(typeof EST!=="undefined"&&EST&&EST.src==="sm"&&(EST.charges||[]).length){ /* Smart Moving estimate copy */
    src="Smart Moving estimate";
    jobs=[{title:`Job ${o.quote_number}-1 - Moving ${day(o.service_date)}`,lines:EST.charges.map(c=>line(c.name,c.q&&c.q.detail,c.q&&c.q.price,c.disc_amt))}];
    const cd=N(EST.calc&&EST.calc.discount)-jobs[0].lines.reduce((t,l)=>t+l.disc,0);
    if(cd>0.004)discs=[{name:"Discount",amount:R(cd)}];
    grand=(typeof CALC!=="undefined"&&CALC&&N(CALC.total))||N((ex.sm_est||{}).total)||null;
  }else{ /* CRM estimate */
    src="CRM estimate";
    const c=(typeof CALC!=="undefined"&&CALC)||{lines:[],total:0};
    jobs=[{title:`Job ${o.quote_number}-1 - Moving ${day(o.service_date)}`,lines:(c.lines||[]).map(l=>line(l.label,l.detail,l.amount,0))}];
    if(N(c.discount))discs=[{name:"Discount",amount:R(c.discount)}];
    grand=c.total;
  }
  /* payments: Smart Moving (not voided, refunds listed) + CRM */
  const pays=[];
  (X.payments||[]).filter(p=>!p.voided).forEach(p=>{
    pays.push({amount:N(p.amount),at:p.at,how:p.last4?`${p.brand||"card"} card ending in ${p.last4}`:(p.method||""),ts:p.at||""});
    const rf=p.refunds||[];
    rf.forEach(r=>pays.push({amount:-N(r.amount),at:r.at,refund:true,ts:r.at||p.at||""}));
    if(!rf.length&&N(p.refunded))pays.push({amount:-N(p.refunded),at:null,refund:true,ts:p.at||""});
  });
  (P.payments||[]).filter(p=>!cardTip(p)).forEach(p=>{const neg=/refund/i.test(p.kind||"")||N(p.amount)<0;
    pays.push({amount:neg?-Math.abs(N(p.amount)):N(p.amount),at:p.paid_at||p.created_at,how:p.method||"",refund:neg,adj:!!p.adj_of,ts:String(p.paid_at||p.created_at||"")})});
  pays.sort((a,b)=>String(a.ts).localeCompare(String(b.ts)));
  return finish({quote:o.quote_number,billed:[...new Set([o.customer_name||X.cust].concat((Array.isArray(X.contacts)?X.contacts:[]).filter(x=>x!==X.cust)).filter(Boolean).map(x=>String(x).trim()))].join(", "),jobs,sub,discs,tax,fees,grand,pays,src});
}
function finish(D){
  const lt=D.jobs.reduce((t,j)=>t+j.lines.reduce((s,l)=>s+l.total,0),0);
  D.sub=R(D.sub==null||D.sub===""?lt:D.sub);
  const ds=D.discs.reduce((t,d)=>t+d.amount,0);
  const calc=R(D.sub-ds+N(D.tax)+N(D.fees));
  D.grand=R(D.grand==null||D.grand===""?calc:D.grand);
  if(!(N(D.fees)>0&&Math.abs(D.grand-calc)<0.02))D.fees=0; /* show card fees only when they are part of the total */
  D.paid=R(D.pays.reduce((t,p)=>t+p.amount,0));
  D.bal=R(D.grand-D.paid);
  if(D.cd==null)D.cd=cashPct(typeof P!=="undefined"&&P?P.opp:null); /* cash discount % shown to the customer, 0 = off */
  return D;
}

/* ---------- the document ---------- */
function invHtml(D){
  const C=(typeof SET!=="undefined"&&SET&&SET.company)||{};
  const name=C.name||"Elite Furniture Moving",phone=C.phone||"(619) 731-0745",addr=addrSM(C.address||"1720 Cleveland Avenue, National City, California 91950");
  const lic=[C.license||"CAL T-0192378",(C.usdot?"USDOT "+C.usdot:"USDOT 3092364")].filter(Boolean).join(" | ");
  const rows=D.jobs.map(j=>`<tr class="grp"><td colspan="5">${esc(j.title)}</td></tr>`+j.lines.map(l=>`<tr><td>${esc(l.name)}</td><td class="rt">${esc(l.rate)}</td><td class="r">${M(l.sub)}</td><td class="r">${l.disc?M(l.disc):"--"}</td><td class="r">${M(l.total)}</td></tr>`).join("")).join("");
  const tr=(lbl,val,cls)=>`<tr class="tot ${cls||""}"><td colspan="4" class="r">${lbl}</td><td class="r">${val}</td></tr>`;
  const tots=[tr("Subtotal",M(D.sub),"st"),...D.discs.map(d=>tr(esc(d.name),"("+M(d.amount)+")")),N(D.tax)?tr("Sales Tax",M(D.tax)):"",N(D.fees)?tr(D.cd?"Card payments at the regular price":"Credit Card Fees",M(D.fees)):"",
    tr("Grand Total"+(D.cd&&!N(D.fees)?" (cash price)":""),M(D.grand),"big"),D.paid?tr("Payments","("+M(D.paid)+")"):"",tr("Balance Due"+(D.cd&&D.bal>0.004?" (cash price)":""),M(Math.max(0,D.bal)),"big due"),
    ...(D.cd&&D.bal>0.004?[tr("Regular price of this balance, when paid by card",M(regPrice(D.bal,D.cd))),tr(`Cash discount (${D.cd}%), already in the balance above`,"("+M(regPrice(D.bal,D.cd)-D.bal)+")")]:[])].join("");
  const pays=D.pays.map(p=>p.refund?`<div class="p"><b>${M(Math.abs(p.amount))}</b> ${p.adj?"payment adjustment":"was refunded"}${p.at?" on "+day(p.at):""}.</div>`:`<div class="p"><b>${M(p.amount)}</b> was paid${p.at?" on "+day(p.at):""}${p.how?" by "+esc(p.how):""}.</div>`).join("");
  const paid=D.grand>0&&D.bal<=0.004;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Invoice ${esc(D.quote)}</title><style>
@page{size:Letter;margin:0}
*{box-sizing:border-box}
html{background:#525659}
body{margin:0;font:15px/1.45 Arial,Helvetica,sans-serif;color:#333;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.bar{position:sticky;top:0;z-index:2;display:flex;gap:12px;align-items:center;justify-content:center;background:#323639;color:#e8eaed;padding:8px 12px;font-size:13px}
.bar button{font:600 13px Arial,sans-serif;background:#1a73e8;color:#fff;border:0;border-radius:4px;padding:7px 16px;cursor:pointer}
.bar .src{color:#9aa0a6;font-size:12px}
.page{background:#fff;width:8.5in;min-height:11in;margin:18px auto 30px;box-shadow:0 1px 6px rgba(0,0,0,.5);padding:36px 44px 44px}
.top,.bill{display:flex;justify-content:space-between;gap:28px}
.top{padding-bottom:20px;border-bottom:2px solid rgb(44,130,201)}
.logo{width:190px;height:auto;display:block;margin:0 0 10px}
.co{font-size:13.5px;line-height:1.55;color:#555}.co b{color:#333;font-size:15px}
.inv{color:rgb(44,130,201);font-size:24px;font-weight:bold;letter-spacing:.3px;text-align:right;white-space:nowrap}
.bill{padding:22px 0 26px}
.lbl{font-size:12px;font-weight:bold;letter-spacing:.6px;color:#777;margin-bottom:4px}
.who{font-size:17px;font-weight:bold}
.amt{border-collapse:collapse;font-variant-numeric:tabular-nums}.amt td{padding:3px 0 3px 26px;text-align:right}.amt td:first-child{font-size:12px;font-weight:bold;letter-spacing:.6px;color:#777}.amt .due td:last-child{font-size:19px;font-weight:bold}
.paidst{display:inline-block;margin-top:8px;border:2px solid #2e7d32;color:#2e7d32;font-weight:bold;font-size:16px;letter-spacing:2px;padding:2px 14px;border-radius:4px}
.ch{width:100%;border-collapse:collapse;font-size:14px;line-height:1.4;font-variant-numeric:tabular-nums}
.ch th{background:rgb(44,130,201);color:#fff;font-weight:bold;text-align:left;padding:8px 10px;white-space:nowrap}
.ch td{padding:9px 10px;vertical-align:top;border-bottom:1px solid #e3e7eb}
.ch .r{text-align:right;white-space:nowrap}
.ch tr.grp td{font-weight:bold;background:#f3f7fb}
.ch td.rt{color:#555}
.ch tr.tot td{border:0;padding:5px 10px;white-space:normal}
.ch tr.st td{font-weight:bold;padding-top:14px}
.ch tr.big td{font-weight:bold;font-size:17px}
.ch tr.due td{border-top:2px solid rgb(44,130,201);padding-top:10px}
.ch tr{break-inside:avoid}
.sec{margin-top:24px;border-top:1px solid #d5dade;padding-top:16px}
.sec .p{padding:3px 0}
@media print{html{background:#fff}.bar{display:none}.page{margin:0;box-shadow:none;width:auto;min-height:0}.ch thead{display:table-header-group}}
@media screen and (max-width:700px){.page{width:auto;margin:0;padding:20px 16px}.top,.bill{flex-direction:column;gap:14px}.inv{text-align:left}.amt td:first-child{padding-left:0}.bar .src{display:none}}
</style></head><body>
<div class="bar"><span>Invoice ${esc(D.quote)}</span><button onclick="print()">Print / Save as PDF</button><span class="src">Numbers from ${esc(D.src)}${D.pays.length?" · payments from Smart Moving and the CRM":""}</span></div>
<div class="page">
<div class="top">
 <div class="co"><img class="logo" src="${LOGO_B}" alt="${esc(name)}"><b>${esc(name)} - ${esc(phone)}</b><br>${esc(addr)}<br>${esc(lic)}</div>
 <div class="inv">INVOICE ${esc(D.quote)}</div>
</div>
<div class="bill">
 <div><div class="lbl">BILLED TO</div><div class="who">${esc(D.billed)}</div></div>
 <div style="text-align:right"><table class="amt" align="right"><tbody><tr><td>INVOICE DATE</td><td>${today()}</td></tr><tr class="due"><td>INVOICE AMOUNT</td><td>${M(D.grand)}</td></tr></tbody></table>${paid?`<div style="clear:both"><span class="paidst">PAID</span></div>`:""}</div>
</div>
<table class="ch"><colgroup><col><col style="width:31%"><col style="width:12%"><col style="width:11%"><col style="width:13%"></colgroup>
 <thead><tr><th>Name</th><th>Rate</th><th class="r">Subtotal</th><th class="r">Discount</th><th class="r">Total Cost</th></tr></thead>
 <tbody>${rows}${tots}</tbody></table>
<div class="sec"><strong>Payment methods accepted: Cash, Debit, Credit, Check.</strong>${D.cd&&D.bal>0.004?` Cash, Zelle and check get the ${D.cd}% cash discount. Debit and credit cards pay the regular price.`:""}</div>
${pays?`<div class="sec"><div class="lbl">PAYMENTS</div>${pays}</div>`:""}
</div></body></html>`;
}
function openInvoice(D){
  const w=window.open("","_blank");
  if(!w)return toast("Allow pop-ups for this page to open the invoice",true);
  try{w.document.open();w.document.write(invHtml(D));w.document.close()}catch(e){try{w.close()}catch(_){}fail(e)}
}

/* the invoice on a lead / job ("Send invoice" → Open invoice PDF, and the Invoice PDF buttons) */
const prevDoc=ACT.sxdoc;
ACT.sxdoc=(el,...a)=>{
  if(el&&el.dataset&&el.dataset.k==="invoice"&&typeof P!=="undefined"&&P&&P.opp){
    try{return openInvoice(fromOpp())}catch(e){console.warn("invoice.js",e)}
  }
  return prevDoc?prevDoc(el,...a):undefined;
};
/* the invoice printed from the CRM final bill (Accounting → job): accounting.js passes its job data here */
window.smInvoiceFinalData=function(d){
  const j=d.job||{},o=d.opp||{},F=(d.acct&&d.acct.final)||{};
  let L=Array.isArray(F.lines)&&F.lines.length?F.lines:null;
  /* not finalized yet: the estimate's own charges, when they add up to the bill */
  if(!L&&d.estimate)try{const c=calcEstimate(normEstimate(d.estimate,o),o),x=(c.lines||[]).filter(l=>N(l.amount)).map(l=>({name:l.label,detail:l.detail,amount:N(l.amount)}));
    if(N(c.discount))x.push({name:"Discount",amount:-Math.abs(N(c.discount))});if(x.length&&Math.abs(x.reduce((s,l)=>s+l.amount,0)-N(j.bill))<0.015)L=x}catch(_){}
  L=L||[{name:"Moving services",amount:j.bill}];
  const q=String(j.job_number||o.quote_number||"").split("-")[0];
  const D=finish({quote:q,billed:j.customer_name||o.customer_name||"",
    jobs:[{title:`Job ${j.job_number||q+"-1"} - ${j.job_type||"Moving"} ${day(j.service_date)}`,lines:L.map(l=>({name:l.name||"Charge",rate:l.qty!=null&&l.qty!==""&&l.rate!=null&&l.rate!==""?`${l.qty} @ ${money(l.rate)}`:l.detail||"",sub:R(l.amount),disc:0,total:R(l.amount)}))}],
    sub:null,discs:[],tax:0,fees:0,grand:j.bill,
    pays:(d.payments||[]).filter(p=>!cardTip(p)).map(p=>({amount:N(p.amount),at:p.paid_at,how:p.method||"",refund:N(p.amount)<0,adj:!!p.adj_of,ts:String(p.paid_at||"")})).concat(!(d.payments||[]).length&&N(j.paid)?[{amount:N(j.paid),at:null,how:"",ts:""}]:[]),
    src:"CRM final bill"});
  return D;
};
window.smInvoiceFinal=d=>openInvoice(window.smInvoiceFinalData(d));
window.smInvoiceHtml=invHtml;window.smInvoiceOpen=openInvoice; /* used by the Send Invoice panel (payplus.js) */
window.smInvoiceData=fromOpp; /* for checking numbers from the console */
})();
