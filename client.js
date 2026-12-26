/* Customer profile page, extra contacts, and the estimate the customer was sent (Dec 26, 2026).
   - The job's Customer Profile (click the customer's name) and the Customers list open one page for the person, not one job:
     balance, next move, every opportunity, contacts, claims and tickets, storage, reviews, activity from all jobs, and
     possible duplicate profiles that can be joined (and separated again). RPC crm_client.
   - Contacts card on the Sales tab. "Show to the crew" puts a contact in the crew app once the job is unlocked.
   - Sales tab: the estimate the customer got, drawn by the customer page itself (index.html ?estview=1) from the copy
     that the database kept when the email or text went out (table crm_estimate_sent). Nothing in it can be signed or paid,
     and looking at it does not count as the customer opening it. RPC crm_estimate_shown.
   Loaded after salestab.js, jobtabs.js and leads.js. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof window.renderOpp!=="function"){console.warn("client.js: CRM not ready");return}
const TZ="America/Los_Angeles",E=s=>esc(s==null?"":String(s));
const C={opp:null,d:null,err:"",all:false,k:"all"},K={},EV={opp:null,d:null,err:""};
const rpc=(action,p)=>restCall("crm_client",{action,p},true);
const d10=s=>String(s||"").replace(/\D/g,"").slice(-10);
const tel=s=>{const d=d10(s);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(s||"")};
const when=t=>{const d=new Date(t);return isNaN(d)?"":d.toLocaleDateString("en-US",{timeZone:TZ,month:"short",day:"numeric",year:"numeric"})+", "+d.toLocaleTimeString("en-US",{timeZone:TZ,hour:"numeric",minute:"2-digit"})};
const day=t=>t?sdate(String(t).slice(0,10)):"";
const cap1=s=>String(s||"").toLowerCase().replace(/(^|[\s-])([a-z])/g,(m,a,b)=>a+b.toUpperCase());

const css=document.createElement("style");css.textContent=`
.cl{max-width:1452px;margin:0 auto}.cl-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:14px 0}
.cl-card{background:var(--panel);border:1px solid var(--line);border-radius:6px;box-shadow:var(--shadow);padding:16px 18px;margin-bottom:14px;min-width:0}
.cl-k .cl-card{margin:0}.cl-k small{display:block;color:var(--muted);font-size:12.5px;margin-bottom:4px}.cl-k b{font-size:20px;font-weight:500;overflow-wrap:anywhere}.cl-k span{display:block;color:var(--muted);font-size:13px;margin-top:3px;overflow-wrap:anywhere}
.cl-g{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:14px;align-items:start}
.cl-card h3{margin:0 0 10px;font-size:17px;font-weight:500;display:flex;align-items:center;gap:8px}.cl-card h3 .n{color:var(--muted);font-size:13px}.cl-card h3 .sp{flex:1}
.cl-l{background:none;border:0;padding:0;color:var(--link);font:inherit;font-size:13.5px;cursor:pointer}.cl-l:hover{text-decoration:underline}.cl-l.bad{color:var(--bad)}
.cl-row{display:flex;gap:12px;align-items:flex-start;border-top:1px solid var(--line);padding:10px 0}.cl-row:first-of-type{border-top:0}.cl-row>div:first-child{flex:1;min-width:0;overflow-wrap:anywhere}
.cl-row small{display:block;color:var(--muted);font-size:12.5px}.cl-row .a{display:flex;gap:12px;flex:none}
.cl-tag{display:inline-block;background:var(--accent-soft);color:var(--link);border-radius:10px;font-size:11.5px;padding:1px 8px;margin-left:6px}
.cl-act{max-height:640px;overflow:auto}.cl-act p{margin:3px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13.5px;max-height:6em;overflow:hidden}
.cl-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}.cl-chips button{border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:14px;padding:4px 11px;font:inherit;font-size:12.5px;cursor:pointer}.cl-chips button.on{background:var(--accent-soft);color:var(--link);border-color:transparent}
.cl-t{overflow-x:auto}.cl-t table{width:100%}.cl-t td,.cl-t th{white-space:nowrap}
.es{background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:var(--shadow);margin-bottom:14px;overflow:hidden}
.es-h{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:11px 16px;font-size:13.5px}.es-h b{font-size:15px;font-weight:600}.es-h .sp{flex:1}.es-h select{width:auto;padding:4px 8px}
.es-w{padding:8px 16px;background:var(--panel2);border-top:1px solid var(--line);font-size:13px}
.es iframe{display:block;width:100%;height:340px;border:0;border-top:1px solid var(--line);background:#fff}.es.big iframe{height:calc(100vh - 150px)}
@media(max-width:980px){.cl-k{grid-template-columns:1fr 1fr}.cl-g{grid-template-columns:1fr}}
@media(max-width:520px){.cl-k{grid-template-columns:1fr}.cl-row{flex-wrap:wrap}}`;document.head.appendChild(css);

/* ---------- profile page ---------- */
const ICN={call:"phone",text:"sms",email:"mail",note:"note",voicemail:"phone",payment:"money",status:"edit",created:"plus"};
const KN={call:"Call",text:"Text",email:"Email",note:"Note",voicemail:"Voicemail",payment:"Payment",status:"Change",created:"Created"};
const onProfile=()=>ST.otab==="profile"&&P&&P.opp&&(location.hash||"").slice(1)==="opp";
async function loadProfile(){const id=P.opp.id;
  try{const d=await rpc("get",{opp:id});if(!P||P.opp.id!==id)return;C.opp=id;C.d=d;C.err="";K[id]=d.contacts}catch(e){C.opp=id;C.err=friendly(e)}
  if(onProfile())drawProfile()}
function contactRows(L){return L.map(c=>`<div class="cl-row"><div><b>${E(c.name)}</b>${c.relation?` <span class="mut">${E(c.relation)}</span>`:""}${c.on_move?'<span class="cl-tag">Crew sees this</span>':""}
   <small>${[c.phone?`<a href="tel:${E(String(c.phone).replace(/[^\d+]/g,""))}">${E(tel(c.phone))}</a>`:"",c.email?`<a href="mailto:${E(c.email)}">${E(c.email)}</a>`:""].filter(Boolean).join(" · ")}</small>${c.note?`<small>${E(c.note)}</small>`:""}</div>
   <div class="a"><button class="cl-l" data-act="clcedit" data-id="${E(c.id)}">Edit</button><button class="cl-l bad" data-act="clcdel" data-id="${E(c.id)}">Delete</button></div></div>`).join("")}
function drawProfile(){
  const box=$("#obody");if(!box)return;const o=P.opp,d=C.opp===o.id?C.d:null;
  if(!d){box.innerHTML=C.opp===o.id&&C.err?`<div class="banner bad" style="margin-top:14px">${E(C.err)} <button class="btn sm" data-act="clretry">Try again</button></div>`:'<p class="mut" style="padding:18px 0">Loading the customer profile…</p>';return}
  const J=d.jobs,done=J.filter(j=>["completed","closed"].includes(j.st)||(j.st==="booked"&&j.sd&&j.sd<d.today)),due=done.map(j=>({j,a:num(j.tot)-num(j.paid)})).filter(x=>x.a>1),sum=due.reduce((s,x)=>s+x.a,0);
  const nx=J.filter(j=>j.st==="booked"&&j.sd&&j.sd>=d.today).sort((a,b)=>a.sd<b.sd?-1:1)[0],spent=done.reduce((s,j)=>s+num(j.tot),0),first=J[J.length-1]||{};
  const addr=(a,b)=>[a,cap1(b)].filter(Boolean).join(", "),cur=J.find(j=>j.id===o.id)||J[0]||{};
  const cs=[...d.claims.map(x=>({t:"Claim",n:x.no,s:x.st,x:[x.type,x.job?"job "+x.job:""].filter(Boolean).join(", "),at:x.at,m:num(x.paid)?money(x.paid)+" paid":num(x.req)?money(x.req)+" asked":""})),...d.tickets.map(x=>({t:"Ticket",n:x.no,s:x.st,x:[x.name,x.type].filter(Boolean).join(", "),at:x.at,m:x.who||""}))].sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  const kinds=["all","call","text","email","note"],A=d.activity.filter(a=>C.k==="all"||a.k===C.k||(C.k==="call"&&a.k==="voicemail")),shown=C.all?A:A.slice(0,25),qOf=id=>(J.find(j=>j.id===id)||{}).q;
  box.innerHTML=`<div class="cl"><div class="cl-k">
    <div class="cl-card"><small>Current address</small><b style="font-size:15px">${E(addr(cur.faddr,cur.from)||"Not entered")}</b><span>${E([tel(d.phone),d.email].filter(Boolean).join(" · "))}</span></div>
    <div class="cl-card"><small>Outstanding balance</small><b style="${sum?"color:var(--bad)":""}">${money(sum)}</b><span>${due.length?"From "+due.map(x=>`<a href="#" data-act="open" data-id="${E(x.j.id)}" data-tab="accounting">#${E(x.j.q)}</a>`).join(", "):"Nothing owed on finished moves"}</span></div>
    <div class="cl-card"><small>Next upcoming move</small>${nx?`<b><a href="#" data-act="open" data-id="${E(nx.id)}">${E(day(nx.sd))}</a></b><span>#${E(nx.q)} · ${money0(nx.tot)}</span>`:"<b>None booked</b>"}</div>
    <div class="cl-card"><small>Lead source</small><b>${E(first.src||o.source||"Unknown")}</b><span>Customer since ${E(day(first.created))} · ${done.length} move${done.length===1?"":"s"}, ${money0(spent)}</span></div></div>
   <div class="cl-g"><div>
    <div class="cl-card"><h3>Opportunities <span class="n">${J.length}</span></h3><div class="cl-t"><table class="tight"><thead><tr><th>Quote #</th><th>Status</th><th>Move date</th><th>From and to</th><th>Rep</th><th class="r">Total</th><th class="r">Paid</th></tr></thead><tbody>
     ${J.map(j=>`<tr class="row" data-act="open" data-id="${E(j.id)}"><td>${j.id===o.id?`<a href="#" data-act="otab" data-t="sales"><b>${E(j.q)}</b></a> (open now)`:`<a href="#" data-act="open" data-id="${E(j.id)}">${E(j.q)}</a>`}</td><td>${bdg(j.st)}</td><td>${E(day(j.sd)||"--")}</td><td>${E([cap1(j.from),cap1(j.to)].filter(Boolean).join(" to "))}</td><td>${E(j.rep||"")}</td><td class="r">${money0(j.tot)}</td><td class="r">${money0(j.paid)}</td></tr>`).join("")}</tbody></table></div></div>
    <div class="cl-card"><h3>Claims and tickets <span class="n">${cs.length}</span></h3>${cs.map(x=>`<div class="cl-row"><div><b>${x.t} ${E(x.n||"")}</b> ${E(x.x)}<small>${E(day(x.at))}${x.m?" · "+E(x.m):""}</small></div><span class="cl-tag">${E(x.s||"")}</span></div>`).join("")||'<p class="mut" style="margin:0">No claims or tickets.</p>'}</div>
    ${d.storage.length?`<div class="cl-card"><h3>Storage</h3>${d.storage.map(x=>`<div class="cl-row"><div><b>Account ${E(x.no||"")}</b> ${E(x.wh||"")}<small>${x.in?"In "+E(day(x.in)):""}${x.out?" · Out "+E(day(x.out)):""} · ${money(x.mon)} a month</small></div><span class="cl-tag">${E(x.st||"")}</span></div>`).join("")}</div>`:""}
    <div class="cl-card"><h3>Reviews and ratings<span class="sp"></span><button class="cl-l" data-act="sxreview">Send review request</button></h3>${d.ratings.map(x=>`<div class="cl-row"><div><b>${E(x.r)} of 5</b> ${E(x.src||"")}<small>${E(day(x.at))}</small>${x.c?E(x.c):""}</div></div>`).join("")||'<p class="mut" style="margin:0">No ratings yet.</p>'}</div>
   </div><div>
    <div class="cl-card"><h3>Contacts <span class="n">${1+d.contacts.length}</span><span class="sp"></span><button class="cl-l" data-act="clcnew">+ Add contact</button></h3>
     <div class="cl-row"><div><b>${E(d.name||"(no name)")}</b><span class="cl-tag">Primary</span><small>${[d.phone?`<a href="tel:${E(String(d.phone).replace(/[^\d+]/g,""))}">${E(tel(d.phone))}</a>`:"",d.email?`<a href="mailto:${E(d.email)}">${E(d.email)}</a>`:""].filter(Boolean).join(" · ")||"No phone or email"}</small></div><div class="a"><button class="cl-l" data-act="editcust">Edit</button></div></div>${contactRows(d.contacts)}</div>
    ${d.dups.length||d.links.length?`<div class="cl-card"><h3>Possible duplicate profiles</h3>${d.dups.map(x=>`<div class="cl-row"><div><b>${E(x.name||"(no name)")}</b> #${E(x.q)}<small>${E(x.why)} · ${E(tel(x.phone))}${x.email?" · "+E(x.email):""}</small></div><div class="a"><button class="cl-l" data-act="open" data-id="${E(x.id)}" data-tab="profile">Open</button><button class="cl-l" data-act="clpjoin" data-id="${E(x.id)}" data-n="${E(x.name||"")}">Join</button></div></div>`).join("")}
     ${d.links.map(x=>`<div class="cl-row"><div>Joined: #${E(x.qa)} and #${E(x.qb)}<small>${E(x.by||"")}, ${E(when(x.at))}</small></div><div class="a"><button class="cl-l bad" data-act="clunlink" data-a="${E(x.a)}" data-b="${E(x.b)}">Separate</button></div></div>`).join("")}</div>`:""}
    <div class="cl-card"><h3>Recent activity</h3><div class="cl-chips">${kinds.map(k=>`<button class="${C.k===k?"on":""}" data-act="clkind" data-k="${k}">${k==="all"?"All":KN[k]+"s"}</button>`).join("")}</div>
     <div class="cl-act">${shown.map(a=>`<div class="cl-row"><div><b>${ic(ICN[a.k]||"note")} ${E(KN[a.k]||cap1(a.k))}${a.dir?(/^in/i.test(a.dir)?" from customer":" to customer"):""}</b>${qOf(a.opp)?` <a href="#" data-act="open" data-id="${E(a.opp)}">#${E(qOf(a.opp))}</a>`:""}<small>${E(when(a.at))}${a.who?" · "+E(a.who):""}${a.dur?" · "+Math.floor(a.dur/60)+":"+String(a.dur%60).padStart(2,"0"):""}</small>${a.t?`<p>${E(a.t)}</p>`:""}</div></div>`).join("")||'<p class="mut" style="margin:0">Nothing here yet.</p>'}</div>
     ${A.length>shown.length?`<button class="cl-l" data-act="clall" style="margin-top:8px">Show ${A.length-shown.length} more</button>`:""}</div>
   </div></div></div>`;
}
function contactForm(c){c=c||{};
  modal(`<h2>${c.id?"Edit contact":"Add contact"}</h2><div class="grid">${fld("Name","cc_name",c.name||"")}
    <label>Relationship<input id="cc_rel" list="cc_rl" value="${E(c.relation||"")}" placeholder="Spouse, realtor, building manager"></label><datalist id="cc_rl">${["Spouse","Partner","Parent","Son or daughter","Roommate","Realtor","Building manager","Assistant"].map(x=>`<option value="${x}">`).join("")}</datalist>
    ${fld("Phone","cc_phone",c.phone||"","tel")}${fld("Email","cc_email",c.email||"","email")}${fld("Note","cc_note",c.note||"","text","w2")}</div>
    <label class="chk" style="margin-top:10px"><input type="checkbox" id="cc_mv" ${c.on_move?"checked":""}> Show to the crew on moving day (needs a phone number)</label>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="clcsave" data-id="${E(c.id||"")}">Save</button></div>`)}
const setContacts=(id,L)=>{K[id]=L;if(C.opp===id&&C.d)C.d.contacts=L;if(onProfile())drawProfile();cardFill()};
const byId=id=>((K[P.opp.id]||[])).find(x=>x.id===id);
Object.assign(ACT,{
  clretry:()=>{C.opp=null;drawProfile();loadProfile()},
  clkind:el=>{C.k=el.dataset.k;C.all=false;drawProfile()}, clall:()=>{C.all=true;drawProfile()},
  clcnew:()=>contactForm(), clcedit:el=>contactForm(byId(el.dataset.id)),
  clcsave:async el=>{const id=P.opp.id,v=x=>$("#"+x).value.trim(),mv=$("#cc_mv").checked;if(mv&&!v("cc_phone"))return toast("Add a phone number so the crew can call",true);
    el.disabled=true;try{const r=await rpc("contact_save",{opp:id,id:el.dataset.id||null,name:v("cc_name"),relation:v("cc_rel"),phone:v("cc_phone"),email:v("cc_email"),note:v("cc_note"),on_move:mv});closeModal();setContacts(id,r.contacts);toast("Contact saved")}catch(e){el.disabled=false;fail(e)}},
  clcdel:async el=>{const c=byId(el.dataset.id);if(!c||!confirm("Delete "+c.name+" from this customer's contacts?"))return;const id=P.opp.id;try{const r=await rpc("contact_del",{opp:id,id:c.id});setContacts(id,r.contacts);toast("Contact deleted")}catch(e){fail(e)}},
  clpjoin:async el=>{if(!confirm("Join this profile with "+(el.dataset.n||"the other one")+"? Their moves will show together here. You can separate them again."))return;const id=P.opp.id;try{C.d=await rpc("link",{opp:id,other:el.dataset.id});C.opp=id;K[id]=C.d.contacts;drawProfile();toast("Profiles joined")}catch(e){fail(e)}},
  clunlink:async el=>{const id=P.opp.id;try{C.d=await rpc("unlink",{opp:id,a:el.dataset.a,b:el.dataset.b});C.opp=id;K[id]=C.d.contacts;drawProfile();toast("Profiles separated")}catch(e){fail(e)}}
});
/* the Customers list and the search window's customer profiles open the profile, not the last job's Sales tab */
const _lc=ACT.lcopen;if(_lc)ACT.lcopen=el=>el.dataset.id?openOpp(el.dataset.id,"profile"):_lc(el);
const _gs=ACT.gsopen;if(_gs)ACT.gsopen=el=>{if(el.dataset.name===undefined||!el.dataset.id)return _gs(el);if(typeof closeSearch==="function")closeSearch();openOpp(el.dataset.id,"profile")};

/* ---------- Contacts card on the Sales tab ---------- */
function cardHtml(L){return `<h3 style="font-size:15px">Contacts<span class="sp"></span><button class="cl-l" data-act="clcnew">+ Add</button></h3>${L?contactRows(L)||'<p class="mut sml" style="margin:0">Add a spouse, realtor or building manager.</p>':'<p class="mut sml" style="margin:0">Loading…</p>'}`}
function cardFill(){const b=$("#cl_side");if(b&&P&&P.opp)b.innerHTML=cardHtml(K[P.opp.id])}
const asked={};
window.crmContactsCard=o=>{if(!K[o.id]&&!asked[o.id]){asked[o.id]=1;rpc("contacts",{opp:o.id}).then(r=>{K[o.id]=r.contacts;cardFill()}).catch(()=>{K[o.id]=[];cardFill()}).finally(()=>{delete asked[o.id]})}
  return `<div class="cl-card" id="cl_side">${cardHtml(K[o.id])}</div>`};

/* ---------- the estimate the customer got ---------- */
const open=()=>{try{return localStorage.getItem("crm_estview")!=="0"}catch(_){return true}};
async function loadEst(id,ver){try{const d=await restCall("crm_estimate_shown",{p:{opp:id,id:ver||null}},true);if(!P||P.opp.id!==id)return;EV.opp=id;EV.d=d;EV.err=""}catch(e){EV.opp=id;EV.d=null;EV.err=friendly(e)}drawEst()}
function drawEst(){const b=$("#es_box");if(!b||!P||EV.opp!==P.opp.id)return;const d=EV.d;
  if(EV.err){b.innerHTML=`<div class="es"><div class="es-h mut">The sent estimate could not be loaded: ${E(EV.err)}</div></div>`;return}
  if(!d||!d.payload){b.innerHTML="";return}
  const on=open(),t=num(d.payload.total??d.payload.est_total),chg=d.kept&&d.now_total!=null&&Math.abs(num(d.now_total)-t)>0.005,hourly=(d.payload.estimate||{}).method==="hourly";
  b.innerHTML=`<div class="es"><div class="es-h"><b>What the customer sees</b>
    ${d.list.length>1?`<select data-chg="esver" aria-label="Which sent estimate">${d.list.map(x=>`<option value="${E(x.id)}" ${x.id===d.id?"selected":""}>Sent ${E(when(x.at))}${hourly?"":", "+money(x.total)}</option>`).join("")}</select>`:`<span>Sent ${E(when(d.at))}${d.sm?" from Smart Moving":""}</span>`}
    ${hourly?"":`<span>${money(t)}</span>`}<span class="mut">${d.signed_at?"Signed "+E(when(d.signed_at)):d.viewed_at?"Opened "+E(when(d.viewed_at)):"Not opened yet"}</span><span class="sp"></span>
    ${on?'<button class="cl-l" data-act="esbig">Full height</button>':""}<button class="cl-l" data-act="estoggle">${on?"Hide":"Show"}</button></div>
    ${chg?`<div class="es-w">The estimate was changed after this was sent. It is ${money(d.now_total)} now, and the customer's link shows the new price.</div>`:!d.kept?`<div class="es-w">${d.sm?"This one was sent from Smart Moving, so this is the CRM's version of the estimate as it is today.":"No copy was kept when this was sent, so this is the estimate as it is today. Every estimate sent from now on is kept exactly."}</div>`:""}
    ${on?'<iframe title="The estimate as the customer sees it" src="?estview=1"></iframe>':""}</div>`;
  if(on)window.__estView={token:d.token,payload:d.payload}}
Object.assign(ACT,{
  estoggle:()=>{try{localStorage.setItem("crm_estview",open()?"0":"1")}catch(_){}drawEst()},
  esbig:el=>{const b=el.closest(".es").classList.toggle("big");el.textContent=b?"Smaller":"Full height"},
  esshow:el=>{try{localStorage.setItem("crm_estview","1")}catch(_){}loadEst(P.opp.id,el.dataset.id).then(()=>{const b=$("#es_box");if(b)b.scrollIntoView({behavior:"smooth",block:"start"})})}
});
CHG.esver=el=>loadEst(P.opp.id,el.value);
/* used by salestab.js on the email or text that carried the estimate */
window.crmEstVersion=act=>{const x=EV.d&&P&&EV.opp===P.opp.id&&(EV.d.list||[]).find(v=>v.act===act);return x?`<div><button class="cl-l" data-act="esshow" data-id="${E(x.id)}">See the estimate that was sent</button></div>`:""};

const _r=window.renderOpp;
window.renderOpp=function(){_r.apply(this,arguments);const ob=$("#obody");if(!ob||!P||!P.opp)return;
  if(ST.otab==="profile"){drawProfile();loadProfile()}
  if(ST.otab==="sales"&&MODE==="rest"){const b=document.createElement("div");b.id="es_box";const slot=$("#es_slot");if(slot)slot.appendChild(b);else ob.insertBefore(b,ob.firstChild);
    if(EV.opp===P.opp.id&&EV.d&&!EV.err)drawEst();const had=EV.opp===P.opp.id&&EV.d?JSON.stringify([EV.d.id,EV.d.list,EV.d.now_total,EV.d.viewed_at,EV.d.signed_at]):null,id=P.opp.id;
    restCall("crm_estimate_shown",{p:{opp:id}},true).then(d=>{if(!P||P.opp.id!==id)return;const now=JSON.stringify([d.id,d.list,d.now_total,d.viewed_at,d.signed_at]);EV.opp=id;EV.d=d;EV.err="";if(now!==had||!$("#es_box .es"))drawEst()}).catch(e=>{if(had)return;EV.opp=id;EV.d=null;EV.err=friendly(e);drawEst()})}
};
})();
