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
/* Daniel, Dec 29: the Finish section is one green button that says Finish, no other words or amounts */
#cp-sign.cp-con>h2,#cp-sign.cp-con>p,#cp-sign.cp-con>details,#cp-sign.cp-con>.cp-prog,#fin-total{display:none!important}#cp-sign.cp-con #g_sign{margin-top:0!important}#cp-sign.cp-con{border:0!important;box-shadow:none!important;background:none!important}
#cp-sign.cp-con #g_sign{background:#1d6b3a;border-color:#1d6b3a;color:#fff;font-size:20px;min-height:58px}
.fin-upd{margin:12px auto;max-width:980px;padding:12px 16px;border:1px solid #cfd4dc;border-radius:8px;background:#fff;color:#111;font:16px/1.4 Figtree,Arial,sans-serif}
html.fin-is-saved #cp-finbar{display:none!important}
#fin-saved{margin:12px 0 0;text-align:center;color:#1d6b3a;font:700 17px/1.4 Figtree,Arial,sans-serif}@media print{.fin-upd{border:1px solid #000;background:#fff}}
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
  const F=box.__fin={ac:new AbortController(),poll:0,t:0,busy:true,last:"",n:0,sent:0,rev:null}; /* n = changes made on this page, sent = how many of them are saved; rev = what the server had saved */
  let shown=null,d2=d;
  if(sg){if(sg.calc)d2={...d,est_total:sg.total,total:sg.total,estimate:{...E,calc:sg.calc}}}
  else if(cn){shown=num(cn.total);d2={...d,est_total:shown,total:shown,estimate:{...E,calc:cn.calc||E.calc}}}
  else shown=d.est_total!=null?num(d.est_total):d.total!=null?num(d.total):null;
  /* draws the page again from what is saved. Only something changed on THIS page and not saved yet is kept: a page that was just open never
     puts its own old copy over the customer's signature (Dec 29, 2026, job 17366) */
  const fresh=async m=>{const nd=await call("get");let st=F.n>F.sent&&box.__cpState?box.__cpState():null;if(box.__fin!==F)return;
   if(st&&!st.signature){const z=(nd.drafts||[]).find(q=>q&&q.doc_id===did);if(z&&z.signature)st.signature=z.signature}
   const y=window.scrollY;if(!st)box.__finSaved=false;run(box,nd,opt,st,m);window.scrollTo(0,y)};
  const opt2={...opt,sign:async p=>{
   let t=null;try{if(cn)t=await call("doc_total",{doc:did})}catch(_){}
   if(t&&t.total!=null&&shown!=null&&Math.abs(num(t.total)-shown)>=0.01){await fresh(num(t.total));throw new Error("The total was updated to "+money(t.total)+". Check the new total.")}
   /* Dec 29, 2026 (Daniel): only an admin's Finish on the job finishes the contract. The customer's press saves what is filled in. */
   try{clearTimeout(F.t);await save()}catch(_){}
   box.__finSaved=true;
   try{return await opt.sign({...p,...(shown!=null?{shown_total:shown}:{})})}
   catch(e){box.__finSaved=false;if(/total was just updated/i.test(String(e&&e.message||e))){try{await fresh(-1)}catch(_){}}throw e}}};
  const out=inner(box,d2,opt2);
  /* a contract finished earlier, and the amount changed after it: said above the contract, which stays as signed */
  if(sg){if(cn&&sg.total_src&&sg.total!=null&&Math.abs(num(cn.total)-num(sg.total))>=0.01){const n=document.createElement("div");n.className="fin-upd";
    n.innerHTML=`${cn.hours!=null||/hour/i.test(String(E.method||""))?"Final charges for actual hours":"Final charges"}: <b>${money(cn.total)}</b>`;
    const w=box.querySelector(".cp-wrap")||box.querySelector(".cp")||box;w.insertBefore(n,w.firstChild)}
   F.busy=false;return out}
  if(opt.viewOnly){F.busy=false;return out}
  /* the total by the green Finish button, after the terms */
  /* Dec 29, 2026 (Daniel): "Just button finish. Don't put that I agree." No total box by the button: the contract's own charges show the total.
     When the office changes the amount while the page is open, the contract above is drawn again with the new charges; nothing is written by the button. */
  const paint=()=>{const btn=box.querySelector("#g_sign");if(!btn)return;let n=box.querySelector("#fin-total");
   if(n)n.remove();
   btn.textContent="Finish";
   document.documentElement.classList.toggle("fin-is-saved",!!F.saved);
   let sv=box.querySelector("#fin-saved");if(F.saved){if(!sv){sv=document.createElement("div");sv.id="fin-saved";sv.setAttribute("role","status");sv.textContent="Saved. Thank you.";btn.insertAdjacentElement("afterend",sv)}}else if(sv)sv.remove();
   const fb=box.querySelector("#cp-finbar");if(fb){const b=fb.querySelector("button");if(b&&/Finish and sign/.test(b.textContent))b.textContent="Finish"}};
  paint();
  /* started, not finished: saved a moment after every change; never a signature */
  const save=async()=>{if(F.busy||!box.__cpState||!cn)return;const s=box.__cpState(),p={doc:did,name:s.name,econsent:s.econsent,...(s.signature?{signature:s.signature}:{}),answers:{inits:s.inits,fills:s.fills,groups:s.groups,opts:s.opts,ginits:s.ginits,gtimes:s.gtimes,...(s.agree?{agree:s.agree}:{})},...(shown!=null?{shown_total:shown}:{}),ua:navigator.userAgent},j=JSON.stringify(p);
   if(j===F.last){F.sent=F.n;return}F.last=j;const ed=!!F.edit,n=F.n;F.edit=false;try{const r=await call("doc_save",ed?{...p,edit:true}:p);F.sent=Math.max(F.sent,n);F.rev=r&&r.rev||null}catch(e){F.last="";if(ed)F.edit=true;if(/already signed/i.test(String(e&&e.message||e))){try{await fresh()}catch(_){}}}};
  const later=ev=>{if(F.busy){paint();return}if(ev){F.n++;F.edit=true;F.saved=false;box.__finSaved=false}paint();clearTimeout(F.t);F.t=setTimeout(save,900)};
  ["input","change","cp:edit"].forEach(ev=>box.addEventListener(ev,later,{signal:F.ac.signal}));
  const dr=(d.drafts||[]).find(z=>z&&z.doc_id===did);F.saved=!!(box.__finSaved||(dr&&dr.ready_at));paint();
  const st=keep||(dr?{name:dr.name,econsent:dr.econsent,signature:dr.signature,...(dr.answers||{})}:null);
  Promise.resolve(st&&box.__cpRestore?box.__cpRestore(st):null).catch(()=>{}).then(()=>{paint();if(box.__cpState&&dr&&!keep){const s=box.__cpState();F.last=""}setTimeout(()=>{F.busy=false;if(keep){F.n++;F.edit=true;later()}},300)});
  /* the office changed the amount, or the contract was finished on another phone, while this page is open */
  /* rev: another phone or the office changed what is saved (a signature, a choice, a cleared box): this page shows it too */
  const look=async()=>{if(document.hidden||F.busy||box.__fin!==F||document.querySelector("#sw_s,#mb_s"))return;
   try{const t=await call("doc_total",{doc:did});if(box.__fin!==F)return;if(t.signed||(t.total!=null&&Math.abs(num(t.total)-shown)>=0.01))await fresh(t.signed?undefined:num(t.total));
    else if(t.rev){const typing=box.contains(document.activeElement)&&/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)&&!/^(radio|checkbox)$/.test(document.activeElement.type);if(F.rev&&F.rev!==t.rev&&F.n===F.sent&&!typing&&!F.busy&&!document.querySelector("#sw_s,#mb_s"))await fresh();else if(!F.rev&&F.n===F.sent)F.rev=t.rev}}catch(_){}};
  if(cn){F.rev=(d.contract_revs||{})[did]||null;F.poll=setInterval(look,15000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)look()},{signal:F.ac.signal})}
  return out}
 return wrapped};

/* ---------- office: where the contract stands, and Clear ---------- */
const f2=t=>t?new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"numeric",day:"numeric",hour:"numeric",minute:"2-digit"}):"";
/* the same states for the Documents lists (docpanel.js, smx.js): a contract that is not signed yet, but filled in, waiting for the office, or cleared.
   Never a signed one: those are in P.signatures. doc = the document id of the row, when it is known */
window.crmContractState=function(P,doc){
 if((P.signatures||[]).some(g=>!g.voided&&isCon(g.doc_id)&&(!doc||g.doc_id===doc)))return null;
 const dr=(P.drafts||[]).find(z=>isCon(z.doc_id)&&(!doc||z.doc_id===doc)),wait=dr||!(P.drafts||[]).some(z=>isCon(z.doc_id))?num(P.box_waiting):0,cl=(P.contract_clears||[]).find(z=>!doc||!z.doc_id||z.doc_id===doc);
 if(dr&&dr.ready_at)return {s:"ready",word:"Waiting for Office Finish",text:"Finish pressed on the link "+f2(dr.ready_at)+". Open it and press the green Finish (admin)"};
 if(dr||wait>0)return {s:"started",word:"Started, Not Signed",text:dr?"Started "+f2(dr.started_at)+", last change "+f2(dr.updated_at):wait+" signature box"+(wait===1?"":"es")+" signed"};
 return cl?{s:"cleared",word:"Cleared, Not Signed",text:"Cleared "+f2(cl.at)+(cl.by?" by "+cl.by:"")}:null};
/* the Contract line on the job's Sales tab (salestab.js conRow). k = the signed contract, ask = the last signature request */
window.crmContractRow=function(P,k,ask){
 const o=P.opp||{},dr=(P.drafts||[]).filter(z=>isCon(z.doc_id))[0],wait=num(P.box_waiting),cl=(P.contract_clears||[])[0],now=P.contract_now||{};
 const lnk=(t,c)=>`<a href="#" data-act="conclear" style="font-weight:400;font-size:12px;color:${c||"var(--muted,#555)"};text-decoration:underline">${t}</a>`,row=h=>`<span>Contract</span><span>${h}</span>`;
 if(k){const diff=now.total!=null&&k.total!=null&&Math.abs(num(now.total)-num(k.total))>=0.01;
  return row(`<a href="#" data-act="docview" data-sig="${esc(k.id)}" class="sw-ok" style="font-weight:600">${k.closed_at?"Finished "+esc(f2(k.closed_at)):"Signed "+esc(f2(k.signed_at))}</a><br><small>by ${esc(k.signed_name||"")}${k.total!=null?" for "+money(k.total):""}${k.closed_at?", signed "+esc(f2(k.signed_at)):""}</small>${diff?`<br><small style="font-weight:600">Final charges ${money(now.total)}</small>`:""}<br>${lnk("Status and clear")}`)}
 if(dr&&dr.ready_at)return row(`<span class="sw-wa" style="font-weight:600">Customer pressed Finish</span><br><small>${esc(f2(dr.ready_at))}${dr.ready_total!=null?" at "+money(dr.ready_total):""}${now.total!=null&&dr.ready_total!=null&&Math.abs(num(now.total)-num(dr.ready_total))>=0.01?", charges now "+money(now.total):""}. Not finished yet.</small><br><button type="button" data-act="confinish" style="margin:6px 0;padding:9px 22px;border:0;border-radius:6px;background:#1d6b3a;color:#fff;font-weight:700;font-size:15px;cursor:pointer">Finish</button><br>${lnk("Status and clear")}`);
 if(dr||wait>0)return row(`<span class="sw-wa" style="font-weight:600">Started, not finished</span><br><small>${dr?"started "+esc(f2(dr.started_at))+", last change "+esc(f2(dr.updated_at)):wait+" signature box"+(wait===1?"":"es")+" signed"}${now.total!=null?"<br>total now "+money(now.total):""}</small><br>${lnk("Status and clear")}`);
 if(cl)return row(`<span class="sw-wa" style="font-weight:600">Cleared, not signed again</span><br><small>cleared ${esc(f2(cl.at))} by ${esc(cl.by||"")}</small><br>${lnk("Status")}`);
 if(ask)return row(`<span class="sw-wa" style="font-weight:600">Not signed yet</span><br><small style="font-weight:400">sent ${esc(f2(ask.at))}, not started</small>`);
 return /^(booked|completed)$/.test(o.status||"")?row(`<span class="mut">Not started</span>`):""};

const boxName=b=>b.label||"Signature box "+b.box;
async function dialog(){
 if(typeof P==="undefined"||!P||!P.opp)return;const opp=P.opp.id;let S;
 try{S=await restCall("crm_contract_clear",{p:{opp_id:opp}},true)}catch(e){return toast(String(e&&e.message||e),true)}
 const old=document.getElementById("finclr");if(old)old.remove();
 const w=document.createElement("div");w.id="finclr";w.className="sw-dlg";
 const g=S.signature,z=S.draft,bx=S.boxes||[],fin=!!g,any=fin||!!z||bx.length>0,now=S.now||{};
 const state=fin?(g.closed_at?`<b class="sw-ok">Finished by the office</b> ${esc(f2(g.closed_at))}${g.closed_by?" by "+esc(g.closed_by):""}. `:"")+`<b class="sw-ok">Signed</b> by ${esc(g.signed_name)} on ${esc(when(g.signed_at))}${g.total!=null?" for <b>"+money(g.total)+"</b>":""}.${g.started_at?" Started "+esc(when(g.started_at))+".":""}${now.total!=null&&g.total!=null&&Math.abs(num(now.total)-num(g.total))>=0.01?`<br>Final charges: <b>${money(now.total)}</b>.`:""}`
  :z||bx.length?`<b class="sw-wa">Started, not finished.</b> It is not a signed contract until an admin presses Finish on the job.${z&&z.ready_at?`<br><b>The customer pressed Finish</b> on ${esc(when(z.ready_at))}${z.ready_total!=null?" at "+money(z.ready_total):""}.`:""}${z?`<br>Started ${esc(when(z.started_at))}, last change ${esc(when(z.updated_at))}.<br>Name: ${esc(z.name||"none")}. Customer signature: ${z.signature?"drawn":"not drawn"}. Initials filled: ${num(z.initials)}.`:""}${now.total!=null?`<br>Total on the page now: <b>${money(now.total)}</b>.`:""}`
  :`<b>Not started.</b> Nothing is filled in or signed on this contract.`;
 const opts=[];
 if(any)opts.push(["all","",`The whole contract${fin?" (finished and signed)":""}: every signature, initial and choice`]);
 if(!fin&&z&&z.signature)opts.push(["signature","","Customer signature only (the first box)"]);
 bx.forEach(b=>opts.push(["box",b.box,`${esc(boxName(b))}: ${esc(b.name||"")}, ${esc(f2(b.at))}`]));
 const link=S.token&&S.doc_id?location.origin+location.pathname+"?e="+S.token+"&d="+S.doc_id:"";
 w.innerHTML=`<div class="sw-box" role="dialog" aria-modal="true" aria-label="Contract">
  <h2>${esc(S.title||"Contract")} #${esc(S.quote_number||"")}</h2>
  <div style="margin:0 0 12px">${state}</div>
  ${fin?`<p style="margin:0 0 10px"><a href="#" id="fc_view">Open the signed contract</a></p>`:link?`<p style="margin:0 0 10px"><a href="${esc(link)}&v=1" target="_blank" rel="noopener">Open the customer's page (view only)</a></p>`:""}
  ${opts.length&&S.can_clear?`<div class="sw-sec"><b>Clear something signed by accident</b><p class="mut">It can then be signed again on the same link. Nothing is deleted: the cleared record stays in the job with your name, the time and the reason.</p>
   ${opts.map((x,i)=>`<label class="sw-r"><input type="radio" name="fc_w" value="${x[0]}" data-box="${x[1]}" ${opts.length===1?"checked":""}><span>${x[2]}</span></label>`).join("")}
   <label class="sw-f">Reason<input id="fc_r" autocomplete="off" placeholder="For example: signed by the office by mistake"></label>
   ${fin?`<label class="sw-r sw-note"><input type="checkbox" id="fc_c"><span>I understand this contract is finished and signed for ${money(g.total)}. Clearing it means the customer has to sign again.</span></label>`:""}
   <div id="fc_e" class="sw-err" role="alert"></div></div>`:""}
  ${(S.clears||[]).length?`<div class="sw-sec"><b>Cleared before</b>${S.clears.map(c=>`<div style="margin-top:4px">${esc(f2(c.at))} by ${esc(c.by)}: ${esc(c.was||c.what)}. Reason: ${esc(c.reason)}</div>`).join("")}</div>`:""}
  <div class="sw-foot"><button type="button" class="btn sw-x" id="fc_x">Close</button>${opts.length&&S.can_clear?`<button type="button" class="btn pri" id="fc_go">Clear</button>`:""}</div></div>`;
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
/* the admin's Finish on the job: the only thing that finishes a contract (checked in the database, admin only) */
if(typeof ACT!=="undefined")ACT.confinish=async el=>{
 if(typeof P==="undefined"||!P||!P.opp)return;const opp=P.opp.id;
 const dr=(P.drafts||[]).filter(z=>isCon(z.doc_id))[0]||{},now=(P.contract_now||{}).total,was=dr.ready_total,diff=now!=null&&was!=null&&Math.abs(num(now)-num(was))>=0.01;
 /* charges changed after the customer's Finish (one more wardrobe box): one tap of the customer puts the new total on the contract */
 if(!confirm(diff?`The customer pressed Finish at ${money(was)}. The charges are ${money(now)} now.\n\nTo have ${money(now)} on the contract: press Cancel and have the customer tap the green Finish on the same link once more. The signatures stay.\n\nOK finishes it now for ${money(was)}, and ${money(now)} is on the final bill. Only if the customer signed it themselves.`:"Finish this contract? It is locked as the customer filled it in.\n\nPress OK only if the customer signed it themselves."))return;
 if(el){el.disabled=true;el.textContent="Finishing…"}
 try{await restCall("crm_contract_finish",{p:{opp_id:opp}},true);toast("Finished");const seen=document.getElementById("smdocv");if(seen&&ACT.smdocclose)ACT.smdocclose();
  if(typeof api==="function"&&typeof setBundle==="function"){setBundle(await api("opp",{id:opp}));if(typeof renderOpp==="function")renderOpp();const g=seen&&(P.signatures||[]).find(z=>!z.voided&&isCon(z.doc_id));if(g&&ACT.docview)ACT.docview({dataset:{sig:g.id}})}}
 catch(x){toast(String(x&&x.message||x),true);if(el){el.disabled=false;el.textContent="Finish"}}};
})();
