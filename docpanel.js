/* ============ Documents and Customer Payments side panels laid out like Smart Moving's.
   Presentation layer only (owned by the "sm" channel thread bu055l). It reuses the CRM's own actions and data:
   - Documents: one list grouped "Opportunity" / "Job N-1", file icon, title, "Last updated", status badge, ⋮ menu,
     "Regenerate Documents" footer. Rows come from sales.js docsCard() (CRM templates + signatures) merged with the
     Smart Moving copy (P.smx.docs) by title. Menu items call the existing actions: docsign, doclink, docview,
     signedview, preview, sxdoc, docunsign, sxfileopen. Nothing here signs, sends or clears anything by itself.
   - Payments: "+ Payment" opens Take Payment / Pre-authorize Payment like SM; the panel shows Saved Payment Methods
     and Payment Options as cards; the form is split into step 1 (category, amount, receipt) and step 2 (the rest)
     with Back / Next. The CRM's own form fields and buttons (sales.js + payments.js) stay in the page untouched.
   Loads after smx.js, sales.js and payments.js. ============ */
(function(){
"use strict";
if(typeof ACT==="undefined"){console.warn("docpanel.js: main CRM script not found");return}

const css=document.createElement("style");
css.textContent=`
#smxdoc .dp-bg{position:absolute;inset:0;background:rgba(0,0,0,.45)}
#smxdoc .dp-pn{position:absolute;top:0;right:0;bottom:0;width:min(525px,100vw);background:#fff;display:flex;flex-direction:column;box-shadow:-4px 0 18px rgba(0,0,0,.25);color:rgba(0,0,0,.87);font-size:16px}
.dp-hd{background:#306eba;color:#fff;padding:16px 24px;display:flex;align-items:center;min-height:62px;box-sizing:border-box}
.dp-hd span{font-size:20px;font-weight:400;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dp-hd a{color:#fff;cursor:pointer;display:flex;text-decoration:none}.dp-hd a svg{width:26px;height:26px}
#smxdoc .dp-bd{flex:1;overflow:auto;padding:16px 24px}
#smxdoc .dp-sec{font-size:16px;font-weight:400;margin:0 0 8px}
#smxdoc .dp-sec~.dp-sec{margin-top:8px}
#smxdoc .dp-row{display:flex;align-items:center;padding:8px;cursor:pointer;border-radius:4px}
#smxdoc .dp-row:hover{background:#f6f8fa}
#smxdoc .dp-ico{width:38px;height:48px;flex:none;margin-right:16px}
#smxdoc .dp-tx{display:flex;flex-direction:column;min-width:0;flex:1}
#smxdoc .dp-tx h4{margin:0;font-size:16px;font-weight:400;line-height:1.2;color:rgba(0,0,0,.87)}
#smxdoc .dp-tx p{margin:0;font-size:12.8px;color:#5c5c5c;line-height:1.5}
#smxdoc .dp-tx .dp-bdg{display:flex;gap:4px;flex-wrap:wrap}
.dp-b{display:inline-block;font-size:12px;font-weight:500;line-height:12px;padding:3px 4.8px;border-radius:4px;background:#f6f8fa;color:#212529;white-space:nowrap}
.dp-b.ok{background:#65c87a;color:#fff}.dp-b.warn{background:#ffc107;color:#212529}
#smxdoc .dp-kb{margin-left:auto;padding:4px 6px;color:#306eba;cursor:pointer;display:flex;border-radius:50%}
#smxdoc .dp-kb:hover{background:#e1efff}#smxdoc .dp-kb svg{width:22px;height:22px}
#smxdoc .dp-ft{padding:12px 24px;display:flex;justify-content:center;border-top:1px solid #eef1f4}
.dp-btn{background:#306eba;color:#fff;border:0;border-radius:3px;font-size:16px;font-weight:500;padding:9px 12px;cursor:pointer;line-height:24px}
.dp-btn:hover{background:#285c9c}.dp-btn[disabled]{opacity:.55;cursor:default}
.dp-lnk{background:none;border:0;color:#306eba;font-size:16px;padding:9px 12px;cursor:pointer}
#dp_menu{position:fixed;z-index:90;background:#fff;border-radius:4px;box-shadow:0 2px 12px rgba(0,0,0,.25);padding:6px 0;min-width:190px}
#dp_menu button{display:block;width:100%;text-align:left;background:none;border:0;padding:8px 16px;font-size:14px;color:#306eba;cursor:pointer;white-space:nowrap}
#dp_menu button:hover{background:#f6f8fa}#dp_menu button.bad{color:#d9534f}
/* Customer Payments panel */
#sxpanel .dp-pp{font-size:16px;color:rgba(0,0,0,.87);background:#fff}
#sxpanel>div:nth-child(2){width:min(525px,100vw)!important;background:#fff!important;color:rgba(0,0,0,.87)}
#sxpanel>div:nth-child(2)>div:first-child{background:#306eba!important;color:#fff!important;padding:16px 24px!important;font-size:20px!important;font-weight:400!important;align-items:center;min-height:62px;box-sizing:border-box}
#sxpanel>div:nth-child(2)>div:first-child a{font-size:30px!important;font-weight:300}
.dp-pbody{padding:16px 24px;overflow:auto;flex:1}
.dp-lab{font-size:10px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:rgba(0,0,0,.64);margin:0 0 4px}
.dp-opt{display:flex;align-items:center;border:1.5px solid #e6e6e6;border-radius:9.6px;padding:16px;margin:8px 0;cursor:pointer;background:#fff}
.dp-opt:hover{border-color:#306eba}
.dp-opt .i{background:rgba(0,0,0,.05);padding:8px 16px;margin-right:16px;display:flex}.dp-opt .i svg{width:24px;height:24px}
.dp-opt b{font-weight:500;flex:1}.dp-opt .ar{font-size:20px;color:rgba(0,0,0,.7)}
.dp-hr{border:0;border-top:1px solid #e6e6e6;margin:16px 0}
.dp-note{font-size:13px;color:rgba(0,0,0,.55);margin:6px 0}
#sxpanel .dp-form{padding:16px 24px!important;display:grid;gap:14px!important;align-content:start}
#sxpanel .dp-form label{font-size:13px;font-weight:500;color:rgba(0,0,0,.87)}
#sxpanel .dp-form input:not([type=checkbox]),#sxpanel .dp-form select{font-size:16px}
.dp-amt{display:flex;margin-top:4px}.dp-amt i{font-style:normal;background:#e9ecef;border:1px solid #ced4da;border-right:0;border-radius:3px 0 0 3px;padding:0 12px;display:flex;align-items:center;color:rgba(0,0,0,.7)}
.dp-amt input{border-radius:0 3px 3px 0!important;margin:0!important;flex:1}
#sxpanel .dp-rc{background:#f0f0f0;border:1px solid #ccc;border-radius:3px;padding:10px 12px;display:flex!important;align-items:center;justify-content:space-between;gap:10px;font-size:13px;font-weight:500;flex-direction:row-reverse}
#sxpanel .dp-rc input{width:18px;height:18px;flex:none;margin:0}
.dp-sum{font-size:14px;color:rgba(0,0,0,.7);background:#f6f8fa;border-radius:4px;padding:10px 12px}
#sxpanel .dp-foot{padding:12px 24px!important;border-top:1px solid #e6e6e6;display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
#sxpanel .dp-foot .btn.link,#sxpanel .dp-foot [data-act=sxpay]{background:none;border:0;color:#306eba;box-shadow:none}
#sxpanel .dp-foot .btn.pri{background:#306eba;border-color:#306eba;color:#fff}
#dp_paymenu{position:fixed;z-index:65;background:#fff;border-radius:4px;box-shadow:0 2px 12px rgba(0,0,0,.25);padding:6px 0;min-width:190px}
#dp_paymenu button{display:block;width:100%;text-align:left;background:none;border:0;padding:8px 16px;font-size:14px;color:#306eba;cursor:pointer}
#dp_paymenu button:hover{background:#f6f8fa}
`;
document.head.appendChild(css);

const E=s=>typeof esc==="function"?esc(s):String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const svg=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const X=svg('<path d="M18 6 6 18M6 6l12 12"/>');
const KB=`<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>`;
const FILE=`<svg class="dp-ico" viewBox="0 0 38 48"><path d="M3 1h22l12 12v32a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2z" fill="#fff" stroke="#d9d9d9" stroke-width="2"/><path d="M25 1v12h12" fill="none" stroke="#d9d9d9" stroke-width="2"/><path d="M9 22h20M9 28h20M9 34h20M9 40h12" stroke="#e0e0e0" stroke-width="2"/></svg>`;
const ICC={card:svg('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>'),cash:svg('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>'),
  bank:svg('<path d="M3 21h18M3 10h18M5 6l7-3 7 3M4 10v11M20 10v11M8 14v3M12 14v3M16 14v3"/>'),zelle:svg('<path d="M6 7h12L6 17h12M12 4v3M12 17v3"/>'),check:svg('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 14h7M6 10h4M15 14h3"/>')};
const SMX=()=>(typeof P!=="undefined"&&P&&P.smx)||{};
const norm=s=>String(s||"").toLowerCase().replace(/\(.*?\)/g," ").replace(/[^a-z0-9]+/g," ").trim();
const kind=t=>{const n=String(t||"").toLowerCase();return /change order/.test(n)?"co":/estimate/.test(n)?"est":/bill of lading|contract/.test(n)?"con":/release/.test(n)?"rel":/invoice/.test(n)?"inv":/inventory/.test(n)?"invt":/compensation/.test(n)?"ffc":/delivery/.test(n)?"del":/card authori/.test(n)?"cauth":/payment authori/.test(n)?"pauth":""};
const dateOf=v=>{if(!v)return "";const d=new Date(v);return isNaN(d)?String(v):d.toLocaleDateString("en-US",{timeZone:"America/Los_Angeles"})};

/* ---------------- Documents ---------------- */
let ROWS=[];
function crmRows(){
  if(typeof window.docsCard!=="function")return [];
  let html="";try{html=window.docsCard()}catch(e){console.warn("docpanel docsCard",e);return []}
  const box=document.createElement("div");box.innerHTML=html;
  const docs=(typeof SET!=="undefined"&&Array.isArray(SET.docs))?SET.docs:[];
  return [...box.querySelectorAll(".line")].map(l=>{
    const b=l.querySelector("b"),pill=l.querySelector(".pill"),sm=l.querySelector("small");
    const title=(b?b.textContent:(l.querySelector("span")||l).childNodes[0].textContent||"").trim();
    const acts=[...l.querySelectorAll("button[data-act]")].map(x=>({act:x.dataset.act,data:{...x.dataset}}));
    const k=(acts.find(a=>a.act==="sxdoc")||{data:{}}).data.k;const def=docs.find(d=>d.id===k);
    const st=pill?(pill.classList.contains("g")?"signed":pill.classList.contains("y")?"changed":"none"):null;
    return {src:"crm",k,title,st,by:sm?sm.textContent.trim():"",acts,stage:def?def.stage:(pill?"opp":"extra")}
  }).filter(r=>r.title);
}
function model(){
  const D=SMX().docs||{},o=(typeof P!=="undefined"&&P&&P.opp)||{};
  const jobs=(D.jobs||[]).filter(j=>j&&j.number);const jobName=jobs[0]?jobs[0].number:(o.quote_number?o.quote_number+"-1":"1");
  const smOpp=(D.opp||[]).map(d=>({...d,_sec:"Opportunity"})),smJob=[];
  jobs.forEach(j=>(j.docs||[]).forEach(d=>smJob.push({...d,_sec:"Job "+j.number})));
  const sm=[...smOpp,...smJob];const used=new Set(),kinds=new Set();
  const rows=[];
  crmRows().forEach(r=>{const kr=kind(r.title);
    const m=sm.find(s=>!used.has(s)&&norm(s.title)===norm(r.title))||(kr?sm.find(s=>!used.has(s)&&kind(s.title)===kr):null);
    if(m){used.add(m);kinds.add(kr)}
    else if(kr&&r.st!=="signed"&&r.st!=="changed"&&sm.some(s=>kind(s.title)===kr))return;/* Smart Moving already lists this kind of document for the job */
    const sec=m?m._sec:(r.stage==="job"||r.stage==="extra")?"Job "+jobName:"Opportunity";
    rows.push({...r,title:m?m.title:r.title,sm:m||null,sec})});
  sm.filter(s=>!used.has(s)).forEach(s=>rows.push({src:"sm",title:s.title,sm:s,sec:s._sec,acts:[]}));
  return rows;
}
const AUTO=/^(CardAuthorizationAgreement|PaymentAuthorizationTerms)$/;
const TRANK={Estimate:1,Contract:2,Addendum:3,Invoice:4,CardAuthorizationAgreement:5,PaymentAuthorizationTerms:6};
const rank=(r,i)=>r.sm?((TRANK[r.sm.type]||3.5)*1e14+(Date.parse(r.sm.created)||0)/1e4):(r.stage==="extra"?9e14:8e14)+i;
function badges(r){
  const s=r.sm;
  if(r.st==="signed")return `<span class="dp-b ok">Completed</span>`;
  if(s&&AUTO.test(s.type||""))return `<span class="dp-b ok">Accepted</span><span class="dp-b">Auto-generated</span>`;
  const smDone=s&&(s.status==="Completed"||s.status==="Accepted");
  if(smDone)return `<span class="dp-b ok">${E(s.status)}</span>`;
  if(r.st==="changed")return `<span class="dp-b warn">Needs New Signature</span>`;
  if(s&&s.status)return `<span class="dp-b">${E(s.status)}</span>`;
  if(r.st==="none")return `<span class="dp-b">Not Started</span>`;
  if(r.stage==="extra")return `<span class="dp-b">Auto-generated</span>`;
  return "";
}
function sub(r){
  if(r.st==="signed"&&r.by)return r.by;
  const s=r.sm;
  if(s&&s.updated)return "Last updated "+dateOf(s.updated);
  if(s&&s.requestSentAt&&s.status!=="Completed")return "Signature request sent "+dateOf(s.requestSentAt);
  return "";
}
function menuItems(r){
  const a=n=>r.acts.find(x=>x.act===n);const it=[];
  const signed=r.st==="signed"||!!(r.sm&&(r.sm.status==="Completed"||r.sm.status==="Accepted"));
  if(a("docview"))it.push(["View Signed Copy","docview",a("docview").data]);
  if(a("signedview"))it.push(["View Signed Copy","signedview",{}]);
  if(r.sm&&r.sm.path)it.push(["Open Smart Moving Signed PDF","sxfileopen",{b:"sm-takeout",p:r.sm.path}]);
  if(!signed&&a("docsign"))it.push(["Sign in Person","docsign",a("docsign").data]);
  if(!signed&&r.stage!=="job"&&r.st&&typeof ACT.preview==="function")it.push(["Sign in Person","preview",{}]);
  if(!signed&&a("doclink"))it.push([r.sm&&r.sm.status==="Signature Requested"?"Copy Signature Link Again":"Copy Signature Link","doclink",a("doclink").data]);
  if(!signed&&!a("doclink")&&r.stage!=="job"&&r.st&&typeof portalLink==="function"&&portalLink())it.push(["Copy Signature Link","dpcopyest",{}]);
  if(a("sxdoc"))it.push(["Open Document","sxdoc",a("sxdoc").data]);
  if(a("docunsign"))it.push(["Reset Document","dpreset",a("docunsign").data,"bad"]);
  return it;
}
function primary(r){/* what a click on the row opens, like SM opening the document */
  const a=n=>r.acts.find(x=>x.act===n);
  if(r.st==="signed"){if(a("docview"))return ["docview",a("docview").data];if(a("signedview"))return ["signedview",{}]}
  if(r.sm&&r.sm.path&&(!a("sxdoc")||r.sm.status==="Completed"||r.sm.status==="Accepted"))return ["sxfileopen",{b:"sm-takeout",p:r.sm.path}];
  if(a("sxdoc"))return ["sxdoc",a("sxdoc").data];
  if(r.sm&&r.sm.path)return ["sxfileopen",{b:"sm-takeout",p:r.sm.path}];
  return null;
}
function drawer(){
  ROWS=model().map((r,i)=>({...r,_o:rank(r,i)})).sort((a,b)=>a._o-b._o);const secs=[];ROWS.forEach((r,i)=>{r.i=i;let s=secs.find(x=>x.n===r.sec);if(!s){s={n:r.sec,rows:[]};secs.push(s)}s.rows.push(r)});
  secs.sort((a,b)=>(a.n==="Opportunity"?0:1)-(b.n==="Opportunity"?0:1));
  const row=r=>{const m=menuItems(r),p=primary(r);
    return `<div class="dp-row" ${p?`data-act="dpopen" data-i="${r.i}"`:'style="cursor:default"'}>${FILE}<div class="dp-tx"><h4>${E(r.title)}</h4>${sub(r)?`<p>${E(sub(r))}</p>`:""}<div class="dp-bdg">${badges(r)}</div></div>
     ${m.length?`<a class="dp-kb" data-act="dpkb" data-i="${r.i}" aria-label="More">${KB}</a>`:""}</div>`};
  const body=secs.map(s=>`<h4 class="dp-sec">${E(s.n)}</h4>${s.rows.map(row).join("")}`).join("")||'<p class="dp-note">No documents for this job yet.</p>';
  return `<div id="smxdoc"><div class="dp-bg" data-act="smxdocclose"></div><div class="dp-pn"><div class="dp-hd"><span>Documents</span><a data-act="smxdocclose" aria-label="Close">${X}</a></div>
   <div class="dp-bd">${body}</div><div class="dp-ft"><button class="dp-btn" data-act="dpregen">Regenerate Documents</button></div></div></div>`;
}
function openDrawer(){const old=document.getElementById("smxdoc"),top=old&&old.querySelector(".dp-bd")?old.querySelector(".dp-bd").scrollTop:0;if(old)old.remove();
  document.body.insertAdjacentHTML("beforeend",drawer());const b=document.querySelector("#smxdoc .dp-bd");if(b)b.scrollTop=top}
const fire=(act,data)=>{const f=ACT[act];if(!f)return;const b=document.createElement("button");Object.entries(data||{}).forEach(([k,v])=>b.dataset[k]=v);return f(b)};
const closeMenu=()=>{const m=document.getElementById("dp_menu");if(m)m.remove()};
ACT.smxdocopen=()=>{closeMenu();openDrawer()};
ACT.smxdocclose=()=>{closeMenu();const d=document.getElementById("smxdoc");if(d)d.remove()};
ACT.dpopen=(el,e)=>{if(e&&e.target.closest(".dp-kb"))return;const r=ROWS[+el.dataset.i],p=r&&primary(r);if(p)fire(p[0],p[1])};
ACT.dpkb=(el,e)=>{if(e)e.stopPropagation();const r=ROWS[+el.dataset.i];if(!r)return;const open=document.getElementById("dp_menu");if(open&&open.dataset.i===el.dataset.i)return closeMenu();closeMenu();
  const its=menuItems(r);const m=document.createElement("div");m.id="dp_menu";m.dataset.i=el.dataset.i;
  m.innerHTML=its.map((x,j)=>`<button data-j="${j}" class="${x[3]||""}">${E(x[0])}</button>`).join("");document.body.appendChild(m);
  const b=el.getBoundingClientRect();m.style.top=Math.min(b.bottom+2,innerHeight-m.offsetHeight-8)+"px";m.style.left=Math.max(8,b.right-m.offsetWidth)+"px";
  m.addEventListener("click",ev=>{const t=ev.target.closest("button[data-j]");if(!t)return;ev.stopPropagation();const x=its[+t.dataset.j];closeMenu();fire(x[1],x[2])})};
document.addEventListener("click",e=>{if(!e.target.closest("#dp_menu,.dp-kb"))closeMenu()},true);
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMenu()});
ACT.dpcopyest=async()=>{const u=portalLink();try{await navigator.clipboard.writeText(u);toast("Link copied")}catch(_){modal(`<h2>Estimate link</h2><label>Send this link to the customer<input readonly value="${E(u)}" onfocus="this.select()"></label><div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`)}};
ACT.dpreset=el=>{const sig=el.dataset.sig;modal(`<h2>Reset document?</h2><p>This clears the customer's signature on this document in the CRM, so it has to be signed again. Smart Moving is not changed.</p>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn bad" data-act="dpresetgo" data-sig="${E(sig)}">Reset Document</button></div>`)};
ACT.dpresetgo=el=>{closeModal();fire("docunsign",{sig:el.dataset.sig})};
ACT.dpregen=async el=>{el.disabled=true;el.textContent="Regenerating…";
  try{if(typeof api==="function"&&typeof setBundle==="function"&&P&&P.opp){setBundle(await api("opp",{id:P.opp.id}));if(typeof renderOpp==="function")renderOpp()}openDrawer();toast("Documents regenerated from the current templates and estimate")}
  catch(e){el.disabled=false;el.textContent="Regenerate Documents";fail(e)}};
/* keep an open drawer current after signing, resetting or reloading the job */
if(typeof window.renderOpp==="function"){const prev=window.renderOpp;window.renderOpp=function(...a){const r=prev.apply(this,a);try{if(document.getElementById("smxdoc"))openDrawer()}catch(e){console.warn(e)}return r}}

/* ---------------- Payments ---------------- */
let CARDS=[],CARDS_FOR=null,MODEHOLD=false;
async function loadCards(){if(typeof P==="undefined"||!P||!P.opp||typeof restCall!=="function")return [];if(CARDS_FOR===P.opp.id)return CARDS;
  try{const d=await restCall("crm_pay",{action:"cards",p:{opp_id:P.opp.id}},true);CARDS=(d&&d.cards)||[];CARDS_FOR=P.opp.id}catch(e){console.warn("docpanel cards",e);CARDS=[]}return CARDS}
const cardTxt=c=>`${String(c.brand||"Card").replace(/^./,x=>x.toUpperCase())} ending in ${E(c.last4||"----")}`;
const shell=()=>{const p=document.getElementById("sxpanel");return p&&p.children[1]};
function setTitle(t){const s=shell();if(!s)return;const h=s.children[0],sp=h&&h.querySelector("span");if(sp)sp.textContent=t}
function optList(hold){
  const opts=hold?[["Credit Card","card"],["Debit Card","card"]]:[["Credit Card","card"],["Cash","cash"],["Debit Card","card"],["Zelle","zelle"],["Check","check"]];
  const saved=CARDS.length?`<div class="dp-lab">Saved Payment Methods</div>${CARDS.map(c=>`<div class="dp-opt" data-act="dpsaved" data-c="${E(c.id)}" data-h="${hold?1:""}"><span class="i">${ICC.card}</span><b>${cardTxt(c)}</b><span class="ar">→</span></div>`).join("")}<hr class="dp-hr">`:"";
  return `<div class="dp-pbody dp-pp">${saved}<div class="dp-lab">Payment Options</div>
   ${opts.map(o=>`<div class="dp-opt" data-act="${hold?"dpholdform":"sxpayform"}" data-m="${o[0]}"><span class="i">${ICC[o[1]]}</span><b>${o[0]}</b><span class="ar">→</span></div>`).join("")}</div>`;
}
function drawOptions(hold){const s=shell();if(!s)return;MODEHOLD=hold;setTitle(hold?"Pre-authorize Payment":"Customer Payments");
  [...s.children].slice(1).forEach(x=>x.remove());s.insertAdjacentHTML("beforeend",optList(hold));
  loadCards().then(()=>{const s2=shell();if(!s2||!s2.querySelector(".dp-pp")||MODEHOLD!==hold)return;[...s2.children].slice(1).forEach(x=>x.remove());s2.insertAdjacentHTML("beforeend",optList(hold))})}
const prevPay=ACT.sxpay;
ACT.sxpay=(...a)=>{MODEHOLD=false;const r=prevPay?prevPay(...a):undefined;drawOptions(false);return r};
ACT.dpprehold=()=>{closePayMenu();if(prevPay)prevPay();drawOptions(true)};
ACT.dpholdform=el=>{const f=ACT.pchold;if(typeof f!=="function")return ACT.sxpayform(el);MODEHOLD=true;f();const s=$("#pp_card");const h=$("#pp_hold");if(h)h.checked=true;decorate()};
ACT.dpsaved=el=>{const hold=!!el.dataset.h;MODEHOLD=hold;if(hold&&typeof ACT.pchold==="function")ACT.pchold();else{const b=document.createElement("div");b.dataset.m="Credit Card";ACT.sxpayform(b)}
  const pick=()=>{const s=$("#pp_card");if(!s)return false;if(![...s.options].some(o=>o.value===el.dataset.c)){const c=CARDS.find(x=>x.id===el.dataset.c);if(c)s.insertAdjacentHTML("beforeend",`<option value="${E(c.id)}">${cardTxt(c)} (on file)</option>`)}s.value=el.dataset.c;return true};
  pick();setTimeout(pick,400);setTimeout(pick,1500);decorate()};
/* "+ Payment" menu like SM: Take Payment / Pre-authorize Payment */
const closePayMenu=()=>{const m=document.getElementById("dp_paymenu");if(m)m.remove()};
ACT.dppaymenu=(el,e)=>{if(e)e.stopPropagation();if(document.getElementById("dp_paymenu"))return closePayMenu();
  const m=document.createElement("div");m.id="dp_paymenu";m.innerHTML=`<button data-act="dptake">Take Payment</button>${typeof ACT.pchold==="function"?'<button data-act="dpprehold">Pre-authorize Payment</button>':""}`;
  document.body.appendChild(m);const b=el.getBoundingClientRect();m.style.top=(b.bottom+4)+"px";m.style.left=Math.max(8,b.right-m.offsetWidth)+"px"};
ACT.dptake=()=>{closePayMenu();ACT.sxpay()};
document.addEventListener("click",e=>{if(!e.target.closest("#dp_paymenu,[data-act=dppaymenu]"))closePayMenu()},true);
if(typeof window.payCard==="function"){const prevCard=window.payCard;window.payCard=function(...a){const h=prevCard.apply(this,a);
  return typeof h==="string"?h.replace(/(<button[^>]*?)data-act="sxpay"([^>]*>)/,'$1data-act="dppaymenu"$2'):h}}

/* the payment form: step 1 (category, amount, receipt) then step 2 (the rest and the CRM's own save / charge buttons) */
function decorate(){
  const s=shell();if(!s)return;const amt=s.querySelector("#pp_amt");if(!amt||s.dataset.dp==="1")return;s.dataset.dp="1";
  const hold=!!(MODEHOLD||($("#pp_hold")&&$("#pp_hold").checked));setTitle(hold?"Pre-authorize Payment":"Customer Payments");
  const form=amt.closest("label")&&amt.closest("label").parentElement,foot=s.lastElementChild;if(!form||!foot||form===foot)return;
  form.classList.add("dp-form");foot.classList.add("dp-foot");
  const kindL=$("#pp_kind")&&$("#pp_kind").closest("label"),amtL=amt.closest("label"),rc=$("#pp_rcpt"),rcL=rc&&rc.closest("label");
  /* "$" in front of the amount, like SM */
  if(!amtL.querySelector(".dp-amt")){const w=document.createElement("div");w.className="dp-amt";w.innerHTML="<i>$</i>";amt.replaceWith(w);w.appendChild(amt);[...amtL.childNodes].forEach(n=>{if(n.nodeType===3&&/Amount/.test(n.textContent))n.textContent="Amount *"})}
  if(rcL){rcL.classList.add("dp-rc");/* SM names the customer only; the address stays in the tooltip */
    const em=rcL.querySelector("span.mut");if(em){rcL.title=em.textContent.replace(/[()]/g,"");em.style.display="none"}}
  if(hold)[...amtL.childNodes].forEach(n=>{if(n.nodeType===3&&/Amount/.test(n.textContent))n.textContent="Opportunity Amount *"});
  /* a pre-authorization in SM asks only for the amount */
  const step1=(hold?[amtL]:[kindL,amtL,rcL]).filter(Boolean);
  if(hold){[kindL,rcL].forEach(n=>{if(n)n.dataset.dphide="1"});if(rc)rc.checked=false}/* hidden, so no unseen receipt email goes out */
  const kids=[...form.children];const head=kids[0]&&!kids[0].querySelector("input,select")?kids[0]:null;if(head)head.style.display="none";
  const step2=kids.filter(k=>k!==head&&!step1.includes(k)&&!(k.dataset&&k.dataset.dphide));
  kids.forEach(k=>{if(k.dataset&&k.dataset.dphide)k.style.display="none"});
  /* keep SM's order: category, amount, receipt */
  step1.forEach(n=>form.appendChild(n));step2.forEach(n=>form.appendChild(n));
  const sum=document.createElement("div");sum.className="dp-sum";sum.style.display="none";form.insertBefore(sum,step2[0]||null);
  const btns=[...foot.children];const back1=btns.find(b=>b.dataset.act==="sxpay");
  const nav=document.createElement("div");nav.style.cssText="display:flex;gap:8px;justify-content:center;width:100%";
  nav.innerHTML=`<button class="dp-lnk" data-dpback1>Back</button><button class="dp-btn" data-dpnext>Next</button>`;foot.appendChild(nav);
  const back2=document.createElement("button");back2.className="dp-lnk";back2.dataset.dpback2="1";back2.textContent="Back";foot.insertBefore(back2,foot.firstChild);
  const nextB=nav.querySelector("[data-dpnext]");const okAmt=()=>Number(amt.value)>0;const syncNext=()=>{nextB.disabled=!okAmt()};amt.addEventListener("input",syncNext);syncNext();
  const show=st=>{const one=st===1;step1.forEach(n=>n.style.display=one?"":"none");step2.forEach(n=>n.style.display=one?"none":"");sum.style.display=one?"none":"";
    btns.forEach(b=>b.style.display=one||(hold&&b.dataset.act==="sxpaysave")?"none":"");if(back1)back1.style.display="none";back2.style.display=one?"none":"";nav.style.display=one?"flex":"none";
    if(!one){const k=$("#pp_kind");sum.textContent=hold?`Pre-authorize · $${(Number(amt.value)||0).toFixed(2)}`:`${k?k.options[k.selectedIndex].text:""} · $${(Number(amt.value)||0).toFixed(2)}${rc&&rc.checked&&!rc.disabled?" · receipt to the customer":""}`}};
  nav.querySelector("[data-dpback1]").onclick=e=>{e.preventDefault();if(MODEHOLD){drawOptions(true)}else ACT.sxpay()};
  back2.onclick=e=>{e.preventDefault();show(1)};
  nextB.onclick=e=>{e.preventDefault();if(!okAmt())return toast("Enter the amount",true);show(2)};
  show(1);
}
const mo=new MutationObserver(()=>{const s=shell();if(s&&s.querySelector("#pp_amt")&&s.dataset.dp!=="1")decorate();if(s&&!s.querySelector("#pp_amt"))s.dataset.dp=""});
mo.observe(document.body,{childList:true,subtree:true});
window.__docpanel=1;
})();
