/* ============ Inventory — Smart Moving's inventory screen, plus a link customers can fill in.
   Office: VIEWS.inventory (Back to opportunity · Rooms/Items/CP/PBO/Volume/Weight · Summary or a room ·
   search the whole item catalog · Sort · Short Codes · item cards with − qty + · edit any item · custom items ·
   Carrier Pack / Pack by Owner counts). The catalog (412 items, 8 room types with categories, short codes,
   cu ft) is Elite's own Smart Moving item list, copied once into inv-catalog.json.
   Windows (Dec 28, 2026, like Smart Moving): Add Room, Edit Name, item details with Services (item.svc = names, no price), Create Custom Item, Density Factor (view only), Short Codes.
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
  addMaster();
  CAT.byId=new Map(CAT.items.map(i=>[i.id,i]));CAT.byName=new Map(CAT.items.map(i=>[full(i),i]));CAT.byCode=new Map(CAT.items.filter(i=>i.sc!=null).map(i=>[String(i.sc),i]));
  /* Smart Moving's Carrier Pack (CP) and Pack by Owner (PBO) boxes, from its materials list */
  const pk=k=>(CAT.packs||[]).map(m=>({...m,n:`${m.n} (${k})`}));CAT.cp=pk("CP");CAT.pbo=pk("PBO");CAT.cp.concat(CAT.pbo).forEach(i=>CAT.byName.set(full(i),i));return CAT}
/* items somebody added to the list in Settings, Inventory ("Add to my master list"): they are not in the copied catalog, so they are joined to it here */
const nk=t=>String(t).toLowerCase().replace(/approx/g,"").replace(/[^a-z0-9]+/g,"");
function addMaster(){try{if(SET.inventory===DEF.inventory)return;const have=new Set(CAT.items.map(i=>nk(full(i))));
  catalog().forEach(x=>{const k=nk(x.n);if(!k||!(x.c>0)||have.has(k))return;have.add(k);const s=split(x.n);CAT.items.push({id:"m:"+k,n:s.n,d:s.d,sc:x.code||null,v:x.c,w:x.lb>0&&Math.abs(x.lb-x.c*LBPC())>=1?x.lb:null,m:true})})}catch(_){}}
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
.ivx{font-size:14px;color:var(--text)}.ivx .ivtop{display:flex;align-items:center;gap:24px;margin-bottom:24px;flex-wrap:wrap}.ivx .ivback{font-size:10px;font-weight:500;line-height:15px;text-transform:uppercase;color:var(--link);cursor:pointer;display:inline-flex;align-items:center;gap:8px;margin-bottom:8px}
.ivx .ivback i{width:26px;height:31px;border-radius:3px;background:var(--iv-blue);display:inline-flex;align-items:center;justify-content:center}.ivx svg.ivi,#modal svg.ivi{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:var(--sw,1.8);stroke-linecap:round;stroke-linejoin:round;flex:none}
.ivx{--iv-blue:#e1efff;--iv-grey:#f2f2f2;--iv-wash:rgba(0,0,0,.05);--iv-bd:rgba(0,0,0,.2)}:root[data-ui="dark"] .ivx,:root[data-ui="dark"] #modal{--iv-blue:#0d1f35;--iv-grey:#2a2f3a;--iv-wash:rgba(255,255,255,.05);--iv-bd:rgba(255,255,255,.25)}#modal{--iv-blue:#e1efff;--iv-grey:#f2f2f2;--iv-wash:rgba(0,0,0,.05);--iv-bd:rgba(0,0,0,.2)}
#view .ivx h1{font-size:24px;font-weight:400;line-height:36px;margin:0}.ivx .ivfor{font-size:14px;line-height:21px;color:var(--muted)}.ivx .sp{flex:1}
.ivx .ivstats{display:flex;gap:24px;align-items:flex-end;flex-wrap:wrap}.ivx .ivstats span{display:block;font-size:10px;font-weight:500;line-height:15px;color:var(--muted);text-transform:uppercase}.ivx .ivstats b{display:block;font-size:16px;font-weight:400;line-height:24px;min-height:30px;display:flex;align-items:flex-end}.ivx .ivstats .big b{font-size:24px;line-height:30px}
.ivx .ivico{width:34px;height:34px;border:0;border-radius:3px;background:none;color:var(--link);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;flex:none}.ivx .ivico:hover{background:var(--iv-blue)}
.ivx .ivcardw{background:var(--panel);box-shadow:0 2px 2px rgba(0,0,0,.2);border-radius:4px}.ivx .ivbar{display:flex;align-items:center;gap:16px;min-height:76px;box-sizing:border-box;padding:8px 24px;border-bottom:1px solid var(--line);flex-wrap:wrap}
.ivx .ivpop{position:relative;display:inline-flex}.ivx .ivpop>.ivrm{font-size:19.2px;line-height:29px;color:var(--link);border:0;background:none;font-weight:400;cursor:pointer;padding:0;display:inline-flex;align-items:center;gap:4px;max-width:340px;text-align:left}
.ivx .ivmenu{display:none;position:absolute;left:0;top:calc(100% + 6px);z-index:20;width:176px;background:var(--panel);border-radius:4.8px;box-shadow:0 2px 10px rgba(0,0,0,.3);padding:4px 0;max-height:60vh;overflow:auto}.ivx .ivpop.open .ivmenu{display:block}.ivx .ivmenu.w{width:244px}
.ivx .ivmenu button{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;min-height:37px;padding:8px 12px;border:0;background:none;color:var(--link);font-size:14px;line-height:21px;font-weight:400;text-align:left;cursor:pointer;overflow-wrap:anywhere}.ivx .ivmenu.w button{min-height:42px}.ivx .ivmenu button:hover{background:var(--iv-wash)}.ivx .ivmenu .add{font-weight:600}.ivx .ivmenu .on{color:var(--text)}
.ivx .ivbar input[type=search]{border:1.5px solid var(--field,#999);border-radius:3px;padding:0 12px;font-size:16px;width:254px;height:47px;box-sizing:border-box;background:var(--panel);color:var(--text)}.ivx .lnk{color:var(--link);cursor:pointer;font-size:14px;line-height:21px;background:none;border:0;padding:0;display:inline-flex;align-items:center;gap:6px;text-decoration:none}
.ivx .ivbody{display:grid;grid-template-columns:176px minmax(0,1fr);gap:32px;padding:24px}
.ivx .ivnav{display:flex;flex-direction:column;align-self:start;min-width:0}.ivx .ivnav .bx{background:var(--iv-wash);border-radius:3px;margin-bottom:16px}.ivx .ivnav .bx:last-child{margin-bottom:0}.ivx .ivnav a{display:flex;align-items:center;gap:6px;min-height:40px;box-sizing:border-box;padding:8px 10px;font-size:16px;line-height:24px;color:var(--link);cursor:pointer;border-left:1.5px solid transparent;text-decoration:none}.ivx .ivnav a b{margin-left:auto;font-weight:400;font-size:14px;color:var(--muted)}.ivx .ivnav a.on{border-left-color:var(--link);color:var(--text)}
.ivx .ivrh{display:flex;align-items:baseline;gap:16px;margin:0 0 16px;flex-wrap:wrap}.ivx .ivgrid+.ivrh,.ivx .ivnone+.ivrh{margin-top:32px}.ivx .ivrh h3{font-size:20px;font-weight:400;line-height:30px;margin:0}.ivx .ivrh .m{font-size:16px;line-height:24px;color:var(--muted)}
.ivx .ivcats{font-size:16px;font-weight:500;line-height:24px;color:var(--text);margin:24px 0 12px}
.ivx .ivgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(max(260px,calc((100% - 48px)/4)),1fr));gap:16px}
.ivx .ivcard{border:1.5px solid var(--iv-bd);border-radius:5px;background:var(--panel);display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto 1fr 59px;min-height:221px;box-sizing:border-box}.ivx .ivcard.zero .ft .q{color:var(--muted)}
.ivx .ivcard .hd{grid-column:1/-1;display:flex;gap:8px;padding:16px 16px 0}.ivx .ivcard .nm{color:var(--link);font-size:20px;line-height:30px;cursor:pointer;min-width:0;overflow-wrap:anywhere}.ivx .ivcard .sc{margin-left:auto;font-size:14px;line-height:30px;color:var(--muted)}
.ivx .ivcard .ds{padding:4px 0 8px 16px;font-size:16px;line-height:24px;color:var(--muted);overflow-wrap:anywhere}.ivx .ivcard .im{padding:0 16px 8px 8px;align-self:end}.ivspr{display:block;background-repeat:no-repeat}.ivgl{display:block;width:64px;height:64px;fill:#7b93b0}
.ivx .ivcard .ft{grid-column:1/-1;display:flex;align-items:center;gap:8px;border-top:1.5px solid var(--iv-bd);padding:0 16px;font-size:14px;line-height:21px}.ivx .ivcard .ft .q{min-width:40px;text-align:center;font-size:20px;line-height:30px;color:var(--link);border:0;background:none;padding:0;cursor:pointer}
.ivx .st{width:32px;height:32px;border-radius:50%;border:0;cursor:pointer;font-size:20px;line-height:30px;padding:0;flex:none}.ivx .st.m{background:var(--iv-grey);color:var(--muted)}.ivx .st.p{background:var(--iv-blue);color:var(--link)}.ivx .ng{display:block;font-size:14px;line-height:21px;color:var(--orange,#b45309)}
.ivx .ivban{background:var(--iv-wash);border-left:3px solid #e0a000;padding:9px 12px;margin:0 0 12px;font-size:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}.ivx .ivban.info{background:var(--iv-blue);border-color:#306eba}
.ivx .ivnone{border:1px solid var(--line);border-radius:4px;padding:17px 16px;width:841px;max-width:100%;min-height:59px;box-sizing:border-box;font-size:16px;line-height:24px}
.ivx .ivempty{padding:48px 24px;text-align:center;font-size:16px;line-height:24px}.ivx .ivempty i{width:137px;height:137px;border-radius:50%;background:var(--iv-blue);color:var(--link);display:flex;align-items:center;justify-content:center;margin:0 auto 16px}.ivx .ivempty i svg.ivi{width:64px;height:64px;stroke-width:1.3}
.ivx .ivpk{overflow-x:auto}.ivx table.pk{width:100%;border-collapse:collapse}.ivx table.pk td,.ivx table.pk th{border-bottom:1px solid var(--line);padding:10px 8px;font-size:14px;text-align:left}.ivx table.pk th{font-size:12px;font-weight:500;text-transform:uppercase;color:var(--muted);background:var(--panel2)}.ivx table.pk td:last-child{white-space:nowrap}
@media(max-width:900px){.ivx .ivtop{gap:14px;margin-bottom:14px}.ivx .ivtop>.sp{display:none}.ivx .ivstats{gap:14px}.ivx .ivstats .big b{font-size:18px}.ivx .ivbar{padding:10px 14px;gap:12px}.ivx .ivbar>.sp{display:none}.ivx .ivbar input[type=search]{width:100%}.ivx .ivbody{grid-template-columns:minmax(0,1fr);gap:16px;padding:14px}.ivx .ivnav{flex-direction:row;overflow-x:auto;gap:8px}.ivx .ivnav .bx{display:flex;margin:0}.ivx .ivnav a{white-space:nowrap;border-left:0;border-bottom:1.5px solid transparent}.ivx .ivnav a.on{border-bottom-color:var(--link)}.ivx .ivgrid{grid-template-columns:minmax(0,1fr)}.ivx .ivcard{min-height:170px}}
/* windows: Item details, Create Custom Item, Density Factor, Add Room, Short Codes */
#modal .iw{display:flex;flex-direction:column;gap:22px;padding-bottom:25px}#modal .iw .r2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:15px}#modal .iw hr{border:0;border-top:1px solid var(--line);margin:0;width:100%}
#modal .iw label,#modal .iwr label{display:flex;flex-direction:column;gap:4px;margin:0;font-size:14px;font-weight:600;line-height:20px;color:var(--muted)}#modal .iw input:not([type=checkbox],[type=radio]),#modal .iwr :is(input,select){height:47px;box-sizing:border-box;border:1.5px solid var(--field,#999);border-radius:3px;font-size:16px;padding:0 12px;margin:0;width:100%;min-width:0;background-color:var(--panel)}#modal .iw textarea{height:103px;box-sizing:border-box;border:1.5px solid var(--field,#999);border-radius:3px;font-size:16px;padding:10px 12px;margin:0;width:100%;background-color:var(--panel)}
#modal .iwb{display:flex;align-items:stretch;border:1.5px solid var(--field,#999);border-radius:3px;height:47px;box-sizing:border-box;overflow:hidden;background:var(--panel)}#modal .iwb:focus-within{border-color:#306eba;box-shadow:0 0 0 3px rgba(48,110,186,.25)}#modal .iw .iwb input,#modal .iwr .iwb input{border:0;height:auto;flex:1;outline:0;box-shadow:none;background:none}#modal .iwb u{text-decoration:none;display:flex;align-items:center;padding:0 12px;background:var(--iv-wash);font-size:16px;font-weight:400;color:var(--muted)}#modal .iwb.n{align-items:center;padding:0 7px}#modal .iw .iwb.n input{text-align:center;appearance:textfield;-moz-appearance:textfield}#modal .iwb.n input::-webkit-inner-spin-button{appearance:none;margin:0}
#modal .iwb button{border:0;cursor:pointer;padding:0;flex:none}#modal .iwb .st{width:31px;height:31px;border-radius:50%;font-size:20px;line-height:29px;background:var(--iv-blue);color:var(--link)}#modal .iwb .st.m{background:var(--iv-grey);color:var(--muted)}#modal .iwb .cl{width:42px;background:var(--iv-wash);color:var(--link);display:flex;align-items:center;justify-content:center}#modal .iwb .cl.on{background:var(--iv-blue)}#modal .iwb .x{width:42px;background:none;color:var(--muted);font-size:18px}
#modal .iwt{display:flex;gap:24px;border-bottom:1px solid var(--line);margin:-20px -25px 24px;padding:0 25px}#modal .iwt button{border:0;border-bottom:2px solid transparent;background:none;color:var(--link);font-size:14px;line-height:21px;padding:14px 0 12px;cursor:pointer}#modal .iwt button.on{color:var(--text);border-bottom-color:var(--link)}
#modal .iw [hidden],#modal .nl-foot [hidden],#modal .iw[hidden]{display:none}#modal .iw .sh{display:flex;align-items:center;justify-content:space-between;gap:10px}#modal .iw .sh b{font-size:20px;font-weight:500;line-height:30px}#modal .iw .addb{border:0;border-radius:3px;background:var(--iv-blue);color:var(--link);font-size:12px;font-weight:500;line-height:18px;padding:6px 10px;display:inline-flex;align-items:center;gap:4px;cursor:pointer}#modal .iw .addb:disabled{opacity:.5;cursor:default}#modal .iw .addb svg.ivi{width:16px;height:16px}
#modal .iw label.ck,#modal .iw .sv{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:12px;background:var(--iv-wash);border-radius:3px;padding:12px 14px;font-size:14px;font-weight:400;line-height:21px;color:var(--text)}#modal .iw .ck input{width:18px;height:18px;margin:0;flex:none}#modal .iw .sv button{border:0;background:none;color:var(--link);cursor:pointer;font-size:14px;padding:0}#modal .iw .svs{display:flex;flex-direction:column;gap:6px}
#modal .iwd label{display:flex;flex-direction:row;align-items:center;gap:10px;margin:0;height:40.5px;font-size:14px;font-weight:600;color:var(--text)}#modal .iwd input{width:18px;height:18px;margin:0;accent-color:#306eba}#modal .iwn{display:flex;gap:10px;align-items:flex-start;border:1px solid var(--line);border-radius:3px;padding:14px;font-size:16px;font-weight:500;line-height:24px}#modal .iwn svg.ivi{margin-top:2px}
#modal .iwr{display:flex;flex-direction:column;gap:20px;margin-top:20px}#modal .iwf{display:flex;gap:8px;justify-content:flex-end;align-items:center;margin-top:auto;padding-top:24px;flex-wrap:wrap}#modal .mbox.iwc{display:flex;flex-direction:column}#modal .iwf .btn.txt{border-color:transparent;background:none;color:var(--link)}
#modal .iws p{margin:0 0 14px;font-size:16px;line-height:24px}#modal .iws .pc{position:relative;width:300px;max-width:100%;border:1.5px solid var(--iv-bd);border-radius:5px;margin:0 auto 16px;box-sizing:border-box}#modal .iws .pc .a{display:flex;justify-content:space-between;padding:10px 14px 0;font-size:18px;color:var(--link)}#modal .iws .pc .a i{font-style:normal;font-size:14px;color:var(--muted)}#modal .iws .pc .b{display:flex;justify-content:space-between;align-items:flex-end;padding:0 14px 8px;font-size:14px;color:var(--muted);min-height:60px}#modal .iws .pc .c{border-top:1.5px solid var(--iv-bd);padding:8px 14px;font-size:13px}#modal .iws .pc svg.ar{position:absolute;right:-74px;top:4px;width:66px;height:30px;stroke:#e94b35;fill:none;stroke-width:4;stroke-linecap:round;stroke-linejoin:round}@media(max-width:600px){#modal .iws .pc svg.ar{display:none}#modal .iws .pc .a i{outline:2px solid #e94b35;outline-offset:3px;border-radius:2px}}
#modal .iws .qa{display:flex;gap:8px;align-items:center;font-size:14px}#modal .iws .qa input{width:120px;height:36px;margin:0}#modal .iws .qa input+input{width:70px}`;
document.head.appendChild(css);

/* ---------- office editor ---------- */
const IV={room:"",q:"",sort:"updated",nav:"inv",cat:"all"};
const SV={back:"M14 6l-6 6 6 6",down:"M7 10l5 5 5-5",dots:"M12 5v.01M12 12v.01M12 19v.01",tune:"M4 7h9M17 7h3M15 5v4M4 12h3M11 12h9M9 10v4M4 17h9M17 17h3M15 15v4",sort:"M8 5v14M8 5L5 8M8 5l3 3M16 19V5M16 19l-3-3M16 19l3-3",plus:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8",info:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8v.01",calc:"M6 3h12v18H6zM9 7h6M9 12v.01M12 12v.01M15 12v.01M9 16v.01M12 16v.01M15 16v.01",box:"M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9",edit:"M4 20h4L19 9l-4-4L4 16zM13 7l4 4",del:"M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"};
const sv=k=>`<svg class="ivi" viewBox="0 0 24 24" aria-hidden="true"><path d="${SV[k]}"/></svg>`;
function stats(){const rooms=EST.rooms||[];let items=0,vol=0,w=0,cp=0,pbo=0;rooms.forEach(r=>(r.items||[]).forEach(i=>{items+=N(i.q);vol+=N(i.q)*N(i.c);w+=N(i.q)*wt(i);cp+=N(i.cp)+(/\(CP\)/.test(i.n)?N(i.q):0);pbo+=N(i.pbo)+(/\(PBO\)/.test(i.n)?N(i.q):0)}));
  return {rooms:rooms.filter(r=>(r.items||[]).some(i=>N(i.q)>0)).length||rooms.length,items,vol:R1(vol),w:Math.round(w),cp,pbo}}
/* which of Smart Moving's 8 room types a room is: "Bedroom 2", "Master Bedroom", "Garage" and "Johnny's Room (Kids Room)" all find their item list */
const KINDS=[[/kid|child|nursery|baby|play ?room/i,"Kids Room"],[/bed ?room|master|guest|primary/i,"Bedroom"],[/dining|breakfast/i,"Dining Room"],[/kitchen|pantry|laundry|\bbar\b/i,"Kitchen"],[/living|family|great room|den\b|lounge|media/i,"Living Room"],[/office|study|library/i,"Office"],[/out ?door|patio|yard|garden|balcony|deck/i,"Outdoor"]];
function roomKind(name){const s=String(name||"").trim(),t=["Bedroom","Dining Room","Kids Room","Kitchen","Living Room","Office","Other","Outdoor"];
  const inside=(s.match(/\(([^()]*)\)(?:\s+\d+)?$/)||[])[1],eq=x=>t.find(y=>y.toLowerCase()===String(x||"").trim().toLowerCase());
  const e=eq(inside)||eq(s.replace(/\s+\d+$/,""));if(e)return e;for(const [re,k] of KINDS)if(re.test(s))return k;return "Other"}
function cardHtml(room,it,i){const s=split(it.n),q=N(it.q),c=CAT.byName.get(it.n)||{};
  return `<div class="ivcard ${q?"":"zero"}"><div class="hd"><span class="nm" data-act="ivedit" data-r="${esc(room)}" data-n="${esc(it.n)}" title="Edit item">${esc(s.n)}</span><span class="sc">${esc(c.sc??it.code??"--")}</span></div>
   <div class="ds">${esc(s.d)}${N(it.ng)?`<span class="ng">${N(it.ng)} not going</span>`:""}${(it.svc||[]).length?`<span class="ng">${it.svc.length} service${it.svc.length>1?"s":""}</span>`:""}</div><div class="im">${/\((CP|PBO)\)/.test(it.n)?"":pic(it.n,82)}</div>
   <div class="ft"><span>${R1(it.c)} cuft ${Math.round(wt(it))} lbs</span><span class="sp" style="flex:1"></span><button class="st m" data-act="ivq" data-r="${esc(room)}" data-n="${esc(it.n)}" data-c="${N(it.c)}" data-d="-1" aria-label="Less">−</button><button class="q" data-act="ivedit" data-r="${esc(room)}" data-n="${esc(it.n)}" title="Type a number, volume, weight or notes">${q}</button><button class="st p" data-act="ivq" data-r="${esc(room)}" data-n="${esc(it.n)}" data-c="${N(it.c)}" data-d="1" aria-label="More">+</button></div></div>`}
function sortItems(a){if(IV.sort==="name")return a.slice().sort((x,y)=>x.n.localeCompare(y.n));if(IV.sort==="vol")return a.slice().sort((x,y)=>N(y.q)*N(y.c)-N(x.q)*N(x.c));return a.slice().reverse()}
const NONE='<div class="ivnone">No matching items.</div>',isCP=n=>/\(CP\)/.test(n),isPBO=n=>/\(PBO\)/.test(n);
const sums=r=>`${R1((r.items||[]).reduce((t,i)=>t+N(i.q)*N(i.c),0))} cuft&nbsp; ${Math.round((r.items||[]).reduce((t,i)=>t+N(i.q)*wt(i),0))} lbs`;
const head=r=>`<div class="ivrh" data-r="${esc(r.name)}"><h3>${esc(r.name)}</h3><span class="m">${sums(r)}</span><button class="lnk" data-act="ivclear" data-r="${esc(r.name)}">Clear Items</button></div>`;
const hit=(i,q)=>(i.n+" "+((CAT.byName.get(i.n)||{}).sc??i.code??"")).toLowerCase().includes(q);
/* one room on the Summary: f = which items to show */
function roomBlock(r,f){const have=(r.items||[]).filter(i=>N(i.q)>0&&(!f||f(i))&&(!IV.q||hit(i,IV.q.toLowerCase())));
  return head(r)+(have.length?`<div class="ivgrid">${sortItems(have).map(i=>cardHtml(r.name,i)).join("")}</div>`:NONE)}
/* the left list of a room, like Smart Moving: Selected Only, Carrier Pack, Pack by Owner, then the room type's categories */
function roomCats(r){const RT=CAT.rooms.find(x=>x.name===roomKind(r.name));return [{id:"cp",name:"Carrier Pack",its:CAT.cp},{id:"pbo",name:"Pack by Owner",its:CAT.pbo},{id:"box",name:"Boxes & Bins",its:CAT.boxes}]
  .concat((RT?RT.cats:[]).map((c,i)=>({id:"k"+i,name:c.name,its:c.ids.map(id=>CAT.byId.get(id)).filter(Boolean)}))).filter(c=>c.its.length)}
/* what is in the room but not in its own categories, plus items added to the master list */
function others(r){const seen=new Set(roomCats(r).flatMap(c=>c.its.map(full)));return (r.items||[]).filter(i=>!seen.has(i.n))}
function catNav(r){const have=new Map((r.items||[]).map(i=>[i.n,N(i.q)])),n=a=>{const t=a.reduce((x,i)=>x+(have.get(full(i))||0),0);return t?` <b>${t}</b>`:""},a=(id,name,x)=>`<a class="${IV.cat===id&&!IV.q?"on":""}" data-act="ivcat" data-n="${id}">${esc(name)}${x||""}</a>`,L=roomCats(r),of=id=>L.filter(c=>c.id===id).map(c=>a(c.id,c.name,n(c.its))).join(""),o=others(r).reduce((t,i)=>t+N(i.q),0);
  return `<div class="bx">${a("sel","Selected Only",` <b>${(r.items||[]).reduce((t,i)=>t+N(i.q),0)||""}</b>`)}${of("cp")}${of("pbo")}</div>`+L.filter(c=>/^k/.test(c.id)).map(c=>a(c.id,c.name,n(c.its))).join("")+a("oth","Custom & Non-Room Items",o?` <b>${o}</b>`:"")+`<div class="bx" style="margin-top:16px">${a("all","All Categories")}${of("box")}${a("every","All Items")}</div>`}
function roomView(r){
  const have=new Map((r.items||[]).map(i=>[i.n,i])),q=IV.q.toLowerCase(),C=roomCats(r),card=i=>cardHtml(r.name,have.get(full(i))||{n:full(i),c:i.v,q:0,lb:N(i.w)}),nm=a=>IV.sort==="name"?a.slice().sort((x,y)=>full(x).trim().localeCompare(full(y).trim())):a;
  const grid=L=>`<div class="ivgrid">${L.join("")}</div>`,sec=(name,its)=>its.length?`<div class="ivcats">${esc(name)}</div>${grid(nm(its).map(card))}`:"";
  let out="";
  if(q){const own=(r.items||[]).filter(i=>!CAT.byName.has(i.n)&&hit(i,q)),hits=CAT.items.concat(CAT.cp,CAT.pbo).filter(i=>(full(i)+" "+(i.sc??"")).toLowerCase().includes(q)).slice(0,120);
    out=own.length||hits.length?grid(own.map(i=>cardHtml(r.name,i)).concat(hits.map(card))):NONE}
  else if(IV.cat==="sel"){const its=(r.items||[]).filter(i=>N(i.q)>0||N(i.ng)>0);out=its.length?grid(sortItems(its).map(i=>cardHtml(r.name,i))):`<div class="ivempty"><i>${sv("box")}</i>No items have been added to this room.</div>`}
  else if(IV.cat==="oth"){const its=others(r),n=new Set(its.map(i=>i.n)),ms=CAT.items.filter(i=>i.m&&!n.has(full(i)));out=its.length||ms.length?grid(sortItems(its).map(i=>cardHtml(r.name,i)).concat(ms.map(card))):NONE}
  else if(IV.cat==="every")out=grid(CAT.items.slice().sort((x,y)=>x.n.trim().toLowerCase().localeCompare(y.n.trim().toLowerCase())).map(card));
  else if(IV.cat!=="all"&&C.some(c=>c.id===IV.cat))out=grid(nm(C.find(x=>x.id===IV.cat).its).map(card));
  else{const L=C.filter(c=>c.id!=="cp"&&c.id!=="pbo"),seen=new Set(L.flatMap(c=>c.its.map(full)));
    const extra=(r.items||[]).filter(i=>!seen.has(i.n));if(extra.length)out=`<div class="ivcats">In this room</div>${grid(extra.map(i=>cardHtml(r.name,i)))}`;
    out+=L.map(c=>sec(c.name,c.its)).join("")}
  return head(r)+out}
function packView(kind){const L=[];(EST.rooms||[]).forEach(r=>(r.items||[]).filter(i=>N(i.q)>0&&!isCP(i.n)&&!isPBO(i.n)&&(!IV.q||hit(i,IV.q.toLowerCase()))).forEach(i=>L.push([r,i])));
  const lab=kind==="cp"?"Carrier Pack":"Pack by Owner";
  return ((EST.rooms||[]).map(r=>roomBlock(r,i=>(kind==="cp"?isCP:isPBO)(i.n))).join("")||NONE)+`<div class="ivrh" style="margin-top:32px"><h3>${kind==="cp"?"Packed by us, by item":"Packed by the owner, by item"}</h3><span class="m">How many of each item ${kind==="cp"?"our crew packs":"the customer packs"}. Packing charges are set on the estimate.</span></div>
   ${L.length?`<div class="ivpk"><table class="pk"><tr><th>Room</th><th>Item</th><th>Going</th><th>${lab}</th></tr>${L.map(([r,i])=>`<tr><td>${esc(r.name)}</td><td>${esc(i.n)}</td><td>${N(i.q)}</td><td><button class="st m" data-act="ivpk" data-k="${kind}" data-r="${esc(r.name)}" data-n="${esc(i.n)}" data-d="-1" aria-label="Less">−</button> <b style="display:inline-block;min-width:22px;text-align:center">${N(i[kind])}</b> <button class="st p" data-act="ivpk" data-k="${kind}" data-r="${esc(r.name)}" data-n="${esc(i.n)}" data-d="1" aria-label="More">+</button></td></tr>`).join("")}</table></div>`:NONE}`}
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
  let main;
  if(cur)main=roomView(cur);
  else if(IV.nav!=="inv")main=packView(IV.nav);
  else{const q=IV.q.toLowerCase(),hits=q?CAT.items.filter(i=>(full(i)+" "+(i.sc??"")).toLowerCase().includes(q)):[];
    main=(hits.length?`<div class="ivban info">To add an item, pick a room first (top left). Matches: ${hits.slice(0,12).map(i=>esc(full(i))).join(", ")}${hits.length>12?"…":""}</div>`:"")
      +(EST.rooms.map(r=>roomBlock(r)).join("")||`<div class="ivempty"><i>${sv("box")}</i>No rooms yet. <button class="lnk" data-act="ivaddroom">+ Add Room</button></div>`)}
  const rb=(n,t)=>`<button class="${(cur?cur.name:"")===n?"on":""}" data-act="ivroom" data-r="${esc(n)}">${esc(t||n)}</button>`,nv=(k,t)=>`<a class="${IV.nav===k?"on":""}" data-act="ivnav" data-n="${k}">${t}</a>`;
  $("#view").innerHTML=`<div class="ivx"><div class="ivtop"><div><a class="ivback" href="#" data-act="backest"><i>${sv("back")}</i>Back to opportunity</a><h1>Inventory</h1><div class="ivfor">For ${esc(P.opp.customer_name||(P.smx&&P.smx.cust)||"")} · #${P.opp.quote_number} <span id="es_ind"></span></div></div><span class="sp"></span>
    <div class="ivstats" id="inv_stats"><div><span>Rooms</span><b>${S.rooms}</b></div><div><span>Items</span><b>${S.items}</b></div><div><span>CP</span><b>${S.cp}</b></div><div><span>PBO</span><b>${S.pbo}</b></div><div class="big"><span>Volume</span><b>${S.vol} cuft</b></div><div class="big"><span>Weight</span><b>${S.w.toLocaleString()} lbs</b></div></div><button class="ivico" data-act="ivdens" title="Adjust Density Factor" aria-label="Adjust Density Factor">${sv("tune")}</button><div class="ivstats"><div class="big" id="iv_price" title="Estimated total, re-rated from this list"><span>Price</span><b>${money(CALC.total)}</b></div></div></div>
   ${custBanner()}${window.crmTypeList?crmTypeList.strip():""}${window.crmAskItems?crmAskItems():""}
   ${N(EST.manual_vol)>0?`<div class="ivban">The estimate uses a typed-in volume of ${N(EST.manual_vol)} cuft, not this item list (${S.vol} cuft). <button class="btn sm" data-act="invusetotal">Use the item list instead</button></div>`:""}
   <div class="ivcardw"><div class="ivbar"><span class="ivpop"><button class="ivrm" data-act="ivpop" aria-haspopup="true" aria-label="Room">${esc(cur?cur.name:"Summary")}${sv("down")}</button><span class="ivmenu"><button class="add" data-act="ivaddroom">+ Add Room</button>${rb("","Summary")}${EST.rooms.map(r=>rb(r.name)).join("")}</span></span>
    ${cur?`<span class="ivpop"><button class="ivico" data-act="ivpop" aria-haspopup="true" aria-label="Room options" style="--sw:3">${sv("dots")}</button><span class="ivmenu w"><button data-act="ivrename" data-r="${esc(cur.name)}">${sv("edit")}Edit Name</button><button data-act="ivdelroom" data-r="${esc(cur.name)}">${sv("del")}Remove Room</button></span></span>`:""}
    <input type="search" placeholder="Search..." value="${esc(IV.q)}" data-chg="ivsearch" aria-label="Search items"><button class="lnk" data-act="ivsort">${sv("sort")}Sort: ${IV.sort==="name"?"Name":IV.sort==="vol"?"Volume":"Last Updated"}</button>${cur?`<button class="lnk" data-act="ivcustwin">${sv("plus")}Add Custom Item</button>`:""}
    <span class="sp"></span><button class="lnk" data-act="ivcodes">${sv("info")}Short Codes</button>${IV.sort==="vol"?"":`<button class="lnk" data-act="ivsortvol" title="Sort by volume">Largest first</button>`}${ACT.tlopen?`<button class="btn sm" data-act="tlopen">Type or paste a list</button>`:""}<button class="btn sm" data-act="ivlink" title="Copy a link the customer can use to fill in their inventory">Customer inventory link</button></div>
   <div class="ivbody"><div class="ivnav">${cur?catNav(cur):`<div class="bx">${nv("inv","Inventory")}${nv("cp","Carrier Pack")}${nv("pbo","Pack by Owner")}</div>`}</div><div style="min-width:0">${main}</div></div></div></div>`;
}
/* the frames of smlook.js: a panel from the right, and a window in the middle */
function side(title,body,foot,w){const m=modal(`<div class="nl-h"><b>${esc(title)}</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div>${body}<div class="nl-foot"><button class="btn link" data-act="closemodal">Cancel</button>${foot}</div>`),b=$(".mbox",m);b.classList.add("nl-side");if(w&&innerWidth>900)b.style.width=w+"px";return b}
function mid(html,w,h){const b=$(".mbox",modal(html));b.classList.add("iwc");if(innerWidth>800){b.style.width=w+"px";b.style.maxWidth=w+"px";b.style.minHeight=h+"px";b.style.boxSizing="border-box"}return b}
const stepBox=(l,id,v)=>`<label>${l} *<span class="iwb n"><button type="button" class="st m" data-act="ivstep" data-i="${id}" data-d="-1" aria-label="Less">−</button><input id="${id}" type="number" min="0" value="${N(v)}"><button type="button" class="st" data-act="ivstep" data-i="${id}" data-d="1" aria-label="More">+</button></span></label>`;
/* weight: typed, or (the small calculator button on) worked out from the volume */
const sizeBoxes=(c,lb)=>`<div class="r2"><label>Volume *<span class="iwb"><input id="ie_c" type="number" step="any" min="0" value="${c===""?"":N(c)}"><u>cuft</u></span></label><label>Weight *<span class="iwb"><input id="ie_lb" type="number" step="any" min="0" value="${N(lb)>0?N(lb):N(c)?R1(N(c)*LBPC()):""}"><button type="button" class="cl ${N(lb)>0?"":"on"}" id="ie_au" data-act="ivauto" title="Work out the weight from the volume (${LBPC()} lbs per cuft)" aria-label="Work out the weight from the volume">${sv("calc")}</button><u>lbs</u></span></label></div>`;
const isAuto=()=>$("#ie_au").classList.contains("on")||!(N($("#ie_lb").value)>0);
const autoLb=()=>{const c=N($("#ie_c").value);$("#ie_lb").value=c?R1(c*LBPC()):""};
document.addEventListener("input",e=>{const id=e.target.id;if(!$("#ie_au"))return;if(id==="ie_c"){if($("#ie_au").classList.contains("on"))autoLb()}else if(id==="ie_lb")$("#ie_au").classList.remove("on");
  const g=$("#ic_go");if(g)g.disabled=!($("#iv_cn").value.trim()&&N($("#ie_c").value)>0&&N($("#ie_lb").value)>0)});
document.addEventListener("click",e=>{const o=e.target.closest(".ivx .ivpop");document.querySelectorAll(".ivx .ivpop.open").forEach(x=>{if(x!==o)x.classList.remove("open")})},true);
document.addEventListener("keydown",e=>{if(e.key==="Escape")document.querySelectorAll(".ivx .ivpop.open").forEach(x=>x.classList.remove("open"))});
/* the room types of Smart Moving, then the ones only this CRM has */
const TYPES=()=>{const a=["Bedroom","Dining Room","Kids Room","Kitchen","Living Room","Office","Other","Outdoor","Other / Custom"];return a.concat(roomList().filter(x=>!a.includes(x)))};
const freeName=t=>{let n=t,k=2;while(EST.rooms.some(r=>r.name===n))n=t+" "+(k++);return n};
function pickRoom(n){IV.room=n;IV.q="";IV.nav="inv";IV.cat="all"}
/* a change that does not touch any amount or size: saved without re-rating the charges */
function kept(){if(!EST.inv_sid||IV.sidFor!==EST.inv_sid)EST.inv_sid=IV.sidFor=newSid();IV.dirty=true;queueSave()}
/* Enter in a box of an item window presses its Save; a letter is not taken in the number boxes */
document.addEventListener("keydown",e=>{const t=e.target;if(!t.matches||!t.matches("#modal .iw input:not([type=checkbox],[type=radio])"))return;if(t.type==="number"&&/^[eE+-]$/.test(e.key)&&!e.ctrlKey&&!e.metaKey)e.preventDefault();else if(e.key==="Enter"){e.preventDefault();const b=$("#modal .nl-foot .pri");if(b&&!b.hidden&&!b.disabled)b.click()}});
/* the list follows the typing, like Smart Moving */
let STM=0;document.addEventListener("input",e=>{const s=e.target;if(!s.matches||!s.matches(".ivx .ivbar input[type=search]"))return;clearTimeout(STM);STM=setTimeout(()=>{if(s.isConnected&&s.value!==IV.q)CHG.ivsearch(s)},300)});
function svcHtml(it){const L=it&&it.svc||[];return `<div class="sh"><b>Services</b><button type="button" class="addb" data-act="ivsvcadd" ${it?"":"disabled"}>${sv("plus")}Add Services</button></div>${it?"":'<p style="margin:0">Save how many are going first.</p>'}
  <div class="svs">${L.map((n,i)=>`<div class="sv"><span>${esc(n)}</span><button type="button" data-act="ivsvcdel" data-i="${i}">Remove</button></div>`).join("")}</div>${it&&!L.length?'<p class="no" style="margin:0">No services added.</p>':""}<p class="mut sml" style="margin:0">A mark on the item only. The price does not change: add the charge on the estimate.</p>`}
const svcIt=()=>{const p=$("#ie_sv"),r=p&&rm(p.dataset.r);return r&&(r.items||[]).find(i=>i.n===p.dataset.n)};
const newSid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
function priceLine(){const e=$("#iv_price");if(e&&CALC)e.innerHTML=`<span>Price</span><b>${money(CALC.total)}</b>`}
function rm(name,create){let r=EST.rooms.find(x=>x.name===name);if(!r&&create){r={name,items:[]};EST.rooms.push(r)}return r}
/* every change here goes to the history in the Sales tab (one entry per visit, written by the database) and re-rates the charges */
function changed(){const o=P.opp,was=CALC||{},wi=was.inv||{};if(!EST.inv_sid||IV.sidFor!==EST.inv_sid)EST.inv_sid=IV.sidFor=newSid();
  if(N(EST.manual_vol)>0&&N(wi.inv)>0&&Math.abs(N(EST.manual_vol)-N(wi.inv))<=1)EST.manual_vol=""; /* typed volume was just this list's total: follow the list */
  if(typeof window.crmInvRerate==="function")try{window.crmInvRerate(N(was.vol),N(wi.up))}catch(e){console.warn("re-rate",e)}
  IV.dirty=true;queueSave();priceLine();const nv=$(".ivx .ivnav"),cr=EST.rooms.find(r=>r.name===IV.room);if(nv&&cr)nv.innerHTML=catNav(cr);document.querySelectorAll(".ivx .ivrh[data-r]").forEach(h=>{const r=EST.rooms.find(x=>x.name===h.dataset.r),m=h.querySelector(".m");if(r&&m)m.innerHTML=sums(r)});const S=stats();const e=$("#inv_stats");if(e)e.querySelectorAll("b").forEach((b,i)=>{b.textContent=[S.rooms,S.items,S.cp,S.pbo,S.vol+" cuft",S.w.toLocaleString()+" lbs"][i]})}
Object.assign(CHG,{
 ivrntype:el=>{const t=el.value,i=$("#iv_rn");i.value=t==="Other / Custom"?"":freeName(t);i.focus();i.select()},
 ivsearch:el=>{if(IV.q===el.value)return;IV.q=el.value;route();setTimeout(()=>{const s=$('.ivx input[type=search]');if(s){s.focus();s.setSelectionRange(s.value.length,s.value.length)}},0)}
});
/* Enter in the search box adds one of the item with that short code, or of the first item shown; Enter twice adds two */
document.addEventListener("keydown",e=>{const s=e.target;if(e.key!=="Enter"||!s.matches||!s.matches(".ivx .ivbar input[type=search]")||!s.value.trim())return;e.preventDefault();
  if(s.value!==IV.q)CHG.ivsearch(s);if(!IV.room)return toast("Pick a room first",true);
  setTimeout(()=>{const c=CAT.byCode.get(s.value.trim()),card=c?[...document.querySelectorAll(".ivx .ivcard .st.p")].find(b=>b.dataset.n===full(c)):document.querySelector(".ivx .ivcard .st.p");
    if(!card&&!c)return toast("No item matches",true);const n=c?full(c):card.dataset.n;ACT.ivq(card||{dataset:{r:IV.room,n,c:c.v,d:"1"},closest:()=>null});toast("Added "+n)},0)});
Object.assign(ACT,{
 ivpop:el=>{el.closest(".ivpop").classList.toggle("open")},
 ivroom:el=>{pickRoom(el.dataset.r);route()},
 /* a new room: its type, and the name the customer uses for it ("Johnny's Room"). roomKind() finds the item list by the type in brackets */
 ivaddroom:()=>{document.querySelectorAll(".ivx .ivpop.open").forEach(x=>x.classList.remove("open"));mid(`<h2 style="margin:0">Add Room</h2><div class="iwr"><label>Room Type *<select id="iv_rt" data-chg="ivrntype"><option value="" hidden></option>${TYPES().map(t=>`<option>${esc(t)}</option>`).join("")}</select></label>
   <label>Room Name *<span class="iwb"><input id="iv_rn" data-enter="ivroomadd" maxlength="60" placeholder="Room Name"><button type="button" class="x" data-act="ivrnx" aria-label="Clear">✕</button></span></label></div><div class="iwf"><button class="btn" data-act="closemodal">Cancel</button><button class="btn txt" data-act="ivroomadd" data-more="1">Create &amp; Add Another</button><button class="btn pri" data-act="ivroomadd">Add Room</button></div>`,500,396);$("#iv_rt").focus()},
 ivrnx:()=>{const i=$("#iv_rn");i.value="";i.focus()},
 ivroomadd:el=>{const t=$("#iv_rt").value,more=el&&el.dataset&&el.dataset.more;let name=$("#iv_rn").value.trim();if(!t)return toast("Pick a room type",true);if(!name)return toast("Type a room name",true);const k=t==="Other / Custom"?"Other":t;if(roomKind(name)!==roomKind(k))name+=` (${k})`;
   if(EST.rooms.some(r=>r.name===name))return toast("There is already a room with this name",true);EST.rooms.push({name,items:[]});kept();
   if(more){toast("Added "+name);$("#iv_rn").value="";$("#iv_rt").value="";$("#iv_rt").focus();route();return}pickRoom(name);closeModal();route()},
 ivrename:el=>{const n=el.dataset.r;mid(`<h2 style="margin:0">Edit Name</h2><div class="iwr"><label>Room Name *<span class="iwb"><input id="iv_rn" data-enter="ivrenamego" data-r="${esc(n)}" maxlength="60" value="${esc(n)}"><button type="button" class="x" data-act="ivrnx" aria-label="Clear">✕</button></span></label></div><div class="iwf"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ivrenamego">Save</button></div>`,500,260);const i=$("#iv_rn");i.focus();i.select()},
 ivrenamego:()=>{const i=$("#iv_rn"),r=rm(i.dataset.r);let n=i.value.trim();if(!r)return closeModal();if(!n)return toast("Type a room name",true);if(n===r.name)return closeModal();const k=roomKind(r.name);if(roomKind(n)!==k)n+=` (${k})`;
   if(EST.rooms.some(x=>x!==r&&x.name===n))return toast("There is already a room with this name",true);r.name=n;IV.room=n;closeModal();kept();route()},
 ivstep:el=>{const i=$("#"+el.dataset.i);i.value=Math.max(0,N(i.value)+ +el.dataset.d)},
 ivauto:()=>{$("#ie_au").classList.add("on");autoLb();$("#ie_lb").dispatchEvent(new Event("change",{bubbles:true}));const g=$("#ic_go");if(g)g.disabled=!($("#iv_cn").value.trim()&&N($("#ie_c").value)>0)},
 ivtab:el=>{const s=el.dataset.t==="s";$("#ie_dt").hidden=s;$("#ie_sv").hidden=!s;$("#ie_save").hidden=s;document.querySelectorAll("#modal .iwt button").forEach(b=>b.classList.toggle("on",b===el))},
 ivsvcadd:()=>{const it=svcIt();if(!it)return;const have=it.svc||[],L=plist(SET.services).map(a=>a[0]).filter(n=>!have.includes(n));{const x=$("#ie_sv .no");if(x)x.remove()}$("#ie_sv .svs").innerHTML=L.map(n=>`<label class="ck">${esc(n)}<input type="checkbox" value="${esc(n)}"></label>`).join("")+`<div><button type="button" class="btn sm pri" data-act="ivsvcgo">Add</button></div>`},
 ivsvcgo:()=>{const it=svcIt();if(!it)return;const n=[...document.querySelectorAll("#ie_sv .svs input:checked")].map(x=>x.value);if(!n.length)return toast("Tick a service first",true);it.svc=[...(it.svc||[]),...n];$("#ie_sv").innerHTML=svcHtml(it);kept();route()},
 ivsvcdel:el=>{const it=svcIt();if(!it)return;it.svc.splice(+el.dataset.i,1);if(!it.svc.length)delete it.svc;$("#ie_sv").innerHTML=svcHtml(it);kept();route()},
 /* the factor is one number for the company: prices by weight use it here and in the database, so it is only shown on a job */
 ivdens:()=>{const now=LBPC(),L=[];for(let v=5;v<=10;v+=.25)L.push(v);if(!L.includes(now)){L.push(now);L.sort((a,b)=>a-b)}
   side("Density Factor",`<div class="iw"><div class="iwn">${sv("info")}<span>Changing density factor will not override manual weight entries.</span></div><div class="iwd">${L.map(v=>`<label><input type="radio" name="iv_df" ${v===now?"checked":""} disabled>${v.toFixed(2)}${v===now?" (Default)":""}</label>`).join("")}</div><p class="mut sml" style="margin:0">Pounds per cubic foot. It is the same for every job, because the prices by weight use it. It is changed in Settings, Tariff.</p></div>`,`<button class="btn pri" disabled>Change Density Factor</button>`)},
 ivq:el=>{const r=rm(el.dataset.r,true);let it=r.items.find(i=>i.n===el.dataset.n);if(!it){const c=CAT.byName.get(el.dataset.n);it={n:el.dataset.n,c:N(el.dataset.c),q:0};if(c&&N(c.w))it.lb=N(c.w);if(c&&c.sc!=null)it.code=c.sc;r.items.push(it)}
   it.q=Math.max(0,N(it.q)+ +el.dataset.d);packCap(it);if(!it.q&&!N(it.ng))r.items=r.items.filter(i=>i!==it);
   const card=el.closest(".ivcard");if(card){card.querySelector(".q").textContent=it.q;card.classList.toggle("zero",!it.q)}changed()},
 ivpk:el=>{const r=rm(el.dataset.r);const it=r&&r.items.find(i=>i.n===el.dataset.n);if(!it)return;const k=el.dataset.k;it[k]=Math.max(0,Math.min(N(it.q),N(it[k])+ +el.dataset.d));changed();route()},
 ivclear:el=>{const r=rm(el.dataset.r);if(!r)return;ivAsk("Clear items",`Remove every item from <b>${esc(r.name)}</b>?`,"Clear Items",()=>{r.items=[];changed();route()})},
 ivdelroom:el=>{const r=rm(el.dataset.r);if(!r)return;const go2=()=>{EST.rooms=EST.rooms.filter(x=>x!==r);IV.room="";changed();route()};if(!(r.items||[]).length)return go2();ivAsk("Remove room",`Remove the room <b>${esc(r.name)}</b> and its items?`,"Remove Room",go2)},
 ivaskgo:()=>{const f=IV_PEND;IV_PEND=null;closeModal();if(f)f()},
 ivcustwin:()=>{const adm=!!(BOOT&&BOOT.me&&BOOT.me.role==="admin");side("Create Custom Item",`<div class="iw"><label>Item Name *<input id="iv_cn" maxlength="100" value="${esc(IV.q)}"></label>${sizeBoxes("",0)}<div class="r2">${stepBox("Going","iv_cq",0)}${stepBox("Not Going","iv_cg",0)}</div>
    <label>Description<input id="iv_cd" maxlength="100"></label><label>Notes<textarea id="iv_co" placeholder="Add a note"></textarea></label><label class="ck" ${adm?"":'title="Only an administrator can change the master list" style="opacity:.6"'}>Add to my master list<input type="checkbox" id="iv_cm" ${adm?"":"disabled"}></label></div>`,`<button class="btn pri" id="ic_go" data-act="ivcustom" disabled>Create</button>`);$("#iv_cn").focus()},
 ivcustom:async()=>{const cl=v=>v.replace(/[|\n\r]+/g," ").replace(/\s+/g," ").trim(),n=cl($("#iv_cn").value),d=cl($("#iv_cd").value),c=N($("#ie_c").value),q=Math.max(0,N($("#iv_cq").value)),ng=Math.max(0,N($("#iv_cg").value)),no=$("#iv_co").value.trim(),lb=isAuto()?0:N($("#ie_lb").value),mst=$("#iv_cm").checked;if(!n||!(c>0))return toast("Type the item name and its cubic feet",true);
   const r=rm(IV.room,true),name=d?`${n} (${d})`:n;let it=r.items.find(i=>i.n===name);if(it)it.q=N(it.q)+q;else r.items.push(it={n:name,c,q,...(lb>0?{lb}:{}),custom:true});if(ng)it.ng=N(it.ng)+ng;if(no)it.note=no;closeModal();changed();route();toast("Added "+name);
   if(mst)try{await reboot(true);if(!catalog().some(x=>nk(x.n)===nk(name))){const v=String(SET.inventory||"").replace(/\s+$/,"")+`\n* | ${name} | ${c} |  | ${lb||R1(c*LBPC())} | `;await api("setting_save",{key:"inventory",value:v});SET.inventory=v;BOOT_AT=0}
     if(!CAT.byName.has(name)){const x={id:"m:"+nk(name),n,d,sc:null,v:c,w:lb||null,m:true};CAT.items.push(x);CAT.byId.set(x.id,x);CAT.byName.set(name,x)}toast(name+" is on the master list")}catch(e){fail(e)}},
 ivsort:()=>{IV.sort=IV.sort==="updated"?"name":"updated";route()},
 ivsortvol:()=>{IV.sort="vol";route()},
 ivcat:el=>{IV.cat=el.dataset.n;IV.q="";route()},
 ivnav:el=>{IV.nav=el.dataset.n;route()},
 ivcodes:()=>{const x=CAT.items.find(i=>i.n==="Bookcase"&&i.sc!=null)||CAT.items[0];if(!x)return;mid(`<h2 style="margin:0 0 16px">Short Codes</h2><div class="iws"><p>Each item has an inventory short code assigned to it.</p><div class="pc" aria-hidden="true"><div class="a"><span>${esc(x.n)}</span><i>${esc(x.sc)}</i></div><div class="b"><span>${esc(x.d)}</span>${pic(full(x),55)}</div><div class="c">${N(x.v)} cuft ${Math.round(N(x.w)||N(x.v)*LBPC())} lbs</div><svg class="ar" viewBox="0 0 66 30"><path d="M62 15H6M16 5L6 15l10 10"/></svg></div>
    <p>You can search by short code to quickly locate items.</p><p>Short codes can be changed in your <a href="#" data-act="ivcodeset">inventory settings</a>.</p>${IV.room?`<div class="qa"><input id="iv_code" data-enter="ivcodeadd" placeholder="Short code" aria-label="Short code"><input id="iv_codeq" data-enter="ivcodeadd" type="number" value="1" min="1" aria-label="Quantity"><button class="btn sm" data-act="ivcodeadd">Add to this room</button></div>`:""}</div><div class="iwf"><button class="btn pri" data-act="closemodal">OK</button></div>`,640,586)},
 ivcodeset:()=>{closeModal();if(IV.dirty){IV.dirty=false;saveEstimate(true)}ST.sxr="inventory";ST.sxu=null;go("settings")},
 ivcodeadd:()=>{const c=CAT.byCode.get(String($("#iv_code").value).trim()),q=Math.max(1,N($("#iv_codeq").value)||1);if(!c)return toast("No item has that short code",true);if(!IV.room)return toast("Pick a room first",true);
   const r=rm(IV.room,true),name=full(c);const it=r.items.find(i=>i.n===name);if(it)it.q=N(it.q)+q;else r.items.push({n:name,c:c.v,q,...(N(c.w)?{lb:N(c.w)}:{}),code:c.sc});changed();route();$("#iv_code").value="";$("#iv_code").focus();toast(`Added ${q} × ${name}`)},
 ivedit:el=>{const r=rm(el.dataset.r,true);let it=r.items.find(i=>i.n===el.dataset.n);const s=split(el.dataset.n),c=CAT.byName.get(el.dataset.n)||{};const cur=it||{n:el.dataset.n,c:c.v||0,q:0,lb:N(c.w)};
   side(s.n+" details",`<div class="iwt"><button type="button" class="on" data-act="ivtab" data-t="d">Item Details</button><button type="button" data-act="ivtab" data-t="s">Services</button></div>
    <div class="iw" id="ie_dt"><div class="r2">${stepBox("Going","ie_q",cur.q)}${stepBox("Not Going","ie_ng",cur.ng)}</div>${sizeBoxes(cur.c,cur.lb)}<hr><label>Notes<textarea id="ie_no" placeholder="Add a note">${esc(cur.note||"")}</textarea></label>
     <hr><label>Name<input id="ie_n" value="${esc(s.n)}"></label><label>Description<input id="ie_d" value="${esc(s.d)}"></label><span class="mut sml">${esc(r.name)}${c.sc!=null?" · short code "+esc(c.sc):""}</span></div>
    <div class="iw" id="ie_sv" data-r="${esc(r.name)}" data-n="${esc(el.dataset.n)}" hidden>${svcHtml(it)}</div>`,`<button class="btn pri" id="ie_save" data-act="ieditgo" data-c="${N(cur.c)}" data-r="${esc(r.name)}" data-n="${esc(el.dataset.n)}">Save</button>`,528);if(innerWidth>900)$("#ie_q").focus()},
 ieditgo:el=>{const r=rm(el.dataset.r,true);let it=r.items.find(i=>i.n===el.dataset.n);if(!it){it={n:el.dataset.n};r.items.push(it)}
   const n=$("#ie_n").value.trim(),d=$("#ie_d").value.trim();if(!n)return toast("Name is required",true);if($("#ie_q").value.trim()==="")return toast("Type how many are going",true);if(!(N($("#ie_c").value)>0)&&!($("#ie_c").value.trim()!==""&&!N(el.dataset.c)))return toast("Type the volume",true);const full_=d?`${n} (${d})`:n;if(r.items.some(i=>i!==it&&i.n===full_)){if(!N(it.q)&&!N(it.ng))r.items=r.items.filter(i=>i!==it);return toast("This room already has "+full_+". Change its number instead.",true)}it.n=full_;it.c=N($("#ie_c").value);const lb=isAuto()?0:N($("#ie_lb").value);if(lb>0)it.lb=lb;else delete it.lb;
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
