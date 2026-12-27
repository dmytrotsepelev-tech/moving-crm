/* Crew events on the Dispatch board (Dec 26, 2026): work that is not a customer job (office work, warehouse delivery), as in Smart Moving.
   Templates come from Settings, Crew Event Templates. Saved with crm_crew_event; the people on an event see it in their Crew App.
   Nobody is texted, and no pay line is made. dispatch.js calls crewEvRow() for the row under the slots and crewEvCount() for the month view. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof CHG==="undefined")return;
const C={};let crew=[];
const rpc=p=>restCall("crm_crew_event",{p},true),n=v=>Number(v)||0;
const hm=m=>{m=((m%1440)+1440)%1440;const h=Math.floor(m/60),x=m%60;return (h%12||12)+(x?":"+String(x).padStart(2,"0"):"")+(h>=12?"pm":"am")};
const dur=m=>[Math.floor(m/60)?Math.floor(m/60)+"h":"",m%60?m%60+"m":""].filter(Boolean).join(" ");
const col=c=>/^#[0-9a-f]{6}$/i.test(c||"")?c:"#fbd75b";
/* the list as edited in Settings; before the first edit, Smart Moving's own two */
const DEF=[{id:"office",title:"Office work",color:"#fbd75b",duration:180,startTime:"07:45:00",defaultCustomHourlyRate:18},{id:"warehouse",title:"Warehouse Delivery",color:"#fbd75b",duration:60,startTime:"08:00:00",defaultCustomHourlyRate:0}];
const tpls=()=>{const v=SET["smx:crew-event-templates"];return (Array.isArray(v)?v:DEF).filter(t=>t&&!t.isDeleted)};
const tmin=s=>{const a=String(s||"8:00").split(":");return n(a[0])*60+n(a[1])};
function body(day,ctx,ed){
  const L=C[day],H0=ctx.H0*60,W=ctx.HN*60;
  const pos=e=>{const a=Math.max(0,Math.min(W-30,e.start_min-H0)),b=Math.min(W,Math.max(a+60,e.start_min+e.duration_min-H0));return `left:${(a/W*100).toFixed(2)}%;width:${((b-a)/W*100).toFixed(2)}%`};
  return `<div class="dx-sn"><b>Crew Events</b>${ed?`<a href="#" class="cev-add" data-act="cevnew" data-d="${esc(day)}">+ Add Crew Event</a>`:""}</div>
   <div class="dx-lane" style="min-height:${Math.max(48,8+(L||[]).length*44)}px">${L===undefined?"":L===null?'<span class="cev-no">Crew events could not be loaded.</span>':L.length?L.map((e,i)=>`<div class="cev" style="${pos(e)};top:${4+i*44}px;background:${col(e.color)}" ${ed?`data-act="cevopen" data-d="${esc(day)}" data-id="${esc(e.id)}" tabindex="0"`:""} title="${esc(e.title+(e.notes?" · "+e.notes:""))}"><b>${esc(e.title)}</b> <span>${hm(e.start_min)} - ${hm(e.start_min+e.duration_min)}</span><small>${esc((e.crew||[]).map(c=>c.name).join(", ")||"Nobody assigned")}</small></div>`).join(""):'<span class="cev-no">No crew events on this day.</span>'}</div>`;
}
let LAST=null;
const redraw=()=>{const z=document.getElementById("cevrow");if(z&&LAST)z.innerHTML=body(LAST.day,LAST.ctx,LAST.ed)};
async function pull(day){try{C[day]=await rpc({action:"list",from:day,to:day})||[]}catch(_){if(!C[day])C[day]=null}if(LAST&&LAST.day===day)redraw()}
window.crewEvRow=(day,ctx,ed,list)=>{crew=list||[];LAST={day,ctx,ed};const f=C["t"+day];if(!f||Date.now()-f>20000){C["t"+day]=Date.now();pull(day)}
  return `<div class="dx-row cev-row" id="cevrow">${body(day,ctx,ed)}</div>`};
window.crewEvCount=async(from,to)=>{const o={};try{(await rpc({action:"list",from,to})||[]).forEach(e=>o[e.day]=(o[e.day]||0)+1)}catch(_){}return o};
/* hours of the events that take a person's time out of the day */
window.crewEvHours=(day,id)=>(C[day]||[]).filter(e=>e.reduce_capacity&&(e.crew||[]).some(c=>c.id===id)).reduce((a,e)=>a+e.duration_min/60,0);
function form(day,e,pre){
  const T=tpls(),t=e||{},times=[];for(let m=300;m<1320;m+=15)times.push(m);
  const sm=t.start_min??480,dm=t.duration_min??60;if(!times.includes(sm))times.push(sm);times.sort((a,b)=>a-b);
  const on=new Set((t.crew||[]).map(c=>c.id).concat(pre||[])),list=crew.concat((t.crew||[]).filter(c=>!crew.some(x=>x.id===c.id)));
  modal(`<h2>${e?"Edit Crew Event":"Add Crew Event"}</h2>
   ${!e&&T.length?`<label class="cev-f">Template<select id="cv_tpl" data-chg="cevtpl"><option value="">None</option>${T.map(x=>`<option value="${esc(x.id)}">${esc(x.title)}</option>`).join("")}</select></label>`:""}
   <div class="grid"><label class="w2">Title *<input id="cv_t" value="${esc(t.title||"")}"></label><label>Day *<input id="cv_d" type="date" value="${esc(t.day||day)}"></label>
   <label>Start Time *<select id="cv_s">${times.map(m=>`<option value="${m}" ${m===sm?"selected":""}>${hm(m)}</option>`).join("")}</select></label>
   <label>Hours *<input id="cv_h" type="number" min="0.25" max="24" step="0.25" value="${dm/60}"></label><label>Rate per hour<input id="cv_r" type="number" min="0" step="0.01" value="${t.rate??""}"></label>
   <label>Color<input id="cv_c" type="color" value="${col(t.color)}"></label><label class="w2">Notes for the crew<input id="cv_n" value="${esc(t.notes||"")}"></label></div>
   <label class="cev-ck"><input type="checkbox" id="cv_rc" ${t.reduce_capacity?"checked":""}> Reduce Capacity: add these hours to each person's day</label>
   <h3 style="margin:12px 0 6px">Crew</h3><div class="cev-crew">${list.map(c=>`<label><input type="checkbox" class="cv_p" value="${esc(c.id)}" data-n="${esc(c.name)}" ${on.has(c.id)?"checked":""}> ${esc(c.name)}${c.on?` <span class="mut sml">on ${esc(c.on)}</span>`:c.off?' <span class="mut sml">unavailable</span>':""}</label>`).join("")||'<span class="mut sml">No crew on this board.</span>'}</div>
   <p class="mut sml">The people you pick see the event in their Crew App. Nobody is texted. The rate is a note for payroll; the pay line is still added there.</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">${e?`<button class="btn bad" data-act="cevdel" data-id="${esc(e.id)}" data-d="${esc(day)}">Delete</button><span style="flex:1"></span>`:""}<button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="cevok" data-id="${esc(t.id||"")}" data-d="${esc(day)}">${e?"Save":"Create"}</button></div>`,true);
}
Object.assign(ACT,{
  cevnew:el=>form(el.dataset.d,null,String(el.dataset.crew||"").split(",").filter(Boolean)),
  cevopen:el=>{const e=(C[el.dataset.d]||[]).find(x=>x.id===el.dataset.id);if(e)form(el.dataset.d,e)},
  cevok:async el=>{const g=i=>document.getElementById(i),h=n(g("cv_h").value),title=g("cv_t").value.trim(),day=g("cv_d").value;
    if(!title)return toast("Enter a title.",true);if(!day)return toast("Pick a day.",true);if(h<=0||h>24)return toast("Set how many hours it takes.",true);if(n(g("cv_r").value)<0)return toast("The rate cannot be below 0.",true);
    const ppl=[...document.querySelectorAll(".cv_p:checked")].map(x=>({id:x.value,name:x.dataset.n}));el.disabled=true;
    try{await rpc({action:"save",id:el.dataset.id||null,day,title,color:g("cv_c").value,start_min:+g("cv_s").value,duration_min:Math.round(h*60),rate:g("cv_r").value,reduce_capacity:g("cv_rc").checked,notes:g("cv_n").value,crew:ppl});
      closeModal();toast(el.dataset.id?"Crew event saved":"Crew event added");await pull(el.dataset.d);if(day!==el.dataset.d)await pull(day);route()}catch(e){el.disabled=false;fail(e)}},
  cevdel:async el=>{const e=(C[el.dataset.d]||[]).find(x=>x.id===el.dataset.id);if(!e||!confirm(`Delete "${e.title}"?`))return;
    try{await rpc({action:"delete",id:e.id});closeModal();toast("Crew event deleted");await pull(el.dataset.d);route()}catch(x){fail(x)}}});
CHG.cevtpl=el=>{const t=tpls().find(x=>x.id===el.value);if(!t)return;const g=i=>document.getElementById(i),m=tmin(t.startTime),s=g("cv_s");
  g("cv_t").value=t.title||"";if(![...s.options].some(o=>+o.value===m))s.add(new Option(hm(m),m));s.value=m;g("cv_h").value=n(t.duration)/60||1;g("cv_r").value=t.defaultCustomHourlyRate??"";g("cv_c").value=col(t.color);g("cv_n").value=t.notes||"";g("cv_rc").checked=!!t.reduceCapacity};
const st=document.createElement("style");st.textContent=`.cev-add{display:block;font-size:12px;margin-top:4px}.cev{position:absolute;height:38px;box-sizing:border-box;border-radius:4px;padding:3px 8px;color:#222;font-size:12px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;cursor:pointer;z-index:1}.cev small{display:block;overflow:hidden;text-overflow:ellipsis}.cev-row .dx-lane{position:relative}.cev-no{position:absolute;left:10px;top:14px;font-size:12px;opacity:.7}.cev-f{display:block;margin-bottom:10px}.cev-f select{width:100%}.cev-ck{display:block;margin-top:10px}.cev-crew label{display:flex!important;flex-direction:row!important;gap:6px;align-items:center;justify-content:flex-start}.cev-crew input,.cev-ck input{width:auto!important;flex:none}#cv_c{padding:4px;height:46px}.cev-row .dx-sn b{border:0}.cev-crew{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:4px 12px;max-height:220px;overflow:auto}`;document.head.appendChild(st);
})();
