/* ============ Fleet & GPS, part 4 (loads after fleet3.js): accident reports, equipment, and the day's jobs on the road.
   - Safety > Accidents: reports from the movers' phone page or the office, with pictures, the other driver, police and claim numbers.
   - Fleet View > Equipment: dollies, trailers, rentals: which truck or person has them, their condition, when a rental goes back.
   - Dispatch > Jobs on the road: each job's addresses against the truck's own GPS: arrived, left, late, where next.
     An address is looked up on OpenStreetMap once and kept in crm_fleet_place. A stop shorter than 4 minutes is a red light, not an arrival.
   Data: database function crm_fleet_book (migration 20261226260000). ============ */
(function(){
if(!window.FLX||!FLX.filesBox)return;const X=window.FLX;
const{FL,MO,SECS2,HBTN,F,pill,srch,qok,empty,foot,moI,mdy,dOnly,nice,tm,today,dshift,body,fail,num,n2,filesBox,drawFiles,thumbs,fillTh,truckOpts,nameInp,cancel,upWait,rail}=X;
const Q=(action,p)=>restCall("crm_fleet_book",{p:{...(p||{}),action}},true);
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2);
const val=id=>{const e=document.getElementById(id);return e?String(e.value||"").trim():""},on=id=>{const e=document.getElementById(id);return!!(e&&e.checked)};
const admin=()=>!!(FL.st&&FL.st.admin),onFleet=()=>(location.hash||"").slice(1)==="fleet";
const money=v=>v==null||v===""||isNaN(v)?"—":"$"+n2(v);
document.head.insertAdjacentHTML("beforeend",`<style id="fzcss">
.fz-j{border:1px solid var(--ml);border-radius:8px;margin:14px 26px;background:#fff}.fz-h{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px 16px;border-bottom:1px solid #f0f1f3}.fz-h b{font-size:15px}.fz-h .sp{flex:1}
.fz-s{display:grid;grid-template-columns:22px 1fr auto;gap:10px;padding:9px 16px;font-size:13.5px;align-items:start}.fz-s i{width:12px;height:12px;border-radius:50%;border:2px solid #9ca3af;margin:4px 0 0 4px}.fz-s.at i{background:#2f7de1;border-color:#2f7de1}.fz-s.ok i{background:#2fa35a;border-color:#2fa35a}.fz-s small{display:block;color:#6b7280;font-size:12px}
.fz-log{font-size:13px;margin-top:6px}.fz-log div{padding:6px 0;border-top:1px solid #eef0f2}.fz-log small{color:#6b7280}
.fz-map{height:320px;border-bottom:1px solid var(--ml);z-index:0}
@media(max-width:700px){.fz-j{margin:12px 10px}.fz-s{grid-template-columns:20px 1fr}.fz-s .t{grid-column:2}.fz-map{height:240px}}
</style>`);
async function save(el,fn,msg){if(upWait())return false;el.disabled=true;try{const r=await fn();closeModal();toast(msg||"Saved");await X.boot();if(onFleet())await VIEWS.fleet();return r||true}catch(e){fail(e);el.disabled=false;return false}}
/* San Diego time, wherever the office computer is */
const TZ="America/Los_Angeles",laTs=(d,h)=>{const u=Date.parse(d+"T"+h+":00Z");return u-(Date.parse(new Date(u).toLocaleString("en-US",{timeZone:TZ})+" UTC")-u)},laHM=t=>new Date(t).toLocaleTimeString("en-GB",{timeZone:TZ,hour:"2-digit",minute:"2-digit"});
const chk=(id,l,c)=>`<label style="display:inline-flex;flex-direction:row;gap:8px;align-items:center;margin:10px 16px 0 0;font-size:14px"><input type="checkbox" id="${id}" style="width:auto;margin:0" ${c?"checked":""}> ${l}</label>`;

/* ============ accidents ============ */
{const s=SECS2.find(x=>x[0]==="safety");if(s)s[3].push(["acc","Accidents"])}
HBTN.safety=[["+ Report accident","a","fzacc"],...HBTN.safety];
const AK=["Hit another vehicle","Another vehicle hit us","Hit property","Injury","Theft","Breakdown","Other"],AS={new:["New","r"],review:["Under review","y"],claim:["Insurance claim open","o"],closed:["Closed","g"]};
MO.acc=async b=>{const f=F(),all=FL.za=await Q("incidents"),rows=all.filter(x=>(!f.st||(f.st==="open"?x.status!=="closed":x.status===f.st))&&qok(x.truck,x.driver,x.what,x.place,x.kind)),yr=today().slice(0,4),y=all.filter(x=>String(x.at).slice(0,4)===yr);
  const last=all.filter(x=>x.kind!=="Breakdown"&&x.kind!=="Theft")[0];
  b.innerHTML=`<div class="mo-fb">${srch("Search")}${pill("st","Status",[["open","Not closed"],...Object.entries(AS).map(([k,v])=>[k,v[0]])])}</div>
   <div class="fx-top"><div><b>${y.length}</b><small>reported this year</small></div><div><b>${all.filter(x=>x.status!=="closed").length}</b><small>not closed</small></div><div><b>${money(y.reduce((s,x)=>s+Number(x.cost||0),0))}</b><small>cost this year</small></div><div><b>${last?Math.max(0,Math.floor((Date.now()-new Date(last.at))/864e5)):"—"}</b><small>days since the last accident</small></div></div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>When</th><th>Truck</th><th>Driver</th><th>What happened</th><th>Status</th><th class="r">Cost</th></tr></thead><tbody>${rows.map(x=>`<tr class="ck" data-act="fzopen" data-id="${x.id}"><td>${mdy(x.at)}</td><td>${esc(x.truck)}</td><td>${esc(x.driver)}</td><td style="max-width:420px;white-space:normal"><b style="font-weight:500">${esc(x.kind)}</b>${x.injury?' <span class="mo-chip r">Injury</span>':""}<small>${esc(x.what.slice(0,160))}</small></td><td><span class="mo-chip ${AS[x.status][1]}">${AS[x.status][0]}</span></td><td class="r">${money(x.cost)}</td></tr>`).join("")}</tbody></table>`:empty(all.length?"No accidents match.":"No accidents reported. Movers can report one from their phone page, with pictures.","safety")}</div>${foot(rows.length,all.length)}`};
const oth=o=>["name","phone","plate","insurance"].map((k,i)=>`<div><label class="l">Other ${["driver's name","driver's phone","vehicle plate","insurance and policy number"][i]}</label><input id="fz_o${k}" value="${esc((o||{})[k]||"")}"></div>`).join(""),othV=()=>Object.fromEntries(["name","phone","plate","insurance"].map(k=>[k,val("fz_o"+k)]).filter(x=>x[1]));
ACT.fzacc=()=>{FL.zop=uid();modal(`<h2>Report an accident</h2><div class="fx-f"><div><label class="l">Truck</label><select id="fz_v">${truckOpts(FL.vid,1)}</select></div><div><label class="l">Driver</label>${nameInp("fz_d","")}</div>
   <div><label class="l">Day</label><input id="fz_day" type="date" max="${today()}" value="${today()}"></div><div><label class="l">Time</label><input id="fz_tm" type="time" value="${laHM(Date.now())}"></div>
   <div><label class="l">What kind</label><select id="fz_k"><option value="">Pick one</option>${AK.map(k=>`<option>${k}</option>`).join("")}</select></div><div><label class="l">Where</label><input id="fz_p" placeholder="Street and city"></div>
   <div class="w"><label class="l">What happened</label><textarea id="fz_w" rows="3"></textarea></div><div class="w"><label class="l">Damage</label><input id="fz_dm"></div>${oth()}<div class="w"><label class="l">Witnesses</label><input id="fz_wi" placeholder="Name and phone"></div>
   <div class="w">${chk("fz_in","Someone may be hurt")}${chk("fz_po","Police came")}${chk("fz_dr","The truck can be driven",1)}</div><div class="w"><label class="l">Police report number</label><input id="fz_pn"></div><div class="w">${filesBox([],"accidents","Pictures")}</div></div>
   <div class="fx-act">${cancel}<button class="btn pri" data-act="fzaccok">Save report</button></div>`,1);drawFiles()};
ACT.fzaccok=el=>{const v=val("fz_v");if(!v)return toast("Pick the truck",true);if(!val("fz_d"))return toast("Say who was driving",true);if(!val("fz_k"))return toast("Say what kind of accident it was",true);if(!val("fz_w"))return toast("Say what happened",true);if(!val("fz_day")||!val("fz_tm"))return toast("Pick the day and time",true);
  save(el,()=>Q("incident_add",{op:FL.zop,...(v.startsWith("t:")?{truck:v.slice(2)}:{vehicle_id:v}),driver:val("fz_d"),at:new Date(laTs(val("fz_day"),val("fz_tm"))).toISOString(),kind:val("fz_k"),place:val("fz_p"),what:val("fz_w"),damage:val("fz_dm"),other:othV(),witness:val("fz_wi"),injury:on("fz_in"),police:on("fz_po"),drivable:on("fz_dr"),police_no:val("fz_pn"),files:FL.xf}),"Report saved")};
ACT.fzopen=async el=>{const x=(FL.za||[]).find(z=>z.id===el.dataset.id);if(!x)return;const day=new Date(x.at).toLocaleDateString("en-CA",{timeZone:TZ}),hm=laHM(x.at);
  modal(`<h2>${esc(x.kind)} · ${esc(x.truck)}</h2><p class="mut">${mdy(x.at)} · driver ${esc(x.driver)} · reported by ${esc(x.created_by||"")}${x.source==="crew"?" from the phone page":""}${x.drivable?"":" · <b>The truck can't be driven</b>"}</p>
   ${thumbs(x.files)}${x.lat!=null?`<p style="margin:8px 0 0"><a class="mo-ln" href="https://www.google.com/maps?q=${x.lat},${x.lon}" target="_blank" rel="noopener">Where the phone was</a></p>`:""}
   ${x.vehicle_id&&admin()?`<div style="margin-top:10px"><button class="mo-hb" data-act="fyvid" data-v="${x.vehicle_id}" data-d="${day}" data-t="${hm}">Request the dash cam video</button></div>`:""}
   <div class="fx-f"><div><label class="l">Status</label><select id="fz_st">${Object.entries(AS).map(([k,v])=>`<option value="${k}" ${k===x.status?"selected":""}>${v[0]}</option>`).join("")}</select></div><div><label class="l">Where</label><input id="fz_p" value="${esc(x.place||"")}"></div>
   <div class="w"><label class="l">What happened</label><textarea id="fz_w" rows="3">${esc(x.what)}</textarea></div><div class="w"><label class="l">Damage</label><input id="fz_dm" value="${esc(x.damage||"")}"></div>${oth(x.other)}<div class="w"><label class="l">Witnesses</label><input id="fz_wi" value="${esc(x.witness||"")}"></div>
   <div class="w">${chk("fz_in","Someone may be hurt",x.injury)}${chk("fz_po","Police came",x.police)}</div><div><label class="l">Police report number</label><input id="fz_pn" value="${esc(x.police_no||"")}"></div><div><label class="l">Insurance claim number</label><input id="fz_cn" value="${esc(x.claim_no||"")}"></div>
   <div><label class="l">Cost ($)</label><input id="fz_c" type="number" step="any" min="0" value="${x.cost??""}"></div><div><label class="l">Add a note</label><input id="fz_add"></div><div class="w">${filesBox(x.files,"accidents","Pictures and papers")}</div></div>
   ${x.log.length?`<div class="fz-log">${[...x.log].reverse().map(l=>`<div>${esc(l.text)} <small>${esc(l.by||"")}, ${mdy(l.at)}</small></div>`).join("")}</div>`:""}
   <div class="fx-act">${admin()?`<button class="btn" data-act="fzrm" data-id="${x.id}">Remove</button>`:""}${cancel}<button class="btn pri" data-act="fzsave" data-id="${x.id}">Save</button></div>`,1);drawFiles();fillTh($("#modal"))};
ACT.fzsave=el=>{if(!val("fz_w"))return toast("Say what happened",true);save(el,()=>Q("incident_save",{id:el.dataset.id,status:val("fz_st"),what:val("fz_w"),place:val("fz_p"),damage:val("fz_dm"),other:othV(),witness:val("fz_wi"),injury:on("fz_in"),police:on("fz_po"),police_no:val("fz_pn"),claim_no:val("fz_cn"),cost:val("fz_c"),add:val("fz_add"),files:FL.xf}))};
ACT.fzrm=el=>{if(confirm("Remove this accident report?"))save(el,()=>Q("incident_remove",{id:el.dataset.id}),"Removed")};

/* ============ equipment ============ */
{const s=SECS2.find(x=>x[0]==="fleet"),t=s&&s[3].find(x=>x[0]==="assets");if(t)t[1]="Equipment"}
const EK=["Dolly","Hand truck","Pads and blankets","Straps","Trailer","Rental truck","Ramp","Tool","Tablet or phone","Other"],ES={ok:["Good","g"],repair:["Needs repair","y"],lost:["Lost","r"],retired:["Retired","k"]};
const withW=a=>a.vehicle_id?"Truck "+(a.number||"?"):a.person||a.place||"Not said";
MO.assets=async b=>{const f=F(),all=FL.ze=await Q("assets"),rows=all.filter(a=>(!f.k||a.kind===f.k)&&(!f.st||a.status===f.st)&&qok(a.name,a.tag,a.kind,withW(a),a.rented_from));
  b.innerHTML=`<div class="mo-fb">${srch("Search")}${pill("k","Type",[...new Set(all.map(a=>a.kind))])}${pill("st","Condition",Object.entries(ES).map(([k,v])=>[k,v[0]]))}<span class="sp"></span><button class="mo-hb" data-act="fzeq">+ Add equipment</button></div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Item</th><th>Type</th><th class="r">Count</th><th>With</th><th>Condition</th><th>Goes back</th><th class="r">Value</th></tr></thead><tbody>${rows.map(a=>{const late=a.return_by&&a.return_by<=today()&&a.status!=="retired";return`<tr class="ck" data-act="fzeq" data-id="${a.id}"><td><b style="font-weight:500">${esc(a.name)}</b>${a.tag?`<small>${esc(a.tag)}</small>`:""}</td><td>${esc(a.kind)}</td><td class="r">${a.qty}</td><td>${esc(withW(a))}</td><td><span class="mo-chip ${ES[a.status][1]}">${ES[a.status][0]}</span></td><td>${a.return_by?(late?`<span style="color:#b42318">${dOnly(a.return_by)}</span>`:dOnly(a.return_by))+(a.rented_from?`<small>${esc(a.rented_from)}</small>`:""):"—"}</td><td class="r">${money(a.value)}</td></tr>`}).join("")}</tbody></table>`
    :empty(all.length?"No equipment matches.":"No equipment yet. Add your dollies, trailers and rentals to see which truck or person has them.","truck")}</div>${foot(rows.length,all.length)}`};
ACT.fzeq=el=>{const a=(FL.ze||[]).find(z=>z.id===el.dataset.id)||{status:"ok",qty:1,log:[]},w=a.vehicle_id?"v":a.person?"p":"l";
  modal(`<h2>${a.id?"Equipment":"Add equipment"}</h2><div class="fx-f"><div><label class="l">Name</label><input id="fz_n" value="${esc(a.name||"")}" placeholder="Piano dolly"></div><div><label class="l">Type</label><input id="fz_k" list="fz_kl" value="${esc(a.kind||"")}" placeholder="Pick or type"><datalist id="fz_kl">${EK.map(k=>`<option value="${k}">`).join("")}</datalist></div>
   <div><label class="l">How many</label><input id="fz_q" type="number" min="0" step="1" value="${a.qty}"></div><div><label class="l">Serial or tag number</label><input id="fz_t" value="${esc(a.tag||"")}"></div>
   <div><label class="l">Who has it</label><select id="fz_w" data-chg="fzw"><option value="v" ${w==="v"?"selected":""}>A truck</option><option value="p" ${w==="p"?"selected":""}>A person</option><option value="l" ${w==="l"?"selected":""}>A place</option></select></div><div id="fz_wb"></div>
   <div><label class="l">Condition</label><select id="fz_st">${Object.entries(ES).map(([k,v])=>`<option value="${k}" ${k===a.status?"selected":""}>${v[0]}</option>`).join("")}</select></div><div><label class="l">Value ($)</label><input id="fz_val" type="number" step="any" min="0" value="${a.value??""}"></div>
   <div><label class="l">Rented from (only for rentals)</label><input id="fz_rf" value="${esc(a.rented_from||"")}" placeholder="Ryder"></div><div><label class="l">Has to go back on</label><input id="fz_rb" type="date" value="${esc(a.return_by||"")}"></div>
   <div><label class="l">Bought on</label><input id="fz_b" type="date" value="${esc(a.bought_on||"")}"></div><div><label class="l">Note</label><input id="fz_no" value="${esc(a.note||"")}"></div><div class="w">${filesBox(a.files,"equipment","Pictures and papers")}</div></div>
   ${a.log.length?`<div class="fz-log">${[...a.log].reverse().slice(0,30).map(l=>`<div>${esc(l.text)} <small>${esc(l.by||"")}, ${mdy(l.at)}</small></div>`).join("")}</div>`:""}
   <div class="fx-act">${a.id?`<button class="btn" data-act="fzeqrm" data-id="${a.id}">Remove</button>`:""}${cancel}<button class="btn pri" data-act="fzeqok" data-id="${a.id||""}">Save</button></div>`,1);FL.zw=a;CHG.fzw($("#fz_w"));drawFiles()};
CHG.fzw=el=>{const a=FL.zw||{},b=$("#fz_wb");b.innerHTML=el.value==="v"?`<label class="l">Truck</label><select id="fz_v">${truckOpts(a.vehicle_id)}</select>`:el.value==="p"?`<label class="l">Person</label>${nameInp("fz_pe",a.person||"")}`:`<label class="l">Place</label><input id="fz_pl" value="${esc(a.place||(a.id?"":"Yard"))}">`};
ACT.fzeqok=el=>{if(!val("fz_n"))return toast("Give it a name",true);if(!val("fz_k"))return toast("Say what type it is",true);if(!/^\d+$/.test(val("fz_q")))return toast("Type how many",true);if($("#fz_v")&&!val("fz_v"))return toast("Pick the truck",true);
  save(el,()=>Q("asset_save",{id:el.dataset.id,name:val("fz_n"),kind:val("fz_k"),qty:val("fz_q"),tag:val("fz_t"),vehicle_id:val("fz_v"),person:val("fz_pe"),place:val("fz_pl"),status:val("fz_st"),value:val("fz_val"),rented_from:val("fz_rf"),return_by:val("fz_rb"),bought_on:val("fz_b"),note:val("fz_no"),files:FL.xf}))};
ACT.fzeqrm=el=>{if(confirm("Remove this item from the list?"))save(el,()=>Q("asset_remove",{id:el.dataset.id}),"Removed")};

/* ============ the day's jobs on the road ============ */
{const s=SECS2.find(x=>x[0]==="dispatch");if(s){s[3]=[["road","Jobs on the road"],"|",["dplan","Made in Motive"]]}}
const mi=(a,b,c,d)=>{const r=x=>x*Math.PI/180,h=Math.sin(r(c-a)/2)**2+Math.cos(r(a))*Math.cos(r(c))*Math.sin(r(d-b)/2)**2;return 7917.6*Math.asin(Math.sqrt(h))};
const hr=h=>{const x=Math.round(Number(h)*60),H=Math.floor(x/60);return(H%12||12)+":"+String(x%60).padStart(2,"0")+(H<12?" AM":" PM")};
const dur=ms=>{const m=Math.max(0,Math.round(ms/6e4));return m<60?m+" min":Math.floor(m/60)+"h "+m%60+"m"};
/* what one truck has done of one job */
function stage(j,v,day){const S=j.stops||[],V=(v.stops||[]).map(x=>x&&(!x.out||new Date(x.out)-new Date(x.in)>=24e4)?x:null),n=S.length,live=day===today();
  let k=-1;V.forEach((x,i)=>{if(x&&(k<0||new Date(x.in)>=new Date(V[k].in)))k=i});const known=S.some(s=>s.lat!=null);let t="Not moved yet",c="k",next=null;
  if(day>today())t="Planned";else if(k<0){if(v.moved){t=known?"Left the yard":"Driving that day";c="o";next=0}}
  else if(!V[k].out&&live){t="At "+(k===n-1&&n>1?"delivery":S[k].kind.toLowerCase());c="o"}else if(k===n-1){t="Finished";c="g"}else{t="On the way to "+S[k+1].kind.toLowerCase();c="o";next=k+1}
  let late="";if(j.start_hr&&S[0]&&S[0].lat!=null&&day<=today()){const st=laTs(day,"00:00")+Number(j.start_hr)*36e5,a=V[0]?new Date(V[0].in).getTime():live&&k<0?Date.now():null;if(a&&a-st>15*6e4)late=dur(a-st)+" late"}
  let eta="";const s=next!=null&&live?S[next]:null;if(s&&s.lat!=null&&v.lat!=null){const d=mi(v.lat,v.lon,s.lat,s.lon)*1.3;eta="about "+dur(d/(d>25?50:25)*36e5)+" away"}
  return{t,c,late,eta,V}}
MO.road=async b=>{const f=F(),day=f.day||today(),r=FL.zr=await Q("progress",{day}),J=r.jobs;
  const all=J.flatMap(j=>j.vehicles.length?j.vehicles.map(v=>[j,v,stage(j,v,day)]):[[j,null,null]]);
  b.innerHTML=`<div class="mo-fb"><button class="mo-hb" data-act="fzday" data-n="-1" aria-label="Day before">‹</button><input type="date" class="mo-pill" style="background-image:none;padding-right:8px" value="${day}" data-chg="fzday"><button class="mo-hb" data-act="fzday" data-n="1" aria-label="Day after">›</button>${day!==today()?`<button class="mo-hb" data-act="fzday" data-n="0">Today</button>`:""}<span class="sp"></span><span class="mut sml">${J.length} job${J.length===1?"":"s"}</span></div>
   ${J.length?`<div id="fz_map" class="fz-map"></div>`:""}<div class="mo-tw">${all.map(([j,v,s])=>`<div class="fz-j"><div class="fz-h"><b>${v?"Truck "+esc(v.number):esc(j.trucks||"No truck yet")}</b>${s?`<span class="mo-chip ${s.c}">${s.t}</span>${s.late?`<span class="mo-chip r">${s.late}</span>`:""}${s.eta?`<span class="mut sml">${s.eta}</span>`:""}`:`<span class="mut sml">${j.trucks?"No GPS in this truck":"Pick a truck on the Dispatch board"}</span>`}<span class="sp"></span><button class="mo-ln" style="background:none;border:0;cursor:pointer;font:inherit" data-act="fzjob" data-id="${esc(j.id)}">Job ${esc(j.quote)}</button></div>
      <div style="padding:10px 16px 2px;font-size:13.5px">${esc(j.customer||"")}<small class="mut" style="display:block;font-size:12.5px">${[j.start_hr?"Starts "+hr(j.start_hr):j.window,j.crew,j.est_hours>0?n2(j.est_hours).replace(/\.?0+$/,"")+" hours planned":""].filter(Boolean).map(esc).join(" · ")||"No crew yet"}</small></div>
      ${(j.stops||[]).map((p,i)=>{const x=s&&s.V[i],now=x&&!x.out&&day===today();return`<div class="fz-s ${x?(now?"at":"ok"):""}"><i></i><div>${esc(p.kind)}<small>${esc(p.q)}</small></div><div class="t">${x?`${tm(x.in)}${x.out?" to "+tm(x.out):now?", still there":""}<small>${dur(new Date(x.out||Date.now())-new Date(x.in))} there</small>`:p.known&&p.lat==null?'<small>Address not found on the map</small>':v&&!p.known?'<small>Looking up the address…</small>':v&&day<=today()?'<small>Not there yet</small>'.replace("Not there yet",day<today()?"No stop seen there":"Not there yet"):""}</div></div>`}).join("")}<div style="height:8px"></div></div>`).join("")||empty("No booked jobs on this day.","dispatch")}</div>`;
  if(J.length)try{await X.leaflet();if(!$("#fz_map"))return;const m=L.map("fz_map").setView([32.7,-117.1],10);X.tiles(m);const pts=[];
    J.forEach(j=>(j.stops||[]).forEach(p=>{if(p.lat!=null){L.circleMarker([p.lat,p.lon],{radius:7,color:p.kind==="Pickup"?"#1f63c6":"#2fa35a",weight:3,fillOpacity:.5}).bindPopup(esc(p.kind+", job "+j.quote+": "+p.q)).addTo(m);pts.push([p.lat,p.lon])}}));
    if(day===today()){const seen={};all.forEach(([,v])=>{if(v&&v.lat!=null&&!seen[v.id]){seen[v.id]=1;L.marker([v.lat,v.lon],{icon:L.divIcon({className:"",html:`<div style="background:#111827;color:#fff;border-radius:10px;font:600 11px Arial;padding:2px 6px;display:inline-block;white-space:nowrap">${esc(v.number)}</div>`,iconAnchor:[8,8]})}).addTo(m);pts.push([v.lat,v.lon])}})}
    if(pts.length)m.fitBounds(pts,{padding:[30,30],maxZoom:14})}catch(e){const x=$("#fz_map");if(x)x.remove()}
  find(J,day);clearTimeout(FL.zt);if(day===today())FL.zt=setTimeout(()=>{if(onFleet()&&FL.tab==="road"&&document.visibilityState==="visible"&&!document.querySelector("#modal.open"))body().catch(()=>{})},120000)};
const setDay=d=>{F().day=d;body().catch(fail)};
ACT.fzjob=el=>openOpp(el.dataset.id);
ACT.fzday=el=>{const n=Number(el.dataset.n);setDay(n?dshift(F().day||today(),n):today())};CHG.fzday=el=>{if(el.value)setDay(el.value)};
/* one address a second, only ones the CRM has not looked up before; a town or ZIP is not good enough to say a truck arrived */
let finding=false;const tried={};
async function find(J,day){if(finding)return;const todo=[...new Set(J.flatMap(j=>(j.stops||[]).filter(p=>!p.known).map(p=>p.q)))].filter(q=>!tried[q]);if(!todo.length)return;finding=true;let n=0;
  try{for(const q of todo){if(!onFleet()||FL.tab!=="road"||(F().day||today())!==day)break;let j;
      try{const r=await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q="+encodeURIComponent(q));if(!r.ok)throw 0;j=await r.json()}catch(_){break}
      tried[q]=1;const h=j[0],pr=h?Number(h.place_rank):0,row=pr>=26?{q,lat:+h.lat,lon:+h.lon,m:pr>=28?250:450}:{q,lat:null,lon:null};
      try{await Q("place_save",{rows:[row]});n++}catch(_){break}await new Promise(z=>setTimeout(z,1100))}}finally{finding=false}
  if(n&&onFleet()&&FL.tab==="road"&&!document.querySelector("#modal.open"))body().catch(()=>{})}
if((location.hash||"").slice(1)==="fleet"&&document.querySelector(".mo-nav"))VIEWS.fleet().catch(fail);
})();
