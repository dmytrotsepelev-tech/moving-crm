/* Dispatch, Trips tab, laid out like Smart Moving: a trip groups long distance jobs with trucks, drivers and dates.
   Saved by RPC crm_trips (tables crm_trips, crm_trip_jobs). Nothing here contacts a customer or the crew.
   dispatch.js draws the page frame and hands its helpers over in crmTripsView(h). */
(()=>{
let H=null,D=null,AT=0,OPEN=new Set(),ED=null;
const n=v=>Number(v||0),T=()=>D.trips||[],J=()=>D.jobs||[],R=()=>D.res||[];
const jobsOf=id=>J().filter(j=>j.trip===id).sort((a,b)=>n(a.sort)-n(b.sort));
const used=id=>Math.round(jobsOf(id).reduce((a,j)=>a+n(j.volume),0));
const day=v=>v?fdate(v):"–",hr=v=>{if(v==null||v==="")return"";const h=Math.floor(n(v)),m=Math.round((n(v)-h)*60);return ((h%12)||12)+":"+String(m).padStart(2,"0")+(h>=12?" PM":" AM")};
const resName=id=>(R().find(r=>r.id===id)||{}).name||"";
const cap=t=>t.capacity!=null?n(t.capacity):(t.trucks||[]).reduce((a,id)=>a+n((R().find(r=>r.id===id)||{}).cap),0);
const rpc=async(a,p)=>{D=await restCall("crm_trips",{p:{a,...(p||{})}},true);AT=Date.now();return D};
const DOTS='<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
const SM={pu:["pu_from","pu_to"],de:["de_from","de_to"]};
const sd=v=>{const [,m,d]=String(v).split("-");return +m+"/"+ +d};
const win=(j,k)=>{const a=j.spread[SM[k][0]],b=j.spread[SM[k][1]];return a||b?[a,b].filter(Boolean).filter((x,i,l)=>l.indexOf(x)===i).map(sd).join(" - "):"–"};
const conf=(j,k)=>{const v=j.spread[k+"_conf"],ed=H.canEdit();
  if(ST.trcf===j.id+k)return `<input type="date" class="tr-cf" data-chg="trconf" data-opp="${esc(j.id)}" data-k="${k}" value="${esc(v||"")}" aria-label="Confirmed ${k==="pu"?"pick-up":"delivery"} date">`;
  return ed?`<a href="#" data-act="trcf" data-v="${esc(j.id+k)}">${v?day(v):"Not Set"}</a>`:v?day(v):"Not Set"};

const css=document.createElement("style");css.textContent=`
.tr-h{display:flex;align-items:center;gap:16px;margin:16px 0 10px}.tr-h h2{margin:0;font-size:24px;font-weight:400;line-height:36px;flex:1}
.tr-s{width:254px;max-width:100%;height:47px;box-sizing:border-box}
.tr-new{background:#65c87a!important;border-color:#65c87a!important;color:#fff!important;height:45px;min-width:125px}
.tr-t td,.tr-t th{white-space:nowrap}.tr-t td.w{white-space:normal;min-width:180px}.tr-t tbody>tr>td{vertical-align:middle!important;height:51px;padding-top:4px;padding-bottom:4px}
.tr-t th button{all:unset;cursor:pointer;font:inherit}.tr-t th button:focus-visible{outline:2px solid var(--dxb,#306eba)}
.tr-x{background:none;border:0;color:inherit;cursor:pointer;padding:6px 8px 6px 0;font-size:16px;line-height:1;display:inline-block;transition:transform .12s}.tr-x.on{transform:rotate(90deg)}
.tr-d{background:none;border:0;color:inherit;cursor:pointer;padding:6px}
.tr-in{padding:6px 0 14px 24px}.tr-in p{margin:4px 0 8px}
.tr-cf{width:150px;height:36px}
.tr-over{color:#c8453a;font-weight:600}
.tr-ck{display:grid;gap:8px;max-height:210px;overflow:auto;border:1px solid var(--line);border-radius:4px;padding:10px}
.tr-ck label{display:flex!important;flex-direction:row!important;align-items:center;gap:8px;font-weight:400!important}.tr-ck input{width:auto!important;height:auto!important;flex:none}
.tr-ck small{margin-left:auto;opacity:.7}
.tr-g{display:grid;grid-template-columns:1fr 1fr;gap:14px}.tr-g .f{grid-column:1/-1}
@media(max-width:700px){.tr-h{flex-wrap:wrap}.tr-s{width:100%}.tr-g{grid-template-columns:1fr}}
`;document.head.appendChild(css);

const F=[["","Active Trips"],["closed","Closed Trips"],["all","All Trips"]];
const SORT={name:t=>String(t.name||"").toLowerCase(),branch:t=>String(t.branch||"").toLowerCase(),dep:t=>t.departure_date||"",ret:t=>t.return_date||""};
function shown(){
  const f=ST.trf||"",q=String(ST.trq||"").toLowerCase().trim(),s=ST.trs||"",L=T().filter(t=>(f==="all"||(f==="closed"?!t.active:t.active))&&(!ST.dxfb||t.branch===ST.dxfb)
    &&(!q||[t.name,t.route,t.notes,...(t.trucks||[]).map(resName),...(t.drivers||[]).map(d=>d.name),...jobsOf(t.id).flatMap(j=>[j.quote,j.customer])].join(" ").toLowerCase().includes(q)));
  if(s){const k=s.replace("-",""),g=SORT[k];if(g)L.sort((a,b)=>(g(a)<g(b)?-1:g(a)>g(b)?1:0)*(s[0]==="-"?-1:1))}
  return L}
const th=(k,l)=>{const s=ST.trs||"";return `<th aria-sort="${s===k?"ascending":s==="-"+k?"descending":"none"}"><button data-act="trsort" data-k="${k}">${l}${s===k?" ▲":s==="-"+k?" ▼":""}</button></th>`};
const link=j=>`<a href="#" data-act="tropen" data-id="${esc(j.id)}">${esc(j.quote)}</a>`;
function tripRow(t){
  const on=OPEN.has(t.id),c=cap(t),u=used(t.id),ed=H.canEdit();
  const row=`<tr><td><button class="tr-x ${on?"on":""}" data-act="trx" data-id="${esc(t.id)}" aria-expanded="${on}" aria-label="Jobs of ${esc(t.name)}">›</button>${ed?`<a href="#" data-act="tredit" data-id="${esc(t.id)}">${esc(t.name)}</a>`:esc(t.name)}</td><td>${esc(t.branch||"")}</td><td>${esc(t.route||"–")}</td><td class="${c&&u>c?"tr-over":""}">${u.toLocaleString("en-US")} / ${c.toLocaleString("en-US")} cuft</td><td>${day(t.departure_date)}</td><td>${day(t.return_date)}</td><td class="w">${esc(t.notes||"")}</td><td>${ed?`<button class="tr-d" data-act="trmenu" data-id="${esc(t.id)}" aria-label="Options for ${esc(t.name)}">${DOTS}</button>`:""}</td></tr>`;
  if(!on)return row;
  const js=jobsOf(t.id),dr=(t.drivers||[]).map(d=>esc(d.name||resName(d.id))+(d.phone?" "+esc(d.phone):"")).join(", "),tk=(t.trucks||[]).map(resName).filter(Boolean).map(esc).join(", ");
  return row+`<tr><td colspan="8" class="w"><div class="tr-in"><p><b>Leaves</b> ${day(t.departure_date)} ${hr(t.departure_hr)} · <b>Returns</b> ${day(t.return_date)} ${hr(t.return_hr)} · <b>Trucks</b> ${tk||"none"} · <b>Drivers</b> ${dr||"none"}${t.mileage_out!=null||t.mileage_in!=null?` · <b>Mileage</b> ${esc(t.mileage_out??"–")} to ${esc(t.mileage_in??"–")}`:""}</p>
    ${js.length?`<div class="tw"><table><thead><tr><th>Quote #</th><th>Customer Name</th><th>Route</th><th>Volume</th><th>Confirmed Pick-up Date</th><th>Confirmed Delivery Date</th><th>Balance</th><th></th></tr></thead><tbody>${js.map((j,i)=>`<tr><td>${link(j)}</td><td>${esc(j.customer||"")}</td><td>${esc(j.from||"")} → ${esc(j.to||"")}</td><td>${Math.round(n(j.volume)).toLocaleString("en-US")} cuft</td><td>${conf(j,"pu")}</td><td>${conf(j,"de")}</td><td>${money(j.balance)}</td><td>${ed?`<button class="btn sm" data-act="trup" data-id="${esc(t.id)}" data-i="${i}" ${i?"":"disabled"} aria-label="Move up">↑</button> <button class="btn sm" data-act="troff" data-opp="${esc(j.id)}">Remove</button>`:""}</td></tr>`).join("")}</tbody></table></div>`:'<p class="mut">No jobs on this trip yet.</p>'}
    ${ed?`<button class="btn sm" style="margin-top:8px" data-act="tradd" data-id="${esc(t.id)}">+ Assign Jobs</button>`:""}</div></td></tr>`}
function rows(){return shown().map(tripRow).join("")||'<tr><td colspan="8" class="mut">No results.</td></tr>'}
function draw(){
  const ed=H.canEdit(),f=F.find(x=>x[0]===(ST.trf||"")),un=J().filter(j=>!j.trip),per=10,pages=Math.max(1,Math.ceil(un.length/per)),p=Math.min(Math.max(0,ST.trp||0),pages-1);
  $("#view").innerHTML=H.header("Trips",`<a href="#" class="dx-flt" data-act="trfilt">${f[1]}</a>`+H.brNav()+(ed?`<button class="btn tr-new" data-act="tredit" data-id="">+ Create Trip</button>`:""),"trips",null)+
  `<div class="dx dx-tbl tr-t"><div class="tr-h"><h2>Trips</h2><input class="tr-s" id="tr_q" type="search" placeholder="Search" aria-label="Search trips" value="${esc(ST.trq||"")}"></div>
   <div class="tw"><table><thead><tr>${th("name","Name")}${th("branch","Branch")}<th>Route</th><th>Capacity</th>${th("dep","Departure")}${th("ret","Return")}<th>Notes</th><th aria-label="Options"></th></tr></thead><tbody id="tr_b">${rows()}</tbody></table></div>
   <div class="tr-h" style="margin-top:28px"><h2>Unassigned Long Distance Jobs</h2></div>
   <div class="tw"><table><thead><tr><th>Quote #</th><th>Opportunity Balance</th><th>Volume</th><th>Weight</th><th>Customer Name</th><th>Route</th><th>Pick-up Window</th><th>Confirmed Pick-up Date</th><th>Delivery Window</th><th>Confirmed Delivery Date</th><th aria-label="Options"></th></tr></thead><tbody>${un.slice(p*per,p*per+per).map(j=>`<tr><td>${link(j)}</td><td>${money(j.balance)}</td><td>${Math.round(n(j.volume)).toLocaleString("en-US")} cuft</td><td>${Math.round(n(j.volume)*7).toLocaleString("en-US")} lbs</td><td>${esc(j.customer||"")}</td><td>${esc(j.from||"")} → ${esc(j.to||"")}</td><td>${win(j,"pu")}</td><td>${conf(j,"pu")}</td><td>${win(j,"de")}</td><td>${conf(j,"de")}</td><td>${ed?`<button class="btn sm" data-act="trto" data-opp="${esc(j.id)}">Assign to Trip</button>`:""}</td></tr>`).join("")||'<tr><td colspan="11" class="mut">No results.</td></tr>'}</tbody></table></div>
   ${pages>1?`<div class="dx-pg" style="justify-content:flex-start"><button class="btn sm" data-act="trpg" data-d="${p-1}" ${p?"":"disabled"}>« Previous</button>${[...Array(pages)].map((_,i)=>`<button class="btn sm ${i===p?"pri":""}" data-act="trpg" data-d="${i}">${i+1}</button>`).join("")}<button class="btn sm" data-act="trpg" data-d="${p+1}" ${p<pages-1?"":"disabled"}>Next »</button></div>`:""}</div>`}
window.crmTripsView=async h=>{H=h;await rpc("list");ST.trcf="";draw();return true};
/* the board marks trucks and drivers that are away; read again after five minutes or a change here */
let WAIT=null;
window.crmTripsOn=async()=>{if(!D||Date.now()-AT>3e5){WAIT=WAIT||rpc("list").finally(()=>{WAIT=null});await WAIT}return T()};
document.addEventListener("input",e=>{if(e.target.id!=="tr_q")return;ST.trq=e.target.value;$("#tr_b").innerHTML=rows()});

const HRS=[["","Not Set"]].concat([...Array(36)].map((_,i)=>{const v=5+i/2;return [String(v),hr(v)]}));
const hsel=(l,id,v)=>`<label>${l}<select id="${id}">${HRS.map(([k,t])=>`<option value="${k}" ${String(v??"")===k?"selected":""}>${t}</option>`).join("")}</select></label>`;
function editor(t){
  const nw=!t;t=t||{trucks:[],drivers:[],branch:"San Diego",departure_hr:8,return_hr:17};ED=t;
  const tr=R().filter(r=>r.kind==="truck"),dr=R().filter(r=>r.kind==="crew").sort((a,b)=>(b.type==="Driver")-(a.type==="Driver"));
  const rid=d=>(dr.find(r=>r.id===d.id)||dr.find(r=>r.name===d.name)||{}).id,dn=new Set((t.drivers||[]).map(rid).filter(Boolean)),old=(t.drivers||[]).filter(d=>!rid(d));
  H.drawer(nw?"Create Trip":"Edit Trip",`<div class="tr-g">${fld("Trip Name *","tr_name",t.name,"text","f",'maxlength="120"')}${sel("Branch","tr_branch",t.branch||"San Diego",["San Diego"],"f")}${fld("Route","tr_route",t.route,"text","f",'placeholder="From and to"')}
   ${fld("Departure Date *","tr_dd",t.departure_date,"date")}${hsel("Departure Time","tr_dh",t.departure_hr)}${fld("Return Date *","tr_rd",t.return_date,"date")}${hsel("Return Time","tr_rh",t.return_hr)}
   <div class="f"><b>Trucks</b><div class="tr-ck">${tr.map(r=>`<label><input type="checkbox" data-trk="${esc(r.id)}" data-cap="${n(r.cap)}" data-chg="trcap" ${(t.trucks||[]).includes(r.id)?"checked":""}> ${esc(r.name)}<small>${r.cap?n(r.cap).toLocaleString("en-US")+" cuft":""}</small></label>`).join("")||'<span class="mut">No trucks.</span>'}</div></div>
   ${fld("Capacity (cuft)","tr_cap",t.capacity,"number","f",'min="0"')}
   <div class="f"><b>Drivers</b><div class="tr-ck">${old.map((d,i)=>`<label><input type="checkbox" data-old="${i}" checked> ${esc(d.name||"")}</label>`).join("")}${dr.map(r=>`<label><input type="checkbox" data-drv="${esc(r.id)}" ${dn.has(r.id)?"checked":""}> ${esc(r.name)}<small>${esc(r.type||"")}</small></label>`).join("")}</div></div>
   ${nw?"":fld("Mileage Out","tr_mo",t.mileage_out,"number")+fld("Mileage In","tr_mi",t.mileage_in,"number")}
   <label class="f">Notes<textarea id="tr_notes" rows="3" maxlength="4000">${esc(t.notes||"")}</textarea></label></div>
   <div class="dx-dwf"><button class="btn" data-act="dxclosedw">Cancel</button><button class="btn pri" data-act="trsave">${nw?"Create Trip":"Save"}</button></div>`);ED.old=old}
const val=id=>{const e=document.getElementById(id);return e?e.value.trim():""};
async function act(a,p,msg){try{await rpc(a,p);ST.trcf="";if((location.hash||"").includes("dispatch")&&ST.disp==="trips")draw();if(msg)toast(msg);return true}catch(e){fail(e);return false}}
function pick(t){const un=J().filter(j=>!j.trip);
  H.drawer("Assign Jobs to "+t.name,`${un.length?`<div class="tr-ck" style="max-height:none">${un.map(j=>`<label><input type="checkbox" data-pick="${esc(j.id)}"> <span>${esc(j.quote)} · ${esc(j.customer||"")}<br><span class="mut sml">${esc(j.from||"")} → ${esc(j.to||"")} · ${day(j.date)}</span></span><small>${Math.round(n(j.volume)).toLocaleString("en-US")} cuft</small></label>`).join("")}</div>`:'<p class="mut">Every booked long distance job is already on a trip.</p>'}
   <div class="dx-dwf"><button class="btn" data-act="dxclosedw">Cancel</button><button class="btn pri" data-act="trpick" data-id="${esc(t.id)}" ${un.length?"":"disabled"}>Assign</button></div>`)}
const trip=id=>T().find(t=>t.id===id);
Object.assign(ACT,{
  trfilt:(el,e)=>{e&&e.stopPropagation();H.openMenu(el,F.map(f=>[f[1],"trfset",{v:f[0]},"",(ST.trf||"")===f[0]]))},
  trfset:el=>{ST.trf=el.dataset.v||"";document.getElementById("dxmenu")?.remove();draw()},
  trsort:el=>{const k=el.dataset.k;ST.trs=ST.trs===k?"-"+k:k;draw()},
  trpg:el=>{ST.trp=+el.dataset.d;draw()},
  trx:el=>{const i=el.dataset.id;OPEN.has(i)?OPEN.delete(i):OPEN.add(i);draw()},
  tropen:el=>openOpp(el.dataset.id,"sales"),
  tredit:el=>{document.getElementById("dxmenu")?.remove();editor(el.dataset.id?trip(el.dataset.id):null)},
  tradd:el=>{document.getElementById("dxmenu")?.remove();pick(trip(el.dataset.id))},
  trmenu:(el,e)=>{e&&e.stopPropagation();const t=trip(el.dataset.id),id={id:t.id};H.openMenu(el,[["Edit Trip","tredit",id],["Assign Jobs","tradd",id],[t.active?"Close Trip":"Reopen Trip","tractive",{...id,on:t.active?"":1}],["Delete Trip","trdel",id]])},
  tractive:async el=>{document.getElementById("dxmenu")?.remove();await act("active",{id:el.dataset.id,on:!!el.dataset.on},el.dataset.on?"Trip reopened":"Trip closed")},
  trdel:el=>{document.getElementById("dxmenu")?.remove();const t=trip(el.dataset.id),k=jobsOf(t.id).length;modal(`<h2>Delete Trip</h2><p>Delete ${esc(t.name)}?${k?` Its ${k} job${k===1?" goes":"s go"} back to the unassigned list.`:""}</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="trdelgo" data-id="${esc(t.id)}">Yes, Delete</button></div>`)},
  trdelgo:async el=>{closeModal();await act("delete",{id:el.dataset.id},"Trip deleted")},
  trsave:async el=>{const p={name:val("tr_name"),branch:val("tr_branch"),route:val("tr_route"),departure_date:val("tr_dd"),departure_hr:val("tr_dh"),return_date:val("tr_rd"),return_hr:val("tr_rh"),capacity:val("tr_cap"),notes:val("tr_notes"),mileage_out:val("tr_mo"),mileage_in:val("tr_mi"),
      trucks:$$("#dxdw [data-trk]").filter(x=>x.checked).map(x=>x.dataset.trk),drivers:$$("#dxdw [data-old]").filter(x=>x.checked).map(x=>ED.old[+x.dataset.old]).concat($$("#dxdw [data-drv]").filter(x=>x.checked).map(x=>{const r=R().find(q=>q.id===x.dataset.drv);return {id:r.id,name:r.name,phone:r.phone||""}}))};
    if(ED.id)p.id=ED.id;if(!p.name)return toast("Give the trip a name",true);if(!p.departure_date||!p.return_date)return toast("Pick the departure and return dates",true);if(p.return_date<p.departure_date)return toast("The return date is before the departure date",true);
    el.disabled=true;if(await act("save",p,ED.id?"Trip saved":"Trip created"))H.closeDrawer();else el.disabled=false},
  trpick:async el=>{const L=$$("#dxdw [data-pick]").filter(x=>x.checked).map(x=>x.dataset.pick);if(!L.length)return toast("Pick at least one job",true);el.disabled=true;
    for(const o of L)if(!await act("assign",{id:el.dataset.id,opp:o})){el.disabled=false;return}
    OPEN.add(el.dataset.id);H.closeDrawer();draw();toast(L.length+" job"+(L.length===1?"":"s")+" assigned")},
  trto:(el,e)=>{e&&e.stopPropagation();const L=T().filter(t=>t.active);if(!L.length)return toast("Create a trip first",true);H.openMenu(el,L.map(t=>[t.name,"trtogo",{id:t.id,opp:el.dataset.opp},day(t.departure_date)]))},
  trtogo:async el=>{const {id,opp}=el.dataset;document.getElementById("dxmenu")?.remove();const t=trip(id),j=J().find(x=>x.id===opp),c=cap(t),u=used(id)+n(j.volume);OPEN.add(id);if(await act("assign",{id,opp},"Job "+j.quote+" is on "+t.name)&&c&&u>c)toast(t.name+" is over its capacity: "+Math.round(u)+" of "+c+" cuft",true)},
  troff:async el=>{await act("unassign",{opp:el.dataset.opp},"Job taken off the trip")},
  trup:async el=>{const i=+el.dataset.i,L=jobsOf(el.dataset.id).map(j=>j.id);[L[i-1],L[i]]=[L[i],L[i-1]];await act("order",{id:el.dataset.id,opps:L})},
  trcf:el=>{ST.trcf=el.dataset.v;draw();const i=document.querySelector(".tr-cf");if(i)i.focus()}
});
Object.assign(CHG,{
  trconf:el=>act("confirm",{opp:el.dataset.opp,k:el.dataset.k,date:el.value},el.value?"Date confirmed":"Date cleared"),
  trcap:()=>{const c=$$("#dxdw [data-trk]").filter(x=>x.checked).reduce((a,x)=>a+n(x.dataset.cap),0);if(c)$("#tr_cap").value=c}
});
})();
