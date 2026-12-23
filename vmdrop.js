/* ============ Voicemail Drop (owned by the "Insights" chat).
   Settings > Sales > Voicemail Drop: one script for all leads, a voice (ElevenLabs) per salesperson, a test player.
   Lead page: a "Voicemail" button next to the RingCentral call buttons makes this lead's voicemail in the salesperson's voice.
   Data: RPC crm_vmdrop(action,p) (settings, filled-in script, log), Edge Function "vmdrop" (ElevenLabs voices, clone, text to speech).
   Leaving it in the customer's voicemail through RingCentral is the next step (needs a RingCentral app key). ============ */
(()=>{
"use strict";
if(typeof ACT==="undefined")return;
const V={d:null,voices:null,plan:null,err:"",busy:false};
async function fx(body){
  if(typeof SESS!=="undefined"&&SESS&&SESS.expires_at-Date.now()<60000&&typeof refreshSess==="function")await refreshSess();
  const r=await fetch(CFG.url+"/functions/v1/vmdrop",{method:"POST",headers:{apikey:CFG.key,"Content-Type":"application/json",Authorization:"Bearer "+((typeof SESS!=="undefined"&&SESS&&SESS.access_token)||CFG.key)},body:JSON.stringify(body)});
  const j=await r.json().catch(()=>null);if(!r.ok||!j||j.error)throw new Error((j&&j.error)||("Request failed ("+r.status+")"));return j}
const rpc=(action,p)=>restCall("crm_vmdrop",{action,p:p||{}},true);
const TAGS=["{first_name}","{rep}","{move_date}","{origin_city}","{dest_city}","{callback}"];

async function load(){V.d=await rpc("get");try{const x=await fx({action:"voices"});V.voices=x.voices||[];V.plan=x.plan;V.err=""}catch(e){V.voices=null;V.err=e.message}}
function voiceOpts(sel){const L=V.voices||[];const cl=L.filter(v=>v.category==="cloned"),pm=L.filter(v=>v.category!=="cloned");
  const o=v=>`<option value="${esc(v.id)}" ${v.id===sel?"selected":""}>${esc(v.name)}${v.labels&&v.labels.gender?" · "+esc(v.labels.gender):""}${v.labels&&v.labels.accent?" · "+esc(v.labels.accent):""}</option>`;
  return `<option value="">Choose a voice</option>${cl.length?`<optgroup label="Your voices (cloned)">${cl.map(o).join("")}</optgroup>`:""}${pm.length?`<optgroup label="Ready-made voices">${pm.map(o).join("")}</optgroup>`:""}`}
function page(){const d=V.d||{},reps=d.reps||{},ppl=(d.people||[]).filter(Boolean),adm=!!d.admin;
  const pl=V.plan?`<span class="mut sml">ElevenLabs plan: <b>${esc(V.plan.tier||"")}</b> · ${Number(V.plan.used||0).toLocaleString()} of ${Number(V.plan.limit||0).toLocaleString()} characters used this month (one voicemail is about 250)${V.plan.clone===false?" · this plan cannot copy a real person's voice":""}</span>`:"";
  return `<div class="sx-card" style="max-width:860px">
   <p style="margin-top:0">When a call goes to voicemail, the salesperson presses <b>Voicemail</b> on the lead page and the message below is made in their own voice, with this lead's name, move date and cities filled in.</p>
   ${V.err?`<div class="y3-info" style="border-color:#c8453a">⚠ ${esc(V.err)}</div>`:pl}
   <label class="sx-f" style="margin-top:10px">Voicemail script (all salespeople)<textarea id="vm_script" rows="5" ${adm?"":"disabled"} style="width:100%">${esc(d.script||"")}</textarea></label>
   <p class="mut sml" style="margin:4px 0 10px">Fills in by itself: ${TAGS.map(t=>`<code>${t}</code>`).join(" ")}. Keep it under 30 seconds (about 75 words). Don't put prices in it.</p>
   <label class="sx-f" style="max-width:260px">Callback number<input id="vm_cb" value="${esc(d.callback||"")}" ${adm?"":"disabled"}></label>
   <h3 style="margin:18px 0 6px">Salespeople and their voices</h3>
   <table class="sx-t"><thead><tr><th>SALESPERSON</th><th>NAME SAID IN THE MESSAGE</th><th>VOICE</th><th></th></tr></thead><tbody>
   ${ppl.map(n=>{const r=reps[n]||{};return `<tr data-rep="${esc(n)}"><td><b>${esc(n)}</b></td><td><input class="vm_say" value="${esc(r.say_name||"")}" placeholder="e.g. Emmanuel" ${adm?"":"disabled"} style="width:150px"></td>
     <td><select class="vm_voice" ${adm?"":"disabled"} style="min-width:230px">${V.voices?voiceOpts(r.voice_id||""):`<option value="${esc(r.voice_id||"")}">${r.voice_id?"Saved voice":"Add the ElevenLabs key first"}</option>`}</select></td>
     <td class="nw"><button class="btn sm" data-act="vmtest" data-rep="${esc(n)}">Play a test</button></td></tr>`}).join("")}
   </tbody></table>
   ${adm?`<div style="text-align:right;margin-top:10px"><button class="btn sx-save" data-act="vmsave">Save</button></div>`:""}
   <div id="vm_player" style="margin-top:10px"></div>
   ${adm?`<h3 style="margin:22px 0 6px">Copy a salesperson's voice</h3>
   <p class="mut sml" style="margin-top:0">Upload 1 to 3 minutes of the salesperson talking alone (no customer, no music), for example a voice memo recorded on his phone. Only copy a person's voice with his OK.</p>
   <div style="display:grid;grid-template-columns:1fr 1.4fr auto;gap:10px;align-items:end"><label class="sx-f">Voice name<input id="vm_cname" placeholder="e.g. Emmanuel"></label><label class="sx-f">Recordings (mp3, m4a, wav)<input id="vm_cfiles" type="file" accept="audio/*" multiple></label><button class="btn" data-act="vmclone">Copy voice</button></div>
   <label class="sx-chk" style="margin-top:8px"><input type="checkbox" id="vm_cok"> The salesperson agreed to have his voice copied for company voicemails</label>`:""}
   ${(d.recent||[]).length?`<h3 style="margin:22px 0 6px">Last voicemails made</h3><table class="sx-t"><tbody>${d.recent.map(x=>`<tr><td class="nw">${esc(new Date(x.created_at).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}))}</td><td>${esc(x.rep||"")}</td><td>${esc(x.status||"")}</td><td class="mut sml">${esc(x.text||"")}</td></tr>`).join("")}</tbody></table>`:""}
  </div>`}
window.VMD={render:async()=>{try{await load()}catch(e){return `<div class="sx-card"><p>${esc(e.message)}</p></div>`}return page()}};
function collect(){const reps={};document.querySelectorAll("tr[data-rep]").forEach(tr=>{const n=tr.dataset.rep,v=tr.querySelector(".vm_voice").value,s=tr.querySelector(".vm_say").value.trim();if(v||s)reps[n]={voice_id:v||null,say_name:s||null}});
  return {script:($("#vm_script")||{}).value,callback:($("#vm_cb")||{}).value,reps}}
const b64=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result));r.onerror=no;r.readAsDataURL(f)});
const player=(u,t)=>`<div class="sx-card" style="padding:10px"><audio controls autoplay src="${esc(u)}" style="width:100%"></audio><p class="mut sml" style="margin:6px 0 0;white-space:pre-wrap">${esc(t||"")}</p></div>`;
Object.assign(ACT,{
 vmsave:async el=>{el.disabled=true;try{await rpc("save",collect());toast("Voicemail drop saved");route()}catch(e){el.disabled=false;fail(e)}},
 vmtest:async el=>{const tr=el.closest("tr"),voice=tr&&tr.querySelector(".vm_voice").value;el.disabled=true;el.textContent="Making…";
   try{const d=V.d||{},say=(tr.querySelector(".vm_say").value||el.dataset.rep.split(" ")[0]).trim();
     const t=String(($("#vm_script")||{}).value||d.script||"").replace(/\{first_name\}/g,"Jennifer").replace(/\{rep\}/g,say).replace(/\{move_date\}/g,"December 28th").replace(/\{origin_city\}/g,"Chula Vista").replace(/\{dest_city\}/g,"Santee").replace(/\{callback\}/g,($("#vm_cb")||{}).value||d.callback||"");
     const x=await fx({action:"tts",rep:el.dataset.rep,voice_id:voice||undefined,text:t});$("#vm_player").innerHTML=player(x.url,x.text)}
   catch(e){fail(e)}el.disabled=false;el.textContent="Play a test"},
 vmclone:async el=>{const n=($("#vm_cname")||{}).value.trim(),fl=[...((($("#vm_cfiles")||{}).files)||[])];
   if(!n||!fl.length)return toast("Name the voice and pick at least one recording",true);if(!($("#vm_cok")||{}).checked)return toast("Tick the box that the salesperson agreed",true);
   if(fl.reduce((a,f)=>a+f.size,0)>9e6)return toast("Recordings are too big together (keep under 9 MB)",true);
   el.disabled=true;el.textContent="Copying…";try{const files=await Promise.all(fl.slice(0,3).map(async f=>({name:f.name,type:f.type,b64:await b64(f)})));await fx({action:"clone",name:n,files});toast("Voice copied: "+n+". Pick it for the salesperson and press Save.");route()}catch(e){fail(e);el.disabled=false;el.textContent="Copy voice"}},
 vmlead:async el=>{const id=el.dataset.id;el.disabled=true;const t0=el.textContent;el.textContent="Making…";
   try{const sc=await rpc("script",{opp_id:id});const x=await fx({action:"tts",opp_id:id});V.cur={path:x.path,phone:sc.phone,opp_id:id};
     modal(`<h2>Voicemail for this lead</h2>${player(x.url,x.text)}<p class="mut sml">Call the customer from RingCentral. When you hear their voicemail beep, press <b>Drop voicemail</b>: the call is handed to the voicemail line, this message plays into their voicemail, and you can hang up and call the next lead.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="btn" data-act="closemodal">Close</button><button class="btn pri" data-act="vmdropgo">Drop voicemail</button></div>`)}
   catch(e){fail(e)}el.disabled=false;el.textContent=t0},
 vmdropgo:async el=>{const c=V.cur;if(!c)return;el.disabled=true;el.textContent="Dropping…";
   try{if(typeof SESS!=="undefined"&&SESS&&SESS.expires_at-Date.now()<60000&&typeof refreshSess==="function")await refreshSess();
     const r=await fetch(CFG.url+"/functions/v1/vmrc",{method:"POST",headers:{apikey:CFG.key,"Content-Type":"application/json",Authorization:"Bearer "+SESS.access_token},body:JSON.stringify({action:"drop",path:c.path,phone:c.phone,opp_id:c.opp_id})});
     const j=await r.json().catch(()=>null);if(!r.ok||!j||j.error)throw new Error((j&&j.error)||"Request failed");toast("Voicemail is playing into their voicemail. You can hang up.");closeModal()}
   catch(e){fail(e);el.disabled=false;el.textContent="Drop voicemail"}}
});
/* #rcsetup: one page to paste the RingCentral app's Client ID, Client Secret and JWT (saved like Settings > Integrations, never shown again) */
if(typeof VIEWS!=="undefined")VIEWS.rcsetup=async()=>{let rows=[];try{rows=(await restCall("crm_integrations_api",{action:"list",p:{}},true)).rows||[]}catch(e){$("#view").innerHTML=`<div class="card" style="padding:20px;max-width:640px"><p>${esc(e.message)}</p></div>`;return}
  const has=n=>rows.find(r=>r.name===n),F=[["RingCentral client id","Client ID"],["RingCentral client secret","Client Secret"],["RingCentral JWT","JWT"]];
  $("#view").innerHTML=`<div class="card" style="padding:22px;max-width:680px"><h1 style="margin-top:0">RingCentral keys for Voicemail Drop</h1>
   <p class="mut">From developers.ringcentral.com: Apps → <b>Moving CRM Voicemail Drop</b> → Client ID and Client Secret ("Click to see"); top-right menu → Credentials → Create JWT. Paste each one and press Save. They are stored privately and never shown again.</p>
   ${F.map(([n,l])=>`<label style="display:block;margin:14px 0 4px"><b>${l}</b> ${has(n)?`<span style="color:#2fa35a">✓ saved (ends ${esc(has(n).ending)})</span>`:""}</label><input type="password" autocomplete="new-password" data-rck="${esc(n)}" placeholder="${has(n)?"Paste again only to replace it":"Paste the "+l}" style="width:100%">`).join("")}
   <div style="text-align:right;margin-top:16px"><button class="btn pri" data-act="rcsave">Save</button></div></div>`};
ACT.rcsave=async el=>{el.disabled=true;let n=0;try{for(const i of document.querySelectorAll("[data-rck]")){const v=i.value.trim();if(!v)continue;await restCall("crm_integrations_api",{action:"save",p:{name:i.dataset.rck,key:v,note:"Voicemail Drop"}},true);n++}toast(n?`Saved ${n} key${n>1?"s":""}`:"Nothing pasted");route()}catch(e){fail(e)}el.disabled=false};
/* lead page: add the button next to the RingCentral call buttons */
function addBtn(){const oid=(typeof ST!=="undefined"&&ST.oppId)||"";if(!oid)return;
  document.querySelectorAll('a[data-id="hphone"]').forEach(a=>{const host=a.closest(".st-dd")||a;if(host.nextElementSibling&&host.nextElementSibling.dataset&&host.nextElementSibling.dataset.act==="vmdrop1")return;
    const b=document.createElement("button");b.className="btn sm";b.style.padding="2px 8px";b.style.marginLeft="8px";b.dataset.act="vmdrop1";b.dataset.id=oid;b.textContent="Drop VM";b.title="On the call and it went to voicemail? Press this at the beep: your recorded voicemail plays into their mailbox and you can hang up";host.after(b)});
  document.querySelectorAll('a[href^="rcapp://r/call"]').forEach(a=>{if(a.nextElementSibling&&a.nextElementSibling.dataset&&a.nextElementSibling.dataset.act==="vmdrop1")return;
    const b=document.createElement("button");b.className="btn sm";b.style.padding="2px 8px";b.style.marginLeft="4px";b.dataset.act="vmdrop1";b.dataset.id=oid;b.textContent="Drop VM";b.title="On the call and it went to voicemail? Press this at the beep";a.after(b)})}
/* Dec 22, 2026 (Daniel): one press during the call. The voicemail is made in the background as soon as the salesperson
   presses Call (or opens the phone menu), so when the call goes to voicemail, "Drop VM" hands it over right away. */
const PREP={};
function prep(oid){if(!oid)return Promise.reject(new Error("No lead"));if(PREP[oid])return PREP[oid];
  PREP[oid]=(async()=>{const sc=await rpc("script",{opp_id:oid});const x=await fx({action:"tts",opp_id:oid});return {path:x.path,phone:sc.phone}})();
  PREP[oid].catch(()=>{delete PREP[oid]});return PREP[oid]}
document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest('a[href^="rcapp://r/call"],a[data-id="hphone"],[data-act="sxcall"],[data-act="stcall"]');
  if(!a)return;const oid=(typeof ST!=="undefined"&&ST.oppId)||"";if(oid)prep(oid).catch(()=>{})},true);
ACT.vmdrop1=async el=>{const oid=el.dataset.id;el.disabled=true;const t0=el.textContent;el.textContent=PREP[oid]?"Dropping…":"Making + dropping…";
  try{const c=await prep(oid);if(typeof SESS!=="undefined"&&SESS&&SESS.expires_at-Date.now()<60000&&typeof refreshSess==="function")await refreshSess();
    const r=await fetch(CFG.url+"/functions/v1/vmrc",{method:"POST",headers:{apikey:CFG.key,"Content-Type":"application/json",Authorization:"Bearer "+SESS.access_token},body:JSON.stringify({action:"drop",path:c.path,phone:c.phone,opp_id:oid})});
    const j=await r.json().catch(()=>null);if(!r.ok||!j||j.error)throw new Error((j&&j.error)||"Request failed");toast("Voicemail is playing into their mailbox. You can hang up.")}
  catch(e){fail(e)}el.disabled=false;el.textContent=t0};
let vmq=false;new MutationObserver(()=>{if(vmq||!(location.hash||"").startsWith("#opp"))return;vmq=true;requestAnimationFrame(()=>{vmq=false;addBtn()})}).observe(document.documentElement,{childList:true,subtree:true});
})();
