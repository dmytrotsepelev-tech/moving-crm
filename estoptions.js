/* Price options on one estimate (Dec 26, 2026), like the good, better, best proposals of ServiceTitan and Housecall Pro. A card on the Estimate tab keeps up to four versions of the same job's estimate
   (for example "Standard" and "With packing"). The one marked "On the estimate now" follows every change; the others stay as they were. When the office switches it on, the customer sees them side by side
   on the estimate page (portal.js) and can pick one before signing. Database: crm_est_options, crm_portal_options, crm_portal_option_pick. */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),C={};let off=false,busy=false;
const num0=v=>+v||0,cur=()=>P&&P.opp?P.opp.id:null;
const call=(id,action,x)=>restCall("crm_est_options",{p:{id,action,...(x||{})}},true);
const canEdit=o=>!o.signed_at&&/^(lead|opportunity|booked)$/.test(o.status||"");
function body(o){const c=C[o.id],L=(c&&c.opts)||[];
  if(!c||!c.opts)return '<p class="mut sml" style="margin:0">Looking…</p>';
  if(!L.length)return `<p class="mut sml" style="margin:0 0 10px">Give the customer a choice, for example with and without packing. They see the prices side by side and pick one before signing.</p><button class="btn sm" data-act="eoadd">${ic("plus")}Add a price option</button>`;
  const now=typeof CALC!=="undefined"&&CALC?+CALC.total||0:0,ed=canEdit(o),shown=L.some(x=>x.shown),old=L.filter(x=>x.old).length;
  return `<div class="eo-l">${L.map(x=>`<div class="eo-o${x.active?" on":""}"><div class="eo-h"><b>${E(x.name)}</b><b>${money0(x.active&&now?now:x.total)}</b></div>${x.note?`<div class="sml">${E(x.note)}</div>`:""}
    <div class="mut sml">${[x.active?"On the estimate now":"",num0(x.vol)?Math.round(num0(x.vol))+" cu ft":"",x.picked&&x.active?"picked by the customer":""].filter(Boolean).join(" · ")}</div>
    ${x.old?`<div class="eo-old sml">The date, address or item list changed since. The customer does not see this one until you switch to it and check the price.</div>`:""}
    ${ed?`<div class="eo-a">${x.active?"":`<a href="#" data-act="eouse" data-id="${E(x.id)}">Switch to this one</a>`}<a href="#" data-act="eoedit" data-id="${E(x.id)}">Rename</a>${x.active?"":`<a href="#" data-act="eodel" data-id="${E(x.id)}">Remove</a>`}</div>`:""}</div>`).join("")}</div>
   ${ed?`<label class="eo-s"><input type="checkbox" data-chg="eoshow"${shown?" checked":""}> <span>Show the options on the customer's estimate page</span></label>${shown&&L.length-old<2?'<p class="sml mut" style="margin:4px 0 0">Nothing is shown yet: at least two options need an up to date price.</p>':""}${L.length<4?`<button class="btn sm" style="margin-top:10px" data-act="eoadd">${ic("plus")}Add a price option</button>`:""}`:o.signed_at?'<p class="sml mut" style="margin:8px 0 0">The estimate is signed, so the options are closed.</p>':""}`}
const draw=()=>{const b=$("#eo_c");if(b&&P&&b.dataset.id===P.opp.id)b.innerHTML='<h3 style="margin:0 0 8px;font-size:16px">Price Options</h3>'+body(P.opp)};
window.crmOptionsCard=o=>{if(off||!o||(!canEdit(o)&&!(C[o.id]&&(C[o.id].opts||[]).length)))return "";if(typeof EST!=="undefined"&&EST&&EST.method==="hourly")return "";
  const c=C[o.id];if(!c||Date.now()-c.at>6e5){const m=C[o.id]={at:Date.now(),opts:c&&c.opts};
    call(o.id,"get").then(d=>{if(C[o.id]===m){m.opts=d.opts||[];draw()}}).catch(e=>{if(/could not find|does not exist/i.test(String(e.message||e)))off=true;delete C[o.id];const b=$("#eo_c");if(b)b.remove()})}
  return `<div class="card eocard" id="eo_c" data-id="${E(o.id)}"><h3 style="margin:0 0 8px;font-size:16px">Price Options</h3>${body(o)}</div>`};
/* every action: the estimate on the screen is saved first, so nothing typed a second ago is lost */
async function run(action,x,msg,reload){const id=cur();if(!id||busy)return false;busy=true;
  try{if(action!=="show"&&action!=="edit"){await saveEstimate(true);if(typeof estBusy!=="undefined"&&estBusy)await estBusy}if(cur()!==id)return false;
    const d=await call(id,action,x);C[id]={at:Date.now(),opts:d.opts||[]};
    if(reload&&cur()===id){const b=await api("opp",{id});if(cur()===id){P=b;loadEst();CALC=calcEstimate(EST,P.opp);renderOpp()}}else draw();if(msg)toast(msg);return true}
  catch(e){fail(e);draw();return false}finally{busy=false}}
const opt=id=>((C[cur()]||{}).opts||[]).find(x=>x.id===id)||{};
const fld=(l,id,v,ph0,max)=>`<label style="display:block;margin:0 0 12px">${l}<input id="${id}" value="${E(v||"")}" placeholder="${E(ph0||"")}" maxlength="${max}" style="width:100%"></label>`;
const foot=(act,t,d)=>`<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="${act}"${d||""}>${t}</button></div>`;
Object.assign(ACT,{
 eoadd:(el,e)=>{if(e)e.preventDefault();if(!(typeof CALC!=="undefined"&&CALC&&CALC.total>0))return toast("Price the estimate first, then add options.",true);const n=((C[cur()]||{}).opts||[]).length;
  modal(`<h2>Add a price option</h2><p class="mut" style="margin:0 0 14px">${n?"The new option starts as a copy of the estimate on the screen.":"The estimate as it is now is kept as the first option. The second one starts as a copy of it."} After saving, change the estimate for the new option. The others keep their price.</p>
   ${n?"":fld("Name of the estimate as it is now","eo_first","Standard","",60)+fld("Short note for the customer (optional)","eo_fnote","","You pack, we move everything",200)}${fld(n?"Name of the new option":"Name of the second option","eo_name","","With packing",60)}${fld("Short note for the customer (optional)","eo_note","","We pack all boxes the day before",200)}${foot("eoaddgo","Add option")}`)},
 eoaddgo:async el=>{const v=i=>($("#"+i)||{value:""}).value.trim(),x={name:v("eo_name"),note:v("eo_note"),first:v("eo_first"),first_note:v("eo_fnote")};if(!x.name)return toast("Give the new option a name.",true);if($("#eo_first")&&x.first.toLowerCase()===x.name.toLowerCase())return toast("Give the two options different names.",true);
  el.disabled=true;if(await run("add",x,`You are on "${x.name}" now. Change the estimate for it.`))closeModal();else if(el.isConnected)el.disabled=false},
 eouse:(el,e)=>{if(e)e.preventDefault();const x=opt(el.dataset.id);return run("use",{opt:x.id},x.old?`"${x.name}" is on the estimate. Check the price: the job changed since it was made.`:`"${x.name}" is on the estimate now.`,true)},
 eoedit:(el,e)=>{if(e)e.preventDefault();const x=opt(el.dataset.id);modal(`<h2>Rename the option</h2>${fld("Name","eo_name",x.name,"",60)}${fld("Short note for the customer (optional)","eo_note",x.note,"",200)}${foot("eoeditgo","Save",` data-id="${E(x.id)}"`)}`)},
 eoeditgo:async el=>{const n=$("#eo_name").value.trim();if(!n)return toast("Give the option a name.",true);el.disabled=true;if(await run("edit",{opt:el.dataset.id,name:n,note:$("#eo_note").value.trim()},"Saved"))closeModal();else if(el.isConnected)el.disabled=false},
 eodel:(el,e)=>{if(e)e.preventDefault();const x=opt(el.dataset.id);modal(`<h2>Remove "${E(x.name)}"?</h2><p>The estimate on the screen does not change.</p>${foot("eodelgo","Remove",` data-id="${E(x.id)}"`)}`)},
 eodelgo:async el=>{el.disabled=true;if(await run("remove",{opt:el.dataset.id},"Option removed"))closeModal();else if(el.isConnected)el.disabled=false}});
CHG.eoshow=el=>run("show",{on:el.checked},el.checked?"The customer sees the options now, on the same estimate link.":"The customer does not see the options any more.");
const st=document.createElement("style");
st.textContent=`.eo-o{border:1px solid var(--line);border-radius:8px;padding:9px 11px;margin-bottom:8px}.eo-o.on{border-color:var(--accent);box-shadow:inset 3px 0 0 var(--accent)}.eo-h{display:flex;justify-content:space-between;gap:10px}.eo-a{display:flex;gap:14px;margin-top:5px;font-size:13px}.eo-old{color:var(--bad);margin-top:3px}.eocard .eo-s{display:flex;flex-direction:row;gap:8px;align-items:flex-start;margin-top:4px;font-size:13px;cursor:pointer}.eocard .eo-s input{width:auto;margin:2px 0 0}`;
document.head.appendChild(st);
})();
