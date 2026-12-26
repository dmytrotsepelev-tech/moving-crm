/* ============ The invoice page, drawn exactly like Smart Moving's "Invoice" document.
   Every size and color here was measured on a real Smart Moving invoice PDF (Letter page, 816 px wide, no page margins).
   Used by the office (invoice.js, storage.js) and by the customer's pay page (pay.html).
   smInvDoc(D,o): D = {quote,billed,jobs:[{title,lines:[{name,rate,sub,disc,total}]}],sub,discs,tax,fees,grand,pays,paid,bal}
   smStorageInvDoc(I,o): Smart Moving's "Storage Invoice" document.
   o = {name,phone,addr,logo,bar:html}. Returns a whole HTML page; nothing is saved or sent here. ============ */
(function(){
"use strict";
const TZ="America/Los_Angeles";
const E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const N=v=>{const n=parseFloat(v);return isFinite(n)?n:0};
const M=v=>{const n=Math.round(N(v)*100)/100;return (n<0?"-":"")+"$"+Math.abs(n).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})};
/* a plain date stays that date; a moment in time is shown as the day it was in San Diego */
const day=s=>{if(!s)return "";s=String(s);if(/^\d{8}$/.test(s))s=s.slice(0,4)+"-"+s.slice(4,6)+"-"+s.slice(6);
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s);if(m)return `${+m[2]}/${+m[3]}/${m[1]}`;const d=new Date(s);return isNaN(d)?"":d.toLocaleDateString("en-US",{timeZone:TZ})};
const today=()=>new Date().toLocaleDateString("en-US",{timeZone:TZ});
/* Smart Moving writes materials as "10 X $5.00" and everything else as "1 @ $69.75" */
const isMat=l=>/^\s*[\d.,]+\s*X\s*\$/.test(l.rate||"");
const CSS=`@page{size:Letter;margin:0}
*{box-sizing:border-box}
html{background:#525659}
body{margin:0;font:13px/15.6px Arial,Helvetica,sans-serif;color:#444;-webkit-print-color-adjust:exact;print-color-adjust:exact}
b{font-weight:bold}
.bar{position:sticky;top:0;z-index:2;display:flex;gap:12px;align-items:center;justify-content:center;background:#323639;color:#e8eaed;padding:8px 12px;font-size:13px}
.bar button{font:600 13px Arial,sans-serif;background:#1a73e8;color:#fff;border:0;border-radius:4px;padding:7px 16px;cursor:pointer}
.bar .src{color:#9aa0a6;font-size:12px}
.page{position:relative;background:#fff;width:816px;min-height:1056px;margin:18px auto 30px;box-shadow:0 1px 6px rgba(0,0,0,.5);overflow:hidden;padding-bottom:30px}
.hd{height:142px;padding:11px 0 0 17px;border-bottom:1px solid #b5b5b5;position:relative;line-height:15.1px}
.hd img{display:block;width:192px;height:95px;object-fit:contain;object-position:left}
.hd .no{position:absolute;right:21px;top:10px;font-size:14.4px;line-height:18px;color:rgb(44,130,201)}
.bl{min-height:80px;border-bottom:1px solid #b5b5b5;position:relative;padding:10px 360px 12px 17px}
.bl div{position:absolute;white-space:nowrap}
table.c{margin:30px 0 0 16px;width:784px;border-collapse:collapse;table-layout:fixed}
.c th{background:#136dc0;color:#fff;line-height:17.6px;padding:0;text-align:left;white-space:nowrap}
.c th.r,.c td.r{text-align:right}
.c td{padding:4px 4.3px;vertical-align:top;line-height:15.6px}
.c td.r{white-space:nowrap}
.c tr{break-inside:avoid}
.c .g td{font-weight:bold;padding-top:5px}
.c .g span{display:block;width:215px}
.c .s td{font-weight:bold}
.c .t td{font-size:15.6px;line-height:19px;font-weight:bold}
.c .w td{white-space:nowrap}
hr{border:0;border-top:1px solid #b5b5b5;margin:27px 0 8px}
.ft{padding:0 16px}.ft .pm{margin-top:15px}
@media print{html{background:#fff}.bar{display:none}.page{margin:0;box-shadow:none;min-height:0;width:816px}.c thead{display:table-header-group}}`;
/* on a phone the page keeps its printed shape and is zoomed to fit, like a PDF */
const page=(title,css,bar,body)=>`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=${bar?852:816}"><title>${E(title)}</title><style>${CSS}${css||""}</style></head><body>${bar||""}<div class="page">${body}</div></body></html>`;
/* the charges table with its totals, the same one on both documents */
function charges(D){
  const line=(l,m)=>`<tr><td>${E(l.name)}</td><td>${E(l.rate)}</td><td class="r">${M(l.sub)}</td><td class="r">${N(l.disc)?M(l.disc):m?"":"--"}</td><td class="r">${M(l.total)}</td><td>${m?"T":""}</td></tr>`;
  const body=(D.jobs||[]).map(j=>{const L=j.lines||[],mat=L.filter(isMat),i=L.findIndex(isMat);
    const before=mat.length?L.slice(0,i):L,after=mat.length?L.slice(i).filter(l=>!isMat(l)):[];
    return `<tr class="g"><td colspan="6"><span>${E(j.title)}</span></td></tr>${before.map(l=>line(l)).join("")}${mat.length?`<tr class="s"><td colspan="6">Materials</td></tr>`:""}${mat.map(l=>line(l,1)).join("")}${after.map(l=>line(l)).join("")}`}).join("");
  const tot=(a,b,k)=>`<tr class="w ${k||""}"><td colspan="4" class="r">${a}</td><td class="r">${b}</td><td></td></tr>`;
  return `<table class="c"><colgroup><col style="width:263.5px"><col style="width:287px"><col style="width:83px"><col style="width:57px"><col style="width:76.5px"><col style="width:17px"></colgroup>
<thead><tr><th>Name</th><th>Rate</th><th class="r">Subtotal</th><th class="r">Discount</th><th class="r">Total Cost</th><th></th></tr></thead><tbody>${body}
${tot("Subtotal",M(D.sub),"s")}${(D.discs||[]).map(d=>tot(E(d.name),"("+M(d.amount)+")")).join("")}${N(D.tax)?tot("Sales Tax",M(D.tax)):""}${N(D.fees)?tot("Credit Card Fees",M(D.fees)):""}${tot("Grand Total",M(D.grand),"t")}${N(D.paid)?tot("Payments",N(D.paid)<0?M(-D.paid):"("+M(D.paid)+")"):""}${tot("Balance Due",M(Math.max(0,N(D.bal))),"t")}</tbody></table>`;
}
const payLines=L=>(L||[]).map(p=>`<div>${p.refund?`<b>(${M(Math.abs(N(p.amount)))})</b> ${p.adj?"payment adjustment":"was refunded"}`:`<b>${M(p.amount)}</b> was paid`}${p.at?" on "+day(p.at):""}${p.how?" by "+E(p.how):""}.</div>`).join("");
const co=o=>`<img src="${E(o.logo)}" alt="${E(o.name)}">${E(o.name)} &nbsp;- ${E(o.phone)}<br>${E(o.addr)}`;
window.smInvDoc=(D,o)=>{const p=payLines(D.pays),done=N(D.grand)>0&&N(D.bal)<=0.004;
  return page("Invoice "+D.quote,"",o.bar,`<div class="hd">${co(o)}<div class="no">INVOICE ${E(D.quote)}</div></div>
<div class="bl"><b>BILLED TO:</b><br>${E(D.billed)}
<div style="right:152px;top:15px"><b>INVOICE DATE:</b></div><div style="right:25px;top:15px">${E(D.date?day(D.date):today())}</div>
<div style="right:152px;top:39px"><b>INVOICE AMOUNT</b>:</div><div style="right:28.6px;top:39px">${M(D.grand)}</div>${done?`<div style="right:28.6px;top:58px"><b>PAID</b></div>`:""}</div>
${charges(D)}<hr><div class="ft"><b>Payment methods accepted: <u>&nbsp;Cash, Debit, Credit, Check&nbsp;</u>.</b>${p?`<div class="pm"><b>Payments</b>${p}</div>`:""}</div>`)};
window.smStorageInvDoc=(I,o)=>page("Invoice "+I.no,`
.sh{display:flex;justify-content:space-between;padding:16px 17px 14px;gap:24px}.sh img{display:block;width:192px;height:94px;object-fit:contain;margin-left:auto}.sh .rt{text-align:right}
.sh .big{font-size:24px;line-height:32px;margin:8px 0;color:#444}.sh .bg{display:inline-block;font-size:13px;line-height:20px;font-weight:bold;padding:0 9px;border-radius:10px;color:#fff;background:#5a6b7b;vertical-align:4px}.sh .bg.p{background:#2e7d32}.sh .bg.u{background:#c62828}`,o.bar,
`<div class="sh"><div>Invoice No. ${E(I.no)}&nbsp; Due ${E(day(I.due))}<div class="big">Invoice for ${M(I.amount)} <span class="bg ${I.status==="Paid"?"p":I.status==="Unpaid"?"u":""}">${E(I.status)}</span></div>${I.from?`Invoice Period ${E(day(I.from))} - ${E(day(I.to))}<br>`:""}<br><b>BILLED TO:</b><br>${E(I.billed)}</div><div class="rt">${co(o)}</div></div>
${charges({jobs:[{title:"Account "+I.acct,lines:I.lines}],sub:I.lines.reduce((t,l)=>t+N(l.sub),0),grand:I.amount,paid:N(I.amount)-N(I.bal),bal:I.bal})}`);
})();
