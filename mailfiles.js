/* Sales tab composer: files on an email, and drafts that wait for you (Dec 26, 2026).
   Files go into the job's own Files (bucket crm-files) and the server only accepts files of the same job.
   Drafts stay in this browser, one per job and kind (note, email, call, text), for 30 days. Used by salestab.js. */
(function(){
"use strict";
const E=s=>esc(s==null?"":String(s)),KEY="crm_draft_",MAX=7,OKX=/\.(pdf|docx?|xlsx?|csv|txt|png|jpe?g|heic|webp)$/i,IMG=/\.(png|jpe?g|heic|webp)$/i,M={};let menu=false,busy=0;
const id=()=>P&&P.opp&&P.opp.id,list=()=>M[id()]||(M[id()]=[]),mbs=L=>L.reduce((s,f)=>s+num(f.mb),0);
const css=document.createElement("style");css.textContent=`.mf{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 0 0}.mf-f{display:inline-flex;gap:6px;align-items:center;border:1px solid var(--line);background:var(--panel2);border-radius:14px;padding:3px 10px;font-size:13px;max-width:100%;overflow-wrap:anywhere}.mf-f button{background:none;border:0;cursor:pointer;color:var(--muted);font-size:15px;line-height:1;padding:0}`;document.head.appendChild(css);
const own=()=>(((P.opp.extra||{}).files)||[]).filter(f=>f.path&&String(f.path).startsWith(P.opp.quote_number+"/")&&(!f.bucket||f.bucket==="crm-files")&&OKX.test(f.name||f.path)&&!list().some(x=>x.path===f.path));
function html(){if(MODE!=="rest")return "";const L=list(),o=own();
  return `<div class="mf" id="mf_box"><button class="st-chip" data-act="mfpick" ${busy?"disabled":""}>${busy?"Uploading…":"Attach files"}</button><input type="file" id="mf_in" multiple hidden accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,image/*" data-chg="mfadd">
   ${o.length?`<span class="st-dd"><button class="st-lnk" data-act="mfmenu">From this job's files</button>${menu?`<div class="st-menu" style="left:0;right:auto;max-height:260px;overflow:auto;min-width:240px">${o.map(f=>`<button data-act="mfuse" data-p="${E(f.path)}">${E(f.name)}</button>`).join("")}</div>`:""}</span>`:""}
   ${L.map((f,i)=>`<span class="mf-f">${E(f.name)} <span class="mut">${num(f.mb)<0.1?"under 0.1":num(f.mb).toFixed(1)} MB</span><button data-act="mfrm" data-i="${i}" aria-label="Remove ${E(f.name)}">×</button></span>`).join("")}</div>`}
const redraw=()=>{const b=$("#mf_box");if(b)b.outerHTML=html()};
function room(L,mb){if(L.length>=10){toast("An email can carry up to 10 files",true);return false}if(mbs(L)+mb>MAX){toast("The files on one email can be up to "+MAX+" MB together",true);return false}return true}
CHG.mfadd=async el=>{const files=[...el.files],o=P.opp,L=list(),added=[];el.value="";if(!files.length)return;busy=1;redraw();
  try{await restCall("crm_jobtabs",{p:{quote:String(o.quote_number)}},true); /* refreshes the sign-in if needed */
    for(const f of files){const mb=f.size/1048576;if(!OKX.test(f.name)){toast(f.name+" can't be attached. Use PDF, Word, Excel, text or a picture",true);continue}if(!room(L,mb))break;
      const cat=IMG.test(f.name)?"Customer":"Documents",path=o.quote_number+"/"+cat.toLowerCase()+"/"+Date.now()+"-"+f.name.replace(/[^A-Za-z0-9._ -]/g,"_").replace(/\.{2,}/g,".");
      const r=await fetch(CFG.url+"/storage/v1/object/crm-files/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":f.type||"application/octet-stream"},body:f});
      if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error("Upload failed: "+(j.message||r.status))}
      const x={name:f.name,path,category:cat,at:new Date().toISOString(),by:(BOOT.me||{}).name||"",mb:mb.toFixed(2)};added.push(x);L.push(x)}
  }catch(e){fail(e)}
  if(added.length&&id()===o.id)try{setBundle(await restCall("crm_sales",{action:"extra_save",p:{id:o.id,key:"files",value:[...(((P.opp.extra||{}).files)||[]),...added],log:added.length+" file(s) added to Files"}},true))}catch(e){fail(e)}
  busy=0;redraw()};
Object.assign(ACT,{mfpick:()=>{const i=$("#mf_in");if(i)i.click()},mfmenu:()=>{menu=!menu;redraw()},
  mfuse:el=>{const f=own().find(x=>x.path===el.dataset.p);menu=false;if(f&&room(list(),num(f.mb)))list().push(f);redraw()},mfrm:el=>{list().splice(+el.dataset.i,1);redraw()}});
/* drafts */
const get=()=>{try{return JSON.parse(localStorage.getItem(KEY+id())||"{}")||{}}catch(_){return {}}};
function put(d){try{if(["note","email","call","text"].some(k=>d[k])){d.at=Date.now();d.q=P.opp.quote_number;d.n=P.opp.customer_name||"";localStorage.setItem(KEY+id(),JSON.stringify(d))}else localStorage.removeItem(KEY+id())}catch(_){}}
try{for(const k of Object.keys(localStorage))if(k.startsWith(KEY)){const d=JSON.parse(localStorage.getItem(k)||"{}");if(!(Date.now()-d.at<2592e6))localStorage.removeItem(k)}}catch(_){}
const val=s=>{const e=$(s);return e?e.value:""};
function save(k){if(!id())return;const d=get(),ed=$("#st_ed");if(k==="email"){const v={s:val("#st_subj"),e:ed?ed.innerHTML:"",c:val("#st_cc")};if(v.s.trim()||(ed&&ed.innerText.trim())||v.c.trim())d.email=v;else delete d.email}else{const b=val("#st_body");if(b.trim())d[k]=b;else delete d[k]}put(d)}
function restore(k){const v=get()[k];if(!v)return;let did=false;
  if(k==="email"){const s=$("#st_subj"),e=$("#st_ed"),c=$("#st_cc");if(!e||e.innerText.trim()||s.value.trim())return;s.value=v.s||"";const t=document.createElement("template");t.innerHTML=v.e||"";t.content.querySelectorAll("script,iframe,object,embed,img,svg").forEach(x=>x.remove());t.content.querySelectorAll("*").forEach(x=>[...x.attributes].forEach(a=>{if(/^on/i.test(a.name)||/^\s*javascript:/i.test(a.value))x.removeAttribute(a.name)}));e.replaceChildren(t.content);if(c)c.value=v.c||"";did=true}
  else{const b=$("#st_body");if(!b||b.value.trim())return;b.value=v;did=true}
  if(did&&!$("#mf_dr")){const f=$(".st-comp .st-cb");if(f)f.insertAdjacentHTML("beforeend",`<div class="mut sml" id="mf_dr" style="padding-top:6px">Your saved draft. <button class="st-lnk" data-act="mfdrop" data-k="${E(k)}">Discard</button></div>`)}}
ACT.mfdrop=el=>{const k=el.dataset.k;clear(k);if(k==="email"){$("#st_subj").value="";$("#st_ed").innerHTML="";if($("#st_cc"))$("#st_cc").value=""}else $("#st_body").value="";const n=$("#mf_dr");if(n)n.remove()};
/* from: the job the message belonged to, when the person has gone to another one in the meantime */
function clear(k,from){if(from&&from!==id()){try{const d=JSON.parse(localStorage.getItem(KEY+from)||"{}")||{};delete d[k];["note","email","call","text"].some(x=>d[x])?localStorage.setItem(KEY+from,JSON.stringify(d)):localStorage.removeItem(KEY+from)}catch(_){}if(k==="email")M[from]=[];return}
  const d=get();delete d[k];put(d);if(k==="email")M[id()]=[]}
window.crmMail={html,save,restore,clear,files:()=>list().map(f=>({name:f.name,path:f.path})),busy:()=>!!busy};
})();
