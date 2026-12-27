/* Did you ask about (Dec 27, 2026), like the guided surveys of Yembo and Supermove: a line on the Inventory page with the things that are on
   most of our own item lists for a home of this size but not on this one. A forgotten item is a truck that is too small and a price that is too low.
   "Go through them" opens a short list with a number beside each thing; the numbers go through "Type or paste a list" (typelist.js), where the size is picked.
   PCT: how many of 100 lists had it, from 76 item lists of the last year (Studio and 1 Bedroom 32, 2 Bedroom 27, 3 Bedroom and larger 17), counted Dec 27, 2026.
   "Not moving" is remembered in this browser for this job. Nothing is added by itself. */
(function(){
"use strict";
if(typeof ACT==="undefined"||!window.crmInv||!ACT.tlopen||!ACT.tlread)return;
const E=s=>esc(s==null?"":String(s)),FROM=3,MIN=40;
/* key, words on the page, found on the list by, [small, medium, large], text for typelist */
const THINGS=[
 ["boxes","Boxes and bins",/\bbox(?! ?spring)|\bbins?\b|\btotes?\b|dishpack|\bcarton/i,[100,96,100],"medium boxes"],
 ["bed","Beds and mattresses",/\bbeds?\b|mattress|futon/i,[100,93,94],"beds"],
 ["dresser","Dressers",/dresser|armoire|wardrobe closet|chest of|drawer/i,[56,78,94],"dressers"],
 ["sofa","Sofa",/sofa|couch|sectional|loveseat/i,[69,78,65],"sofas"],
 ["tv","TVs",/\btv\b(?! ?stand)|television/i,[69,59,47],"tvs"],
 ["dining","Dining table",/dining table|kitchen table|breakfast|dinette|table set/i,[47,52,71],"dining tables"],
 ["night","Nightstands and end tables",/night ?stand|night table|end table|side table/i,[44,52,59],"nightstands"],
 ["tvstand","TV stand",/tv ?stand|entertainment|credenza|console|media/i,[56,44,41],"tv stands"],
 ["desk","Desk",/\bdesk/i,[47,56,47],"desks"]];
/* seldom written down, so they are only a reminder in the window */
const ALSO="Also ask about the garage, patio, storage unit, closets, mirrors and pictures, and anything heavy such as a piano, safe or gym equipment.";
const size=s=>{s=String(s||"");return /studio|\b1 bed|room or less/i.test(s)?0:/\b2 bed/i.test(s)?1:/\b[3-9] bed/i.test(s)?2:-1};
const WORD=["a studio or 1 bedroom","2 bedrooms","3 bedrooms or more"];
const items=()=>(EST.rooms||[]).flatMap(r=>r.items||[]).filter(i=>num(i.q)>0||num(i.ng)>0);
const HK=()=>"ai_hide_"+P.opp.id,hidden=()=>{try{const a=JSON.parse(localStorage.getItem(HK())||"[]");return Array.isArray(a)?a:[]}catch(_){return []}};
function missing(){if(!P||!P.opp)return [];const z=size(P.opp.move_size),L=items();if(z<0||L.length<FROM)return [];const h=hidden();
  return THINGS.filter(t=>t[3][z]>=MIN&&!h.includes(t[0])&&!L.some(i=>t[2].test(i.n))).sort((a,b)=>b[3][z]-a[3][z])}
window.crmAskItems=()=>{const M=missing();if(!M.length)return "";
  return `<div class="ivban info"><span><b>Did you ask about:</b> ${E(M.slice(0,5).map(t=>t[1]).join(", "))}${M.length>5?" and more":""}?</span> <button class="btn sm" data-act="aiopen">Go through them</button></div>`};
/* what nearly every list has, for the check before sending an estimate (sendcheck.js); nothing when a typed volume sets the price */
window.crmAskMust=()=>num(EST.manual_vol)>0?[]:missing().filter(t=>t[3][size(P.opp.move_size)]>=90).map(t=>t[1].split(" ")[0].toLowerCase());
ACT.aiopen=()=>{const M=missing(),z=size(P.opp.move_size);if(!M.length)return;
  modal(`<h2>Did you ask about these?</h2><p class="mut sml" style="margin:0 0 10px">They are on many of our item lists for ${WORD[z]}, but not on this one.</p>
   <div class="ai-l">${M.map(t=>`<div class="ai-r" data-k="${t[0]}"><span><b>${E(t[1])}</b><small>On ${t[3][z]}% of the lists</small></span><label class="ai-q">How many<input type="number" min="0" max="500" step="1" inputmode="numeric" placeholder="0"></label><label class="ai-n"><input type="checkbox"> Not moving</label></div>`).join("")}</div>
   <p class="sml" style="margin:12px 0 0">${ALSO}</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="aigo">Continue</button></div>`)};
ACT.aigo=async()=>{const add=[],no=hidden();
  $$(".ai-r").forEach(r=>{const t=THINGS.find(x=>x[0]===r.dataset.k),q=Math.round(num($("input[type=number]",r).value));if(q>0)add.push(Math.min(500,q)+" "+t[4]);else if($("input[type=checkbox]",r).checked)no.push(t[0])});
  try{localStorage.setItem(HK(),JSON.stringify([...new Set(no)]))}catch(_){}
  if(!add.length){closeModal();return route()}
  await ACT.tlopen();const b=$("#tl_t");if(!b)return;b.value=add.join("\n");ACT.tlread()};
const st=document.createElement("style");
st.textContent=`.ai-r{display:flex;gap:14px;align-items:center;border-top:1px solid var(--line);padding:9px 0;flex-wrap:wrap}.ai-r>span{flex:1 1 180px;min-width:0}.ai-r small{display:block;opacity:.75}#modal .ai-r label{display:flex;flex-direction:row;gap:8px;align-items:center;margin:0}#modal .ai-q input{width:76px;margin:0}#modal .ai-n input{width:auto;margin:0}`;
document.head.appendChild(st);
})();
