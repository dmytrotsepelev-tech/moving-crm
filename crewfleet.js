/* ============ Movers Portal: truck check, fuel receipts and accident reports (Dec 26, 2026).
   Buttons above the jobs. "Truck check" is Motive's vehicle inspection: tap what is wrong, add a picture, send.
   "Add fuel" logs a fill-up with the receipt. The office sees both in Fleet & GPS, and a problem raises a truck alert there.
   "Report accident" walks the driver through what to do and write down at the scene (saved by crm_crew_incident).
   Uses crew.html's TOKEN, BASE, KEY, S, LS, uid, shrink, getPos, post, note. Data: crm_crew_fleet; pictures: crew-fleet-upload.
   What is typed stays on the phone until it is sent (pictures need the page to stay open). ============ */
(function(){
"use strict";
if(typeof TOKEN==="undefined"||!TOKEN)return;
const RPC=BASE+"/rest/v1/rpc/crm_crew_fleet",UPF=BASE+"/functions/v1/crew-fleet-upload";
const CHECK=["Brakes","Parking brake","Steering","Lights and reflectors","Tires","Wheels and lug nuts","Horn","Wipers","Mirrors and glass","Seat belts","Leaks under the truck","Dashboard warning lights","Truck box and doors","Liftgate or ramp","Fire extinguisher and triangles","Registration and insurance papers"];
const api=(action,p)=>post(RPC,{token:TOKEN,action,p:p||{}});
const css=document.createElement("style");css.textContent=`#cfbar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}#cfbar[hidden]{display:none}
#cf{position:fixed;inset:0;z-index:50;background:var(--bg);overflow:auto}#cf .in{max-width:640px;margin:0 auto;padding:12px 12px 110px}
#cf h1{font-size:20px;margin:2px 0 12px}.cfi{display:flex;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid var(--line)}.cfi span{flex:1}
.cfi button,.cft button{border:1px solid var(--line);background:#0f141a;color:var(--ink);border-radius:10px;min-height:44px;padding:0 14px;font:600 14px system-ui}
.cfi button.ok{background:#173d27;border-color:#23683e;color:#9df0bb;margin:0}.cfi button.bad{background:#3b1d19;border-color:#6b2c25;color:#ffb4a8}
.cfd{padding:8px 0 12px;border-bottom:1px solid var(--line)}.cft{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px}.cft button{flex:1;min-width:130px}.cft button.on{background:#3a2f17;border-color:#e0a02e;color:#f3cd7a}.cft button.red.on{background:#3b1d19;border-color:#e5604f;color:#ffb4a8}
#cf .send{position:sticky;bottom:0;background:var(--bg);padding:10px 0}#cf .two{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}`;document.head.appendChild(css);
const bar=document.createElement("div");bar.id="cfbar";bar.innerHTML=[["inspect","Truck check"],["fuel","Add fuel"],["accident","Report accident"]].map(([k,l])=>`<button class="btn sm" style="flex:1 1 40%" data-cf="${k}">${l}</button>`).join("");
const RPA=BASE+"/rest/v1/rpc/crm_crew_incident",AK=["Hit another vehicle","Another vehicle hit us","Hit property","Injury","Theft","Breakdown","Other"];
const hm=()=>new Date().toTimeString().slice(0,5),tick=(k,l,on)=>`<label class="ck"><input type="checkbox" data-cfk="${k}" ${(D[k]===undefined?on:D[k])?"checked":""}> ${l}</label>`,line=(k,l,x)=>`<label>${l}</label><input data-cfk="${k}" value="${esc(D[k]||"")}" ${x||""}>`;
const view=document.getElementById("view");view.parentNode.insertBefore(bar,view);
/* above the job list and the open job; out of the way while the crew checks inventory */
const show=()=>{const on=!!S.me&&!S.inv;if(bar.hidden===on)bar.hidden=!on};show();new MutationObserver(show).observe(view,{childList:true});
let D=null,box=null,info=null,busy=false,pics={};
const key=()=>"crew_fleet_"+D.kind,keep=()=>LS.set(key(),{...D,day:S.today});
const truckOf=()=>info.trucks.find(t=>(t.id?String(t.id):"t:"+t.label)===D.truck);
const opts=()=>`<option value="">Pick the truck</option>`+info.trucks.map(t=>{const v=t.id?String(t.id):"t:"+t.label;return`<option value="${esc(v)}" ${v===D.truck?"selected":""}>${esc(t.label)}${t.ymm?" · "+esc(t.ymm):""}${t.mine?" (today)":""}</option>`}).join("");
const picRow=k=>`<div class="ph">${(pics[k]||[]).map((u,i)=>`<a href="#" data-cfpx="${k}|${i}" title="Remove"><img src="${u}" alt=""></a>`).join("")}</div><label class="btn" style="display:block;margin-top:8px">${(pics[k]||[]).length?"Add another picture":k==="receipt"?"Take a picture of the receipt":k==="acc"?"Take or choose pictures":"Take a picture"}<input type="file" accept="image/*" ${k==="receipt"?"":k==="acc"?"multiple":'capture="environment"'} data-cfp="${k}" style="display:none"></label>`;
async function open(kind){if(busy)return;busy=true;try{
    const d=LS.get("crew_fleet_"+kind,null);D=d&&d.day===S.today?d:{kind,op:uid()+uid(),truck:"",bad:{},type:"pre_trip",driving:true};pics={};
    try{info=await api("get");LS.set("crew_fleet_info",info)}catch(e){info=LS.get("crew_fleet_info",null);if(!e.net||!info)throw e}
    if(!D.truck){const m=info.trucks.filter(t=>t.mine);if(m.length===1)D.truck=String(m[0].id)}
    box=document.createElement("div");box.id="cf";document.body.appendChild(box);document.body.style.overflow="hidden";draw()}catch(e){note(e.message||String(e))}finally{busy=false}}
function close(){if(box)box.remove();box=null;document.body.style.overflow=""}
function msg(t,ok){const m=box&&box.querySelector("#cfm");if(m){m.innerHTML=t?`<div class="${ok?"ok":"err"}">${esc(t)}</div>`:"";if(t)m.scrollIntoView({block:"center"})}}
function draw(){const y=box.scrollTop,t=truckOf(),I=D.kind==="inspect",A=D.kind==="accident",n=Object.keys(D.bad).length;
  if(A&&!D.day_at){D.day_at=new Date().toLocaleDateString("en-CA");D.time_at=hm()}
  const mine=A?[]:(info.mine||[]).filter(m=>I?m.k!=="fuel":m.k==="fuel");
  box.innerHTML=`<div class="in"><button class="back" data-cfx>‹ Back</button><h1>${I?"Truck check":A?"Report an accident":"Add fuel"}</h1><div id="cfm"></div>
   ${mine.length?`<div class="ok">Sent today: ${mine.map(m=>esc(m.truck)+(I?" "+(m.k==="pre_trip"?"before":"after")+" the trip":" "+Number(m.gallons)+" gal")).join(", ")}</div>`:""}
   <div class="card"><label>Truck</label><select data-cfk="truck">${opts()}</select>
   ${I?`<div class="cft"><button data-cft="pre_trip" class="${D.type==="pre_trip"?"on":""}">Before the trip</button><button data-cft="post_trip" class="${D.type==="post_trip"?"on":""}">After the trip</button></div>`:""}
   ${A?accident():`<label>Odometer (miles on the dash)</label><input data-cfk="odometer" type="number" inputmode="numeric" value="${esc(D.odometer||"")}">`}
   ${I?`<label class="ck"><input type="checkbox" data-cfk="driving" ${D.driving?"checked":""}> I am driving this truck today</label>`:""}</div>
   ${I?`${t&&t.open&&t.open.length?`<div class="err"><b>Already reported on this truck:</b> ${t.open.map(esc).join("; ")}</div>`:""}
     <div class="card"><h2>Tap what has a problem</h2>${CHECK.map((c,i)=>{const b=D.bad[i];return`<div class="cfi"><span>${esc(c)}</span><button class="${b?"bad":"ok"}" data-cfb="${i}">${b?"Problem":"OK"}</button></div>${b?`<div class="cfd"><div class="cft"><button data-cfs="${i}|minor" class="${b.s==="minor"?"on":""}">Minor</button><button data-cfs="${i}|major" class="red ${b.s==="major"?"on":""}">Unsafe to drive</button></div><input data-cfn="${i}" placeholder="What is wrong" value="${esc(b.n||"")}">${picRow("d"+i)}</div>`:""}`}).join("")}</div>
     <div class="card"><label>Anything else (optional)</label><textarea rows="2" data-cfk="note">${esc(D.note||"")}</textarea></div>
     <div class="send"><button class="btn ${n?"warn":"go"}" style="width:100%" data-cfsend>${n?`Send with ${n} problem${n>1?"s":""}`:"Everything is OK. Send"}</button></div>`
   :A?`<div class="send"><button class="btn go" style="width:100%" data-cfsend>Send the report</button></div>`
   :`<div class="card"><div class="two"><div><label>Gallons</label><input data-cfk="gallons" type="number" step="any" inputmode="decimal" value="${esc(D.gallons||"")}"></div><div><label>Total paid ($)</label><input data-cfk="total" type="number" step="any" inputmode="decimal" value="${esc(D.total||"")}"></div>
       <div><label>Fuel</label><select data-cfk="fuel_type">${["Diesel","Gasoline","DEF"].map(f=>`<option ${f===(D.fuel_type||"Diesel")?"selected":""}>${f}</option>`).join("")}</select></div><div><label>State</label><input data-cfk="state" maxlength="2" value="${esc(D.state==null?"CA":D.state)}" autocapitalize="characters"></div></div>
       <label>Gas station (optional)</label><input data-cfk="vendor" value="${esc(D.vendor||"")}"><label>Paid with</label><select data-cfk="paid_with">${["Company card","My own card","Cash"].map(f=>`<option ${f===D.paid_with?"selected":""}>${f}</option>`).join("")}</select>
       <label class="ck"><input type="checkbox" data-cfk="full" ${D.full===false?"":"checked"}> I filled the tank to full</label>${picRow("receipt")}</div>
     <div class="send"><button class="btn go" style="width:100%" data-cfsend>Send</button></div>`}</div>`;box.scrollTop=y}
function accident(){return`<div class="err" style="margin:10px 0"><b>If anyone is hurt, call 911 first.</b> Then call the office. Do not argue about whose fault it was.<div style="display:flex;gap:8px;margin-top:10px"><a class="btn warn" style="flex:1;text-align:center" href="tel:911">Call 911</a><a class="btn" style="flex:1;text-align:center" href="tel:${OFFICE_TEL}">Call the office</a></div></div>
   <label>What happened</label><select data-cfk="akind"><option value="">Pick one</option>${AK.map(k=>`<option ${k===D.akind?"selected":""}>${k}</option>`).join("")}</select>
   <div class="two"><div>${line("day_at","Day",`type="date" max="${new Date().toLocaleDateString("en-CA")}"`)}</div><div>${line("time_at","Time",'type="time"')}</div></div>
   ${line("place","Where (street and city)")}<label>Tell what happened in your own words</label><textarea rows="4" data-cfk="what">${esc(D.what||"")}</textarea>
   ${line("damage","What is damaged")}${tick("injury","Someone may be hurt")}${tick("police","Police came")}${tick("drivable","The truck can be driven",true)}${line("police_no","Police report number (if you have it)")}</div>
   <div class="card"><h2>The other driver</h2>${line("oname","Name")}${line("ophone","Phone",'inputmode="tel"')}${line("oplate","License plate")}${line("oins","Insurance company and policy number")}${line("witness","Witnesses, name and phone")}</div>
   <div class="card"><h2>Pictures</h2><p class="mut" style="margin:0 0 6px">All sides of both vehicles, the street, the other plate, license and insurance card.</p>${picRow("acc")}`}
async function upload(k){const out=[];for(let i=0;i<(pics[k]||[]).length;i++){const u=pics[k][i];if(!u.startsWith("data:"))continue;D.up=D.up||{};const h=k+":"+u.length+":"+u.slice(-40);if(!D.up[h]){D.up[h]=(await post(UPF,{token:TOKEN,b64:u})).path;keep()}out.push({path:D.up[h],name:"Picture"})}return out}
async function send(btn){const I=D.kind==="inspect",A=D.kind==="accident",t=truckOf();if(!t)return msg("Pick the truck first.");
  if(I){const x=Object.entries(D.bad).find(([,b])=>!b.s);if(x)return msg(CHECK[x[0]]+": is it minor or unsafe to drive?");const y=Object.entries(D.bad).find(([,b])=>!String(b.n||"").trim());if(y)return msg(CHECK[y[0]]+": say what is wrong.")}
  else if(D.kind==="accident"){if(!D.akind)return msg("Pick what happened first.");if(!String(D.what||"").trim())return msg("Tell what happened in your own words.");if(!D.day_at||!D.time_at)return msg("Pick the day and time.");if(!(pics.acc||[]).length&&!confirm("Send without pictures?"))return}
  else{if(!(Number(D.gallons)>0))return msg("Type how many gallons (from the receipt).");if(D.total===undefined||D.total==="")return msg("Type the total from the receipt.");if(!(pics.receipt||[]).length&&!confirm("Send without a picture of the receipt?"))return}
  btn.disabled=true;btn.textContent="Sending…";msg("");
  try{const base={op:D.op,vehicle_id:t.id||"",truck:t.id?"":t.label,odometer:D.odometer||"",at:new Date().toISOString()};let r;
    if(I){const defects=[];for(const[i,b]of Object.entries(D.bad))defects.push({item:CHECK[i],severity:b.s,note:String(b.n).trim(),photos:await upload("d"+i)});
      let g=null;try{g=await Promise.race([getPos(),new Promise(z=>setTimeout(()=>z(null),4000))])}catch(_){}
      r=await api("inspect",{...base,type:D.type,driving:!!D.driving,items:CHECK,defects,note:D.note||"",gps:g?{lat:g.lat,lng:g.lng,acc:g.acc}:null})}
    else if(D.kind==="accident"){const files=await upload("acc");let g=null;try{g=await Promise.race([getPos(),new Promise(z=>setTimeout(()=>z(null),4000))])}catch(_){}
      const other=Object.fromEntries([["name",D.oname],["phone",D.ophone],["plate",D.oplate],["insurance",D.oins]].filter(x=>String(x[1]||"").trim()));
      r=await post(RPA,{token:TOKEN,p:{op:D.op,vehicle_id:base.vehicle_id,truck:base.truck,at:new Date(D.day_at+"T"+D.time_at).toISOString(),kind:D.akind,place:D.place||"",what:D.what,damage:D.damage||"",injury:!!D.injury,police:!!D.police,drivable:D.drivable!==false,police_no:D.police_no||"",witness:D.witness||"",other,files,lat:g?g.lat:"",lon:g?g.lng:""}})}
    else r=await api("fuel",{...base,gallons:D.gallons,total:D.total,fuel_type:D.fuel_type||"Diesel",state:D.state==null?"CA":D.state,vendor:D.vendor||"",paid_with:D.paid_with||"Company card",full_tank:D.full!==false,files:await upload("receipt")});
    LS.set(key(),null);const bad=I?Object.values(D.bad):[];close();note(A?"The report is sent. The office sees it now. Call them too if you have not yet.":I?(bad.some(b=>b.s==="major")?"Sent. This truck is marked UNSAFE. Call the office before you drive it.":bad.length?"Sent. The office sees the problem.":"Truck check sent. Thank you."):"Fuel saved. Thank you.",true);window.scrollTo(0,0)}
  catch(e){draw();msg(e.net?"No signal. What you typed is saved. Keep this page open and press Send again when you have signal.":e.message||String(e))}}
document.addEventListener("click",e=>{const b=e.target.closest("[data-cf]");if(b){e.stopPropagation();open(b.dataset.cf);return}
  if(!box||!box.contains(e.target))return;const el=e.target.closest("button,[data-cfpx]");if(!el)return;e.stopPropagation();const d=el.dataset;
  if("cfx"in d)return close();if("cfsend"in d)return void send(el);
  if(d.cft)D.type=d.cft;else if(d.cfb){if(D.bad[d.cfb]){delete D.bad[d.cfb];delete pics["d"+d.cfb]}else D.bad[d.cfb]={s:"",n:""}}
  else if(d.cfs){const[i,s]=d.cfs.split("|");D.bad[i].s=s}else if(d.cfpx){e.preventDefault();const[k,i]=d.cfpx.split("|");if(!confirm("Remove this picture?"))return;pics[k].splice(Number(i),1)}else return;keep();draw()},true);
document.addEventListener("input",e=>{if(!box||!box.contains(e.target))return;e.stopPropagation();const el=e.target,d=el.dataset;if(d.cfk){D[d.cfk]=el.type==="checkbox"?el.checked:el.value;keep()}else if(d.cfn){D.bad[d.cfn].n=el.value;keep()}},true);
document.addEventListener("change",async e=>{if(!box||!box.contains(e.target))return;e.stopPropagation();const el=e.target,k=el.dataset.cfp;if(el.dataset.cfk==="truck"){draw();return}
  if(!k||!el.files[0])return;try{for(const x of[...el.files]){const u=await shrink(x);(pics[k]=pics[k]||[]).push(u)}draw()}catch(x){msg(x.message)}},true);
})();
