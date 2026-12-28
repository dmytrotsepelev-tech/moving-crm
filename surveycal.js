/* Schedule Survey & Box Deliveries (Dec 28, 2026), the page Smart Moving opens from both "+ Schedule" links on the Estimate tab:
   one day, a row every 30 minutes from 7 AM to 7 PM, a column for each person of the office. A free slot opens a small window
   (survey or box delivery) with the same fields and the same saving as before: job extra "survey" and "box_delivery", see sales.js,
   and jobdates.js keeps the task on the Office Calendar. Other jobs' surveys and deliveries come from those tasks.
   Office only: nothing here texts or emails anyone. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined"||typeof CHG==="undefined"||!ACT.sxsurvey||!ACT.sxbox)return;
const START=420,END=1140,STEP=30;
const S={d:"",k:"survey",tasks:null,err:"",run:0,open:null};
const NAME={survey:"Survey",box_delivery:"Box Delivery"};
const here=()=>(location.hash||"").slice(1)==="surveycal";
const extra=k=>((typeof P!=="undefined"&&P&&P.opp&&P.opp.extra)||{})[k]||{};
const p2=n=>String(n).padStart(2,"0");
const hm=m=>p2(Math.floor(m/60))+":"+p2(m%60);
const t12=(m,pad)=>{const h=Math.floor(m/60),x=h%12||12;return (pad?p2(x):x)+":"+p2(m%60)+(h>=12?" PM":" AM")};
const svMin=t=>/^\d\d:\d\d/.test(t||"")?+t.slice(0,2)*60+ +t.slice(3,5):-1;
const winMin=t=>window.crmWinMin?window.crmWinMin(t):-1;
const boxes=b=>num(b.s)+num(b.m)+num(b.l)+num(b.w);
const boxText=b=>{const n=boxes(b);return n+(n===1?" box":" boxes")};
const init=n=>String(n||"").trim().split(/\s+/).filter(w=>/^[\p{L}\d]/u.test(w)).slice(0,2).map(w=>w[0]).join("").toUpperCase();
/* the hour in Los Angeles of a saved task */
const laMin=ts=>{const d=new Date(ts);if(!ts||isNaN(d))return -1;const [h,m]=d.toLocaleTimeString("en-GB",{timeZone:"America/Los_Angeles",hour:"2-digit",minute:"2-digit"}).split(":").map(Number);return h%24*60+m};

const css=document.createElement("style");
css.textContent=`
#view .svc{max-width:1404px;margin:0 auto}
#view .svc-back{display:inline-flex;align-items:center;gap:8px;font-size:10px;font-weight:500;line-height:15px;text-transform:uppercase;color:var(--link);text-decoration:none}#view .svc-back i{width:26px;height:31px;border-radius:3px;background:#e1efff;display:flex;align-items:center;justify-content:center}:root[data-ui="dark"] #view .svc-back i{background:#0d1f35}
#view .svc h1{font-size:24px;font-weight:400;line-height:36px;margin:8px 0 16px}
#view .svc-card{background:var(--panel);border:1px solid var(--line);border-radius:4px;padding:24px;box-sizing:border-box}
#view .svc-card>input[type=date]{width:254px;max-width:100%;height:47px;box-sizing:border-box;font-size:16px;margin:0 0 24px}
.svc-w{overflow-x:auto;border:1px solid var(--line);background:#f9fafa}
#view .svc-t{border-collapse:separate;border-spacing:0!important;table-layout:fixed;width:calc(155px + 250px*var(--n))!important;min-width:0!important;font-size:14px!important}
#view .svc-t :is(th,td){box-sizing:border-box!important;width:250px!important;height:60px!important;padding:0!important;border:0;border-right:1px solid var(--line);border-bottom:1px solid var(--line);vertical-align:top!important;text-align:left;text-transform:none;letter-spacing:0;color:var(--text)}
#view .svc-t thead tr th{background:var(--panel)!important;vertical-align:middle!important;padding:0 12px!important;font-size:14px!important;font-weight:500!important}
#view .svc-t tr :is(th,td):first-child{width:155px!important;position:sticky;left:0;z-index:2;background:var(--panel)!important;padding:0 16px!important;vertical-align:middle!important;font-size:16px!important;font-weight:400!important}
#view .svc-t thead tr th:first-child{font-size:14px!important;font-weight:600!important}
#view .svc-t tbody tr:last-child>*{border-bottom:0}
.svc-t tbody th span{opacity:.64}.svc-t tbody th.h span{opacity:.2}
.svc-p{display:flex;align-items:center;gap:8px;min-width:0}.svc-p span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.svc-p i{flex:0 0 25px;height:25px;border-radius:50%;background:#306eba;color:#fff;font-size:10px;font-weight:500;font-style:normal;display:flex;align-items:center;justify-content:center}
.svc-c{position:relative;min-height:59px;display:flex;flex-direction:column;gap:3px;padding:3px 3px 14px;box-sizing:border-box}
.svc-s{position:absolute;inset:0;width:100%;border:0;background:none;padding:0;cursor:pointer}
.svc-s:hover{background:rgba(48,110,186,.08)}.svc-s:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.svc-e{position:relative;z-index:1;display:block;width:100%;box-sizing:border-box;border:0;border-left:3px solid #306eba;border-radius:4px;background:#e1efff;color:var(--text);padding:4px 8px;font:inherit;font-size:12px;line-height:17px;text-align:left;cursor:pointer}
.svc-e.b{border-left-color:#e37f46;background:#fff0e8}.svc-e.dn{opacity:.6}
.svc-e b{font-weight:500;font-size:13px}.svc-e :is(b,span){display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.svc-k{display:flex;gap:24px;margin:12px 0 16px}#modal .svc-k label{display:flex;flex-direction:row;align-items:center;gap:8px;font-size:14px;cursor:pointer}#modal .svc-k input{width:18px;height:18px;margin:0}
.svc-n{margin:0 0 12px;font-size:14px;color:var(--muted)}
.svc-f{display:flex;gap:8px;justify-content:flex-end;margin-top:20px}
.svc-r{font-size:14px;line-height:21px;overflow-wrap:anywhere}.svc-r p{margin:0}.svc-r .m{color:var(--muted)}.svc-r .t{display:flex;gap:10px;justify-content:space-between}
:root[data-ui="dark"] .svc-w{background:rgba(255,255,255,.03)}:root[data-ui="dark"] .svc-e{background:#1e3a5c}:root[data-ui="dark"] .svc-e.b{background:#4d3020}:root[data-ui="dark"] .svc-t tbody th.h span{opacity:.4}
@media(max-width:800px){#view .svc-card{padding:16px}#view .svc-t{width:calc(92px + 170px*var(--n))!important}#view .svc-t :is(th,td){width:170px!important}#view .svc-t tr :is(th,td):first-child{width:92px!important;padding:0 8px!important;font-size:14px!important}}
`;
document.head.appendChild(css);

/* everything on the shown day: this job from its own cards, the other jobs from their calendar tasks */
function events(){
  const o=P.opp,L=[],s=extra("survey"),b=extra("box_delivery");
  if(s.date===S.d)L.push({k:"survey",own:1,opp:o.id,name:o.customer_name,q:o.quote_number,who:s.by||o.sales_rep,min:svMin(s.time),text:s.kind||"Survey",done:s.done});
  if(b.date===S.d)L.push({k:"box_delivery",own:1,opp:o.id,name:o.customer_name,q:o.quote_number,who:b.by||o.sales_rep,min:winMin(b.win),when:b.win,text:"Box delivery: "+boxText(b)});
  (S.tasks||[]).forEach(t=>{if(String(t.due||"").slice(0,10)!==S.d)return;const k=/^Survey: /.test(t.title||"")?"survey":"box_delivery";if(t.id===o.id&&extra(k).date)return;
    L.push({k,opp:t.id,name:t.customer_name,q:t.quote_number,who:t.who||t.sales_rep,min:laMin(t.ts),text:t.title,done:t.fin})});
  return L.sort((x,y)=>x.min-y.min)}
/* the row an event stands in; earlier and later ones stand in the first and the last row with their real time */
const slot=e=>e.min<0?-1:Math.min(END,Math.max(START,Math.floor(e.min/STEP)*STEP));

function draw(){
  if(!here()||!P||!P.opp)return;const v=$("#view"),E=S.list=events(),names=repNames();
  E.forEach(e=>{e.who=e.who||"Unassigned";if(!names.includes(e.who))names.push(e.who)});
  const tile=e=>`<button type="button" class="svc-e${e.k==="survey"?"":" b"}${e.done?" dn":""}" data-act="svcev" data-i="${E.indexOf(e)}" title="${esc([e.name,e.text].filter(Boolean).join(" · "))}"><b>${esc(e.name||"#"+e.q)}</b><span>${esc([e.when||(e.min<0?"":t12(e.min)),e.text].filter(Boolean).join(" · "))}${e.done?" · Done":""}</span></button>`;
  const row=(m,head,cls)=>`<tr><th scope="row"${cls}><span>${head}</span></th>${names.map(n=>`<td><div class="svc-c">${m<0?"":`<button type="button" class="svc-s" data-act="svcslot" data-m="${m}" data-who="${esc(n)}" aria-label="${esc("Schedule at "+t12(m)+" for "+n)}"></button>`}${E.filter(e=>e.who===n&&slot(e)===m).map(tile).join("")}</div></td>`).join("")}</tr>`;
  let rows=E.some(e=>slot(e)<0)?row(-1,"No time",""):"";for(let m=START;m<=END;m+=STEP)rows+=row(m,t12(m,1),m%60?' class="h"':"");
  const old=$(".svc-w",v),x=old?old.scrollLeft:0;
  v.innerHTML=`<div class="svc"><a href="#" class="svc-back" data-act="svcback"><i><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg></i>Back to estimate details</a><h1>Schedule Survey &amp; Box Deliveries</h1><div class="svc-card"><input type="date" id="svc_d" data-chg="svcdate" value="${esc(S.d)}" aria-label="Date">
   ${S.err?`<div class="banner bad">The surveys and box deliveries of other jobs could not be loaded: ${esc(S.err)} <button class="btn sm" data-act="svcload">Try again</button></div>`:""}
   <div class="svc-w"><table class="svc-t" style="--n:${names.length}"><thead><tr><th scope="col">Time</th>${names.map(n=>`<th scope="col"><div class="svc-p"><i aria-hidden="true">${esc(init(n))}</i><span title="${esc(n)}">${esc(n)}</span></div></th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div></div></div>`;
  if(x)$(".svc-w",v).scrollLeft=x}

/* same tasks as the Office Calendar, from the list that also has their time and person */
async function load(){const run=++S.run;
  try{const [a,b]=await Promise.all([false,true].map(done=>restCall("crm_fu_list",{p:{rep:"",done}},true)));if(run!==S.run)return;
    const keep=(L,fin)=>(L||[]).filter(t=>t.src==="crm"&&/^(Survey: |Box delivery)/.test(t.title||"")).map(t=>({...t,fin}));
    S.tasks=keep(a,false).concat(keep(b,true));S.err=""}
  catch(e){if(run!==S.run)return;S.err=friendly(e)}
  draw()}

VIEWS.surveycal=async()=>{
  if(!P||!P.opp||P.opp.id!==ST.oppId)await loadJob();
  if(!here())return;if(!S.d)S.d=BOOT.today;
  draw();const k=S.open;S.open=null;if(k)form(k,null);
  load()};
/* a save made here redraws this page, not the job under it */
const _render=window.renderOpp;window.renderOpp=function(){return here()?draw():_render.apply(this,arguments)};

function enter(k){const v=extra(k);S.k=k;S.d=v.date||BOOT.today;S.open=v.date?k:null;go("surveycal")}
ACT.sxsurveyform=()=>enter("survey");
ACT.sxboxform=()=>enter("box_delivery");
ACT.svcback=()=>ACT.backest();
ACT.svcload=()=>load();
CHG.svcdate=el=>{if(!el.value){el.value=S.d;return}S.d=el.value;draw();const i=$("#svc_d");if(i)i.focus()};

/* the window: at = the clicked slot, or null to edit what is saved */
function form(k,at){
  const s={...extra("survey")},b={...extra("box_delivery")};
  if(at){s.date=b.date=S.d;s.time=hm(at.m);b.win=t12(at.m);s.by=b.by=at.who}
  const who=(id,v)=>`<label>${id==="sv_by"?"Surveyor":"Estimator"}<select id="${id}">${opts(repNames(),v)}</select></label>`;
  const was=x=>{const v=extra(x);return at&&v.date?`<p class="svc-n">This job already has a ${NAME[x].toLowerCase()} on ${esc(sdate(v.date))}. Saving moves it here.</p>`:""};
  modal(`<h2 id="svc_h"></h2>${at?`<div class="svc-k" role="radiogroup" aria-label="What to schedule">${["survey","box_delivery"].map(x=>`<label><input type="radio" name="svc_k" value="${x}" data-chg="svckind" ${x===k?"checked":""}>${NAME[x]}</label>`).join("")}</div>`:""}
   <div data-k="survey">${was("survey")}<div class="grid" style="margin-top:8px"><label>Type<select id="sv_kind">${opts(["Virtual (video call)","In person","Photos / video from customer"],s.kind)}</select></label>${fld("Date","sv_date",s.date,"date")}${fld("Time","sv_time",s.time,"time")}${who("sv_by",s.by)}${fld("Notes","sv_note",s.note,"text","w2")}</div></div>
   <div data-k="box_delivery">${was("box_delivery")}<p class="svc-n">Boxes are free: up to 50, depending on the size of the move. There is no delivery charge. Only packing is charged, on the estimate.</p>
    <div class="grid">${fld("Delivery date","bx_date",b.date,"date")}${fld("Time window","bx_win",b.win,"text","",'placeholder="e.g. 9-11am"')}${who("bx_by",b.by)}${fld("Small boxes","bx_s",b.s,"number")}${fld("Medium boxes","bx_m",b.m,"number")}${fld("Large boxes","bx_l",b.l,"number")}${fld("Wardrobe boxes","bx_w",b.w,"number")}${fld("Notes","bx_note",b.note,"text","w2")}</div></div>
   <div class="svc-f"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" id="svc_go">Save</button></div>`,true);
  $("#modal .mbox").classList.add("svc-w2");$$("#modal .svc-w2 input[type=number]").forEach(i=>{i.min=0;i.step=1});FORM=at?1:0;
  show(k,!at);const f=at?$("#modal [name=svc_k]:checked"):$(k==="survey"?"#sv_kind":"#bx_date");if(f)f.focus()}
let FORM=0;/* 1 = a new one from a slot: it needs a date. An empty date on a saved one takes it off the calendar, as before */
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.matches&&e.target.matches("#modal .svc-w2 input:not([type=radio])")){e.preventDefault();const b=$("#svc_go");if(b)b.click()}});
function show(k,edit){S.k=k;$$("#modal [data-k]").forEach(x=>x.hidden=x.dataset.k!==k);$("#svc_h").textContent=(edit?"Edit ":"Schedule ")+NAME[k];$("#svc_go").dataset.act=k==="survey"?"sxsurvey":"sxbox"}
/* date, time and person typed for one kind go along to the other */
CHG.svckind=el=>{const v=id=>$("#"+id).value,set=(id,x)=>{$("#"+id).value=x};
  if(el.value==="box_delivery"){set("bx_date",v("sv_date"));set("bx_by",v("sv_by"));const m=svMin(v("sv_time"));if(m!==winMin(v("bx_win")))set("bx_win",m<0?"":t12(m))}
  else{set("sv_date",v("bx_date"));set("sv_by",v("bx_by"));const m=winMin(v("bx_win"));if(m!==svMin(v("sv_time")))set("sv_time",m<0?"":hm(m))}
  show(el.value,false)};
ACT.svcslot=el=>form(S.k,{m:+el.dataset.m,who:el.dataset.who});
ACT.svcev=el=>{const e=(S.list||[])[+el.dataset.i];if(!e)return;if(e.own)return form(e.k,null);
  modal(`<h2>${NAME[e.k]}</h2><div class="svc-r" style="margin-top:12px"><p><b>${esc(e.name||"")}</b> #${esc(e.q)}</p><p>${esc(e.text)}</p><p class="m">${esc([fdate(S.d),e.min<0?"":t12(e.min),e.who].filter(Boolean).join(" · "))}${e.done?" · Done":""}</p></div>
   <div class="svc-f"><button class="btn" data-act="closemodal">Close</button><button class="btn pri" data-act="open" data-id="${esc(e.opp)}">Open job</button></div>`)};
/* jobdates.js has moved the calendar task by the time the save comes back */
[["sxsurvey","survey"],["sxbox","box_delivery"]].forEach(([a,k])=>{const f=ACT[a];ACT[a]=async function(el){
  const was=P.opp,b=el&&el.tagName==="BUTTON"?el:null;if(b){if(b.disabled)return;
    if(b.id==="svc_go"){const d=$(k==="survey"?"#sv_date":"#bx_date"),bad=$$("#modal [data-k="+k+"] input[type=number]").find(i=>i.validity.badInput||num(i.value)<0||num(i.value)%1);if(!d.value&&FORM||d.validity.badInput){toast("Pick the date",true);return d.focus()}if(bad){toast("Type a whole number of boxes",true);return bad.focus()}}b.disabled=true}
  try{const r=await f.apply(this,arguments);if(here()&&P&&P.opp&&P.opp!==was&&P.opp.id===was.id){const d=extra(k).date;if(d)S.d=d;draw();load()}return r}
  finally{if(b)b.disabled=false}}});

/* the two cards on the Estimate tab */
const card=(icon,title,act,on,body)=>`<div class="card"><div class="ch"><h3>${ic(icon)} ${title}</h3><span class="sp"></span><button class="btn link sml" data-act="${act}">${ic(on?"edit":"plus")}${on?"Edit":"Schedule"}</button></div>
   ${on?`<div class="svc-r">${body}</div>`:`<p class="mut" style="margin:0;text-align:center;font-size:14px">No ${title} Scheduled</p>`}</div>`;
const line=(...a)=>{const t=a.filter(Boolean).join(" · ");return t?`<p class="m">${esc(t)}</p>`:""};
window.SX=Object.assign(window.SX||{},{
  surveyCard(){const s=extra("survey"),m=svMin(s.time);return card("cal","Survey","sxsurveyform",s.date,
    `<div class="t"><span>${esc(s.kind||"Survey")}</span>${s.done?'<span class="sx-good">Done</span>':'<a href="#" data-act="sxsurveydone">Mark done</a>'}</div>${line(fdate(s.date),m<0?"":t12(m))}${line(s.by)}${line(s.note)}`)},
  boxCard(){const b=extra("box_delivery");return card("box","Box Delivery","sxboxform",b.date,
    `<p>${esc(boxText(b))} (free)</p>${line(fdate(b.date),b.win)}${line(b.by)}${line(b.note)}`)}});
})();
