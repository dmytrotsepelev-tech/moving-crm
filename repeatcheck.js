/* The same message twice (Dec 27, 2026). Pressing Send on the Sales tab stops when this customer already got the same text or email in the last 7 days, and says when and from whom.
   "Send again" goes on as before. In December 11 of the first 152 emails sent from the CRM were the same email to the same customer within a week, three of them within ten minutes.
   Looks at what is already open for the job: our notes, RingCentral texts and the Smart Moving copy. Nothing is stored and nothing is sent from here. */
(function(){
"use strict";
if(typeof ACT==="undefined"||!ACT.stsms||!ACT.stsendmail)return;
const DAYS=7,MIN=50,LEN=100;
const plain=s=>{let t=String(s==null?"":s);if(/<[a-z][^>]*>/i.test(t))t=new DOMParser().parseFromString(t,"text/html").body.textContent||"";return t.toLowerCase().replace(/[^a-z0-9]+/g,"")};
/* the start of the message is compared: a signature or a changed price further down is still the same message. Short answers such as "Yes, thank you" never count */
function find(text,kind,b,now){const w=plain(text).slice(0,LEN);if(w.length<MIN||!b)return null;const L=[];
  (b.activities||[]).forEach(a=>{if(a.kind===kind&&!a.deleted)L.push({t:a.created_at,b:a.body,w:a.created_by})});
  if(kind==="text")(b.comms||[]).forEach(c=>{if(c.channel==="sms"&&c.direction==="outbound")L.push({t:c.at,b:c.text,w:c.rep})});
  (b.sm||[]).forEach(a=>{if(a.kind===kind&&a.direction==="outbound")L.push({t:a.at,b:a.body,w:a.author})});
  const from=(now||Date.now())-DAYS*864e5;
  return L.filter(x=>x.t&&Date.parse(x.t)>=from&&plain(x.b).includes(w)).sort((x,y)=>Date.parse(y.t)-Date.parse(x.t))[0]||null}
window.crmSameMessage=find;
const when=t=>new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
let NEXT=null;
function guard(name,kind,box){const was=ACT[name];if(!was)return;
  ACT[name]=function(el){let h=null;try{const e=$(box);h=e?find(e.value!=null?e.value:e.innerText,kind,P):null}catch(e){console.warn("repeat check",e)}
    if(!h)return was.apply(this,arguments);
    NEXT=()=>was.call(ACT,el);
    modal(`<h2>Already sent</h2><p>This customer got the same ${kind} on ${esc(when(h.t))}${h.w?" from "+esc(h.w):""}.</p><p class="mut">Nothing has been sent now.</p>
     <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap"><button class="btn" data-act="rptgo">Send again</button><button class="btn pri" data-act="closemodal">Go back</button></div>`)}}
guard("stsms","text","#st_body");guard("stopensms","text","#st_body");guard("stsendmail","email","#st_ed");
ACT.rptgo=()=>{const f=NEXT;NEXT=null;closeModal();if(f)return f()};
})();
