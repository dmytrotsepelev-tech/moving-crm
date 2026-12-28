/* ============ Extras owned by the "Insights" chat: logo goes Home, address autofill on the New lead form. ============ */
(function(){
"use strict";
/* logo -> Home */
document.addEventListener("click",e=>{const b=e.target.closest("#brand");if(b){location.hash="#home"}});
const st=document.createElement("style");
st.textContent="#brand{cursor:pointer}.xaddr{position:absolute;z-index:200;background:var(--panel,#fff);color:var(--text,#111);border:1px solid var(--line,#ccc);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.25);max-height:260px;overflow:auto;font-size:13px}.xaddr div{padding:8px 10px;cursor:pointer;border-bottom:1px solid var(--line,#eee)}.xaddr div:last-child{border-bottom:0}.xaddr div:hover,.xaddr div.on{background:rgba(45,108,192,.16)}.xaddr small{display:block;opacity:.7}";
document.head.appendChild(st);

/* address autofill: type in Street address, pick a suggestion, street / city / ZIP fill in */
const MAP={n_oaddr:["n_ocity","n_ozip"],n_daddr:["n_dcity","n_dzip"]};
let box=null,timer=null,seq=0,cur=null,items=[];
const close=()=>{if(box){box.remove();box=null}items=[];cur=null};
const ABBR={California:"CA"};
function pick(i){const it=items[i],inp=cur;if(!it||!inp)return;const [c,z]=MAP[inp.id];
  inp.value=it.street;const ce=document.getElementById(c),ze=document.getElementById(z);
  if(ce&&it.city)ce.value=it.city;if(ze&&it.zip)ze.value=it.zip;close();inp.dispatchEvent(new Event("change",{bubbles:true}))}
function show(inp){const keep=items;close();items=keep;if(!items.length)return;cur=inp;const r=inp.getBoundingClientRect();box=document.createElement("div");box.className="xaddr";
  box.style.left=(r.left+window.scrollX)+"px";box.style.top=(r.bottom+window.scrollY+2)+"px";box.style.width=Math.max(r.width,320)+"px";
  box.innerHTML=items.map((it,i)=>`<div data-i="${i}">${it.street.replace(/</g,"&lt;")}<small>${[it.city,it.state,it.zip].filter(Boolean).join(", ").replace(/</g,"&lt;")}</small></div>`).join("");
  box.addEventListener("mousedown",e=>{const d=e.target.closest("[data-i]");if(d){e.preventDefault();pick(+d.dataset.i)}});document.body.appendChild(box)}
async function lookup(inp){const q=inp.value.trim();if(q.length<5){close();return}const my=++seq;
  try{const r=await fetch("https://photon.komoot.io/api/?limit=8&lang=en&lat=32.72&lon=-117.16&q="+encodeURIComponent(q));if(!r.ok)return;const j=await r.json();if(my!==seq||document.activeElement!==inp)return;
    const num=(q.match(/^\s*(\d+[A-Za-z]?)\s/)||[])[1]||"",seen=new Set();items=[];
    (j.features||[]).forEach(f=>{const p=f.properties||{};if(p.countrycode!=="US")return;const road=p.street||(["street","house"].includes(p.type)?p.name:"");if(!road)return;
      const hn=p.housenumber||num,street=(hn?hn+" ":"")+road,city=p.city||p.town||p.village||p.locality||"",key=street+"|"+city+"|"+(p.postcode||"");
      if(seen.has(key))return;seen.add(key);items.push({street,city,zip:p.postcode||"",state:ABBR[p.state]||p.state||""})});
    show(inp)}catch(_){/* no suggestions when the lookup can't be reached */}}
document.addEventListener("input",e=>{const t=e.target;if(!t||!MAP[t.id])return;clearTimeout(timer);timer=setTimeout(()=>lookup(t),280)});
document.addEventListener("keydown",e=>{if(!box||!cur||e.target!==cur)return;const els=[...box.children];let i=els.findIndex(x=>x.classList.contains("on"));
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();i=e.key==="ArrowDown"?Math.min(i+1,els.length-1):Math.max(i-1,0);els.forEach((x,k)=>x.classList.toggle("on",k===i))}
  else if(e.key==="Enter"&&i>=0){e.preventDefault();e.stopPropagation();pick(i)}else if(e.key==="Escape"){close()}},true);
document.addEventListener("focusout",e=>{if(e.target&&MAP[e.target.id])setTimeout(close,150)});
})();

/* ============ Sales scripts & rebuttals window (like Smart Moving): pick a script on the left, read it on the right, rebuttals open one by one ============ */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
const SC={rows:null,sel:null,q:"",edit:false};
async function rpc(fn,action,p={}){
  if(MODE==="mcp"){const u=new TextEncoder().encode(JSON.stringify(p));let bin="";for(let i=0;i<u.length;i+=0x8000)bin+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
    if(!/^[a-z_]+$/.test(action)||!/^[a-z_]+$/.test(fn))throw new Error("bad action");
    const res=await mcp.callTool("Supabase","execute_sql",{project_id:CFG.project,query:"select public."+fn+"('"+action+"', convert_from(decode('"+btoa(bin)+"','base64'),'UTF8')::jsonb) as r"},{cache:false});
    const rows=extractRows(res);if(!rows||!rows.length)throw new Error("Unexpected reply from the database.");return rows[0].r}
  return await restCall(fn,{action,p},true)}
window.xrpc=rpc;
function clean(html){const d=document.createElement("div");d.innerHTML=String(html||"").replace(/(&nbsp;| |\s){2,}/g," ");
  d.querySelectorAll("script,style,iframe,object,embed,link,meta").forEach(n=>n.remove());
  d.querySelectorAll("*").forEach(n=>{[...n.attributes].forEach(a=>{if(/^on/i.test(a.name)||a.name==="style"||(/^(href|src)$/i.test(a.name)&&/^\s*javascript:/i.test(a.value)))n.removeAttribute(a.name)})});
  let h=d.innerHTML;const me=(typeof BOOT!=="undefined"&&BOOT&&BOOT.me&&BOOT.me.name)||"";let cust="";try{if(typeof P!=="undefined"&&P&&P.opp&&P.opp.customer_name)cust=String(P.opp.customer_name).split(" ")[0]}catch(_){}
  if(me)h=h.replace(/@UserName/g,esc(me.split(" ")[0]));if(cust)h=h.replace(/@CustomerFirstName/g,esc(cust));return h}
const isAdmin=()=>{try{return MODE==="mcp"||BOOT.me.role==="admin"}catch(_){return false}};
function draw(){
  const R=SC.rows||[],q=SC.q.toLowerCase(),hit=r=>!q||r.name.toLowerCase().includes(q)||String(r.body).toLowerCase().includes(q);
  const grp=(title,rows)=>rows.length?`<div class="xs-g">${title}</div>`+rows.map(r=>`<button class="xs-i${SC.sel===r.id?" on":""}" data-act="xspick" data-id="${esc(r.id)}">${esc(r.name)}</button>`).join(""):"";
  const inc=R.filter(r=>r.kind==="script"&&r.call_type==="Incoming"&&hit(r)),out=R.filter(r=>r.kind==="script"&&r.call_type!=="Incoming"&&hit(r)),reb=R.filter(r=>r.kind==="rebuttal"&&hit(r));
  const cur=R.find(r=>r.id===SC.sel);let right=`<p class="mut">Pick a script or a rebuttal on the left.</p>`;
  if(cur){const greet=cur.kind==="script"?R.find(r=>r.kind==="greeting"&&r.call_type===(cur.call_type==="Incoming"?"Incoming":"Outbound")):null;
    const mine=cur.kind==="script"?R.filter(r=>r.kind==="rebuttal"&&(r.script_ids||[]).includes(cur.sm_id)):[];
    right=`<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><h3 style="margin:0;flex:1">${cur.kind==="rebuttal"?"Rebuttal: ":esc(cur.call_type==="Incoming"?"Incoming":"Outgoing")+" · "}${esc(cur.name)}</h3>${isAdmin()?(SC.edit?`<button class="btn pri" data-act="xssave">Save</button><button class="btn" data-act="xsedit">Cancel</button>`:`<button class="btn" data-act="xsedit">Edit</button>`):""}</div>
      ${cur.modified_at?`<div class="mut sml" style="margin-bottom:8px">Last edited ${new Date(cur.modified_at).toLocaleDateString("en-US")}${cur.modified_by?" by "+esc(cur.modified_by):""}</div>`:""}
      ${greet&&!SC.edit?`<div class="xs-greet"><b>Greeting</b>${clean(greet.body)}</div>`:""}
      <div class="xs-body" id="xs_body" ${SC.edit?'contenteditable="true" style="outline:2px solid #2d6cc0"':""}>${clean(cur.body)}</div>
      ${mine.length&&!SC.edit?`<h3 style="margin:16px 0 6px">Rebuttals for this script</h3>`+mine.map(r=>`<details class="xs-reb"><summary>${esc(r.name)}</summary><div class="xs-body">${clean(r.body)}</div></details>`).join(""):""}`}
  const html=`<div class="ph" style="margin-bottom:8px"><h2 style="margin:0">Sales scripts & rebuttals</h2><span class="sp"></span><button class="btn" data-act="closemodal">Close</button></div>
   <div class="xs-wrap"><div class="xs-left"><input id="xs_q" type="search" placeholder="Search scripts and rebuttals" value="${esc(SC.q)}">${grp("Incoming calls",inc)}${grp("Outgoing calls",out)}${grp("Rebuttals",reb)}${!inc.length&&!out.length&&!reb.length?`<p class="mut sml">Nothing found.</p>`:""}</div><div class="xs-right">${right}</div></div>`;
  const ex=document.querySelector(".xs-wrap");if(ex&&ex.parentElement){const sl=ex.querySelector(".xs-left").scrollTop;ex.parentElement.innerHTML=html;const nl=document.querySelector(".xs-left");if(nl)nl.scrollTop=sl}else modal(html,true);
  const m=document.querySelector(".xs-wrap");if(m){let p=m.parentElement;if(p)p.style.maxWidth="1150px",p.style.width="96vw"}}
/* Smart Moving style: the paper icon opens a small "Sales Script" box at the bottom right; its open-out icon opens the full window with search, rebuttals and editing */
const xdClose=()=>{const d=document.getElementById("xs_dock");if(d)d.remove()};
function dock(){let d=document.getElementById("xs_dock");if(!d){d=document.createElement("div");d.id="xs_dock";d.setAttribute("role","dialog");d.setAttribute("aria-label","Sales Script");document.body.appendChild(d)}
  const R=SC.rows||[],t=SC.dir,L=t?R.filter(r=>r.kind==="script"&&(r.call_type==="Incoming")===(t==="Incoming")):[],cur=L.find(r=>r.id===SC.dsel)||L[0];
  const greet=cur&&R.find(r=>r.kind==="greeting"&&r.call_type===(t==="Incoming"?"Incoming":"Outbound")),mine=cur?R.filter(r=>r.kind==="rebuttal"&&(r.script_ids||[]).includes(cur.sm_id)):[];
  d.innerHTML=`<div class="xd-h"><span>Sales Script</span><button data-act="xsfull" title="Open in a large window" aria-label="Open in a large window"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg></button><button data-act="xsdx" title="Close" aria-label="Close"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg></button></div>
   <div class="xd-b">${!t?`<h3>Sales Script</h3><p>How do you want to continue?</p><div class="xd-c"><button data-act="xsdir" data-v="Incoming">Incoming Call</button><button data-act="xsdir" data-v="Outgoing">Outgoing Call</button></div>`
    :`<button class="btn link xd-k" data-act="xsdir" data-v="">‹ Back</button><h3>${cur?esc(cur.name):t+" Call"}</h3>${L.length>1?`<select data-chg="xsdsel" aria-label="Script">${L.map(r=>`<option value="${esc(r.id)}" ${r===cur?"selected":""}>${esc(r.name)}</option>`).join("")}</select>`:""}${greet?`<div class="xs-greet"><b>Greeting</b>${clean(greet.body)}</div>`:""}${cur?`<div class="xs-body">${clean(cur.body)}</div>`:`<p>There is no script for this kind of call yet.</p>`}${mine.length?`<h3>Rebuttals</h3>`+mine.map(r=>`<details class="xs-reb"><summary>${esc(r.name)}</summary><div class="xs-body">${clean(r.body)}</div></details>`).join(""):""}`}</div>`}
const ready=async()=>{if(!Array.isArray(SC.rows)){const r=await rpc("crm_scripts","list");SC.rows=Array.isArray(r)?r:[]}};
ACT.xsdx=xdClose;ACT.xsdir=el=>{SC.dir=el.dataset.v;SC.dsel=null;dock()};if(typeof CHG!=="undefined")CHG.xsdsel=el=>{SC.dsel=el.value;dock()};
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!document.querySelector("#modal .mbox"))xdClose()});
ACT.xscripts=async()=>{if(document.getElementById("xs_dock"))return xdClose();try{await ready();SC.dir="";dock()}catch(e){fail(e)}};
ACT.xsfull=async()=>{const s=SC.dsel;xdClose();try{await ready();if(s)SC.sel=s;if(!SC.sel){const f=SC.rows.find(r=>r.kind==="script"&&r.call_type===(SC.dir||"Incoming"));SC.sel=f&&f.id}SC.edit=false;draw()}catch(e){fail(e)}};
ACT.xspick=el=>{SC.sel=el.dataset.id;SC.edit=false;draw();const r=document.querySelector(".xs-right");if(r)r.scrollTop=0};
ACT.xsedit=()=>{SC.edit=!SC.edit;draw()};
ACT.xssave=async()=>{const cur=SC.rows.find(r=>r.id===SC.sel),b=document.getElementById("xs_body");if(!cur||!b)return;try{SC.rows=await rpc("crm_scripts","save",{id:cur.id,name:cur.name,body:b.innerHTML});SC.edit=false;draw();toast("Saved")}catch(e){fail(e)}};
if(typeof CHG!=="undefined")CHG.xsq=el=>{SC.q=el.value;draw();const i=document.getElementById("xs_q");if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}};
document.addEventListener("input",e=>{if(e.target&&e.target.id==="xs_q"){clearTimeout(SC.t);const v=e.target.value;SC.t=setTimeout(()=>{SC.q=v;draw();const i=document.getElementById("xs_q");if(i){i.focus();i.setSelectionRange(v.length,v.length)}},250)}});
const st=document.createElement("style");
st.textContent=".xs-wrap{display:grid;grid-template-columns:290px minmax(0,1fr);gap:16px;height:72vh}.xs-left{overflow:auto;border-right:1px solid var(--line);padding-right:10px}.xs-right{overflow:auto;padding-right:6px}.xs-g{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:14px 0 4px}.xs-i{display:block;width:100%;text-align:left;border:0;background:none;color:var(--text);padding:8px 10px;border-radius:6px;cursor:pointer;font-size:13.5px;line-height:1.3}.xs-i:hover{background:rgba(127,127,127,.15)}.xs-i.on{background:#2d6cc0;color:#fff;font-weight:600}.xs-body{font-size:15px;line-height:1.6;padding:4px 2px}.xs-body ul,.xs-body ol{padding-left:22px}.xs-body li{margin:6px 0}.xs-greet{background:rgba(45,108,192,.12);border-left:3px solid #2d6cc0;border-radius:6px;padding:8px 12px;margin-bottom:10px;font-size:15px}.xs-greet b{display:block;font-size:11px;letter-spacing:.06em;text-transform:uppercase;opacity:.75}.xs-greet p{margin:2px 0}.xs-reb{border:1px solid var(--line);border-radius:8px;margin:6px 0;padding:0 12px}.xs-reb summary{cursor:pointer;font-weight:600;padding:10px 0}@media(max-width:800px){.xs-wrap{grid-template-columns:1fr;height:auto}.xs-left{border-right:0;max-height:30vh}}";
document.head.appendChild(st);
})();

/* ============ Search (name, phone, email, quote #) and the Inbox of incoming customer messages ============ */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
const rpc=window.xrpc, fd=t=>{if(!t)return"";const d=new Date(t);return d.toLocaleDateString("en-US",{month:"numeric",day:"numeric"})+" "+d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})};
const fphone=p=>{const d=String(p||"").replace(/\D/g,"").slice(-10);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(p||"")};
const STAT={lead:"Lead",opportunity:"Opportunity",booked:"Booked",completed:"Completed",closed:"Closed",lost:"Lost",cancelled:"Cancelled",bad_lead:"Bad lead"};
/* ---- search ---- */
const SR={q:"",rows:[],total:0,seq:0};
async function runSearch(q){SR.q=q;const my=++SR.seq;let d={rows:[],total:0};
  const dg=q.replace(/\D/g,"");let jobq=null;
  if(q&&/^[\d\s-]+$/.test(q)&&/[-\s]/.test(q)&&dg.length>=5&&dg.length<=7){for(const c of [dg.slice(0,5),dg.slice(0,4)]){const t=await api("opps",{view:"all",q:c,limit:50});if((t.rows||[]).some(o=>String(o.quote_number)===c)){d=t;jobq=c;break}}}
  if(q&&!jobq){d=await api("opps",{view:"all",q,limit:50});
    if(!d.total&&/\s/.test(q)){const w=q.split(/\s+/).sort((a,b)=>b.length-a.length)[0];if(w&&w.length>2)d=await api("opps",{view:"all",q:w,limit:50})}}
  if(my!==SR.seq)return;const rows=(d.rows||[]).slice();const qq=jobq||q;rows.sort((a,b)=>(String(b.quote_number)===qq)-(String(a.quote_number)===qq));SR.rows=rows;SR.total=d.total||0;drawSearch()}
function drawSearch(){
  const body=SR.rows.length?`<div class="tw" style="max-height:62vh;overflow:auto"><table class="tight"><thead><tr><th>Quote #</th><th>Customer</th><th>Phone</th><th>Email</th><th>Status</th><th>Move date</th><th>Salesperson</th></tr></thead><tbody>`+
    SR.rows.map(o=>`<tr class="row" data-act="xsropen" data-id="${esc(o.id)}" style="cursor:pointer"><td><b>${esc(o.quote_number)}</b></td><td>${esc(o.customer_name||"")}</td><td class="nw">${esc(fphone(o.phone))}</td><td>${esc(o.email||"")}</td><td>${esc(STAT[o.status]||o.status||"")}</td><td class="nw">${esc(o.service_date||"")}</td><td>${esc(o.sales_rep||"")}</td></tr>`).join("")+`</tbody></table></div>${SR.total>SR.rows.length?`<p class="mut sml">Showing the first ${SR.rows.length} of ${SR.total}. Type more to narrow it down.</p>`:""}`
    :`<p class="mut">${SR.q?"Nothing found for “"+esc(SR.q)+"”.":"Type a name, phone number, email or quote number."}</p>`;
  const ex=document.getElementById("xsr_body");if(ex){ex.innerHTML=body;return}
  const m=modal(`<div class="ph" style="margin-bottom:8px"><h2 style="margin:0">Search</h2><span class="sp"></span><button class="btn" data-act="closemodal">Close</button></div><input id="xsr_q" type="search" placeholder="Name, phone, email or quote #" value="${esc(SR.q)}" style="width:100%;margin-bottom:10px"><div id="xsr_body">${body}</div>`,true);
  const i=document.getElementById("xsr_q");if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}}
ACT.gsearch=async el=>{const q=(el.value||"").trim();if(!q)return;try{SR.rows=[];SR.q=q;drawSearch();await runSearch(q)}catch(e){fail(e)}};
ACT.xsropen=el=>{closeModal();openOpp(el.dataset.id)};
let st=null;document.addEventListener("input",e=>{if(e.target&&e.target.id==="xsr_q"){clearTimeout(st);const v=e.target.value.trim();st=setTimeout(()=>runSearch(v).catch(fail),350)}});
/* ---- inbox ---- */
const IB={d:null,only:false,rep:""};
/* v2 (the database part of Dec 27, 2026): emails are in the list, every message has its own Mark Read, and opening a job marks nothing */
const ibx=async(a,p)=>{const d=await rpc("crm_inbox",a,p);window.crmIbx2=!!(d&&d.v2);return d};
const kind=r=>r.channel==="voicemail"?`Voicemail${r.secs?" ("+r.secs+"s)":""}`:r.channel==="email"?"Email":"",line1=r=>(r.subject&&!String(r.text||"").startsWith(r.subject)?r.subject+": ":"")+(r.text||"");
function drawInbox(){const d=IB.d||{rows:[],unread:0},rows=d.rows.filter(r=>!IB.only||r.unread);
  const html=`<div class="ph" style="margin-bottom:8px"><h2 style="margin:0">Inbox · incoming messages${IB.rep?" · "+esc(IB.rep):""}</h2><span class="sp"></span><label class="chk sml"><input type="checkbox" data-chg="xibonly" ${IB.only?"checked":""}> Only unanswered</label><button class="btn" data-act="xibreadall">Mark all read</button><button class="btn" data-act="closemodal">Close</button></div>
   <p class="mut sml">${d.v2?"Texts, voicemails and emails":"Texts and voicemails"} from customers in the last 30 days, from RingCentral and Smart Moving. Bold = not answered yet. Click one to open the lead and reply.</p>
   <div class="tw" style="max-height:64vh;overflow:auto"><table class="tight"><thead><tr><th>When</th><th>Customer</th><th>Message</th><th>Lead</th><th>Salesperson</th><th></th></tr></thead><tbody>`+
   (rows.length?rows.map(r=>`<tr class="row" data-act="xibopen" data-id="${esc(r.opp_id||"")}" data-ph="${esc(r.phone)}" data-key="${esc(r.key||"")}" style="cursor:pointer;${r.unread?"font-weight:600":"opacity:.8"}"><td class="nw sml">${fd(r.at)}</td><td>${esc(r.name||"Unknown")}<div class="mut sml">${esc(fphone(r.phone))}</div></td><td style="white-space:normal;overflow-wrap:anywhere;min-width:260px">${kind(r)?`<span class="mut">${kind(r)}</span> `:""}${esc(line1(r)||"(no text, open to see it)")}${r.n>1?` <span class="mut sml">(${r.n} messages)</span>`:""}</td><td class="nw">${r.quote?"#"+esc(r.quote):`<span class="mut sml">no lead</span>`}</td><td>${esc(r.rep||"")}<div class="mut sml">${esc(r.line||"")}</div></td><td class="nw sml">${r.answered?`<span class="mut">answered</span>`:r.unread?`<span style="color:#e0a02e">needs reply</span>${d.v2?`<br><button class="btn link sml" data-act="xibread1" data-key="${esc(r.key)}">Mark Read</button>`:""}`:`<span class="mut">read</span>`}</td></tr>`).join(""):`<tr><td colspan="6" class="mut">No messages.</td></tr>`)+`</tbody></table></div>`;
  const ex=document.getElementById("xib_wrap");if(ex){ex.innerHTML=html}else modal(`<div id="xib_wrap">${html}</div>`,true);badge(d.unread)}
ACT.xinboxall=async el=>{ddClose();IB.rep=el&&el.dataset.rep||"";try{IB.d=await ibx("list",IB.rep?{rep:IB.rep}:{});drawInbox()}catch(e){fail(e)}};
/* Smart Moving style: the inbox icon opens a small "Inbox" dropdown of unread customer messages; "See all" opens the full list */
const ddClose=()=>{const d=document.getElementById("xib_dd");if(d)d.remove()};
function drawDD(){const top=document.getElementById("x_topbar"),a=document.getElementById("x_inbox");if(!top||!a)return;
  let d=document.getElementById("xib_dd");if(!d){d=document.createElement("div");d.id="xib_dd";top.appendChild(d)}
  d.style.cssText="position:absolute;top:36px;z-index:60;width:min(360px,92vw);max-height:70vh;display:flex;flex-direction:column;background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:var(--shadow);color:var(--text)";
  d.style.left=Math.max(0,a.offsetLeft+a.offsetWidth-360)+"px";
  const D=IB.d,un=D?(D.rows||[]).filter(r=>r.unread):[];
  const ini=r=>{const n=String(r.name||"").trim().split(/\s+/).filter(Boolean);return n.length?((n[0][0]||"")+(n.length>1?n[n.length-1][0]:"")).toUpperCase():"?"},isE=r=>r.channel==="email";
  const row=r=>`<button class="xib-r" data-act="xibopen" data-id="${esc(r.opp_id||"")}" data-ph="${esc(r.phone)}" data-key="${esc(r.key||"")}" title="${esc(fd(r.at)+(r.quote?" · #"+r.quote:""))}"><i class="xib-c">${esc(ini(r))}</i><span class="xib-m"><b>${esc(r.name||fphone(r.phone)||"Unknown")}</b><span class="xib-t"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="${isE(r)?"M3 6h18v13H3zM3 7l9 7 9-7":"M4 4h16v12H9l-5 4zM8 8h8M8 12h5"}"/></svg><span>${isE(r)?`<b>${r.subject?"Subject:":"Email:"}</b> `:kind(r)?kind(r)+": ":""}${esc(line1(r)||"(no text, open to see it)")}${(r.un||r.n)>1?` (${r.un||r.n})`:""}</span></span></span></button>`;
  d.innerHTML=`<div class="xib-h"><span>Inbox ${D&&D.unread?`<b class="xib-n">${D.unread>99?"99+":D.unread}</b>`:""}</span><span class="xib-k">${un.length?`<button data-act="xibreadall2">Mark all read</button>`:""}<button data-act="xinboxall">See all</button></span></div>
   <div style="overflow:auto;flex:1">${D?(un.length?un.slice(0,12).map(row).join(""):`<div class="xib-e">You have no unread messages</div>`):`<div class="xib-e">Loading…</div>`}</div>`}
ACT.xinbox=async()=>{if(document.getElementById("xib_dd")){ddClose();return}drawDD();try{IB.d=await ibx("list",{});badge(IB.d.unread);drawDD()}catch(e){ddClose();fail(e)}};
ACT.xibreadall2=async()=>{try{IB.d=await ibx("read_all");badge(IB.d.unread);drawDD()}catch(e){fail(e)}};
document.addEventListener("keydown",ev=>{if(ev.key==="Escape")ddClose()});
document.addEventListener("click",ev=>{const d=document.getElementById("xib_dd");if(d&&!ev.target.closest("#xib_dd,#x_inbox"))d.remove()},true);
(function(){const s=document.createElement("style");s.textContent="#xib_dd .xib-h{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-bottom:1px solid var(--line);font-weight:700;font-size:13.5px}#xib_dd .xib-h button,#xib_dd .xib-f button{border:0;background:none;color:var(--link);cursor:pointer;font-size:12px}#xib_dd .xib-n{background:#2d6cc0;color:#fff;border-radius:9px;padding:0 6px;font-size:11px;margin-left:4px}#xib_dd .xib-r{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line);background:none;color:inherit;padding:9px 12px;cursor:pointer;font:inherit;font-size:13px}#xib_dd .xib-r:hover{background:var(--panel2)}#xib_dd .xib-a{float:right;font-size:11px;color:var(--muted)}#xib_dd .xib-t{font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}#xib_dd .xib-e{padding:22px 12px;text-align:center;color:var(--muted);font-size:13px}#xib_dd .xib-f{padding:8px 12px;border-top:1px solid var(--line);text-align:center}";document.head.appendChild(s)})();
ACT.xibopen=async el=>{const id=el.dataset.id,ph=el.dataset.ph,inDD=!!el.closest("#xib_dd");if(inDD)ddClose();if(!(id&&IB.d&&IB.d.v2))try{IB.d=await ibx("read",{phone:ph,key:el.dataset.key||undefined});badge(IB.d.unread)}catch(_){}
  if(id){if(!inDD)closeModal();openOpp(id)}else{if(!inDD)drawInbox();toast("No lead with this phone number yet: "+fphone(ph))}};
ACT.xibreadall=async()=>{try{IB.d=await ibx("read_all",IB.rep?{rep:IB.rep}:{});drawInbox()}catch(e){fail(e)}};
ACT.xibread1=async el=>{el.disabled=true;try{IB.d=await ibx("read",{key:el.dataset.key,rep:IB.rep||undefined});drawInbox()}catch(e){el.disabled=false;fail(e)}};
window.crmInboxTick=async()=>{try{const d=await ibx("count",{});cnt=d.unread;badge(cnt)}catch(_){}};
if(typeof CHG!=="undefined")CHG.xibonly=el=>{IB.only=el.checked;drawInbox()};
function badge(n){if(window.crmUnread)window.crmUnread(n);const a=document.getElementById("x_inbox");if(!a)return;let b=a.querySelector("b");if(n>0){if(!b){b=document.createElement("b");a.appendChild(b)}b.textContent=n>99?"99+":n}else if(b)b.remove()}
let last=0,cnt=null;
async function tick(){const top=document.getElementById("x_topbar");if(!top)return;let a=document.getElementById("x_inbox");
  if(!a){const old=[...top.querySelectorAll('a[href="#tasks"]')].find(x=>!x.closest(".hm-flagm,#hm_flagm,#nt_p,[hidden]"));if(!old)return;a=document.createElement("button");a.className="xib";a.id="x_inbox";a.dataset.act="xinbox";a.title="Inbox: incoming customer messages";a.innerHTML=old.innerHTML;old.replaceWith(a);if(cnt!=null)badge(cnt)}
  if(Date.now()-last>(MODE==="mcp"?600000:180000)&&document.visibilityState==="visible"){last=Date.now();try{const d=await ibx("count",{});cnt=d.unread;badge(cnt)}catch(_){}}}
setInterval(tick,2000);
})();

/* ============ New lead form: suggest an existing customer while typing the name, phone or email (like Smart Moving) ============ */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
const F={n_name:1,n_phone:1,n_email:1};let box=null,timer=null,seq=0,rows=[],cur=null;
const STAT={lead:"Lead",opportunity:"Opportunity",booked:"Booked",completed:"Completed",closed:"Closed",lost:"Lost",cancelled:"Cancelled",bad_lead:"Bad lead"};
const close=()=>{if(box){box.remove();box=null}};
const set=(id,v)=>{const e=document.getElementById(id);if(e&&v!=null&&v!=="")e.value=v};
function show(inp){close();if(!rows.length)return;cur=inp;const r=inp.getBoundingClientRect();box=document.createElement("div");box.className="xaddr";
  box.style.left=(r.left+window.scrollX)+"px";box.style.top=(r.bottom+window.scrollY+2)+"px";box.style.width=Math.max(r.width,420)+"px";
  box.innerHTML=`<div style="cursor:default;font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;opacity:.7">Existing customers · click to use</div>`+rows.map((o,i)=>`<div data-i="${i}"><b>${esc(o.customer_name||"(no name)")}</b> · ${esc(o.phone||"")}<small>${esc(o.email||"")} · #${esc(o.quote_number)} ${esc(STAT[o.status]||o.status||"")}${o.service_date?" · move "+esc(o.service_date):""} <a href="#" data-open="${esc(o.id)}" style="float:right">Open this lead</a></small></div>`).join("");
  box.addEventListener("mousedown",e=>{e.preventDefault();const a=e.target.closest("[data-open]");if(a){close();closeModal();openOpp(a.dataset.open);return}
    const d=e.target.closest("[data-i]");if(d)use(+d.dataset.i)});
  document.body.appendChild(box)}
function use(i){const o=rows[i];if(!o)return;clearTimeout(timer);seq++;set("n_name",o.customer_name);set("n_phone",o.phone);set("n_email",o.email);close();if(cur&&cur.isConnected)cur.dispatchEvent(new Event("change",{bubbles:true}));toast("Customer filled in from #"+o.quote_number)}
async function look(inp){const v=inp.value.trim(),dg=v.replace(/\D/g,"");const ok=inp.id==="n_phone"?dg.length>=6:v.length>=3;if(!ok){close();return}const my=++seq;
  try{const d=await api("opps",{view:"all",q:v,limit:8});if(my!==seq||document.activeElement!==inp)return;const seen=new Set();rows=(d.rows||[]).filter(o=>{const k=(o.customer_name||"").toLowerCase()+"|"+String(o.phone||"").replace(/\D/g,"").slice(-10);if(seen.has(k))return false;seen.add(k);return true}).slice(0,6);show(inp)}catch(_){}}
document.addEventListener("input",e=>{const t=e.target;if(!t||!F[t.id])return;clearTimeout(timer);timer=setTimeout(()=>look(t),MODE==="mcp"?700:350)});
document.addEventListener("focusout",e=>{if(e.target&&F[e.target.id])setTimeout(close,180)});
/* arrows and Enter pick from the list, Escape closes the list only: without this it closed the whole window */
document.addEventListener("keydown",e=>{if(!box||e.target!==cur)return;const L=[...box.querySelectorAll("[data-i]")];let i=L.findIndex(x=>x.classList.contains("on"));
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();i=e.key==="ArrowDown"?Math.min(i+1,L.length-1):Math.max(i-1,0);L.forEach((x,k)=>x.classList.toggle("on",k===i));L[i].scrollIntoView({block:"nearest"})}
  else if(e.key==="Enter"&&i>=0){e.preventDefault();e.stopPropagation();use(i)}
  else if(e.key==="Escape"){e.preventDefault();e.stopPropagation();seq++;close()}},true);
})();

/* ============ Password reset that does not depend on the Supabase redirect: our own emailed one-time link ============ */
(function(){
"use strict";
const URL_="https://bkymlwbzrfsqdgpiyeed.supabase.co/rest/v1/rpc/crm_pw_reset",KEY="sb_publishable_dHJPMSW3sfZMFoX1E7lhTA__Q2xmZji";
const e_=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function call(action,p){const r=await fetch(URL_,{method:"POST",headers:{apikey:KEY,"Content-Type":"application/json"},body:JSON.stringify({action,p})});const j=await r.json().catch(()=>null);if(!r.ok)throw new Error((j&&(j.message||j.error))||"Could not reach the CRM. Try again.");return j}
document.addEventListener("click",async e=>{const a=e.target.closest&&e.target.closest("#l_forgot");if(!a)return;e.preventDefault();e.stopImmediatePropagation();
  const email=((document.getElementById("l_email")||{}).value||"").trim(),box=document.getElementById("l_fmsg");if(!box)return;
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){box.innerHTML='<div class="banner bad" style="margin-top:8px">Type your email above first, then press “Forgot password?”.</div>';return}
  box.innerHTML='<div class="banner" style="margin-top:8px">Sending…</div>';
  try{await call("request",{email});box.innerHTML='<div class="banner ok" style="margin-top:8px">If <b>'+e_(email)+'</b> is on the CRM user list, a reset link is on its way from info@elitefurnituremoving.com. Open it and choose a new password. Check spam too.</div>'}
  catch(err){box.innerHTML='<div class="banner bad" style="margin-top:8px">'+e_(err.message)+'</div>'}},true);
const m=/[?&]pwreset=([0-9a-f-]{36})/i.exec(location.search);
if(m){const tok=m[1];const ov=document.createElement("div");ov.style.cssText="position:fixed;inset:0;z-index:9999;background:#11161c;color:#eef2f6;display:flex;align-items:center;justify-content:center;font:16px system-ui,Arial,sans-serif;padding:16px";
  ov.innerHTML='<form id="xpw_f" style="background:#1a222b;border:1px solid #2b3642;border-radius:12px;padding:24px;max-width:420px;width:100%"><h2 style="margin:0 0 6px">Choose a new password</h2><p style="margin:0 0 14px;color:#9aa7b4;font-size:14px">Elite Furniture Moving CRM. At least 10 characters.</p><input id="xpw_a" type="password" autocomplete="new-password" placeholder="New password" style="width:100%;padding:12px;margin-bottom:10px;border-radius:8px;border:1px solid #2b3642;background:#0f141a;color:#eef2f6;font-size:16px"><input id="xpw_b" type="password" autocomplete="new-password" placeholder="Type it again" style="width:100%;padding:12px;margin-bottom:12px;border-radius:8px;border:1px solid #2b3642;background:#0f141a;color:#eef2f6;font-size:16px"><div id="xpw_m" style="margin-bottom:10px;font-size:14px"></div><button type="submit" style="width:100%;padding:13px;border:0;border-radius:8px;background:#2fa35a;color:#fff;font-weight:700;font-size:16px;cursor:pointer">Save password</button></form>';
  const add=()=>{document.body.appendChild(ov);const f=document.getElementById("xpw_f"),msg=document.getElementById("xpw_m");
    f.addEventListener("submit",async ev=>{ev.preventDefault();const a=document.getElementById("xpw_a").value,b=document.getElementById("xpw_b").value;
      if(a.length<10){msg.style.color="#ffb4a8";msg.textContent="The password needs at least 10 characters.";return}
      if(a!==b){msg.style.color="#ffb4a8";msg.textContent="The two passwords are not the same.";return}
      msg.style.color="#9aa7b4";msg.textContent="Saving…";
      try{const r=await call("set",{token:tok,password:a});f.innerHTML='<h2 style="margin:0 0 8px">Password changed</h2><p style="color:#9df0bb">You can now sign in as '+e_(r.email||"")+' with the new password.</p><a href="'+location.pathname+'" style="display:block;text-align:center;padding:13px;border-radius:8px;background:#2fa35a;color:#fff;font-weight:700;text-decoration:none">Go to sign in</a>'}
      catch(err){msg.style.color="#ffb4a8";msg.textContent=err.message}})};
  if(document.body)add();else document.addEventListener("DOMContentLoaded",add)}
})();
