/* Marketing > Mailchimp (Dec 26, 2026): the CRM's connection to Mailchimp. Shows the list, the automatic series and the last emails,
   copied each morning by Edge Function mc-sync, and holds two switches that are off until an admin turns them on: adding people from
   the Email lists page, and sending each customer's job status as a tag. Nothing on this page sends an email. RPC crm_mailchimp_api. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof VIEWS==="undefined")return;
const E=s=>esc(s==null?"":String(s)),N=n=>Number(n||0).toLocaleString(),here=()=>(location.hash||"").slice(1)==="mailchimp";
const when=s=>s?new Date(s).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZone:"America/Los_Angeles"}):"";
const pct=(v,k)=>v==null?"":(k*v).toFixed(1)+"%";
let D=null;
window.mcSync=async(q,body)=>{if(typeof SESS!=="undefined"&&SESS&&SESS.expires_at-Date.now()<60000)await refreshSess();
  const r=await fetch(CFG.url+"/functions/v1/mc-sync?"+q,{method:"POST",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/json"},body:JSON.stringify(body||{})}),j=await r.json().catch(()=>({}));
  if(!r.ok||j.error)throw new Error(j.error||"Mailchimp did not answer. Try again in a minute.");return j};
const css=document.createElement("style");css.textContent=`.mc-sw{display:flex;flex-direction:row;gap:14px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--line)}.mc-sw:first-of-type{border-top:0}.mc-sw input{width:18px;height:18px;margin:3px 0 0;flex:none}.mc-sw p{margin:3px 0 0;color:var(--muted);font-size:14px}`;document.head.appendChild(css);
VIEWS.mailchimp=async()=>{if(!BOOT)await reboot();$$("#rail a").forEach(a=>a.classList.toggle("on",a.dataset.r==="marketing"));
  if(BOOT.me.role!=="admin"){$("#view").innerHTML=ph("","Mailchimp")+'<p class="mut">Only an admin can open the Mailchimp page.</p>';return}
  try{D=await restCall("crm_mailchimp_api",{action:"get",p:{}},true)}
  catch(e){if(!/could not find|does not exist|PGRST202/i.test(String(e&&e.message||e)))throw e;
    if(here())$("#view").innerHTML=ph("","Mailchimp",'<button class="btn" data-act="mclists">Email lists</button>')+'<div class="cl ca"><div class="cl-card"><h3>Almost ready</h3><p style="margin:0">This page opens as soon as its database update is in. Email lists work already.</p></div></div>';return}
  if(here())draw()};
const live=s=>/^(sending|live|on|active|started)$/i.test(s||"");
function draw(){const s=D.stats||{},plan=s.plan||2500,have=(s.subscribed||0)+(s.unsubscribed||0),room=plan-have,J=(D.journeys||[]).slice().sort((a,b)=>live(b.status)-live(a.status)||String(a.name).localeCompare(String(b.name)));
  const sw=(k,on,t,d)=>`<label class="mc-sw"><input type="checkbox" data-chg="mcsw" data-k="${k}" ${on?"checked":""}><span><b>${t}</b><p>${d}</p></span></label>`;
  $("#view").innerHTML=ph("","Mailchimp",`<button class="btn" data-act="mclists">Email lists</button><button class="btn pri" data-act="mccopy">Copy now</button>`)+`<div class="cl ca">
   ${D.error?`<div class="cl-card" style="border-color:var(--bad)">The last copy from Mailchimp did not work. ${E(D.error)}</div>`:""}
   ${D.copied_at?`<div class="cl-k"><div class="cl-card"><small>Subscribed</small><b>${N(s.subscribed)}</b></div><div class="cl-card"><small>Unsubscribed</small><b>${N(s.unsubscribed)}</b><span>${N(s.cleaned)} more bounced</span></div><div class="cl-card"><small>Room on your plan</small><b style="${room<20?"color:var(--bad)":""}">${N(room)}</b><span>of ${N(plan)} contacts</span></div><div class="cl-card"><small>Average opens</small><b>${pct(s.open_rate,1)||"--"}</b><span>${pct(s.click_rate,1)||"--"} click</span></div></div>`:'<div class="cl-card">Nothing copied yet. Press Copy now.</div>'}
   <div class="cl-card"><h3>Switches</h3>
    ${sw("add",D.add_on,"Let admins add people from Email lists","Puts an Add to Mailchimp button on the Email lists page. Only people Mailchimp has never seen can be added, and only while there is room on your plan. They get the tag CRM_ADDED. An automatic series in Mailchimp that starts for every new contact would email them.")}
    ${sw("push",D.push_on,"Send job status to Mailchimp","Tags each customer when their job changes, with the same tags Smart Moving uses (SM_LEAD, SM_BOOKED, SM_COMPLETED and so on). These tags start your automatic emails. Keep this off while Smart Moving still sends them, and turn it on the day you leave Smart Moving.")}</div>
   ${J.length?`<div class="cl-card"><h3>Automatic series <span class="n">${J.length}</span></h3><div style="overflow-x:auto"><table class="tight" style="width:100%"><thead><tr><th>Name</th><th>Status</th><th style="text-align:right">Started</th><th style="text-align:right">In progress</th><th style="text-align:right">Finished</th></tr></thead><tbody>${J.map(j=>`<tr><td>${E(j.name)}</td><td>${live(j.status)?"On":E(j.status||"")}</td>${[j.started,j.active,j.done].map(v=>`<td style="text-align:right">${v==null?"":N(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`:""}
   ${(D.emails||[]).length?`<div class="cl-card"><h3>Last emails sent</h3><div style="overflow-x:auto"><table class="tight" style="width:100%"><thead><tr><th>Sent</th><th>Subject</th><th style="text-align:right">People</th><th style="text-align:right">Opened</th><th style="text-align:right">Clicked</th></tr></thead><tbody>${D.emails.map(e=>`<tr><td class="nw">${E(when(e.at))}</td><td>${E(e.subject||e.title)}</td><td style="text-align:right">${N(e.sent)}</td><td style="text-align:right">${pct(e.open_rate,100)}</td><td style="text-align:right">${pct(e.click_rate,100)}</td></tr>`).join("")}</tbody></table></div></div>`:""}
   ${(D.log||[]).length?`<div class="cl-card"><h3>What the CRM did</h3>${D.log.map(l=>`<div class="sml" style="padding:4px 0"><span class="mut">${E(when(l.at))}</span> ${E(l.by_name)}: ${E({copy:`copied ${N(l.n)} contacts from Mailchimp`,add:`added ${N(l.n)} people`,push:`updated the status of ${N(l.n)} people`,switch:`switched ${/^add/.test(l.detail)?"adding people":"job status"} ${/on$/.test(l.detail)?"on":"off"}`}[l.kind]||l.kind)}</div>`).join("")}</div>`:""}
   <p class="mut sml">${D.copied_at?`Copied ${E(when(D.copied_at))}. `:""}The CRM copies Mailchimp every morning. Campaigns are written and sent in Mailchimp.${D.archived?` ${N(D.archived)} older contacts are archived there, which keeps your plan at ${N(plan)}.`:""}</p></div>`}
Object.assign(CHG,{mcsw:async el=>{const on=el.checked,k=el.dataset.k;el.checked=!on;
  if(!on||k==="add")return flip(k,on);
  modal(`<h2>Send job status to Mailchimp?</h2><p>From now on, every status change in the CRM tags that customer in Mailchimp, and those tags start your automatic emails. If Smart Moving is still connected to Mailchimp, turn it off there first, or customers can get the same email twice.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="mcon">Turn it on</button></div>`)}});
async function flip(k,on){try{D=await restCall("crm_mailchimp_api",{action:"switch",p:{key:k,on}},true);toast(on?"Turned on":"Turned off")}catch(e){fail(e)}if(here())draw()}
Object.assign(ACT,{mclists:()=>go("audience"),mcopen:()=>go("mailchimp"),mcon:()=>{closeModal();return flip("push",true)},
  mccopy:async el=>{el.disabled=true;el.textContent="Copying…";try{const r=await window.mcSync("do=copy&mode="+(D&&D.copied_at?"light":"full"));toast(`Copied ${N(r.n)} contacts from Mailchimp`)}catch(e){fail(e)}if(here())await VIEWS.mailchimp()}});
})();
