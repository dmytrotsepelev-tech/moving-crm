/* Commercial accounts (Dec 26, 2026), like Smart Moving's accounts: one page for a company that books many moves.
   - Customers page, "Commercial Accounts" on the left (#accounts): every account with its moves, revenue, balance and what is past due.
   - Account page: billing contact, payment terms, other contacts, all moves with their PO number, a statement to print.
   - Job's Sales tab: a card that shows the account, or adds the job to one.
   RPC crm_accounts. Nothing here sends a message or changes the job itself. Loaded after client.js. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof VIEWS==="undefined"){console.warn("accounts.js: CRM not ready");return}
const E=s=>esc(s==null?"":String(s)),A={id:"",d:null,arch:false,q:"",find:[]},J={};
const rpc=(action,p)=>restCall("crm_accounts",{action,p:p||{}},true);
const day=t=>t?sdate(String(t).slice(0,10)):"",v=x=>{const e=$("#"+x);return e?e.value.trim():""};
const tel=s=>{const d=String(s||"").replace(/\D/g,"").slice(-10);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(s||"")};
const telA=s=>s?`<a href="tel:${E(String(s).replace(/[^\d+]/g,""))}">${E(tel(s))}</a>`:"",mailA=s=>s?`<a href="mailto:${E(s)}">${E(s)}</a>`:"";
const cap=s=>String(s||"").toLowerCase().replace(/(^|[\s-])([a-z])/g,(m,a,b)=>a+b.toUpperCase());
const STN={lead:"Lead",opportunity:"Opportunity",booked:"Booked",completed:"Completed",closed:"Closed",cancelled:"Cancelled",lost:"Lost",bad_lead:"Bad lead"};
const TERMS=[[0,"Due on moving day"],[7,"Net 7"],[15,"Net 15"],[30,"Net 30"],[45,"Net 45"],[60,"Net 60"]],term=n=>(TERMS.find(t=>t[0]===+n)||[0,"Net "+n])[1];
const KINDS=["Apartment community","Designer or stager","Office or business","Property manager","Realtor","Senior living","Storage facility","Other"];
const num=x=>+x||0,addD=(d,n)=>{const x=new Date(String(d).slice(0,10)+"T12:00:00Z");x.setUTCDate(x.getUTCDate()+ +n);return x.toISOString().slice(0,10)};
const done=j=>["completed","closed"].includes(j.st),bal=j=>done(j)?Math.max(0,Math.round((num(j.tot)-num(j.paid))*100)/100):0;
const nav=()=>$$("#rail a").forEach(a=>a.classList.toggle("on",a.dataset.r==="customers")),here=()=>(location.hash||"").slice(1)==="accounts";
const fld=(l,id,val,type="text",cls="")=>`<label class="${cls}">${l}<input id="${id}" type="${type}" value="${E(val)}"></label>`;

const css=document.createElement("style");css.textContent=`
.ca-t{overflow-x:auto}.ca-t table{width:100%}.ca-t .r{text-align:right}.ca-t td{overflow-wrap:break-word}.ca-t td small{display:block;color:var(--muted)}
.ca-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px}.ca-bar input[type=search]{flex:1;min-width:180px;max-width:360px}
.ca-past{color:var(--bad)}.ca-f{max-height:320px;overflow:auto;border:1px solid var(--line);border-radius:6px;margin-top:10px}.ca-f label{display:flex;gap:10px;align-items:flex-start;padding:8px 10px;border-top:1px solid var(--line);font-weight:400;color:var(--text)}.ca-f label:first-child{border-top:0}.ca-f input{width:auto;margin-top:3px}
.ca .cl-g table.tight th,.ca .cl-g table.tight td{padding-left:7px;padding-right:7px}@media(max-width:900px){.ca .cl-k{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.ca .cl-k .cl-card{padding:12px}}
.ca-f small{display:block;color:var(--muted)}`;document.head.appendChild(css);

/* ---------- list ---------- */
VIEWS.accounts=async()=>{nav();if(!BOOT)await reboot();if(A.id)return loadOne(A.id);
  const d=await rpc("list",{archived:A.arch});if(!here()||A.id)return;A.list=d.rows||[];drawList();nav()};
function drawList(){const q=A.q.toLowerCase(),L=A.list.filter(a=>!q||[a.name,a.contact,a.email,a.kind,a.phone].join(" ").toLowerCase().includes(q)),sum=k=>A.list.reduce((s,a)=>s+num(a[k]),0);
  $("#view").innerHTML=ph("",A.arch?"Archived accounts":"Commercial Accounts",`<a class="btn" href="#customers">Customer Profiles</a> <button class="btn pri" data-act="canew">+ New Account</button>`)+`<div class="cl ca">
   ${A.list.length&&!A.arch?`<div class="cl-k"><div class="cl-card"><small>Accounts</small><b>${A.list.length}</b><span>${sum("upcoming")} upcoming move${sum("upcoming")===1?"":"s"}</span></div><div class="cl-card"><small>Booked revenue, all time</small><b>${money0(sum("revenue"))}</b></div><div class="cl-card"><small>Open balance</small><b>${money(sum("balance"))}</b><span>Finished moves only</span></div><div class="cl-card"><small>Past due</small><b class="${sum("overdue")>0?"ca-past":""}">${money(sum("overdue"))}</b><span>Later than the account's terms</span></div></div>`:""}
   <div class="cl-card"><div class="ca-bar"><input type="search" id="ca_q" placeholder="Search accounts" aria-label="Search accounts" value="${E(A.q)}"><span style="flex:1"></span><button class="cl-l" data-act="caarch">${A.arch?"Show active accounts":"Show archived"}</button></div>
   <div class="ca-t"><table class="tight"><thead><tr><th>Account</th><th>Billing contact</th><th>Terms</th><th class="r">Moves</th><th>Last move</th><th class="r">Revenue</th><th class="r">Balance</th><th class="r">Past due</th></tr></thead><tbody id="ca_rows">${rows(L)}</tbody></table></div></div></div>`;
  $("#ca_q").addEventListener("input",e=>{A.q=e.target.value;const k=A.q.toLowerCase();$("#ca_rows").innerHTML=rows(A.list.filter(a=>!k||[a.name,a.contact,a.email,a.kind,a.phone].join(" ").toLowerCase().includes(k)))})}
const rows=L=>L.map(a=>`<tr class="row" data-act="caopen" data-id="${E(a.id)}"><td><a href="#" data-act="caopen" data-id="${E(a.id)}">${E(a.name)}</a>${a.kind?`<small>${E(a.kind)}</small>`:""}</td><td>${E(a.contact||"")}<small>${E([tel(a.phone),a.email].filter(Boolean).join(" · "))}</small></td><td>${E(term(a.terms_days))}</td><td class="r">${a.jobs}</td><td>${E(day(a.last_move)||"--")}</td><td class="r">${money0(a.revenue)}</td><td class="r">${money(a.balance)}</td><td class="r ${num(a.overdue)>0?"ca-past":""}">${money(a.overdue)}</td></tr>`).join("")
  ||`<tr><td colspan="8" class="mut" style="padding:22px">${A.q?"No account matches the search.":A.arch?"No archived accounts.":"No commercial accounts yet. Add a company that books more than one move, such as a property manager or a stager, then add its moves."}</td></tr>`;

/* ---------- one account ---------- */
async function loadOne(id){try{const d=await rpc("get",{id});if(A.id!==id||!here())return;A.d=d;drawOne();nav()}catch(e){A.id="";A.d=null;fail(e);if(here())return VIEWS.accounts()}}
const due=j=>addD(j.sd,A.d.account.terms_days),late=j=>bal(j)>0&&j.sd&&due(j)<A.d.today;
function drawOne(){const a=A.d.account,L=A.d.jobs,open=L.filter(j=>bal(j)>0),won=L.filter(j=>["booked","completed","closed"].includes(j.st)),nx=L.filter(j=>j.st==="booked"&&j.sd>=A.d.today).sort((x,y)=>x.sd<y.sd?-1:1)[0],past=open.filter(late);
  const s=(M,f)=>M.reduce((t,j)=>t+num(f(j)),0);
  $("#view").innerHTML=ph("",E(a.name),`<button class="btn" data-act="caback">All accounts</button> <button class="btn" data-act="castmt">Print statement</button> <button class="btn pri" data-act="acctaddmv">+ Add moves</button>`)+`<div class="cl ca">
   ${a.archived?'<div class="banner">This account is archived.</div>':""}
   <div class="cl-k"><div class="cl-card"><small>Booked revenue</small><b>${money0(s(won,j=>j.tot))}</b><span>${won.length} move${won.length===1?"":"s"}</span></div>
    <div class="cl-card"><small>Open balance</small><b>${money(s(open,bal))}</b><span>${open.length?open.length+" unpaid move"+(open.length===1?"":"s"):"Nothing owed on finished moves"}</span></div>
    <div class="cl-card"><small>Past due</small><b class="${past.length?"ca-past":""}">${money(s(past,bal))}</b><span>${E(term(a.terms_days))}</span></div>
    <div class="cl-card"><small>Next upcoming move</small>${nx?`<b><a href="#" data-act="open" data-id="${E(nx.id)}">${E(day(nx.sd))}</a></b><span>#${E(nx.q)} · ${E(nx.name||"")}</span>`:"<b>None booked</b>"}</div></div>
   <div class="cl-g"><div class="cl-card"><h3>Moves <span class="n">${L.length}</span></h3><div class="ca-t"><table class="tight"><thead><tr><th>Quote #</th><th>Customer</th><th>Move date</th><th>PO number</th><th class="r">Total</th><th class="r">Balance</th><th></th></tr></thead><tbody>
    ${L.map(j=>`<tr><td><a href="#" data-act="open" data-id="${E(j.id)}">${E(j.q)}</a></td><td>${E(j.name||"")}<small>${E([cap(j.from),cap(j.to)].filter(Boolean).join(" to "))}</small></td><td>${E(day(j.sd)||"--")}<small>${E(STN[j.st]||j.st)}</small></td><td>${j.po?E(j.po):a.po_required?'<span class="ca-past">Missing</span>':""} <button class="cl-l" data-act="capo" data-id="${E(j.id)}">${j.po?"Edit":"Add"}</button></td><td class="r">${money(j.tot)}</td><td class="r ${late(j)?"ca-past":""}">${money(bal(j))}${late(j)?`<small>due ${E(day(due(j)))}</small>`:""}</td><td><button class="cl-l bad" data-act="caunlink" data-id="${E(j.id)}" aria-label="Take #${E(j.q)} off this account">Remove</button></td></tr>`).join("")||'<tr><td colspan="7" class="mut" style="padding:18px">No moves on this account yet. Use Add moves to find them by name, phone or quote number.</td></tr>'}</tbody></table></div></div>
   <div><div class="cl-card"><h3>Account details<span class="sp"></span><button class="cl-l" data-act="caedit">Edit</button></h3>
     ${[["Type",E(a.kind||"")],["Billing contact",E(a.contact||"")],["Phone",telA(a.phone)],["Email",mailA(a.email)],["Billing address",E(a.billing_address||"")],["Payment terms",E(term(a.terms_days))],["PO number",a.po_required?"Needed on every move":"Not needed"],["Sales rep",E(a.rep||"")],["Notes",E(a.note||"").replace(/\n/g,"<br>")]].filter(x=>x[1]).map(x=>`<div class="cl-row"><div><small>${x[0]}</small>${x[1]}</div></div>`).join("")}
     ${A.d.admin?`<button class="cl-l ${a.archived?"":"bad"}" data-act="caarchive" data-on="${a.archived?0:1}" style="margin-top:10px">${a.archived?"Bring this account back":"Archive this account"}</button>`:""}</div>
    <div class="cl-card"><h3>Other contacts <span class="n">${a.people.length}</span><span class="sp"></span><button class="cl-l" data-act="caper">+ Add contact</button></h3>${a.people.map((c,i)=>`<div class="cl-row"><div><b>${E(c.name)}</b>${c.role?` <span class="cl-tag">${E(c.role)}</span>`:""}<small>${[telA(c.phone),mailA(c.email)].filter(Boolean).join(" · ")||"No phone or email"}</small></div><div class="a"><button class="cl-l" data-act="caper" data-i="${i}">Edit</button><button class="cl-l bad" data-act="caperdel" data-i="${i}">Delete</button></div></div>`).join("")||'<p class="mut" style="margin:0">Add the people who order moves, such as a leasing manager.</p>'}</div></div></div></div>`}

/* ---------- forms ---------- */
const foot=(act,l,x="")=>`<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="${act}" ${x}>${l}</button></div>`;
function form(a,opp){a=a||{};const reps=(BOOT.reps||[]).map(r=>typeof r==="string"?r:r&&r.name).filter(Boolean);
  modal(`<h2>${a.id?"Edit account":"New commercial account"}</h2><div class="grid">${fld("Company name","ca_name",a.name||"","text","w2")}
   <label>Type<select id="ca_kind"><option value="">Choose</option>${[...new Set([...KINDS,a.kind].filter(Boolean))].map(k=>`<option ${k===a.kind?"selected":""}>${E(k)}</option>`).join("")}</select></label>
   <label>Payment terms<select id="ca_terms">${[...TERMS,...(TERMS.some(t=>t[0]===num(a.terms_days))?[]:[[a.terms_days,term(a.terms_days)]])].map(t=>`<option value="${t[0]}" ${t[0]===num(a.terms_days)?"selected":""}>${t[1]}</option>`).join("")}</select></label>
   ${fld("Billing contact","ca_contact",a.contact||"")}${fld("Phone","ca_phone",a.phone||"","tel")}${fld("Email","ca_email",a.email||"","email")}
   <label>Sales rep<input id="ca_rep" list="ca_reps" value="${E(a.rep||"")}"></label><datalist id="ca_reps">${reps.map(r=>`<option value="${E(r)}">`).join("")}</datalist>
   ${fld("Billing address","ca_addr",a.billing_address||"","text","w2")}<label class="w2">Notes<textarea id="ca_note" rows="3">${E(a.note||"")}</textarea></label></div>
   <label class="chk" style="margin-top:10px"><input type="checkbox" id="ca_po" ${a.po_required?"checked":""}> This company needs a PO number on every move</label>${foot("acctsave",a.id?"Save":"Add account",`data-id="${E(a.id||"")}" data-opp="${E(opp||"")}"`)}`)}
function findForm(){A.find=[];modal(`<h2>Add moves to ${E(A.d.account.name)}</h2><label>Customer name, phone, email or quote number<input id="ca_f" type="search" data-enter="cafind" placeholder="At least 3 letters or numbers"></label><button class="btn" data-act="cafind" style="margin-top:8px">Search</button><div id="ca_fr"></div>${foot("calink","Add chosen moves")}`);const i=$("#ca_f");if(i)i.focus()}
function perForm(i){const c=i==null?{}:A.d.account.people[i]||{};modal(`<h2>${i==null?"Add contact":"Edit contact"}</h2><div class="grid">${fld("Name","cp_name",c.name||"")}${fld("Role","cp_role",c.role||"")}${fld("Phone","cp_phone",c.phone||"","tel")}${fld("Email","cp_email",c.email||"","email")}</div>${foot("capersave","Save",i==null?"":`data-i="${i}"`)}`)}
const run=async(el,f,msg)=>{if(el)el.disabled=true;try{await f();if(msg)toast(msg)}catch(e){if(el)el.disabled=false;fail(e)}};
const show=d=>{A.d=d;A.id=d.account.id;if(here())drawOne()};

/* ---------- statement ---------- */
function statement(){const a=A.d.account,c=(BOOT.settings||{}).company||{},L=A.d.jobs.filter(j=>bal(j)>0).sort((x,y)=>String(x.sd)<String(y.sd)?-1:1);if(!L.length)return toast("Nothing is owed on this account's finished moves",true);
  const w=window.open("","_blank");if(!w)return toast("Allow pop-ups to print",true);const tot=L.reduce((s,j)=>s+bal(j),0),past=L.filter(late).reduce((s,j)=>s+bal(j),0);
  w.document.write(`<!doctype html><html><head><title>Statement, ${E(a.name)}</title><style>body{font:14px Figtree,system-ui,sans-serif;color:#1f2a37;margin:36px;max-width:820px}h1{font-weight:300;font-size:28px;margin:0}.top{display:flex;justify-content:space-between;gap:24px;margin-bottom:26px}.top div{line-height:1.5}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid #d9dee5;vertical-align:top}th{font-size:12px;background:#f3f5f8}.r{text-align:right;white-space:nowrap}.sum{margin:18px 0 0 auto;width:280px}.sum td{border:0;padding:4px 6px}.sum .t td{font-weight:600;font-size:17px;border-top:1px solid #1f2a37}@media print{body{margin:0}}</style></head><body>
   <div class="top"><div><b>${E(c.name||"")}</b><br>${E(c.address||"")}<br>${E([c.phone,c.email].filter(Boolean).join(" · "))}</div><div class="r"><h1>Statement</h1>${E(day(A.d.today))}</div></div>
   <div class="top"><div><b>${E(a.name)}</b><br>${a.contact?"Attn: "+E(a.contact)+"<br>":""}${E(a.billing_address||"")}</div><div class="r">Terms: ${E(term(a.terms_days))}</div></div>
   <table><thead><tr><th>Move date</th><th>Job</th><th>Customer</th><th>PO number</th><th>Due</th><th class="r">Total</th><th class="r">Paid</th><th class="r">Balance</th></tr></thead><tbody>${L.map(j=>`<tr><td>${E(day(j.sd))}</td><td>#${E(j.q)}</td><td>${E(j.name||"")}</td><td>${E(j.po||"")}</td><td>${E(day(due(j)))}</td><td class="r">${money(j.tot)}</td><td class="r">${money(j.paid)}</td><td class="r">${money(bal(j))}</td></tr>`).join("")}</tbody></table>
   <table class="sum"><tr><td>Not due yet</td><td class="r">${money(tot-past)}</td></tr><tr><td>Past due</td><td class="r">${money(past)}</td></tr><tr class="t"><td>Balance</td><td class="r">${money(tot)}</td></tr></table></body></html>`);w.document.close();w.focus();setTimeout(()=>w.print(),300)}

/* ---------- card on the job's Sales tab ---------- */
function cardIn(id){const d=J[id];if(!d)return '<p class="mut sml" style="margin:0">Loading…</p>';const a=d.account;
  if(!a)return `<button class="cl-l" data-act="cajob">Add this job to a commercial account</button>`;
  return `<b><a href="#" data-act="caopen" data-id="${E(a.id)}">${E(a.name)}</a></b><small style="display:block;color:var(--muted);margin-top:3px">${E(term(a.terms))}${a.po?" · PO "+E(a.po):a.po_required?' · <span class="ca-past">PO number missing</span>':""}</small>${a.contact||a.phone?`<small style="display:block;color:var(--muted)">${E(a.contact||"")} ${telA(a.phone)}</small>`:""}<div style="display:flex;gap:12px;margin-top:8px"><button class="cl-l" data-act="cajobpo">${a.po?"Edit PO":"Add PO"}</button><button class="cl-l bad" data-act="cajoboff">Remove</button></div>`}
const fill=()=>{const b=$("#ca_side");if(b&&P&&P.opp)b.innerHTML=cardIn(P.opp.id)};
const loadCard=id=>rpc("for_opp",{opp:id}).then(d=>{J[id]=d;fill()}).catch(()=>{const b=$("#ca_side");if(b&&P&&P.opp&&P.opp.id===id&&!J[id])b.innerHTML='<p class="mut sml" style="margin:0">Could not be loaded.</p>'});
const _card=window.crmContactsCard;if(_card)window.crmContactsCard=o=>{loadCard(o.id);return _card(o)+`<div class="cl-card"><h3 style="font-size:15px">Commercial account</h3><div id="ca_side">${cardIn(o.id)}</div></div>`};

Object.assign(ACT,{
  calist:()=>{A.id="";A.d=null;A.arch=false;go("accounts")},
  caback:()=>{A.id="";A.d=null;route()},
  caopen:(el,e)=>{if(e)e.stopPropagation();closeModal();A.id=el.dataset.id;A.d=null;go("accounts")},
  caarch:()=>{A.arch=!A.arch;route()},
  canew:()=>form(), caedit:()=>form(A.d.account), acctaddmv:findForm, castmt:statement,
  acctsave:el=>run(el,async()=>{const opp=el.dataset.opp;if(!v("ca_name"))throw new Error("Type the company name");
    const d=await rpc("save",{id:el.dataset.id||null,opp:opp||null,name:v("ca_name"),kind:v("ca_kind"),terms:v("ca_terms"),contact:v("ca_contact"),phone:v("ca_phone"),email:v("ca_email"),rep:v("ca_rep"),billing_address:v("ca_addr"),note:v("ca_note"),po_required:$("#ca_po").checked});
    closeModal();if(opp){await loadCard(opp)}else show(d)},"Account saved"),
  caarchive:el=>{const on=el.dataset.on==="1";if(on&&!confirm("Archive this account? Its moves stay as they are and you can bring it back."))return;run(el,async()=>show(await rpc("archive",{id:A.id,on})),on?"Account archived":"Account is active again")},
  cafind:()=>run(null,async()=>{const q=v("ca_f");if(q.length<3)return toast("Type at least 3 letters or numbers",true);const r=await rpc("find",{id:A.id,q});A.find=r.rows;const b=$("#ca_fr");if(!b)return;
    b.innerHTML=r.rows.length?`<div class="ca-f">${r.rows.map(j=>`<label><input type="checkbox" value="${E(j.id)}" ${j.mine?"checked disabled":""}><span>#${E(j.q)} ${E(j.name||"(no name)")}<small>${E([STN[j.st]||j.st,day(j.sd),money0(j.tot),j.mine?"already on this account":j.acc?"now on "+j.acc:""].filter(Boolean).join(" · "))}</small></span></label>`).join("")}</div>`:'<p class="mut">No jobs match.</p>'}),
  calink:el=>{const ids=$$("#ca_fr input:checked:not(:disabled)").map(x=>x.value);if(!ids.length)return toast("Choose at least one move",true);const oth=A.find.filter(j=>ids.includes(j.id)&&j.acc&&!j.mine);
    if(oth.length&&!confirm(oth.length+" of these moves "+(oth.length===1?"is":"are")+" on another account. Move "+(oth.length===1?"it":"them")+" here?"))return;run(el,async()=>{const d=await rpc("link",{id:A.id,opps:ids});ids.forEach(i=>delete J[i]);closeModal();show(d)},ids.length+" move"+(ids.length===1?"":"s")+" added")},
  caunlink:el=>{const j=A.d.jobs.find(x=>x.id===el.dataset.id);if(!confirm("Take #"+j.q+" off this account? The job itself stays as it is."))return;run(el,async()=>{const d=await rpc("unlink",{opp:j.id});delete J[j.id];show(d)},"Taken off the account")},
  capo:el=>{const j=A.d.jobs.find(x=>x.id===el.dataset.id),x=prompt("PO number for #"+j.q,j.po||"");if(x===null)return;run(el,async()=>{const d=await rpc("po",{opp:j.id,po:x});delete J[j.id];show(d)},"PO number saved")},
  caper:el=>perForm(el.dataset.i===undefined?null:+el.dataset.i),
  capersave:el=>run(el,async()=>{if(!v("cp_name"))throw new Error("Type the contact's name");const L=A.d.account.people.slice(),c={name:v("cp_name"),role:v("cp_role"),phone:v("cp_phone"),email:v("cp_email")};if(el.dataset.i===undefined)L.push(c);else L[+el.dataset.i]=c;const d=await rpc("people",{id:A.id,people:L});closeModal();show(d)},"Contact saved"),
  caperdel:el=>{const L=A.d.account.people.slice(),c=L[+el.dataset.i];if(!confirm("Delete "+c.name+"?"))return;L.splice(+el.dataset.i,1);run(el,async()=>show(await rpc("people",{id:A.id,people:L})),"Contact deleted")},
  cajob:()=>{const d=J[P.opp.id];if(!d||!d.names.length)return form(null,P.opp.id);modal(`<h2>Commercial account for this job</h2><label>Account<select id="ca_pick">${d.names.map(n=>`<option value="${E(n.id)}">${E(n.name)}</option>`).join("")}</select></label>${fld("PO number, if they gave one","ca_pickpo","")}<button class="cl-l" data-act="cajobnew" style="margin-top:10px">+ New account</button>${foot("cajobok","Add")}`)},
  cajobnew:()=>form(null,P.opp.id),
  cajobok:el=>{const id=P.opp.id;run(el,async()=>{await rpc("link",{id:v("ca_pick"),opps:[id],po:v("ca_pickpo")});closeModal();await loadCard(id)},"Job added to the account")},
  cajobpo:el=>{const id=P.opp.id,a=J[id].account,x=prompt("PO number",a.po||"");if(x===null)return;run(el,async()=>{await rpc("po",{opp:id,po:x});await loadCard(id)},"PO number saved")},
  cajoboff:el=>{const id=P.opp.id;if(!confirm("Take this job off "+J[id].account.name+"?"))return;run(el,async()=>{await rpc("unlink",{opp:id});await loadCard(id)},"Taken off the account")}
});
})();
