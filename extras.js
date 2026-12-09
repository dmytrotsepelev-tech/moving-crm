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
function show(inp){close();if(!items.length)return;cur=inp;const r=inp.getBoundingClientRect();box=document.createElement("div");box.className="xaddr";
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
ACT.xscripts=async()=>{try{if(!SC.rows)SC.rows=await rpc("crm_scripts","list");if(!SC.sel){const f=SC.rows.find(r=>r.kind==="script"&&r.call_type==="Incoming");SC.sel=f&&f.id}SC.edit=false;draw()}catch(e){fail(e)}};
ACT.xspick=el=>{SC.sel=el.dataset.id;SC.edit=false;draw();const r=document.querySelector(".xs-right");if(r)r.scrollTop=0};
ACT.xsedit=()=>{SC.edit=!SC.edit;draw()};
ACT.xssave=async()=>{const cur=SC.rows.find(r=>r.id===SC.sel),b=document.getElementById("xs_body");if(!cur||!b)return;try{SC.rows=await rpc("crm_scripts","save",{id:cur.id,name:cur.name,body:b.innerHTML});SC.edit=false;draw();toast("Saved")}catch(e){fail(e)}};
if(typeof CHG!=="undefined")CHG.xsq=el=>{SC.q=el.value;draw();const i=document.getElementById("xs_q");if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}};
document.addEventListener("input",e=>{if(e.target&&e.target.id==="xs_q"){clearTimeout(SC.t);const v=e.target.value;SC.t=setTimeout(()=>{SC.q=v;draw();const i=document.getElementById("xs_q");if(i){i.focus();i.setSelectionRange(v.length,v.length)}},250)}});
const st=document.createElement("style");
st.textContent=".xs-wrap{display:grid;grid-template-columns:290px minmax(0,1fr);gap:16px;height:72vh}.xs-left{overflow:auto;border-right:1px solid var(--line);padding-right:10px}.xs-right{overflow:auto;padding-right:6px}.xs-g{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:14px 0 4px}.xs-i{display:block;width:100%;text-align:left;border:0;background:none;color:var(--text);padding:8px 10px;border-radius:6px;cursor:pointer;font-size:13.5px;line-height:1.3}.xs-i:hover{background:rgba(127,127,127,.15)}.xs-i.on{background:#2d6cc0;color:#fff;font-weight:600}.xs-body{font-size:15px;line-height:1.6;padding:4px 2px}.xs-body ul,.xs-body ol{padding-left:22px}.xs-body li{margin:6px 0}.xs-greet{background:rgba(45,108,192,.12);border-left:3px solid #2d6cc0;border-radius:6px;padding:8px 12px;margin-bottom:10px;font-size:15px}.xs-greet b{display:block;font-size:11px;letter-spacing:.06em;text-transform:uppercase;opacity:.75}.xs-greet p{margin:2px 0}.xs-reb{border:1px solid var(--line);border-radius:8px;margin:6px 0;padding:0 12px}.xs-reb summary{cursor:pointer;font-weight:600;padding:10px 0}@media(max-width:800px){.xs-wrap{grid-template-columns:1fr;height:auto}.xs-left{border-right:0;max-height:30vh}}";
document.head.appendChild(st);
})();
