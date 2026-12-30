/* Settings history (Dec 26, 2026): #sethist, admins only. Opened from Settings, Company Audit Activity.
   Every change to a CRM setting (contracts, templates, tariffs, price lists) keeps the version before it (trigger crm_settings_keep).
   This page lists them, shows what was different and puts one back. Contacts nobody. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof VIEWS==="undefined")return;
const E=s=>esc(s==null?"":String(s)),adm=()=>!!(BOOT&&BOOT.me&&BOOT.me.role==="admin"),here=()=>(location.hash||"").slice(1)==="sethist";
const NAME={docs:"Contracts and documents",doc_applies:"Which jobs get which document",templates:"Email and text templates",tpl_edit:"Email and text templates",tpl_on:"Templates switched on or off",tariffs:"Tariffs",tariff:"Tariff",services:"Additional services",
  rate_overrides:"Special rates by date",company:"Company details",portal:"Customer portal",x_scripts:"Sales scripts",inv_catalog:"Inventory items",inventory:"Inventory settings",roles_edit:"Roles and permissions",automation:"Automation rules",
  automation_on:"Automation switched on or off",storage:"Storage",valuation:"Valuation",deposits:"Deposits",sales_goals:"Sales goals",cs_review_links:"Review links",vm_drop:"Voicemail drop",sm_in_use:"Smart Moving in use",seed:"Starting values"};
const plain=k=>{const s=String(k).replace(/^(smx:|x_)/,"").replace(/[^A-Za-z0-9]+/g," ").trim();return s.charAt(0).toUpperCase()+s.slice(1)};
const name=k=>NAME[k]||(k.startsWith("smx:doc:")?"Document: "+(((SET||{})[k]||{}).name||"removed"):k.startsWith("smx:t:")?"Tariff details":plain(k));
const when=t=>new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"});
/* readable words of a value that may hold HTML; the parser never runs or loads anything */
function text(v){if(v==null||v==="")return "(empty)";if(v===true)return "Yes";if(v===false)return "No";let s=String(v);
  if(s.includes("<")||s.includes("&")){const d=new DOMParser().parseFromString(s,"text/html");d.querySelectorAll("style,script").forEach(x=>{x.textContent=""});d.querySelectorAll("br,p,div,li,tr,h1,h2,h3").forEach(x=>x.after("\n"));s=d.body.textContent}
  return s.replace(/[ \t\u00a0]+/g," ").replace(/\s*\n\s*/g,"\n").trim()||"(formatting only)"}
/* every single value with its path; a list entry goes by its name or id, so an added entry does not make the rest look changed */
function flat(v,path,out){
  if(!v||typeof v!=="object"){out.set(path.join(" › "),v);return out}
  const seen={};
  for(const [k,x] of Object.entries(v)){let n=k;
    if(Array.isArray(v)){n=x&&typeof x==="object"?String(x.name||x.title||x.id||+k+1):String(+k+1);seen[n]=(seen[n]||0)+1;if(seen[n]>1)n+=" ("+seen[n]+")"}
    flat(x,[...path,n],out)}
  return out}
const diff=(a,b)=>{const x=flat(a,[],new Map()),y=flat(b,[],new Map()),r=[];for(const k of new Set([...x.keys(),...y.keys()]))if(x.get(k)!==y.get(k))r.push([k,x.get(k),y.get(k)]);return r};
/* of a long text, only the part around the change */
function part(a,b){a=text(a);b=text(b);if(a===b)return ["(formatting only)","(formatting only)"];if(a.length<260&&b.length<260)return [a,b];
  let i=0,j=0;const m=Math.min(a.length,b.length);while(i<m&&a[i]===b[i])i++;while(j<m-i&&a[a.length-1-j]===b[b.length-1-j])j++;
  const cut=s=>{const f=Math.max(0,i-60),t=Math.min(s.length,s.length-j+60),p=s.slice(f,t);return (f?"…":"")+(p.length>600?p.slice(0,600)+"…":p)+(t<s.length?"…":"")};
  return [cut(a),cut(b)]}
let L=null,O=null;
const read=p=>restCall("crm_settings_hist",{p},p.action!=="restore");
function draw(){if(!here())return;const h=ph("Settings","Settings History",O?'<button class="btn" data-act="sthback">Back to the list</button>':"");
  if(O){const d=diff(O.then,O.now);
    const rows=d.slice(0,80).map(([k,a,b])=>{const [x,y]=part(a,b);return `<tr><td>${E(k||"Value")}</td><td>${E(x)}</td><td>${E(y)}</td></tr>`}).join("");
    $("#view").innerHTML=h+`<div class="cl ca"><div class="cl-card"><h3>${E(name(O.key))}</h3><p class="mut" style="margin:0 0 12px">The version before ${E(O.who||"the system")} changed it on ${when(O.at)}, next to how it is now.</p>
     ${d.length?`<div style="overflow-x:auto"><table class="tight sth" style="width:100%"><thead><tr><th>Where</th><th>Then</th><th>Now</th></tr></thead><tbody>${rows}</tbody></table></div>${d.length>80?`<p class="mut">And ${d.length-80} more differences.</p>`:""}
     <p style="margin:14px 0 0"><button class="btn pri" data-act="sthput">Put this version back</button></p>`:'<p style="margin:0">This version is the same as now.</p>'}</div></div>`;return}
  const rows=L.map(x=>`<tr><td class="nw">${when(x.at)}</td><td>${E(name(x.key))}</td><td>${E(x.who||"System")}</td><td><button class="btn sm" data-act="sthshow" data-id="${E(x.id)}">What changed</button></td></tr>`).join("");
  $("#view").innerHTML=h+`<div class="cl ca"><div class="cl-card"><p class="mut" style="margin:0 0 12px">Contracts, templates, tariffs and other settings. The version before each change is kept, up to 40 for each setting. Several saves by one person within 10 minutes count as one change.</p>
   ${rows?`<div style="overflow-x:auto"><table class="tight" style="width:100%"><thead><tr><th>Changed</th><th>Setting</th><th>Who</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p style="margin:0">Nothing has been changed since the history started.</p>'}</div></div>`}
VIEWS.sethist=async()=>{if(!BOOT)await reboot();$$("#rail a").forEach(a=>a.classList.toggle("on",a.dataset.r==="settings"));O=null;
  if(!adm()){$("#view").innerHTML=ph("Settings","Settings History")+'<p class="mut">Only an admin can see this page.</p>';return}
  $("#view").innerHTML=ph("Settings","Settings History")+'<p class="mut">Loading…</p>';L=await read({action:"list"})||[];draw()};
Object.assign(ACT,{sthopen:()=>go("sethist"),sthback:()=>{O=null;draw()},
 sthshow:async el=>{el.disabled=true;try{O=await read({action:"get",id:el.dataset.id});draw();scrollTo(0,0)}catch(e){el.disabled=false;fail(e)}},
 sthput:async el=>{if(!O||!confirm(`Put back "${name(O.key)}" as it was before ${when(O.at)}? The way it is now stays in this history.`))return;el.disabled=true;
  try{await read({action:"restore",id:O.id});toast("The earlier version is back");await reboot(true);O=null;L=await read({action:"list"})||[];draw()}catch(e){el.disabled=false;fail(e)}}});
const css=document.createElement("style");css.textContent="#view .sth{table-layout:fixed}#view .sth td{vertical-align:top;white-space:pre-line;overflow-wrap:anywhere}#view .sth td:first-child{color:var(--muted)}#view .sth th:first-child{width:24%}";document.head.appendChild(css);
})();
