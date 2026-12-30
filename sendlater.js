/* Send later (Dec 26, 2026), like HubSpot and Pipedrive: a salesperson writes a text to a customer and picks when it goes out. Off until an admin turns it on (the same button explains it and has the switch).
   The database sends it (crm_send_later, crm_send_later_tick every minute): only between 8 AM and 9 PM, once, and not at all when the job was lost or, if chosen, when the customer writes or calls first. */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),C={};let off=false;
const call=x=>restCall("crm_send_later",{p:{id:P.opp.id,...(x||{})}},true),admin=()=>((BOOT||{}).me||{}).role==="admin";
const when=t=>new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}),hour=()=>+new Date().toLocaleString("en-US",{timeZone:"America/Los_Angeles",hour:"numeric",hourCycle:"h23"});
const LBL={sending:"Going out now",failed:"Not sent",skipped:"Not sent"};
const strip=c=>(c&&c.rows||[]).map(r=>`<div class="sl-r${r.st==="failed"?" bad":""}"><div><b>${r.st==="waiting"?"Goes out "+E(when(r.at)):LBL[r.st]||E(r.st)}</b>${r.st==="waiting"&&r.stop?' <span class="mut">unless the customer writes or calls first</span>':""}${r.note?` <span class="mut">${E(r.note)}</span>`:""}<div class="sl-b">${E(r.body)}</div></div>${r.st==="waiting"?`<button class="btn sm" data-act="slcancel" data-id="${E(r.id)}">Cancel</button>`:""}</div>`).join("");
const draw=id=>{const c=C[id],b=$("#sl_s"),k=$("#sl_k");if(b&&b.dataset.id===id)b.innerHTML=strip(c);if(k)k.hidden=!(c&&(c.on||c.admin))};
/* two places in the text box of the Sales tab (salestab.js) */
window.crmLaterBtn=o=>{if(off||!o)return "";const c=C[o.id];
  if(!c||Date.now()-c.got>3e4){const m=C[o.id]={...(c||{}),got:Date.now()};call().then(d=>{Object.assign(m,d);draw(o.id)}).catch(e=>{if(/could not find|does not exist/i.test(String(e&&e.message||e)))off=true;C[o.id]=undefined})}
  return `<button class="btn" id="sl_k" data-act="slopen" ${c&&(c.on||c.admin)?"":"hidden"} title="Pick when this text goes out">Send Later</button>`};
window.crmLaterStrip=o=>off||!o?"":`<div id="sl_s" data-id="${E(o.id)}">${strip(C[o.id])}</div>`;
const presets=()=>{const t=today(),w=new Date(t+"T12:00:00").getDay(),L=[];if(hour()<17)L.push(["Today, 5:30 PM",t,"17:30"]);
  L.push(["Tomorrow, 8:30 AM",addDays(t,1),"08:30"],["Tomorrow, 5:30 PM",addDays(t,1),"17:30"]);const m=(8-w)%7||7;if(m>1)L.push(["Monday, 8:30 AM",addDays(t,m),"08:30"]);return L};
const put=d=>{const id=P.opp.id;C[id]={...d,got:Date.now()};draw(id)};
Object.assign(ACT,{
 slopen:()=>{const c=C[P.opp.id]||{},body=($("#st_body")||{value:""}).value.trim();
  if(!c.on)return modal(`<h2>Send later is off</h2><p>Turn it on to let the office write a text now and pick when it goes out, for example a text written at night that goes out at 8:30 AM.</p><ul style="margin:0 0 12px;padding-left:18px"><li>It only sends texts that a person wrote and scheduled for one customer.</li><li>Nothing goes out between 9 PM and 8 AM, or to a customer who texted STOP.</li><li>Each text uses the same RingCentral texting credits as a normal one.</li></ul><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" data-act="closemodal">Keep it off</button><button class="btn pri" data-act="slswitch" data-on="1">Turn on</button></div>`);
  if(!P.opp.phone)return toast("This job has no phone number",true);if(!body)return toast("Type the text first",true);
  modal(`<h2>Send this text later</h2><p class="sl-q">${E(body)}</p><div class="sl-p">${presets().map(x=>`<button class="btn sm" data-act="slpre" data-d="${x[1]}" data-t="${x[2]}">${x[0]}</button>`).join("")}</div>
   <div style="display:flex;gap:12px;flex-wrap:wrap;margin:14px 0"><label>Day<input type="date" id="sl_d" min="${today()}" value="${addDays(today(),1)}"></label><label>Time (Pacific)<input type="time" id="sl_t" min="08:00" max="20:59" value="08:30"></label></div>
   <label class="sl-c"><input type="checkbox" id="sl_x" checked> <span>Do not send it if the customer writes or calls first</span></label>
   <div style="display:flex;gap:8px;align-items:center;margin-top:16px">${admin()?'<a href="#" class="sml" data-act="slswitch" data-on="">Turn Send later off</a>':""}<span style="flex:1"></span><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="slgo">Schedule</button></div>`)},
 slpre:el=>{$("#sl_d").value=el.dataset.d;$("#sl_t").value=el.dataset.t;$$(".sl-p .btn").forEach(b=>b.classList.toggle("pri",b===el))},
 slgo:async el=>{const day=$("#sl_d").value,time=$("#sl_t").value,b=$("#st_body"),body=b?b.value.trim():"";if(!day||!time)return toast("Pick the day and the time",true);if(!body)return toast("Type the text first",true);
  el.disabled=true;try{put(await call({action:"add",body,day,time,stop:$("#sl_x").checked}));closeModal();if(b){b.value="";b.dispatchEvent(new Event("input",{bubbles:true}))}toast("The text is scheduled. You can cancel it until it goes out.")}catch(e){el.disabled=false;fail(e)}},
 slcancel:async el=>{el.disabled=true;try{put(await call({action:"cancel",item:el.dataset.id}));toast("Cancelled. The text will not go out.")}catch(e){el.disabled=false;fail(e)}},
 slswitch:async(el,e)=>{if(e)e.preventDefault();el.disabled=true;const on=!!el.dataset.on;try{put(await call({action:"switch",on}));closeModal();toast(on?"Send later is on. Write a text and press Send Later again.":"Send later is off. Texts already waiting stay unsent.")}catch(x){el.disabled=false;fail(x)}}});
const st=document.createElement("style");
st.textContent=`.sl-r{display:flex;gap:12px;justify-content:space-between;align-items:flex-start;border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:6px;padding:8px 10px;margin-top:10px;font-size:13px}.sl-r.bad{border-left-color:var(--bad)}.sl-b{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:2px}.sl-q{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--panel2,#f4f6f8);border-radius:8px;padding:10px 12px;max-height:160px;overflow:auto}.sl-p{display:flex;gap:8px;flex-wrap:wrap}.sl-c{display:flex!important;flex-direction:row!important;gap:8px;align-items:flex-start;cursor:pointer}.sl-c input{width:auto;margin:2px 0 0}`;
document.head.appendChild(st);
})();
