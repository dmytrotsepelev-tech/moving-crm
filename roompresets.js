/* Room presets on the Inventory page (Dec 30, 2026), like Smart Moving: a typical bedroom, kitchen or living room is added with one press,
   after the person has looked at the numbers. The built-in ones use the names of our own item list; an item that is no longer on the list is left out.
   An admin can keep the room that is open as a preset of the company (setting "room_presets": [{name,type,items:[[name,qty]]}]). */
(function(){
"use strict";
if(typeof ACT==="undefined"||!window.crmInv)return;
const I=window.crmInv,E=s=>esc(String(s==null?"":s));
const B=[
 ["Bedroom, queen bed","Bedroom",[["Mattress & Box Spring (Queen)",1],["Wood Bed Frame",1],["Nightstand",2],["Dresser (approx 3' x 5')",1],["Flat Panel TV (32 To 45 Inch)",1],["Floor Lamp (approx 7' tall)",1]]],
 ["Bedroom, king bed","Bedroom",[["Mattress & Box Spring (King)",1],["Wood Bed Frame",1],["Nightstand",2],["Dresser (approx 5' x 5')",1],["Flat Panel TV (46 To 55 Inch)",1],["Floor Lamp (approx 7' tall)",1]]],
 ["Kids room","Kids Room",[["Bunk Bed",1],["Toy Bin",2],["Toy Trunk",1]]],
 ["Living room","Living Room",[["Sofa (3 Seater)",1],["Sofa (Loveseat)",1],["Coffee Table (approx 4' x 2')",1],["End Table (approx 2' x 2')",2],["TV Stand (approx 4' long)",1],["Flat Panel TV (46 To 55 Inch)",1],["Floor Lamp (approx 7' tall)",1],["Rug (7' long rolled)",1]]],
 ["Living room, sectional","Living Room",[["Sofa (4 Seater Sectional)",1],["Arm Chair",1],["Coffee Table (approx 4' x 2')",1],["TV Stand (6' or longer)",1],["Flat Panel TV (Over 55 Inch)",1],["Bookcase (approx 4' x 6')",1],["Rug (9' long rolled)",1]]],
 ["Dining room for 6","Dining Room",[["Dining Table (Seats 6)",1],["Dining Chair",6],["Rug (7' long rolled)",1]]],
 ["Kitchen","Kitchen",[["Kitchen Table",1],["Dining Chair",4],["Microwave",1],["Garbage Can",1]]],
 ["Home office","Office",[["Desk (approx 6' x 2.5')",1],["Office Chair",1],["Bookcase (approx 4' x 6')",1],["File Cabinet (2 Drawer Vertical)",1],["Computer (Medium)",1],["Monitor (approx 2' x 1')",1],["Printer (approx 1.5' cube)",1]]],
 ["Patio","Outdoor",[["Outdoor Table (Seats 4)",1],["Outdoor Chair",4],["Grill (approx 3.5' long)",1]]]];
const adm=()=>BOOT&&BOOT.me&&BOOT.me.role==="admin";
const own=()=>(Array.isArray(SET.room_presets)?SET.room_presets:[]).filter(x=>x&&x.name&&Array.isArray(x.items));
const all=()=>own().map(x=>[x.name,x.type,x.items]).concat(B);
let C=null;
const it=n=>C.byName.get(n),known=L=>L.filter(x=>it(x[0]));
const vol=L=>I.R1(L.reduce((t,x)=>t+x[1]*I.N(it(x[0]).v),0));
let S={i:0,room:""};
const free=t=>{let n=t,k=2;while((EST.rooms||[]).some(r=>r.name===n))n=t+" "+(k++);return n};
/* an open empty room of the same type is filled, otherwise a new room is made */
const target=t=>{const r=(EST.rooms||[]).find(x=>x.name===I.room());return r&&!(r.items||[]).length&&I.roomKind(r.name)===t?r.name:free(t)};
const lines=()=>{const L=known(all()[S.i][2]);return L.map((x,k)=>`<div class="rp-l"><span>${E(x[0])}<small>${I.N(it(x[0]).v)} cuft</small></span><input type="number" min="0" max="99" step="1" inputmode="numeric" data-rp="${k}" value="${x[1]}" aria-label="How many: ${E(x[0])}"></div>`).join("")||'<p class="mut">None of its items are on the item list any more.</p>'};
function sum(){const L=known(all()[S.i][2]),q=[...document.querySelectorAll("[data-rp]")].map((e,k)=>[L[k][0],Math.max(0,Math.min(99,Math.round(I.N(e.value))))]);const e=$("#rp_v");if(e)e.textContent=vol(q)+" cuft";return q.filter(x=>x[1]>0)}
function open(){const P0=all(),m=own().length;
 modal(`<h2 style="margin:0 0 4px">Room presets</h2><p class="mut sml" style="margin:0 0 12px">A typical room, so you do not start from zero. Change the numbers to what the customer has, 0 leaves an item out.</p>
  <div class="rp"><div class="rp-n">${P0.map((x,i)=>`${i===m&&m?'<div class="rp-h">Typical rooms</div>':i===0&&m?'<div class="rp-h">Your presets</div>':""}<button class="${i===S.i?"on":""}" data-act="ivprepick" data-i="${i}">${E(x[0])}<small>${vol(known(x[2]))} cuft</small></button>`).join("")}</div>
  <div class="rp-r"><label>Room name<input id="rp_n" maxlength="60" value="${E(target(P0[S.i][1]))}"></label><div id="rp_l">${lines()}</div><div class="rp-t"><span>Adds</span><b id="rp_v">${vol(known(P0[S.i][2]))} cuft</b></div>${S.i<m&&adm()?'<button class="btn link sml" data-act="ivpredel" style="color:var(--bad)">Delete this preset</button>':""}</div></div>
  <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap">${adm()&&(((EST.rooms||[]).find(r=>r.name===I.room())||{}).items||[]).length?`<button class="btn" data-act="ivpresave" style="margin-right:auto">Keep “${E(I.room())}” as a preset</button>`:""}<button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ivprego">Add room</button></div>`,true)}
document.addEventListener("input",e=>{if(e.target.dataset&&e.target.dataset.rp!=null)sum()});
ACT.ivpre=async()=>{C=await I.cat();if(!C.items.length)return toast("The item list did not load. Try again.",true);const k=I.roomKind(I.room()),i=all().findIndex(x=>x[1]===k);S.i=I.room()&&i>=0?i:0;open()};
ACT.ivprepick=el=>{S.i=+el.dataset.i;open()};
ACT.ivprego=()=>{const t=all()[S.i][1],q=sum();let n=$("#rp_n").value.trim()||free(t);if(!q.length)return toast("Every item is set to 0",true);if(I.roomKind(n)!==t)n+=` (${t})`;
 const r=(EST.rooms||[]).find(x=>x.name===n);if(r&&(r.items||[]).length)return toast("There is already a room with this name",true);
 closeModal();I.add(q.map(x=>({room:n,n:x[0],c:it(x[0]).v,q:x[1]})));ACT.ivroom({dataset:{r:n}});toast(n+" added")};
const keep=async(L,say)=>{try{await api("setting_save",{key:"room_presets",value:L});SET.room_presets=L;closeModal();toast(say)}catch(e){fail(e)}};
ACT.ivpresave=()=>{const r=(EST.rooms||[]).find(x=>x.name===I.room());if(!r)return;const L=(r.items||[]).filter(i=>I.N(i.q)>0&&it(i.n)).map(i=>[i.n,I.N(i.q)]);if(!L.length)return toast("This room has no items from the list",true);
 const n=(window.prompt("Name of the preset",r.name)||"").trim().slice(0,60);if(!n)return;keep(own().filter(x=>x.name!==n).concat([{name:n,type:I.roomKind(r.name),items:L}]),"Preset kept")};
ACT.ivpredel=()=>{const x=own()[S.i];if(x&&confirm(`Delete the preset “${x.name}”? Rooms already on jobs stay.`)){S.i=0;keep(own().filter(y=>y!==x),"Preset deleted")}};
const st=document.createElement("style");st.textContent=".rp{display:grid;grid-template-columns:230px 1fr;gap:20px}.rp-n{display:flex;flex-direction:column;gap:4px;max-height:56vh;overflow:auto}.rp-n button{text-align:left;padding:9px 12px;border:1px solid transparent;border-radius:6px;background:none;color:inherit;cursor:pointer;font:inherit}.rp-n button small,.rp-l small{display:block;color:var(--muted);font-size:12px}.rp-n button:hover{background:var(--panel2)}.rp-n button.on{border-color:var(--link);background:var(--panel2)}.rp-h{font-size:12px;color:var(--muted);margin:8px 0 2px}.rp-l{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid var(--line)}.rp-l input{width:72px;text-align:center}.rp-r label{display:block;margin-bottom:8px}.rp-t{display:flex;justify-content:space-between;padding:10px 0}#rp_l{max-height:44vh;overflow:auto}@media(max-width:640px){.rp{grid-template-columns:1fr}.rp-n{flex-direction:row;max-height:none;overflow-x:auto}.rp-n button{flex:none}.rp-h{display:none}}";document.head.appendChild(st);
})();
