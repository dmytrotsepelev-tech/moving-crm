/* docversions.js. Dec 29, 2026 (Daniel): "every time the client inputs anything, it saves this document in the documents ... document version 1, 2, and it's
   gonna say date and time." The Documents panel of a job lists every saved version under its document, and a version opens as the document was at that
   moment: its own page, prices, answers and signatures. The versions are written by the database after every change (migration 20261230050000,
   crm_private.doc_versions) and cannot be changed or deleted; this file reads them (RPC crm_doc_versions) and draws them with smdoc.js.
   Restore (crm_contract_restore, migration 20261230090000) puts a contract back to a version, signed or not finished.
   docpanel.js calls window.crmDocVersions(rows) when it draws the panel. */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
const E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const N=v=>Number(v)||0,M=n=>"$"+N(n).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const when=(t,s)=>new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",second:s?"2-digit":undefined});
const device=u=>{u=String(u||"");if(!u)return "";const a=u.match(/Android[^;)]*;\s*([^;)]+?)(?:\s+Build|[;)])/),d=/iPhone/.test(u)?"iPhone":/iPad/.test(u)?"iPad":/Android/.test(u)?(a&&a[1].length>1?a[1]:"Android phone"):/Windows/.test(u)?"Windows computer":/Macintosh/.test(u)?"Mac":"";
 const b=/Edg/.test(u)?"Edge":/OPR|Opera/.test(u)?"Opera":/SamsungBrowser/.test(u)?"Samsung browser":/Firefox|FxiOS/.test(u)?"Firefox":/Chrome|CriOS/.test(u)?"Chrome":/Safari/.test(u)?"Safari":"";return [d,b].filter(Boolean).join(", ")};
const by=v=>[v.who,device(v.ua)].filter(Boolean).join(", ");
const isCon=d=>/contract$/.test(d)&&d!=="storage-contract";
const css=document.createElement("style");css.textContent=`
#smxdoc .dv{margin:0 0 8px 72px;border-left:2px solid #d5dde6;padding:0 0 0 10px}
#smxdoc .dv a{color:#306eba;cursor:pointer;text-decoration:none}#smxdoc .dv a:hover b,#smxdoc .dv .dv-t:hover{text-decoration:underline}
#smxdoc .dv .dv-v{display:block;padding:6px 0;font-size:13px;line-height:1.4;color:#5c5c5c}#smxdoc .dv .dv-v b{font-weight:600;color:#306eba}#smxdoc .dv .dv-v span{display:block;color:#212529}
#smxdoc .dv .dv-r{float:right;margin:6px 4px 0 12px;font-size:13px;font-weight:600}#smxdoc .dv .dv-r:hover{text-decoration:underline}#smxdoc .dv-n{margin:0 0 2px 72px;font-size:12.8px;color:#5c5c5c}#smxdoc .dv .dv-t{display:inline-block;font-size:13px;padding:4px 0}`;document.head.appendChild(css);

/* ---------- the list ---------- */
let L={opp:"",at:0,v:[],err:0,busy:false};const OPEN=new Set();
const cur=()=>typeof P!=="undefined"&&P&&P.opp?P.opp.id:"";
async function load(){const id=cur();if(!id||L.busy)return;L.busy=true;
 try{const d=await restCall("crm_doc_versions",{p:{opp_id:id}},true),v=(d&&d.versions)||[],ch=L.opp!==id||(v[0]||{}).id!==(L.v[0]||{}).id||v.length!==L.v.length;
  L={opp:id,at:Date.now(),v,err:N(d&&d.errors),busy:false};if(ch&&cur()===id&&window.crmDocsRedraw)window.crmDocsRedraw()}
 catch(e){L.busy=false;L.at=Date.now();console.warn("docversions",e)}}
setInterval(()=>{if(!document.hidden&&document.getElementById("smxdoc")&&!document.getElementById("smdocv"))load()},30000);
const block=docs=>docs.map(d=>{const v=L.v.filter(x=>x.doc===d);if(!v.length)return "";const all=OPEN.has(d),n=isCon(d)?3:0,s=all?v:v.slice(0,n),word=v.length+(v.length===1?" version":" versions");
  return `<div class="dv">${s.map(x=>`${x.can&&x.id!==v[0].id?`<a class="dv-r" role="button" tabindex="0" data-act="dpverback" data-id="${E(x.id)}">Restore</a>`:""}<a class="dv-v" data-act="dpveropen" data-id="${E(x.id)}"><b>Version ${E(x.n)}</b> · ${E(when(x.at))} · ${E(by(x))}<span>${E(x.what)}</span></a>`).join("")}${v.length>n?`<a class="dv-t" data-act="dpvertog" data-doc="${E(d)}">${all?"Show fewer":n?"Show all "+word:"Show "+word}</a>`:""}</div>`}).join("");
/* rows = the documents on the panel: {k: document id, kind, sig: id of its signature}. Returns {row(i), rest}: the versions under row i, and those of documents that have no row */
window.crmDocVersions=rows=>{const id=cur();if(L.opp!==id||Date.now()-L.at>5000)load();if(L.opp!==id)return {row:()=>"",rest:""};
 const left=new Set(L.v.map(x=>x.doc)),got=rows.map(()=>[]),take=(i,d)=>{if(d&&left.has(d)){left.delete(d);got[i].push(d)}};
 rows.forEach((r,i)=>{const g=r.sig&&(P.signatures||[]).find(z=>z.id===r.sig);take(i,g&&g.doc_id);take(i,r.k)});
 rows.forEach((r,i)=>{if(r.kind==="est")take(i,"estimate");if(r.kind==="con")[...left].filter(isCon).forEach(d=>take(i,d))});
 const rest=[...left].map(d=>`<div class="dp-row" style="cursor:default"><div class="dp-tx"><h4>${E(L.v.find(x=>x.doc===d).title)}</h4></div></div>${block([d])}`).join("");
 return {row:i=>(got[i]||[]).map((d,k,A)=>(A.length>1&&k?`<div class="dv-n">${E(L.v.find(x=>x.doc===d).title)}</div>`:"")+block([d])).join(""),rest:(rest?`<h4 class="dp-sec">Other saved versions</h4>${rest}`:"")+(L.err?`<p class="dp-note">${L.err} change${L.err===1?" was":"s were"} not saved as a version because of an error. The signatures themselves are saved.</p>`:"")}};
ACT.dpvertog=el=>{const d=el.dataset.doc;if(!OPEN.delete(d))OPEN.add(d);if(window.crmDocsRedraw)window.crmDocsRedraw()};

/* ---------- back to an earlier version (RPC crm_contract_restore; the database checks who may do it and that the amount is the same to the cent) ---------- */
ACT.dpverback=el=>{const v=L.v.find(x=>String(x.id)===el.dataset.id);if(!v||L.opp!==cur())return;const all=L.v.filter(x=>x.doc===v.doc),now=all[0],fin=/^(signed|finished)$/,sg=fin.test(v.state);
 const old=document.getElementById("dvback");if(old)old.remove();const w=document.createElement("div");w.id="dvback";w.className="sw-dlg";
 w.innerHTML=`<div class="sw-box" role="dialog" aria-modal="true" aria-label="Restore a version"><h2>Restore version ${E(v.n)}?</h2><p>${E(v.title)}, ${E(when(v.at))}${v.total!=null?", <b>"+M(v.total)+"</b>":""}</p>
  <p>${sg?`The contract signed for ${M(v.total)} becomes the current one again, exactly as it was signed. The job's charges stay as they are now.`:`The contract goes back to how it was filled in at that moment. The job's charges, items and stairs go back with it${v.total!=null?", to "+M(v.total):""}.`}${fin.test(now.state)?" The contract that is signed now is switched off.":""}</p>
  <p class="mut">Nothing is lost: the contract as it is now stays saved as version ${E(now.n)}, and you can restore it the same way. Nothing is sent to the customer.</p>
  <label class="sw-f">Reason (optional, only the office sees it)<input id="dvb_r" autocomplete="off" maxlength="300"></label><div id="dvb_e" class="sw-err" role="alert"></div>
  <div class="sw-foot"><button type="button" class="btn sw-x" id="dvb_x">Cancel</button><button type="button" class="btn pri" id="dvb_go">Restore</button></div></div>`;
 document.body.appendChild(w);const q=k=>w.querySelector(k);q("#dvb_x").onclick=()=>w.remove();w.addEventListener("click",e=>{if(e.target===w)w.remove()});q("#dvb_r").focus();
 q("#dvb_go").onclick=async e=>{const b=e.currentTarget,id=L.opp;b.disabled=true;b.textContent="Restoring…";q("#dvb_e").textContent="";
  try{await restCall("crm_contract_restore",{p:{id:v.id,last:now.id,reason:q("#dvb_r").value.trim()}},true)}catch(x){q("#dvb_e").textContent=String(x&&x.message||x);b.disabled=false;b.textContent="Restore";return}
  w.remove();toast("Version "+v.n+" restored");L.at=0;
  try{const nb=await api("opp",{id});if(cur()===id){setBundle(nb);if(typeof renderOpp==="function")renderOpp()}}catch(x){console.warn("docversions",x)}
  await load();if(window.crmDocsRedraw)window.crmDocsRedraw()}};

/* ---------- one version, as it was ---------- */
const arr=v=>Array.isArray(v)?v:[];
function draw(v){const T=v.tpl||{},key=v.key,est=v.est||{},calc=est.calc||{lines:[],total:v.total},s=v.set||{},A=v.answers||{};if(!T.body||!window.smDocSheet)return null;
 const S=applySettings({company:s.company,tariff:s.tariff,services:s.services,valuation:s.valuation,docs:[{id:key,body:T.text||""}]},JSON.parse(JSON.stringify(DEF)));
 const o={...(v.opp||{}),estimate:{...est,calc},est_total:v.total,total:v.total},ctx=docContext(o,S,""),over={};if(!ctx.__hourly&&ctx.ExtraServicesList)over.ExtraServicesList=ctx.ExtraServicesList.html;
 return window.smDocSheet({key,body:T.body,text:T.text,saved:T.edited===true,opp:{...o,signed_total:o.last_signed_total},set:S,est,calc,valuation:s.valuation,paid:N(v.paid),over,tf:key==="ld-estimate"&&String(A.tf||"")==="1",hourly:key==="local-estimate",nb:/^nonbinding-/.test(key),
  sig:{img:v.sig||"",name:v.name||"",at:v.sig_at,inits:arr(A.inits),answers:A,boxes:arr(v.boxes),delivery:v.delivery||null,locked:true},cert:v.signed&&v.rendered?{rendered:v.rendered}:null})}
const STATE={started:["Not finished","#b26a00"],ready:["Customer pressed Finish","#b26a00"],signed:["SIGNED","#1e7a37"],finished:["FINISHED","#1e7a37"],cleared:["CLEARED","#b3261e"]};
ACT.dpveropen=async el=>{let v;try{v=await restCall("crm_doc_versions",{p:{id:el.dataset.id}},true)}catch(e){return toast(String(e&&e.message||e),true)}
 const title=v.title+" - Version "+v.n,note="Version "+v.n+" · "+when(v.at,true)+" · "+by(v)+(v.ip?" ("+v.ip+")":"")+" · "+v.what+". Shown as it was at that moment."+(v.signed&&v.now!=null&&v.total!=null&&Math.abs(N(v.now)-N(v.total))>=0.01?" Charges at that moment: "+M(v.now)+". The document is as signed, for "+M(v.total)+".":"");
 const mark=()=>{const b=document.querySelector("#smdocv .bar b");if(b)b.textContent=title;const s=document.querySelector("#smdocv .bar");if(s)s.title=note};
 /* the estimate signed on the job is still the same one: its signed copy, in the layout it was signed in */
 if(v.doc==="estimate"&&v.signed&&P.opp.signed_at&&new Date(P.opp.signed_at).getTime()===new Date(v.sig_at).getTime()){await ACT.signedview({dataset:{}});return mark()}
 let R=null;try{R=draw(v)}catch(e){console.warn("docversions draw",e)}
 if(R&&R.html){const st=STATE[v.state]||["",""];return window.smDocView({title,html:R.html,note,tpl:(v.tpl||{}).id,
   bar:`<span style="background:${st[1]};color:#fff;border-radius:4px;padding:3px 9px;font-weight:700;font-size:12px;white-space:nowrap">${E(st[0])}</span><span class="muted">#${E((v.opp||{}).quote_number||P.opp.quote_number)}</span><span class="sp"></span>`})}
 if(v.sig_id&&(P.signatures||[]).some(g=>g.id===v.sig_id)){await ACT.docview({dataset:{sig:v.sig_id}});return mark()}
 toast("This version could not be drawn. It is saved: "+v.what,true)};
})();
