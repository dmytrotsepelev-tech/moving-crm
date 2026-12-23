/* ============ Inventory — Smart Moving's inventory screen, plus a link customers can fill in.
   Office: VIEWS.inventory (Back to opportunity · Rooms/Items/CP/PBO/Volume/Weight · Summary or a room ·
   search the whole item catalog · Sort · Short Codes · item cards with − qty + · edit any item · custom items ·
   Carrier Pack / Pack by Owner counts). The catalog (412 items, 8 room types with categories, short codes,
   cu ft) is Elite's own Smart Moving item list, copied once into inv-catalog.json.
   Customer: link "?i=<portal token>" opens a phone-friendly page to add rooms and items; it saves into
   extra.customer_inventory through crm_portal_inventory, and the office applies it with one click
   (the old list is kept in extra.inv_backup). No texts or emails are sent from here. ============ */
(function(){
"use strict";
const N=v=>{const n=parseFloat(v);return isFinite(n)?n:0};
const R1=v=>Math.round(N(v)*10)/10;
const LBPC=()=>N((typeof SET!=="undefined"&&SET.tariff&&SET.tariff.lb_per_cuft)||7)||7;
let CAT=null;
async function cat(){if(CAT)return CAT;await sprite();try{const r=await fetch("inv-catalog.json?v=1");CAT=await r.json()}catch(e){CAT={items:[],rooms:[]}}
  CAT.byId=new Map(CAT.items.map(i=>[i.id,i]));CAT.byName=new Map(CAT.items.map(i=>[full(i),i]));CAT.byCode=new Map(CAT.items.filter(i=>i.sc!=null).map(i=>[String(i.sc),i]));return CAT}
const full=i=>i.d?`${i.n} (${i.d})`:i.n;
const split=n=>{const m=String(n||"").match(/^(.*?)\s*\((.*)\)$/);return m?{n:m[1],d:m[2]}:{n:String(n||""),d:""}};
const ICON=[[/\bbed|mattress|crib|headboard|futon|bunk/i,"🛏️"],[/sofa|couch|loveseat|sectional|ottoman|recliner/i,"🛋️"],[/\bchair|stool|bench/i,"🪑"],[/\btv\b|television|monitor|stereo|speaker/i,"📺"],[/lamp|light|chandelier/i,"💡"],[/box|tote|bin|bag|basket|container|suitcase/i,"📦"],
  [/mirror/i,"🪞"],[/piano|organ|keyboard/i,"🎹"],[/plant|tree|planter|pot/i,"🪴"],[/bike|bicycle|scooter|treadmill|elliptical|exercise|weight|gym/i,"🚲"],[/refrigerator|fridge|freezer/i,"🧊"],[/washer|dryer|laundry/i,"🧺"],
  [/grill|bbq|smoker/i,"🍖"],[/rug|carpet/i,"🧶"],[/\btoys?\b|doll|playpen|play ?set|kids?\b/i,"🧸"],[/dresser|chest|armoire|wardrobe|cabinet|hutch|buffet|credenza|nightstand|file/i,"🗄️"],[/book|shelf|shelves|bookcase/i,"📚"],
  [/computer|printer|desk/i,"🖥️"],[/table/i,"🍽️"],[/umbrella|patio|outdoor|lawn|mower|garden/i,"⛱️"],[/picture|painting|frame|art/i,"🖼️"],[/microwave|oven|stove|dishwasher|appliance/i,"🍳"],[/safe|tool/i,"🧰"]];
const emo=s=>{for(const [re,e] of ICON)if(re.test(s))return e;return "📦"};
/* Smart Moving's own item pictures: one 2200x2200 sheet (20x20 tiles of 110px) kept privately in crm-files/app/inv-sprite.webp;
   each catalog item has p=[col,row]. Office users get a signed link; the customer page (no sign-in) keeps the emoji. */
let SPR=null;
async function sprite(){if(SPR!==null)return SPR;SPR="";try{if(typeof SESS==="undefined"||!SESS||!SESS.access_token||typeof CFG==="undefined")return SPR;
  const r=await fetch(CFG.url+"/storage/v1/object/sign/crm-files/app/inv-sprite.webp",{method:"POST",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/json"},body:JSON.stringify({expiresIn:86400})});
  const j=await r.json();if(j&&j.signedURL)SPR=CFG.url+"/storage/v1"+j.signedURL}catch(e){console.warn(e)}return SPR}
const icon=(s,c)=>{const p=c&&c.p;if(SPR&&Array.isArray(p)){const z=52,g=(CAT&&CAT.grid)||20;return `<span class="ivspr" style="background-image:url('${SPR}');background-size:${g*z}px ${g*z}px;background-position:-${p[0]*z}px -${p[1]*z}px" aria-hidden="true"></span>`}return emo(s)};
const wt=it=>N(it.lb)>0?N(it.lb):N(it.c)*LBPC();
const css=document.createElement("style");
css.textContent=`
.ivx{font-size:14px}.ivx .ivtop{display:flex;align-items:flex-start;gap:16px;margin-bottom:14px}.ivx .ivback{font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#306eba;cursor:pointer;display:inline-flex;align-items:center;gap:4px;margin-bottom:8px}
.ivx h1{font-size:20px;font-weight:400;margin:0}.ivx .ivfor{font-size:12px;color:rgba(0,0,0,.6)}.ivx .sp{flex:1}
.ivx .ivstats{display:flex;gap:20px;align-items:flex-end}.ivx .ivstats div{text-align:left}.ivx .ivstats span{display:block;font-size:9.5px;letter-spacing:.12em;color:rgba(0,0,0,.55);text-transform:uppercase}.ivx .ivstats b{font-size:13px;font-weight:500}.ivx .ivstats .big b{font-size:19px;font-weight:400}
.ivx .ivbar{display:flex;align-items:center;gap:14px;background:#fff;box-shadow:0 2px 2px rgba(0,0,0,.2);border-radius:4px 4px 0 0;padding:10px 16px}.ivx .ivbar select.room{font-size:15px;color:#306eba;border:0;background:transparent;font-weight:500;cursor:pointer;max-width:240px}
.ivx .ivbar input[type=search]{border:1px solid #306eba;border-radius:3px;padding:7px 10px;font-size:13px;width:200px}.ivx .lnk{color:#306eba;cursor:pointer;font-size:13px;background:none;border:0;padding:0}
.ivx .ivbody{display:grid;grid-template-columns:110px minmax(0,1fr);gap:16px;background:#fff;box-shadow:0 2px 2px rgba(0,0,0,.2);border-radius:0 0 4px 4px;padding:14px 16px 24px;border-top:1px solid #e8ebef}
.ivx .ivnav{display:flex;flex-direction:column;background:#f6f8fa;border-radius:3px;padding:4px 0;align-self:start}.ivx .ivnav a{padding:6px 10px;font-size:12.5px;color:#306eba;cursor:pointer;border-left:2px solid transparent}.ivx .ivnav a.on{border-left-color:#306eba;color:#222}
.ivx .ivrh{display:flex;align-items:center;gap:10px;margin:6px 0 10px}.ivx .ivrh h3{font-size:15px;font-weight:400;margin:0}.ivx .ivrh .m{font-size:12px;color:rgba(0,0,0,.6)}
.ivx .ivcats{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:rgba(0,0,0,.55);margin:14px 0 8px}
.ivx .ivgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.ivx .ivcard{border:1px solid #dfe3e8;border-radius:3px;background:#fff;display:flex;flex-direction:column;min-height:118px}.ivx .ivcard.zero{opacity:.62}.ivx .ivcard.zero:hover{opacity:1}
.ivx .ivcard .hd{display:flex;gap:6px;padding:9px 10px 0}.ivx .ivcard .nm{color:#306eba;font-size:14px;cursor:pointer;line-height:1.25}.ivx .ivcard .sc{margin-left:auto;font-size:11px;color:rgba(0,0,0,.55)}
.ivx .ivcard .ds{padding:2px 10px 0;font-size:12px;color:rgba(0,0,0,.65);min-height:15px}.ivx .ivcard .im{margin:auto 10px 4px auto;font-size:34px;line-height:1}.ivspr{display:block;width:52px;height:52px;background-repeat:no-repeat}
.ivx .ivcard .ft{display:flex;align-items:center;gap:6px;border-top:1px solid #eef0f3;padding:5px 8px 5px 10px;font-size:11px;color:rgba(0,0,0,.6)}.ivx .ivcard .ft .q{min-width:26px;text-align:center;font-size:15px;color:#306eba}
.ivx .st{width:22px;height:22px;border-radius:50%;border:0;cursor:pointer;font-size:15px;line-height:22px;padding:0}.ivx .st.m{background:#eef0f3;color:#999}.ivx .st.p{background:#e1efff;color:#306eba}.ivx .ng{font-size:10px;color:#b45309;margin-left:2px}
.ivx .ivadd{border:1px dashed #b9c3cf;border-radius:3px;padding:10px;display:flex;flex-direction:column;gap:6px;min-height:118px}.ivx .ivadd input{border:1px solid #d5dbe2;border-radius:3px;padding:5px 7px;font-size:12.5px}
.ivx .ivban{background:#fff6e5;border-left:3px solid #e0a000;padding:9px 12px;margin:0 0 12px;font-size:13px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}.ivx .ivban.info{background:#e1efff;border-color:#306eba}
.ivx .ivempty{padding:24px;color:rgba(0,0,0,.55);text-align:center}
.ivx table.pk{width:100%;border-collapse:collapse}.ivx table.pk td,.ivx table.pk th{border-bottom:1px solid #eef0f3;padding:7px 6px;font-size:13px;text-align:left}.ivx table.pk th{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:rgba(0,0,0,.55)}`;
document.head.appendChild(css);

/* ---------- office editor ---------- */
const IV={room:"",q:"",sort:"updated",nav:"inv",codes:false};
function stats(){const rooms=EST.rooms||[];let items=0,vol=0,w=0,cp=0,pbo=0;rooms.forEach(r=>(r.items||[]).forEach(i=>{items+=N(i.q);vol+=N(i.q)*N(i.c);w+=N(i.q)*wt(i);cp+=N(i.cp);pbo+=N(i.pbo)}));
  return {rooms:rooms.filter(r=>(r.items||[]).some(i=>N(i.q)>0)).length||rooms.length,items,vol:R1(vol),w:Math.round(w),cp,pbo}}
const roomType=name=>String(name||"").replace(/\s+\d+$/,"");
function cardHtml(room,it,i){const s=split(it.n),q=N(it.q),c=CAT.byName.get(it.n)||{};
  return `<div class="ivcard ${q?"":"zero"}"><div class="hd"><span class="nm" data-act="ivedit" data-r="${esc(room)}" data-n="${esc(it.n)}" title="Edit item">${esc(s.n)}</span><span class="sc">${c.sc??it.code??"--"}</span></div>
   <div class="ds">${esc(s.d)}${N(it.ng)?`<span class="ng">· ${N(it.ng)} not going</span>`:""}</div><div class="im">${icon(s.n+" "+(c.cat||""),c)}</div>
   <div class="ft"><span>${R1(it.c)} cuft ${Math.round(wt(it))} lbs</span><span class="sp" style="flex:1"></span><button class="st m" data-act="ivq" data-r="${esc(room)}" data-n="${esc(it.n)}" data-c="${N(it.c)}" data-d="-1" aria-label="Less">−</button><span class="q">${q}</span><button class="st p" data-act="ivq" data-r="${esc(room)}" data-n="${esc(it.n)}" data-c="${N(it.c)}" data-d="1" aria-label="More">+</button></div></div>`}
function sortItems(a){if(IV.sort==="name")return a.slice().sort((x,y)=>x.n.localeCompare(y.n));if(IV.sort==="vol")return a.slice().sort((x,y)=>N(y.q)*N(y.c)-N(x.q)*N(x.c));return a.slice().reverse()}
function roomBlock(r){const v=(r.items||[]).reduce((t,i)=>t+N(i.q)*N(i.c),0),w=(r.items||[]).reduce((t,i)=>t+N(i.q)*wt(i),0),have=(r.items||[]).filter(i=>N(i.q)>0);if(!have.length)return "";
  return `<div class="ivrh"><h3>${esc(r.name)}</h3><span class="m">${R1(v)} cuft&nbsp; ${Math.round(w)} lbs</span><button class="lnk" data-act="ivclear" data-r="${esc(r.name)}">Clear Items</button></div><div class="ivgrid">${sortItems(have).map(i=>cardHtml(r.name,i)).join("")}</div>`}
function roomView(r){
  const type=roomType(r.name),RT=CAT.rooms.find(x=>x.name.toLowerCase()===type.toLowerCase()),have=new Map((r.items||[]).map(i=>[i.n,i]));const q=IV.q.toLowerCase();
  let out="";
  if(q){const hits=CAT.items.filter(i=>(full(i)+" "+(i.sc??"")).toLowerCase().includes(q)).slice(0,120);
    out=`<div class="ivcats">Search results (${hits.length})</div><div class="ivgrid">${hits.map(i=>cardHtml(r.name,have.get(full(i))||{n:full(i),c:i.v,q:0,lb:N(i.w)})).join("")||'<div class="ivempty">No item matches. Add it as a custom item below.</div>'}</div>`}
  else{const seen=new Set();
    out=(RT?RT.cats:[]).map(cg=>{const its=cg.ids.map(id=>CAT.byId.get(id)).filter(Boolean);its.forEach(i=>seen.add(full(i)));
      return its.length?`<div class="ivcats">${esc(cg.name)}</div><div class="ivgrid">${its.map(i=>{const x=have.get(full(i));return cardHtml(r.name,x||{n:full(i),c:i.v,q:0,lb:N(i.w)})}).join("")}</div>`:""}).join("");
    const extra=(r.items||[]).filter(i=>!seen.has(i.n));if(extra.length)out=`<div class="ivcats">In this room</div><div class="ivgrid">${extra.map(i=>cardHtml(r.name,i)).join("")}</div>`+out;
    if(!RT)out+=`<div class="ivban info" style="margin-top:10px">“${esc(type)}” is not one of Smart Moving's room types, so it has no item list. Use the search box to add any item.</div>`}
  return `<div class="ivrh"><h3>${esc(r.name)}</h3><span class="m">${R1((r.items||[]).reduce((t,i)=>t+N(i.q)*N(i.c),0))} cuft</span><button class="lnk" data-act="ivclear" data-r="${esc(r.name)}">Clear Items</button><button class="lnk" data-act="ivdelroom" data-r="${esc(r.name)}" style="color:#c62828">Remove room</button></div>${out}
   <div class="ivcats">Custom item</div><div class="ivgrid"><div class="ivadd"><input id="iv_cn" placeholder="Item name"><input id="iv_cd" placeholder="Description (size, notes)"><div style="display:flex;gap:6px"><input id="iv_cc" type="number" min="0" step="any" placeholder="cu ft" style="width:80px"><input id="iv_cq" type="number" min="1" value="1" style="width:60px" title="Quantity"></div><button class="btn sm pri" data-act="ivcustom">Add to ${esc(r.name)}</button></div></div>`}
function packView(kind){const L=[];(EST.rooms||[]).forEach(r=>(r.items||[]).filter(i=>N(i.q)>0).forEach(i=>L.push([r,i])));
  const lab=kind==="cp"?"Carrier Pack":"Pack by Owner";
  return `<div class="ivrh"><h3>${lab}</h3><span class="m">How many of each item ${kind==="cp"?"our crew packs":"the customer packs"}. Packing charges are set on the estimate.</span></div>
   ${L.length?`<table class="pk"><tr><th>Room</th><th>Item</th><th>Going</th><th>${lab}</th></tr>${L.map(([r,i])=>`<tr><td>${esc(r.name)}</td><td>${esc(i.n)}</td><td>${N(i.q)}</td><td><button class="st m" data-act="ivpk" data-k="${kind}" data-r="${esc(r.name)}" data-n="${esc(i.n)}" data-d="-1">−</button> <b style="display:inline-block;min-width:22px;text-align:center">${N(i[kind])}</b> <button class="st p" data-act="ivpk" data-k="${kind}" data-r="${esc(r.name)}" data-n="${esc(i.n)}" data-d="1">+</button></td></tr>`).join("")}</table>`:'<div class="ivempty">Add items first.</div>'}`}
function custBanner(){const ci=((P.opp.extra||{}).customer_inventory);if(!ci||!ci.saved_at)return "";const applied=ci.applied_at&&ci.applied_at>=ci.saved_at;
  return `<div class="ivban ${applied?"info":""}">${applied?"Customer inventory is on the job":"<b>The customer started a list but has not pressed Save yet</b>"} · ${N(ci.items)} items, ${R1(ci.cuft)} cuft · ${esc(new Date(ci.saved_at).toLocaleString("en-US",{timeZone:"America/Los_Angeles"}))}${ci.note?` · “${esc(ci.note)}”`:""}<span class="sp" style="flex:1"></span>${applied?"":`<button class="btn sm pri" data-act="ivapply">Use the customer's list</button>`}<button class="btn sm" data-act="ivcompare">Compare</button></div>`}
let IV_PEND=null;function ivAsk(title,html,ok,fn){IV_PEND=fn;modal(`<h2>${esc(title)}</h2><p style="margin:0">${html}</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ivaskgo">${esc(ok)}</button></div>`)}
const OLD_INV=VIEWS.inventory;
VIEWS.inventory=async()=>{try{return await newInv()}catch(e){console.warn("inventory.js",e);if(typeof OLD_INV==="function")return OLD_INV();throw e}};
async function newInv(){
  if(!$(".ivx"))IV.sidFor=null; /* a new visit to this page = a new entry in the history */
  if(!P||P.opp.id!==ST.oppId){P=await api("opp",{id:ST.oppId});EST=normEstimate(P.opp.estimate,P.opp)}CALC=calcEstimate(EST,P.opp);await cat();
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
   ${custBanner()}
   ${N(EST.manual_vol)>0?`<div class="ivban">The estimate uses a typed-in volume of ${N(EST.manual_vol)} cuft, not this item list (${S.vol} cuft). <button class="btn sm" data-act="invusetotal">Use the item list instead</button></div>`:""}
   <div class="ivbar"><select class="room" data-chg="ivroomsel" aria-label="Room"><option value="">Summary</option>${EST.rooms.map(r=>`<option ${cur===r?"selected":""}>${esc(r.name)}</option>`).join("")}<optgroup label="Add room">${types.map(t=>`<option value="+${esc(t)}">+ ${esc(t)}</option>`).join("")}</optgroup></select>
    <input type="search" placeholder="Search..." value="${esc(IV.q)}" data-chg="ivsearch" aria-label="Search items"><button class="lnk" data-act="ivsort">⇅ Sort: ${IV.sort==="name"?"Name":IV.sort==="vol"?"Volume":"Last Updated"}</button>
    <span class="sp"></span>${IV.codes?`<input id="iv_code" placeholder="Short code" style="width:90px;border:1px solid #d5dbe2;border-radius:3px;padding:6px"><input id="iv_codeq" type="number" value="1" min="1" style="width:56px;border:1px solid #d5dbe2;border-radius:3px;padding:6px"><button class="btn sm" data-act="ivcodeadd">Add</button>`:""}<button class="lnk" data-act="ivcodes">ⓘ Short Codes</button><button class="btn sm" data-act="ivlink" title="Copy a link the customer can use to fill in their inventory">Customer inventory link</button></div>
   <div class="ivbody"><div class="ivnav"><a class="${IV.nav==="inv"?"on":""}" data-act="ivnav" data-n="inv">Inventory</a><a class="${IV.nav==="cp"?"on":""}" data-act="ivnav" data-n="cp">Carrier Pack</a><a class="${IV.nav==="pbo"?"on":""}" data-act="ivnav" data-n="pbo">Pack by Owner</a></div><div>${main}</div></div></div>`;
}
const newSid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
function priceLine(){const e=$("#iv_price");if(e&&CALC)e.innerHTML=`<span>Price</span><b>${money(CALC.total)}</b>`}
function rm(name,create){let r=EST.rooms.find(x=>x.name===name);if(!r&&create){r={name,items:[]};EST.rooms.push(r)}return r}
/* every change here goes to the history in the Sales tab (one entry per visit, written by the database) and re-rates the charges */
function changed(){const o=P.opp,was=CALC||{},wi=was.inv||{};if(!EST.inv_sid||IV.sidFor!==EST.inv_sid)EST.inv_sid=IV.sidFor=newSid();
  if(N(EST.manual_vol)>0&&N(wi.inv)>0&&Math.abs(N(EST.manual_vol)-N(wi.inv))<=1)EST.manual_vol=""; /* typed volume was just this list's total: follow the list */
  if(typeof window.crmInvRerate==="function")try{window.crmInvRerate(N(was.vol),N(wi.up))}catch(e){console.warn("re-rate",e)}
  IV.dirty=true;queueSave();priceLine();const S=stats();const e=$("#inv_stats");if(e)e.querySelectorAll("b").forEach((b,i)=>{b.textContent=[S.rooms,S.items,S.cp,S.pbo,S.vol+" cuft",S.w.toLocaleString()+" lbs"][i]})}
Object.assign(CHG,{
 ivroomsel:el=>{const v=el.value;if(v.startsWith("+")){let name=v.slice(1),n=2;while(EST.rooms.some(r=>r.name===name))name=v.slice(1)+" "+(n++);EST.rooms.push({name,items:[]});IV.room=name;queueSave()}else IV.room=v;IV.q="";IV.nav="inv";route()},
 ivsearch:el=>{IV.q=el.value;route();setTimeout(()=>{const s=$('.ivx input[type=search]');if(s){s.focus();s.setSelectionRange(s.value.length,s.value.length)}},0)}
});
Object.assign(ACT,{
 ivq:el=>{const r=rm(el.dataset.r,true);let it=r.items.find(i=>i.n===el.dataset.n);if(!it){const c=CAT.byName.get(el.dataset.n);it={n:el.dataset.n,c:N(el.dataset.c),q:0};if(c&&N(c.w))it.lb=N(c.w);if(c&&c.sc!=null)it.code=c.sc;r.items.push(it)}
   it.q=Math.max(0,N(it.q)+ +el.dataset.d);if(!it.q&&!N(it.ng))r.items=r.items.filter(i=>i!==it);
   const card=el.closest(".ivcard");if(card){card.querySelector(".q").textContent=it.q;card.classList.toggle("zero",!it.q)}changed()},
 ivpk:el=>{const r=rm(el.dataset.r);const it=r&&r.items.find(i=>i.n===el.dataset.n);if(!it)return;const k=el.dataset.k;it[k]=Math.max(0,Math.min(N(it.q),N(it[k])+ +el.dataset.d));changed();route()},
 ivclear:el=>{const r=rm(el.dataset.r);if(!r)return;ivAsk("Clear items",`Remove every item from <b>${esc(r.name)}</b>?`,"Clear Items",()=>{r.items=[];changed();route()})},
 ivdelroom:el=>{const r=rm(el.dataset.r);if(!r)return;const go2=()=>{EST.rooms=EST.rooms.filter(x=>x!==r);IV.room="";changed();route()};if(!(r.items||[]).length)return go2();ivAsk("Remove room",`Remove the room <b>${esc(r.name)}</b> and its items?`,"Remove Room",go2)},
 ivaskgo:()=>{const f=IV_PEND;IV_PEND=null;closeModal();if(f)f()},
 ivcustom:()=>{const n=$("#iv_cn").value.trim(),d=$("#iv_cd").value.trim(),c=N($("#iv_cc").value),q=Math.max(1,N($("#iv_cq").value)||1);if(!n||!(c>0))return toast("Type the item name and its cubic feet",true);
   const r=rm(IV.room,true),name=d?`${n} (${d})`:n;const ex=r.items.find(i=>i.n===name);if(ex)ex.q=N(ex.q)+q;else r.items.push({n:name,c,q,custom:true});changed();route();toast("Added "+name)},
 ivsort:()=>{IV.sort=IV.sort==="updated"?"name":IV.sort==="name"?"vol":"updated";route()},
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
   const n=$("#ie_n").value.trim(),d=$("#ie_d").value.trim();if(!n)return toast("Name is required",true);it.n=d?`${n} (${d})`:n;it.c=N($("#ie_c").value);const lb=N($("#ie_lb").value);if(lb>0)it.lb=lb;else delete it.lb;
   it.q=Math.max(0,N($("#ie_q").value));it.ng=Math.max(0,N($("#ie_ng").value));if(!it.ng)delete it.ng;const no=$("#ie_no").value.trim();if(no)it.note=no;else delete it.note;
   if(!it.q&&!it.ng)r.items=r.items.filter(i=>i!==it);closeModal();changed();route()},
 ivlink:async()=>{const link=(typeof portalBase==="function"&&portalBase()?portalBase():location.origin+location.pathname)+"?i="+P.opp.portal_token;
   try{await navigator.clipboard.writeText(link)}catch(_){}
   modal(`<h2>Customer inventory link</h2><p class="mut sml" style="margin:0 0 10px">The customer opens this link on their phone, adds rooms and items, and presses Save. Their list then goes on the job, the charges are re-rated from the new cubic feet, and the Sales tab keeps what changed, with the old list and prices.</p>
    <input readonly value="${esc(link)}" style="width:100%" onclick="this.select()"><p class="sml" style="margin:10px 0 0">Copied. Send it to the customer from Smart Moving (Sales tab → Text or Email), like the other customer messages.</p>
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
   EST.rooms=ci.rooms.map(r=>({name:r.name,items:(r.items||[]).map(i=>{const c=CAT.byName.get(i.n);return {n:i.n,c:c?c.v:N(i.c),q:N(i.q),...(c&&N(c.w)?{lb:N(c.w)}:{}),...(c&&c.sc!=null?{code:c.sc}:{}),...(i.custom?{custom:true}:{})}})}));
   const v0=N(CALC.vol),u0=N((CALC.inv||{}).up);EST.manual_vol="";EST.inv_sid=IV.sidFor=newSid();if(typeof window.crmInvRerate==="function")window.crmInvRerate(v0,u0);
   if(EST.src==="sm"){EST.src="crm";EST.crm_edited_at=new Date().toISOString()}await saveEstimate(false,{extra:ex});route()}
});
const _back=ACT.backest;ACT.backest=function(){if(IV.dirty){IV.dirty=false;saveEstimate(true)}return _back.apply(this,arguments)};

/* ---------- customer page (?i=<token>) ---------- */
async function customerPage(token){
  const call=(action,p)=>restCall("crm_portal_inventory",{token,action,p:p||{}},false);
  const root=document.getElementById("root")||document.body;await cat();
  let d;try{d=await call("get")}catch(e){root.innerHTML=`<div class="center"><h1>Inventory</h1><div class="banner bad" style="margin-top:12px">${esc(e.message)}</div></div>`;return}
  const C=(typeof DEF!=="undefined"&&DEF.company)||{name:"Elite Furniture Moving",phone:"(619) 731-0745"};
  let rooms=(d.rooms||[]).map(r=>({name:r.name,items:(r.items||[]).map(i=>({n:i.n,c:N(i.c),q:N(i.q),...(i.custom?{custom:true}:{})}))}));
  if(!rooms.length)rooms=CAT.rooms.filter(r=>r.def).map(r=>({name:r.name,items:[]}));
  let cur=(rooms.find(r=>r.items.length)||rooms[0]||{}).name||"",q="",timer=null,state="";
  const tot=()=>{let n=0,v=0;rooms.forEach(r=>r.items.forEach(i=>{n+=N(i.q);v+=N(i.q)*N(i.c)}));return {n,v:R1(v)}};
  const by=new URLSearchParams(location.search).get("by")||""; /* opened from the crew app: the change is the mover's */
  let chain=Promise.resolve();
  const save=(act)=>chain=chain.then(()=>doSave(act)); /* one at a time, so a late autosave never lands after Save */
  const doSave=async(act)=>{state="Saving…";bar();try{const x=await call(act==="submit"?"submit":"save",{rooms,...(by?{by}:{})});state="Saved "+new Date().toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})}catch(e){state=e.message}bar()};
  const queue=()=>{state="Saving soon…";bar();clearTimeout(timer);timer=setTimeout(()=>save(),1200)};
  const bar=()=>{const t=tot(),b=document.getElementById("ivc_bar");if(b)b.innerHTML=`<span><b>${t.n}</b> items · <b>${t.v}</b> cu ft</span><span class="mut" style="font-size:12px">${esc(state)}</span><button class="btn pri" data-iv="done">Save</button>`};
  const card=(room,it)=>{const s=split(it.n),c=CAT.byName.get(it.n)||{};return `<div class="ivcard ${N(it.q)?"":"zero"}"><div class="hd"><span class="nm" style="cursor:default">${esc(s.n)}</span></div><div class="ds">${esc(s.d)}</div><div class="im">${icon(s.n,c)}</div>
    <div class="ft"><span>${R1(it.c)} cu ft</span><span style="flex:1"></span><button class="st m" data-iv="q" data-n="${esc(it.n)}" data-c="${N(it.c)}" data-d="-1">−</button><span class="q">${N(it.q)}</span><button class="st p" data-iv="q" data-n="${esc(it.n)}" data-c="${N(it.c)}" data-d="1">+</button></div></div>`};
  const draw=()=>{const r=rooms.find(x=>x.name===cur);const have=new Map(((r&&r.items)||[]).map(i=>[i.n,i]));let body="";
    if(!d.open)body=`<div class="ivban">This move is closed, so the inventory can't be changed here. Please call ${esc(C.phone)}.</div>`;
    else if(!r)body=`<div class="ivempty">Add a room to start.</div>`;
    else if(q){const hits=CAT.items.filter(i=>full(i).toLowerCase().includes(q.toLowerCase())).slice(0,80);body=`<div class="ivcats">Search results</div><div class="ivgrid">${hits.map(i=>card(r.name,have.get(full(i))||{n:full(i),c:i.v,q:0})).join("")||'<div class="ivempty">No match. Add it as your own item below.</div>'}</div>`}
    else{const RT=CAT.rooms.find(x=>x.name.toLowerCase()===roomType(r.name).toLowerCase());const seen=new Set();
      body=(RT?RT.cats:[]).map(cg=>{const its=cg.ids.map(id=>CAT.byId.get(id)).filter(Boolean);its.forEach(i=>seen.add(full(i)));return its.length?`<div class="ivcats">${esc(cg.name)}</div><div class="ivgrid">${its.map(i=>card(r.name,have.get(full(i))||{n:full(i),c:i.v,q:0})).join("")}</div>`:""}).join("");
      const mine=r.items.filter(i=>!seen.has(i.n));if(mine.length)body=`<div class="ivcats">Your items</div><div class="ivgrid">${mine.map(i=>card(r.name,i)).join("")}</div>`+body;}
    if(d.open&&r)body+=`<div class="ivcats">Something not on the list?</div><div class="ivgrid"><div class="ivadd"><input id="ivc_n" placeholder="Item name"><input id="ivc_c" type="number" min="0" step="any" placeholder="Size in cu ft (guess is fine)"><button class="btn sm pri" data-iv="custom">Add to ${esc(r.name)}</button></div></div>`;
    root.innerHTML=`<div class="ivx" style="max-width:1100px;margin:0 auto;padding:14px 12px 90px"><div class="ivtop"><div><h1>Your moving inventory</h1><div class="ivfor">${esc(C.name)} · Move #${esc(d.quote_number)}${d.service_date?" · "+esc(sdate(d.service_date)):""}</div></div></div>
     <p class="sml" style="margin:0 0 12px">Hi${d.first_name?" "+esc(d.first_name):""}! Pick a room, then tap <b>+</b> for each item you're moving. Your price is based on this list, so please include everything. Press <b>Save</b> when you're done.</p>
     <div class="ivbar" style="flex-wrap:wrap"><select class="room" data-iv="room">${rooms.map(x=>`<option ${x.name===cur?"selected":""}>${esc(x.name)} (${x.items.reduce((t,i)=>t+N(i.q),0)})</option>`).join("")}<optgroup label="Add room">${CAT.rooms.map(x=>`<option value="+${esc(x.name)}">+ ${esc(x.name)}</option>`).join("")}</optgroup></select><input type="search" placeholder="Search items…" value="${esc(q)}" data-iv="search"></div>
     <div class="ivbody" style="grid-template-columns:1fr"><div>${body}</div></div></div>
     <div id="ivc_bar" style="position:fixed;left:0;right:0;bottom:0;background:#fff;box-shadow:0 -2px 6px rgba(0,0,0,.15);padding:10px 16px;display:flex;align-items:center;gap:14px;justify-content:space-between;z-index:5"></div>`;bar()};
  root.addEventListener("click",e=>{const b=e.target.closest("[data-iv]");if(!b)return;const k=b.dataset.iv;const r=rooms.find(x=>x.name===cur);
    if(k==="q"&&r){let it=r.items.find(i=>i.n===b.dataset.n);if(!it){it={n:b.dataset.n,c:N(b.dataset.c),q:0};r.items.push(it)}it.q=Math.max(0,N(it.q)+ +b.dataset.d);if(!it.q)r.items=r.items.filter(i=>i!==it);
      const cd=b.closest(".ivcard");cd.querySelector(".q").textContent=it.q;cd.classList.toggle("zero",!it.q);queue()}
    if(k==="custom"&&r){const n=document.getElementById("ivc_n").value.trim(),c=N(document.getElementById("ivc_c").value)||5;if(!n)return;const it=r.items.find(i=>i.n===n);if(it)it.q++;else r.items.push({n,c,q:1,custom:true});queue();draw()}
    if(k==="done"){clearTimeout(timer);save("submit").then(()=>{const b2=document.getElementById("ivc_bar");if(b2&&/^Saved/.test(state))b2.insertAdjacentHTML("afterbegin",'<b style="color:#2e7d32">Thank you! We got your list.</b>')})}});
  root.addEventListener("change",e=>{const el=e.target;if(el.dataset.iv==="room"){const v=el.value;if(v.startsWith("+")){let name=v.slice(1),n=2;while(rooms.some(x=>x.name===name))name=v.slice(1)+" "+(n++);rooms.push({name,items:[]});cur=name;queue()}else cur=rooms[el.selectedIndex]?rooms[el.selectedIndex].name:cur;q="";draw()}});
  root.addEventListener("input",e=>{const el=e.target;if(el.dataset.iv==="search"){q=el.value;clearTimeout(el._t);el._t=setTimeout(()=>{draw();const s=root.querySelector('input[type=search]');if(s){s.focus();s.setSelectionRange(s.value.length,s.value.length)}},250)}});
  document.title="Inventory #"+d.quote_number;draw();
}
if(window.__invPortal)customerPage(window.__invPortal);
window.crmInventoryCatalog=cat;
})();
