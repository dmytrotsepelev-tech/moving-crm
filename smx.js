/* ============ Smart Moving-style Payments card, Documents panel and Accounting tab.
   Shows what was copied read-only from Smart Moving (P.smx: documents with signed PDFs, accounting,
   payments, cards on file) next to the CRM's own records. Nothing here takes a payment, deletes a
   payment or touches a signature: the existing CRM buttons for those keep working as before.
   Loads after estimate.js. ============ */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined"){console.warn("smx.js: main CRM script not found");return}

/* ---------- styles (same measurements as the estimate page) ---------- */
const css=document.createElement("style");
css.textContent=`
.smx2{font-size:14px;color:rgba(0,0,0,.87)}
.smx2 .card{box-shadow:0 2px 2px rgba(0,0,0,.2);border-radius:4px}
.smx2 h2.t{font-size:24px;font-weight:400;margin:0}
.smx2 .lbl{font-size:10px;font-weight:500;letter-spacing:1.6px;color:rgba(0,0,0,.64);text-transform:uppercase}
.smx2 .chipb{background:#e1efff;color:#306eba;border-radius:3px;padding:4px 7px;font-size:12px;font-weight:500;border:0}
.smx2 .chipg{background:rgba(0,0,0,.05);color:rgba(0,0,0,.64);border-radius:3px;padding:3px 7px;font-size:12px;font-weight:500}
.smx2 .chipok{background:#e3f4e8;color:#1e7a37;border-radius:3px;padding:3px 7px;font-size:11px;font-weight:600}
.smx2 table.at{width:100%;border-collapse:collapse;border:1px solid #e3e7ec;font-size:14px;margin-top:10px}
.smx2 table.at th{font-size:12px;font-weight:500;text-transform:uppercase;text-align:left;padding:9px 8px;border-bottom:1px solid #e3e7ec;color:rgba(0,0,0,.87)}
.smx2 table.at td{padding:10px 8px;border-bottom:1px solid #eef1f4}
.smx2 table.at .r{text-align:right}.smx2 table.at tr.sum td{background:#f6f8fa;font-weight:600}
.smx2 table.at td.nm{color:#306eba}
.smx2 .ov{display:flex;gap:34px;flex-wrap:wrap;align-items:flex-end;margin-top:12px}
.smx2 .ov b{font-weight:500;font-size:14px;display:flex;gap:10px;align-items:center}.smx2 .ov b svg{width:14px;height:14px;color:rgba(0,0,0,.55)}
.smx2 .hdx{display:flex;align-items:center;gap:10px}.smx2 .hdx h3{margin:0;font-size:16px;font-weight:400}.smx2 .hdx .sp{flex:1}
.smx2 .muted{color:rgba(0,0,0,.55)}
.smx2 .warnline{color:#b4501e;font-size:12px;margin-top:6px}
.smx2 .kvr{display:grid;grid-template-columns:auto 1fr;gap:8px 14px;font-size:14px}.smx2 .kvr>span:nth-child(odd){color:rgba(0,0,0,.64)}
.smx2 .ot .l{display:flex;justify-content:space-between;padding:11px 0;border-bottom:1px solid #eef1f4}.smx2 .ot .l.blue{background:#e1efff;margin:0 -16px;padding:12px 16px;border:0}
.smx2 .links{display:flex;gap:18px;border-top:1px solid #eef1f4;margin-top:12px;padding-top:12px}.smx2 .links a{color:#306eba;font-size:13px;display:inline-flex;gap:5px;align-items:center;cursor:pointer}
.smx2 .links a svg{width:14px;height:14px}
/* payments card (works on every tab) */
.pc2 .ptabs{display:flex;gap:18px;border-bottom:1px solid #e3e7ec;margin:8px 0 8px}
.pc2 .ptabs a{padding:6px 0;font-size:13px;color:rgba(0,0,0,.7);display:inline-flex;gap:5px;align-items:center;cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px}
.pc2 .ptabs a.on{color:#306eba;border-bottom-color:#306eba}.pc2 .ptabs svg{width:13px;height:13px}
.pc2 .tx{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid #eef1f4}
.pc2 .tx b{font-weight:600}.pc2 .tx .c{font-size:10.5px;background:#e1efff;color:#306eba;border-radius:3px;padding:1px 6px;margin-left:6px;font-weight:600}
.pc2 .tx .c.crm{background:#fff3e0;color:#b45309}.pc2 .tx small{display:block;color:rgba(0,0,0,.55);font-size:12px;margin-top:2px}
.pc2 .tx.void{opacity:.55;text-decoration:line-through}
.pc2 .tx .amt{display:flex;align-items:flex-start;gap:4px}.pc2 .tx .rf{color:#b91c1c;font-size:12px;display:block;text-align:right;font-weight:500}
.pc2 .tx .c.rfd{background:#fde8e8;color:#b91c1c}.pc2 .tx .c.gray{background:#eef1f4;color:#555}
.pc2 .kb{position:relative}.pc2 .kb>button{border:0;background:none;cursor:pointer;padding:0 4px;font-size:18px;line-height:18px;color:rgba(0,0,0,.55);border-radius:4px}.pc2 .kb>button:hover{background:#eef1f4}
.pc2 .kmenu{position:absolute;right:0;top:22px;background:#fff;border:1px solid #dfe3e8;border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.14);min-width:170px;z-index:50;padding:4px 0}
.pc2 .kmenu a{display:block;padding:8px 14px;font-size:13px;color:#1f2933;cursor:pointer;white-space:nowrap}.pc2 .kmenu a:hover{background:#f3f6f9}.pc2 .kmenu a.bad{color:#b91c1c}.pc2 .kmenu a.off{color:#9aa3ad;cursor:default}
.rfm .rrow{display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid #eef1f4;font-size:14px}.rfm .rrow span{color:rgba(0,0,0,.6)}
.rfm .opts{display:flex;gap:14px;margin:12px 0 6px}.rfm .opts label{display:flex;flex-direction:row;gap:6px;align-items:center;font-size:14px;cursor:pointer;margin:0}.rfm .opts input{width:auto;height:auto;margin:0;flex:none}
/* documents drawer */
#smxdoc{position:fixed;inset:0;z-index:70}
#smxdoc .bg{position:absolute;inset:0;background:rgba(0,0,0,.45)}
#smxdoc .pn{position:absolute;top:0;right:0;bottom:0;width:min(400px,100vw);background:#fff;display:flex;flex-direction:column;box-shadow:-4px 0 18px rgba(0,0,0,.25)}
#smxdoc .ph{background:#306eba;color:#fff;padding:14px 16px;font-size:16px;font-weight:600;display:flex;align-items:center}
#smxdoc .ph a{color:#fff;margin-left:auto;font-size:22px;line-height:1;cursor:pointer;text-decoration:none}
#smxdoc .bd{overflow:auto;flex:1;padding:6px 14px 20px}
#smxdoc .sec{font-size:13px;font-weight:600;margin:14px 0 4px;color:rgba(0,0,0,.8)}
#smxdoc .dr{display:flex;gap:12px;align-items:flex-start;padding:9px 4px;border-radius:4px}
#smxdoc .dr:hover{background:#f6f8fa}
#smxdoc .dr .ico{width:26px;height:32px;flex:none;color:#c3c9d1}
#smxdoc .dr .t{font-size:14px;color:rgba(0,0,0,.87)}#smxdoc .dr a.t{color:#306eba;cursor:pointer;text-decoration:none}
#smxdoc .dr small{display:block;font-size:11.5px;color:rgba(0,0,0,.55)}
#smxdoc .st{display:inline-block;margin-top:3px;font-size:10.5px;font-weight:600;border-radius:3px;padding:1px 6px;background:rgba(0,0,0,.06);color:rgba(0,0,0,.7)}
#smxdoc .st.ok{background:#4caf50;color:#fff}#smxdoc .st.req{background:#fff0e8;color:#b4501e}
#smxdoc .note{font-size:12px;color:rgba(0,0,0,.55);margin:10px 4px}
#smxdoc .crm{border-top:1px solid #e3e7ec;margin-top:16px;padding-top:6px}
#smxdoc .sub{font-size:11px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:rgba(0,0,0,.45);margin:12px 4px 2px}
#smxdoc .dk{position:relative;flex:none}#smxdoc .dk .kb{background:none;border:0;cursor:pointer;color:rgba(0,0,0,.5);font-size:17px;line-height:1;padding:2px 6px;border-radius:3px}#smxdoc .dk .kb:hover{background:#eef1f4}
#smxdoc .dkm{position:absolute;right:0;top:100%;z-index:5;background:#fff;box-shadow:0 4px 16px rgba(0,0,0,.2);border-radius:4px;min-width:170px;padding:4px 0}
#smxdoc .dkm div{padding:8px 14px;font-size:13px;cursor:pointer;white-space:nowrap}#smxdoc .dkm div:hover{background:#f6f8fa}
#smxdoc .st{display:table}
#smxdoc .crm .card{box-shadow:none;padding:0;border:0}
#smxdoc .smdocs .line{padding:8px 0;font-size:13px}
#smxdoc .smdocs .dbtn .btn,#smxdoc .smdocs .line>.btn{background:none;border:0;box-shadow:none;color:#306eba;padding:0 4px;font-size:12px;font-weight:500;min-height:0}
#smxdoc .smdocs .dbtn .btn.pri{font-weight:700}
`;
document.head.appendChild(css);

const SMX=()=>(typeof P!=="undefined"&&P&&P.smx)||{};
/* Dec 24, 2026 (Daniel): the same money was listed and added up twice, once copied from Smart Moving and once entered in the CRM.
   smPays() returns the copied payments without the ones the CRM already holds: same amount, within 14 days, one for one, and only a copied
   "Cash" line or a card line the CRM recorded as "(Smart Moving)". Display and totals only: no payment record is changed. */
function payTwins(X,crm){const used=new Set(),tw=new Map(),n=v=>Number(v)||0,day=v=>v?Date.parse(String(v).slice(0,10)):NaN;
  ((X&&X.payments)||[]).filter(p=>!p.voided&&n(p.amount)>0).forEach(p=>{const cash=/cash/i.test(p.type||p.method||"");
    const c=(crm||[]).find(c=>!c.voided&&!used.has(c.id)&&Math.abs(n(c.amount)-n(p.amount))<0.01&&(cash||/\(smart moving\)/i.test(c.method||""))&&(!p.at||!c.paid_at||Math.abs(day(p.at)-day(c.paid_at))<=14*864e5));
    if(c){used.add(c.id);tw.set(p.id,c.id)}});return tw}
window.smPays=(X,crm)=>{const tw=payTwins(X,crm);return ((X&&X.payments)||[]).filter(p=>!tw.has(p.id))};
const dateOf=v=>{if(v==null||v==="")return "";const s=String(v);if(/^\d{8}$/.test(s))return `${+s.slice(4,6)}/${+s.slice(6,8)}/${s.slice(0,4)}`;const d=new Date(s);return isNaN(d)?s:d.toLocaleDateString("en-US",{timeZone:"America/Los_Angeles"})};
const timeOf=v=>{if(!v)return "";const d=new Date(v);return isNaN(d)?"":d.toLocaleTimeString("en-US",{timeZone:"America/Los_Angeles",hour:"numeric",minute:"2-digit"}).replace(" ","")};
const hmin=m=>{if(m==null||m==="")return "--";m=Math.round(Number(m));return `${Math.floor(m/60)}h ${m%60}m`};
const cash=v=>v==null||v===""?"--":money(v);
const svg=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const I={truck:svg('<path d="M1 3h15v13H1zM16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>'),
 user:svg('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),cal:svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
 rcpt:svg('<path d="M4 2v20l3-2 3 2 3-2 3 2 3-2V2l-3 2-3-2-3 2-3-2z"/><path d="M8 8h8M8 12h8"/>'),card:svg('<rect x="1" y="4" width="22" height="16" rx="2"/><path d="M1 10h22"/>'),
 bank:svg('<path d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11M20 10v11M8 14v3M12 14v3M16 14v3"/>'),doc:svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>'),
 hist:svg('<path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l4 2"/>'),act:svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>'),
 print:svg('<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/>')};
const catName=c=>({BalanceDue:"Balance Due",Deposit:"Deposit",Tip:"Tip",Refund:"Refund",Payment:"Payment"})[c]||String(c||"").replace(/([a-z])([A-Z])/g,"$1 $2");

/* ======================= PAYMENTS CARD ======================= */
let PTAB="tx";
const prevPayCard=window.payCard;
window.payCard=function(){
  /* run the existing card once so the CRM's saved-card / hold loader (payments.js) still starts */
  try{if(typeof prevPayCard==="function")prevPayCard()}catch(_){}
  const adm=typeof BOOT!=="undefined"&&BOOT.me&&BOOT.me.role==="admin";
  const twin=new Set(payTwins(SMX(),(typeof P!=="undefined"&&P&&P.payments)||[]).values()),sm=window.smPays(SMX(),(typeof P!=="undefined"&&P&&P.payments)||[]).slice().sort((a,b)=>String(b.at||"").localeCompare(String(a.at||"")));
  const crm=((typeof P!=="undefined"&&P&&P.payments)||[]);
  const smRow=p=>`<div class="tx ${p.voided||p.fullyRefunded?"void":""}"><span><b>${esc(p.method||"Payment")}</b>${p.cat?`<span class="c">${esc(catName(p.cat))}</span>`:""}${p.brand||p.last4?` <span class="muted sml">${esc(p.brand||"Card")}${p.last4?" •••• "+esc(p.last4):""}</span>`:""}
     <small>${esc(dateOf(p.at))}</small>${p.by?`<small>Taken by ${esc(p.by)}</small>`:""}${p.refunded?`<small>Refunded ${money(p.refunded)}</small>`:""}${p.fee?`<small>Card fee ${money(p.fee)}</small>`:""}</span><span class="amt"><span><b>${money(p.amount)}</b></span>${adm&&p.id?`<span class="kb"><button data-act="pykb" data-id="sm:${esc(p.id)}" title="Actions">⋮</button>${PMENU==="sm:"+p.id?`<div class="kmenu"><a data-act="smpaydel" data-id="${esc(p.id)}">Delete</a></div>`:""}</span>`:""}</span></div>`;
  const crmRow=p=>{const a=num(p.amount),isRef=a<0||/^refund/i.test(p.note||""),stripe=/(cs_|pi_)[A-Za-z0-9_]+/.test(p.note||""),ci=PCARD[p.id]||{},
      ref0=(String(p.note||"").match(/(cs_|pi_)[A-Za-z0-9_]+/)||[""])[0],rfd=rfdOf(p,ci),adj=window.payAdjusted?window.payAdjusted(p,crm):0,more=window.payMenuExtra?window.payMenuExtra(p,rfd):"",kd=String(ci.kind||"").toLowerCase(),meth=stripe?(kd&&kd!=="card"?cap(kd.replace(/_/g," ")):ci.brand||ci.last4||kd==="card"?"Credit Card":"Online"):cap(String(p.method||"Payment").replace(/\s*\(stripe\)/i,"")),
      tag=isRef?"Refund":catName(/^(payment|final|balance)$/.test(p.kind||"")?"BalanceDue":p.kind==="deposit"?"Deposit":p.kind==="tip"?"Tip":p.kind),
      card=ci.brand||ci.last4?`${cap(ci.brand||"Card")}${ci.last4?" •••• "+ci.last4:""}`:"",
      can=adm&&!isRef&&!p.voided&&stripe&&a-rfd-adj>0.004;
    const LK=window.payLook?window.payLook(p):{},why=LK.note!=null?LK.note:String(p.note||"").replace(/stripe\s*/i,"").replace(/(refund\s+)?(pyr_|re_|cs_|pi_)[A-Za-z0-9_]+(\s+of\s+(cs_|pi_)[A-Za-z0-9_]+)?/ig,"").replace(/^[\s·]+|[\s·]+$/g,"");
    return `<div class="tx ${p.voided?"void":""}"><span><b>${esc(meth)}</b><span class="c ${isRef?"rfd":""}">${esc(tag)}</span>${p.voided?'<span class="c gray">Voided</span>':""}${isRef||!window.payBadges?"":window.payBadges(p,rfd,crm).map(x=>`<span class="c rfd">${x}</span>`).join("")}
     <small>${esc(window.payWhen?window.payWhen(p):sdate(p.paid_at))}${stripe&&isRef?" · Sent back online":""}${why?" · "+esc(why):""}${twin.has(p.id)?" · also recorded in Smart Moving":""}</small>${card||stripe&&!isRef?`<small>${esc([card,stripe&&!isRef?"Paid online":""].filter(Boolean).join(" · "))}</small>`:""}${LK.by?`<small>Taken by ${esc(LK.by)}</small>`:""}</span><span class="amt"><span><b>${money(a)}</b>${rfd>0&&!isRef?`<span class="rf">−${money(rfd)} refunded</span>`:""}</span>${(adm||more)&&!p.voided?`<span class="kb"><button data-act="pykb" data-id="${p.id}" title="Actions">⋮</button>${PMENU===p.id?`<div class="kmenu${stripe?" cd":""}">${adm&&!adj&&(!stripe||isRef)?`<a data-act="pyvoid" data-id="${p.id}">Delete</a>`:""}${can?`<a data-act="pyrefund" data-id="${p.id}">Refund</a>`:adm&&stripe&&!isRef&&!adj?`<a class="off">Fully refunded</a>`:""}${more}</div>`:""}</span>`:""}</span></div>${window.payAdjRows?window.payAdjRows(p):""}`};
  const cards=SMX().cards||[];
  const body=PTAB==="cards"?`${cards.length?`<div class="sml muted" style="margin:6px 0">Saved in Smart Moving</div>${cards.map(c=>`<div class="tx"><span><b>${esc(c.brand||"Card")}</b> •••• ${esc(c.last4||"----")}${c.isDefault?'<span class="c">Default</span>':""}</span><span></span></div>`).join("")}`:""}
       <div id="pc_box"></div><div style="margin-top:8px"><button class="btn sm" data-act="pchold">Pre-authorize Payment</button></div>`
    :PTAB==="echeck"?`<p class="sml muted" style="margin:6px 0">E-check accounts are kept in Smart Moving. None are copied for this job.</p>`
    :`<p class="sml muted" style="margin:4px 0 2px">Captured, pending, and refunded payments for this opportunity.</p>
       ${sm.map(smRow).join("")}${crm.filter(p=>!p.adj_of).map(crmRow).join("")}
       ${!sm.length&&!crm.length?`<p class="sml muted" style="margin:8px 0 0">No Payments Added${num(P&&P.opp&&P.opp.payments_total)?` · ${money(P.opp.payments_total)} paid in Smart Moving`:""}</p>`:""}`;
  return `<div class="card pc2"><div class="ch" style="display:flex;align-items:center"><h3 style="display:flex;gap:6px;align-items:center">${ic("dollar")} Payments<span id="pc_dot">${window.crmPayDot?window.crmPayDot():""}</span></h3><span class="sp"></span><button class="btn link sml" data-act="sxpay">${ic("plus")}Payment</button></div>
   <div class="ptabs"><a class="${PTAB==="tx"?"on":""}" data-act="smxptab" data-t="tx">${I.rcpt}Transactions</a><a class="${PTAB==="cards"?"on":""}" data-act="smxptab" data-t="cards">${I.card}Cards<span id="pc_badge">${window.crmCardBadge?window.crmCardBadge():""}</span></a><a class="${PTAB==="echeck"?"on":""}" data-act="smxptab" data-t="echeck">${I.bank}E-Check${ic("plus")}</a></div>
   ${body}</div>`};
ACT.smxptab=el=>{PTAB=el.dataset.t;if(typeof renderOpp==="function")renderOpp()};
let PCARD={},PMENU=null,PASK=new Set();const cap=s=>s?String(s)[0].toUpperCase()+String(s).slice(1):"";
function pcardLoad(){try{const ids=((typeof P!=="undefined"&&P&&P.payments)||[]).filter(p=>/(cs_|pi_)/.test(p.note||"")&&!PASK.has(p.id)).map(p=>p.id);if(!ids.length)return;ids.forEach(i=>PASK.add(i));
  restCall("crm_pay_cardinfo",{p_ids:ids},true).then(r=>{let ch=false;for(const k in (r||{})){PCARD[k]=r[k];ch=true}if(ch&&typeof renderOpp==="function")renderOpp()}).catch(()=>{})}catch(_){}}
const _pcWrap=window.payCard;window.payCard=function(){setTimeout(pcardLoad,0);return _pcWrap.apply(this,arguments)};
window.payMenuClose=()=>{PMENU=null};
/* refunded so far. Stripe's own number is for the whole charge, so it is used only when the charge holds no crew tip */
function rfdOf(p,ci){const rows=window.payRefunded?window.payRefunded(p,P.payments||[]):0,ref=(String(p.note||"").match(/(cs_|pi_)[A-Za-z0-9_]+/)||[""])[0];
  const shared=ref&&(P.payments||[]).some(x=>x.id!==p.id&&num(x.amount)>0&&String(x.note||"").includes(ref));return shared?rows:Math.max(num(ci.refunded),rows)}
ACT.pykb=el=>{PMENU=PMENU===el.dataset.id?null:el.dataset.id;renderOpp()};
document.addEventListener("click",e=>{if(PMENU&&!e.target.closest(".kb")){PMENU=null;if(typeof renderOpp==="function")renderOpp()}},true);
ACT.pyvoid=el=>{PMENU=null;const p=(P.payments||[]).find(x=>x.id===el.dataset.id);if(!p)return;
  modal(`<div class="rfm"><h2>Delete this entry?</h2><p class="sml">This only marks a payment entry that was recorded by mistake. No money moves. The entry stays in the history, crossed out.</p><div class="rrow"><span>Entry</span><b>${esc(p.method||"Payment")} · ${money(p.amount)}</b></div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn bad" data-act="pyvoidgo" data-id="${p.id}">Delete</button></div></div>`)};
ACT.pyvoidgo=async el=>{el.disabled=true;try{setBundle(await api("payment_del",{id:el.dataset.id}));closeModal();renderOpp();toast("Entry deleted. It stays in the history, crossed out.")}catch(e){el.disabled=false;fail(e)}};
/* a payment copied from Smart Moving that is wrong here (e.g. a duplicate): an admin deletes it from the CRM's copy; it stays hidden after later copies */
ACT.smpaydel=el=>{PMENU=null;const p=(SMX().payments||[]).find(x=>x.id===el.dataset.id);if(!p)return;
  modal(`<div class="rfm"><h2>Delete this entry?</h2><p class="sml">This removes the entry copied from Smart Moving from the CRM, so the contract and balance stop counting it. No money moves, and Smart Moving itself is not changed.</p><div class="rrow"><span>Entry</span><b>${esc(p.method||"Payment")} · ${money(p.amount)}</b></div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn bad" data-act="smpaydelgo" data-id="${esc(p.id)}">Delete entry</button></div></div>`)};
ACT.smpaydelgo=async el=>{el.disabled=true;try{await restCall("crm_sm_pay_del",{p_quote:Number(P.opp.quote_number),p_pay:el.dataset.id},true);const X=SMX();X.payments=(X.payments||[]).filter(x=>x.id!==el.dataset.id);closeModal();renderOpp();toast("Entry deleted")}catch(e){el.disabled=false;fail(e)}};
ACT.pyrefund=el=>{PMENU=null;const p=(P.payments||[]).find(x=>x.id===el.dataset.id);if(!p)return;const ci=PCARD[p.id]||{},max=Math.round((num(p.amount)-rfdOf(p,ci)-(window.payAdjusted?window.payAdjusted(p,P.payments||[]):0))*100)/100,
   kd=String(ci.kind||"").toLowerCase(),card=ci.brand||ci.last4?`${cap(ci.brand||"Card")}${ci.last4?" •••• "+ci.last4:""}`:kd&&kd!=="card"?cap(kd.replace(/_/g," ")):"The way the customer paid";
  modal(`<div class="rfm"><h2>Refund payment</h2>
   <div class="rrow"><span>Customer</span><b>${esc(P.opp.customer_name||"")}</b></div>
   <div class="rrow"><span>Job</span><b>#${esc(String(P.opp.quote_number||""))}</b></div>
   <div class="rrow"><span>Payment</span><b>${money(p.amount)} · ${esc(sdate(p.paid_at))}</b></div>
   <div class="rrow"><span>Refund to</span><b>${esc(card)}</b></div>
   <div class="opts"><label><input type="radio" name="rf_k" value="full" checked data-chg="pyrfk"> Full refund (${money(max)})</label><label><input type="radio" name="rf_k" value="part" data-chg="pyrfk"> Partial refund</label></div>
   <label id="rf_amt_w" style="display:none">Amount to refund (up to ${money(max)})<input id="rf_amt" type="number" step="0.01" min="0.01" max="${max}" value="${max}"></label>
   <label>Reason<input id="rf_why" maxlength="200" placeholder="For the record"></label>
   <p class="sml muted" style="margin:10px 0 0">The money goes back the way the customer paid, through Stripe. It can't be undone, and Stripe keeps its fee.</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn bad" id="rf_go" data-act="pyrefundgo" data-id="${p.id}" data-max="${max}">Refund ${money(max)}</button></div></div>`)};
CHG.pyrfk=()=>{const part=(document.querySelector('input[name=rf_k]:checked')||{}).value==="part",w=document.getElementById("rf_amt_w"),b=document.getElementById("rf_go");w.style.display=part?"":"none";if(!part)document.getElementById("rf_amt").value=b.dataset.max;b.dataset.sure="";b.textContent="Refund "+money(Number(document.getElementById("rf_amt").value)||0)};
document.addEventListener("input",e=>{if(e.target&&e.target.id==="rf_amt"){const b=document.getElementById("rf_go");if(b){b.dataset.sure="";b.textContent="Refund "+money(Number(e.target.value)||0)}}});
ACT.pyrefundgo=el=>{const a=Math.round(Number(document.getElementById("rf_amt").value)*100)/100,max=Number(el.dataset.max);if(!(a>0))return toast("Enter the amount",true);if(a>max)return toast("The refund can't be more than "+money(max),true);
  const p=(P.payments||[]).find(x=>x.id===el.dataset.id);
  modal(`<div class="rfm"><h2>Confirm refund</h2><p style="font-size:15px;margin:8px 0 14px">Refund <b>${money(a)}</b> to <b>${esc(P.opp.customer_name||"the customer")}</b>?</p>
   <div class="rrow"><span>From payment</span><b>${money(p?p.amount:0)} · ${esc(p?sdate(p.paid_at):"")}</b></div>
   <p class="sml muted" style="margin:10px 0 0">This sends the money back the way the customer paid, right now. It can't be undone.</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn bad" data-act="pyrefundok" data-id="${esc(el.dataset.id)}" data-amt="${a}" data-why="${esc((document.getElementById("rf_why")||{}).value||"")}">Confirm refund</button></div></div>`)};
ACT.pyrefundok=async el=>{if(el.disabled)return;el.disabled=true;el.textContent="Refunding…";const a=Number(el.dataset.amt);
  try{const r=await restCall("crm_pay",{action:"refund_card",p:{id:el.dataset.id,amount:a,reason:el.dataset.why||""}},true);delete PCARD[el.dataset.id];PASK.delete(el.dataset.id);if(r&&r.bundle)setBundle(r.bundle);closeModal();renderOpp();toast("Refunded "+money(a)+" to "+(P.opp.customer_name||"the customer"))}catch(e){el.disabled=false;el.textContent="Confirm refund";fail(e)}};

/* ======================= DOCUMENTS ======================= */
const docIco=`<svg class="ico" viewBox="0 0 26 32"><path d="M3 1h13l7 7v22a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1z" fill="#eef1f4" stroke="#c3c9d1"/><path d="M16 1v7h7" fill="none" stroke="#c3c9d1"/><path d="M7 15h12M7 19h12M7 23h8" stroke="#c3c9d1"/></svg>`;
function docRow(d){const st=d.status,cls=st==="Completed"?"ok":st==="Signature Requested"?"req":"";
  const title=d.path?`<a class="t" data-act="sxfileopen" data-b="sm-takeout" data-p="${esc(d.path)}" title="Open the signed copy">${esc(d.title)}</a>`:`<span class="t">${esc(d.title)}</span>`;
  return `<div class="dr">${docIco}<div style="flex:1;min-width:0">${title}${d.updated?`<small>Last updated ${esc(dateOf(d.updated))}</small>`:""}${st?`<span class="st ${cls}">${esc(st)}</span>`:""}${d.requestSentAt&&st!=="Completed"?`<small>Signature request sent ${esc(dateOf(d.requestSentAt))}</small>`:""}</div></div>`}
function docsDrawer(){const D=SMX().docs;let h="";
  if(D&&(D.opp||[]).length+(D.jobs||[]).reduce((n,j)=>n+(j.docs||[]).length,0)){
    if((D.opp||[]).length)h+=`<div class="sec">Opportunity</div>${D.opp.map(docRow).join("")}`;
    (D.jobs||[]).forEach(j=>{if((j.docs||[]).length)h+=`<div class="sec">Job ${esc(j.number||"")}</div>${j.docs.map(docRow).join("")}`});
    h+=`<p class="note">Copied from Smart Moving${SMX().synced_at?" "+esc(fts(SMX().synced_at)):""}. Signed documents open as the PDF signed in Smart Moving. To send or re-send a signature request, use Smart Moving.</p>`}
  else h+=`<p class="note">No Smart Moving documents copied for this job yet.</p>`;
  const crm=crmDocsHtml();
  return `<div id="smxdoc"><div class="bg" data-act="smxdocclose"></div><div class="pn"><div class="ph">Documents<a data-act="smxdocclose" aria-label="Close">×</a></div><div class="bd">${h}${crm?`<div class="crm">${crm}</div>`:""}</div></div></div>`}
/* CRM documents in Smart Moving's drawer style: icon, title, status badge, ⋮ menu */
let DKM=null;
function crmDocsHtml(){
  if(typeof window.crmDocsData!=="function")return typeof docsCard==="function"?`<div class="sec">CRM documents</div>${docsCard()}`:"";
  const D=window.crmDocsData(),q=P.opp.quote_number;
  const word=r=>r.state==="g"?(r.job?"Completed":"Accepted"):r.state==="y"?"Signed":(r.job?"Not Started":"Pending Acceptance");
  const menu=(k,items)=>`<div class="dk"><button class="kb" data-act="smxdkm" data-k="${esc(k)}" aria-label="Document options">⋮</button>${DKM===k?`<div class="dkm">${items.filter(Boolean).join("")}</div>`:""}</div>`;
  const row=r=>`<div class="dr">${docIco}<div style="flex:1;min-width:0"><a class="t" data-act="smxdkgo" data-a="sxdoc" data-k="${esc(r.id)}">${esc(r.title)}</a>${r.by?`<small>Signed by ${esc(r.by)}</small>`:""}<span class="st ${r.state==="g"?"ok":r.state==="y"?"req":""}">${esc(word(r))}</span></div>
    ${menu(r.id,[`<div data-act="smxdkgo" data-a="sxdoc" data-k="${esc(r.id)}">View document</div>`,
      r.job&&r.state!=="g"?`<div data-act="smxdkgo" data-a="docsign" data-doc="${esc(r.id)}">Sign in person</div>`:"",
      r.job&&r.state!=="g"&&D.link?`<div data-act="smxdkgo" data-a="doclink" data-doc="${esc(r.id)}">Copy customer link</div>`:"",
      r.sig?`<div data-act="smxdkgo" data-a="docview" data-sig="${esc(r.sig)}">View signed copy</div>`:r.signedOpp?`<div data-act="smxdkgo" data-a="signedview">View signed copy</div>`:"",
      r.sig&&D.adm?`<div data-act="smxdkgo" data-a="docunsign" data-sig="${esc(r.sig)}" style="color:#c5221f">Clear signature</div>`:""])}</div>`;
  const opp=D.rows.filter(r=>!r.job),job=D.rows.filter(r=>r.job);
  const other=D.extra.map(d=>`<div class="dr">${docIco}<div style="flex:1;min-width:0"><a class="t" data-act="smxdkgo" data-a="sxdoc" data-k="${esc(d[0])}">${esc(d[1])}</a><span class="st">Auto-generated</span></div>${menu("x:"+d[0],[`<div data-act="smxdkgo" data-a="sxdoc" data-k="${esc(d[0])}">View document</div>`])}</div>`).join("");
  return `<div class="sec" style="display:flex;align-items:baseline;gap:8px">CRM documents<span class="sml" style="font-weight:400;color:rgba(0,0,0,.5)" title="Only the documents set to apply to this kind of job are listed (Settings → Document Library → Applies To).">${esc(D.typ)} job</span></div>
   ${opp.length?`<div class="sub">Opportunity</div>${opp.map(row).join("")}`:""}${job.length?`<div class="sub">Job ${esc(q)}-1</div>${job.map(row).join("")}`:""}
   ${!D.rows.length?`<p class="note">No document is set to apply to this kind of job (Settings → Document Library → Applies To).</p>`:""}
   ${other?`<div class="sub">Other documents</div>${other}`:""}`}
ACT.smxdkm=el=>{const k=el.dataset.k;DKM=DKM===k?null:k;ACT.smxdocopen()};
document.addEventListener("click",e=>{if(DKM!=null&&document.getElementById("smxdoc")&&!e.target.closest("#smxdoc .dk")&&!e.target.closest("[data-act=smxdkgo]")){DKM=null;ACT.smxdocopen()}});
/* run the document action, then close the menu (the drawer stays open unless the action opens a pop-up) */
ACT.smxdkgo=(el,e)=>{const a=el.dataset.a,f=ACT[a];DKM=null;if(a!=="sxdoc"&&a!=="doclink")ACT.smxdocclose();else ACT.smxdocopen();if(typeof f==="function")f(el,e)};
ACT.smxdocopen=()=>{const old=document.getElementById("smxdoc");if(old)old.remove();document.body.insertAdjacentHTML("beforeend",docsDrawer())};
ACT.smxdocclose=(el,e)=>{const d=document.getElementById("smxdoc");if(d)d.remove()};
document.addEventListener("keydown",e=>{if(e.key==="Escape"){const d=document.getElementById("smxdoc");if(d)d.remove()}});
/* side card on the estimate page: Smart Moving's documents at a glance */
window.smxDocsCard=function(){const D=SMX().docs,all=((D&&D.all)||[]).map(d=>Object.assign({},d,{title:String(d.title||"").replace(/\s*\((migrated|imported)\)\s*$/i,"")}))
    /* Smart Moving's list does not know what was signed here: the CRM's own signatures win */
    .map(d=>{if(d.status==="Completed"||d.status==="Accepted")return Object.assign({},d,{status:"Completed"});const n=d.title.toLowerCase(),o=P.opp,G=P.signatures||[];
      /* a signature request sent from the CRM */
      const rq=Object.keys((o.extra||{}).sig_req||{}).find(k=>/contract|lading/.test(n)?/contract$/.test(k):/change order/.test(n)?/^change-order/.test(k):/release/.test(n)?/^release/.test(k):false);if(rq)d=Object.assign({},d,{status:"Signature Requested"});
      if(/estimate/.test(n)&&!/waiver/.test(n)&&typeof window.estSignInfo==="function"){const x=window.estSignInfo();if(x[0]==="g")return Object.assign({},d,{status:"Completed",act:o.signed_at?["signedview",""]:null});const k=!o.signed_at&&typeof window.contractSigned==="function"?window.contractSigned():null;if(k&&k.same)return Object.assign({},d,{status:"Contract Signed",act:["docview",k.id]});return d}
      const g=G.find(z=>/contract|lading/.test(n)?/contract$/.test(z.doc_id):/change order/.test(n)?/^change-order/.test(z.doc_id):/release/.test(n)?/^release/.test(z.doc_id):false);
      if(g)return Object.assign({},d,{status:"Completed",act:["docview",g.id]});
      const cs=/contract|lading/.test(n)&&typeof window.crmContractState==="function"?window.crmContractState(P):null;return cs?Object.assign({},d,{status:cs.word}):d});
  /* one list and one summary that counts the same rows; the CRM's own documents are in the Open drawer */
  const MAX=8,shown=all.slice(0,MAX),sg=all.filter(d=>d.status==="Completed").length,req=all.filter(d=>d.status==="Signature Requested").length;
  const crmh=typeof docsCard==="function"?docsCard():"",ct=(crmh.match(/class="pill /g)||[]).length,cs=(crmh.match(/class="pill g"/g)||[]).length;
  const col=st=>st==="Completed"||st==="Contract Signed"?"#1e7a37":st==="Signature Requested"?"#b4501e":"rgba(0,0,0,.5)";const bgc=st=>st==="Completed"||st==="Contract Signed"?"#e6f4ea":st==="Signature Requested"?"#fdf0e6":"#f1f3f5";
  return `<div class="card" style="min-width:0;overflow:hidden"><div style="display:flex;justify-content:space-between;align-items:center;cursor:pointer" data-act="smxdocopen"><h3 class="ct" style="margin:0;display:flex;gap:6px;align-items:center">${ic("doc")} Documents</h3><span class="lnk" style="color:#306eba">Open ›</span></div>
   ${all.length?`<div style="margin-top:8px;display:grid;gap:6px;min-width:0">${shown.map(d=>`<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;font-size:13px;min-width:0"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(d.title)}">${d.path?`<a href="#" data-act="sxfileopen" data-b="sm-takeout" data-p="${esc(d.path)}">${esc(d.title)}</a>`:d.act?`<a href="#" data-act="${d.act[0]}" data-sig="${esc(d.act[1])}" title="Open the signed copy">${esc(d.title)}</a>`:esc(d.title)}</span><span style="white-space:nowrap;font-size:11px;font-weight:500;line-height:1;padding:3px 6px;border-radius:4px;background:${bgc(d.status)};color:${col(d.status)}">${esc(d.status==="Completed"?"✓ Signed":d.status==="Signature Requested"?"Sent, not signed":d.status||"Not Started")}</span></div>`).join("")}${all.length>MAX?`<div class="sml mut">and ${all.length-MAX} more</div>`:""}</div>
     <div class="sml mut" style="margin-top:8px">${sg} of ${all.length} signed${req?` · ${req} waiting for signature`:""}</div>`
    :`<div class="sml mut" style="margin-top:6px">${ct?`${cs} of ${ct} signed`:"No documents yet"} · <a href="#" data-act="smxdocopen">open</a></div>`}</div>`};

/* ======================= ACCOUNTING TAB ======================= */
let AJOB=0;
const prevAcc=window.tabAccounting;
function legsLine(){const L=((P.opp.extra||{}).legs||{}).legs;if(!L)return "";const s=(...x)=>({min:x.reduce((t,l)=>t+num(l.min),0),mi:r2(x.reduce((t,l)=>t+num(l.mi),0))});
  const f=(t,l)=>`<span style="white-space:nowrap;font-size:12px"><b style="font-weight:600;margin-right:4px">${t}</b>${hmin(l.min)} / ${l.mi}mi</span>`;
  return `<div style="display:flex;gap:18px;flex-wrap:wrap">${f("RT",s(L[0],L[1],L[2]))}${f("O → O",L[0])}${f("O → D",L[1])}${f("D → O",L[2])}${f("Travel",s(L[0],L[2]))}</div>`}
function accOpp(){const o=P.opp,A=SMX().acc,T=(A&&A.totals)||{},smPaid=window.smPays(SMX(),P.payments).filter(p=>!p.voided).reduce((t,p)=>t+num(p.amount)-num(p.refunded),0),
  crmPaid=(P.payments||[]).filter(p=>!(window.payIsCardTip&&window.payIsCardTip(p))).reduce((t,p)=>t+num(p.amount),0),paid=r2(smPaid+crmPaid),gt=num(T.actGrand??T.estGrand),disc=(T.discounts||[]).reduce((t,d)=>t+num(d.amount),0);
  return `<div class="card ot"><div class="hdx" style="margin-bottom:4px"><h3 style="font-weight:500">${ic("dollar")} Opportunity Total</h3><span class="sp"></span><a href="#" class="sml" data-act="smxaccest" style="color:#306eba">View Estimated</a></div>
   <div class="l"><span>Subtotal</span><span>${cash(T.actSubtotal??T.estSubtotal)}</span></div>
   <div class="l" style="display:block"><div style="display:flex;justify-content:space-between"><span>Discounts</span><span>${disc?"-"+money(disc):""}</span></div>${(T.discounts||[]).map(d=>`<div class="sml muted">${esc(d.name)} ${money(d.amount)}</div>`).join("")}</div>
   <div class="l"><span>Subtotal (Less Discounts)</span><span>${cash(T.actLessDisc??T.estLessDisc)}</span></div>
   ${num(T.nte)?`<div class="l"><span>Not-to-Exceed</span><span>${money(T.nte)}</span></div>`:""}
   ${num(T.actTax)?`<div class="l"><span>Sales Tax</span><span>${money(T.actTax)}</span></div>`:""}${num(T.ccFees)?`<div class="l"><span>Card Fees</span><span>${money(T.ccFees)}</span></div>`:""}
   <div class="l"><span>Grand Total</span><span>${cash(gt)}</span></div>
   <div class="l blue"><span>Payments</span><span>${money(paid)}</span></div>
   <div class="l" style="border:0"><span>Balance Due</span><span style="${gt-paid>0.005?"color:var(--bad);font-weight:600":""}">${gt-paid>0.005?money(r2(gt-paid)):"--"}</span></div></div>`}
function accInfo(){const o=P.opp,ex=o.extra||{},est=(typeof EST!=="undefined"&&EST)||{};
  const row=(k,v)=>v?`<span>${k}</span><span>${esc(v)}</span>`:"";
  const tName=(()=>{try{const ts=(SET.tariffs&&SET.tariffs.list)||[];const t=ts.find(x=>x.id===est.tariff_id);return t?t.name:(SET.tariff||{}).name||""}catch(_){return ""}})();
  return `<div class="card"><h3 class="ct" style="margin:0 0 10px;font-size:16px;font-weight:500;display:flex;gap:6px;align-items:center">${ic("flag")} Information</h3>
   <div class="kvr">${row("Quote",String(o.quote_number||""))}${row("Binding Type",((o.estimate||{}).method==="hourly"?"Hourly":ex.sm_is_binding===false?"Non-Binding":ex.binding_type||"Binding"))}${row("Branch",ex.branch||o.branch||"")}${row("Tariff",tName)}${row("Type",o.move_type)}${row("Sales",o.sales_rep)}${row("Estimator",ex.estimator||"Unassigned")}${row("Move Coordinator",ex.move_coordinator||"Unassigned")}${row("Source",o.source)}${row("Signed at",ex.signed_at?fts(ex.signed_at):"")}${row("Lead Status",ex.lead_status||o.lead_status||"")}</div>
   <div class="links"><a data-act="sxinvoice">${I.print}Send Invoice</a><a data-act="otab" data-t="sales">${I.act}Activity</a><a data-act="smxdocopen">${I.doc}Docs</a></div></div>`}
function accWeights(){const W=(SMX().acc||{}).weight;if(!W)return "";const v=W.manualVolume||W.volume,w=W.actualWeight||W.manualWeight||W.weight;
  return `<div class="card"><h3 class="ct" style="margin:0 0 8px;font-size:16px;font-weight:500">Weights</h3><div class="sml muted" style="margin-bottom:8px">${esc(String(W.mode||"").replace(/([a-z])([A-Z])/g,"$1 $2"))||"Manual Entry"}</div>
   <div style="display:flex;gap:40px"><div><div style="font-size:19px">${v?Math.round(v)+" cuft":"--"}</div><div class="sml muted">Volume</div></div><div><div style="font-size:19px">${w?Math.round(w)+" lbs":"--"}</div><div class="sml muted">Weight</div></div></div></div>`}
function jobBlock(j){const t=j.time,ch=j.charges||[],tot=ch.reduce((s,c)=>s+num(c.total),0)+num(j.tip);
  const ov=(k,a)=>`<div><div class="lbl">${k}</div><b>${I.truck}${a&&a.t!=null?a.t:"--"} ${I.user}${a&&a.c!=null?a.c:"--"}</b></div>`;
  const acts=t?[...(t.activity||[]).map(a=>({d:a.desc,at:a.at,by:a.by})),t.start?{d:"Started",at:t.start}:null,t.end?{d:"Ended",at:t.end}:null].filter(Boolean).sort((a,b)=>String(a.at).localeCompare(String(b.at))):[];
  /* keep each step once (Started/Ended may also come as activity rows) */
  const seen={};const steps=acts.filter(a=>{const k=a.d.toLowerCase();if(seen[k])return false;seen[k]=1;return true});
  return `
  <div class="card"><div class="hdx"><h3>Job Overview</h3><span class="sp"></span>${j.finalized?'<span class="chipok">Closed out in Smart Moving</span>':j.inProgress?'<span class="chipg">In progress</span>':'<span class="chipg">Not closed out</span>'}</div>
   <div class="ov"><div><div class="lbl">Schedule</div><b>${I.cal}${esc(dateOf(j.date))}</b></div>${ov("Estimated",j.est)}${ov("Dispatched",j.disp)}${ov("Invoiced",j.act)}</div></div>
  ${t?`<div class="card"><div class="hdx"><h3>Job Time</h3><span class="sp"></span><b style="font-weight:500">${hmin(t.billable)}</b></div>
   <table class="at"><thead><tr><th>Times</th><th>Description</th><th class="r">Estimated</th><th class="r">Actual</th></tr></thead><tbody>
    <tr><td>Labor Time</td><td>${t.start?esc(dateOf(t.start))+" @ "+esc(timeOf(t.start))+" - "+esc(timeOf(t.end)):""}</td><td class="r">${hmin(t.estLabor)}</td><td class="r">${hmin(t.actLabor)}</td></tr>
    ${t.incDD||t.estDD||t.actDD?`<tr><td>Double Drive Time</td><td></td><td class="r">${hmin(t.estDD)}</td><td class="r">${hmin(t.actDD)}</td></tr>`:""}
    ${t.incTravel||t.estTravel||t.actTravel?`<tr><td>Travel Time</td><td></td><td class="r">${hmin(t.estTravel)}</td><td class="r">${hmin(t.actTravel)}</td></tr>`:""}
    ${(t.deductions||[]).map(d=>`<tr><td>Deduction</td><td>${esc(d.desc||"")}</td><td></td><td class="r">-${hmin(d.min)}</td></tr>`).join("")}
    <tr class="sum"><td colspan="3">Billable Hours</td><td class="r">${hmin(t.billable)}</td></tr></tbody></table>
   ${steps.length?`<table class="at"><thead><tr><th>Crew Activity</th><th></th><th class="r">Time</th></tr></thead><tbody>${steps.map(a=>`<tr><td>${esc(a.d)}</td><td class="muted sml">${esc(a.by||"")}</td><td class="r">${esc(timeOf(a.at))}</td></tr>`).join("")}</tbody></table>`:""}</div>`:""}
  <div class="card"><div class="hdx"><h3>Charge Summary</h3><span class="sp"></span><b style="font-weight:500">${money(tot)}</b></div>
   <table class="at"><thead><tr><th>Charges</th><th class="r">Estimated</th><th class="r">Subtotal</th><th class="r">Discount</th><th class="r">Total</th></tr></thead><tbody>
    ${ch.map(c=>`<tr><td class="nm" title="${esc(c.desc||"")}">${esc(c.name)}${c.desc?`<div class="sml muted" style="color:rgba(0,0,0,.55)">${esc(c.desc)}</div>`:""}</td><td class="r">${cash(c.est)}</td><td class="r">${cash(c.sub)}</td><td class="r">${c.disc?"-"+money(c.disc):"--"}</td><td class="r">${cash(c.total)}${c.tax?' <span class="sml muted" title="Taxable">T</span>':""}</td></tr>`).join("")}
    <tr><td>Tips</td><td></td><td></td><td></td><td class="r">${money(num(j.tip))}</td></tr>
    <tr class="sum"><td>Total</td><td class="r">${cash(j.estSubtotal)}</td><td></td><td></td><td class="r">${money(tot)}</td></tr></tbody></table></div>
  <div class="card"><div class="hdx"><h3>Crew Payroll Summary</h3><span class="sp"></span><b style="font-weight:500">${cash(j.crewWages)}</b></div>${j.crewOut?'<div class="warnline">Crew wages are out of date in Smart Moving.</div>':""}
   ${(j.crew||[]).length?`<table class="at"><thead><tr><th>Crew</th><th>Role</th><th>Clock in / out</th><th class="r">Wages</th></tr></thead><tbody>${j.crew.map(m=>`<tr><td>${esc(m.name)}</td><td>${esc(m.role||"")}</td><td class="sml">${(m.clock||[]).map(c=>esc(timeOf(c.in))+" - "+esc(timeOf(c.out))).join("<br>")}</td><td class="r">${cash(m.wages)}</td></tr>`).join("")}</tbody></table>`:'<p class="sml muted">No crew on this job yet.</p>'}</div>
  <div class="card"><div class="hdx"><h3>Sales Payroll Summary</h3><span class="sp"></span><b style="font-weight:500">${cash(j.salesWages)}</b></div>${j.salesOut?'<div class="warnline">Sales wages are out of date in Smart Moving.</div>':""}
   ${(j.sales||[]).length?`<table class="at"><tbody>${j.sales.map(m=>`<tr><td>${esc(m.name)}</td><td class="r">${cash(m.wages)}</td></tr>`).join("")}</tbody></table>`:""}</div>
  <div class="card"><div class="hdx"><h3>Truck Summary</h3></div><p style="margin:8px 0 0">${(j.trucks||[]).length?j.trucks.map(esc).join(", "):'<span class="muted sml">No truck assigned yet.</span>'}</p></div>
  ${legsLine()?`<div class="card"><div class="hdx" style="margin-bottom:8px"><h3>Stops</h3></div>${legsLine()}</div>`:""}`}
window.tabAccounting=function(){
  const A=SMX().acc;
  if(!A||!(A.jobs||[]).length){if(typeof prevAcc==="function")return prevAcc();return}
  const o=P.opp;if(AJOB>=A.jobs.length)AJOB=0;const j=A.jobs[AJOB];
  $("#obody").innerHTML=`<div class="smx smx2"><div class="col">
    <div class="hdx"><h2 class="t">Accounting - #${o.quote_number}</h2><span class="sp"></span><span class="sml muted" title="Copied from Smart Moving">Smart Moving copy ${SMX().synced_at?esc(fts(SMX().synced_at)):""}</span></div>
    <div class="card jobtabs" style="padding:0;display:flex">${A.jobs.map((x,i)=>`<a class="jt ${i===AJOB?"on":""}" data-act="smxajob" data-i="${i}" style="padding:12px 16px;min-width:150px;background:${i===AJOB?"#f6f8fa":"#fff"};border-bottom:2px solid ${i===AJOB?"#306eba":"transparent"};cursor:pointer;display:block"><b style="display:block;font-size:14px;font-weight:500;color:#111">${esc(String(x.type||"Moving").replace(/([a-z])([A-Z])/g,"$1 $2"))}</b><span style="font-size:12px;color:rgba(0,0,0,.64);display:flex;justify-content:space-between;gap:14px"><span>${esc(dateOf(x.date))}</span><span>${esc(x.number||"")}</span></span></a>`).join("")}</div>
    ${jobBlock(j)}
    ${typeof prevAcc==="function"?`<div class="card"><div class="hdx"><h3>CRM final bill</h3><span class="sp"></span><a href="#" class="sml" data-act="smxacccrm" style="color:#306eba">Open the CRM accounting page</a></div><p class="sml muted" style="margin:6px 0 0">The numbers above come from Smart Moving. The CRM's own final bill and payroll preview are on the CRM accounting page.</p></div>`:""}
   </div><div class="col">${accInfo()}${accOpp()}${typeof window.payCard==="function"?window.payCard():""}${accWeights()}</div></div>`};
ACT.smxajob=el=>{AJOB=+el.dataset.i||0;window.tabAccounting()};
ACT.smxacccrm=()=>{if(typeof prevAcc==="function")prevAcc()};
ACT.smxaccest=()=>{ST.otab="estimate";renderOpp()};
if(!ACT.otab)ACT.otab=el=>{ST.otab=el.dataset.t;renderOpp()};

/* re-draw an open lead now that this file is loaded */
if(typeof P!=="undefined"&&P&&(location.hash||"").slice(1)==="opp"&&typeof renderOpp==="function"){try{renderOpp()}catch(_){}}
})();
