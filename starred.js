/* Starred jobs (#starred, Dec 27, 2026), like the favorites of Salesforce and HubSpot: a star beside the customer's name keeps a job at hand,
   with a short note to yourself. The list is on its own page and at the top of the quick search (Ctrl+K, quickgo.js).
   Kept in this browser for the person who is signed in, so it is personal: nothing is saved on the job and nobody else sees it.
   Loaded before salestab.js draws a job: salestab.js calls window.crmStarBtn in the head of the job. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined"||typeof CHG==="undefined")return;
const E=s=>esc(s==null?"":String(s)),MAX=100,KEY=()=>"crm_star_"+(((BOOT||{}).me||{}).email||"");
const here=()=>(location.hash||"").slice(1)==="starred";
const read=()=>{try{const a=JSON.parse(localStorage.getItem(KEY())||"[]");return Array.isArray(a)?a.filter(x=>x&&x.id):[]}catch(_){return []}};
const write=L=>{try{localStorage.setItem(KEY(),JSON.stringify(L));return true}catch(_){toast("This browser does not let the CRM keep the star",true);return false}};
const face=on=>`<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z" fill="${on?"#e0a02e":"none"}" stroke="${on?"#e0a02e":"currentColor"}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const btn=(id,on)=>`<button class="sr-b" data-act="srstar" data-id="${E(id)}" aria-pressed="${on}" title="${on?"Take the star off":"Star this job"}" aria-label="${on?"Take the star off":"Star this job"}">${face(on)}</button>`;
window.crmStarBtn=o=>{const L=read(),x=L.find(y=>y.id===o.id);
  /* the name can change after the star was given */
  if(x&&(x.name!==(o.customer_name||"")||x.q!==o.quote_number)){x.name=o.customer_name||"";x.q=o.quote_number;try{localStorage.setItem(KEY(),JSON.stringify(L))}catch(_){}}
  return btn(o.id,!!x)};
window.crmStars=read;
ACT.srstar=el=>{const id=el.dataset.id;let L=read();const on=L.some(x=>x.id===id);
  if(on)L=L.filter(x=>x.id!==id);
  else{const o=P&&P.opp;if(!o||o.id!==id)return;if(L.length>=MAX)return toast("You have "+MAX+" starred jobs. Take a star off first.",true);L.unshift({id,q:o.quote_number,name:o.customer_name||"",note:"",at:new Date().toISOString()})}
  if(!write(L))return;if(here())return draw();
  el.innerHTML=face(!on);el.setAttribute("aria-pressed",!on);el.title=on?"Star this job":"Take the star off";el.setAttribute("aria-label",el.title);toast(on?"Star taken off":"Starred. Your starred jobs are under Ctrl+K, Starred jobs.")};
CHG.srnote=el=>{const L=read(),x=L.find(y=>y.id===el.dataset.id);if(!x)return;x.note=el.value.trim().slice(0,300);if(write(L))toast("Note kept")};
function draw(){const L=read();
  $("#view").innerHTML=ph("Sales","Starred jobs","")+`<div class="card"><p class="mut sml" style="margin:0 0 6px">Only you see this list, and only in this browser. The notes are not saved on the job.</p>
  ${L.length?L.map(x=>`<div class="sr-r">${btn(x.id,true)}<div class="sr-n"><a href="#opp" data-act="open" data-id="${E(x.id)}">${E(x.name||"(no name)")}</a><small>#${E(x.q)}, starred ${sdate(String(x.at||"").slice(0,10))}</small></div><input data-chg="srnote" data-id="${E(x.id)}" maxlength="300" value="${E(x.note)}" placeholder="Note to yourself" aria-label="Note about ${E(x.name||"this job")}"></div>`).join(""):'<p>No starred jobs yet. Open a job and press the star beside the customer\'s name.</p>'}</div>`}
VIEWS.starred=async()=>{$$("#rail a,#nav a").forEach(a=>a.classList.remove("on"));draw()};
const st=document.createElement("style");
st.textContent=`.sr-b{background:none;border:0;padding:4px;cursor:pointer;color:inherit;line-height:0;border-radius:4px}.sr-r{display:flex;gap:12px;align-items:center;border-top:1px solid var(--line);padding:9px 0;flex-wrap:wrap}.sr-n{flex:0 1 260px;min-width:0}.sr-n small{display:block;opacity:.75}.sr-r input{flex:1 1 240px;min-width:0;margin:0}`;
document.head.appendChild(st);
if(here()&&BOOT&&$("#view"))setTimeout(()=>{try{route()}catch(_){}},50);
})();
