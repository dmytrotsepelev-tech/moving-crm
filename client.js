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
/* the day in San Diego of a moment in time */
const pday=t=>{const d=new Date(t);return !t||isNaN(d)?"":day(d.toLocaleDateString("en-CA",{timeZone:TZ}))};
const cap1=s=>String(s||"").toLowerCase().replace(/(^|[\s-])([a-z])/g,(m,a,b)=>a+b.toUpperCase());

const css=document.createElement("style");css.textContent=`
.cl{max-width:1452px;margin:0 auto}.cl-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:14px 0}
.cl-card{background:var(--panel);border:1px solid var(--line);border-radius:6px;box-shadow:var(--shadow);padding:16px 18px;margin-bottom:14px;min-width:0}
.cl-k .cl-card{margin:0}.cl-k small{display:block;color:var(--muted);font-size:12.5px;margin-bottom:4px}.cl-k b{font-size:20px;font-weight:500;overflow-wrap:anywhere}.cl-k span{display:block;color:var(--muted);font-size:13px;margin-top:3px;overflow-wrap:anywhere}
.cl-g{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:14px;align-items:start}
.cl-card h3{margin:0 0 10px;font-size:17px;font-weight:500;display:flex;align-items:center;gap:8px}.cl-card h3 .n{color:var(--muted);font-size:13px}.cl-card h3 .sp{flex:1}
.cl-l{background:none;border:0;padding:0;color:var(--link);font:inherit;font-size:13.5px;cursor:pointer}.cl-l:hover{text-decoration:underline}.cl-l.bad{color:var(--bad)}
.cl-row{display:flex;gap:12px;align-items:flex-start;border-top:1px solid var(--line);padding:10px 0}.cl-row:first-of-type{border-top:0}.cl-row>div:first-child{flex:1;min-width:0;overflow-wrap:anywhere}
.cl-row small{display:block;color:var(--muted);font-size:12.5px}.cl-row .a{display:flex;gap:12px;flex:none}.cl-row .a svg{width:18px;height:18px;display:block}
@media(min-width:981px){#view .cl .cl-g{grid-template-columns:calc(25% - 12px) minmax(0,1fr)}}
#view .owrap:has(.cl-g) .sh-name>a{color:var(--text);pointer-events:none}
.cl-tag{display:inline-block;background:var(--accent-soft);color:var(--link);border-radius:10px;font-size:11.5px;padding:1px 8px;margin-left:6px}
.cl-act{max-height:640px;overflow:auto}.cl-act p{margin:3px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13.5px;max-height:6em;overflow:hidden}
.cl-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}.cl-chips button{border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:14px;padding:4px 11px;font:inherit;font-size:12.5px;cursor:pointer}.cl-chips button.on{background:var(--accent-soft);color:var(--link);border-color:transparent}
.cl-t{overflow-x:auto}.cl-t table{width:100%}.cl-t td,.cl-t th{white-space:nowrap}
.es{background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:var(--shadow);margin-bottom:14px;overflow:hidden}
.es-h{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:11px 16px;font-size:13.5px}.es-h b{font-size:15px;font-weight:600}.es-h .sp{flex:1}.es-h select{width:auto;padding:4px 8px}
.es-w{padding:8px 16px;background:var(--panel2);border-top:1px solid var(--line);font-size:13px}
.es iframe{display:block;width:100%;height:340px;border:0;border-top:1px solid var(--line);background:#fff}.es.big iframe{height:calc(100vh - 150px)}
.cl-ck svg{width:20px;height:20px;display:block}.cl-h{display:grid;grid-template-columns:minmax(0,130px) 13px minmax(0,1fr);gap:0 14px;font-size:14px}.cl-hl{text-align:right;color:var(--muted);padding-bottom:22px;font-size:13px;overflow-wrap:anywhere}.cl-hl b{display:block;color:var(--text);font-weight:500}.cl-hl span{display:block}.cl-h>i{position:relative;display:block}.cl-h>i:before{content:"";position:absolute;left:6px;top:0;bottom:0;width:1px;background:var(--line)}.cl-h>i:after{content:"";position:absolute;left:1px;top:4px;width:11px;height:11px;border-radius:50%;background:var(--link)}.cl-hr{padding-bottom:22px;min-width:0}.cl-hr p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}.cl-hr b{font-weight:500}
#modal .nl-side>.grid>.w2{grid-column:1/-1}.cl-xo{width:14px;height:14px;margin-left:5px;vertical-align:-2px}.cl-pp svg{width:22px;height:22px;display:block}.cl-pan h4{margin:22px 0 6px;font-size:16px;font-weight:500}
@media(max-width:980px){.cl-k{grid-template-columns:1fr 1fr}.cl-g{grid-template-columns:1fr}}
@media(max-width:520px){.cl-k{grid-template-columns:1fr}.cl-row{flex-wrap:wrap}}`;document.head.appendChild(css);

/* ---------- profile page ---------- */
const ICN={call:"phone",text:"sms",email:"mail",note:"note",voicemail:"phone",payment:"money",status:"edit",created:"plus"};
const KN={call:"Call",text:"Text",email:"Email",note:"Note",voicemail:"Voicemail",payment:"Payment",status:"Change",created:"Created",claim:"Claim",ticket:"Ticket",storage:"Storage"};
const onProfile=()=>ST.otab==="profile"&&P&&P.opp&&(location.hash||"").slice(1)==="opp";
async function loadProfile(){const id=P.opp.id;if(C.who!==id){C.who=id;C.k="all";C.all=false}
  try{const d=await rpc("get",{opp:id});if(!P||P.opp.id!==id)return;C.opp=id;C.d=d;C.err="";K[id]=d.contacts}catch(e){C.opp=id;C.err=friendly(e)}
  if(onProfile())drawProfile()}
const PT=["Mobile","Home","Office","Other"],cPhones=c=>[...(c.phone?[{n:c.phone,type:c.phone_type}]:[]),...(Array.isArray(c.phones)?c.phones:[])].filter(x=>x&&x.n);
const pSel=(id,v)=>`<label>Phone Type<select ${id}>${[...new Set([...PT,v].filter(Boolean))].map(t=>`<option ${t===(v||"Mobile")?"selected":""}>${E(t)}</option>`).join("")}</select></label>`;
const pRow=x=>`<label>Phone Number<input type="tel" class="cc_pn" value="${E(x.n||"")}" placeholder="(###) ###-####"></label>${pSel('class="cc_pt"',x.type||"Home")}`;
/* scope "job": a person for one job only (added on the job); the rest belong to the customer */
function contactRows(L,q){return L.map(c=>`<div class="cl-row"><div><b>${E(c.name)}</b>${c.relation?` <span class="mut">${E(c.relation)}</span>`:""}${q&&q(c)?` <span class="mut">#${E(q(c))}</span>`:""}${c.consignee?'<span class="cl-tag">Consignee</span>':""}${c.on_move?'<span class="cl-tag">Crew sees this</span>':""}
   <small>${[...cPhones(c).map((x,i,a)=>`${x.type&&(a.length>1||x.type!=="Mobile")?E(x.type)+" ":""}<a href="tel:${E(String(x.n).replace(/[^\d+]/g,""))}">${E(tel(x.n))}</a>`),c.email?`<a href="mailto:${E(c.email)}">${E(c.email)}</a>`:""].filter(Boolean).join(" · ")}</small>${c.note?`<small>${E(c.note)}</small>`:""}</div>
   <div class="a"><button class="cl-l" data-act="clcedit" data-id="${E(c.id)}" title="Edit contact" aria-label="Edit contact">${ic("edit")}</button></div></div>`).join("")}
function drawProfile(){
  const box=$("#obody");if(!box)return;const o=P.opp,d=C.opp===o.id?C.d:null;
  if(!d){box.innerHTML=C.opp===o.id&&C.err?`<div class="banner bad" style="margin-top:14px">${E(C.err)} <button class="btn sm" data-act="clretry">Try again</button></div>`:'<p class="mut" style="padding:18px 0">Loading the customer profile…</p>';return}
  /* one number for the customer, as in Smart Moving: the charges of finished moves minus every payment on every job */
  const J=d.jobs,done=J.filter(j=>["completed","closed"].includes(j.st)||(j.st==="booked"&&j.sd&&j.sd<d.today)),due=done.map(j=>({j,a:num(j.tot)-num(j.paid)})).filter(x=>x.a>1).sort((a,b)=>b.a-a.a),raw=done.reduce((s,j)=>s+num(j.tot),0)-J.reduce((s,j)=>s+num(j.paid),0),sum=Math.abs(raw)<=1?0:raw;
  const nx=J.filter(j=>j.st==="booked"&&j.sd&&j.sd>=d.today).sort((a,b)=>a.sd<b.sd?-1:1)[0],spent=done.reduce((s,j)=>s+num(j.tot),0),first=J[J.length-1]||{};
  /* the street line usually has the city already */
  const addr=(a,b)=>{const c=String(b||"").replace(/\s*\d{5}.*$/,"").trim().toLowerCase();return a&&(!c||String(a).toLowerCase().includes(c))?a:[a,cap1(b)].filter(Boolean).join(", ")},cur=J.find(j=>j.id===o.id)||J[0]||{};
  const SH=C.shut=C.shut||{},AR='<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
  /* a card with an arrow that closes it, as on Smart Moving's customer page */
  const sec=(k,t,body)=>`<div class="cl-card cl-acc${SH[k]?" shut":""}"><h3><button data-act="clsec" data-k="${k}" aria-expanded="${!SH[k]}">${t}<span class="sp"></span>${AR}</button></h3><div class="cl-bd">${body}</div></div>`;
  const none=t=>`<p class="mut cl-none">${t}</p>`,tbl=(H,R)=>`<div class="cl-tb"><table class="tight"><thead><tr>${H.map(h=>`<th class="thsort${h[0]==="$"?" r":""}">${h.replace("$","")}</th>`).join("")}</tr></thead><tbody>${R.join("")}</tbody></table></div>`,mon=v=>v==null?"--":money(v);
  const dOpen=x=>{const a=new Date(x.at),b=x.closed?new Date(x.closed):new Date(d.today);return isNaN(a)?"--":Math.max(0,Math.round((b-a)/864e5))},real=j=>["booked","completed","closed"].includes(j.st);
  const kinds=["all","call","text","email","note"],A=d.activity.filter(a=>C.k==="all"||a.k===C.k||(C.k==="call"&&a.k==="voicemail")),shown=C.all?A:A.slice(0,25),qOf=id=>(J.find(j=>j.id===id)||{}).q;
  const act=shown.map(a=>`<div class="cl-row"><div title="${E(a.t||"")}"><p>${E((a.t||"").replace(/\s+/g," ").trim()||(KN[a.k]||cap1(a.k)))}</p><small>${E(KN[a.k]||cap1(a.k))}${a.who?" · "+E(a.who):""}${a.dur?" · "+Math.floor(a.dur/60)+":"+String(a.dur%60).padStart(2,"0"):""}${qOf(a.opp)?` · <a href="#" data-act="open" data-id="${E(a.opp)}">#${E(qOf(a.opp))}</a>`:""}</small><small>${E(when(a.at))}</small></div></div>`).join("")||'<p class="mut" style="margin:0">Nothing here yet.</p>';
  box.innerHTML=`<div class="cl"><div class="cl-k">
    <div class="cl-card" title="${due.length?"Owed on "+due.map(x=>"#"+E(x.j.q)).join(", "):sum<0?"Paid more than the finished moves cost, or a deposit on a coming move":"Nothing owed on finished moves"}"><small>Outstanding Balance</small><b class="${sum>0?"bad":"ok"}">${sum>0&&due.length?`<a href="#" data-act="open" data-id="${E(due[0].j.id)}" data-tab="accounting">${money(sum)}</a>`:money(sum)}</b></div>
    <div class="cl-card"><small>Address</small><b>${E(addr(cur.faddr,cur.from)||"--")}</b></div>
    <div class="cl-card"><small>Upcoming Move</small>${nx?`<b><a href="#" data-act="open" data-id="${E(nx.id)}">${E(day(nx.sd))}</a></b>`:"<b>--</b>"}</div>
    <div class="cl-card" title="Customer since ${E(day(first.created))}, ${done.length} move${done.length===1?"":"s"}, ${money0(spent)}"><small>Lead Source</small><b>${E(first.src||o.source||"--")}</b></div></div>
   <div class="cl-g"><div>
    ${sec("opps","Opportunities",tbl(["Quote Number","Status","Service Date","Type","Move Size","$Estimate Amount","$Invoice Amount","$Total Payments","$Balance"],J.map(j=>`<tr class="row" data-act="open" data-id="${E(j.id)}"><td><a href="#" ${j.id===o.id?'data-act="otab" data-t="sales"':`data-act="open" data-id="${E(j.id)}"`}>${E(j.q)}${XO}</a></td><td>${bdg(j.st)}</td><td>${E(day(j.sd)||"--")}</td><td title="${E([cap1(j.from),cap1(j.to)].filter(Boolean).join(" to "))}">${E(j.svc||"Moving")}</td><td>${E(j.siz||"--")}</td><td class="r">${mon(j.est)}</td><td class="r">${mon(j.act)}</td><td class="r">${money(j.paid||0)}</td><td class="r">${real(j)?money(num(j.tot)-num(j.paid)):"--"}</td></tr>`)))}
    ${sec("stor","Storage Accounts",d.storage.length?tbl(["Account Number","Status","Warehouse","Date In","Date Out","$Monthly Total"],d.storage.map(x=>`<tr class="row" data-act="stacct" data-id="${E(x.id)}"><td><a href="#" data-act="stacct" data-id="${E(x.id)}">${E(x.no||"--")}</a></td><td>${E(cap1(x.st||""))}</td><td>${E(x.wh||"--")}</td><td>${E(day(x.in)||"--")}</td><td>${E(day(x.out)||"--")}</td><td class="r">${money(x.mon)}</td></tr>`)):none("There are no storage accounts for this customer"))}
    ${sec("supp","Customer Support",d.tickets.length?tbl(["Ticket Number","Status","Subject","Type","Assigned To","Created"],d.tickets.map(x=>`<tr class="row" data-act="svopen" data-id="${E(x.id)}"><td><a href="#" data-act="svopen" data-id="${E(x.id)}">${E(x.no||"--")}</a></td><td>${E(x.st||"")}</td><td>${E(x.name||"--")}</td><td>${E(x.type||"--")}</td><td>${E(x.who||"--")}</td><td>${E(pday(x.at))}</td></tr>`)):none("There are no customer support requests"))}
    ${sec("clm","Claims",d.claims.length?tbl(["Claim Number","Lifecycle","Status","Assigned To","Claim Received Date","Days Open","Acknowledged","$Claim Amount","$Settlement Amount"],d.claims.map(x=>`<tr class="row" data-act="clopen" data-id="${E(x.id)}"><td><a href="#" data-act="clopen" data-id="${E(x.id)}">${E(x.no||"--")}</a></td><td>${x.closed||/closed|settled|denied/i.test(x.st||"")?"Closed":x.ack?"Open":"New"}</td><td>${E(x.st||"--")}</td><td>${E(x.who||"--")}</td><td>${E(day(x.at)||"--")}</td><td>${dOpen(x)}</td><td>${x.ack?"Yes":"No"}</td><td class="r">${mon(x.req)}</td><td class="r">${mon(x.paid)}</td></tr>`)):none("There are no claims for this customer"))}
    ${d.cards?sec("cards","Saved Payment Methods",d.cards.length?tbl(["Card","Expires","Quote Number","Saved"],d.cards.map(x=>`<tr><td>${E(cap1(x.brand||"Card"))} •••• ${E(x.last4||"----")}</td><td>${x.m?E(String(x.m).padStart(2,"0")+"/"+x.y):"--"}</td><td>${E(x.q||"--")}</td><td>${E(pday(x.at)||"--")}</td></tr>`)):none("There are no saved payment methods for this customer")):""}
    ${d.dups.length||d.links.length?sec("dup","Possible Duplicate Profiles",d.dups.map(x=>`<div class="cl-row"><div><b>${E(x.name||"(no name)")}</b> #${E(x.q)}<small>${E(x.why)} · ${E(tel(x.phone))}${x.email?" · "+E(x.email):""}</small></div><div class="a"><button class="cl-l" data-act="open" data-id="${E(x.id)}" data-tab="profile">Open</button><button class="cl-l" data-act="clpjoin" data-id="${E(x.id)}" data-n="${E(x.name||"")}">Join</button></div></div>`).join("")+
     d.links.map(x=>`<div class="cl-row"><div>Joined: #${E(x.qa)} and #${E(x.qb)}<small>${E(x.by||"")}, ${E(when(x.at))}</small></div><div class="a"><button class="cl-l bad" data-act="clunlink" data-a="${E(x.a)}" data-b="${E(x.b)}">Separate</button></div></div>`).join("")):""}
    ${sec("rev","Reviews",(d.ratings.map(x=>`<div class="cl-row"><div><b>${E(x.r)} of 5</b> ${E(x.src||"")}<small>${E(day(x.at))}</small>${x.c?E(x.c):""}</div></div>`).join("")||none("There are no reviews from this customer"))+'<button class="cl-l" data-act="sxreview" style="margin-top:10px">Send review request</button>')}
   </div><div>
    <div class="cl-card"><h3>Contacts<span class="sp"></span><button class="cl-l cl-pp" data-act="clclist" title="Additional Contacts" aria-label="Additional Contacts">${ic("users")}</button></h3>
     <div class="cl-row"><div><b>${E(d.primary||d.name||"(no name)")} (Primary)</b><small>${[d.phone?`<a href="tel:${E(String(d.phone).replace(/[^\d+]/g,""))}">${E(tel(d.phone))}</a>`:"",d.email?`<a href="mailto:${E(d.email)}">${E(d.email)}</a>`:""].filter(Boolean).join(" · ")||"No phone or email"}</small></div><div class="a"><button class="cl-l" data-act="editcust" title="Edit customer" aria-label="Edit customer">${ic("edit")}</button></div></div>
     ${contactRows(d.contacts.filter(c=>c.scope!=="job"))}
     <h4>Opportunity Contacts</h4>${contactRows(d.contacts.filter(c=>c.scope==="job"),c=>qOf(c.opp_id))||'<p class="cl-nc">No opportunity contacts.</p>'}</div>
    <div class="cl-card cl-ra"><h3>${d.v2?"":ic("clock")}Recent Activity<span class="sp"></span><select data-chg="clkind" aria-label="Show">${kinds.map(k=>`<option value="${k}" ${C.k===k?"selected":""}>${k==="all"?"All":KN[k]+"s"}</option>`).join("")}</select>${d.v2?`<button class="cl-l cl-ck" data-act="clhist" title="Customer Activity" aria-label="Customer Activity">${ic("clock")}</button>`:""}</h3>
     <div class="cl-act">${act}</div>
     ${A.length>shown.length?`<button class="cl-l" data-act="clall" style="margin-top:8px">Show ${A.length-shown.length} more</button>`:""}</div>
    ${mcCard(d)}
   </div></div></div>`;
}
/* Mailchimp, as at the bottom of Smart Moving's customer page. Reading only: leaving the list is done in Mailchimp or by the customer */
function mcCard(d){if(!("mc" in d)||!d.email)return "";const m=d.mc,g=m&&Array.isArray(m.tags)?m.tags.map(t=>typeof t==="string"?t:(t&&t.name)||"").filter(Boolean):[];
  return `<div class="cl-card" style="margin-top:14px"><h3>Mailchimp<span class="sp"></span>${m?`<span class="cl-tag">${E(cap1(m.st||""))}</span>`:""}</h3>${m?`<div class="cl-row"><div>Last Synced At<small>${E(when(m.at)||"--")}</small></div></div><div class="cl-row"><div>Info Sent<small>${E(g.join(", ")||"No tags")}</small></div></div>`:'<p class="mut" style="margin:0">This email is not on the Mailchimp list.</p>'}</div>`}
const side=(t,body,foot)=>{const m=modal(`<div class="nl-h"><b>${E(t)}</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div>${body}<div class="nl-foot">${foot}</div>`),b=m.querySelector(".mbox");if(b)b.classList.add("nl-side")};
const XO='<svg class="cl-xo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>';
function contactForm(c){c=c||{};
  side(c.id?"Edit "+c.name:"Add Contact",`<div class="grid">${fld("Name *","cc_name",c.name||"","text","w2")}${fld("Email Address","cc_email",c.email||"","email","w2")}${fld("Phone Number","cc_phone",c.phone||"","tel")}${pSel('id="cc_ptype"',c.phone_type)}</div>
    <div class="grid" id="cc_more">${(Array.isArray(c.phones)?c.phones:[]).map(pRow).join("")}</div>
    <button class="btn link" data-act="clcphone" style="padding-left:0;align-self:flex-start">+ Add Phone</button>
    ${onProfile()&&C.d&&C.d.v2&&c.scope!=="job"?'<label class="chk" style="margin-top:4px"><input type="checkbox" id="cc_pr"> Primary Contact</label>':""}
    <label class="chk" style="margin:10px 0 14px" title="The person who receives the delivery"><input type="checkbox" id="cc_co" ${c.consignee?"checked":""}> Mark as Consignee</label>
    <div class="grid"><label class="w2">Relationship<input id="cc_rel" list="cc_rl" value="${E(c.relation||"")}" placeholder="Spouse, realtor, building manager"></label><datalist id="cc_rl">${["Spouse","Partner","Parent","Son or daughter","Roommate","Realtor","Building manager","Assistant"].map(x=>`<option value="${x}">`).join("")}</datalist>
    ${fld("Note","cc_note",c.note||"","text","w2")}</div>
    <label class="chk" style="margin-top:10px"><input type="checkbox" id="cc_mv" ${c.on_move?"checked":""}> Show to the crew on moving day (needs a phone number)</label>
    ${c.id?`<button class="cl-l bad" data-act="clcdel" data-id="${E(c.id)}" style="align-self:flex-start;margin:16px 0">Delete this contact</button>`:""}`,
    `<button class="btn link" data-act="${C.pan?"clclist":"closemodal"}">Cancel</button><button class="btn pri" data-act="clcsave" data-id="${E(c.id||"")}">${c.id?"Update Contact":"Add Contact"}</button>`)}
/* Additional Contacts: the list beside the page, with Add New, as on Smart Moving's customer page */
function contactList(){const d=C.d;if(!d)return;C.pan=true;const qOf=id=>(d.jobs.find(j=>j.id===id)||{}).q;
  side("Additional Contacts",`<div class="cl-pan">${contactRows(d.contacts.filter(c=>c.scope!=="job"))||"<p>There are no additional customer profile contacts.</p>"}<h4>Opportunity Contacts:</h4>${contactRows(d.contacts.filter(c=>c.scope==="job"),c=>qOf(c.opp_id))||"<p>There are no opportunity contacts.</p>"}</div>`,
    '<button class="btn link" data-act="closemodal">Close</button><button class="btn pri" data-act="clcadd">Add New</button>')}
/* ---------- Customer Activity: the full history beside the page, for everything, one job or one claim ---------- */
const H={rec:"",rows:[],more:false,run:0};
const histClose=()=>{const w=$("#cl_hist");if(w)w.remove()};
const HD={weekday:"short",month:"short",day:"numeric",year:"numeric",timeZone:TZ},HT={hour:"numeric",minute:"2-digit",timeZone:TZ};
function histDraw(){const b=$("#cl_hb");if(!b)return;
  b.innerHTML=(H.rows.map(a=>{const t=new Date(a.at),L=String(a.t||"").trim()||KN[a.k]||cap1(a.k),dir=/^in/i.test(a.dir||"")?"Incoming ":/^out/i.test(a.dir||"")?"Outgoing ":"";
    return `<div class="cl-h"><div class="cl-hl"><b>${E(t.toLocaleDateString("en-US",HD))}</b>${E(t.toLocaleTimeString("en-US",HT))}${a.who?`<span>${E(a.who)}</span>`:""}</div><i></i><div class="cl-hr">${["call","text","email","voicemail","note"].includes(a.k)?`<b>${dir}${dir?KN[a.k].toLowerCase():KN[a.k]}</b>`:""}<p>${E(L)}</p></div></div>`}).join("")||'<p class="mut">Nothing here yet.</p>')+(H.busy?'<p class="mut">Loading…</p>':H.more?'<button class="btn" data-act="clhmore">Load more</button>':"")}
async function histLoad(add){const id=P.opp.id,run=++H.run;H.busy=true;if(!add)H.rows=[];histDraw();
  try{const r=await rpc("activity",{opp:id,rec:H.rec||null,before:add&&H.rows.length?H.rows[H.rows.length-1].at:null});if(run!==H.run)return;H.rows=H.rows.concat(r.rows||[]);H.more=(r.rows||[]).length>=100}catch(e){if(run===H.run)fail(e)}
  if(run===H.run){H.busy=false;histDraw()}}
document.addEventListener("keydown",e=>{if(e.key==="Escape")histClose()});
CHG.clhrec=el=>{H.rec=el.value;histLoad()};
Object.assign(ACT,{clhclose:histClose,clhmore:()=>histLoad(true),clhist:()=>{const d=C.d;if(!d)return;histClose();H.rec="";const w=document.createElement("div");w.id="cl_hist";w.className="st-dr";
  w.innerHTML=`<div class="st-drb" role="dialog" aria-modal="true" aria-label="Customer Activity"><div class="st-drh"><h2>Customer Activity</h2><button class="btn link" data-act="clhclose" aria-label="Close">×</button></div><div class="st-drc"><select data-chg="clhrec" aria-label="Show"><option value="">All Activity</option><option value="opps">All Opportunities</option><option value="claims">All Claims</option>${d.jobs.map(j=>`<option value="${E(j.id)}">Opp #${E(j.q)}</option>`).join("")}${d.claims.map(c=>`<option value="${E(c.id)}">Claim #${E(c.no||"")}</option>`).join("")}</select><div id="cl_hb"></div></div></div>`;
  w.addEventListener("mousedown",e=>{if(e.target===w)histClose()});document.body.appendChild(w);histLoad()}});
const setContacts=(id,L)=>{K[id]=L;if(C.opp===id&&C.d)C.d.contacts=L;if(onProfile())drawProfile();cardFill()};
const byId=id=>((K[P.opp.id]||[])).find(x=>x.id===id);
Object.assign(ACT,{
  clretry:()=>{C.opp=null;drawProfile();loadProfile()},
  clsec:el=>{const k=el.dataset.k,S=C.shut=C.shut||{};S[k]=!S[k];el.closest(".cl-card").classList.toggle("shut",S[k]);el.setAttribute("aria-expanded",!S[k])}, clall:()=>{C.all=true;drawProfile()},
  clcnew:()=>{C.pan=false;contactForm()}, clcadd:()=>contactForm(), clcphone:()=>{const b=$("#cc_more");if(!b)return;if(b.querySelectorAll(".cc_pn").length>=5)return toast("Up to 5 other numbers",true);b.insertAdjacentHTML("beforeend",pRow({}));const a=b.querySelectorAll(".cc_pn");a[a.length-1].focus()}, clclist:()=>contactList(), clcedit:el=>{C.pan=!!el.closest(".cl-pan");contactForm(byId(el.dataset.id))},
  clcsave:async el=>{const id=P.opp.id,v=x=>$("#"+x).value.trim(),mv=$("#cc_mv").checked,pr=!!($("#cc_pr")||{}).checked;if(pr&&!v("cc_phone")&&!v("cc_email"))return toast("The primary contact needs a phone number or an email",true);if(mv&&!v("cc_phone"))return toast("Add a phone number so the crew can call",true);
    if(!v("cc_name"))return toast("Type the contact's name",true);
    const ty=[...document.querySelectorAll("#cc_more .cc_pt")],more=[...document.querySelectorAll("#cc_more .cc_pn")].map((x,i)=>({n:x.value.trim(),type:ty[i].value})).filter(x=>x.n);
    if(more.some(x=>x.n.replace(/\D/g,"").length<10))return toast("One of the other phone numbers is too short",true);if(more.length&&!v("cc_phone"))return toast("Fill in the first phone number too",true);
    el.disabled=true;try{const r=await rpc("contact_save",{opp:id,scope:onProfile()?"profile":"job",id:el.dataset.id||null,name:v("cc_name"),relation:v("cc_rel"),phone:v("cc_phone"),phone_type:$("#cc_ptype").value,phones:more,consignee:$("#cc_co").checked,email:v("cc_email"),note:v("cc_note"),on_move:mv,...(pr?{primary:true}:{})});closeModal();setContacts(id,r.contacts);if(pr){C.opp=null;await openOpp(id,"profile")}else if(C.pan&&onProfile())contactList();toast("Contact saved")}catch(e){el.disabled=false;fail(e)}},
  clcdel:async el=>{const c=byId(el.dataset.id);if(!c||!confirm("Delete "+c.name+" from this customer's contacts?"))return;const id=P.opp.id;try{const r=await rpc("contact_del",{opp:id,id:c.id});closeModal();setContacts(id,r.contacts);if(C.pan&&onProfile())contactList();toast("Contact deleted")}catch(e){fail(e)}},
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
CHG.clkind=el=>{C.k=el.value;C.all=false;drawProfile()};
/* used by salestab.js on the email or text that carried the estimate */
window.crmEstVersion=act=>{const x=EV.d&&P&&EV.opp===P.opp.id&&(EV.d.list||[]).find(v=>v.act===act);return x?`<div><button class="cl-l" data-act="esshow" data-id="${E(x.id)}">See the estimate that was sent</button></div>`:""};

const _r=window.renderOpp;
window.renderOpp=function(){_r.apply(this,arguments);const ob=$("#obody");if(!ob||!P||!P.opp)return;
  if(ST.otab==="profile"){drawProfile();loadProfile()}
  /* the menu marks Customers while a customer's page is open */
  if((location.hash||"").slice(1)==="opp"){const pr=ST.otab==="profile",m=x=>document.querySelector(`#rail a[data-r="${x}"]`),c=m("customers"),s=m("sales");if(c)c.classList.toggle("on",pr);if(s)s.classList.toggle("on",!pr)}
  if(ST.otab==="sales"&&MODE==="rest"){const b=document.createElement("div");b.id="es_box";const slot=$("#es_slot");if(slot)slot.appendChild(b);else ob.insertBefore(b,ob.firstChild);
    if(EV.opp===P.opp.id&&EV.d&&!EV.err)drawEst();const had=EV.opp===P.opp.id&&EV.d?JSON.stringify([EV.d.id,EV.d.list,EV.d.now_total,EV.d.viewed_at,EV.d.signed_at]):null,id=P.opp.id;
    restCall("crm_estimate_shown",{p:{opp:id}},true).then(d=>{if(!P||P.opp.id!==id)return;const now=JSON.stringify([d.id,d.list,d.now_total,d.viewed_at,d.signed_at]);EV.opp=id;EV.d=d;EV.err="";if(now!==had||!$("#es_box .es"))drawEst()}).catch(e=>{if(had)return;EV.opp=id;EV.d=null;EV.err=friendly(e);drawEst()})}
};
})();
