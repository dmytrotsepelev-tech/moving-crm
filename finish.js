/* finish.js. Dec 29, 2026 (Daniel): "The contract is not signed until he clicks finish. So he can change the contract until he clicks finish."
   Customer page (contracts only): what is filled in is saved as "started, not finished" (crm_portal doc_save, never a signature), the page shows the
   job's amount as it is now, and the green Finish button after the terms signs for the total on the screen. If the office changed the amount in
   between, the page shows the new total first. A contract finished earlier shows "Updated final total" above the contract as signed.
   Office: the Contract line of the job says where the contract stands, and Clear voids a contract or one box signed by accident (crm_contract_clear).
   Loaded before portal.js; portal.js hands its renderPortal to cpFinishWrap. Hooks of the page: box.__cpState, __cpRestore, __cpSubmit, event cp:edit. */
(function(){
const num=v=>Number(v)||0,money=n=>"$"+num(n).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const isCon=id=>/contract$/.test(id||"")&&id!=="storage-contract";
const when=t=>t?new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}):"";
const css=()=>{if(document.getElementById("fin-css"))return;document.head.insertAdjacentHTML("beforeend",`<style id="fin-css">
#fin-total{margin:14px 0 4px;padding:14px;border:2px solid #1d6b3a;border-radius:10px;background:#f2faf4;text-align:center;font-family:Figtree,Arial,sans-serif;color:#111}
#fin-total small{display:block;font-size:14px;font-weight:600;color:#333;text-transform:uppercase;letter-spacing:.04em}
#fin-total b{display:block;font-size:40px;line-height:1.15;margin:2px 0 6px;color:#111}
#fin-total span{display:block;font-size:16px;line-height:1.35}#fin-total em{display:block;font-style:normal;font-size:13px;color:#555;margin-top:6px}
#fin-total .new{display:block;margin:0 0 8px;padding:8px;border-radius:8px;background:#fff4e5;color:#8a3b00;font-weight:700;font-size:15px}
#cp-sign.cp-con #g_sign{background:#1d6b3a;border-color:#1d6b3a;color:#fff;font-size:20px;min-height:58px}
.fin-upd{margin:12px auto;max-width:980px;padding:14px 16px;border:2px solid #b54708;border-radius:10px;background:#fff4e5;color:#111;font:16px/1.4 Figtree,Arial,sans-serif}
.fin-upd b{font-size:20px}@media print{.fin-upd{border:1px solid #000;background:#fff}}
</style>`)};

/* ---------- customer page ---------- */
window.cpFinishWrap=function(inner){
 const wrapped=function(box,d,opt){
  if(!(window.__estPortal&&d&&opt&&opt.doc&&isCon(opt.doc.id)&&!opt.inPerson))return inner(box,d,opt);
  try{return run(box,d,opt)}catch(e){console.warn("finish.js",e);return inner(box,d,opt)}};
 const call=(action,p)=>restCall("crm_portal",{token:window.__estPortal,action,p:p||{}},false);
 function run(box,d,opt,keep,msg){
  css();if(box.__fin){box.__fin.ac.abort();clearInterval(box.__fin.poll);clearTimeout(box.__fin.t)}
  const did=opt.doc.id,sg=(d.signatures||[]).find(g=>g.doc_id===did),cn=d.contract_now&&d.contract_now.total!=null?d.contract_now:null,E=d.estimate||{};
  const F=box.__fin={ac:new AbortController(),poll:0,t:0,busy:true,last:""};
  let shown=null,d2=d;
  if(sg){if(sg.calc)d2={...d,est_total:sg.total,total:sg.total,estimate:{...E,calc:sg.calc}}}
  else if(cn){shown=num(cn.total);d2={...d,est_total:shown,total:shown,estimate:{...E,calc:cn.calc||E.calc}}}
  else shown=d.est_total!=null?num(d.est_total):d.total!=null?num(d.total):null;
  const fresh=async m=>{const st=box.__cpState?box.__cpState():null,nd=await call("get");run(box,nd,opt,st,m)};
  const opt2={...opt,sign:async p=>{
   let t=null;try{if(cn)t=await call("doc_total",{doc:did})}catch(_){}
   if(t&&t.total!=null&&shown!=null&&Math.abs(num(t.total)-shown)>=0.01){await fresh(num(t.total));throw new Error("The total was updated to "+money(t.total)+". Check the new total.")}
   try{return await opt.sign({...p,...(shown!=null?{shown_total:shown}:{})})}
   catch(e){if(/total was just updated/i.test(String(e&&e.message||e))){try{await fresh(-1)}catch(_){}}throw e}}};
  const out=inner(box,d2,opt2);
  /* a contract finished earlier, and the amount changed after it: said above the contract, which stays as signed */
  if(sg){if(cn&&sg.total_src&&sg.total!=null&&Math.abs(num(cn.total)-num(sg.total))>=0.01){const n=document.createElement("div");n.className="fin-upd";
    n.innerHTML=`<b>Updated final total: ${money(cn.total)}</b><br>Changed${cn.at?" on "+esc(when(cn.at)):""} after signing, for the actual hours worked. The contract below is shown as it was signed, for ${money(sg.total)}.`;
    const w=box.querySelector(".cp-wrap")||box.querySelector(".cp")||box;w.insertBefore(n,w.firstChild)}
   F.busy=false;return out}
  if(opt.viewOnly){F.busy=false;return out}
  /* the total by the green Finish button, after the terms */
  const paint=()=>{const btn=box.querySelector("#g_sign");if(!btn||shown==null)return;let n=box.querySelector("#fin-total");if(!n){n=document.createElement("div");n.id="fin-total";btn.parentNode.insertBefore(n,btn)}
   const fin=cn&&cn.src==="final",paid=cn?num(cn.paid):0;
   n.innerHTML=`${msg?`<i class="new" role="alert">The total was updated. Please check it before you press Finish.</i>`:""}<small>${fin?"Final total":"Total"}</small><b>${money(shown)}</b><span>I agree to the ${fin?"final ":""}total of ${money(shown)}.</span>${paid>0?`<em>Paid ${money(paid)}. Balance due ${money(Math.max(0,shown-paid))}.</em>`:""}${fin?"":`<em>If the hours or charges change, this page shows the new total before you finish.</em>`}`;
   btn.textContent="Finish";
   const fb=box.querySelector("#cp-finbar");if(fb){const s=fb.querySelector("small"),b=fb.querySelector("button");if(s)s.textContent="Total "+money(shown)+". Press Finish to sign the contract.";if(b&&/Finish and sign/.test(b.textContent))b.textContent="Finish"}};
  paint();
  /* started, not finished: saved a moment after every change; never a signature */
  const save=async()=>{if(F.busy||!box.__cpState||!cn)return;const s=box.__cpState(),p={doc:did,name:s.name,econsent:s.econsent,...(s.signature?{signature:s.signature}:{}),answers:{inits:s.inits,fills:s.fills,groups:s.groups,opts:s.opts,ginits:s.ginits,gtimes:s.gtimes},...(shown!=null?{shown_total:shown}:{}),ua:navigator.userAgent},j=JSON.stringify(p);
   if(j===F.last)return;F.last=j;try{await call("doc_save",p)}catch(e){F.last="";if(/already signed/i.test(String(e&&e.message||e))){try{await fresh()}catch(_){}}}};
  const later=()=>{paint();if(F.busy)return;clearTimeout(F.t);F.t=setTimeout(save,900)};
  ["input","change","cp:edit"].forEach(ev=>box.addEventListener(ev,later,{signal:F.ac.signal}));
  const dr=(d.drafts||[]).find(z=>z&&z.doc_id===did),st=keep||(dr?{name:dr.name,econsent:dr.econsent,signature:dr.signature,...(dr.answers||{})}:null);
  Promise.resolve(st&&box.__cpRestore?box.__cpRestore(st):null).catch(()=>{}).then(()=>{paint();if(box.__cpState&&dr&&!keep){const s=box.__cpState();F.last=""}setTimeout(()=>{F.busy=false;if(keep)later()},300)});
  /* the office changed the amount, or the contract was finished on another phone, while this page is open */
  if(cn)F.poll=setInterval(async()=>{if(document.hidden||F.busy||document.querySelector("#sw_s"))return;
   try{const t=await call("doc_total",{doc:did});if(box.__fin!==F)return;if(t.signed||(t.total!=null&&Math.abs(num(t.total)-shown)>=0.01))await fresh(t.signed?undefined:num(t.total))}catch(_){}},15000);
  return out}
 return wrapped};

/* ---------- office: where the contract stands, and Clear ---------- */
const f2=t=>t?new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"numeric",day:"numeric",hour:"numeric",minute:"2-digit"}):"";
/* the Contract line on the job's Sales tab (salestab.js conRow). k = the signed contract, ask = the last signature request */
window.crmContractRow=function(P,k,ask){
 const o=P.opp||{},dr=(P.drafts||[]).filter(z=>isCon(z.doc_id))[0],wait=num(P.box_waiting),cl=(P.contract_clears||[])[0],now=P.contract_now||{};
 const lnk=(t,c)=>`<a href="#" data-act="conclear" style="font-weight:400;font-size:12px;color:${c||"#555"};text-decoration:underline">${t}</a>`,row=h=>`<span>Contract</span><span>${h}</span>`;
 if(k){const diff=now.total!=null&&k.total!=null&&Math.abs(num(now.total)-num(k.total))>=0.01;
  return row(`<a href="#" data-act="docview" data-sig="${esc(k.id)}" style="color:#1b7a34;font-weight:600">${k.closed_at?"Completed "+esc(f2(k.closed_at)):"Finished and signed "+esc(f2(k.signed_at))}</a><br><small>by ${esc(k.signed_name||"")}${k.total!=null?" for "+money(k.total):""}${k.closed_at?", signed "+esc(f2(k.signed_at)):""}</small>${diff?`<br><small style="color:#b54708;font-weight:600">Updated final total ${money(now.total)}</small>`:""}<br>${lnk("Status and clear")}`)}
 if(dr||wait>0)return row(`<span style="color:#b54708;font-weight:600">Started, not finished</span><br><small>${dr?"started "+esc(f2(dr.started_at))+", last change "+esc(f2(dr.updated_at)):wait+" signature box"+(wait===1?"":"es")+" signed"}${now.total!=null?"<br>total now "+money(now.total):""}</small><br>${lnk("Status and clear")}`);
 if(cl)return row(`<span style="color:#b54708;font-weight:600">Cleared, not signed again</span><br><small>cleared ${esc(f2(cl.at))} by ${esc(cl.by||"")}</small><br>${lnk("Status")}`);
 if(ask)return row(`<span style="color:#b54708;font-weight:600">Not signed yet</span><br><small style="font-weight:400">sent ${esc(f2(ask.at))}, not started</small>`);
 return /^(booked|completed)$/.test(o.status||"")?row(`<span style="color:#667">Not started</span>`):""};

const boxName=b=>({1:"Mover signature (pickup)",2:"Customer signature (will not be present at delivery)",3:"Mover signature (pre-authorized delivery)",4:"Customer signature (delivery)",5:"Mover signature (delivery)"}[b.box]||b.label||"Signature box "+b.box);
async function dialog(){
 if(typeof P==="undefined"||!P||!P.opp)return;const opp=P.opp.id;let S;
 try{S=await restCall("crm_contract_clear",{p:{opp_id:opp}},true)}catch(e){return toast(String(e&&e.message||e),true)}
 const old=document.getElementById("finclr");if(old)old.remove();
 const w=document.createElement("div");w.id="finclr";w.style.cssText="position:fixed;inset:0;z-index:2147483200;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px;font:14px/1.45 Arial,sans-serif;color:#111";
 const g=S.signature,z=S.draft,bx=S.boxes||[],fin=!!g,any=fin||!!z||bx.length>0,now=S.now||{};
 const state=fin?(g.closed_at?`<b style="color:#1b7a34">Completed by the office</b> ${esc(f2(g.closed_at))}${g.closed_by?" by "+esc(g.closed_by):""}. `:"")+`<b style="color:#1b7a34">Finished and signed</b> by ${esc(g.signed_name)} on ${esc(when(g.signed_at))}${g.total!=null?" for <b>"+money(g.total)+"</b>":""}.${g.started_at?" Started "+esc(when(g.started_at))+".":""}${now.total!=null&&g.total!=null&&Math.abs(num(now.total)-num(g.total))>=0.01?`<br><b style="color:#b54708">Updated final total: ${money(now.total)}</b>${now.at?", changed "+esc(when(now.at)):""}, after signing.`:""}`
  :z||bx.length?`<b style="color:#b54708">Started, not finished.</b> It is not a signed contract until the customer presses Finish.${z?`<br>Started ${esc(when(z.started_at))}, last change ${esc(when(z.updated_at))}.<br>Name: ${esc(z.name||"none")}. Customer signature: ${z.signature?"drawn":"not drawn"}. Initials filled: ${num(z.initials)}.`:""}${now.total!=null?`<br>Total on the page now: <b>${money(now.total)}</b>.`:""}`
  :`<b>Not started.</b> Nothing is filled in or signed on this contract.`;
 const opts=[];
 if(any)opts.push(["all","",`The whole contract${fin?" (finished and signed)":""}: every signature, initial and choice`]);
 if(!fin&&z&&z.signature)opts.push(["signature","","Customer signature only (the first box)"]);
 bx.forEach(b=>opts.push(["box",b.box,`${esc(boxName(b))}: ${esc(b.name||"")}, ${esc(f2(b.at))}`]));
 const link=S.token&&S.doc_id?location.origin+location.pathname+"?e="+S.token+"&d="+S.doc_id:"";
 w.innerHTML=`<div style="background:#fff;border-radius:10px;padding:18px;width:520px;max-width:100%;max-height:92vh;overflow:auto">
  <h2 style="margin:0 0 8px;font-size:18px">${esc(S.title||"Contract")} #${esc(S.quote_number||"")}</h2>
  <div style="margin:0 0 12px">${state}</div>
  ${fin?`<p style="margin:0 0 10px"><a href="#" id="fc_view">Open the signed contract</a></p>`:link?`<p style="margin:0 0 10px"><a href="${esc(link)}&v=1" target="_blank" rel="noopener">Open the customer's page (view only)</a></p>`:""}
  ${opts.length&&S.can_clear?`<div style="border-top:1px solid #ddd;padding-top:10px"><b>Clear something signed by accident</b><p style="margin:4px 0 8px;color:#555;font-size:13px">It can then be signed again on the same link. Nothing is deleted: the cleared record stays in the job with your name, the time and the reason.</p>
   ${opts.map((x,i)=>`<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="radio" name="fc_w" value="${x[0]}" data-box="${x[1]}" ${opts.length===1?"checked":""} style="margin-top:3px"><span>${x[2]}</span></label>`).join("")}
   <label style="display:block;margin:10px 0 6px">Reason<input id="fc_r" autocomplete="off" placeholder="For example: signed by the office by mistake" style="width:100%;box-sizing:border-box;padding:9px;font-size:15px;margin-top:4px"></label>
   ${fin?`<label style="display:flex;gap:8px;align-items:flex-start;margin:8px 0;padding:8px;background:#fff4e5;border-radius:6px"><input type="checkbox" id="fc_c" style="margin-top:3px"><span>I understand this contract is finished and signed for ${money(g.total)}. Clearing it means the customer has to sign again.</span></label>`:""}
   <div id="fc_e" style="color:#b42318;font-weight:600;min-height:18px"></div></div>`:""}
  ${(S.clears||[]).length?`<div style="border-top:1px solid #ddd;margin-top:10px;padding-top:8px;font-size:13px;color:#444"><b>Cleared before</b>${S.clears.map(c=>`<div style="margin-top:4px">${esc(f2(c.at))} by ${esc(c.by)}: ${esc(c.was||c.what)}. Reason: ${esc(c.reason)}</div>`).join("")}</div>`:""}
  <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px"><button type="button" id="fc_x" style="padding:9px 16px;border:1px solid #999;background:#fff;border-radius:6px;cursor:pointer">Close</button>${opts.length&&S.can_clear?`<button type="button" id="fc_go" style="padding:9px 16px;border:0;background:#b42318;color:#fff;border-radius:6px;font-weight:700;cursor:pointer">Clear</button>`:""}</div></div>`;
 document.body.appendChild(w);const q=s=>w.querySelector(s);
 q("#fc_x").onclick=()=>w.remove();w.addEventListener("click",e=>{if(e.target===w)w.remove()});
 if(q("#fc_view"))q("#fc_view").onclick=e=>{e.preventDefault();w.remove();if(ACT.docview)ACT.docview({dataset:{sig:g.id}})};
 if(q("#fc_go"))q("#fc_go").onclick=async e=>{const pick=w.querySelector('input[name="fc_w"]:checked'),why=q("#fc_r").value.trim(),er=m=>{q("#fc_e").textContent=m};
  if(!pick)return er("Choose what to clear.");if(why.length<3)return er("Type the reason.");if(fin&&!q("#fc_c").checked)return er("Tick the box to confirm.");
  const b=e.currentTarget;b.disabled=true;b.textContent="Clearing…";
  try{await restCall("crm_contract_clear",{p:{opp_id:opp,doc:S.doc_id,action:"clear",what:pick.value,box:pick.dataset.box?Number(pick.dataset.box):null,reason:why,confirm:fin}},true);w.remove();toast("Cleared. It can be signed again.");
   if(typeof api==="function"&&typeof setBundle==="function"){setBundle(await api("opp",{id:opp}));if(typeof renderOpp==="function")renderOpp()}}
  catch(x){er(String(x&&x.message||x));b.disabled=false;b.textContent="Clear"}}}
if(typeof ACT!=="undefined")ACT.conclear=()=>{dialog()};
})();
