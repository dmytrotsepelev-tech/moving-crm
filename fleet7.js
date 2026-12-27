/* ============ Fleet & GPS, part 7 (loads after the other fleet files).
   - Live map: type an address and see which trucks are nearest (Motive's "find nearest").
   - Truck check: a printed page to keep in the truck or show at a roadside stop.
   No database change of its own. Addresses are looked up on OpenStreetMap only when someone presses Enter. ============ */
(function(){
if(!window.FLX||!FLX.filesBox)return;const X=window.FLX,{FL,MO,ago,mdy,num,ymmOf,vehOf,fail}=X;
document.head.insertAdjacentHTML("beforeend",`<style id="f7css">.mo-lmap .mo-locs{left:56px}.mo-locs input{width:250px}.f7-n{position:absolute;left:56px;top:52px;z-index:500;width:270px;max-height:60%;overflow:auto;background:#fff;border-radius:8px;box-shadow:0 2px 10px rgba(0,0,0,.22);font-size:13px;color:#1f2937}
.f7-n header{display:flex;gap:8px;padding:9px 12px;border-bottom:1px solid #eef0f2;font-weight:600}.f7-n header span{flex:1}.f7-n header button{border:0;background:none;font-size:18px;line-height:1;cursor:pointer;color:#6b7280}.f7-n .r{display:flex;gap:8px;padding:8px 12px;border-bottom:1px solid #f3f4f6;cursor:pointer}.f7-n .r div{flex:1}.f7-n small{display:block;color:#6b7280}
@media(max-width:700px){.mo-locs input{width:200px}.f7-n{left:10px;right:10px;width:auto;top:96px;max-height:55%}}</style>`);

/* ============ nearest truck ============ */
const mi=(a,b,c,d)=>{const r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 3958.8*2*Math.asin(Math.min(1,Math.sqrt(x)))};
const _map=MO.map;MO.map=async b=>{await _map(b);const i=document.getElementById("mo_loc");if(i){i.placeholder="Address: find the nearest truck";i.setAttribute("aria-label",i.placeholder)}};
let pin=null;const clear=()=>{document.querySelectorAll(".f7-n").forEach(e=>e.remove());if(pin){pin.remove();pin=null}};
/* before motive.js's own search box handler, which only moved the map */
document.addEventListener("keydown",async e=>{if(!e.target||e.target.id!=="mo_loc"||e.key!=="Enter")return;e.preventDefault();e.stopImmediatePropagation();const q=e.target.value.trim(),m=FL.map,box=e.target.closest(".mo-lmap");clear();if(!q||!m||!box)return;
  let p;try{const r=await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q="+encodeURIComponent(q));if(!r.ok)throw 0;p=(await r.json())[0]}catch(_){return toast("Place search failed. Try again.",true)}
  if(m!==FL.map||!document.body.contains(box))return;if(!p)return toast("Place not found. Add the city or ZIP code.",true);const la=Number(p.lat),lo=Number(p.lon);
  const vs=((FL.vs&&FL.vs.vehicles)||[]).filter(v=>v.last_lat!=null).map(v=>{const d=mi(la,lo,Number(v.last_lat),Number(v.last_lon))*1.3;return{v,d,t:Math.max(1,Math.round(d/(d>25?50:25)*60)),old:Date.now()-new Date(v.last_located_at)>36*36e5}}).sort((a,b)=>a.old-b.old||a.d-b.d);
  clear();pin=L.marker([la,lo]).bindTooltip(esc(q)).addTo(m);const pts=[[la,lo]];if(vs[0])pts.push([vs[0].v.last_lat,vs[0].v.last_lon]);m.fitBounds(pts,{padding:[70,70],maxZoom:14});
  box.insertAdjacentHTML("beforeend",`<div class="f7-n"><header><span>Nearest trucks</span><button data-act="f7x" aria-label="Close">×</button></header>${vs.map(x=>`<div class="r" data-act="molsel" data-id="${x.v.id}"><div><b>Truck ${esc(x.v.number||x.v.id)}</b><small>${x.old?"Old position, ":""}seen ${esc(ago(x.v.last_located_at))}</small></div><span style="text-align:right">${x.d<10?x.d.toFixed(1):num(x.d)} mi<small>about ${x.t<60?x.t+" min":Math.floor(x.t/60)+"h "+x.t%60+"m"}</small></span></div>`).join("")||'<div class="r">No truck has a position.</div>'}<p style="margin:0;padding:8px 12px;color:#6b7280;font-size:12px">An estimate, without traffic.</p></div>`)},true);
ACT.f7x=clear;
/* on a phone the list covers the map, so it closes once a truck is picked */
document.addEventListener("click",e=>{const n=e.target.closest&&e.target.closest(".f7-n [data-act=molsel]");if(n&&innerWidth<700)setTimeout(clear,0)});

/* ============ printed truck check ============ */
const _ins=ACT.fxins,TY={pre_trip:"Before the trip",post_trip:"After the trip"};
ACT.fxins=(el,ev)=>{_ins(el,ev);const i=(FL.xins||{})[el.dataset.id],a=i&&document.querySelector("#modal .fx-act");if(a&&!a.querySelector('[data-act="f7print"]'))a.insertAdjacentHTML("afterbegin",`<button class="btn" data-act="f7print" data-id="${esc(i.id)}">Print</button>`)};
ACT.f7print=async el=>{const i=(FL.xins||{})[el.dataset.id];if(!i)return;const w=window.open("","_blank");if(!w)return toast("Allow pop-ups to print",true);
  let t={};try{t=(await restCall("crm_fleet_team",{p:{action:"trucks"}},true))[i.vehicle_id]||{}}catch(_){}const v=vehOf(i.vehicle_id)||{},bad=i.defects||[],row=(k,x)=>x?`<div><small>${k}</small>${esc(x)}</div>`:"",sign=k=>`<div class="s"><span></span><small>${k}</small></div>`;
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Truck check ${esc(i.truck||"")}</title><style>body{font:14px system-ui,Arial;color:#111;margin:28px;max-width:760px}h1{font-size:20px;margin:0}small{display:block;color:#555;font-size:11.5px}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:16px 0}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:5px 8px;text-align:left;vertical-align:top}th{background:#f2f2f2;font-size:12px}.b{font-weight:700}.ss{display:flex;gap:30px;margin-top:44px}.s{flex:1}.s span{display:block;border-top:1px solid #111;margin-bottom:4px}tr{break-inside:avoid}</style></head><body>
   <h1>Elite Furniture Moving</h1><p style="margin:2px 0 0">Vehicle inspection report</p><div class="g">${row("Truck",i.truck)}${row("Vehicle",ymmOf(v))}${row("When",mdy(i.at))}${row("Inspection",TY[i.type]||i.type)}${row("Checked by",i.driver)}${row("Odometer",i.odometer!=null?num(i.odometer)+" miles":"")}${row("VIN",t.vin||v.vin)}${row("License plate",[t.plate||v.plate,t.plate_state].filter(Boolean).join(" "))}</div>
   <table><thead><tr><th>Item</th><th>Result</th><th>What is wrong</th></tr></thead><tbody>${[...new Set([...bad.map(d=>d.item),...(i.items||[])])].map(n=>{const d=bad.find(x=>x.item===n);return`<tr${d?' class="b"':""}><td>${esc(n)}</td><td>${d?(d.severity==="major"?"UNSAFE":"Problem"):"OK"}</td><td>${d?esc(d.note||""):""}</td></tr>`}).join("")}</tbody></table>
   ${i.note?`<p><b>Note:</b> ${esc(i.note)}</p>`:""}<p><b>${i.status==="unsafe"?"The truck is not safe to drive until this is fixed.":i.status==="open"?"Problems are still open.":i.status==="resolved"?"Fixed by "+esc(i.resolved_by||"")+" on "+mdy(i.resolved_at)+": "+esc(i.resolve_note||""):"No problems found."}</b></p><div class="ss">${sign("Driver signature and date")}${sign("Mechanic signature and date")}</div></body></html>`);w.document.close();w.focus();setTimeout(()=>w.print(),250)};
if((location.hash||"").slice(1)==="fleet"&&document.querySelector(".mo-nav"))VIEWS.fleet().catch(fail);
})();
