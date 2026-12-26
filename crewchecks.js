/* Crew background checks (Dec 26, 2026), like Smart Moving's background check tracking.
   One table with everyone on the crew: status, last check, next check and what is due. It edits the same fields as
   Settings, Crew Members (saved in crm_settings "smx:crew-members" through window.crmCrewChecks in smset.js).
   Admins only. The Morning Briefing counts what is due. No check is ordered and nobody is messaged. Loaded after briefing.js. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof VIEWS==="undefined")return;
const E=s=>esc(s==null?"":String(s)),adm=()=>!!(BOOT&&BOOT.me&&BOOT.me.role==="admin"),here=()=>(location.hash||"").slice(1)==="crewchecks";
const STS=["Pending","Cleared","Flagged","Rejected","Expired"];let L=null;
const two=n=>String(n).padStart(2,"0"),iso=d=>d.getFullYear()+"-"+two(d.getMonth()+1)+"-"+two(d.getDate());
const plusDays=(s,n)=>{const d=new Date(s+"T12:00:00");d.setDate(d.getDate()+n);return iso(d)};
const plusMonths=(s,n)=>{const d=new Date(s+"T12:00:00"),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return iso(d)};
/* "Remind me automatically" on the crew member's page gives an interval instead of a date */
const next=c=>c.auto&&c.last&&+c.count>0?plusMonths(c.last,+c.count*(/year/i.test(c.unit||"")?12:1)):c.next||"";
/* [color, words, needs attention] */
function state(c,today){const n=next(c);
  if(["Flagged","Rejected","Expired"].includes(c.status))return ["bad",c.status,2];
  if(!c.status)return ["","No check on file",0];
  if(n&&n<today)return ["bad","Check overdue",2];
  if(n&&n<=plusDays(today,30))return ["warn","Check due soon",1];
  return [c.status==="Pending"?"warn":"ok",c.status,0]}
window.crmCrewChecksDue=async()=>{if(!adm()||!window.crmCrewChecks)return [];const t=BOOT.today;return (await window.crmCrewChecks.list()).map(c=>({name:c.name,s:state(c,t),n:next(c)})).filter(x=>x.s[2]>0)};
const day=s=>s?sdate(s):"--";
VIEWS.crewchecks=async()=>{if(!BOOT)await reboot();$$("#rail a").forEach(a=>a.classList.toggle("on",a.dataset.r==="settings"));
  if(!adm()){$("#view").innerHTML=ph("","Background Checks")+'<p class="mut">Only an admin can see background checks.</p>';return}
  L=await window.crmCrewChecks.list();if(here())draw()};
function draw(){const t=BOOT.today,R=L.map(c=>({c,s:state(c,t),n:next(c)})).sort((a,b)=>b.s[2]-a.s[2]||a.c.name.localeCompare(b.c.name)),due=R.filter(x=>x.s[2]).length,none=R.filter(x=>!x.c.status).length;
  $("#view").innerHTML=ph("","Background Checks")+`<div class="cl ca"><div class="cl-k"><div class="cl-card"><small>Crew</small><b>${R.length}</b></div><div class="cl-card"><small>Cleared</small><b>${R.filter(x=>x.s[1]==="Cleared").length}</b></div><div class="cl-card"><small>Needs attention</small><b style="${due?"color:var(--bad)":""}">${due}</b><span>Overdue, due in 30 days, or flagged</span></div><div class="cl-card"><small>No check on file</small><b>${none}</b></div></div>
   <div class="cl-card"><div style="overflow-x:auto"><table class="tight" style="width:100%"><thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Provider</th><th>Last check</th><th>Next check</th><th></th></tr></thead><tbody>${R.map(({c,s,n})=>`<tr><td>${E(c.name)}</td><td>${E(c.role)}</td><td style="color:var(--${s[0]==="bad"?"bad":s[0]?"text":"muted"})">${E(s[1])}</td><td>${E(c.provider)}</td><td>${E(day(c.last))}</td><td>${E(day(n))}</td><td><button class="cl-l" data-act="ccedit" data-id="${E(c.id)}">${c.status?"Edit":"Add"}</button></td></tr>`).join("")||'<tr><td colspan="7" class="mut">No active crew members.</td></tr>'}</tbody></table></div>
   <p class="mut sml" style="margin:12px 0 0">These are records only. The CRM does not order a check and does not message anyone.</p></div></div>`}
Object.assign(ACT,{
  ccopen:()=>go("crewchecks"),
  ccedit:el=>{const c=L.find(x=>x.id===el.dataset.id);if(!c)return;const f=(l,id,v,t)=>`<label>${l}<input id="${id}" type="${t||"text"}" value="${E(v)}"></label>`;
    modal(`<h2>${E(c.name)}</h2><div class="grid"><label>Status<select id="cc_st"><option value="">No check on file</option>${STS.map(s=>`<option ${s===c.status?"selected":""}>${s}</option>`).join("")}</select></label>${f("Provider","cc_pr",c.provider)}${f("Last check","cc_la",c.last,"date")}${f("Next check","cc_ne",next(c),"date")}<label class="w2">Notes<textarea id="cc_no" rows="3">${E(c.notes)}</textarea></label></div>
     <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ccsave" data-id="${E(c.id)}">Save</button></div>`)},
  ccsave:async el=>{const c=L.find(x=>x.id===el.dataset.id),v=i=>$("#"+i).value.trim(),n=v("cc_ne"),la=v("cc_la");if(n&&la&&n<la)return toast("The next check is before the last one",true);
    /* a date typed by hand replaces the automatic interval; untouched, the interval keeps working */
    const auto=c.auto&&n===next(c);el.disabled=true;
    try{await window.crmCrewChecks.save(c.id,{status:v("cc_st"),provider:v("cc_pr"),last:la,next:n,notes:v("cc_no"),auto});closeModal();toast("Saved");L=await window.crmCrewChecks.list();if(here())draw()}catch(e){el.disabled=false;fail(e)}}
});
})();
