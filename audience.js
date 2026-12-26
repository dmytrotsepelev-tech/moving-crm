/* Marketing > Email lists (Dec 26, 2026): who to write to in an email campaign, like Smart Moving's campaign audiences.
   Past customers, people who did not book, or cancelled moves, one line per email address, with filters and a file made for
   Mailchimp's import. Anyone with a booked move, a lead being worked on, an open complaint, or who unsubscribed or bounced is left out.
   RPC crm_audience, read only, admins only. This page sends no email: campaigns are made and sent in Mailchimp. When an admin turned on
   "add people" on the Mailchimp page (mailchimp.js), people Mailchimp has never seen can be added to the list from here. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof VIEWS==="undefined")return;
const E=s=>esc(s==null?"":String(s)),here=()=>(location.hash||"").slice(1)==="audience",day=s=>s?sdate(String(s).slice(0,10)):"";
const F={group:"past",from:"",to:"",source:"",size:"",city:"",min:"",mc:"out"},G=[["past","Past customers"],["unbooked","Did not book"],["cancelled","Cancelled moves"]],MC=[["out","Never in Mailchimp"],["arch","Archived in Mailchimp"],["in","On the Mailchimp list"],["any","Everyone"]];
/* until the database update of the Mailchimp connection is in, only on or not on the list is known */
const MC0=[["out","Not in Mailchimp"],["in","Already in Mailchimp"],["any","Everyone"]];
let D=null,seq=0;
const get=(all)=>restCall("crm_audience",{p:{...F,all:!!all}},true);
const css=document.createElement("style");css.textContent=`.au-f{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.au-n{font-size:30px;font-weight:300;margin:0}@media(max-width:900px){.au-f{grid-template-columns:repeat(2,minmax(0,1fr))}}`;document.head.appendChild(css);
VIEWS.audience=async()=>{if(!BOOT)await reboot();$$("#rail a").forEach(a=>a.classList.toggle("on",a.dataset.r==="marketing"));
  if(BOOT.me.role!=="admin"){$("#view").innerHTML=ph("","Email Lists")+'<p class="mut">Only an admin can make email lists.</p>';return}
  await load()};
async function load(){const n=++seq,d=await get();if(n!==seq||!here())return;D=d;draw()}
const opts=(L,v,any)=>`${any?`<option value="">${any}</option>`:""}${L.map(x=>Array.isArray(x)?x:[x,x]).map(x=>`<option value="${E(x[0])}" ${x[0]===v?"selected":""}>${E(x[1])}</option>`).join("")}`;
const canAdd=()=>!!D.add_on&&F.mc==="out",room=()=>Math.max(0,2500-(D.contacts||0));
const inp=(l,k,t,ph)=>`<label>${l}<input data-chg="auf" data-k="${k}" type="${t}" value="${E(F[k])}" ${ph?`placeholder="${ph}"`:""} ${t==="number"?'min="0" step="100"':""}></label>`;
function draw(){const sent=G.find(g=>g[0]===F.group)[1].toLowerCase(),keep=(L,v)=>v&&!L.includes(v)?[v,...L]:L;
  $("#view").innerHTML=ph("","Email Lists",`<button class="btn" data-act="aumc">Mailchimp</button><button class="btn ${canAdd()?"":"pri"}" data-act="aucsv" ${D.count?"":"disabled"}>Download for Mailchimp</button>${canAdd()?`<button class="btn pri" data-act="audadd" ${D.count?"":"disabled"}>Add to Mailchimp</button>`:""}`)+`<div class="cl">
   <div class="cl-card"><div class="au-f"><label>Who<select data-chg="auf" data-k="group">${opts(G,F.group)}</select></label><label>Mailchimp<select data-chg="auf" data-k="mc">${opts(D.arch!=null?MC:MC0,F.mc)}</select></label>${inp("Moved or asked from","from","date")}${inp("To","to","date")}
     <label>Lead source<select data-chg="auf" data-k="source">${opts(keep(D.sources,F.source),F.source,"Any source")}</select></label><label>Move size<select data-chg="auf" data-k="size">${opts(keep(D.sizes,F.size),F.size,"Any size")}</select></label>${inp("City","city","text","Any city")}${inp("Total at least","min","number","0")}</div></div>
   <div class="cl-card"><p class="au-n">${Number(D.count).toLocaleString()} ${D.count===1?"person":"people"}</p><p class="mut" style="margin:4px 0 12px">${Number(D.total).toLocaleString()} ${sent} match the filters: ${Number(D.in_mc).toLocaleString()} are on the Mailchimp list${D.arch!=null?`, ${Number(D.arch).toLocaleString()} are archived there and ${Number(D.new).toLocaleString()} were never in it`:""}${D.synced?" (copied "+E(day(D.synced))+")":""}. Left out: anyone with a booked move or a lead you are still working on${D.left_out!=null?`, and ${Number(D.left_out).toLocaleString()} who unsubscribed, bounced or have a complaint`:""}.</p>
    <div style="overflow-x:auto"><table class="tight" style="width:100%"><thead><tr><th>Name</th><th>Email</th><th>${F.group==="past"?"Last move":"Move date"}</th><th>City</th><th>Size</th><th>Source</th><th style="text-align:right">Total</th></tr></thead><tbody>${D.rows.map(r=>`<tr><td><a href="#" data-act="open" data-id="${E(r.id)}">${E(r.name||"#"+r.q)}</a></td><td>${E(r.em)}</td><td>${E(day(r.dt))}</td><td>${E(r.city||"")}</td><td>${E(r.size||"")}</td><td>${E(r.source||"")}</td><td style="text-align:right">${money0(r.total)}</td></tr>`).join("")||'<tr><td colspan="7" class="mut" style="padding:18px">Nobody matches these filters.</td></tr>'}</tbody></table></div>
    ${D.count>D.rows.length?`<p class="mut sml" style="margin:10px 0 0">Showing the latest ${D.rows.length}. The download has everyone.</p>`:""}</div>
   <div class="cl-card"><h3>How to use the list</h3><p class="mut" style="margin:0">No email is sent from this page. ${D.contacts!=null?`Your Mailchimp plan has room for about ${room().toLocaleString()} more contacts, so narrow the list first.`:"Your Mailchimp plan has a limit of 2,500 contacts, so narrow the list first."} ${D.add_on?"Add to Mailchimp puts them on your list right away.":"To add people with one button, turn that on under Mailchimp. Or download the file and import it in Mailchimp under Audience."} Add people only if they agreed to hear from you.</p></div></div>`}
/* a cell that starts with = + - @ could run as a formula in a spreadsheet */
const cell=v=>{let s=String(v==null?"":v).replace(/\s+/g," ").trim();if(/^[=+\-@]/.test(s))s="'"+s;return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
const cap=s=>s.replace(/(^|[\s'-])([a-zà-ÿ])/g,(m,a,b)=>a+b.toUpperCase());
function names(n){const c=String(n||"").replace(/\([^)]*\)/g," ").split(/\s*(?:&|\/|,| and )\s*/i)[0].trim().split(/\s+/).filter(Boolean),f=c.shift()||"";const fix=s=>s===s.toUpperCase()||s===s.toLowerCase()?cap(s.toLowerCase()):s;return [fix(f),fix(c.join(" "))]}
Object.assign(CHG,{auf:el=>{F[el.dataset.k]=el.value.trim();load().catch(fail)}});
Object.assign(ACT,{aumc:()=>go("mailchimp"),
  audadd:()=>{const n=D.count,r=room();if(n>Math.min(r,500))return toast(`Your plan has room for about ${r} more and one step adds up to 500. Narrow the list first.`,true);
    modal(`<h2>Add ${n} ${n===1?"person":"people"} to Mailchimp?</h2><p>They are added as subscribed, with the tag CRM_ADDED. The CRM sends no email. An automatic series in Mailchimp that starts for every new contact would email them.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="auaddgo">Add them</button></div>`)},
  auaddgo:async el=>{el.disabled=true;try{const d=await get(true),r=await window.mcSync("do=add",{emails:d.rows.map(x=>x.em)});closeModal();toast(`${r.added} added to Mailchimp${r.refused?`, ${r.refused} not accepted`:""}`);await load()}catch(e){el.disabled=false;fail(e)}},
  aucsv:async el=>{el.disabled=true;try{const d=await get(true),tag={past:"Past customer",unbooked:"Did not book",cancelled:"Cancelled"}[F.group];
    const out=[["Email Address","First Name","Last Name","Last Date","City","Move Size","Source","Tags"],...d.rows.map(r=>[r.em,...names(r.name),r.dt,r.city,r.size,r.source,tag])].map(r=>r.map(cell).join(",")).join("\r\n");
    const a=document.createElement("a"),u=URL.createObjectURL(new Blob(["\ufeff"+out],{type:"text/csv;charset=utf-8"}));a.href=u;a.download=`mailchimp-${F.group}-${d.today}.csv`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);toast(d.rows.length.toLocaleString()+" people in the file")}catch(e){fail(e)}el.disabled=false}});
})();
