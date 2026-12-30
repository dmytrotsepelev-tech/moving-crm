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
.dp-hd a{color:#fff;cursor:pointer;display:flex;text-decoration:none}.dp-hd a svg{width:28px;height:28px}
#smxdoc .dp-bd{flex:1;overflow:auto;padding:8px 25px 16px}
#smxdoc .dp-sec{font-size:16px;font-weight:400;margin:0 0 8px}
#smxdoc .dp-sec~.dp-sec{margin-top:8px}
#smxdoc .dp-row{display:flex;align-items:center;padding:8px;cursor:pointer;border-radius:4px}
#smxdoc .dp-ico{width:48px;height:48px;flex:none;margin-right:16px}
#smxdoc .dp-tx{display:flex;flex-direction:column;min-width:0;flex:1}
#smxdoc .dp-tx h4{margin:0;font-size:16px;font-weight:400;line-height:1.2;color:rgba(0,0,0,.87)}
#smxdoc .dp-tx p{margin:0;font-size:12.8px;color:#5c5c5c;line-height:1.5}
#smxdoc .dp-tx .dp-bdg{display:flex;gap:4px;flex-wrap:wrap}
.dp-b{display:inline-block;font-size:12px;font-weight:500;line-height:12px;padding:3px 4.8px;border-radius:4px;background:#f6f8fa;color:#212529;white-space:nowrap}
.dp-b.ok{background:#65c87a;color:#fff}.dp-b.warn{background:#ffc107;color:#212529}
#smxdoc .dp-kb{margin-left:auto;color:#306eba;cursor:pointer;display:flex;align-items:center;width:24px;height:36px;flex:none}
#smxdoc .dp-kb svg{width:24px;height:24px}
#smxdoc .dp-ft{padding:16px;display:flex;justify-content:center;gap:10px;flex-wrap:wrap;background:#f6f8fa}
.dp-btn{background:#306eba;color:#fff;border:1.5px solid #306eba;border-radius:3px;font-size:16px;font-weight:500;padding:9.12px 10.4px;cursor:pointer;line-height:24px}
.dp-btn:hover{background:#285c9c}.dp-btn[disabled]{opacity:.55;cursor:default}
.dp-lnk{background:none;border:1.5px solid transparent;color:#306eba;font-size:16px;font-weight:500;padding:9.12px 10.4px;cursor:pointer;line-height:24px}
#dp_menu,#dp_paymenu{position:fixed;z-index:90;background:#fff;border-radius:4.8px;box-shadow:0 2px 2px rgba(0,0,0,.2),0 0 0 1px rgba(0,0,0,.06);padding:0;width:250px}
#dp_menu button,#dp_paymenu button{display:block;width:100%;text-align:left;background:none;border:1.5px solid transparent;padding:9.12px 10.4px;font-size:14px;line-height:21px;color:#306eba;cursor:pointer;white-space:nowrap}
#dp_menu button:hover,#dp_paymenu button:hover{text-decoration:underline}
#dp_menu i,#dp_paymenu i{position:absolute;width:0;height:0;border:8px solid transparent}
#dp_menu i{right:-16px;border-left-color:#fff;filter:drop-shadow(1px 0 0 rgba(0,0,0,.08))}
#dp_paymenu{width:189px}#dp_paymenu i{top:-16px;border-bottom-color:#fff;filter:drop-shadow(0 -1px 0 rgba(0,0,0,.08))}
/* Customer Payments panel */
#sxpanel .dp-pp{font-size:16px;color:rgba(0,0,0,.87);background:#fff}
#sxpanel>div:nth-child(2){width:min(525px,100vw)!important;background:#fff!important;color:rgba(0,0,0,.87)}
#sxpanel>div:nth-child(2)>div:first-child{background:#306eba!important;color:#fff!important;padding:16px 24px!important;font-size:20px!important;font-weight:400!important;align-items:center;min-height:62px;box-sizing:border-box}
#sxpanel>div:nth-child(2)>div:first-child a{font-size:30px!important;font-weight:300}
.dp-pbody{padding:16px 24px;overflow:auto;flex:1}
.dp-lab{font-size:10px;font-weight:500;letter-spacing:1.6px;text-transform:uppercase;color:rgba(0,0,0,.64);margin:0;line-height:15px}
.dp-opt{display:flex;align-items:center;border:1.5px solid #e6e6e6;border-radius:9.6px;padding:16px;margin:8px 0;cursor:pointer;background:#fff}
.dp-opt:hover{border-color:#306eba}
.dp-opt .i{background:rgba(0,0,0,.05);padding:8px 16px;margin-right:16px;display:flex;align-items:center;height:52px;box-sizing:border-box}.dp-opt .i svg{width:24px;height:24px;fill:rgba(0,0,0,.87)}
.dp-opt b{font-weight:500;flex:1;line-height:24px}.dp-opt .ar{display:flex;color:#212529}.dp-opt .ar svg{width:16px;height:16px;fill:currentColor}
.dp-hr{border:0;border-top:1.5px solid rgba(17,17,17,.1);margin:16px 0 24px}
.dp-note{font-size:13px;color:rgba(0,0,0,.55);margin:6px 0}
#sxpanel .dp-form{padding:16px 25px!important;display:grid;gap:16px!important;align-content:start}
#sxpanel .dp-form>label{font-size:14px;font-weight:600;color:rgba(0,0,0,.64)}
#sxpanel .dp-form input:not([type=checkbox]),#sxpanel .dp-form select{font-size:16px;border:1.5px solid #999;border-radius:3px;min-height:47px;padding:8px 16px;box-sizing:border-box;margin-top:4px;color:rgba(0,0,0,.87);background:#fff;width:100%}
.dp-amt{display:flex;margin-top:4px;border:1.5px solid #999;border-radius:3px;overflow:hidden}.dp-amt i{font-style:normal;background:#e6e6e6;padding:6px 16px;display:flex;align-items:center;color:rgba(0,0,0,.64);font-size:16px;font-weight:400}
#sxpanel .dp-amt input{border:0!important;border-radius:0!important;margin:0!important;flex:1;min-height:44px!important}
#sxpanel .dp-rc{background:rgba(0,0,0,.05);border:1.5px solid #999;border-radius:3px;padding:11.2px;display:flex!important;align-items:center;justify-content:space-between;gap:10px;font-size:14px;font-weight:600;color:rgba(0,0,0,.64);flex-direction:row-reverse}
#sxpanel .dp-rc input{width:18px;height:18px;flex:none;margin:0}
.dp-sum{font-size:14px;color:rgba(0,0,0,.7);background:#f6f8fa;border-radius:4px;padding:10px 12px}
#sxpanel .dp-foot{padding:16px!important;border-top:1.5px solid #ccd7e3;background:#f6f8fa;display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.dp-rv{background:#f6f8fa;border-radius:9.6px;padding:16px}.dp-rvh{display:flex;justify-content:space-between;align-items:center}
.dp-rv .dp-lab{color:rgba(0,0,0,.87)}.dp-rv a{color:#306eba;cursor:pointer;font-size:16px}.dp-rva{font-size:20px;line-height:30px}
.dp-rvl{display:flex;justify-content:space-between;font-size:14px;color:rgba(0,0,0,.64);margin:8px 0 0}
#sxpanel .dp-foot .btn.link,#sxpanel .dp-foot [data-act=sxpay]{background:none;border:0;color:#306eba;box-shadow:none}
#sxpanel .dp-foot .btn.pri{background:#306eba;border-color:#306eba;color:#fff}
#sxpanel .dp-foot .btn{font-size:16px;font-weight:500;padding:9.12px 10.4px;border-radius:3px;line-height:24px;border-width:1.5px}
`;
document.head.appendChild(css);

const E=s=>typeof esc==="function"?esc(s):String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const svg=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
/* Material Symbols (outlined) shapes, the icon set Smart Moving uses: close, credit_card, local_atm, payments, east */
const MS=d=>`<svg viewBox="0 -960 960 960" fill="currentColor"><path d="${d}"/></svg>`;
const X=MS("m256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z");
const KB=`<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5.5" r="2.1"/><circle cx="12" cy="12" r="2.1"/><circle cx="12" cy="18.5" r="2.1"/></svg>`;
/* Smart Moving's file-text icon: a light grey page with a folded corner and text lines */
const FILE=`<svg class="dp-ico" viewBox="0 0 48 48"><path d="M8 2h22l12 12v30a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#e6e6e6"/><path d="M30 2v10a2 2 0 0 0 2 2h10z" fill="#fff" opacity=".65"/><path d="M13 22h22M13 28h22M13 34h22M13 40h14" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>`;
const ICC={card:MS("M880-720v480q0 33-23.5 56.5T800-160H160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720ZM160-640h640v-80H160v80Zm0 160v240h640v-240H160Zm0 240v-480 480Z"),
  cash:MS("M440-280h80v-40h40q17 0 28.5-11.5T600-360v-120q0-17-11.5-28.5T560-520H440v-40h160v-80h-80v-40h-80v40h-40q-17 0-28.5 11.5T360-600v120q0 17 11.5 28.5T400-440h120v40H360v80h80v40ZM160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-480H160v480Zm0 0v-480 480Z"),
  pay:MS("M560-440q-50 0-85-35t-35-85q0-50 35-85t85-35q50 0 85 35t35 85q0 50-35 85t-85 35ZM280-320q-33 0-56.5-23.5T200-400v-320q0-33 23.5-56.5T280-800h560q33 0 56.5 23.5T920-720v320q0 33-23.5 56.5T840-320H280Zm80-80h400q0-33 23.5-56.5T840-480v-160q-33 0-56.5-23.5T760-720H360q0 33-23.5 56.5T280-640v160q33 0 56.5 23.5T360-400Zm440 240H120q-33 0-56.5-23.5T40-240v-440h80v440h680v80ZM280-400v-320 320Z")};
const EAST=MS("m560-240-56-58 142-142H160v-80h486L504-662l56-58 240 240-240 240Z");
const SMX=()=>(typeof P!=="undefined"&&P&&P.smx)||{};
const norm=s=>String(s||"").toLowerCase().replace(/\(.*?\)/g," ").replace(/[^a-z0-9]+/g," ").trim();
const kind=t=>{const n=String(t||"").toLowerCase();return /bill of lading|contract/.test(n)?"con":/change order/.test(n)?"co":/estimate/.test(n)?"est":/release/.test(n)?"rel":/invoice/.test(n)?"inv":/inventory/.test(n)?"invt":/compensation/.test(n)?"ffc":/delivery/.test(n)?"del":/card authori/.test(n)?"cauth":/payment authori/.test(n)?"pauth":""};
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
    const st=pill?(pill.dataset.chg||pill.classList.contains("y")?"changed":pill.classList.contains("g")?"signed":"none"):null;const open=!!pill&&/open/i.test(pill.textContent),chg=!!pill&&!!pill.dataset.chg;
    return {src:"crm",k,title,st,open,by:sm?sm.textContent.trim():"",acts,stage:def?def.stage:(pill?"opp":"extra")}
  }).filter(r=>r.title);
}
const sigs=()=>((typeof P!=="undefined"&&P&&P.signatures)||[]).filter(g=>!g.voided);
const whenOf=v=>typeof fts==="function"?fts(v):dateOf(v);
/* a signed contract stays open until the office completes it (closed_at, see sales.js docclose) */
const isOpenSig=g=>"closed_at" in g&&!g.closed_at&&/-contract$/.test(g.doc_id||"");
const sigRow=g=>({st:"signed",open:isOpenSig(g),by:(g.signed_name||"")+" · "+whenOf(g.signed_at),stage:"job",acts:[{act:"docview",data:{sig:g.id}},...(isOpenSig(g)&&/^(admin|dispatcher|dispatch|office)$/i.test(BOOT.me.role)?[{act:"docclose",data:{sig:g.id,title:g.doc_title||"Contract"}}]:[]),...(BOOT.me.role==="admin"?[{act:"docunsign",data:{sig:g.id}}]:[])]});
function signedHere(title,seen){const k=kind(title),o=(P&&P.opp)||{};
  if(k==="est"&&!/waiver/i.test(title)&&o.signed_at&&typeof window.estSignInfo==="function"){const x=window.estSignInfo()[0];
    if(x!=="n")return {st:typeof window.estAdjust==="function"&&window.estAdjust()?"changed":"signed",by:(o.signed_name||"")+" · "+whenOf(o.signed_at),stage:"estimate",acts:[{act:"signedview",data:{}}]}}
  const g=k?sigs().find(z=>!seen.has(z.id)&&(k==="con"?/contract$/.test(z.doc_id):k==="co"?/^change-order/.test(z.doc_id):k==="rel"?/^release/.test(z.doc_id):kind(z.doc_title)===k)):null;
  if(g){seen.add(g.id);return sigRow(g)}return {}}
/* a past job of Smart Moving whose papers were never copied here: the CRM does not know if they were signed, so it does not say "Not Started" */
const noCopy=r=>{const o=(P&&P.opp)||{};return r.st==="none"&&!r.sm&&!!o.sm_opportunity_id&&/^(closed|completed)$/.test(o.status||"")&&!((SMX().docs||{}).all||[]).length&&!o.signed_at&&!sigs().length&&!(P.drafts||[]).length&&!num0(P.box_waiting)&&!((o.extra||{}).sig_req)};
const num0=v=>Number(v)||0;
/* a contract that is not signed: filled in, waiting for the office or cleared (finish.js). Never counted as signed */
const conOf=r=>r.wo||r.rec||kind(r.title)!=="con"||r.st==="signed"||r.st==="changed"||typeof window.crmContractState!=="function"?null:window.crmContractState(P,r.k);
/* the charges changed after the signature: one plain line under the signer; the document stays signed */
const adjOf=r=>{if(r.st!=="signed"&&r.st!=="changed")return "";if(kind(r.title)==="est"||r.acts.some(a=>a.act==="signedview"))return typeof window.estAdjust==="function"?window.estAdjust():"";
  const v=r.acts.find(a=>a.act==="docview"),g=v&&sigs().find(z=>z.id===v.data.sig);return g&&typeof window.signedAdjust==="function"&&/contract$|^change-order|change-order$/.test(g.doc_id||"")?window.signedAdjust(g.total):""};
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
    else if(r.st!=="signed"&&r.st!=="changed"&&sm.length&&!conOf(r))return;/* a job copied from Smart Moving shows Smart Moving's own document list; CRM documents not started that SM does not list stay off it */
    const sec=m?m._sec:(r.stage==="job"||r.stage==="extra")?"Job "+jobName:"Opportunity";
    rows.push({...r,title:m?m.title:r.title,sm:m||null,sec})});
  /* Smart Moving's copy does not know what was signed here, so a row the CRM's own list did not match still gets its real status */
  const seen=new Set(rows.flatMap(r=>r.acts.filter(x=>x.act==="docview").map(x=>x.data.sig)));
  sm.filter(s=>!used.has(s)).forEach(s=>rows.push({src:"sm",title:s.title,sm:s,sec:s._sec,acts:[],...signedHere(s.title,seen)}));
  /* anything else signed here (card terms, a contract of another job type) */
  sigs().filter(g=>!seen.has(g.id)&&!rows.some(r=>r.k===g.doc_id&&r.st)).forEach(g=>rows.push({src:"crm",title:g.doc_title||"Signed document",sec:/authori/.test(g.doc_id)?"Opportunity":"Job "+jobName,...sigRow(g)}));
  /* a page that states what the system's records show about a document (crm_doc_records). Not a signature */
  ((P&&P.doc_records)||[]).forEach(d=>rows.push({src:"rec",rec:d,title:d.title,sec:"Job "+jobName,acts:[{act:"docrecord",data:{id:d.id}}]}));
  /* SM lists the job's Work Order last, with no status and no menu */
  rows.push({src:"wo",title:"Work Order",sec:"Job "+jobName,acts:[{act:"sxdoc",data:{k:"workorder"}}],wo:true});
  return rows;
}
const AUTO=/^(CardAuthorizationAgreement|PaymentAuthorizationTerms)$/;
const TRANK={Estimate:1,Contract:2,Addendum:3,Invoice:4,CardAuthorizationAgreement:5,PaymentAuthorizationTerms:6};
const rank=(r,i)=>r.wo?99e14:r.rec?98e14+i:r.sm?((TRANK[r.sm.type]||3.5)*1e14+(Date.parse(r.sm.created)||0)/1e4):(r.stage==="extra"?9e14:8e14)+i;
/* a signed document shows a request only when the office asked again after the signature */
const later=(r,q)=>{if(!q||r.st!=="changed")return q;const v=r.acts.find(a=>a.act==="docview"),g=v&&sigs().find(z=>z.id===v.data.sig),t=g?g.signed_at:(P.opp||{}).signed_at;return t&&new Date(q.at)>new Date(t)?q:null};
/* a signature request that is out (payplus.js); not for signed documents or when signatures are off */
const reqOf=r=>!r.wo&&r.st&&r.st!=="signed"&&!(r.sm&&(r.sm.status==="Completed"||r.sm.status==="Accepted"))&&typeof window.sigReqOf==="function"&&(!r.k||sigOnFor(r.k))?later(r,window.sigReqOf(r.k,r.stage==="estimate"||r.stage==="opp")):null;
/* the estimate was never signed on its own, but the contract was, for the same total */
const conCovers=r=>{if(kind(r.title)!=="est"||/waiver/i.test(r.title)||r.st==="signed"||r.st==="changed"||(P.opp||{}).signed_at||typeof window.contractSigned!=="function")return null;const c=window.contractSigned();return c&&c.same?c:null};
function badges(r){
  const s=r.sm;if(r.wo)return "";if(r.rec)return `<span class="dp-b">Record</span>`;
  if(r.st==="signed"&&r.open)return `<span class="dp-b ok">Signed · Open</span>`;
  if(r.st==="signed")return `<span class="dp-b ok">Signed</span>`;
  if(r.st==="changed")return `<span class="dp-b ok">Signed</span>${reqOf(r)?`<span class="dp-b warn">Signature Requested</span>`:""}`;
  if(s&&AUTO.test(s.type||""))return `<span class="dp-b ok">Accepted</span><span class="dp-b">Auto-generated</span>`;
  const smDone=s&&(s.status==="Completed"||s.status==="Accepted");
  if(smDone)return `<span class="dp-b ok">${E(s.status)}</span>`;
  const cs=conOf(r);if(cs)return `<span class="dp-b ${cs.s==="cleared"?"":"warn"}">${E(cs.word)}</span>`;
  if(conCovers(r))return `<span class="dp-b ok">Contract Signed</span>`;
  if(reqOf(r))return `<span class="dp-b warn">Signature Requested</span>`;
  if(s&&s.status)return `<span class="dp-b">${E(s.status)}</span>`;
  if(noCopy(r))return `<span class="dp-b">Not Copied</span>`;
  if(r.st==="none")return `<span class="dp-b">Not Started</span>`;
  if(r.stage==="extra")return `<span class="dp-b">Auto-generated</span>`;
  return "";
}
function sub(r){
  if(r.rec)return r.rec.sub||"";
  if((r.st==="signed"||r.st==="changed")&&r.by)return r.by;
  const cs=conOf(r);if(cs)return cs.text;
  const s=r.sm,q=reqOf(r);
  const c=conCovers(r);if(c)return "Not signed separately. Contract signed "+dateOf(c.signed_at)+" for the same total"
  if(q)return "Signature request sent "+dateOf(q.at)+(q.n>1?" (sent "+q.n+" times)":"");
  if(s&&s.updated)return "Last updated "+dateOf(s.updated);
  if(s&&s.requestSentAt&&s.status!=="Completed")return "Signature request sent "+dateOf(s.requestSentAt);
  return "";
}
/* the ⋮ menu, as Smart Moving shows it: Completed → Reset Document; Not Started → Enable (or Disable) Signatures and
   Send Signature Request; accepted card terms, migrated invoices and the Work Order have no menu. Each item runs the CRM's
   own action (documents.js keeps the signature switch and the send screen; nothing is sent until Send is pressed there). */
const DOCJS=()=>typeof ACT.dcsign==="function"&&typeof ACT.dcsend==="function"&&typeof ACT.dcpanel==="function";
const docDef=r=>{const L=(typeof SET!=="undefined"&&Array.isArray(SET.docs))?SET.docs:[];return r.k?L.find(d=>d&&d.id===r.k&&d.active!==false&&d.body):null};
const sigOnFor=id=>{const m=(((typeof P!=="undefined"&&P&&P.opp&&P.opp.extra)||{}).doc_signing)||{};return m[id]!==undefined?!!m[id]:true};
function menuItems(r){
  const a=n=>r.acts.find(x=>x.act===n);const it=[];if(r.wo||r.rec)return it;
  const signed=r.st==="signed"||!!(r.sm&&(r.sm.status==="Completed"||r.sm.status==="Accepted"));
  if(signed&&r.st!=="changed"){if(r.open&&a("docclose"))it.push(["Complete Document","dpclose",a("docclose").data]);if(a("docreopen"))it.push(["Reopen Document","dpreopen",a("docreopen").data]);if(a("docunsign"))it.push(["Reset Document","dpreset",a("docunsign").data]);return it}
  if(r.st==="changed"&&a("signedview")&&a("sxdoc"))it.push(["Open Current Estimate","sxdoc",{...a("sxdoc").data,now:"1"}]);
  if(r.st==="changed"&&a("docunsign"))it.push(["Reset Document","dpreset",a("docunsign").data]);
  const d=docDef(r);
  if(d&&DOCJS()){const on=sigOnFor(d.id);it.push([on?"Disable Signatures":"Enable Signatures","dpsig",{id:d.id}]);it.push([on?(reqOf(r)?"Resend Signature Request":"Send Signature Request"):"Send Document","dpsend",{id:d.id}])}
  else if(r.st&&!r.k&&typeof portalLink==="function"&&portalLink())it.push(["Copy Signature Link","dpcopyest",{}]);
  if(conOf(r)&&ACT.conclear)it.push(["Status and Clear","conclear",{}]);
  if(r.st&&(!d||sigOnFor(d.id))){if(a("docsign"))it.push(["Sign in Person","docsign",a("docsign").data]);else if(r.stage!=="job"&&typeof ACT.preview==="function")it.push(["Sign in Person","preview",{}])}
  return it;
}
function primary(r){/* what a click on the row opens, like SM opening the document */
  const a=n=>r.acts.find(x=>x.act===n);if(r.rec)return ["docrecord",a("docrecord").data];
  if(r.st==="signed"){if(a("docview"))return ["docview",a("docview").data];if(a("signedview"))return ["signedview",r.k?{k:r.k}:{}]}
  /* signed, and the charges changed later: still the copy with the customer's signature; the current one is in the menu */
  if(r.st==="changed"&&a("signedview"))return ["signedview",r.k?{k:r.k}:{}];
  if(r.sm&&r.sm.path&&(!a("sxdoc")||r.sm.status==="Completed"||r.sm.status==="Accepted"))return ["sxfileopen",{b:"sm-takeout",p:r.sm.path}];
  if(a("sxdoc"))return ["sxdoc",a("sxdoc").data];
  if(r.sm&&r.sm.path)return ["sxfileopen",{b:"sm-takeout",p:r.sm.path}];
  return null;
}
function drawer(){
  ROWS=model().map((r,i)=>({...r,_o:rank(r,i)})).sort((a,b)=>a._o-b._o);const secs=[];ROWS.forEach((r,i)=>{r.i=i;let s=secs.find(x=>x.n===r.sec);if(!s){s={n:r.sec,rows:[]};secs.push(s)}s.rows.push(r)});
  secs.sort((a,b)=>(a.n==="Opportunity"?0:1)-(b.n==="Opportunity"?0:1));
  /* every saved version of the document under its row (docversions.js) */
  const DV=typeof window.crmDocVersions==="function"?window.crmDocVersions(ROWS.map(r=>({k:r.k,kind:r.wo||/waiver/i.test(r.title)?"":kind(r.title),sig:((r.acts.find(a=>a.act==="docview")||{}).data||{}).sig}))):{row:()=>"",rest:""};
  const row=r=>{const m=menuItems(r),p=primary(r);
    return `<div class="dp-row" ${p?`data-act="dpopen" data-i="${r.i}"`:'style="cursor:default"'}>${FILE}<div class="dp-tx"><h4>${E(r.title)}</h4>${sub(r)?`<p>${E(sub(r))}</p>`:""}${adjOf(r)?`<p>${E(adjOf(r))}</p>`:""}<div class="dp-bdg">${badges(r)}</div></div>
     ${m.length?`<a class="dp-kb" data-act="dpkb" data-i="${r.i}" aria-label="More">${KB}</a>`:""}</div>${DV.row(r.i)}`};
  const body=typeof window.crmDocsReady==="function"&&!window.crmDocsReady()?'<p class="dp-note">Loading documents…</p>':secs.map(s=>`<h4 class="dp-sec">${E(s.n)}</h4>${s.rows.map(row).join("")}`).join("")||'<p class="dp-note">No documents for this job yet.</p>';
  const nc=ROWS.some(noCopy)?'<p class="dp-note">This job was done in Smart Moving. Its signed papers were not copied to the CRM, so this list cannot show which ones were signed. The signed copies are in Smart Moving.</p>':"";
  return `<div id="smxdoc"><div class="dp-bg" data-act="smxdocclose"></div><div class="dp-pn"><div class="dp-hd"><span>Documents</span><a data-act="smxdocclose" aria-label="Close">${X}</a></div>
   <div class="dp-bd">${nc}${body}${DV.rest}</div><div class="dp-ft"><button class="dp-btn" data-act="dpregen">Regenerate Documents</button>${sigs().length||(P.opp||{}).signed_at?`<button class="dp-lnk" data-act="smproof">Signed Documents Packet</button>`:""}</div></div></div>`;
}
function openDrawer(){const old=document.getElementById("smxdoc"),top=old&&old.querySelector(".dp-bd")?old.querySelector(".dp-bd").scrollTop:0;if(old)old.remove();
  document.body.insertAdjacentHTML("beforeend",drawer());const b=document.querySelector("#smxdoc .dp-bd");if(b)b.scrollTop=top}
const fire=(act,data)=>{const f=ACT[act];if(!f)return;const b=document.createElement("button");Object.entries(data||{}).forEach(([k,v])=>b.dataset[k]=v);return f(b)};
const closeMenu=()=>{const m=document.getElementById("dp_menu");if(m)m.remove()};
/* the job is read again when the panel opens, and every half minute while it is open: a signature, a cleared contract or new final charges
   (also from another computer, or just saved in Accounting) show here and on the page behind it */
window.crmDocsRedraw=()=>{if(document.getElementById("smxdoc")&&!document.getElementById("dp_menu"))openDrawer()};
let FBUSY=false;
const sigOf=b=>JSON.stringify([b.signatures,b.drafts,b.box_waiting,b.contract_clears,(b.contract_now||{}).total,(b.contract_now||{}).src,(b.opp||{}).signed_at,((b.opp||{}).extra||{}).sig_req,((b.opp||{}).extra||{}).doc_signing]);
const typed=()=>{const a=document.activeElement;return !!(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))||!!document.querySelector("#modal.open")||[...document.querySelectorAll("#view textarea,#view input[type=text]")].some(x=>x.value!==x.defaultValue)||(typeof estTimer!=="undefined"&&!!estTimer)||(typeof estSaving!=="undefined"&&!!estSaving)};
async function fresh(){
  if(FBUSY||document.hidden||typeof P==="undefined"||!P||!P.opp||!document.getElementById("smxdoc"))return;FBUSY=true;const id=P.opp.id;
  try{const n=await api("opp",{id});if(!P||!P.opp||P.opp.id!==id||!n||!n.opp||n.opp.id!==id||!document.getElementById("smxdoc")||document.getElementById("dp_menu"))return;
    if(sigOf(n)===sigOf(P)||(typeof estTimer!=="undefined"&&estTimer)||(typeof estSaving!=="undefined"&&estSaving))return;
    if(n.est_rev&&n.est_rev!==EST_REV){P=n;loadEst();CALC=calcEstimate(EST,P.opp)}else setBundle(n);
    if(!typed()&&/^#opp/.test(location.hash))renderOpp();else openDrawer()}
  catch(_){}finally{FBUSY=false}}
setInterval(fresh,30000);
ACT.smxdocopen=()=>{closeMenu();openDrawer();fresh()};
ACT.smxdocclose=()=>{closeMenu();const d=document.getElementById("smxdoc");if(d)d.remove()};
ACT.dpopen=(el,e)=>{if(e&&e.target.closest(".dp-kb"))return;const r=ROWS[+el.dataset.i],p=r&&primary(r);if(p)fire(p[0],p[1])};
ACT.dpkb=(el,e)=>{if(e)e.stopPropagation();const r=ROWS[+el.dataset.i];if(!r)return;const open=document.getElementById("dp_menu");if(open&&open.dataset.i===el.dataset.i)return closeMenu();closeMenu();
  const its=menuItems(r);const m=document.createElement("div");m.id="dp_menu";m.dataset.i=el.dataset.i;
  m.innerHTML=its.map((x,j)=>`<button data-j="${j}">${E(x[0])}</button>`).join("")+"<i></i>";document.body.appendChild(m);
  /* like SM: the menu opens to the left of the ⋮, centred on it, with a small arrow pointing at it */
  const b=el.getBoundingClientRect(),cy=b.top+b.height/2,top=Math.max(8,Math.min(cy-m.offsetHeight/2,innerHeight-m.offsetHeight-8));
  m.style.top=top+"px";m.style.left=Math.max(8,b.left-m.offsetWidth-10)+"px";const ar=m.querySelector("i");ar.style.top=(cy-top-8)+"px";
  m.addEventListener("click",ev=>{const t=ev.target.closest("button[data-j]");if(!t)return;ev.stopPropagation();const x=its[+t.dataset.j];closeMenu();fire(x[1],x[2])})};
document.addEventListener("click",e=>{if(!e.target.closest("#dp_menu,.dp-kb"))closeMenu()},true);
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMenu()});
/* Enable / Disable Signatures and Send Signature Request use documents.js (the CRM's own switch and send screen) */
let FROMDP=false;
ACT.dpsig=async el=>{await ACT.dcsign(el);if(document.getElementById("smxdoc"))openDrawer()};
ACT.dpsend=el=>{ACT.smxdocclose();FROMDP=true;ACT.dcpanel();ACT.dcsend(el)};
["dcback","dcclose"].forEach(n=>{const f=ACT[n];if(typeof f!=="function")return;ACT[n]=(...x)=>{const r=f(...x);if(FROMDP&&(n==="dcclose"||n==="dcback")){if(n==="dcback"){const p=document.getElementById("dcpanel");if(p)p.classList.remove("open")}FROMDP=false;openDrawer()}return r}});
ACT.dpcopyest=async()=>{const u=portalLink();try{await navigator.clipboard.writeText(u);toast("Link copied")}catch(_){modal(`<h2>Estimate link</h2><label>Send this link to the customer<input readonly value="${E(u)}" onfocus="this.select()"></label><div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`)}};
ACT.dpreset=el=>{const sig=el.dataset.sig;modal(`<h2>Reset document?</h2><p>This clears the customer's signature on this document in the CRM, so it has to be signed again. Smart Moving is not changed.</p>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn bad" data-act="dpresetgo" data-sig="${E(sig)}">Reset Document</button></div>`)};
ACT.dpreopen=el=>{fire("docreopen",{sig:el.dataset.sig,title:el.dataset.title||""})};
ACT.dpclose=el=>{fire("docclose",{sig:el.dataset.sig,title:el.dataset.title||""})};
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
/* Payment Options come from Payment Settings (Settings → Accounting → Payment Settings, a copy of Smart Moving's):
   the enabled types that are on for the Web App, in their order. Pre-authorize offers the card types only. */
let PTYPES=null,PT_AT=0;
async function loadTypes(){if(PTYPES&&Date.now()-PT_AT<300000)return PTYPES;
  try{const ed=typeof SET!=="undefined"&&SET&&SET["smx:payment-settings"];let L=Array.isArray(ed)?ed:null;
    if(!L&&typeof restCall==="function"){const d=await restCall("crm_sm_settings",{keys:["page:payment-settings"]},true);const pg=d&&d["page:payment-settings"];L=pg&&pg.data&&pg.data["/settings/payment-settings"]}
    if(Array.isArray(L)&&L.length){PTYPES=L.filter(x=>x&&x.isActive&&x.webAppEnabled!==false&&x.paymentType!=="ECheck").sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0));PT_AT=Date.now()}}
  catch(e){console.warn("docpanel payment types",e)}return PTYPES}
function payOpts(hold){
  const L=PTYPES&&PTYPES.length?PTYPES:[{name:"Credit Card",paymentType:"CCGateway"},{name:"Cash",paymentType:"Cash"},{name:"Debit Card",rowKind:"DebitCard"}];
  return L.map(x=>{const n=x.name||"";
    if(x.paymentType==="CCGateway")return {l:n||"Credit Card",m:"Credit Card",i:"card",h:1,f:typeof feePct!=="function"?"":typeof feeIn==="function"&&feeIn()?"Fee already in charges":feePct()+"% Fee"};
    if(x.rowKind==="DebitCard")return {l:n||"Debit Card",m:"Debit Card",i:"card",h:1};
    if(x.paymentType==="CreditCard")return {l:n,m:n,i:"card"};
    if(x.paymentType==="Cash")return {l:n||"Cash",m:"Cash",i:"cash"};
    return {l:n,m:n,i:"pay"}}).filter(o=>o.l&&(!hold||o.h));
}
function optList(hold){
  const card=(act,data,ic,label)=>`<div class="dp-opt" data-act="${act}" ${data}><span class="i">${ICC[ic]}</span><b>${label}</b><span class="ar">${EAST}</span></div>`;
  const saved=CARDS.length?`<div class="dp-lab">Saved Payment Methods</div>${CARDS.map(c=>card("dpsaved",`data-c="${E(c.id)}" data-h="${hold?1:""}"`,"card",cardTxt(c))).join("")}<hr class="dp-hr">`:"";
  return `<div class="dp-pbody dp-pp">${saved}<div class="dp-lab">Payment Options</div>
   ${payOpts(hold).map(o=>card(hold?"dpholdform":"sxpayform",`data-m="${E(o.m)}"`,o.i,E(o.l)+(o.f?`<small>${E(o.f)}</small>`:""))).join("")}</div>`;
}
function drawOptions(hold){const s=shell();if(!s)return;MODEHOLD=hold;setTitle(hold?"Pre-authorize Payment":"Customer Payments");
  [...s.children].slice(1).forEach(x=>x.remove());s.insertAdjacentHTML("beforeend",optList(hold));
  Promise.all([loadCards(),loadTypes()]).then(()=>{const s2=shell();if(!s2||!s2.querySelector(".dp-pp")||MODEHOLD!==hold)return;[...s2.children].slice(1).forEach(x=>x.remove());s2.insertAdjacentHTML("beforeend",optList(hold))})}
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
  const m=document.createElement("div");m.id="dp_paymenu";m.innerHTML=`<button data-act="dptake">Take Payment</button>${typeof ACT.pchold==="function"?'<button data-act="dpprehold">Pre-authorize Payment</button>':""}${typeof ACT.pclink==="function"?'<button data-act="pclink" title="Link where the customer pays the balance by card">Pay Link</button>':""}<i></i>`;
  /* like SM: opens under "+ Payment", centred on it, with a small arrow */
  document.body.appendChild(m);const b=el.getBoundingClientRect(),cx=b.left+b.width/2,left=Math.max(8,Math.min(cx-m.offsetWidth/2,innerWidth-m.offsetWidth-8));
  const up=b.bottom+10+m.offsetHeight>innerHeight;m.className=up?"up":"";m.style.top=(up?b.top-m.offsetHeight-10:b.bottom+10)+"px";m.style.left=left+"px";m.querySelector("i").style.left=(cx-left-8)+"px"};
ACT.dptake=()=>{closePayMenu();ACT.sxpay()};
document.addEventListener("click",e=>{if(!e.target.closest("#dp_paymenu,[data-act=dppaymenu]"))closePayMenu()},true);document.addEventListener("scroll",()=>{closePayMenu();closeMenu()},true);addEventListener("hashchange",closePayMenu);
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
  /* SM step 1: category, amount, (date for cash and other non-card types), receipt */
  const isCard=!!($("#pp_card")||$("#pp_fee")),dateL=$("#pp_date")&&$("#pp_date").closest("label");
  const step1=(hold?[amtL]:[kindL,amtL,isCard?null:dateL,rcL]).filter(Boolean);
  if(hold){[kindL,rcL].forEach(n=>{if(n)n.dataset.dphide="1"});if(rc)rc.checked=false}/* hidden, so no unseen receipt email goes out */
  const kids=[...form.children];const head=kids[0]&&!kids[0].querySelector("input,select")?kids[0]:null;if(head)head.style.display="none";
  const step2=kids.filter(k=>k!==head&&!step1.includes(k)&&!(k.dataset&&k.dataset.dphide));
  kids.forEach(k=>{if(k.dataset&&k.dataset.dphide)k.style.display="none"});
  /* keep SM's order: category, amount, receipt */
  step1.forEach(n=>form.appendChild(n));step2.forEach(n=>form.appendChild(n));
  /* SM step 2 starts with a review: the category and amount (with Edit) and the payment details */
  const sum=document.createElement("div");sum.style.cssText="display:none;gap:16px";form.insertBefore(sum,step2[0]||null);
  const fmtD=v=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v||"");return m?`${m[2]}/${m[3]}/${m[1]}`:(v||"")};
  if(!isCard&&!hold){const sv=[...foot.children].find(b=>b.dataset.act==="sxpaysave"&&b.classList.contains("pri"));if(sv)sv.textContent="Pay Now"}
  const btns=[...foot.children];const back1=btns.find(b=>b.dataset.act==="sxpay");
  const nav=document.createElement("div");nav.style.cssText="display:flex;gap:8px;justify-content:center;width:100%";
  nav.innerHTML=`<button class="dp-lnk" data-dpback1>Back</button><button class="dp-btn" data-dpnext>Next</button>`;foot.appendChild(nav);
  const back2=document.createElement("button");back2.className="dp-lnk";back2.dataset.dpback2="1";back2.textContent="Back";foot.insertBefore(back2,foot.firstChild);
  const nextB=nav.querySelector("[data-dpnext]");const okAmt=()=>Number(amt.value)>0;let since=0;
  /* Save or Charge appears where Next was: the second half of a double click on Next must not press it */
  foot.addEventListener("click",e=>{const t=Date.now()-since;if((t<300||t<700&&e.detail>1)&&!e.target.closest("[data-dpnext]")){e.stopPropagation();e.preventDefault()}},true);
  amt.addEventListener("keydown",e=>{if(/^[eE+-]$/.test(e.key))e.preventDefault();else if(e.key==="Enter"){e.preventDefault();nextB.click()}});const syncNext=()=>{nextB.disabled=!okAmt()};amt.addEventListener("input",syncNext);syncNext();
  const show=st=>{const one=st===1;step1.forEach(n=>n.style.display=one?"":"none");step2.forEach(n=>n.style.display=one?"none":"");sum.style.display=one?"none":"";
    btns.forEach(b=>b.style.display=one||(hold&&b.dataset.act==="sxpaysave")?"none":"");if(back1)back1.style.display="none";back2.style.display=one?"none":"";nav.style.display=one?"flex":"none";
    if(!one){const k=$("#pp_kind"),cat=hold?"Opportunity Amount":(k?k.options[k.selectedIndex].text:"Payment"),d=$("#pp_date");
      sum.style.display="grid";
      sum.innerHTML=`<div class="dp-rv"><div class="dp-rvh"><span class="dp-lab">${E(cat)}</span><a data-dpedit>Edit</a></div><div class="dp-rva">$${(Number(amt.value)||0).toFixed(2)}</div></div>
       ${isCard?"":`<div class="dp-rv"><span class="dp-lab">Payment Details</span><div class="dp-rvl"><span>Date</span><span>${E(fmtD(d&&d.value))}</span></div>${rc&&rc.checked&&!rc.disabled?'<div class="dp-rvl"><span>Receipt</span><span>Email to the customer</span></div>':""}</div>`}`;
      const ed=sum.querySelector("[data-dpedit]");if(ed)ed.onclick=ev=>{ev.preventDefault();show(1)}}};
  nav.querySelector("[data-dpback1]").onclick=e=>{e.preventDefault();if(MODEHOLD){drawOptions(true)}else ACT.sxpay()};
  back2.onclick=e=>{e.preventDefault();show(1)};
  nextB.onclick=e=>{e.preventDefault();if(!okAmt())return toast("Enter the amount",true);if(!isCard&&!hold&&$("#pp_date")&&!$("#pp_date").value)return toast("Pick the payment date",true);since=Date.now();show(2)};
  show(1);
}
const mo=new MutationObserver(()=>{const s=shell();if(s&&s.querySelector("#pp_amt")&&s.dataset.dp!=="1")decorate();if(s&&!s.querySelector("#pp_amt"))s.dataset.dp=""});
mo.observe(document.body,{childList:true,subtree:true});
window.__docpanel=1;
})();
