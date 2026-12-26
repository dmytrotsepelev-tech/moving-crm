/* Call guide (Dec 26, 2026), the playbooks of HubSpot and the battle cards of Close: a panel beside an open lead with the steps of our own sales script,
   what the job already says, a place to type the answers, and our own rebuttals from Settings, Sales Scripts. The steps are the ones the Call coach listens for.
   What is typed stays in this browser until "Save to the job" adds it as one note (crm_api activity_add). Nothing is sent to the customer. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),LSG=k=>{try{return localStorage.getItem(k)}catch(_){return null}},LSP=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(_){}};
const opp=()=>(location.hash||"").slice(1)==="opp"&&typeof P!=="undefined"&&P&&P.opp||null;
const place=(o,k)=>[o[k+"_address"],o[k+"_city"],o[k+"_zip"]].filter(Boolean).join(", ");
/* key, step, what to say, label in the note, what the job already says */
const G=[["source","How they found us","How did you find out about us?","Found us",o=>o.source],
 ["when","Date and addresses","What day are you planning to move? Where are you moving from, and where to?","Date and addresses",o=>[o.service_date?sdate(o.service_date):"",place(o,"origin")&&"from "+place(o,"origin"),place(o,"dest")&&"to "+place(o,"dest")].filter(Boolean).join(" ")],
 ["stairs","Home, stairs and walk","How many bedrooms? Is it a house or an apartment? Any stairs or an elevator? How far is the walk from the front door to the truck?","Home and access",o=>[o.move_size,o.origin_type].filter(Boolean).join(", ")],
 ["items","Items, room by room","Let's start with the master bedroom. What size is the bed? Then go room by room. Ask about heavy or oversized items and guess the number of boxes together.","Items",o=>{const n=((o.estimate||{}).rooms||[]).reduce((a,r)=>a+((r&&r.items)||[]).reduce((b,i)=>b+(+(i.qty||i.q||1)||0),0),0);return n?n+" items on the list":""}],
 ["price","The price and what is included","Say what is included first: professional movers, blankets, taking beds apart and putting them back. Then give the price.","Price given",o=>+o.est_total?money0(o.est_total):""],
 ["deposit","The deposit","If this all sounds good to you, a deposit locks in the date.","Deposit",o=>+o.payments_total>0?money0(o.payments_total)+" already paid":""],
 ["ask","Ask to book","Would you like me to book this day for you?","Asked to book",()=>""],
 ["send","Send the estimate","I will send the estimate to you now. What is the best email?","Estimate",o=>[o.email,o.sent_at?"sent "+sdate(String(o.sent_at).slice(0,10)):""].filter(Boolean).join(", ")],
 ["next","Agree on the next step","How many days do you need to decide? I will call you then. What time is best?","Next step",()=>""]];
let box=null,D={},RB=null,tab="steps",q="";
const key=o=>"crm_cg:"+o.id;
const read=o=>{try{return JSON.parse(LSG(key(o))||"{}")||{}}catch(_){return{}}};
const plain=h=>{const t=document.createElement("template");t.innerHTML=String(h||"").replace(/<(br|\/p|\/div|\/li)[^>]*>/gi,"\n");return (t.content.textContent||"").replace(/[ \t\u00a0]+/g," ").replace(/ ?\n ?/g,"\n").replace(/\n{2,}/g,"\n").trim()};
const close=()=>{if(box){box.remove();box=null;document.body.classList.remove("cg-on")}};
const done=()=>G.filter(g=>(D[g[0]]||{}).d).length;
function draw(){const o=opp();if(!box||!o)return close();
  const steps=()=>G.map(g=>{const v=D[g[0]]||{},k=g[4](o);return `<div class="cg-s${v.d?" done":""}"><label class="cg-c"><input type="checkbox" data-chg="cgck" data-k="${g[0]}" ${v.d?"checked":""}> <b>${E(g[1])}</b></label><p>${E(g[2])}</p>${k?`<div class="cg-k">On the job: ${E(k)}</div>`:""}<input class="cg-i" data-k="${g[0]}" value="${E(v.t||"")}" placeholder="What the customer said" aria-label="${E(g[3])}"></div>`}).join("")+
   `<div class="cg-s"><b>Anything else</b><textarea class="cg-i" data-k="more" rows="3" aria-label="Anything else">${E((D.more||{}).t||"")}</textarea></div>`;
  const reb=()=>!RB?'<p class="mut">Loading…</p>':`<input class="cg-q" id="cg_q" value="${E(q)}" placeholder="Find: spouse, deposit, lower quote" aria-label="Find an answer">`+`<div id="cg_rb">${rebs()}</div>`;
  box.innerHTML=`<div class="cg-h"><div><b>Call guide</b><div class="mut sml">${E(o.customer_name||"#"+o.quote_number)} · <span id="cg_n">${done()} of ${G.length}</span> steps</div></div><button class="btn sm" data-act="cgclose" aria-label="Close">✕</button></div>
   <div class="cg-t"><button class="${tab==="steps"?"on":""}" data-act="cgtab" data-t="steps">Steps</button><button class="${tab==="reb"?"on":""}" data-act="cgtab" data-t="reb">When they say no</button></div>
   <div class="cg-b">${tab==="steps"?steps():reb()}</div><div class="cg-f"><button class="btn pri" data-act="cgsave">Save to the job</button><button class="btn" data-act="cgfollow">Create follow-up</button><label class="sml"><input type="checkbox" data-chg="cgauto" ${LSG("crm_cg_auto")==="1"?"checked":""}> Open when I press Call</label></div>`}
function rebs(){const w=q.toLowerCase().split(/\s+/).filter(Boolean),L=RB.filter(r=>w.every(t=>(r.n+" "+r.b).toLowerCase().includes(t)));return L.length?L.map((r,i)=>`<details ${L.length<3?"open":""}><summary>${E(r.n)}</summary><div class="cg-r">${E(r.b)}</div></details>`).join(""):`<p class="mut">${RB.length?"No answer matches.":"No rebuttals are saved. Add them in Settings, Sales Scripts."}</p>`}
async function loadRb(){if(RB)return;try{const L=await restCall("crm_scripts",{action:"list",p:{}},true);RB=(L||[]).filter(r=>r.kind==="rebuttal"&&r.active!==false).map(r=>({n:String(r.name||"").replace(/\s+/g," ").replace(/^\((.*?)\)\s*-?\s*/,"($1) "),b:plain(r.body).replace(/^Rebuttal\s*[-–:]?\s*/i,"")}))}catch(e){RB=null;fail(e);tab="steps"}if(box)draw()}
function open(){const o=opp();if(!o)return toast("Open a lead first",true);if(box&&box.dataset.id===o.id)return;close();D=read(o);tab="steps";q="";
  box=document.createElement("aside");box.id="cg";box.dataset.id=o.id;box.setAttribute("aria-label","Call guide");document.body.appendChild(box);document.body.classList.add("cg-on");draw()}
const store=()=>{const o=opp();if(o&&box&&box.dataset.id===o.id)LSP(key(o),JSON.stringify(D))};
document.addEventListener("input",e=>{const t=e.target;if(!box||!box.contains(t))return;if(t.id==="cg_q"){q=t.value;$("#cg_rb").innerHTML=rebs();return}
  if(!t.classList.contains("cg-i"))return;const k=t.dataset.k,v=D[k]=D[k]||{};v.t=t.value;if(k!=="more"&&t.value.trim()&&!v.d){v.d=1;const c=box.querySelector(`[data-chg="cgck"][data-k="${k}"]`);if(c){c.checked=true;c.closest(".cg-s").classList.add("done")}$("#cg_n").textContent=`${done()} of ${G.length}`}store()});
CHG.cgck=el=>{const v=D[el.dataset.k]=D[el.dataset.k]||{};v.d=el.checked?1:0;el.closest(".cg-s").classList.toggle("done",el.checked);$("#cg_n").textContent=`${done()} of ${G.length}`;store()};
CHG.cgauto=el=>LSP("crm_cg_auto",el.checked?"1":null);
ACT.cgopen=open;ACT.cgclose=close;
ACT.cgtab=el=>{tab=el.dataset.t;draw();if(tab==="reb")loadRb()};
ACT.cgfollow=()=>{if(ST.otab!=="sales")ACT.otab({dataset:{t:"sales"}});setTimeout(()=>ACT.stfuopen&&ACT.stfuopen({dataset:{}}),60)};
ACT.cgsave=async el=>{const o=opp();if(!o||!box||box.dataset.id!==o.id)return close();const L=G.filter(g=>(D[g[0]]||{}).d||((D[g[0]]||{}).t||"").trim()).map(g=>`${g[3]}: ${((D[g[0]]||{}).t||"").trim()||"done"}`),m=((D.more||{}).t||"").trim();if(m)L.push("Also: "+m);
  if(!L.length)return toast("Tick a step or type an answer first",true);el.disabled=true;
  try{const b=await api("activity_add",{opp_id:o.id,kind:"note",body:`Call guide, ${done()} of ${G.length} steps\n`+L.join("\n")});LSP(key(o),null);D={};const now=opp();if(now&&now.id===o.id){setBundle(b);renderOpp()}BOOT_AT=0;close();toast("Saved as a note on the job")}catch(e){el.disabled=false;fail(e)}};
/* the panel belongs to one job: it goes away with the page */
window.addEventListener("hashchange",()=>{if(!opp())close()});
{const r0=window.renderOpp;if(typeof r0==="function")window.renderOpp=function(){const r=r0.apply(this,arguments);const o=opp();if(box&&o&&box.dataset.id!==o.id)close();return r}}
["sxcall","stcall"].forEach(n=>{const f=ACT[n];if(f)ACT[n]=function(){if(LSG("crm_cg_auto")==="1"&&opp()&&/^(lead|opportunity)$/.test(opp().status||""))open();return f.apply(this,arguments)}});
const st=document.createElement("style");
st.textContent=`#cg{position:fixed;right:0;top:57px;bottom:0;width:360px;max-width:100vw;background:var(--panel);color:var(--text);border-left:1px solid var(--line);box-shadow:-6px 0 24px rgba(0,0,0,.14);z-index:60;display:flex;flex-direction:column;font-size:13.5px}
.cg-h{display:flex;justify-content:space-between;align-items:flex-start;padding:12px 14px 8px}.cg-t{display:flex;border-bottom:1px solid var(--line);padding:0 8px}.cg-t button{border:0;background:none;color:var(--muted);padding:8px 10px;cursor:pointer;border-bottom:2px solid transparent;font:inherit}.cg-t .on{color:var(--text);border-color:var(--accent);font-weight:600}
.cg-b{flex:1;overflow:auto;padding:4px 14px 14px}.cg-s{padding:11px 0;border-bottom:1px solid var(--line)}.cg-s p{margin:4px 0 6px;line-height:1.45}.cg-s.done p{color:var(--muted)}#cg .cg-c{display:flex;flex-direction:row;gap:7px;align-items:center;cursor:pointer}.cg-c input{width:auto;margin:0}.cg-k{font-size:12px;color:var(--muted);margin-bottom:6px}.cg-i,.cg-q{width:100%;box-sizing:border-box}.cg-q{margin:10px 0}
#cg details{border-bottom:1px solid var(--line);padding:9px 0}#cg summary{cursor:pointer;font-weight:600}.cg-r{white-space:pre-line;line-height:1.5;margin-top:6px}.cg-f{border-top:1px solid var(--line);padding:10px 14px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}#cg .cg-f label{flex-basis:100%;display:flex;flex-direction:row;gap:6px;align-items:center;color:var(--muted)}.cg-f input{width:auto;margin:0}
@media(min-width:1200px){body.cg-on #view{padding-right:376px!important}}@media(max-width:700px){#cg{width:100vw;top:auto;height:75vh;border-top:1px solid var(--line)}}`;
document.head.appendChild(st);
})();
