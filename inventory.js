/* ============ Inventory — Smart Moving's inventory screen, plus a link customers can fill in.
   Office: VIEWS.inventory (Back to opportunity · Rooms/Items/CP/PBO/Volume/Weight · Summary or a room ·
   search the whole item catalog · Sort · Short Codes · item cards with − qty + · edit any item · custom items ·
   Carrier Pack / Pack by Owner counts). The catalog (412 items, 8 room types with categories, short codes,
   cu ft) is Elite's own Smart Moving item list, copied once into inv-catalog.json.
   Customer: link "?i=<portal token>" opens a phone-friendly page to add rooms and items; it saves into
   extra.customer_inventory through crm_portal_inventory, and its Save button puts the list on the job
   (the old list is kept in extra.inv_backup). That page is invlink.js. No texts or emails are sent from here. ============ */
(function(){
"use strict";
const N=v=>{const n=parseFloat(v);return isFinite(n)?n:0};
const R1=v=>Math.round(N(v)*10)/10;
const LBPC=()=>N((typeof SET!=="undefined"&&SET.tariff&&SET.tariff.lb_per_cuft)||7)||7;
let CAT=null;
async function cat(){if(CAT)return CAT;for(let t=0;t<3&&!CAT;t++){try{const r=await fetch("inv-catalog.json?v=2");if(r.ok)CAT=await r.json()}catch(e){}if(!CAT)await new Promise(z=>setTimeout(z,600))}if(!CAT)return {items:[],rooms:[],boxes:[],packs:[],byId:new Map(),byName:new Map(),byCode:new Map()};
  await new Promise(z=>{const im=new Image();im.onload=()=>z();im.onerror=()=>{sprOk=false;z()};im.src=SPR;setTimeout(z,2500)});
  CAT.boxes=(CAT.boxes||[]).map(id=>CAT.items.find(i=>i.id===id)).filter(Boolean);
  CAT.byId=new Map(CAT.items.map(i=>[i.id,i]));CAT.byName=new Map(CAT.items.map(i=>[full(i),i]));CAT.byCode=new Map(CAT.items.filter(i=>i.sc!=null).map(i=>[String(i.sc),i]));
  /* Smart Moving's Carrier Pack (CP) and Pack by Owner (PBO) boxes, from its materials list */
  const pk=k=>(CAT.packs||[]).map(m=>({...m,n:`${m.n} (${k})`}));CAT.cp=pk("CP");CAT.pbo=pk("PBO");CAT.cp.concat(CAT.pbo).forEach(i=>CAT.byName.set(full(i),i));return CAT}
const full=i=>i.d?`${i.n} (${i.d})`:i.n;
const split=n=>{const m=String(n||"").match(/^(.*?\((?:CP|PBO)\))(?:\s*\((.*)\))?$/)||String(n||"").match(/^(.*?)\s*\((.*)\)$/);return m?{n:m[1],d:m[2]||""}:{n:String(n||""),d:""}};
/* Smart Moving's own item pictures: one 2200x2200 sheet (20x20 tiles of 110px); each catalog item has p=[col,row].
   It is in the public bucket (crm-public/inventory/items.webp) so the customer link, which has no sign-in, shows the same pictures.
   Smart Moving has no picture for 22 items and for custom items. */
const SPR=(typeof CFG!=="undefined"?CFG.url:"")+"/storage/v1/object/public/crm-public/inventory/items.webp";
let sprOk=true;
const kind=n=>{const c=CAT.byName.get(n);if(c&&c.g)return c.g;CAT.rx=CAT.rx||(CAT.rules||[]).map(([p,i])=>[new RegExp(p,"i"),i]);return (CAT.rx.find(([re])=>re.test(n))||[])[1]||"package-variant-closed"};
/* z = size on screen; 55 is half a tile, so a phone screen shows it pixel for pixel. An item with no picture of its own borrows
   the picture of the same kind of item ("Gaming Desk" shows a desk), then the drawn icon. */
const pic=(n,z)=>{const c=CAT.byName.get(n),k=kind(n),p=(c&&c.p)||(CAT.ip||{})[k];if(sprOk&&Array.isArray(p)){const g=CAT.grid||20;return `<span class="ivspr" style="width:${z}px;height:${z}px;background-image:url('${SPR}');background-size:${g*z}px ${g*z}px;background-position:-${p[0]*z}px -${p[1]*z}px" aria-hidden="true"></span>`}
  const d=(CAT.icons||{})[k];return d?`<svg class="ivgl" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${d}"/></svg>`:""};
const wt=it=>N(it.lb)>0?N(it.lb):N(it.c)*LBPC();
const css=document.createElement("style");
css.textContent=`
.ivx{font-size:14px}.ivx .ivtop{display:flex;align-items:flex-start;gap:16px;margin-bottom:14px}.ivx .ivback{font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#306eba;cursor:pointer;display:inline-flex;align-items:center;gap:4px;margin-bottom:8px}
.ivx h1{font-size:20px;font-weight:400;margin:0}.ivx .ivfor{font-size:12px;color:rgba(0,0,0,.6)}.ivx .sp{flex:1}
.ivx .ivstats{display:flex;gap:20px;align-items:flex-end}.ivx .ivstats div{text-align:left}.ivx .ivstats span{display:block;font-size:9.5px;letter-spacing:.12em;color:rgba(0,0,0,.55);text-transform:uppercase}.ivx .ivstats b{font-size:13px;font-weight:500}.ivx .ivstats .big b{font-size:19px;font-weight:400}
.ivx .ivbar{display:flex;align-items:center;gap:14px;background:#fff;box-shadow:0 2px 2px rgba(0,0,0,.2);border-radius:4px 4px 0 0;padding:10px 16px}.ivx .ivbar select.room{font-size:15px;color:#306eba;border:0;background:transparent;font-weight:500;cursor:pointer;max-width:240px}
.ivx .ivbar input[type=search]{border:1px solid #306eba;border-radius:3px;padding:7px 10px;font-size:13px;width:200px}.ivx .lnk{color:#306eba;cursor:pointer;font-size:13px;background:none;border:0;padding:0}
.ivx .ivbody{display:grid;grid-template-columns:150px minmax(0,1fr);gap:16px;background:#fff;box-shadow:0 2px 2px rgba(0,0,0,.2);border-radius:0 0 4px 4px;padding:14px 16px 24px;border-top:1px solid #e8ebef}
.ivx .ivnav{display:flex;flex-direction:column;background:#f6f8fa;border-radius:3px;padding:4px 0;align-self:start}.ivx .ivnav a{padding:6px 10px;font-size:12.5px;color:#306eba;cursor:pointer;border-left:2px solid transparent}.ivx .ivnav a b{float:right;font-weight:600;font-size:11.5px;color:#222}.ivx .ivnav a.on{border-left-color:#306eba;color:#222}
.ivx .ivrh{display:flex;align-items:center;gap:10px;margin:6px 0 10px}.ivx .ivrh h3{font-size:15px;font-weight:400;margin:0}.ivx .ivrh .m{font-size:12px;color:rgba(0,0,0,.6)}
.ivx .ivcats{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:rgba(0,0,0,.55);margin:14px 0 8px}
.ivx .ivgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.ivx .ivcard{border:1px solid #dfe3e8;border-radius:3px;background:#fff;display:flex;flex-direction:column;min-height:118px}.ivx .ivcard:not(.zero){border-color:#306eba;box-shadow:inset 0 0 0 1px #306eba}.ivx .ivcard.zero .ft .q{color:rgba(0,0,0,.45)}
.ivx .ivcard .hd{display:flex;gap:6px;padding:9px 10px 0}.ivx .ivcard .nm{color:#306eba;font-size:14px;cursor:pointer;line-height:1.25}.ivx .ivcard .sc{margin-left:auto;font-size:11px;color:rgba(0,0,0,.55)}
.ivx .ivcard .ds{padding:2px 10px 0;font-size:12px;color:rgba(0,0,0,.65);min-height:15px}.ivx .ivcard .im{margin:auto 10px 4px auto;font-size:34px;line-height:1}.ivspr{display:block;background-repeat:no-repeat}.ivgl{display:block;width:44px;height:44px;fill:#7b93b0}
.ivx .ivcard .ft{display:flex;align-items:center;gap:6px;border-top:1px solid #eef0f3;padding:5px 8px 5px 10px;font-size:11px;color:rgba(0,0,0,.6)}.ivx .ivcard .ft .q{min-width:26px;text-align:center;font-size:15px;color:#306eba}
.ivx .st{width:22px;height:22px;border-radius:50%;border:0;cursor:pointer;font-size:15px;line-height:22px;padding:0}.ivx .st.m{background:#eef0f3;color:#999}.ivx .st.p{background:#e1efff;color:#306eba}.ivx .ng{font-size:10px;color:#b45309;margin-left:2px}
.ivx .ivadd{border:1px dashed #b9c3cf;border-radius:3px;padding:10px;display:flex;flex-direction:column;gap:6px;min-height:118px}.ivx .ivadd input{border:1px solid #d5dbe2;border-radius:3px;padding:5px 7px;font-size:12.5px}
.ivx .ivban{background:#fff6e5;border-left:3px solid #e0a000;padding:9px 12px;margin:0 0 12px;font-size:13px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}.ivx .ivban.info{background:#e1efff;border-color:#306eba}
.ivx .ivempty{padding:24px;color:rgba(0,0,0,.55);text-align:center}
.ivx table.pk{width:100%;border-collapse:collapse}.ivx table.pk td,.ivx table.pk th{border-bottom:1px solid #eef0f3;padding:7px 6px;font-size:13px;text-align:left}.ivx table.pk th{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:rgba(0,0,0,.55)}`;
document.head.appendChild(css);

/* ---------- office editor ---------- */
const IV={room:"",q:"",sort:"updated",nav:"inv",cat:"all",codes:false};
function stats(){const rooms=EST.rooms||[];let items=0,vol=0,w=0,cp=0,pbo=0;rooms.forEach(r=>(r.items||[]).forEach(i=>{items+=N(i.q);vol+=N(i.q)*N(i.c);w+=N(i.q)*wt(i);cp+=N(i.cp)+(/\(CP\)/.test(i.n)?N(i.q):0);pbo+=N(i.pbo)+(/\(PBO\)/.test(i.n)?N(i.q):0)}));
  return {rooms:rooms.filter(r=>(r.items||[]).some(i=>N(i.q)>0)).length||rooms.length,items,vol:R1(vol),w:Math.round(w),cp,pbo}}
/* which of Smart Moving's 8 room types a room is: "Bedroom 2", "Master Bedroom", "Garage" and "Johnny's Room (Kids Room)" all find their item list */
const KINDS=[[/kid|child|nursery|baby|play ?room/i,"Kids Room"],[/bed ?room|master|guest|primary/i,"Bedroom"],[/dining|breakfast/i,"Dining Room"],[/kitchen|pantry|laundry|\bbar\b/i,"Kitchen"],[/living|family|great room|den\b|lounge|media/i,"Living Room"],[/office|study|library/i,"Office"],[/out ?door|patio|yard|garden|balcony|deck/i,"Outdoor"]];
function roomKind(name){const s=String(name||"").trim(),t=["Bedroom","Dining Room","Kids Room","Kitchen","Living Room","Office","Other","Outdoor"];
  const inside=(s.match(/\(([^()]*)\)(?:\s+\d+)?$/)||[])[1],eq=x=>t.find(y=>y.toLowerCase()===String(x||"").trim().toLowerCase());
  const e=eq(inside)||eq(s.replace(/\s+\d+$/,""));if(e)return e;for(const [re,k] of KINDS)if(re.test(s))return k;return "Other"}
function cardHtml(room,it,i){const s=split(it.n),q=N(it.q),c=CAT.byName.get(it.n)||{};
  return `<div class="ivcard ${q?"":"zero"}"><div class="hd"><span class="nm" data-act="ivedit" data-r="${esc(room)}" data-n="${esc(it.n)}" title="Edit item">${esc(s.n)}</span><span class="sc">${c.sc??it.code??"--"}</span></div>
   <div class="ds">${esc(s.d)}${N(it.ng)?`<span class="ng">· ${N(it.ng)} not going</span>`:""}</div><div class="im">${pic(it.n,55)}</div>
   <div class="ft"><span>${R1(it.c)} cuft ${Math.round(wt(it))} lbs</span><span class="sp" style="flex:1"></span><button class="st m" data-act="ivq" data-r="${esc(room)}" data-n="${esc(it.n)}" data-c="${N(it.c)}" data-d="-1" aria-label="Less">−</button><span class="q" data-act="ivedit" data-r="${esc(room)}" data-n="${esc(it.n)}" title="Type a number, volume, weight or notes" style="cursor:pointer">${q}</span><button class="st p" data-act="ivq" data-r="${esc(room)}" data-n="${esc(it.n)}" data-c="${N(it.c)}" data-d="1" aria-label="More">+</button></div></div>`}
function sortItems(a){if(IV.sort==="name")return a.slice().sort((x,y)=>x.n.localeCompare(y.n));if(IV.sort==="vol")return a.slice().sort((x,y)=>N(y.q)*N(y.c)-N(x.q)*N(x.c));return a.slice().reverse()}
function roomBlock(r){const v=(r.items||[]).reduce((t,i)=>t+N(i.q)*N(i.c),0),w=(r.items||[]).reduce((t,i)=>t+N(i.q)*wt(i),0),have=(r.items||[]).filter(i=>N(i.q)>0);if(!have.length)return "";
  return `<div class="ivrh"><h3>${esc(r.name)}</h3><span class="m">${R1(v)} cuft&nbsp; ${Math.round(w)} lbs</span><button class="lnk" data-act="ivclear" data-r="${esc(r.name)}">Clear Items</button></div><div class="ivgrid">${sortItems(have).map(i=>cardHtml(r.name,i)).join("")}</div>`}
/* the left list of a room, like Smart Moving: Selected Only, Carrier Pack, Pack by Owner, then the room type's categories */
function roomCats(r){const RT=CAT.rooms.find(x=>x.name===roomKind(r.name));return [{id:"cp",name:"Carrier Pack",its:CAT.cp},{id:"pbo",name:"Pack by Owner",its:CAT.pbo},{id:"box",name:"Boxes & Bins",its:CAT.boxes}]
  .concat((RT?RT.cats:[]).map((c,i)=>({id:"k"+i,name:c.name,its:c.ids.map(id=>CAT.byId.get(id)).filter(Boolean)}))).filter(c=>c.its.length)}
function catNav(r){const have=new Map((r.items||[]).map(i=>[i.n,N(i.q)])),n=a=>{const t=a.reduce((x,i)=>x+(have.get(full(i))||0),0);return t?` <b>${t}</b>`:""},a=(id,name,x)=>`<a class="${IV.cat===id?"on":""}" data-act="ivcat" data-n="${id}">${esc(name)}${x||""}</a>`;
  return a("all","All Categories")+a("sel","Selected Only",` <b>${(r.items||[]).reduce((t,i)=>t+N(i.q),0)||""}</b>`)+roomCats(r).map(c=>a(c.id,c.name,n(c.its))).join("")+a("every","All Items")}
function roomView(r){
  const have=new Map((r.items||[]).map(i=>[i.n,i])),q=IV.q.toLowerCase(),C=roomCats(r),card=i=>cardHtml(r.name,have.get(full(i))||{n:full(i),c:i.v,q:0,lb:N(i.w)});
  const sec=(name,its)=>its.length?`<div class="ivcats">${esc(name)}</div><div class="ivgrid">${its.map(card).join("")}</div>`:"";
  let out="";
  if(q){const hits=CAT.items.concat(CAT.cp,CAT.pbo).filter(i=>(full(i)+" "+(i.sc??"")).toLowerCase().includes(q)).slice(0,120);
    out=sec(`Search results (${hits.length})`,hits)||'<div class="ivempty">No item matches. Add it as a custom item below.</div>'}
  else if(IV.cat==="sel"){const its=(r.items||[]).filter(i=>N(i.q)>0||N(i.ng)>0);out=its.length?`<div class="ivcats">Selected Only</div><div class="ivgrid">${sortItems(its).map(i=>cardHtml(r.name,i)).join("")}</div>`:'<div class="ivempty">Nothing selected in this room yet. Pick a category on the left.</div>'}
  else if(IV.cat==="every")out=sec(`All Items (${CAT.items.length})`,CAT.items.slice().sort((x,y)=>x.n.trim().toLowerCase().localeCompare(y.n.trim().toLowerCase())));
  else if(IV.cat!=="all"&&C.some(c=>c.id===IV.cat)){const c=C.find(x=>x.id===IV.cat);out=sec(c.name,c.its)}
  else{const L=C.filter(c=>c.id!=="cp"&&c.id!=="pbo"),seen=new Set(L.flatMap(c=>c.its.map(full)));
    const extra=(r.items||[]).filter(i=>!seen.has(i.n));if(extra.length)out=`<div class="ivcats">In this room</div><div class="ivgrid">${extra.map(i=>cardHtml(r.name,i)).join("")}</div>`;
    out+=L.map(c=>sec(c.name,c.its)).join("")}
  return `<div class="ivrh"><h3>${esc(r.name)}</h3><span class="m">${R1((r.items||[]).reduce((t,i)=>t+N(i.q)*N(i.c),0))} cuft</span><button class="lnk" data-act="ivclear" data-r="${esc(r.name)}">Clear Items</button><button class="lnk" data-act="ivdelroom" data-r="${esc(r.name)}" style="color:#c62828">Remove room</button></div>${out}
   <div class="ivcats">Custom item</div><div class="ivgrid"><div class="ivadd"><input id="iv_cn" placeholder="Item name"><input id="iv_cd" placeholder="Description (size, notes)"><div style="display:flex;gap:6px"><input id="iv_cc" type="number" min="0" step="any" placeholder="cu ft" style="width:80px"><input id="iv_cq" type="number" min="1" value="1" style="width:60px" title="Quantity"></div><button class="btn sm pri" data-act="ivcustom">Add to ${esc(r.name)}</button></div></div>`}
function packView(kind){const L=[];(EST.rooms||[]).forEach(r=>(r.items||[]).filter(i=>N(i.q)>0).forEach(i=>L.push([r,i])));
  const lab=kind==="cp"?"Carrier Pack":"Pack by Owner";
  return `<div class="ivrh"><h3>${lab}</h3><span class="m">How many of each item ${kind==="cp"?"our crew packs":"the customer packs"}. Packing charges are set on the estimate.</span></div>
   ${L.length?`<table class="pk"><tr><th>Room</th><th>Item</th><th>Going</th><th>${lab}</th></tr>${L.map(([r,i])=>`<tr><td>${esc(r.name)}</td><td>${esc(i.n)}</td><td>${N(i.q)}</td><td><button class="st m" data-act="ivpk" data-k="${kind}" data-r="${esc(r.name)}" data-n="${esc(i.n)}" data-d="-1">−</button> <b style="display:inline-block;min-width:22px;text-align:center">${N(i[kind])}</b> <button class="st p" data-act="ivpk" data-k="${kind}" data-r="${esc(r.name)}" data-n="${esc(i.n)}" data-d="1">+</button></td></tr>`).join("")}</table>`:'<div class="ivempty">Add items first.</div>'}`}
function custBanner(){const ci=((P.opp.extra||{}).customer_inventory);if(!ci||!ci.saved_at)return "";const applied=ci.applied_at&&ci.applied_at>=ci.saved_at;
  return `<div class="ivban ${applied?"info":""}">${applied?"Customer inventory is on the job":"<b>The customer started a list but has not pressed Save yet</b>"} · ${N(ci.items)} items, ${R1(ci.cuft)} cuft · ${esc(new Date(ci.saved_at).toLocaleString("en-US",{timeZone:"America/Los_Angeles"}))}${ci.note?` · “${esc(ci.note)}”`:""}<span class="sp" style="flex:1"></span>${applied?"":`<button class="btn sm pri" data-act="ivapply">Use the customer's list</button>`}<button class="btn sm" data-act="ivcompare">Compare</button></div>`}
/* never more packed than going */
const packCap=it=>["cp","pbo"].forEach(k=>{if(N(it[k])>N(it.q)){if(N(it.q))it[k]=N(it.q);else delete it[k]}});
let IV_PEND=null;function ivAsk(title,html,ok,fn){IV_PEND=fn;modal(`<h2>${esc(title)}</h2><p style="margin:0">${html}</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ivaskgo">${esc(ok)}</button></div>`)}
const OLD_INV=VIEWS.inventory;
VIEWS.inventory=async()=>{try{return await newInv()}catch(e){console.warn("inventory.js",e);if(typeof OLD_INV==="function")return OLD_INV();throw e}};
async function newInv(){
  if(!$(".ivx"))IV.sidFor=null; /* a new visit to this page = a new entry in the history */
  if(!P||P.opp.id!==ST.oppId)await loadJob();CALC=calcEstimate(EST,P.opp);await cat();if(window.crmTypeList)await crmTypeList.ready();
  EST.rooms=EST.rooms||[];const cur=EST.rooms.find(r=>r.name===IV.room);if(!cur)IV.room="";const S=stats();
  const types=CAT.rooms.map(r=>r.name).concat(roomList().filter(x=>!CAT.rooms.some(r=>r.name===x)));
  let main;
  if(IV.nav!=="inv")main=packView(IV.nav);
  else if(cur)main=roomView(cur);
  else{const q=IV.q.toLowerCase();if(q){const hits=CAT.items.filter(i=>(full(i)+" "+(i.sc??"")).toLowerCase().includes(q)).slice(0,60);
      main=`<div class="ivban info">Pick a room first (top left), then tap + on the items. Matches: ${hits.slice(0,12).map(i=>esc(full(i))).join(", ")}${hits.length>12?"…":""}</div>`}
    else main=EST.rooms.map(roomBlock).join("")||`<div class="ivempty">No items yet. Pick a room in the box above (for example Bedroom), then tap + on each item.</div>`}
  $("#view").innerHTML=`<div class="ivx"><div class="ivtop"><div><a class="ivback" data-act="backest">‹ Back to opportunity</a><h1>Inventory</h1><div class="ivfor">For ${esc(P.opp.customer_name||(P.smx&&P.smx.cust)||"")} · #${P.opp.quote_number} <span id="es_ind"></span></div></div><span class="sp"></span>
    <div class="ivstats" id="inv_stats"><div><span>Rooms</span><b>${S.rooms}</b></div><div><span>Items</span><b>${S.items}</b></div><div><span>CP</span><b>${S.cp}</b></div><div><span>PBO</span><b>${S.pbo}</b></div><div class="big"><span>Volume</span><b>${S.vol} cuft</b></div><div class="big"><span>Weight</span><b>${S.w.toLocaleString()} lbs</b></div></div><div class="ivstats"><div class="big" id="iv_price" title="Estimated total, re-rated from this list"><span>Price</span><b>${money(CALC.total)}</b></div></div></div>
   ${custBanner()}${window.crmTypeList?crmTypeList.strip():""}${window.crmAskItems?crmAskItems():""}
   ${N(EST.manual_vol)>0?`<div class="ivban">The estimate uses a typed-in volume of ${N(EST.manual_vol)} cuft, not this item list (${S.vol} cuft). <button class="btn sm" data-act="invusetotal">Use the item list instead</button></div>`:""}
   <div class="ivbar"><select class="room" data-chg="ivroomsel" aria-label="Room"><option value="">Summary</option>${EST.rooms.map(r=>`<option ${cur===r?"selected":""}>${esc(r.name)}</option>`).join("")}<optgroup label="Add room">${types.map(t=>`<option value="+${esc(t)}">+ ${esc(t)}</option>`).join("")}</optgroup></select>
    <input type="search" placeholder="Search..." value="${esc(IV.q)}" data-chg="ivsearch" aria-label="Search items"><button class="lnk" data-act="ivsort">⇅ Sort: ${IV.sort==="name"?"Name":IV.sort==="vol"?"Volume":"Last Updated"}</button>
    <span class="sp"></span>${IV.codes?`<input id="iv_code" placeholder="Short code" style="width:90px;border:1px solid #d5dbe2;border-radius:3px;padding:6px"><input id="iv_codeq" type="number" value="1" min="1" style="width:56px;border:1px solid #d5dbe2;border-radius:3px;padding:6px"><button class="btn sm" data-act="ivcodeadd">Add</button>`:""}${ACT.tlopen?`<button class="btn sm" data-act="tlopen">Type or paste a list</button>`:""}<button class="lnk" data-act="ivcodes">ⓘ Short Codes</button><button class="btn sm" data-act="ivlink" title="Copy a link the customer can use to fill in their inventory">Customer inventory link</button></div>
   <div class="ivbody"><div class="ivnav">${cur&&IV.nav==="inv"?catNav(cur):`<a class="${IV.nav==="inv"?"on":""}" data-act="ivnav" data-n="inv">Inventory</a><a class="${IV.nav==="cp"?"on":""}" data-act="ivnav" data-n="cp">Carrier Pack</a><a class="${IV.nav==="pbo"?"on":""}" data-act="ivnav" data-n="pbo">Pack by Owner</a>`}</div><div>${main}</div></div></div>`;
}
const newSid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
function priceLine(){const e=$("#iv_price");if(e&&CALC)e.innerHTML=`<span>Price</span><b>${money(CALC.total)}</b>`}
function rm(name,create){let r=EST.rooms.find(x=>x.name===name);if(!r&&create){r={name,items:[]};EST.rooms.push(r)}return r}
/* every change here goes to the history in the Sales tab (one entry per visit, written by the database) and re-rates the charges */
function changed(){const o=P.opp,was=CALC||{},wi=was.inv||{};if(!EST.inv_sid||IV.sidFor!==EST.inv_sid)EST.inv_sid=IV.sidFor=newSid();
  if(N(EST.manual_vol)>0&&N(wi.inv)>0&&Math.abs(N(EST.manual_vol)-N(wi.inv))<=1)EST.manual_vol=""; /* typed volume was just this list's total: follow the list */
  if(typeof window.crmInvRerate==="function")try{window.crmInvRerate(N(was.vol),N(wi.up))}catch(e){console.warn("re-rate",e)}
  IV.dirty=true;queueSave();priceLine();const nv=$(".ivx .ivnav"),cr=EST.rooms.find(r=>r.name===IV.room);if(nv&&cr&&IV.nav==="inv")nv.innerHTML=catNav(cr);const S=stats();const e=$("#inv_stats");if(e)e.querySelectorAll("b").forEach((b,i)=>{b.textContent=[S.rooms,S.items,S.cp,S.pbo,S.vol+" cuft",S.w.toLocaleString()+" lbs"][i]})}
Object.assign(CHG,{
 /* a new room: its type, and the name the customer uses for it ("Johnny's Room"). roomKind() finds the item list by the type in brackets */
 ivroomsel:el=>{const v=el.value;if(v.startsWith("+")){const type=v.slice(1);let name=type,n=2;while(EST.rooms.some(r=>r.name===name))name=type+" "+(n++);el.value=IV.room;
   modal(`<h2>Add room</h2><label style="display:block">Room name<input id="iv_rn" data-enter="ivroomadd" maxlength="60" value="${esc(name)}"></label><p class="mut sml" style="margin:6px 0 0">Room type: ${esc(type)}. Keep the name or type what the customer calls it.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" id="iv_ra" data-act="ivroomadd" data-t="${esc(type)}">Add Room</button></div>`);
   const i=$("#iv_rn");i.focus();i.select();return}IV.room=v;IV.q="";IV.nav="inv";IV.cat="all";route()},
 ivsearch:el=>{IV.q=el.value;route();setTimeout(()=>{const s=$('.ivx input[type=search]');if(s){s.focus();s.setSelectionRange(s.value.length,s.value.length)}},0)}
});
/* Enter in the search box adds one of the item with that short code, or of the first item shown; Enter twice adds two */
document.addEventListener("keydown",e=>{const s=e.target;if(e.key!=="Enter"||!s.matches||!s.matches(".ivx .ivbar input[type=search]")||!s.value.trim())return;e.preventDefault();
  if(s.value!==IV.q)CHG.ivsearch(s);if(!IV.room)return toast("Pick a room first",true);
  setTimeout(()=>{const c=CAT.byCode.get(s.value.trim()),card=c?[...document.querySelectorAll(".ivx .ivcard .st.p")].find(b=>b.dataset.n===full(c)):document.querySelector(".ivx .ivcard .st.p");
    if(!card&&!c)return toast("No item matches",true);const n=c?full(c):card.dataset.n;ACT.ivq(card||{dataset:{r:IV.room,n,c:c.v,d:"1"},closest:()=>null});toast("Added "+n)},0)});
Object.assign(ACT,{
 ivroomadd:()=>{const type=$("#iv_ra").dataset.t;let name=$("#iv_rn").value.trim();if(!name)return toast("Type a room name",true);if(roomKind(name)!==roomKind(type))name+=` (${type})`;
   if(EST.rooms.some(r=>r.name===name))return toast("There is already a room with this name",true);EST.rooms.push({name,items:[]});IV.room=name;IV.q="";IV.nav="inv";IV.cat="all";closeModal();queueSave();route()},
 ivq:el=>{const r=rm(el.dataset.r,true);let it=r.items.find(i=>i.n===el.dataset.n);if(!it){const c=CAT.byName.get(el.dataset.n);it={n:el.dataset.n,c:N(el.dataset.c),q:0};if(c&&N(c.w))it.lb=N(c.w);if(c&&c.sc!=null)it.code=c.sc;r.items.push(it)}
   it.q=Math.max(0,N(it.q)+ +el.dataset.d);packCap(it);if(!it.q&&!N(it.ng))r.items=r.items.filter(i=>i!==it);
   const card=el.closest(".ivcard");if(card){card.querySelector(".q").textContent=it.q;card.classList.toggle("zero",!it.q)}changed()},
 ivpk:el=>{const r=rm(el.dataset.r);const it=r&&r.items.find(i=>i.n===el.dataset.n);if(!it)return;const k=el.dataset.k;it[k]=Math.max(0,Math.min(N(it.q),N(it[k])+ +el.dataset.d));changed();route()},
 ivclear:el=>{const r=rm(el.dataset.r);if(!r)return;ivAsk("Clear items",`Remove every item from <b>${esc(r.name)}</b>?`,"Clear Items",()=>{r.items=[];changed();route()})},
 ivdelroom:el=>{const r=rm(el.dataset.r);if(!r)return;const go2=()=>{EST.rooms=EST.rooms.filter(x=>x!==r);IV.room="";changed();route()};if(!(r.items||[]).length)return go2();ivAsk("Remove room",`Remove the room <b>${esc(r.name)}</b> and its items?`,"Remove Room",go2)},
 ivaskgo:()=>{const f=IV_PEND;IV_PEND=null;closeModal();if(f)f()},
 ivcustom:()=>{const n=$("#iv_cn").value.trim(),d=$("#iv_cd").value.trim(),c=N($("#iv_cc").value),q=Math.max(1,N($("#iv_cq").value)||1);if(!n||!(c>0))return toast("Type the item name and its cubic feet",true);
   const r=rm(IV.room,true),name=d?`${n} (${d})`:n;const ex=r.items.find(i=>i.n===name);if(ex)ex.q=N(ex.q)+q;else r.items.push({n:name,c,q,custom:true});changed();route();toast("Added "+name)},
 ivsort:()=>{IV.sort=IV.sort==="updated"?"name":IV.sort==="name"?"vol":"updated";route()},
 ivcat:el=>{IV.cat=el.dataset.n;IV.q="";route()},
 ivnav:el=>{IV.nav=el.dataset.n;route()},
 ivcodes:()=>{IV.codes=!IV.codes;route()},
 ivcodeadd:()=>{const c=CAT.byCode.get(String($("#iv_code").value).trim()),q=Math.max(1,N($("#iv_codeq").value)||1);if(!c)return toast("No item has that short code",true);if(!IV.room)return toast("Pick a room first",true);
   const r=rm(IV.room,true),name=full(c);const it=r.items.find(i=>i.n===name);if(it)it.q=N(it.q)+q;else r.items.push({n:name,c:c.v,q,...(N(c.w)?{lb:N(c.w)}:{}),code:c.sc});changed();route();toast(`Added ${q} × ${name}`)},
 ivedit:el=>{const r=rm(el.dataset.r,true);let it=r.items.find(i=>i.n===el.dataset.n);const s=split(el.dataset.n),c=CAT.byName.get(el.dataset.n)||{};const cur=it||{n:el.dataset.n,c:c.v||0,q:0,lb:N(c.w)};
   modal(`<h2>${esc(s.n)}</h2><p class="mut sml" style="margin:0 0 10px">${esc(r.name)}${c.sc!=null?" · short code "+c.sc:""}</p><div class="ivgrid">
    <label>Name<input id="ie_n" value="${esc(s.n)}"></label><label>Description<input id="ie_d" value="${esc(s.d)}"></label>
    <label>Cu ft (each)<input id="ie_c" type="number" step="any" min="0" value="${esc(N(cur.c))}"></label><label>Lbs (each, blank = cu ft × ${LBPC()})<input id="ie_lb" type="number" step="any" min="0" value="${N(cur.lb)>0?esc(N(cur.lb)):""}"></label>
    <label>Going<input id="ie_q" type="number" min="0" value="${N(cur.q)}"></label><label>Not going<input id="ie_ng" type="number" min="0" value="${N(cur.ng)}"></label>
    <label class="w2">Notes<input id="ie_no" value="${esc(cur.note||"")}"></label></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ieditgo" data-r="${esc(r.name)}" data-n="${esc(el.dataset.n)}">Save</button></div>`)},
 ieditgo:el=>{const r=rm(el.dataset.r,true);let it=r.items.find(i=>i.n===el.dataset.n);if(!it){it={n:el.dataset.n};r.items.push(it)}
   const n=$("#ie_n").value.trim(),d=$("#ie_d").value.trim();if(!n)return toast("Name is required",true);const full_=d?`${n} (${d})`:n;if(r.items.some(i=>i!==it&&i.n===full_)){if(!N(it.q)&&!N(it.ng))r.items=r.items.filter(i=>i!==it);return toast("This room already has "+full_+". Change its number instead.",true)}it.n=full_;it.c=N($("#ie_c").value);const lb=N($("#ie_lb").value);if(lb>0)it.lb=lb;else delete it.lb;
   it.q=Math.max(0,N($("#ie_q").value));packCap(it);it.ng=Math.max(0,N($("#ie_ng").value));if(!it.ng)delete it.ng;const no=$("#ie_no").value.trim();if(no)it.note=no;else delete it.note;
   if(!it.q&&!it.ng)r.items=r.items.filter(i=>i!==it);closeModal();changed();route()},
 ivlink:async()=>{const link=(typeof portalBase==="function"&&portalBase()?portalBase():location.origin+location.pathname)+"?i="+P.opp.portal_token;
   try{await navigator.clipboard.writeText(link)}catch(_){}
   modal(`<h2>Customer inventory link</h2><p class="mut sml" style="margin:0 0 10px">The customer opens this link on their phone, adds rooms and items, and presses Save. Their list then goes on the job, the charges are re-rated from the new cubic feet, and the Sales tab keeps what changed, with the old list and prices.</p>
    <input readonly value="${esc(link)}" style="width:100%" onclick="this.select()"><p class="sml" style="margin:10px 0 0">Copied. Send it from the Sales tab: Text or Email, template "Ask for the item list".</p>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><a class="btn" href="${esc(link)}" target="_blank" rel="noopener">Open it</a><button class="btn pri" data-act="closemodal">Done</button></div>`)},
 ivcompare:()=>{const ci=(P.opp.extra||{}).customer_inventory||{};const sum=rs=>(rs||[]).map(r=>`<b>${esc(r.name)}</b>: ${(r.items||[]).filter(i=>N(i.q)>0).map(i=>`${N(i.q)} × ${esc(i.n)}`).join(", ")||"—"}`).join("<br>");
   const qm=rs=>{const m=new Map();(rs||[]).forEach(r=>(r.items||[]).forEach(i=>{const k=r.name+"\u0001"+i.n;m.set(k,(m.get(k)||0)+N(i.q))}));return m};
   const a=qm(ci.rooms),b=qm(EST.rooms),add=[],rem=[];new Set([...a.keys(),...b.keys()]).forEach(k=>{const d=(a.get(k)||0)-(b.get(k)||0);if(!d)return;const [r,n]=k.split("\u0001");(d>0?add:rem).push(`${Math.abs(d)} × ${esc(n)} <span class="mut">(${esc(r)})</span>`)});
   const diff=!add.length&&!rem.length?`<p class="sml" style="margin:0 0 12px">The lists are the same.</p>`:`<div class="ivgrid" style="margin-bottom:12px"><div><div class="kick" style="color:#1e8e3e">Customer added (${add.length})</div><div class="sml" style="line-height:1.6">${add.join("<br>")||"—"}</div></div><div><div class="kick" style="color:#c5221f">Not on the customer's list (${rem.length})</div><div class="sml" style="line-height:1.6">${rem.join("<br>")||"—"}</div></div></div>`;
   modal(`<h2>Customer's list vs. the estimate</h2>${diff}<div class="ivgrid"><div><div class="kick">Customer (${N(ci.items)} items · ${R1(ci.cuft)} cuft)</div><div class="sml" style="line-height:1.5">${sum(ci.rooms)}</div></div><div><div class="kick">Estimate now (${stats().items} items · ${stats().vol} cuft)</div><div class="sml" style="line-height:1.5">${sum(EST.rooms)}</div></div></div><div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`,true)},
 ivapply:()=>{const ci=(P.opp.extra||{}).customer_inventory;if(!ci||!Array.isArray(ci.rooms))return;
   modal(`<h2>Use the customer's list?</h2><p style="margin:0 0 6px">The inventory will be replaced with the customer's list: <b>${N(ci.items)} items, ${R1(ci.cuft)} cuft</b>.</p><p class="mut sml" style="margin:0">The current list (${stats().items} items, ${stats().vol} cuft) is kept as a backup. The charges are re-rated from the new volume.</p>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ivapplygo">Use the customer's list</button></div>`)},
 ivapplygo:async()=>{const ex=JSON.parse(JSON.stringify(P.opp.extra||{})),ci=ex.customer_inventory;if(!ci||!Array.isArray(ci.rooms))return;closeModal();await cat();
   ex.inv_backup={at:new Date().toISOString(),rooms:JSON.parse(JSON.stringify(EST.rooms||[]))};ci.applied_at=new Date().toISOString();
   /* the office's own size, pounds, notes and packing stay on an item the customer kept, and items marked not going stay on the list */
   const old=EST.rooms||[],was=(rn,n)=>((old.find(r=>r.name===rn)||{}).items||[]).find(i=>i.n===n);
   EST.rooms=ci.rooms.map(r=>({name:r.name,items:(r.items||[]).map(i=>{const c=CAT.byName.get(i.n),o=was(r.name,i.n);if(o){const k={...o,q:N(i.q)};packCap(k);return k}return {n:i.n,c:c?c.v:N(i.c),q:N(i.q),...(c&&N(c.w)?{lb:N(c.w)}:{}),...(c&&c.sc!=null?{code:c.sc}:{}),...(i.custom?{custom:true}:{})}})}));
   old.forEach(r=>(r.items||[]).filter(i=>N(i.ng)).forEach(i=>{let t=EST.rooms.find(x=>x.name===r.name);if(!t)EST.rooms.push(t={name:r.name,items:[]});if(!t.items.some(x=>x.n===i.n))t.items.push({...i,q:0})}));
   const v0=N(CALC.vol),u0=N((CALC.inv||{}).up);EST.manual_vol="";EST.inv_sid=IV.sidFor=newSid();if(typeof window.crmInvRerate==="function")window.crmInvRerate(v0,u0);
   if(EST.src==="sm"){EST.src="crm";EST.crm_edited_at=new Date().toISOString()}await saveEstimate(false,{extra:ex});route()}
});
const _back=ACT.backest;ACT.backest=function(){if(IV.dirty){IV.dirty=false;saveEstimate(true)}return _back.apply(this,arguments)};

/* the customer page (?i=<token>) is in invlink.js; it shares the item list with this file */
/* several items at once, each into its room (typelist.js) */
function addMany(L){L.forEach(x=>{const r=rm(x.room,true);r.items=r.items||[];const it=r.items.find(i=>i.n===x.n);if(it){it.q=N(it.q)+x.q;return}const c=CAT.byName.get(x.n);r.items.push({n:x.n,c:N(x.c),q:x.q,...(c&&N(c.w)?{lb:N(c.w)}:{}),...(c&&c.sc!=null?{code:c.sc}:{}),...(x.custom?{custom:true}:{})})});changed();route()}
window.crmInv={N,R1,full,split,cat,roomKind,pic,add:addMany,room:()=>IV.room};
window.crmInventoryCatalog=cat;
})();
