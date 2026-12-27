/* Charts (#charts, Dec 27, 2026), the dashboard of HubSpot and Pipedrive: the ready reports and the saved own reports of the office side by side as small charts.
   One date picker for all, a click on a chart opens the full report, each chart can be hidden on this computer. Office logins only.
   Reads RPC crm_reports_own through the parts that ownreports.js shares in window.crmOwn; saves nothing in the database. */
(function(){
"use strict";
const W=window.crmOwn;if(typeof VIEWS==="undefined"||typeof ACT==="undefined"||!W)return;
const E=s=>esc(s==null?"":String(s)),here=()=>(location.hash||"").slice(1)==="charts";
const get=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(_){return d}},put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}};
const PER=[["","As in each report"],["30","Last 30 days"],["90","Last 90 days"],["365","Last 12 months"],["year","This year"],["last","Last year"]];
const S={per:"",L:null,run:0};
/* a small chart has one grouping, so the names of two ready reports get shorter */
const NAME={"Why we lose, by source":"Why we lose","Booked money by month and salesperson":"Booked money by month"};
/* [key, name, spec] */
const all=()=>[...((S.L&&S.L.saved)||[]).map(x=>[x.id,x.name,x.spec]),...W.IDEAS.map((x,i)=>["idea"+i,NAME[x[0]]||x[0],x[1]])];
const hidden=()=>get("crm_charts_off",[]);
/* the same report with one grouping, which is what fits in a small chart */
function spec(sp){const s={...W.START,...sp,d2:""};if(S.per){s.per=S.per}const r=s.per==="own"?[s.from,s.to]:W.per(s.per)||["",""];return {...s,basis:s.per==="next"?"moved":s.basis,from:r[0]||"",to:r[1]||""}}
const perName=s=>s.per==="own"?`${sdate(s.from)} to ${sdate(s.to)}`:(W.PER.find(p=>p[0]===s.per)||["",""])[1];
function chart(s,d){const f=W.NUM[s.num][1],T=W.TIME.test(s.d1);let R=W.sortK(s.d1,d.rows.slice(),f).filter(r=>f(r)!=null);
  /* an average or a share of one or two jobs says nothing */
  const jobs=/^(avgjob|midjob)$/.test(s.num),ratio=jobs||/^(rate|avgest|midest|per)$/.test(s.num);if(ratio&&!T)R=R.filter(r=>jobs?r.won>=5:r.n>=10);
  if(!R.length||!R.some(r=>f(r)>0))return '<p class="mut ch-0">Nothing to show for these dates.</p>';
  const mx=Math.max(...R.map(r=>f(r)));
  if(T){const V=s.d1==="rhour"?R:R.slice(-14),many=V.length>12;
    return `<div class="ch-c">${V.map((r,i)=>{const v=f(r),n=W.lab(s.d1,r.a);return `<div title="${E(n)}: ${E(W.show(s.num,v))}, ${r.n} leads">${V.length<=7?`<b>${E(W.show(s.num,v))}</b>`:""}<i style="height:${v>0?Math.max(2,v/mx*110):0}px"></i><small>${many&&i%3?"&nbsp;":E(short(s.d1,n))}</small></div>`}).join("")}</div><p class="ch-m">Highest: ${E(W.show(s.num,mx))}, ${E(W.lab(s.d1,R.find(r=>f(r)===mx).a))}</p>`}
  return `<div class="ch-b">${R.slice(0,7).map(r=>{const v=f(r),n=W.lab(s.d1,r.a);return `<div title="${E(n)}: ${E(W.show(s.num,v))}, ${r.n} leads, ${r.won} booked"><span>${E(n)}</span><em><i style="width:${v>0?Math.max(1,v/mx*100):0}%"></i></em><b>${E(W.show(s.num,v))}</b></div>`}).join("")}</div>${R.length>7||ratio?`<p class="ch-m">${[R.length>7?`${R.length-7} more in the report`:"",ratio?jobs?"Only groups with 5 booked jobs or more":"Only groups with 10 leads or more":""].filter(Boolean).join(". ")}</p>`:""}`}
const short=(k,n)=>k==="rmonth"||k==="mmonth"?String(n).replace(/ \d{4}$/,""):k==="rweek"?String(n).replace(/^Week of /,"").replace(/\/\d{4}$/,""):k==="rday"||k==="mday"?String(n).slice(0,3):String(n);
function draw(){const off=hidden(),A=all(),V=A.filter(x=>!off.includes(x[0]));
  $("#ch_g").innerHTML=V.map(x=>`<section class="card ch-t" data-k="${E(x[0])}"><div class="ch-h"><button class="lnk" data-act="chopen" data-k="${E(x[0])}" title="Open the full report">${E(x[1])}</button><button class="ch-x" data-act="chhide" data-k="${E(x[0])}" title="Hide on this computer" aria-label="Hide ${E(x[1])}">×</button></div><div class="mut sml">${E(W.NUM[(x[2].num)||W.START.num][0])}, ${E(perName(spec(x[2])))}</div><div class="ch-d"><p class="mut ch-0">Loading…</p></div></section>`).join("")||'<div class="card mut">All charts are hidden.</div>';
  $("#ch_o").innerHTML=off.filter(k=>A.some(a=>a[0]===k)).length?`<button class="btn sm" data-act="chall">Show the hidden charts</button>`:"";
  load(V)}
async function load(V){const n=++S.run,Qs=V.slice();
  const work=async()=>{for(let x;(x=Qs.shift());){if(n!==S.run)return;const s=spec(x[2]);let h;try{h=chart(s,await W.Q({action:"run",spec:s}))}catch(e){h='<p class="mut ch-0">This chart could not load.</p>'}
    if(n!==S.run||!here())return;const el=[...document.querySelectorAll(".ch-t")].find(t=>t.dataset.k===x[0]);if(el)el.querySelector(".ch-d").innerHTML=h}};
  await Promise.all([work(),work(),work()])}
VIEWS.charts=async()=>{const v=$("#view");if(!W.office()){v.innerHTML=ph("Reporting","Charts")+"<p>Your role does not have access to this page.</p>";return}
  v.innerHTML=ph("Reporting","Charts",'<a class="btn" href="#insights">All reports</a> <a class="btn" href="#ownreports">New chart</a>')+`<div class="ch-f"><label>Dates <select data-chg="chper">${PER.map(p=>`<option value="${p[0]}" ${p[0]===S.per?"selected":""}>${p[1]}</option>`).join("")}</select></label><span id="ch_o"></span><span class="mut sml">Reports saved under Own reports show here for the whole office.</span></div><div class="ch-g" id="ch_g"></div>`;
  try{S.L=await W.Q({action:"list"})}catch(e){S.L=S.L||{saved:[]};fail(e)}if(here())draw()};
CHG.chper=el=>{S.per=el.value;draw()};
Object.assign(ACT,{chopen:el=>{const x=all().find(y=>y[0]===el.dataset.k);if(!x)return;W.open(/^idea\d+$/.test(x[0])?null:x[0],x[1],S.per?{...x[2],per:S.per}:x[2]);go("ownreports")},
  chhide:el=>{put("crm_charts_off",[...new Set([...hidden(),el.dataset.k])]);draw();toast("Hidden on this computer")},chall:()=>{put("crm_charts_off",[]);draw()}});
const st=document.createElement("style");
st.textContent=`.ch-f{display:flex;gap:10px 18px;align-items:center;flex-wrap:wrap;margin:0 0 14px}#view .ch-f label{display:flex;flex-direction:row;gap:8px;align-items:center}.ch-f select{width:auto}.ch-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,390px),1fr));gap:14px}#view .ch-g .card{margin:0;min-width:0}.ch-h{display:flex;gap:8px;align-items:flex-start}.ch-h .lnk{flex:1;text-align:left;font-size:16px;font-weight:600;color:var(--text);background:none;border:0;padding:0;cursor:pointer}.ch-h .lnk:hover{text-decoration:underline}.ch-x{background:none;border:0;color:var(--muted);font-size:20px;line-height:1;cursor:pointer;padding:0 4px;min-width:28px;min-height:28px}
.ch-d{margin-top:12px;min-height:150px}.ch-0{padding:50px 0;text-align:center;margin:0}.ch-b>div{display:grid;grid-template-columns:minmax(0,38%) 1fr auto;gap:10px;align-items:center;font-size:13px;padding:3px 0}.ch-b span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ch-b em{display:block;font-style:normal}.ch-b i{display:block;height:12px;background:#2a78d6;border-radius:0 4px 4px 0}.ch-b b{font-weight:500;font-variant-numeric:tabular-nums}.ch-b>div:hover i,.ch-c>div:hover i{opacity:.75}
.ch-c{display:flex;gap:2px;align-items:flex-end}.ch-c>div{flex:1;min-width:0;height:148px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center}.ch-c i{display:block;width:min(76%,30px);background:#2a78d6;border-radius:4px 4px 0 0}.ch-c b{font-size:12px;font-weight:500;margin-bottom:3px}.ch-c small{font-size:11px;color:var(--muted);margin-top:5px;white-space:nowrap}.ch-m{font-size:12px;color:var(--muted);margin:8px 0 0}`;
document.head.appendChild(st);
})();
