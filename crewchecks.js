/* Crew background checks (Dec 26, 2026), like Smart Moving's background check tracking.
   One table with everyone on the crew: status, last check, next check and what is due. It edits the same fields as
   Settings, Crew Members (saved in crm_settings "smx:crew-members" through window.crmCrewChecks in smset.js).
   Admins only. The Morning Briefing counts what is due. Loaded after briefing.js.
   Checkr (Edge Function checkr): with a key saved under Settings, Integrations, finished checks fill in the table by themselves.
   Ordering a check costs money and Checkr emails the person, so it is off until an admin turns it on, and every order is confirmed.
   Cleared Movers has no way to connect, so its results are typed in; the page links to its website. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof VIEWS==="undefined")return;
const E=s=>esc(s==null?"":String(s)),adm=()=>!!(BOOT&&BOOT.me&&BOOT.me.role==="admin"),here=()=>(location.hash||"").slice(1)==="crewchecks";
const STS=["Pending","Cleared","Flagged","Rejected","Expired"];let L=null,K=null,KE="";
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
  L=await window.crmCrewChecks.list();if(here())draw();await pull()};
async function ck(q,body){if(typeof SESS!=="undefined"&&SESS&&SESS.expires_at-Date.now()<60000)await refreshSess();
  const r=await fetch(CFG.url+"/functions/v1/checkr?do="+q,{method:"POST",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/json"},body:JSON.stringify(body||{})}),j=await r.json().catch(()=>({}));
  if(!r.ok||j.error&&!("order_on" in j))throw new Error(j.error||"Checkr did not answer. Try again in a minute.");return j}
const open1=c=>["ordering","invited","running"].includes(c.state),WORD={ordering:"Being ordered",invited:"Waiting for the person",running:"Running",complete:"Finished",expired:"Link expired",canceled:"Canceled",failed:"Not ordered"};
/* one year after a clear check, unless the person has their own interval */
const RES=r=>r==="clear"?"Cleared":"Flagged";
async function fold(done){for(const d of done||[]){const c=L.find(x=>x.id===d.crew_id);if(c)await window.crmCrewChecks.save(c.id,{status:RES(d.result),provider:"Checkr",last:d.date,next:c.auto&&+c.count>0?c.next:plusMonths(d.date,12),notes:c.notes,auto:c.auto})}
  if((done||[]).length)L=await window.crmCrewChecks.list()}
async function pull(){try{const k=await ck("state");if(!k.checks)throw new Error("Checkr did not answer. Try again in a minute.");K=k;KE="";if(K.ok&&K.checks.some(open1)){const r=await ck("refresh");K.checks=r.checks;await fold(r.done)}}catch(e){K=null;KE=e.message||String(e)}if(here())draw()}
function provider(){const con=K&&K.key&&K.ok;
  const st=!K?KE?E(KE):"Checking the connection…":!K.key?"Not connected yet. Create a Secret key in Checkr, then add it in the CRM with the name Checkr.":!K.ok?E(K.error):(K.test?"Connected with a test key, so no real checks are run.":"Connected.");
  return `<div class="cl-card"><h3>Checkr <span class="sp"></span>${con?"":`<button class="btn" data-act="cckey">Add the key</button>`}</h3><p style="margin:0">${st}</p>
   ${con?`<label style="display:flex;flex-direction:row;align-items:flex-start;gap:12px;margin-top:12px"><input type="checkbox" style="width:18px;height:18px;flex:none;margin-top:3px" data-chg="ccsw" ${K.order_on?"checked":""}><span><b>Let admins order checks</b><br><span class="mut sml">Checkr charges your card for each check and emails the person a link to fill in. You confirm every order.</span></span></label>`:""}
   ${K&&K.checks.length?`<div style="overflow-x:auto;margin-top:12px"><table class="tight" style="width:100%"><thead><tr><th>Name</th><th>State</th><th>Result</th><th>Ordered</th><th></th></tr></thead><tbody>${K.checks.map(c=>`<tr><td>${E(c.crew_name)}</td><td>${E(WORD[c.state]||c.state)}</td><td>${E(c.result?c.result==="clear"?"Clear":"Needs review in Checkr":"")}</td><td>${E(day(String(c.ordered_at).slice(0,10)))} ${E(c.ordered_by||"")}</td><td>${c.state==="invited"&&c.invite_url?`<button class="cl-l" data-act="cccopy" data-u="${E(c.invite_url)}">Copy link</button>`:""}</td></tr>`).join("")}</tbody></table></div>`:""}
   <p class="mut sml" style="margin:12px 0 0">If you use Cleared Movers instead, order there and type the result in the table above. <a href="https://app.clearedmovers.com/login" target="_blank" rel="noopener">Open Cleared Movers</a></p></div>`}
function draw(){const t=BOOT.today,R=L.map(c=>({c,s:state(c,t),n:next(c)})).sort((a,b)=>b.s[2]-a.s[2]||a.c.name.localeCompare(b.c.name)),due=R.filter(x=>x.s[2]).length,none=R.filter(x=>!x.c.status).length;
  $("#view").innerHTML=ph("","Background Checks")+`<div class="cl ca"><div class="cl-k"><div class="cl-card"><small>Crew</small><b>${R.length}</b></div><div class="cl-card"><small>Cleared</small><b>${R.filter(x=>x.s[1]==="Cleared").length}</b></div><div class="cl-card"><small>Needs attention</small><b style="${due?"color:var(--bad)":""}">${due}</b><span>Overdue, due in 30 days, or flagged</span></div><div class="cl-card"><small>No check on file</small><b>${none}</b></div></div>
   <div class="cl-card"><div style="overflow-x:auto"><table class="tight" style="width:100%"><thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Provider</th><th>Last check</th><th>Next check</th><th></th></tr></thead><tbody>${R.map(({c,s,n})=>`<tr><td>${E(c.name)}</td><td>${E(c.role)}</td><td style="color:var(--${s[0]==="bad"?"bad":s[0]?"text":"muted"})">${E(s[1])}</td><td>${E(c.provider)}</td><td>${E(day(c.last))}</td><td>${E(day(n))}</td><td><button class="cl-l" data-act="ccedit" data-id="${E(c.id)}">${c.status?"Edit":"Add"}</button>${K&&K.ok&&K.order_on&&!K.checks.some(x=>x.crew_id===c.id&&open1(x))?` <button class="cl-l" data-act="ccorder" data-id="${E(c.id)}">Order</button>`:""}</td></tr>`).join("")||'<tr><td colspan="7" class="mut">No active crew members.</td></tr>'}</tbody></table></div>
   <p class="mut sml" style="margin:12px 0 0">A finished Checkr check fills in its own row. Follow the hiring rules in your state before you act on a flagged check.</p></div>${provider()}</div>`}
const US="AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
Object.assign(CHG,{ccsw:async el=>{const on=el.checked;try{K.order_on=(await ck("switch",{on})).order_on;toast(on?"Ordering is on":"Ordering is off")}catch(e){fail(e)}if(here())draw()}});
Object.assign(ACT,{
  ccopen:()=>go("crewchecks"),
  cckey:()=>{ST.sxr="integrations";go("settings")},
  cccopy:async el=>{try{await navigator.clipboard.writeText(el.dataset.u);toast("Link copied")}catch(_){modal(`<h2>Link for the check</h2><input readonly value="${E(el.dataset.u)}" style="width:100%">`)}},
  ccorder:el=>{const c=L.find(x=>x.id===el.dataset.id);if(!c)return;const w=c.name.trim().split(/\s+/),f=(l,id,v,t)=>`<label>${l}<input id="${id}" type="${t||"text"}" value="${E(v)}"></label>`;
    modal(`<h2>Order a check for ${E(c.name)}</h2><div class="grid">${f("First name","co_f",w[0])}${f("Last name","co_l",w.slice(1).join(" "))}${f("Email","co_e","","email")}<label>State where they work<select id="co_s">${US.map(s=>`<option ${s==="CA"?"selected":""}>${s}</option>`).join("")}</select></label><label class="w2">Package<select id="co_p">${K.packages.map(p=>`<option value="${E(p.slug)}">${E(p.name)}${p.price!=null?" · "+money(p.price):""}</option>`).join("")}</select></label></div>
     <p class="mut sml">Checkr emails this person a link, asks for their consent, and charges your Checkr account. Court fees can be added.</p>
     <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ccordergo" data-id="${E(c.id)}">Order and pay</button></div>`)},
  ccordergo:async el=>{const v=i=>$("#"+i).value.trim(),id=el.dataset.id;el.disabled=true;try{const r=await ck("order",{crew_id:id,first:v("co_f"),last:v("co_l"),email:v("co_e"),state:v("co_s"),package:v("co_p")});K.checks=r.checks;closeModal();toast("Check ordered");
      const c=L.find(x=>x.id===id);if(c){await window.crmCrewChecks.save(id,{...c,status:"Pending",provider:"Checkr"});L=await window.crmCrewChecks.list()}if(here())draw()}catch(e){el.disabled=false;fail(e)}},
  ccedit:el=>{const c=L.find(x=>x.id===el.dataset.id);if(!c)return;const f=(l,id,v,t)=>`<label>${l}<input id="${id}" type="${t||"text"}" value="${E(v)}"></label>`;
    modal(`<h2>${E(c.name)}</h2><div class="grid"><label>Status<select id="cc_st"><option value="">No check on file</option>${STS.map(s=>`<option ${s===c.status?"selected":""}>${s}</option>`).join("")}</select></label>${f("Provider","cc_pr",c.provider)}${f("Last check","cc_la",c.last,"date")}${f("Next check","cc_ne",next(c),"date")}<label class="w2">Notes<textarea id="cc_no" rows="3">${E(c.notes)}</textarea></label></div>
     <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="chksave" data-id="${E(c.id)}">Save</button></div>`)},
  chksave:async el=>{const c=L.find(x=>x.id===el.dataset.id),v=i=>$("#"+i).value.trim(),n=v("cc_ne"),la=v("cc_la");if(n&&la&&n<la)return toast("The next check is before the last one",true);
    /* a date typed by hand replaces the automatic interval; untouched, the interval keeps working */
    const auto=c.auto&&n===next(c);el.disabled=true;
    try{await window.crmCrewChecks.save(c.id,{status:v("cc_st"),provider:v("cc_pr"),last:la,next:n,notes:v("cc_no"),auto});closeModal();toast("Saved");L=await window.crmCrewChecks.list();if(here())draw()}catch(e){el.disabled=false;fail(e)}}
});
})();
