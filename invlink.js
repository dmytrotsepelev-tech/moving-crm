/* ============ Customer inventory link (?i=<portal token>) — laid out like Smart Moving's inventory tool.
   Screen 1 "Summary": every room with what is in it, + Add Room, a note for the movers, Save.
   Screen 2 a room: Selected Only / Boxes / the room type's categories / All Items (left list on a computer, a swipe
   row on a phone), item cards with a picture, size and − qty +, search over the whole item list, Add Custom Item.
   Items, sizes and categories come from inv-catalog.json (Elite's own Smart Moving list, 412 items). The pictures are
   Smart Moving's own (see inventory.js); rooms, and items it has no picture for, use the catalog's icons
   (Material Design Icons, Apache 2.0, plus our own drawings).
   The bar at the bottom shows the price of the list as it is on the screen (action "price").
   Saving: every change is kept as a draft (action "save"); the Save button puts the list on the job (action "submit").
   The crew app opens the same page with &by=<name>. Needs inventory.js (window.crmInv). ============ */
(function(){
"use strict";
const T=window.crmInv;if(!T)return;
const {N,R1,full,split,cat,roomKind,pic}=T;
const css=document.createElement("style");
css.textContent=`
.il{--b:#306eba;--b2:#e8f1fb;--ln:#e1e6ec;--mut:#5d6875;--ink:#1d2733;color:var(--ink);font-size:15px;line-height:1.4;max-width:1180px;margin:0 auto;padding:0 14px 120px;min-height:100vh}
.il *{box-sizing:border-box}.il button{font:inherit;color:inherit;cursor:pointer}.il svg.g{width:1em;height:1em;fill:currentColor;display:block}
.il-top{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--ln)}.il-top img{height:38px;width:auto;max-width:170px;object-fit:contain}.il-top .sp{flex:1}.il-top a{color:var(--b);font-weight:600;font-size:14px;text-decoration:none;white-space:nowrap}
.il h1{font-size:23px;font-weight:600;margin:18px 0 2px;letter-spacing:-.01em}.il .sub{color:var(--mut);font-size:13.5px}.il .hi{margin:10px 0 0;max-width:62ch}
.il-st{display:grid;grid-template-columns:repeat(4,1fr);background:#fff;border:1px solid var(--ln);border-radius:10px;margin:16px 0}.il-st div{padding:10px 12px;border-left:1px solid var(--ln);min-width:0}.il-st div:first-child{border-left:0}.il-st span{display:block;color:var(--mut);font-size:12px}.il-st b{font-size:17px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.il-rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px}
.il-room{display:flex;align-items:center;gap:12px;text-align:left;background:#fff;border:1px solid var(--ln);border-radius:10px;padding:12px;min-height:76px;width:100%}.il-room:hover{border-color:var(--b)}
.il-room .ic{flex:none;width:46px;height:46px;border-radius:10px;background:var(--b2);color:var(--b);display:grid;place-items:center;font-size:26px}.il-room .tx{flex:1;min-width:0}.il-room .tx b{display:block;font-weight:600;font-size:16px}.il-room .tx small{display:block;color:var(--mut);font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.il-room .go{color:var(--b);font-size:22px;flex:none}
.il-room.add{border-style:dashed;border-color:#a9bfda;color:var(--b);background:transparent}.il-room.add .tx b{font-size:15px}
.il-note{margin-top:18px}.il-note label{display:block;font-weight:600;margin-bottom:6px}.il textarea,.il input[type=text],.il input[type=search],.il input[type=number],.il select{font:inherit;font-size:16px;width:100%;border:1px solid #c5ced8;border-radius:8px;padding:10px 12px;background:#fff;color:var(--ink)}.il textarea{min-height:76px;resize:vertical}
.il :focus-visible{outline:2px solid var(--b);outline-offset:1px}
.il-rh{position:sticky;top:0;z-index:4;background:#f7f8fa;margin:0 -14px;padding:10px 14px 0;border-bottom:1px solid var(--ln)}
.il-rl{display:flex;align-items:center;gap:8px}.il-back{border:0;background:none;color:var(--b)!important;padding:8px 6px 8px 0;font-size:14px!important;white-space:nowrap}.il-rn{flex:1;min-width:0;display:flex;align-items:center;justify-content:center;gap:4px;border:0;background:none;color:var(--b)!important;font-size:18px!important;font-weight:600;padding:8px 4px}.il-rn span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.il-dots{border:0;background:none;width:40px;height:40px;font-size:22px!important;display:grid;place-items:center;border-radius:8px}.il-srch{margin:4px 0 10px;position:relative}.il-srch input{padding-left:40px!important}.il-srch svg{position:absolute;left:12px;top:13px;font-size:20px;color:var(--mut)}
.il-nav{display:flex;gap:6px;overflow-x:auto;margin:0 -14px;padding:0 14px 10px;scrollbar-width:none}.il-nav::-webkit-scrollbar{display:none}.il-nav button{flex:none;border:1px solid #c9d6e6;background:#fff;color:var(--b);border-radius:18px;padding:7px 13px;font-size:14px;white-space:nowrap}.il-nav button.on{background:var(--b);border-color:var(--b);color:#fff}.il-nav i{font-style:normal;opacity:.75;margin-left:4px;font-variant-numeric:tabular-nums}
.il-cat{display:flex;align-items:baseline;gap:8px;margin:20px 0 9px;scroll-margin-top:160px}.il-cat h2{font-size:16px;font-weight:600;margin:0}.il-cat span{color:var(--mut);font-size:13px}
.il-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.il-card{background:#fff;border:1px solid var(--ln);border-radius:10px;display:flex;flex-direction:column;min-height:176px;overflow:hidden}.il-card.has{border-color:var(--b);box-shadow:inset 0 0 0 1px var(--b)}
.il-tap{flex:1;border:0;background:none;text-align:left;padding:10px 10px 6px;display:flex;flex-direction:column;gap:1px;width:100%}.il-tap .im{height:76px;margin-bottom:6px;display:flex;align-items:center;justify-content:center}.il-tap b{font-weight:600;font-size:14.5px;line-height:1.25;overflow-wrap:anywhere}.il-tap small{color:var(--mut);font-size:12.5px;line-height:1.3}
.il-ft{display:flex;align-items:center;gap:2px;border-top:1px solid #edf0f4;padding:5px 6px 5px 10px}.il-ft>span{flex:1;color:var(--mut);font-size:12px;white-space:nowrap}.il-ft button{width:34px;height:34px;border-radius:50%;border:0;background:var(--b2);color:var(--b);font-size:20px;line-height:1;display:grid;place-items:center;flex:none}.il-ft button.m{background:#eef0f3;color:#5d6875}.il-card:not(.has) .m,.il-card:not(.has) input{visibility:hidden}
.il-ft input[type=number]{width:36px;border:0;background:none;padding:4px 0;text-align:center;font-weight:600;color:var(--b);-moz-appearance:textfield;border-radius:4px}.il-ft input::-webkit-inner-spin-button,.il-ft input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
.il-empty{background:#fff;border:1px dashed #b9c6d6;border-radius:10px;padding:22px 16px;text-align:center;color:var(--mut)}.il-empty .bt{margin-top:12px}
.il-more{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}.il .bt{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--b);background:#fff;color:var(--b);border-radius:8px;padding:10px 16px;font-weight:600;min-height:44px}.il .bt.p{background:var(--b);color:#fff}.il .bt.d{border-color:#c62828;color:#c62828}.il .bt[disabled]{opacity:.55}
.il-bar{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid var(--ln);box-shadow:0 -3px 12px rgba(25,45,70,.08);z-index:6;padding:9px 14px calc(9px + env(safe-area-inset-bottom))}.il-bar>div{max-width:1152px;margin:0 auto;display:flex;align-items:center;gap:12px}.il-bar .tx{flex:1;min-width:0}.il-bar .tx b{display:block;font-weight:600;font-variant-numeric:tabular-nums}.il-bar .tx small{display:block;color:var(--mut);font-size:12.5px;line-height:1.25}.il-bar .tx small.bad{color:#b3261e}.il-bar .tx small.ok{color:#1e7a34}.il-bar .bt{min-width:104px}.il-pr{flex:none;text-align:right;transition:opacity .15s}.il-pr span{display:block;color:var(--mut);font-size:12.5px;line-height:1.25}.il-pr b{display:block;font-size:20px;font-weight:700;line-height:1.25;font-variant-numeric:tabular-nums;white-space:nowrap}.il-pr b.t{font-size:14px;font-weight:600;white-space:normal;max-width:190px}.il-pr.wait{opacity:.45}
.il-ov{position:fixed;inset:0;background:rgba(20,32,48,.45);z-index:20;display:flex;align-items:flex-end;justify-content:center}.il-sh{background:#fff;width:100%;max-width:480px;max-height:86vh;overflow:auto;border-radius:16px 16px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom))}.il-sh h2{font-size:18px;font-weight:600;margin:0 0 10px}.il-sh p{margin:0 0 12px;color:var(--mut)}
.il-li{display:flex;align-items:center;gap:12px;width:100%;border:0;border-bottom:1px solid #edf0f4;background:none;text-align:left;padding:11px 4px;min-height:48px}.il-li .g{font-size:24px!important;color:var(--b)}.il-li b{flex:1;font-weight:500}.il-li.on b{font-weight:700}.il-li small{color:var(--mut);font-variant-numeric:tabular-nums}
.il-types{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:14px}.il-types button{border:1px solid var(--ln);border-radius:10px;background:#fff;padding:10px 4px;font-size:13px;display:flex;flex-direction:column;align-items:center;gap:5px}.il-types .g{font-size:28px!important;color:var(--b)}.il-types button.on{border-color:var(--b);background:var(--b2)}
.il-f{margin-bottom:12px}.il-f>span{display:block;font-weight:600;font-size:14px;margin-bottom:5px}.il-dim{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}.il-act{display:flex;gap:10px;justify-content:flex-end;margin-top:16px}.il-sz{display:grid;grid-template-columns:1fr 1fr;gap:8px}.il-sz button{border:1px solid var(--ln);border-radius:9px;background:#fff;padding:9px 10px;text-align:left}.il-sz b{display:block;font-weight:600;font-size:14px}.il-sz small{color:var(--mut);font-size:12.5px}.il-sz button.on{border-color:var(--b);background:var(--b2)}
.il-tag{font-size:12.5px;color:var(--mut)}
@media(max-width:599px){.il{padding-bottom:160px}.il-bar.pr>div{flex-wrap:wrap;gap:4px 12px}.il-bar.pr .il-pr{order:-2;flex:1;text-align:left;min-width:0}.il-bar.pr .bt{order:-1}.il-bar.pr .tx{flex:1 0 100%}.il-bar.pr .tx b{display:inline;font-size:13px}.il-bar.pr .tx small{display:inline;margin-left:6px}}
@media(max-width:480px){.il-st div{padding:10px 8px}.il-st b{font-size:15px}.il-room .tx b{font-size:15.5px}}
@media(max-width:759px){.il-nav{position:sticky;top:107px;z-index:3;background:#f7f8fa;padding-top:10px!important;border-bottom:1px solid var(--ln)}.il-rh{border-bottom:0}}
@media(max-width:359px){.il-st b{font-size:13.5px}.il-st div{padding:9px 6px}.il-ft>span{font-size:11px}}
@media(min-width:760px){.il-grid{grid-template-columns:repeat(auto-fill,minmax(178px,1fr))}.il-ov{align-items:center}.il-sh{border-radius:14px}.il-st{max-width:560px}
 .il-rh{margin:0 0 14px;padding:10px 0;background:#f7f8fa}.il-rn{flex:0 1 auto;justify-content:flex-start;padding-left:10px}.il-rl .il-srch{flex:1;max-width:420px;margin:0 0 0 auto}
 .il-body{display:grid;grid-template-columns:190px minmax(0,1fr);gap:20px;align-items:start}.il-nav{position:sticky;top:74px;flex-direction:column;gap:0;margin:0;padding:6px 0;background:#eef1f5;border-radius:8px;max-height:calc(100vh - 170px);overflow:auto}.il-nav button{border:0;border-left:3px solid transparent;border-radius:0;background:none;text-align:left;padding:8px 14px;white-space:normal}.il-nav button.on{background:#fff;border-left-color:var(--b);color:var(--ink);font-weight:600}.il-cat:first-child{margin-top:2px}.il-cat{scroll-margin-top:84px}}`;
const RIC={"Bedroom":"bed-king","Dining Room":"silverware-fork-knife","Kids Room":"teddy-bear","Kitchen":"fridge","Living Room":"sofa","Office":"desk","Other":"archive","Outdoor":"tree"};
const SPIC=[[/garage|carport/i,"garage"],[/bath/i,"shower"],[/storage|warehouse|pod\b/i,"warehouse"],[/laundry/i,"washing-machine"],[/closet/i,"hanger"],[/nursery|baby/i,"baby-carriage"],[/hall|entry|foyer/i,"door"],[/gym|fitness/i,"dumbbell"],[/bar\b/i,"bottle-wine"]];
/* rooms offered by "Add Room": Smart Moving's 8 room types, then common names that use one of those types */
const PLUS=["Garage","Laundry Room","Bathroom","Storage Unit","Family Room","Nursery"];

window.crmInvPage=async function(token){
  document.head.appendChild(css);
  const root=document.getElementById("root")||document.body,C=(typeof DEF!=="undefined"&&DEF.company)||{name:"Elite Furniture Moving",phone:"(619) 731-0745"};
  const call=(action,p)=>restCall("crm_portal_inventory",{token,action,p:p||{}},false);
  const by=new URLSearchParams(location.search).get("by")||""; /* opened from the crew app: the change is the mover's */
  const fail=m=>{root.innerHTML=`<div class="il"><h1>Moving inventory</h1><p role="alert">${esc(m)}</p><p>Need help? Call us at <a href="tel:${esc(String(C.phone).replace(/[^\d+]/g,""))}">${esc(C.phone)}</a>.</p><button class="bt p" onclick="location.reload()">Try again</button></div>`};
  const [CAT,d]=await Promise.all([cat(),call("get").catch(e=>({err:e.message}))]);
  if(d.err)return fail(d.err);
  if(!CAT.items.length)return fail("The item list did not load. Please check your connection.");
  document.body.insertAdjacentHTML("beforeend",`<svg width="0" height="0" style="position:absolute" aria-hidden="true">${Object.entries(CAT.icons||{}).map(([k,p])=>`<symbol id="ig-${k}" viewBox="0 0 24 24"><path fill-rule="evenodd" d="${p}"/></symbol>`).join("")}</svg>`);
  const g=k=>`<svg class="g" aria-hidden="true"><use href="#ig-${k}"/></svg>`;
  const rIcon=n=>{for(const [re,i] of SPIC)if(re.test(n))return i;return RIC[roomKind(n)]||"archive"};
  let rooms=(d.rooms||[]).map(r=>({name:r.name,items:(r.items||[]).map(i=>({n:i.n,c:N(i.c),q:N(i.q),...(i.custom?{custom:true}:{})}))}));
  if(!rooms.length)rooms=CAT.rooms.filter(r=>r.def).map(r=>({name:r.name,items:[]}));
  let cur=null,view="all",q="",note=String(d.note||""),timer=null,msg="",cls="",busy=false,chain=Promise.resolve(),pending=false;
  const lb=i=>{const c=CAT.byName.get(i.n);return c&&N(c.w)>0?N(c.w):N(i.c)*7};
  const sum=rs=>{let n=0,v=0,w=0;rs.forEach(r=>r.items.forEach(i=>{n+=i.q;v+=i.q*i.c;w+=i.q*lb(i)}));return {n,v:R1(v),w:Math.round(w)}};
  const plural=(n,w)=>`${n.toLocaleString()} ${w}${n===1?"":"s"}`;
  const cu=v=>`${v.toLocaleString()} cu ft`;

  /* ---- saving ---- */
  const body=()=>({rooms,note,...(by?{by}:{})});
  /* the price of the list on the screen: the database works it out with the same steps as Save, so both always agree.
     Not on the movers' own page (&by=). */
  const money=v=>"$"+N(v).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
  let price=null,pst="",pn=0,pt=null;
  const reprice=()=>{clearTimeout(pt);if(by||!d.open)return;const k=++pn;if(!sum(rooms).n){price=null;pst="";return}
    pst="wait";pt=setTimeout(async()=>{let x=null,s="ok";try{x=(await call("price",{rooms})).price||null}catch(e){s="err"}if(k!==pn)return;price=x;pst=s;bar()},350)};
  const priceTx=()=>{const p=price;if(!p)return null;
    if(p.kind==="hourly")return ["Hourly rate, "+p.men+" movers",money(p.rate)+" / hr"];
    if(p.kind==="truck")return ["Truck fee"+(p.rate?" + "+money(p.rate)+" / hr":" + hourly rate"),money(p.fee)];
    if(p.kind==="range")return ["Estimated price",money(p.lo)+" – "+money(p.hi)];
    if(p.kind==="total")return [p.nb?"Estimated price":"Price for this list",money(p.total)];return null};
  const priceHtml=()=>{if(by)return "";const x=priceTx(),t=x?null:pst==="wait"?"Working it out…":pst==="err"?"The price did not load":!sum(rooms).n?"Add items to see it":"Call us to confirm it";
    return `<div class="il-pr ${pst==="wait"?"wait":""}" aria-live="polite" aria-busy="${pst==="wait"}"><span>${esc(x?x[0]:"Price")}</span><b class="${x?"":"t"}">${esc(x?x[1]:t)}</b></div>`};
  const say=(m,c)=>{msg=m;cls=c||"";bar()};
  const draft=()=>{clearTimeout(timer);timer=null;pending=false;chain=chain.then(async()=>{try{await call("save",body());if(!pending&&!busy)say("Draft saved. Press Save when you are done.")}catch(e){say(e.message,"bad")}})};
  const changed=noteOnly=>{pending=true;if(!noteOnly)reprice();say("Press Save when you are done.");clearTimeout(timer);timer=setTimeout(draft,1200)};
  const submit=()=>{if(busy)return;if(!sum(rooms).n)return say("Add at least one item first.","bad");
    clearTimeout(timer);timer=null;pending=false;busy=true;say("Saving…");
    chain=chain.then(async()=>{try{const k=pn,x=await call("submit",body());busy=false;if(k===pn&&!by&&"price" in x){clearTimeout(pt);pn++;price=x.price||null;pst="ok"}say(pending?"Press Save when you are done.":"Saved. We have your list.",pending?"":"ok");thanks()}catch(e){busy=false;say(e.message,"bad")}})};
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&timer)draft()});
  const bar=()=>{const b=document.getElementById("il_bar");if(!b)return;const t=sum(rooms);b.classList.toggle("pr",!by);b.innerHTML=`<div><div class="tx"><b>${plural(t.n,"item")} · ${cu(t.v)}</b><small class="${cls}" role="status">${esc(msg||"Your changes are kept as you go.")}</small></div>${priceHtml()}<button class="bt p" data-il="save" ${busy?"disabled":""}>Save</button></div>`};

  /* ---- pieces ---- */
  const head=()=>`<div class="il-top"><img src="logo-black.svg" alt="${esc(C.name)}" onerror="this.outerHTML='<b>${esc(C.name)}</b>'"><span class="sp"></span><a href="tel:${esc(String(C.phone).replace(/[^\d+]/g,""))}">${esc(C.phone)}</a></div>`;
  const card=(it)=>{const s=split(it.n),k=esc(it.n);return `<div class="il-card ${it.q?"has":""}" data-n="${k}" data-c="${it.c}"><button class="il-tap" data-il="inc" aria-label="Add one ${k}"><span class="im">${pic(it.n,76)}</span><b>${esc(s.n)}</b>${s.d?`<small>${esc(s.d)}</small>`:""}</button>
    <div class="il-ft"><span>${cu(R1(it.c))}</span><button class="m" data-il="dec" aria-label="One less ${k}">−</button><input type="number" inputmode="numeric" min="0" max="999" value="${it.q}" data-il="qty" aria-label="How many: ${k}"><button data-il="inc" aria-label="One more ${k}">+</button></div></div>`};
  const sec=(id,name,its,extra)=>its.length?`<div class="il-cat" id="c_${id}"><h2>${esc(name)}</h2><span>${extra||its.length}</span></div><div class="il-grid">${its.map(card).join("")}</div>`:"";
  const cats=r=>{const have=new Map(r.items.map(i=>[i.n,i])),at=i=>have.get(full(i))||{n:full(i),c:i.v,q:0},RT=CAT.rooms.find(x=>x.name===roomKind(r.name));
    const L=[{id:"box",name:"Boxes & Bins",its:CAT.boxes.map(at)}];(RT?RT.cats:[]).forEach((c,i)=>L.push({id:"k"+i,name:c.name,its:c.ids.map(x=>CAT.byId.get(x)).filter(Boolean).map(at)}));return {L:L.filter(x=>x.its.length),at}};
  const list=r=>{const {L,at}=cats(r),sel=r.items.filter(i=>i.q>0),next=rooms[(rooms.indexOf(r)+1)%rooms.length];let h;
    const tail=`<div class="il-more"><button class="bt" data-il="custom">+ Add Custom Item</button>${view!=="every"||q?`<button class="bt" data-il="view" data-v="every">See all ${CAT.items.length} items</button>`:""}${next&&next!==r?`<button class="bt" data-il="room" data-i="${rooms.indexOf(next)}">Next room: ${esc(next.name)} ›</button>`:""}</div>`;
    if(q){const w=q.toLowerCase().split(/\s+/).filter(Boolean),hit=x=>w.every(t=>x.toLowerCase().includes(t));
      const its=CAT.items.filter(i=>hit(full(i)+" "+(i.sc??""))).map(at),mine=sel.filter(i=>!CAT.byName.has(i.n)&&hit(i.n));const all=mine.concat(its);
      return (all.length?sec("q",`Results for “${q}”`,all):`<div class="il-empty">Nothing on the list matches “${esc(q)}”.<br><button class="bt p" data-il="custom" data-v="${esc(q)}">Add “${esc(q)}” as a custom item</button></div>`)+(all.length?tail:"")}
    if(view==="sel")h=sec("sel","Selected Only",sel,plural(sum([r]).n,"item"))||`<div class="il-empty">Nothing in ${esc(r.name)} yet.<br><button class="bt" data-il="view" data-v="all">Show the items</button></div>`;
    else if(view==="every")h=sec("every","All Items",CAT.items.slice().sort((a,b)=>a.n.trim().toLowerCase().localeCompare(b.n.trim().toLowerCase())||a.v-b.v).map(at));
    else if(view==="all"){const known=new Set(L.flatMap(c=>c.its.map(i=>i.n))),mine=sel.filter(i=>!known.has(i.n));h=sec("mine","Your other items",mine)+L.map(c=>sec(c.id,c.name,c.its)).join("")}
    else{const c=L.find(x=>x.id===view);h=c?sec(c.id,c.name,c.its):""}
    return h+tail};
  const navHtml=r=>{const {L}=cats(r),s=sum([r]).n,b=(v,t,n)=>`<button class="${!q&&view===v?"on":""}" data-il="view" data-v="${v}" ${!q&&view===v?'aria-current="true"':""}>${esc(t)}${n?`<i>${n}</i>`:""}</button>`;
    return b("all","All Categories")+b("sel","Selected Only",s)+L.map(c=>b(c.id,c.name,c.its.reduce((t,i)=>t+i.q,0))).join("")+b("every","All Items")};

  /* ---- screens ---- */
  const page=h=>{root.innerHTML=`<div class="il">${h}${d.open?'<div class="il-bar" id="il_bar"></div>':""}</div>`;bar()};
  const home=()=>{cur=null;q="";const t=sum(rooms),used=rooms.filter(r=>r.items.some(i=>i.q>0)).length;
    page(`${head()}<h1>${by?"Moving inventory":"Your moving inventory"}</h1><div class="sub">Move #${esc(d.quote_number)}${d.service_date?" · "+esc(sdate(d.service_date)):""}</div>
      ${d.open?`<p class="hi">${by?"":`Hi${d.first_name?" "+esc(d.first_name):""}! `}Open each room and tap the items ${by?"that are going":"you are moving"}. ${by?"":"Your price is based on this list, so please include everything, boxes too. "}Press <b>Save</b> when you are done.</p>`:`<p class="hi" role="alert"><b>This move is closed</b>, so the inventory can't be changed here. Please call us to make a change.</p>`}
      <div class="il-st"><div><span>Rooms</span><b>${used}</b></div><div><span>Items</span><b>${t.n.toLocaleString()}</b></div><div><span>Volume</span><b>${cu(t.v)}</b></div><div><span>Weight</span><b>${t.w.toLocaleString()} lbs</b></div></div>
      <div class="il-rooms">${rooms.map((r,i)=>{const s=sum([r]),top=r.items.filter(x=>x.q>0).map(x=>`${x.q} ${split(x.n).n}`).join(", ");return `<button class="il-room" data-il="room" data-i="${i}"><span class="ic">${g(rIcon(r.name))}</span><span class="tx"><b>${esc(r.name)}</b><small>${s.n?`${plural(s.n,"item")} · ${cu(s.v)}`:"No items yet"}</small>${top?`<small>${esc(top)}</small>`:""}</span><span class="go" aria-hidden="true">›</span></button>`}).join("")}
      ${d.open?`<button class="il-room add" data-il="addroom"><span class="ic" aria-hidden="true">+</span><span class="tx"><b>Add Room</b><small>Garage, storage unit, second bedroom</small></span></button>`:""}</div>
      ${d.open&&!by?`<div class="il-note"><label for="il_note">Anything we should know?</label><textarea id="il_note" maxlength="1000" data-il="note" placeholder="For example: the piano is upstairs, or the desk is staying">${esc(note)}</textarea></div>`:""}`)};
  const roomPage=(top)=>{const r=cur;if(!d.open)view="sel";
    page(`<div class="il-rh"><div class="il-rl"><button class="il-back" data-il="home">‹ Summary</button><button class="il-rn" data-il="pick" aria-haspopup="dialog"><span>${esc(r.name)}</span> ▾</button>${d.open?`<button class="il-dots" data-il="menu" aria-label="Room options">⋮</button><span class="il-srch wide"></span>`:""}</div>${d.open?`<div class="il-srch slim"></div>`:""}</div>
      <div class="il-body"><nav class="il-nav" id="il_nav" aria-label="Categories">${d.open?navHtml(r):""}</nav><div id="il_list"></div></div>`);
    if(d.open){const slot=root.querySelector(matchMedia("(min-width:760px)").matches?".il-srch.wide":".il-srch.slim");root.querySelectorAll(".il-srch").forEach(x=>{if(x!==slot)x.remove()});
      slot.innerHTML=`<svg class="g" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 3a6.500 6.500 0 0 1 5.200 10.400l5.600 5.600-1.400 1.400-5.600-5.600A6.500 6.500 0 1 1 9.500 3zm0 2a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9z"/></svg><input type="search" placeholder="Search all ${CAT.items.length} items" value="${esc(q)}" data-il="search" aria-label="Search items" enterkeyhint="search">`}
    paint();if(top!==false)scrollTo(0,0)};
  const paint=()=>{const L=document.getElementById("il_list");if(L)L.innerHTML=d.open?list(cur):(sec("sel","Items",cur.items)||'<div class="il-empty">No items in this room.</div>');nav()};
  const nav=()=>{const v=document.getElementById("il_nav");if(v&&d.open){const x=v.scrollLeft,y=v.scrollTop;v.innerHTML=navHtml(cur);v.scrollLeft=x;v.scrollTop=y}};
  const setQ=(n,c,val)=>{const r=cur;let it=r.items.find(i=>i.n===n);val=Math.max(0,Math.min(999,Math.round(N(val))));if(!it){if(!val)return;it={n,c:N(c),q:0};r.items.push(it)}
    it.q=val;if(!val)r.items=r.items.filter(i=>i!==it);
    root.querySelectorAll(".il-card").forEach(e=>{if(e.dataset.n===n){e.classList.toggle("has",val>0);e.querySelector("input").value=val}});nav();changed()};

  /* ---- pop-ups ---- */
  let back=null;const shut=()=>{const o=document.querySelector(".il-ov");if(o)o.remove();if(back&&document.contains(back))back.focus();back=null};
  const sheet=h=>{shut();back=document.activeElement;const o=document.createElement("div");o.className="il-ov";o.innerHTML=`<div class="il-sh" role="dialog" aria-modal="true" tabindex="-1">${h}</div>`;root.querySelector(".il").appendChild(o);o.addEventListener("click",e=>{if(e.target===o)shut()});o.firstChild.focus();return o};
  document.addEventListener("keydown",e=>{if(e.key==="Escape")shut()});
  const pick=()=>sheet(`<h2>Rooms</h2>${d.open?`<button class="il-li" data-il="addroom" style="color:#306eba"><b style="font-weight:600">+ Add Room</b></button>`:""}<button class="il-li" data-il="home"><b>Summary</b><small>${sum(rooms).n}</small></button>${rooms.map((r,i)=>`<button class="il-li ${r===cur?"on":""}" data-il="room" data-i="${i}">${g(rIcon(r.name))}<b>${esc(r.name)}</b><small>${sum([r]).n||""}</small></button>`).join("")}`);
  let nt=null;
  const addRoom=()=>{nt=null;const types=CAT.rooms.map(r=>r.name).concat(PLUS);sheet(`<h2>Add Room</h2><div class="il-types">${types.map(t=>`<button data-il="type" data-v="${esc(t)}">${g(rIcon(t))}${esc(t)}</button>`).join("")}</div><div class="il-f"><span id="il_rl">Room name (optional)</span><input type="text" id="il_rn" maxlength="40" aria-labelledby="il_rl" placeholder="For example: Guest Bedroom"></div><div class="il-act"><button class="bt" data-il="shut">Cancel</button><button class="bt p" data-il="addgo">Add Room</button></div>`)};
  const addGo=()=>{const typed=document.getElementById("il_rn").value.trim();if(!nt&&!typed){document.getElementById("il_rl").textContent="Pick a room above, or type its name";return}
    let name=typed||nt;if(typed&&nt&&roomKind(typed)!==roomKind(nt))name=`${typed} (${nt})`; /* the type stays readable in the name, so the right items show */
    if(rooms.length>=40)return;const has=x=>rooms.some(r=>r.name.toLowerCase()===x.toLowerCase());const base=name;let n=2;while(has(name))name=`${base} ${n++}`;
    const r={name,items:[]};rooms.push(r);shut();changed();go(r)};
  const SZ=[["Small","like a microwave",5],["Medium","like a nightstand",13],["Large","like a dresser",30],["Extra large","like a sofa",60]];let cz=0;
  const custom=v=>{cz=0;sheet(`<h2>Add Custom Item</h2><div class="il-f"><span id="il_l1">Item name</span><input type="text" id="il_cn" maxlength="80" aria-labelledby="il_l1" value="${esc(v||"")}" placeholder="For example: Wine barrel"></div>
      <div class="il-f"><span>About how big is it?</span><div class="il-sz">${SZ.map(([a,b,c])=>`<button data-il="size" data-v="${c}"><b>${a}</b><small>${b}, ${c} cu ft</small></button>`).join("")}</div></div>
      <div class="il-f"><span>Or type its size in inches</span><div class="il-dim">${["Length","Width","Height"].map((x,i)=>`<input type="number" inputmode="decimal" min="0" id="il_d${i}" data-il="dim" placeholder="${x}" aria-label="${x} in inches">`).join("")}</div><div class="il-tag" id="il_cv" style="margin-top:6px"></div></div>
      <div class="il-f" style="max-width:130px"><span id="il_l2">How many</span><input type="number" inputmode="numeric" min="1" max="999" value="1" id="il_cq" aria-labelledby="il_l2"></div>
      <div class="il-act"><button class="bt" data-il="shut">Cancel</button><button class="bt p" data-il="customgo">Add to ${esc(cur.name)}</button></div>`)};
  const dims=()=>{const a=[0,1,2].map(i=>N(document.getElementById("il_d"+i).value));return a.every(x=>x>0)?Math.min(500,Math.max(.5,Math.round(a[0]*a[1]*a[2]/1728*10)/10)):0};
  const customGo=()=>{const n=document.getElementById("il_cn").value.trim(),t=document.getElementById("il_cv"),c=dims()||cz;if(!n||!c){t.textContent=!n?"Type the item name first.":"Pick a size, or type all three inches.";t.style.color="#b3261e";return}
    const add=Math.max(1,Math.min(999,Math.round(N(document.getElementById("il_cq").value))||1)),it=cur.items.find(i=>i.n===n);if(it)it.q=Math.min(999,it.q+add);else cur.items.push({n,c,q:add,custom:true});shut();q="";view="sel";changed();roomPage()};
  const thanks=()=>{const t=sum(rooms),x=pending?null:priceTx();sheet(`<h2>Thank you! We have your list.</h2><p>${plural(t.n,"item")}, ${cu(t.v)}.${x?` ${esc(x[0])}: <b>${esc(x[1])}</b>.`:""} If something changes, open this same link and update it.</p><div class="il-act"><button class="bt" data-il="shut">Keep editing</button><button class="bt p" data-il="home">See the summary</button></div>`)};
  const go=r=>{cur=r;q="";view="all";roomPage()};

  root.addEventListener("click",e=>{const b=e.target.closest("[data-il]");if(!b)return;const k=b.dataset.il,cd=b.closest(".il-card"),v=b.dataset.v;
    if(cd&&(k==="inc"||k==="dec")){if(!d.open)return;const it=cur.items.find(i=>i.n===cd.dataset.n);return setQ(cd.dataset.n,cd.dataset.c,(it?it.q:0)+(k==="inc"?1:-1))}
    if(k==="save")submit();else if(k==="home"){shut();home();scrollTo(0,0)}else if(k==="room"){const r=rooms[+b.dataset.i];shut();if(r)go(r)}
    else if(k==="pick")pick();else if(k==="shut")shut();else if(k==="addroom")addRoom();else if(k==="addgo")addGo();else if(k==="customgo")customGo();
    else if(k==="type"){nt=v;b.parentNode.querySelectorAll("button").forEach(x=>x.classList.toggle("on",x===b))}
    else if(k==="size"){cz=N(v);b.parentNode.querySelectorAll("button").forEach(x=>x.classList.toggle("on",x===b));[0,1,2].forEach(i=>document.getElementById("il_d"+i).value="");document.getElementById("il_cv").textContent=""}
    else if(k==="custom")custom(v);
    else if(k==="view"){q="";view=v;const s=root.querySelector("[data-il=search]");if(s)s.value="";paint();const on=root.querySelector(".il-nav .on"),nv=document.getElementById("il_nav");if(on&&nv)nv.scrollLeft=on.offsetLeft-nv.offsetLeft-60;scrollTo(0,0)}
    else if(k==="menu")sheet(`<h2>${esc(cur.name)}</h2><button class="il-li" data-il="clear"><b>Clear Items</b></button><button class="il-li" data-il="delroom" style="color:#c62828"><b>Remove Room</b></button><div class="il-act"><button class="bt" data-il="shut">Close</button></div>`);
    else if(k==="clear"||k==="delroom"){const del=k==="delroom",n=sum([cur]).n;if(n&&!b.dataset.ok){sheet(`<h2>${del?"Remove":"Clear"} ${esc(cur.name)}?</h2><p>${plural(n,"item")} will be taken off your list.</p><div class="il-act"><button class="bt" data-il="shut">Cancel</button><button class="bt d" data-il="${k}" data-ok="1">${del?"Remove Room":"Clear Items"}</button></div>`);return}
      shut();if(del){rooms=rooms.filter(r=>r!==cur);changed();home()}else{cur.items=[];changed();roomPage()}}});
  root.addEventListener("change",e=>{const el=e.target,cd=el.closest(".il-card");if(el.dataset.il==="qty"&&cd&&d.open)setQ(cd.dataset.n,cd.dataset.c,el.value)});
  root.addEventListener("focusin",e=>{if(e.target.dataset.il==="qty")e.target.select()});
  root.addEventListener("input",e=>{const el=e.target,k=el.dataset.il;
    if(k==="search"){clearTimeout(el._t);el._t=setTimeout(()=>{q=el.value.trim();paint();scrollTo(0,0)},180)}
    else if(k==="note"){note=el.value;changed(true)}
    else if(k==="dim"){const v=dims(),t=document.getElementById("il_cv");t.style.color="";t.textContent=v?`That is ${v} cu ft.`:"";if(v){cz=0;root.querySelectorAll(".il-sz .on").forEach(x=>x.classList.remove("on"))}}});
  document.title="Inventory #"+d.quote_number;reprice();home();
  /* &room=Bedroom opens that room right away */
  const want=(new URLSearchParams(location.search).get("room")||"").toLowerCase(),wr=want&&rooms.find(r=>r.name.toLowerCase()===want);if(wr)go(wr);
};
if(window.__invPortal)window.crmInvPage(window.__invPortal);
})();
