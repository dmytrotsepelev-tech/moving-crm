/* What was said on the calls (Dec 26, 2026), like the call highlights of Gong, HubSpot and Close, but plain word rules in the browser: no AI, nothing is sent.
   A card on the Sales tab shows, for every call with this customer, the sentences about prices, calling back, doubts, other movers, stairs, packing and storage. "Read the call" opens
   the whole text with these words marked and a search box. The text comes from our own call recordings (database function crm_job_calls, office people only); it has no names of who
   speaks and can hold mistakes of the speech program, so the card shows the words themselves and never writes them into the job. */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s));
/* one request per job, shared with typelist.js */
const C={id:null,p:null,L:null};
window.crmJobCalls=id=>{if(C.id!==id){C.id=id;C.L=null;C.p=restCall("crm_job_calls",{p_opp:id},true).then(L=>{if(C.id===id)C.L=L||[];return L||[]}).catch(e=>{if(C.id===id)C.id=null;throw e})}return C.p};
const DAY="(today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next week|this evening|this afternoon|in an? (hour|few|couple)|later)";
const KIND=[
 ["back","Call back",new RegExp("\\b(call|calling|phone|text|reach out to) (you|me|us|him|her)( back)?\\b[^.?!]{0,40}\\b"+DAY+"\\b|\\bcall (you|me) back\\b|\\bget back to (you|me)\\b","gi")],
 ["doubt","Doubts",/\b(think about it|think it over|too (expensive|high)|(bit|little) (high|expensive|pricey)|cheaper|(my|our) budget|not sure yet|(talk|speak|check|discuss)(ing)? (it |this )?(with|to) my \w+|shop(ping)? around|compar(e|ing) (prices|quotes|companies))/gi],
 ["other","Other movers",/\b(u[- ]?haul|pods?\b(?= container|,|\.| )|two men and a truck|college hunks|bellhops?|penske|another (company|mover|quote|estimate)|other (compan(y|ies)|movers|quotes?|estimates?))/gi],
 ["price","Prices",/\$ ?\d[\d,]{2,}(\.\d\d)?|\b\d{3,5} (dollars|bucks)\b/gi],
 ["access","Stairs and floors",/\b((first|second|third|fourth|fifth|sixth|\d{1,2}(st|nd|rd|th)) (floor|story)|(no )?elevators?|(flights? of )?stairs|long walk|loading dock|gated)\b/gi],
 ["pack","Packing",/\b((help|need|want|do|you) (with |the )?(the )?packing|pack (everything|my|our|the kitchen)|packing (service|material)s?|fragile)\b/gi],
 ["stor","Storage",/\bstorage\b(?! (bin|box|container|tote)s?)/gi]];
/* the recording notice and our own opening speech hold no facts about this customer */
const BOILER=/this call (may|will) be (monitored|recorded)[^.]*\.?/gi;
/* {kind:[{t: words around, at, w}]} without repeats close together */
function facts(text){const s=String(text||"").replace(BOILER,m=>" ".repeat(m.length)),out={};
  KIND.forEach(([k,,re])=>{re.lastIndex=0;let m,last=-1e9;const L=[];while((m=re.exec(s))){if(!m[0]){re.lastIndex++;continue}if(m.index-last<110)continue;last=m.index;
    const a=Math.max(0,m.index-70),b=Math.min(s.length,m.index+m[0].length+70);let pre=s.slice(a,m.index),post=s.slice(m.index+m[0].length,b);if(a>0)pre=pre.replace(/^\S*\s/,"");if(b<s.length)post=post.replace(/\s\S*$/,"");L.push({pre,w:m[0],post,at:m.index})}
    if(L.length)out[k]=L});
  return out}
const mins=s=>s>=60?Math.round(s/60)+" min":(s||0)+" sec";
const when=t=>new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
const q=x=>`“…${E(x.pre)}<b>${E(x.w)}</b>${E(x.post)}…”`;
/* a price said in the last call matters more than the first one: newest call first, two lines of each kind at most */
function cardHtml(L){if(!L||!L.length)return "";const all=L.map((c,i)=>({c,i,f:facts(c.text)}));
  const rows=KIND.map(([k,n])=>{const X=all.flatMap(a=>(a.f[k]||[]).slice().reverse().map(x=>({...x,i:a.i,at2:a.c.at})));if(!X.length)return "";
    return `<div class="cw-k"><span>${n}</span>${X.slice(0,2).map(x=>`<a data-act="cwread" data-i="${x.i}" data-at="${x.at}" title="Open this place in the call of ${E(when(x.at2))}">${q(x)}</a>`).join("")}${X.length>2?`<small>${X.length-2} more in the calls</small>`:""}</div>`}).join("");
  return `<h3>Said on the Calls <span class="mut" style="font-weight:400;font-size:12px">${L.length}</span></h3>${rows||'<p class="mut sml" style="margin:0">Nothing about prices, calling back, stairs or packing was found.</p>'}
   <div class="cw-c">${L.map((c,i)=>`<a data-act="cwread" data-i="${i}">Read the call: ${E(when(c.at))}, ${mins(c.secs)}${c.rep?", "+E(c.rep):""}</a>`).join("")}</div><p class="mut sml" style="margin:8px 0 0">Written down by a program, so some words can be wrong.</p>`}
const prev=window.crmMissingCard;
window.crmMissingCard=o=>{const base=typeof prev==="function"?prev(o):"";if(!o||!/^(lead|opportunity|booked)$/.test(o.status||""))return base;
  if(C.id!==o.id||!C.L)window.crmJobCalls(o.id).then(()=>{const b=$("#cw_card");if(b&&b.dataset.id===o.id){b.innerHTML=cardHtml(C.L);b.hidden=!b.innerHTML}}).catch(e=>console.warn("callwords.js",e));
  const c=C.id===o.id&&C.L?cardHtml(C.L):"";return base+`<div class="st-card" id="cw_card" data-id="${E(o.id)}" ${c?"":"hidden"}>${c}</div>`};
/* the whole call: our key words marked, or the words typed in the search box */
const R={i:0,at:-1,q:""};
function body(){const t=String(C.L[R.i].text||""),M=[];
  if(R.q.trim()){const re=new RegExp(R.q.trim().replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"gi");let m;while((m=re.exec(t))&&M.length<500)M.push([m.index,m[0].length,"q"])}
  else KIND.forEach(([k,,re])=>{re.lastIndex=0;let m;while((m=re.exec(t))){if(!m[0]){re.lastIndex++;continue}M.push([m.index,m[0].length,k])}});
  M.sort((a,b)=>a[0]-b[0]);let out="",p=0;M.forEach(([i,n,k])=>{if(i<p)return;out+=E(t.slice(p,i))+`<mark data-k="${k}" ${i===R.at?'id="cw_at"':""}>${E(t.slice(i,i+n))}</mark>`;p=i+n});out+=E(t.slice(p));
  return {html:out,n:M.length}}
const count=n=>R.q.trim()?(n?`${n} found`:"Not found"):"";
function read(){const c=C.L[R.i],b=body();modal(`<h2>Call of ${E(when(c.at))}</h2><p class="mut" style="margin:0 0 8px">${mins(c.secs)}${c.rep?", "+E(c.rep):""}. The program does not say who is speaking.</p>
  <div class="cw-s"><input type="search" id="cw_q" placeholder="Search in this call" value="${E(R.q)}" aria-label="Search in this call"><span id="cw_n" class="mut sml">${count(b.n)}</span>${C.L.length>1?`<select data-chg="cwpick" aria-label="Call">${C.L.map((x,i)=>`<option value="${i}" ${i===R.i?"selected":""}>${E(when(x.at))}, ${mins(x.secs)}</option>`).join("")}</select>`:""}</div>
  <div class="cw-t" id="cw_t">${b.html}</div><div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`,true);
  const e=$("#cw_at"),w=$("#cw_t");if(e&&w)w.scrollTop=Math.max(0,e.offsetTop-w.offsetTop-90);
  const i=$("#cw_q");if(i)i.oninput=()=>{R.q=i.value;const x=body();$("#cw_t").innerHTML=x.html;$("#cw_n").textContent=count(x.n);const f=$("#cw_t mark");if(R.q.trim()&&f)$("#cw_t").scrollTop=Math.max(0,f.offsetTop-$("#cw_t").offsetTop-90)}}
ACT.cwread=el=>{if(!C.L||!C.L[+el.dataset.i])return;R.i=+el.dataset.i;R.at=el.dataset.at===undefined?-1:+el.dataset.at;R.q="";read()};
CHG.cwpick=el=>{R.i=+el.value;R.at=-1;read()};
window.crmCallFacts=facts;
const st=document.createElement("style");
st.textContent=`#cw_card[hidden]{display:none}.cw-k{margin:0 0 10px;font-size:12.5px;line-height:1.45}.cw-k>span{display:block;font-weight:600;margin-bottom:2px}.cw-k a{display:block;color:var(--text);cursor:pointer;padding:2px 0}.cw-k a:hover{text-decoration:underline}.cw-k b{color:var(--link)}.cw-k small{color:var(--muted)}
.cw-c{border-top:1px solid var(--line);padding-top:8px;font-size:12.5px}.cw-c a{display:block;color:var(--link);cursor:pointer;padding:2px 0}.cw-s{display:flex;gap:10px;align-items:center;margin-bottom:8px;flex-wrap:wrap}.cw-s input{flex:1 1 200px;width:auto}.cw-s select{width:auto}
.cw-t{white-space:pre-wrap;max-height:56vh;overflow:auto;border:1px solid var(--line);border-radius:6px;padding:12px 14px;font-size:14px;line-height:1.6}.cw-t mark{background:#fff1b8;color:#222;padding:0 2px;border-radius:2px}.cw-t #cw_at{background:#ffc94d;font-weight:600}`;
document.head.appendChild(st);
})();
