/* ============ Storage: Dashboard, Accounts, Containers, Aging, Invoices, Create Account wizard, Account page.
   Built to work like Smart Moving's Storage section (copied from it on Dec 8, 2026, including its 23 closed accounts and 65 invoices).
   Data lives in crm_storage_accounts / _containers / _invoices / _payments / _flags, reached through the crm_storage database function.
   This file is owned by the "Storage" chat. ============ */
(function(){
if(typeof NAV==="undefined"||typeof VIEWS==="undefined")return;
if(!NAV.some(n=>n[0]==="storage")){const i=NAV.findIndex(n=>n[0]==="accounting");NAV.splice(i<0?NAV.length-1:i,0,["storage","Storage","box"]);}

const S={page:"dash",acct:null,acctTab:"details",open:{info:true,rates:false,util:false,lots:false},
  f:{type:"",status:"Active",card:"",req:"",q:""},cf:{view:"all",type:"",q:""},inv:{view:"unpaid",q:""},ag:{q:""},w:null};
ST.stor=S;
const BIG=()=>(BOOT&&BOOT.settings&&BOOT.settings.storage)||{};
const LIST=k=>k==="discounts"&&(BIG()[k]||[]).length&&!BIG()[k].includes("Credit")?[...BIG()[k],"Credit"]:BIG()[k]||({warehouses:["24/7 Secure Facility"],container_types:["Vault","Locker","Pallet","Room"],zones:[],
  lot_colors:["Black","Blue","Brown","Green","Magenta","Orange","Pink","Purple","Red","White","Yellow"],
  recurring_types:["Monthly SIT","Monthly Perm","Valuation SIT","Valuation Perm","Custom"],one_time_types:["Warehouse Handling","Hourly Labor","Custom"],
  discounts:["First Month 50% off","Credit"],oversized_items:["Custom"]}[k]||[]);
const STORAGE_METHODS=["By CWT","By Container","By Flat Rate","By Cubic Foot"], VAL_METHODS=["By CWT","By Flat Rate","By Cubic Foot"], HANDLING_METHODS=["By CWT","By Container","By Hour","By Cubic Foot"];
const FEE=()=>num(BIG().card_fee_pct??3), feeOf=a=>a&&a.waive_card_fee?0:FEE(), withFee=(v,a)=>Math.round((num(v)+Math.round(num(v)*feeOf(a))/100)*100)/100;
const feeTxt=(v,a,what)=>feeOf(a)?`${money(v)} ${what} + ${feeOf(a)}% card fee`:`${money(v)} ${what}, no card fee`;
const PHONE_TYPES=["Mobile","Home","Work","Other"];

async function stc(action,p={}){
  setBusy(1);
  try{
    if(MODE==="mcp"){
      if(!/^[a-z_]+$/.test(action)) throw new Error("bad action");
      const u=new TextEncoder().encode(JSON.stringify(p)); let bin=""; for(let i=0;i<u.length;i+=0x8000) bin+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
      const query="select public.crm_storage('"+action+"', convert_from(decode('"+btoa(bin)+"','base64'),'UTF8')::jsonb) as r";
      const res=await mcp.callTool("Supabase","execute_sql",{project_id:CFG.project,query},{cache:false});
      const rows=extractRows(res); if(!rows||!rows.length) throw new Error("Unexpected reply from the database."); return rows[0].r;
    }
    return await restCall("crm_storage",{action,p},true);
  }finally{setBusy(-1)}
}

/* ---------- styles ---------- */
const css=`
.st-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:12px}
.st-cards .card{min-height:88px} .st-cards h4{margin-bottom:8px}
.st-big{font-size:22px;font-weight:600;display:flex;align-items:center;gap:6px}
.st-split{display:grid;grid-template-columns:1fr 1fr;gap:8px} .st-split>div+div{border-left:1px solid var(--line);padding-left:12px}
.st-charts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:16px}
.st-charts .card h4{display:flex;align-items:center;gap:6px;margin-bottom:8px} .st-charts .card h4 .sp{flex:1}
.st-sched{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px}
.st-warn{color:var(--orange)} .stg-pill{display:inline-block;font-size:11.5px;font-weight:600;border-radius:4px;padding:2px 8px;color:#fff;white-space:nowrap}
.stg-pill.miss{background:var(--orange)} .stg-pill.ok{background:var(--teal)} .stg-pill.Active{background:var(--accent);color:var(--accent-ink)} .stg-pill.Closed{background:#5b6672} .stg-pill.Creating{background:var(--info)}
.stg-pill.Paid{background:#2c3a33} .stg-pill.Unpaid{background:var(--warn)} .stg-pill.Void{background:#7b8794} .stg-pill.Overdue{background:var(--bad)}
.st-acct{display:grid;grid-template-columns:340px minmax(0,1fr);gap:16px;align-items:start}
.st-left{background:var(--panel);border:1px solid var(--line);border-radius:8px;overflow:hidden}
.st-left .top{text-align:center;padding:14px 12px 12px;border-bottom:1px solid var(--line)}
.st-avt{width:64px;height:64px;border-radius:50%;background:var(--accent);color:var(--accent-ink);display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:600;margin:0 auto 8px}
.st-icons{display:flex;gap:6px;justify-content:center;margin-top:10px} .st-icons button{border:1px solid var(--line);background:var(--panel2);border-radius:6px;padding:5px 7px;cursor:pointer;color:var(--link)}
.st-acc>button{width:100%;display:flex;align-items:center;background:none;border:0;border-top:1px solid var(--line);padding:11px 14px;font:inherit;font-weight:600;color:var(--text);cursor:pointer;text-align:left}
.st-acc>button .sp{flex:1} .st-acc .bd{padding:0 14px 12px}
.st-left{font-size:13px}.st-left .k{line-height:1.3;margin-bottom:1px}.st-kv{display:flex;flex-direction:column;gap:9px} .st-kv .k{font-size:10.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);font-weight:600}
.st-sec{background:var(--panel);border:1px solid var(--line);border-radius:8px;margin-bottom:12px}
.st-sec .hd{display:flex;align-items:center;gap:12px;padding:11px 14px;border-bottom:1px solid var(--line);font-weight:600} .st-sec .hd .sp{flex:1}
.st-sec .bd{padding:10px 14px} .st-sec table th{background:var(--panel2)}
.st-wiz{display:grid;grid-template-columns:230px minmax(0,1fr);background:var(--panel);border:1px solid var(--line);border-radius:8px;max-width:1002px}
.st-steps{background:var(--panel2);padding:18px 16px;border-right:1px solid var(--line);border-radius:8px 0 0 8px}
.st-steps h3{font-size:18px;margin-bottom:14px} .st-steps button{display:flex;gap:10px;align-items:center;background:none;border:0;padding:8px 0;font:inherit;color:var(--text);cursor:pointer;width:100%;text-align:left}
.st-steps button i{font-style:normal;width:22px;height:22px;border-radius:50%;background:var(--line);display:flex;align-items:center;justify-content:center;font-size:11.5px;font-weight:600}
.st-steps button.on{font-weight:700} .st-steps button.on i{background:var(--accent);color:var(--accent-ink)}
.st-steps button:disabled{cursor:default;opacity:.6}
.st-form{min-width:0;padding:18px 20px;display:flex;flex-direction:column;gap:12px} .st-form h2{font-size:20px} .st-form .g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.st-form .acts{display:flex;gap:8px;justify-content:flex-end;margin-top:6px}
.st-res{border:1px solid var(--line);border-radius:6px;max-height:230px;overflow:auto;background:var(--panel)}
.st-res button{display:block;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);padding:8px 10px;font:inherit;color:var(--text);cursor:pointer}
.st-res button:hover{background:var(--panel2)}
.st-chip{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:6px;padding:8px 10px;background:var(--panel2)} .st-chip .sp{flex:1}
.st-tot{display:flex;flex-direction:column;align-items:flex-end;gap:4px} .st-tot div{display:flex;gap:14px} .st-tot b{min-width:90px;text-align:right}
.st-pay{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:6px;padding:10px 12px;cursor:pointer;background:var(--panel)}
.st-pay.on{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.st-inv{font-size:13.5px} .st-inv table td,.st-inv table th{padding:6px 8px}
@media (max-width:1100px){.st-cards{grid-template-columns:1fr 1fr}.st-charts,.st-sched{grid-template-columns:minmax(0,1fr)}.st-acct{grid-template-columns:minmax(0,1fr)}.st-wiz{grid-template-columns:minmax(0,1fr)}}
.st-foot{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:18px} .st-foot .btn{min-height:45px;padding:0 18px} .st-panel{display:flex;flex-direction:column;gap:12px} .st-panel table input{width:100%;min-width:0} .st-panel .r input{text-align:right}
.st-note{border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:6px;padding:10px 12px;background:var(--panel2)} .st-note.bad{border-left-color:var(--bad)}
@media print{#rail,#top,.st-noprint{display:none!important}}
/* storage screens like Smart Moving: badges, menus, side panel parts */
#view .stg-pill,#modal .stg-pill,#stg_panel .stg-pill{font-size:14px;font-weight:400;line-height:14px;padding:5px 8px;border-radius:4px}
.stg-pill.it-in{background:#306eba} .stg-pill.it-rq{background:#b45309} .stg-pill.it-sc{background:#5b6672} .stg-pill.it-tr{background:#7c3aed} .stg-pill.it-out{background:#15803d}
.stg-i{cursor:help;color:var(--link);font-weight:400;font-size:14px} .stg-ok{color:#15803d;font-weight:700;font-size:17px} :root[data-ui=dark] .stg-ok{color:#4ade80}
.stg-q{margin-left:auto;min-width:220px} #view .stg-pill.ok{background:#0f766e;color:#fff} #view .stg-rel :is(td,th){padding-left:7px;padding-right:7px} #stg_panel{position:relative;z-index:79} #stg_panel :is(input,select,textarea){font-weight:400} .st-split>div{padding-right:8px} #view .st-sched table.tight :is(td,th){padding-left:8px;padding-right:8px} #view .st-sched .clip{max-width:170px} .stg-g2,.stg-g3{display:grid;grid-template-columns:1fr 1fr;gap:0 16px;align-items:end} .stg-g3{grid-template-columns:1fr 1fr 1fr}
#stg_panel .sx-f{display:block;margin-bottom:16px} #stg_panel .sx-f>span{display:block;margin-bottom:4px} #stg_panel .sx-f :is(input,select,textarea){width:100%} #stg_panel h4{margin:18px 0 6px} #stg_panel p{margin:0 0 12px}
#stg_panel .chk{font-weight:400!important} .stg-ck{display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-bottom:1px solid var(--line);cursor:pointer} .stg-ck input{margin-top:3px;flex:none}
.stg-tgl{display:grid;grid-template-columns:1fr 1fr;gap:8px 14px;margin:-8px 0 16px} .stg-tags{display:flex;gap:4px;flex-wrap:wrap;margin-top:3px}
.stg-tag{display:inline-block;font-size:12px;line-height:16px;border:1px solid var(--line);border-radius:10px;padding:0 8px;color:var(--text);background:var(--panel2);white-space:nowrap} .stg-tag.ov{border-color:var(--orange);color:var(--orange)} .stg-dmg{font-size:12px;color:var(--bad);font-weight:600}
.stg-th{width:40px;height:40px;object-fit:cover;border-radius:4px;background:var(--panel2);display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;color:var(--muted)}
.stg-ivf{padding:12px 14px 0;margin:0!important;gap:8px} .stg-ivf input[type=search]{min-width:170px} .stg-ivf .cj-f{max-width:170px} .stg-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;background:var(--panel2);margin-top:10px} .stg-bar[hidden]{display:none}
.stg-tabs{display:flex;border-bottom:1px solid var(--line);padding:0 25px;background:var(--panel)} .stg-tabs button{background:none;border:0;border-bottom:2px solid transparent;padding:12px 14px;font:inherit;font-size:14px;color:var(--text);cursor:pointer} .stg-tabs button.on{border-color:#5096eb;font-weight:600}
.stg-kv{display:grid;grid-template-columns:1fr 1fr;gap:14px 16px;margin-top:12px} .stg-kv span{display:block;font-size:12px;color:var(--muted)} .stg-kv b{font-weight:500;font-size:15px;overflow-wrap:anywhere} .stg-log{padding:9px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
.stg-ph{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-top:12px} .stg-ph figure{margin:0;min-width:0} .stg-ph img,.stg-file{width:100%;height:120px;object-fit:cover;border-radius:6px;background:var(--panel2);cursor:pointer;border:1px solid var(--line)} .stg-ph figcaption{overflow-wrap:anywhere;margin-top:4px} .stg-file svg{width:32px;height:32px}
#view .st-charts{--ag4:#1c3f73} :root[data-ui=dark] #view .st-charts{--ag4:#e3effc} #view .st-sched .tw input[type=checkbox]{display:block;margin:0 auto} #view .st-sched .tw th{height:45px;padding-top:0;padding-bottom:0;box-sizing:border-box}
#view .st-sched .hd .ac-lnk{font-size:14px;font-weight:400;color:var(--link)} #view .st-sched .hd .ac-lnk .ic,#view .stg-pop{width:14px;height:14px;vertical-align:-2px} #view .stg-jl{display:flex;align-items:center;gap:6px;min-width:0} #view .stg-jl>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap} #view .stg-jl svg{flex:none} #view#view .subtabs .tb-r.keep .ac-lnk{color:var(--link)} #view#view .subtabs .tb-r.keep{padding-bottom:0}
.st-lnkp{display:flex;gap:8px;margin:0 0 0 26px;flex-wrap:wrap}
@media (max-width:700px){.st-cards{grid-template-columns:1fr} #view .st-cards .card{min-height:0} .stg-q{margin-left:0;width:100%} .st-form .g2,.stg-tgl{grid-template-columns:1fr} .st-form{padding:16px 14px} .st-steps{display:flex;overflow-x:auto;gap:14px;padding:10px 14px;border-right:0;border-bottom:1px solid var(--line);border-radius:8px 8px 0 0} .st-steps h3{display:none} .st-steps button{width:auto;white-space:nowrap;padding:4px 0} .st-sec .hd{flex-wrap:wrap;row-gap:6px} .stg-ivf input[type=search],.stg-ivf .cj-f{max-width:none;width:100%} .st-tot div{flex-wrap:wrap;justify-content:flex-end}}
`;
if(!document.getElementById("stcss")){const st=document.createElement("style");st.id="stcss";st.textContent=css;document.head.appendChild(st)}

const fph=p=>{const d=String(p||"").replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(p||"")};
const dt=d=>d?sdate(String(d).slice(0,10)):"--";
const dts=d=>{if(!d)return"--";const x=pd(String(d).slice(0,10));return (x.getMonth()+1)+"/"+x.getDate()+"/"+String(x.getFullYear()).slice(2)};
const dtt=t=>t?new Date(t).toLocaleDateString("en-US",{month:"numeric",day:"numeric",year:"2-digit"})+" "+new Date(t).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}):"--";
const pill=(s,cls)=>`<span class="stg-pill ${esc(cls||s)}">${esc(s)}</span>`;
const today=()=>BOOT.today||iso(new Date());
const invState=i=>i.status==="Unpaid"&&i.due&&i.due<today()?"Overdue":i.status;
const initials=n=>String(n||"?").split(/[\s,&]+/).filter(Boolean).slice(0,3).map(w=>w[0]).join("").toUpperCase();
const head=(title,extra)=>ph("Storage",title,["Containers","Aging","Invoices"].includes(title)?extra||"":`${extra||""}<button class="btn pri" data-act="stnew">Create Account</button>`);
const isAdm=()=>((BOOT&&BOOT.me)||{}).role==="admin";
const tabs=()=>subtabs("sttab",S.page,[["dash","Dashboard"],["accounts","Accounts"],["containers","Containers"],["aging","Aging"],["invoices","Invoices"]])
  .replace(/<\/div>$/,["accounts","containers","invoices"].includes(S.page)?`<span class="tb-r keep">${S.page==="invoices"?'<button class="ac-lnk" data-act="strunbill" title="Create the invoices that are due today for active accounts">Run billing</button>':""}<button class="ac-lnk" data-act="stexport" title="Opens in Excel">Export</button></span></div>`:"</div>");

VIEWS.storage=async()=>{await reboot();
  if(S.page==="acct"&&S.acct)return renderAcct();
  if(S.page==="wiz"&&S.w)return renderWiz();
  if(S.page==="accounts")return renderAccounts();
  if(S.page==="containers")return renderContainers();
  if(S.page==="aging")return renderAging();
  if(S.page==="invoices")return renderInvoices();
  if(S.page==="settings"&&isAdm())return renderStSettings();
  S.page="dash";return renderDash();
};
ACT.sttab=el=>{S.page=el.dataset.t;go("storage");route()};
ACT.stback=()=>{S.page=S.from||"accounts";S.acct=null;route()};
function openAcct(id){S.from=(S.page==="acct"||S.page==="wiz")?(S.from||"accounts"):S.page;S.page="acct";S.acct=id;if((location.hash||"").slice(1)!=="storage")location.hash="storage";else route()}
window.openStorageAccount=openAcct;
ACT.stacct=el=>openAcct(el.dataset.id);
ACT.stjob=(el,e)=>{e.stopPropagation();openOpp(el.dataset.id)};

/* ---------- calls to the newer storage functions, side panel, row menu, small windows ---------- */
const rpcOf=fn=>async(action,p={})=>{setBusy(1);try{
  if(MODE==="mcp"){if(!/^[a-z_]+$/.test(action))throw new Error("bad action");const u=new TextEncoder().encode(JSON.stringify(p));let bin="";for(let i=0;i<u.length;i+=0x8000)bin+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
    const res=await mcp.callTool("Supabase","execute_sql",{project_id:CFG.project,query:"select public."+fn+"('"+action+"', convert_from(decode('"+btoa(bin)+"','base64'),'UTF8')::jsonb) as r"},{cache:false});
    const rows=extractRows(res);if(!rows||!rows.length)throw new Error("Unexpected reply from the database.");return rows[0].r}
  return await restCall(fn,{action,p},true)}finally{setBusy(-1)}};
const uic=window.stgUi=rpcOf("crm_storage_ui");
const noFn=e=>/could not find the function|does not exist|PGRST202|schema cache/i.test(String(e&&e.message||e));
/* full lists from Settings > Storage (names, fees, zones by warehouse, tag descriptions) */
let CF=null;
async function cfg(fresh){if(CF&&!fresh&&Date.now()-CF.at<60000)return CF;const nm=k=>LIST(k).map(n=>({name:n}));
  try{CF={...await uic("config"),at:Date.now()}}catch(e){if(!CF)CF={warehouses:nm("warehouses"),zones:nm("zones"),types:nm("container_types"),oversized:nm("oversized_items"),tags:nm("inventory_tags"),labels:{},at:0}}
  ["warehouses","zones","types","oversized","discounts","tags"].forEach(k=>{if(!Array.isArray(CF[k]))CF[k]=[]});CF.labels=CF.labels||{};return CF}
const LBL=k=>((CF&&CF.labels)||{})[k+"Label"]||{x:"Aisle",y:"Row",z:"Shelf"}[k];
const zonesFor=wh=>{if(!CF)return LIST("zones");const w=CF.warehouses.find(x=>x.name===wh);return CF.zones.filter(z=>!z.warehouseId||!w||!w.id||z.warehouseId===w.id).map(z=>z.name)};
const typeNames=()=>CF&&CF.types.length?CF.types.map(t=>t.name):LIST("container_types");
const stLoc=c=>[c.ctype||c.type,c.zone,c.location].filter(Boolean).join(" · ");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function closeP(){const p=document.getElementById("stg_panel");if(p)p.remove()}
ACT.stgx=()=>{if(S.pnlBack){const f=S.pnlBack;S.pnlBack=null;return f()}closeP()};
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#modal.open"))closeP()});
window.addEventListener("hashchange",closeP);
function panel(title,body,foot,top){closeP();const d=document.createElement("div");d.id="stg_panel";
  d.innerHTML=`<div class="xp-bg" data-act="stgx"></div><div class="xp sx-xp" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="xp-h"><b>${esc(title)}</b><button data-act="stgx" aria-label="Close">✕</button></div>${top||""}<div class="xp-b">${body}</div>${foot?`<div class="xp-f"><span class="sp" style="flex:1"></span>${foot}</div>`:""}</div>`;
  document.body.appendChild(d);setTimeout(()=>{const f=d.querySelector(".xp-b :is(input,select,textarea):not([type=checkbox])");if(f)f.focus()},30);return d}
const pf=(label,id,v,o={})=>`<label class="sx-f ${o.cls||""}"><span>${label}</span>${o.list?`<select id="${id}" ${o.x||""}>${o.blank!=null?`<option value="">${esc(o.blank)}</option>`:""}${[...new Set([...o.list,v].filter(z=>z!=null&&z!==""))].map(z=>`<option ${String(z)===String(v??"")?"selected":""}>${esc(z)}</option>`).join("")}</select>`
  :o.area?`<textarea id="${id}" rows="${o.area}" ${o.x||""}>${esc(v??"")}</textarea>`:`<input id="${id}" type="${o.t||"text"}" ${o.t==="number"?'step="any" min="0"':""} value="${esc(v??"")}" ${o.x||""}>`}</label>`;
/* the blue button stays faded until every field with a * is filled (and, when editing, until something changed) */
function panelGate(d,btn,edit){const all=()=>$$(".xp-b :is(input,select,textarea)",d),val=()=>JSON.stringify(all().map(i=>i.type==="checkbox"?i.checked:i.value)),was=val();
  const run=()=>setTimeout(()=>{const b=$(btn,d);if(b)b.disabled=(edit&&val()===was)||$$(".sx-f",d).some(l=>/\*$/.test($("span",l).textContent)&&!$("input,select",l).value.trim())},0);
  d.addEventListener("input",run);d.addEventListener("change",run);run()}
const cancelBtn='<button class="btn" data-act="stgx">Cancel</button>';
/* ⋮ menu: [label, action, data attributes, red] */
function kmenu(el,items){const o=document.getElementById("sx_kbm");if(o){o.remove();if(S.kbEl===el){S.kbEl=null;return}}S.kbEl=el;const m=document.createElement("div");m.id="sx_kbm";m.className="stg-menu";m.style.cssText="position:fixed;left:0;top:0";
  m.innerHTML=items.filter(Boolean).map(i=>`<button data-act="${i[1]}" ${Object.entries(i[2]||{}).map(([k,v])=>`data-${k}="${esc(v)}"`).join(" ")}${i[3]?' style="color:var(--bad)"':""}>${esc(i[0])}</button>`).join("");document.body.appendChild(m);
  const b=el.getBoundingClientRect(),w=m.offsetWidth,h=m.offsetHeight;m.style.cssText=`position:fixed;left:${Math.max(8,Math.min(innerWidth-w-8,b.right-w))}px;top:${b.bottom+2+h>innerHeight?Math.max(8,b.top-h-2):b.bottom+2}px`;
  setTimeout(()=>document.addEventListener("click",()=>{m.remove();S.kbEl=null},{once:true}),0)}
const kb=(act,data,label)=>`<button class="sv-kb" data-act="${act}" ${Object.entries(data||{}).map(([k,v])=>`data-${k}="${esc(v)}"`).join(" ")} aria-label="${esc(label||"More")}">⋮</button>`;
/* a yes / no window in the app (true only for yes) */
let askDone=null;
function ask(title,html,yes,no,bad){if(askDone)askDone(false);return new Promise(r=>{askDone=v=>{askDone=null;r(v)};
  modal(`<h2>${esc(title)}</h2><div style="margin:10px 0 16px">${html}</div><div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="btn link" data-act="stgno">${esc(no||"Cancel")}</button><button class="btn ${bad?"bad":"pri"}" data-act="stgyes">${esc(yes)}</button></div>`)})}
ACT.stgno=()=>{const f=askDone;closeModal();if(f)f(false)};ACT.stgyes=()=>{const f=askDone;closeModal();if(f)f(true)};
const TI=t=>`<span class="stg-i" title="${esc(t)}" tabindex="0" role="note" aria-label="${esc(t)}">ⓘ</span>`;
/* print a page of our own */
function printWin(title,html){const w=window.open("","_blank");if(!w){toast("Allow pop-ups to print",true);return}
  w.document.write(`<title>${esc(title)}</title><style>body{font-family:Arial;padding:24px;font-size:13px}table{border-collapse:collapse;width:100%;margin:6px 0 18px}td,th{border:1px solid #999;padding:6px;text-align:left}h2{margin:0 0 4px}h3{margin:18px 0 2px}.bx{display:inline-block;width:15px;height:15px;border:1.5px solid #000}.k{width:26px;text-align:center}@media print{.pk{break-inside:avoid}}</style><body>${html}</body>`);w.document.close();setTimeout(()=>w.print(),300)}
function saveCsv(name,rows){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+rows.map(r=>r.map(c=>'"'+String(c??"").replace(/"/g,'""')+'"').join(",")).join("\r\n")+"\r\n"],{type:"text/csv"}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
function readCsv(t){t=String(t).replace(/^\ufeff/,"");const out=[];let row=[],f="",q=false;for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}else if(c==='"')q=true;else if(c===","){row.push(f);f=""}else if(c==="\n"||c==="\r"){if(c==="\r"&&t[i+1]==="\n")i++;row.push(f);out.push(row);row=[];f=""}else f+=c}if(f||row.length){row.push(f);out.push(row)}return out.filter(r=>r.some(c=>c.trim()))}

/* ---------- tiny charts ---------- */
function niceMax(v){if(v<=0)return 100;const p=Math.pow(10,Math.floor(Math.log10(v)));return [1,2,2.5,5,10].map(m=>m*p).find(x=>x>=v)||10*p}
function bars(pts,fmt){const max=niceMax(Math.max(0,...pts.map(p=>num(p.v))));const W=390,H=120,L=52,T=8,b=18,w=(W-L)/Math.max(1,pts.length);const y=v=>T+H-v/max*H;
  return `<svg viewBox="0 0 ${W} ${T+H+b}" width="100%" role="img" aria-label="Revenue by month" style="max-height:190px">${[0,.25,.5,.75,1].map(f=>`<line x1="${L}" x2="${W}" y1="${y(f*max)}" y2="${y(f*max)}" stroke="var(--line)"/><text x="${L-5}" y="${y(f*max)+3}" font-size="11" text-anchor="end" fill="var(--muted)">$${Math.round(f*max).toLocaleString()}</text>`).join("")}
  ${pts.map((p,i)=>{const h=num(p.v)/max*H;return `<rect x="${L+i*w+w/2-3}" y="${y(num(p.v))}" width="6" height="${h}" fill="var(--accent)"><title>${fmt(p)}: ${money(p.v)}</title></rect><text x="${L+i*w+w/2}" y="${T+H+15}" font-size="11" text-anchor="middle" fill="var(--muted)">${pd(p.m).toLocaleDateString("en-US",{month:"short"})}</text>`}).join("")}</svg>`}
function line(pts){const W=390,H=120,L=52,T=8,b=18,w=(W-L-16)/(pts.length-1||1);const y=v=>T+H-num(v)/100*H;
  return `<svg viewBox="0 0 ${W} ${T+H+b}" width="100%" role="img" aria-label="Occupancy by month" style="max-height:190px">${[0,20,40,60,80,100].map(v=>`<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L-5}" y="${y(v)+3}" font-size="11" text-anchor="end" fill="var(--muted)">${v}%</text>`).join("")}
  <polyline fill="none" stroke="var(--info)" stroke-width="1.5" points="${pts.map((p,i)=>`${L+i*w},${y(p.v)}`).join(" ")}"/>${pts.map((p,i)=>`<circle cx="${L+i*w}" cy="${y(p.v)}" r="2" fill="var(--info)"><title>${p.v}%</title></circle><text x="${L+i*w}" y="${T+H+15}" font-size="11" text-anchor="middle" fill="var(--muted)">${pd(p.m).toLocaleDateString("en-US",{month:"short"})}</text>`).join("")}</svg>`}
function agingChart(a){const parts=[["0-30 days",a.b1,"#a9cdf5"],["31-60 days",a.b2,"#5096eb"],["61-90 days",a.b3,"#306eba"],["90+ days",a.b4,"var(--ag4)"]];const tot=parts.reduce((s,p)=>s+num(p[1]),0);
  const R=46,C=2*Math.PI*R;let off=0;
  return `<div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin-top:10px"><svg viewBox="0 0 120 120" width="130" height="130" role="img" aria-label="Past due by age"><circle cx="60" cy="60" r="${R}" fill="none" stroke="var(--panel2)" stroke-width="20"/>${tot?parts.map(p=>{const l=num(p[1])/tot*C,x=l?`<circle cx="60" cy="60" r="${R}" fill="none" stroke="${p[2]}" stroke-width="20" stroke-dasharray="${l} ${C-l}" stroke-dashoffset="${-off}" transform="rotate(-90 60 60)"><title>${p[0]}: ${money(p[1])}</title></circle>`:"";off+=l;return x}).join(""):""}</svg>
  <div class="st-lg" style="flex:1;min-width:150px">${parts.map(p=>`<div><span style="width:11px;height:11px;background:${p[2]};border-radius:2px"></span>${p[0]}<span class="sp" style="flex:1"></span>${money(p[1])}</div>`).join("")}</div></div>`}

/* ---------- Dashboard ---------- */
const svgI=(p,cls)=>`<svg class="${cls||"ic"}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${p}"/></svg>`;
const inboxI=svgI("M4 5h16l1 9v5H3v-5zM3 14h5l1.500 3h5L16 14h5"),warnI=svgI("M12 4l9.500 16h-19zM12 10v4.500M12 17.200v.3"),popI=svgI("M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5","stg-pop");
async function renderDash(){
  let d;try{d=await uic("dash")}catch(e){if(!noFn(e))throw e;d=await stc("dash")}
  const card=(t,body)=>`<div class="card"><h4>${t}</h4>${body}</div>`;const cn=n=>`<div class="mut sml">${num(n)} container${num(n)===1?"":"s"}</div>`;
  const day=(k,t)=>card(t,`<div class="st-split"><div><div class="st-big">${d[k+"_in"]}</div><div class="sml">Move Ins</div>${d[k+"_in_c"]===undefined?"":cn(d[k+"_in_c"])}</div><div><div class="st-big">${d[k+"_out"]}</div><div class="sml">Move Outs</div>${cn(d[k+"_out_c"])}</div></div>`);
  S.pick=new Set();
  $("#view").innerHTML=head("Dashboard")+tabs()+`
  <div class="st-cards">
    ${card("Release Requests "+TI("Number of requests received from customers via the Storage Portal that have not yet been created into a new job."),`<div class="st-big">${inboxI}${d.requests}</div><a href="#" data-act="streq" class="sml">View All Requests</a>`)}
    ${card("Needs Account "+TI("Booked jobs with storage whose move-in date is today or earlier and that have no storage account yet."),`<div class="st-big"><span class="st-warn" style="display:inline-flex">${warnI}</span>${d.needs}</div>`)}
    ${day("today","Today")}${day("tomorrow","Tomorrow")}
  </div>
  <div class="st-charts">
    <div class="card"><h4>Revenue<span class="sp"></span><span class="mut sml">Expected this month: <b style="color:var(--link)">${money(d.expected)}</b></span></h4>${bars(d.revenue||[],p=>pd(p.m).toLocaleDateString("en-US",{month:"long",year:"numeric"}))}</div>
    <div class="card"><h4>Occupancy<span class="sp"></span><span class="mut sml">Current: <b style="color:var(--link)">${d.occ_now}%</b></span></h4>${line(d.occupancy||[])}</div>
    <div class="card"><h4>Aging<span class="sp"></span><span class="mut sml">Past Due: <b style="color:var(--link)">${money(num(d.aging.b1)+num(d.aging.b2)+num(d.aging.b3)+num(d.aging.b4))}</b></span></h4>${agingChart(d.aging)}</div>
  </div>
  <h2 class="st-sch">Schedule <span>Next 7 days</span></h2>
  <div class="st-sched">
    <div class="st-sec"><div class="hd">Move Ins</div><div class="tw" style="border:0;box-shadow:none"><table class="tight"><thead><tr><th>Date</th><th>Job</th><th class="r">Vol/Weight</th><th>Status</th><th style="width:36px"></th></tr></thead><tbody>
      ${(d.move_ins||[]).map(m=>`<tr><td>${dt(m.service_date)}</td><td class="clip" style="max-width:190px"><a href="#" class="stg-jl" data-act="stjob" data-id="${m.id}"><span>${esc(m.quote_number)} - ${esc(m.customer_name||"")}</span>${popI}</a></td>
        <td class="r nw">${num(m.volume)?`${num(m.volume)} cu.ft / ${Math.round(num(m.weight)||num(m.volume)*7)} lbs`:"--"}</td>
        <td>${m.acct_no?pill("Account "+m.acct_no,"ok"):pill("Missing Account","miss")}</td>
        <td class="r">${kb("stinkb",{id:m.id,acct:m.account_id||"",no:m.acct_no||""},"Choices for job "+m.quote_number)}</td></tr>`).join("")||'<tr><td colspan="5" class="mut">No upcoming move ins.</td></tr>'}
    </tbody></table></div></div>
    <div class="st-sec"><div class="hd">Move Outs<span class="sp"></span><button class="ac-lnk" data-act="stpicksheet">Print Pick Sheet</button></div><div class="tw" style="border:0;box-shadow:none"><table class="tight"><thead><tr><th style="width:28px"><input type="checkbox" data-chg="stpickall" aria-label="Select all move outs"></th><th>Date</th><th>Account</th><th class="r">Containers</th><th class="r">Bal</th><th>Outbound Job</th></tr></thead><tbody>
      ${(d.move_outs||[]).map((m,i)=>`<tr><td><input type="checkbox" class="stpk" data-i="${i}" aria-label="Select ${esc(m.customer_name||"")}"></td><td>${dt(m.d)}</td><td class="clip" style="max-width:180px">${m.id?`<a href="#" data-act="stacct" data-id="${m.id}">${esc(m.acct_no)}</a> · ${esc(m.customer_name||"")}`:`${esc(m.customer_name||"")}<div class="st-warn sml" style="white-space:normal" title="No active storage account has this customer's phone or email.">⚠ No matching storage account</div>`}</td><td class="r">${m.id?num(m.conts):"--"}</td><td class="r">${m.id?money(m.bal):"--"}</td><td>${m.outbound?`<a href="#" data-act="stjob" data-id="${m.outbound.id}">${esc(m.outbound.quote)}</a>`:"--"}</td></tr>`).join("")||'<tr><td colspan="6" class="mut">No upcoming move outs.</td></tr>'}
    </tbody></table></div></div>
  </div>`;
  S.lastDash=d;
}
ACT.streq=()=>{S.page="accounts";S.f={type:"",status:"Active",card:"",req:"yes",q:""};route()};
ACT.stinkb=el=>{const x=el.dataset;kmenu(el,x.no?[x.acct?["Open Account","stacct",{id:x.acct}]:null,["Open Job","stjob",{id:x.id}]]:[["Create Account","stfromjob",{id:x.id}],["Open Job","stjob",{id:x.id}],["Dismiss","stunflag",{id:x.id}]])};
ACT.stunflag=async el=>{if(!await ask("Take this job off the list?","<p>It will no longer count under Needs Account. The job itself does not change.</p>","Dismiss"))return;try{try{await uic("dismiss",{id:el.dataset.id})}catch(e){if(!noFn(e))throw e;await stc("unflag_job",{id:el.dataset.id})}route()}catch(e){fail(e)}};
CHG.stpickall=el=>$$(".stpk").forEach(c=>{c.checked=el.checked});
ACT.stpicksheet=()=>{const all=(S.lastDash||{}).move_outs||[];const t=$$(".stpk").filter(c=>c.checked).map(c=>all[+c.dataset.i]);const rows=t.length?t:all;if(!rows.length){toast("No move outs in the next 7 days",true);return}
  const b='<td class="k"><span class="bx"></span></td>';
  printWin("Pick sheet",`<h2>Storage Pick Sheet</h2><div>Printed ${esc(dt(today()))}</div>${rows.map(m=>`<div class="pk"><h3>${esc(m.acct_no||"No storage account")} · ${esc(m.customer_name||"")}</h3><div>Move out ${dt(m.d)}${m.outbound?" · Job "+esc(m.outbound.quote):""}${m.id?" · Balance "+money(m.bal):""}</div>
    <table><tr><th class="k"></th><th>Container</th><th>Type</th><th>Zone</th><th>Location</th></tr>${(m.containers||[]).map(c=>`<tr>${b}<td><b>${esc(c.number)}</b></td><td>${esc(c.type||"")}</td><td>${esc(c.zone||"")}</td><td>${esc(c.location||"")}</td></tr>`).join("")||`<tr><td></td><td colspan="4">${num(m.conts)?num(m.conts)+" containers":"No containers"}</td></tr>`}</table>
    ${(m.oversized||[]).length?`<table><tr><th class="k"></th><th>Oversized item</th><th>Qty</th><th>Zone</th></tr>${m.oversized.map(o=>`<tr>${b}<td>${esc(o.item)}</td><td>${num(o.qty)||1}</td><td>${esc(o.zone||"")}</td></tr>`).join("")}</table>`:""}
    ${(m.items||[]).length?`<table><tr><th class="k"></th><th>Items on this job</th><th>Qty</th><th>Container</th><th>Location</th></tr>${m.items.map(o=>`<tr>${b}<td>#${esc(o.no)} ${esc(o.name)}</td><td>${num(o.qty)}</td><td>${esc(o.container||"")}</td><td>${esc(o.location||"")}</td></tr>`).join("")}</table>`:""}</div>`).join("")}`)};

/* ---------- Accounts ---------- */
async function renderAccounts(){
  const f=S.f; const d=await stc("accounts",{type:f.type,status:f.status,card:f.card,req:f.req,q:f.q});
  const s=(k,list,lbl)=>`<select class="cj-f" data-chg="stf" data-f="${k}" aria-label="${lbl}">${list.map(o=>`<option value="${o[0]}" ${o[0]===f[k]?"selected":""}>${o[1]}</option>`).join("")}</select>`;
  $("#view").innerHTML=head("Accounts")+tabs()+`<div class="filters">
    ${s("type",[["","All Types"],["Residential","Residential"],["Commercial","Commercial"]],"Type")}
    ${s("status",[["Any","Any Status"],["Creating","Creating"],["Active","Active"],["Closed","Closed"]],"Status")}
    ${s("card",[["","Any Card Status"],["on","Card On File"],["off","Card Not On File"]],"Card")}
    ${s("req",[["","Any"],["yes","Has Requests"],["no","No Requests"]],"Release requests")}
    <input type="search" class="stg-q" placeholder="Search accounts…" value="${esc(f.q)}" data-chg="stf" data-f="q" aria-label="Search accounts"></div>
  <div class="tw"><table class="tight"><thead><tr><th class="thsort">Account</th><th class="thsort">Status</th><th class="thsort">Client</th><th class="thsort">Type</th><th class="thsort">Move In</th><th class="thsort">Est. Move Out</th><th class="thsort">Next Invoice</th><th class="xp-only">Balance</th><th class="thsort">Card on File</th><th>Release Requests</th><th style="width:50px"></th></tr></thead><tbody>
  ${d.rows.map(r=>`<tr class="row" data-act="stacct" data-id="${r.id}"><td><a href="#" data-act="stacct" data-id="${r.id}">${esc(r.acct_no)}</a></td><td>${pill(r.status)}</td>
    <td class="clip" style="max-width:260px">${esc(r.customer_name||"")}</td><td>${esc(r.customer_type)}</td><td>${dts(r.date_in)}</td><td>${dts(r.est_date_out)}</td><td>${r.status==="Active"?dts(r.next_invoice):"--"}</td>
    <td class="xp-only">${money(r.balance)}</td><td>${r.card_on_file?`<span class="stg-ok" title="${esc(r.card_on_file)}" role="img" aria-label="Card on file: ${esc(r.card_on_file)}">✓</span>`:"--"}</td><td>${num(r.release_requests)||""}</td><td class="r">${kb("stacctkb",{id:r.id,s:r.status},"Choices for account "+r.acct_no)}</td></tr>`).join("")||'<tr><td colspan="11" class="mut">No accounts match your filters. Try choosing a different filter or changing your search.</td></tr>'}
  </tbody></table></div>`;
}
CHG.stf=el=>{S.f[el.dataset.f]=el.value;clearTimeout(CHG.stf.t);CHG.stf.t=setTimeout(route,el.dataset.f==="q"?300:0)};
ACT.stacctkb=(el,e)=>{e.stopPropagation();const x=el.dataset;kmenu(el,[["Open","stacct",{id:x.id}],x.s==="Closed"?["Reopen Account","stacctgo",{id:x.id,go:"streopen"}]:["Close Account","stacctgo",{id:x.id,go:"stclose"},1]])};
/* the Close and Reopen windows belong to the account page: open it, then show the window (it lists the balance and the containers) */
ACT.stacctgo=async el=>{const id=el.dataset.id,go=el.dataset.go;S.acctTab="details";openAcct(id);for(let i=0;i<60;i++){await wait(100);if(S.page!=="acct"||S.acct!==id)return;if(cur()&&cur().id===id&&$(".st-acct"))return ACT[go]({dataset:{id}})}};

/* ---------- Containers (one list, also shown in Settings > Storage > Containers) ---------- */
async function renderContainers(){
  const f=S.cf;await cfg();let d;try{d=await uic("containers",{view:f.view,type:f.type,q:f.q})}catch(e){if(!noFn(e))throw e;d=await stc("containers",{view:f.view,type:f.type,q:f.q})}
  const many=CF.warehouses.length>1;
  $("#view").innerHTML=head("Containers",`${isAdm()?'<button class="btn ol" data-act="stcup">Upload Containers</button>':""}<button class="btn pri" data-act="stcont">Add Container</button>`)+tabs()+`<div class="filters">
    <select class="cj-f" data-chg="stcf" data-f="view" aria-label="Show"><option value="all" ${f.view==="all"?"selected":""}>All</option><option value="occupied" ${f.view==="occupied"?"selected":""}>In Use</option><option value="empty" ${f.view==="empty"?"selected":""}>Empty</option></select>
    <select class="cj-f" data-chg="stcf" data-f="type" aria-label="Type"><option value="">All Types</option>${typeNames().map(t=>`<option ${t===f.type?"selected":""}>${esc(t)}</option>`).join("")}</select>
    <input type="search" class="stg-q" placeholder="Search containers…" value="${esc(f.q)}" data-chg="stcf" data-f="q" aria-label="Search containers"></div>
  <div class="tw"><table class="tight"><thead><tr><th class="thsort">Container Number</th><th class="thsort">Type</th><th>Accounts</th>${many?'<th class="thsort">Warehouse</th>':""}<th class="thsort">Zone</th><th>Location</th><th style="width:40px"></th></tr></thead><tbody>
  ${d.rows.map(c=>`<tr class="row" data-act="stcont" data-id="${c.id}"><td><b>${esc(c.number)}</b></td><td>${esc(c.ctype||"")}</td><td>${c.account_id?`<a href="#" data-act="stacct" data-id="${c.account_id}">${esc(c.acct_no)} · ${esc(c.customer_name||"")}</a>${num(c.items)?` <span class="mut sml">${c.items} item${num(c.items)===1?"":"s"}</span>`:""}`:'<span class="mut">Empty</span>'}</td>${many?`<td>${esc(c.warehouse||"")}</td>`:""}<td>${esc(c.zone||"")}</td><td>${esc(c.location||"")}</td><td class="r">${kb("stcontkb",{id:c.id},"Choices for container "+c.number)}</td></tr>`).join("")||`<tr><td colspan="${many?7:6}" class="mut">No containers match your filters. Try choosing a different filter or changing your search.</td></tr>`}
  </tbody></table></div>`;
  S.conts=d.rows;
}
CHG.stcf=el=>{S.cf[el.dataset.f]=el.value;clearTimeout(CHG.stcf.t);CHG.stcf.t=setTimeout(route,el.dataset.f==="q"?300:0)};
ACT.stcontkb=(el,e)=>{e.stopPropagation();const c=(S.conts||[]).find(x=>x.id===el.dataset.id)||{};kmenu(el,[["Edit","stcont",{id:c.id}],c.account_id?["Open Account","stacct",{id:c.account_id}]:["Delete","stcontdel",{id:c.id},1]])};
ACT.stcont=async(el,e)=>{if(e&&e.target.closest&&e.target.closest('[data-act="stacct"]'))return;const id=el.dataset.id;await contPanel(id?(S.conts||[]).find(x=>x.id===id):null)};
/* the same Add / Edit Container panel on both pages; the warehouse shows only when there is more than one */
async function contPanel(c,after){await cfg(true);c=c||{};S.contAfter=after||null;const whs=CF.warehouses.map(w=>w.name),wh=c.warehouse||whs[0]||"";
  const d=panel(c.id?"Edit Container":"Add Container",`${pf("Number *","sc_no",c.number)}${pf("Type *","sc_type",c.ctype||"",{list:typeNames(),blank:"Select a type"})}${whs.length>1?pf("Warehouse *","sc_wh",wh,{list:whs,x:'data-chg="stcwh"'}):`<input type="hidden" id="sc_wh" value="${esc(wh)}">`}
    <div id="sc_zb">${zoneSel(wh,c.zone)}</div><div class="stg-g3">${["x","y","z"].map(k=>pf(LBL(k),"sc_"+k,c[k])).join("")}</div>${c.location&&!c.x&&!c.y&&!c.z?`<p class="mut sml">Location now: ${esc(c.location)}</p>`:""}`,`${cancelBtn}<button class="btn pri" data-act="stcontsave" data-id="${c.id||""}">${c.id?"Update":"Create"}</button>`);panelGate(d,"[data-act=stcontsave]",!!c.id)}
window.stgContPanel=contPanel;
const zoneSel=(wh,z)=>{const L=zonesFor(wh);return pf(L.length?"Zone *":"Zone","sc_zone",z&&!L.length?z:L.includes(z)?z:"",{list:L,blank:L.length?"Select a zone":"No zones added yet"})};
CHG.stcwh=el=>{$("#sc_zb").innerHTML=zoneSel(el.value,"")};
ACT.stcontsave=async el=>{const p={id:el.dataset.id||null,number:$("#sc_no").value.trim(),ctype:$("#sc_type").value,warehouse:$("#sc_wh").value,zone:$("#sc_zone").value,x:$("#sc_x").value,y:$("#sc_y").value,z:$("#sc_z").value};
  if(!p.number)return toast("Number is required.",true);if(!p.ctype)return toast("Type is required.",true);if(!p.zone&&zonesFor(p.warehouse).length)return toast("Zone is required.",true);
  el.disabled=true;try{await uic("container_save",p);closeP();toast(p.id?"Container updated":"Container created");const f=S.contAfter;S.contAfter=null;f?f():route()}catch(e){el.disabled=false;fail(e)}};
ACT.stcontdel=async el=>{if(!await ask("Delete this container?","<p>Only an empty container can be deleted. This cannot be undone.</p>","Delete","Cancel",1))return;try{await uic("container_delete",{id:el.dataset.id});route()}catch(e){fail(e)}};
/* Upload Containers (CSV): new container types and zones are added to Settings by themselves */
const contCols=()=>["Number","Type","Warehouse","Zone",LBL("x"),LBL("y"),LBL("z")];
ACT.stcup=async()=>{await cfg(true);panel("Upload Containers",`<p><b>Step 1.</b> Download and complete the container template. Number and Type are required.</p><p><a href="#" data-act="stcuptpl">Download Template</a></p>
  <p><b>Step 2.</b> Upload the completed file.</p><label class="sx-f"><span>Completed file (CSV)</span><input type="file" accept=".csv,text/csv" data-chg="stcupf"></label><p class="mut sml">In Excel, use Save As and pick CSV. Container types and zones that are not in Settings yet are added there for you. The warehouse must already be in Settings; leave it blank for ${esc((CF.warehouses[0]||{}).name||"the default one")}.</p><div id="stcup_r" class="sml"></div>`,'<button class="btn" data-act="stgx">Close</button>')};
ACT.stcuptpl=()=>saveCsv("storage-containers-template.csv",[contCols()]);
CHG.stcupf=async el=>{const f=el.files&&el.files[0],out=$("#stcup_r");if(!f)return;const rows=readCsv(await f.text());el.value="";if(rows.length<2){out.textContent="The file has no container rows.";return}
  const H=rows[0].map(h=>h.trim().toLowerCase().replace(/\s*\*.*$/,""));if(!H.includes("number")&&!H.includes("container number")){out.textContent="The first row must have the column names from the template.";return}
  const ax=["x","y","z"].map(k=>LBL(k).toLowerCase());const recs=rows.slice(1).map(r=>{const o=Object.fromEntries(H.map((h,i)=>[h,(r[i]||"").trim()]));["x","y","z"].forEach((k,i)=>{if(o[k]===undefined&&o[ax[i]]!==undefined)o[k]=o[ax[i]]});return o});
  const why=s=>s.length?`<br>Skipped:<br>${s.map(x=>esc(x.name+": "+x.why)).join("<br>")}`:"";
  try{const t=await uic("containers_import",{rows:recs,dry_run:true});if(!t.created){out.innerHTML="Nothing to add."+why(t.skipped||[]);return}
    S.cupRows=recs;out.innerHTML=`<p><b>${t.created} container${t.created===1?"":"s"} ready to add.</b>${why(t.skipped||[])}</p><button class="btn pri" data-act="stcupgo">Add ${t.created} container${t.created===1?"":"s"}</button>`}catch(e){fail(e)}};
ACT.stcupgo=async el=>{el.disabled=true;try{const r=await uic("containers_import",{rows:S.cupRows||[]});S.cupRows=null;["types","zones"].forEach((k,i)=>{if(r[k])SET["smx:storage/"+["container-types","zones"][i]]=r[k]});BOOT_AT=0;CF=null;closeP();toast(`${r.created} container${r.created===1?"":"s"} added`);route()}catch(e){el.disabled=false;fail(e)}};

/* ---------- Aging ---------- */
async function renderAging(){
  const d=await stc("aging",{q:S.ag.q}); const sum=k=>d.rows.reduce((s,r)=>s+num(r[k]),0);
  const box=(l,k)=>`<div class="card"><h4>${l}</h4><div class="st-ov"><span>Overdue</span><b>${money(sum(k))}</b></div></div>`;
  $("#view").innerHTML=head("Aging",`<button class="btn pri" data-act="stprint">Print</button><button class="btn ol" data-act="stexport">Export</button>`)+tabs()+`<div class="st-cards ag">${box("0-30 Days","b1")}${box("31-60 Days","b2")}${box("61-90 Days","b3")}${box("90+ Days","b4")}</div>
  <div class="filters"><input type="search" placeholder="Name..." value="${esc(S.ag.q)}" data-chg="stag" style="min-width:220px;margin-left:auto" aria-label="Search aging"></div>
  <div class="tw"><table class="tight"><thead><tr><th>Account</th><th>Phone</th><th class="r">0-30 Days</th><th class="r">31-60 Days</th><th class="r">61-90 Days</th><th class="r">90+ Days</th><th class="r">Total</th></tr></thead><tbody>
  ${d.rows.map(r=>`<tr class="row" data-act="stacct" data-id="${r.id}"><td>${esc(r.acct_no)} · ${esc(r.customer_name||"")}</td><td>${esc(fph(r.phone))}</td><td class="r">${money(r.b1)}</td><td class="r">${money(r.b2)}</td><td class="r">${money(r.b3)}</td><td class="r">${money(r.b4)}</td><td class="r"><b>${money(r.total)}</b></td></tr>`).join("")||'<tr><td colspan="7" class="mut">No overdue accounts for the selected warehouse and search.</td></tr>'}
  </tbody></table></div>`;
}
CHG.stag=el=>{S.ag.q=el.value;clearTimeout(CHG.stag.t);CHG.stag.t=setTimeout(route,300)};

/* ---------- Invoices ---------- */
async function renderInvoices(){
  const f=S.inv; const d=await stc("invoices",{view:f.view,q:f.q});
  const views=[["all","All Invoices"],["paid","All Paid"],["unpaid","All Unpaid"],["o30","0 to 30 Days Overdue"],["o60","31 to 60 Days Overdue"],["o90","61 to 90 Days Overdue"],["o90p","90+ Days Overdue"]];
  $("#view").innerHTML=head("Invoices")+tabs()+`<div class="filters">
    <select class="cj-f" data-chg="stinvf" data-f="view" aria-label="Show">${views.map(v=>`<option value="${v[0]}" ${v[0]===f.view?"selected":""}>${v[1]}</option>`).join("")}</select>
    <input type="search" placeholder="Search invoices…" value="${esc(f.q)}" data-chg="stinvf" data-f="q" style="min-width:220px;margin-left:auto" aria-label="Search invoices"></div>
  <div class="tw"><table class="tight"><thead><tr><th class="thsort">Invoice #</th><th class="thsort">Invoiced</th><th>Status</th><th class="r thsort">Orig. Amount</th><th class="r thsort">Balance</th><th class="thsort">Account</th><th class="thsort">Last Sent</th><th class="thsort">Paid On</th><th class="thsort">Viewed</th></tr></thead><tbody>
  ${d.rows.map(i=>`<tr class="row" data-act="stinv" data-id="${i.id}"><td><a href="#" data-act="stinv" data-id="${i.id}">${esc(i.inv_no)}</a></td><td>${dts(i.invoiced)}</td><td>${pill(invState(i))}</td><td class="r">${money(i.amount)}</td><td class="r">${num(i.balance)?money(i.balance):"--"}</td>
    <td class="clip" style="max-width:240px"><a href="#" data-act="stacct" data-id="${i.account_id}">${esc(i.customer_name||i.acct_no)}</a></td><td>${dts(i.last_sent)}</td><td>${dts(i.paid_on)}</td><td>${i.viewed_at?dtt(i.viewed_at):"--"}</td></tr>`).join("")||'<tr><td colspan="9" class="mut">No invoices match your filters. Try choosing a different filter or changing your search.</td></tr>'}
  </tbody></table></div><p class="mut sml" style="margin-top:6px" ${d.rows.length?"":"hidden"}>${d.rows.length} invoice${d.rows.length===1?"":"s"} · ${money(d.rows.reduce((s,i)=>s+num(i.amount),0))}</p>`;
}
CHG.stinvf=el=>{S.inv[el.dataset.f]=el.value;clearTimeout(CHG.stinvf.t);CHG.stinvf.t=setTimeout(route,el.dataset.f==="q"?300:0)};
/* a side window with the blue header, like Smart Moving's */
function stPanel(title,body,foot){const m=modal(`<div class="nl-h"><b>${title}</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div><div class="st-panel">${body}</div><div class="st-foot">${foot}</div>`);const b=m.querySelector(".mbox");if(b&&innerWidth>900)b.classList.add("nl-side");return m}
/* after an invoice is made: charge the card, then email it, each as its own step, so one that fails never undoes the other */
async function stFinish(i,charge,mail){const ok=["Invoice "+(i.inv_no||"")+" created"],bad=[];
  if(charge)try{const r=await stc("charge",{id:i.account_id,invoice_id:i.id,...(i.balance!=null?{amount:i.balance}:{})});if(r.ok)ok.push("charged "+money(r.amount));else bad.push("the card was not charged: "+(r.error||"declined"))}catch(e){bad.push("the card was not charged: "+(e.message||e))}
  if(mail)try{const r=await stc("invoice_send",{id:i.id});if(r&&r.ok===false)throw new Error(r.error||"no answer");ok.push("emailed")}catch(e){bad.push("the email did not send: "+(e.message||e))}
  return {ok:ok.join(", "),bad:bad.length?"Invoice "+(i.inv_no||"")+": "+bad.join("; "):""}}
ACT.strunbill=()=>stPanel("Run billing",`<p>This creates the invoices that are due today for active accounts. The nightly run does the same by itself.</p><p class="mut sml">Accounts with Auto-Collection on are charged, and accounts with Auto-Send on get their invoice by email.</p>`,`<button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="strunbillgo">Create invoices</button>`);
ACT.strunbillgo=async()=>{try{const r=await stc("run_billing"),bad=[...(r.errors||[])];for(const x of r.rows||[])if(x.charge||x.send){const f=await stFinish(x,x.charge,x.send);if(f.bad)bad.push(f.bad)}
  const t=r.created?`${r.created} invoice${r.created>1?"s":""} created`:"Nothing is due today";if(bad.length)stPanel("Run billing",`<p>${t}.</p><div class="st-note bad"><b>Please look at these:</b>${bad.map(x=>`<div style="margin-top:6px">${esc(x)}</div>`).join("")}</div>`,`<button class="btn pri" data-act="closemodal">Close</button>`);else{closeModal();toast(t)}route()}catch(e){fail(e)}};

/* invoice viewer (printable) */
ACT.stinv=async(el,e)=>{if(e&&e.target.closest('[data-act="stacct"]'))return;try{
  const d=await stc("invoice",{id:el.dataset.id}); S.invDoc=d; const i=d.i, a=d.a, co=d.company||{};
  modal(`<div class="st-inv" id="st_invdoc"><div style="display:flex;align-items:flex-start;gap:12px"><img src="${typeof LOGO!=="undefined"?LOGO:"logo.png"}" alt="" style="height:44px;background:#fff;border-radius:4px;padding:2px 4px">
    <div><b>${esc(co.name||"Elite Furniture Moving")}</b><div class="mut sml">${esc(co.address||"")}<br>${esc(co.phone||"")} · ${esc(co.email||"")}</div></div><span style="flex:1"></span>
    <div style="text-align:right"><h2>Invoice ${esc(i.inv_no)}</h2><div class="sml">Invoiced ${dt(i.invoiced)} · Due ${dt(i.due)}</div><div style="margin-top:4px">${pill(invState(i))}</div></div></div>
    <div style="margin:14px 0"><b>${esc(a.customer_name||"")}</b> · Account ${esc(a.acct_no)}<div class="mut sml">${esc([a.bill_address,[a.bill_city,a.bill_state].filter(Boolean).join(", "),a.bill_zip].filter(Boolean).join(" "))}${a.email?" · "+esc(a.email):""}</div>
    ${i.period_from?`<div class="sml">Storage period ${dt(i.period_from)} – ${dt(i.period_to)}</div>`:""}</div>
    <table><thead><tr><th>Item</th><th class="r">Units</th><th class="r">Unit Price</th><th class="r">Amount</th></tr></thead><tbody>
    ${(i.lines||[]).map(l=>`<tr><td>${esc(l.item)}${l.note?` <span class="mut sml">(${esc(l.note)})</span>`:""}</td><td class="r">${esc(l.units??"")}</td><td class="r">${money(l.price)}</td><td class="r">${money(l.amount)}</td></tr>`).join("")}
    <tr><td colspan="3" class="r"><b>Total</b></td><td class="r"><b>${money(i.amount)}</b></td></tr>${(d.payments||[]).map(p=>`<tr><td colspan="3" class="r">${p.kind==="Credit"?"Credit":"Payment"} ${dt(p.paid_at)} <span class="mut sml">${esc(p.description||"")}</span></td><td class="r">-${money(p.amount)}</td></tr>`).join("")}<tr><td colspan="3" class="r">Balance</td><td class="r"><b>${money(i.balance)}</b></td></tr></tbody></table>
    <p class="mut sml">Last sent ${dts(i.last_sent)} · Paid on ${dts(i.paid_on)}${i.viewed_at?" · Viewed "+dtt(i.viewed_at):""}</p></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px" class="st-noprint">
      ${i.status==="Unpaid"?`<button class="btn bad" data-act="stvoid" data-id="${i.id}">Void</button>${d.payments?`<button class="btn" data-act="stinved">${ic("edit")}Edit charges</button>`:""}`:""}<span style="flex:1"></span>
      <button class="btn" data-act="stprintinv">${ic("doc")}Print / PDF</button>
      ${a.email?`<button class="btn" data-act="stsend" data-id="${i.id}">${ic("mail")}Email to customer</button>`:""}
      ${i.status==="Unpaid"&&a.has_card?`<button class="btn pri" data-act="stinvcharge" data-id="${a.id}" data-inv="${i.id}" data-amt="${i.balance}" data-card="${esc(a.card_on_file||"")}">${ic("dollar")}Charge ${money(withFee(i.balance,a))} to ${esc(a.card_on_file||"card")}</button>`:""}
      ${i.status==="Unpaid"?`<button class="btn" data-act="stinvlink" data-id="${a.id}" data-inv="${i.id}">Card payment link</button><button class="btn ${a.has_card?"":"pri"}" data-act="stpaymodal" data-id="${a.id}" data-inv="${i.id}" data-amt="${i.balance}">${ic("dollar")}Record payment</button>`:""}
      <button class="btn" data-act="closemodal">Close</button></div>`,true)}catch(x){fail(x)}};
ACT.stinvcharge=async el=>{const a=(S.invDoc||{}).a;if(!await ask("Charge the card now?",`<p>Charge <b>${money(withFee(el.dataset.amt,a))}</b> to ${esc(el.dataset.card||"the saved card")}.</p><p class="mut sml">${feeTxt(el.dataset.amt,a,"invoice")}</p>`,"Charge Card"))return ACT.stinv({dataset:{id:el.dataset.inv}});
  try{const r=await stc("charge",{id:el.dataset.id,invoice_id:el.dataset.inv,amount:el.dataset.amt});if(!r.ok)throw new Error("The card was not charged: "+(r.error||"declined"));closeModal();toast(r.recovered?"Stripe had already taken this payment of "+money(r.amount)+". It is saved now, not charged again.":"Charged "+money(r.amount));route()}catch(e){fail(e)}};
ACT.stinvlink=async el=>{try{if(!S.cur||S.cur.a.id!==el.dataset.id)S.cur=await stc("account",{id:el.dataset.id});const r=await stc("card_link",{id:el.dataset.id,invoice_id:el.dataset.inv});S.lastCard=S.cur.a.stripe_pm?S.cur.a.card_on_file:null;cardModal(r,el.dataset.inv)}catch(e){fail(e)}};
/* the printed invoice is Smart Moving's "Storage Invoice" page (invdoc.js) */
ACT.stprintinv=()=>{const d=S.invDoc;if(!d)return;const i=d.i,a=d.a;
  window.smStorageInvOpen({no:i.inv_no,due:i.due,amount:i.amount,bal:i.balance,status:invState(i),from:i.period_from,to:i.period_to,billed:a.customer_name||"",acct:a.acct_no,
    lines:(i.lines||[]).map(l=>({name:l.item+(l.note?` (${l.note})`:""),rate:l.units!=null&&l.units!==""?`${l.units} @ ${money(l.price)}`:"",sub:l.amount,disc:0,total:l.amount}))})};
ACT.stsend=async el=>{if(!await ask("Email this invoice?","<p>It goes to the customer now.</p>","Send"))return ACT.stinv({dataset:{id:el.dataset.id}});try{const r=await stc("invoice_send",{id:el.dataset.id});if(r&&r.ok===false)throw new Error(r.error||"The email did not send");toast("Invoice emailed");closeModal();route()}catch(e){fail(e)}};
ACT.stvoid=()=>{const d=S.invDoc;if(!d)return;const i=d.i,paid=Math.round((num(i.amount)-num(i.balance))*100)/100,days=i.period_from&&i.kind!=="charges"&&d.payments;
  stPanel("Void invoice "+esc(i.inv_no),`<p>The invoice stays in the list as Void and nothing is owed on it.</p>${paid>0&&d.payments?`<div class="st-note">The ${money(paid)} already paid on it goes back to the account as unused money.</div>`:""}${d.payments?`<p class="mut sml">Its one-time charges, credits and discounts go back to the account.</p>`:""}
  ${days?`<div><b>Storage ${dt(i.period_from)} – ${dt(i.period_to)}</b><label class="chk" style="margin-top:8px"><input type="radio" name="sv_re" value="1" checked> Bill these days again on the next invoice</label><label class="chk" style="margin-top:6px"><input type="radio" name="sv_re" value="0"> Do not bill these days again</label></div>`:""}`,
  `<button class="btn" data-act="closemodal">Cancel</button><button class="btn bad" data-act="stvoidgo" data-id="${i.id}">Void invoice</button>`)};
ACT.stvoidgo=async el=>{const re=$('input[name="sv_re"]:checked');try{const r=await stc("invoice_void",{id:el.dataset.id,rebill:!re||re.value==="1"});closeModal();
  toast(r&&r.later?"Invoice voided. Later days are already billed, so its days will not be billed by themselves: add a charge if they are still owed.":r&&r.rebill&&r.next_invoice?"Invoice voided. Next invoice "+dt(r.next_invoice):"Invoice voided",!!(r&&r.later));route()}catch(e){fail(e)}};
/* change the lines of an unpaid invoice; tax is worked out again by the database */
const edRow=l=>`<tr data-i="${l.i??""}"><td><input class="e-n" value="${esc(l.item||"")}" aria-label="Charge" ${l.i==null?'placeholder="Charge name" list="sed_t"':""}></td><td class="r" style="width:80px"><input class="e-u" type="number" step="any" value="${esc(l.units??1)}" aria-label="Units"></td><td class="r" style="width:115px"><input class="e-p" type="number" step="any" value="${esc(l.price??"")}" aria-label="Unit price"></td><td style="width:26px"><a href="#" data-act="stinvrm" aria-label="Delete this line">×</a></td></tr>`;
ACT.stinved=()=>{const d=S.invDoc;if(!d)return;const i=d.i,L=(i.lines||[]).map((l,n)=>({...l,i:n})),tax=L.filter(l=>l.kind==="tax"&&l.rate!=null);
  /* part of a month: shown as one unit at the amount really billed */
  const f=l=>Math.abs(num(l.units||1)*num(l.price)-num(l.amount))>.004?{...l,units:1,price:num(l.amount)}:l;
  stPanel("Edit invoice "+esc(i.inv_no),`<table class="tight" id="sed"><thead><tr><th>Charge</th><th class="r">Units</th><th class="r">Unit Price</th><th></th></tr></thead><tbody>${L.filter(l=>!tax.includes(l)).map(l=>edRow(f(l))).join("")}</tbody></table><datalist id="sed_t">${LIST("one_time_types").filter(x=>x!=="Custom").map(x=>`<option value="${esc(x)}">`).join("")}</datalist>
  <div><a href="#" data-act="stinvadd">⊕ Add Charge</a></div><p class="mut sml">Type a discount as a minus price.${tax.length?" Tax is worked out again when you save.":""}${num(i.amount)>num(i.balance)?` ${money(num(i.amount)-num(i.balance))} is already paid; if the new total is less, the rest goes back to the account as unused money.`:""}${i.last_sent?" The customer already has the old version, so email it again after saving.":""}</p>`,
  `<button class="btn" data-act="stinv" data-id="${i.id}">Cancel</button><button class="btn pri" data-act="stinvedsave" data-id="${i.id}">Save</button>`)};
ACT.stinvadd=()=>{$("#sed tbody").insertAdjacentHTML("beforeend",edRow({}));const r=[...document.querySelectorAll("#sed .e-n")].pop();if(r)r.focus()};
ACT.stinvrm=el=>el.closest("tr").remove();
ACT.stinvedsave=async el=>{const L=[...document.querySelectorAll("#sed tbody tr")].map(r=>({...(r.dataset.i!==""?{i:+r.dataset.i}:{}),item:r.querySelector(".e-n").value.trim(),units:r.querySelector(".e-u").value||1,price:r.querySelector(".e-p").value}));
  if(L.some(l=>!l.item||l.price==="")){toast("Every line needs a name and a price",true);return}
  try{const r=await stc("invoice_edit",{id:el.dataset.id,lines:L});toast("Saved. The new total is "+money(r.amount));await ACT.stinv({dataset:{id:el.dataset.id}});route()}catch(e){fail(e)}};

/* ---------- payments / credits ---------- */
ACT.stpaymodal=el=>{const kind=el.dataset.kind||"Payment";
  formWin(`<h2>${kind==="Credit"?"Add Credit":"Add Payment"}</h2><div class="grid" style="margin-top:8px">
    ${sel("Type","sp_kind",kind,["Payment","Credit","Refund"])}${fld("Amount *","sp_amt",el.dataset.amt||"","number")}${fld("Date","sp_date",today(),"date")}
    ${fld("Description","sp_desc",kind==="Credit"?"Storage Credit - ":"","text","w2",'placeholder="e.g. Credit Card - Visa 1234, Cash, Zelle"')}</div>
    <p class="mut sml" style="margin-top:8px">A payment or credit pays ${el.dataset.inv?"this invoice first, then the oldest open one":"the oldest open invoice first"}. Anything left stays on the account as unused money. A refund is only recorded here: send the money back in Stripe or your bank. It is taken off the unused money.</p>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stpaysave" data-id="${el.dataset.id}" data-inv="${el.dataset.inv||""}">Save</button></div>`)};
ACT.stpaysave=async el=>{try{const r=await stc("payment_add",{id:el.dataset.id,invoice_id:el.dataset.inv||null,kind:$("#sp_kind").value,amount:$("#sp_amt").value,date:$("#sp_date").value,description:$("#sp_desc").value});closeModal();toast(r&&num(r.unused)>0?"Saved. "+money(r.unused)+" is unused money on the account":"Saved");route()}catch(e){fail(e)}};
/* use the unused part of a payment or credit on the invoices you tick; delete a credit entered by mistake */
ACT.stapply=el=>{const p=S.cur.payments.find(x=>x.id===el.dataset.id),L=S.cur.invoices.filter(i=>i.status==="Unpaid"&&num(i.balance)>0).reverse();if(!p)return;if(!L.length){toast("There is no open invoice to use it on. It stays on the account.",true);return}
  stPanel(p.kind==="Credit"?"Apply credit":"Apply payment",`<p><b>${money(p.unapplied)}</b> is not used yet <span class="mut sml">(${esc(p.description||p.kind)})</span>. Tick the invoices to use it on; the oldest is paid first.</p><table class="tight"><tbody>${L.map(i=>`<tr><td style="width:30px"><input type="checkbox" class="sap" value="${i.id}" checked aria-label="${esc(i.inv_no)}"></td><td>${esc(i.inv_no)}</td><td>${dt(i.invoiced)}</td><td class="r">${money(i.balance)}</td></tr>`).join("")}</tbody></table>`,
  `<button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stapplygo" data-id="${p.id}">Apply</button>`)};
ACT.stapplygo=async el=>{const ids=[...document.querySelectorAll(".sap:checked")].map(x=>x.value);if(!ids.length){toast("Tick an invoice first",true);return}try{const r=await stc("credit_apply",{payment_id:el.dataset.id,invoice_ids:ids});closeModal();toast(money(r.applied)+" applied");renderAcct()}catch(e){fail(e)}};
ACT.stcrdel=el=>{const p=S.cur.payments.find(x=>x.id===el.dataset.id);if(!p)return;const used=(S.cur.applied||[]).filter(x=>x.payment_id===p.id);
  stPanel("Delete credit",`<p>Delete the credit of <b>${money(p.amount)}</b> <span class="mut sml">(${esc(p.description||"")})</span>?</p>${used.length?`<div class="st-note">It paid ${used.map(x=>money(x.amount)+" of "+esc(x.inv_no)).join(", ")}. That amount will be owed again.</div>`:""}`,`<button class="btn" data-act="closemodal">Cancel</button><button class="btn bad" data-act="stcrdelgo" data-id="${p.id}">Delete credit</button>`)};
ACT.stcrdelgo=async el=>{try{await stc("credit_del",{payment_id:el.dataset.id});closeModal();toast("Credit deleted");renderAcct()}catch(e){fail(e)}};

/* ---------- Account page ---------- */
async function renderAcct(){
  const d=await stc("account",{id:S.acct}); S.cur=d; const a=d.a; const o=S.open;
  const v=(k,val)=>`<div><div class="k">${k}</div><div>${val}</div></div>`;
  const yn=(k,f)=>`<a href="#" data-act="sttoggle" data-f="${f}">${a[f]?"Yes":"No"} ▾</a>`;
  const acc=(key,title,body,edit)=>`<div class="st-acc"><button data-act="stacc" data-k="${key}" aria-expanded="${!!o[key]}">${title}<span class="sp"></span>${o[key]?"▾":"‹"}</button>${o[key]?`<div class="bd">${body}${edit?`<div style="margin-top:10px"><button class="btn sm" data-act="${edit}">${ic("edit")}Edit</button></div>`:""}</div>`:""}</div>`;
  const ph1=(a.phones||[]);
  const bill=a.bill_mode==="anniversary"?"Month to month ("+(a.date_in?pd(a.date_in).getDate():"")+")":(a.bill_day?a.bill_day+" of the Month":"--");
  const cnt=d.containers.length;
  const items=[...d.invoices.map(i=>({t:"i",d:i.invoiced,i})),...d.payments.map(p=>({t:"p",d:p.paid_at,p}))].sort((x,y)=>String(y.d).localeCompare(String(x.d)));
  $("#view").innerHTML=`<div class="ph"><div><a href="#" data-act="stback" class="sml">‹ Back</a><div class="kick">Storage</div><h1>${esc(a.customer_name||"")} <span class="mut" style="font-weight:400">· ${esc(a.acct_no)}</span></h1></div><span class="sp"></span>${pill(a.status)}</div>
  <div class="st-acct"><div class="st-left">
    <div class="top"><div class="st-avt">${esc(initials(a.customer_name))}</div><b style="font-size:16px">${esc(a.customer_name||"")}</b> <a href="#" data-act="stedit_contact" title="Edit">${ic("edit")}</a>
      ${ph1.map(p=>`<div class="sml"><a href="tel:${esc(String(p.number||"").replace(/[^0-9+]/g,""))}">${esc(fph(p.number))}</a> (${esc(p.type||"Mobile")})</div>`).join("")||'<div class="mut sml">--</div>'}<div class="sml">${esc(a.email||"--")}</div>
      <div class="mut sml">Account | ${esc(a.acct_no)}</div>
      <div class="st-icons">
        <button data-act="stbillnow" title="Create the next invoice now">${ic("doc")}</button>
        <button data-act="stemaillast" title="Open the latest invoice to email it">${ic("mail")}</button>
        ${a.status==="Closed"?`<button data-act="streopen" title="Reopen Account">${ic("back")}</button>`:`<button data-act="stclose" title="Close account">${ic("box")}</button>`}
        <button data-act="staudit" title="View Audit History">${ic("clock")}</button></div></div>
    ${acc("info","Customer Information",`<div class="st-kv">
      ${v("Linked Job",d.opp?`<a href="#" data-act="stjob" data-id="${d.opp.id}">${esc(a.job_no||d.opp.quote_number)}</a>`:(a.job_no?esc(a.job_no):"None"))}
      ${v("Warehouse",esc(a.warehouse||"--"))}
      ${v("Billing Address",a.bill_address?esc(a.bill_address)+"<br>"+esc([a.bill_city,a.bill_state].filter(Boolean).join(", ")+" "+(a.bill_zip||"")):"--")}
      ${v("Date In",dt(a.date_in))}${v("Est. Date Out",dt(a.est_date_out))}${a.date_out?v("Date Out",dt(a.date_out)):""}
      ${v("Auto-Collection",yn("Auto-Collection","auto_collect"))}${v("Auto-Send Monthly Invoice",yn("","auto_send"))}${v("Waive Late Fees",yn("","waive_late"))}</div>`,"stedit_info")}
    ${acc("rates","Storage Rates",`<div class="st-kv">
      ${v("Total Monthly Charges",`<b>${money(a.monthly_total)}</b>`)}${v("Storage Type",esc(a.storage_type||"SIT"))}
      ${v("Storage & Valuation Charges",money(d.lines.filter(l=>l.kind==="storage").reduce((s,l)=>s+num(l.amount),0)))}
      ${v("Rate Type",esc(a.storage_method||"--")+(num(a.storage_rate)?" · "+money(a.storage_rate):""))}
      ${a.valuation_method&&num(a.valuation_rate)?v("Valuation",esc(a.valuation_method)+" · "+money(a.valuation_rate)):""}
      ${v("Pre-Pay / Post-Pay",esc(a.prepay||"--"))}${v("Billing Cycle",esc(bill))}${v("Next Invoice",a.status==="Active"?dt(a.next_invoice):"--")}
      ${v("Discounts",(a.discounts||[]).map(x=>esc(x.kind)+(x.amount?" "+money(x.amount):"")).join(", ")||"None")}
      ${v("Tax Rate",(a.taxable?"Taxable":"Not taxable")+" ("+num(a.tax_rate)+"%)")}</div>`,"stedit_rates")}
    ${acc("util","Storage Utilization",`<div class="st-kv">${v("Cu Ft / Lbs",`${num(a.volume)} CuFT<br>${num(a.weight)} Lbs`)}
      ${v("Containers",cnt?d.containers.map(c=>`${esc(c.number)} <span class="mut sml">${esc(stLoc(c))}</span> <a href="#" data-act="stunassign" data-id="${c.id}" class="sml">Remove</a>`).join("<br>"):"0")}
      ${v("Oversized Items",(a.oversized||[]).length?(a.oversized||[]).map(x=>`${esc(x.item)} × ${num(x.qty)||1} · ${money(x.fee)}/mo`).join("<br>"):"0")}
      ${v("Moving Pads",num(a.pads))}</div><div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-act="stassign">${ic("plus")}Container</button><button class="btn sm" data-act="stedit_util">${ic("edit")}Edit</button></div>`)}
    ${acc("lots","Lot Numbers",`${(a.lots||[]).length?`<table class="tight"><thead><tr><th>Number</th><th>Color</th><th>From</th><th>To</th><th></th></tr></thead><tbody>${a.lots.map((l,i)=>`<tr><td style="white-space:normal">${esc(l.number)}</td><td>${esc(l.color||"")}</td><td>${esc(l.from||"")}</td><td>${esc(l.to||"")}</td><td><a href="#" data-act="stlotdel" data-i="${i}">×</a></td></tr>`).join("")}</tbody></table>`:'<p class="mut sml">No lot numbers.</p>'}
      <button class="btn sm" data-act="stlotadd" style="margin-top:8px">${ic("plus")}Add Lot Number</button>`)}
  </div>
  <div>
    ${subtabs("statab",S.acctTab,[["details","Details"],["inventory","Inventory"],["files","Files &amp; Photos"]])}
    ${S.acctTab==="inventory"?`<div id="st_invbox"><p class="mut">Loading inventory…</p></div>`:
     S.acctTab==="files"?`<div class="st-sec"><div class="bd">${d.opp?`Photos and files are kept on the linked job <b>${esc(d.opp.quote_number)}</b>. <button class="btn sm" data-act="stjob" data-id="${d.opp.id}">Open job</button>`:"Link a job to keep photos and files with this account."}</div></div>`:`
    <div class="st-sec"><div class="hd">Unbilled Charges<span class="sp"></span>${"billed_through" in d&&(a.one_time||[]).length?`<a href="#" data-act="stinvgen" title="Invoice only the ticked charges. The monthly invoice date stays the same.">Invoice Now</a>`:""}<a href="#" data-act="stcharge" data-kind="one_time">Add Charge</a></div><div class="bd">
      ${(a.one_time||[]).length||(a.recurring||[]).length?`<table class="tight"><thead><tr><th style="width:30px"></th><th>Item</th><th>Kind</th><th class="r">Units</th><th class="r">Unit Price</th><th class="r">Amount</th><th></th></tr></thead><tbody>
      ${(a.recurring||[]).map((x,i)=>`<tr><td></td><td>${esc(x.item)}</td><td>Recurring</td><td class="r">${num(x.units)}</td><td class="r">${money(x.price)}</td><td class="r">${money(num(x.units)*num(x.price))}</td><td><a href="#" data-act="stchargedel" data-kind="recurring" data-i="${i}">×</a></td></tr>`).join("")}
      ${(a.one_time||[]).map((x,i)=>`<tr><td>${"billed_through" in d?`<input type="checkbox" class="sub" value="${i}" checked aria-label="Invoice ${esc(x.item)}">`:""}</td><td>${esc(x.item)}</td><td>One time</td><td class="r">${num(x.units)}</td><td class="r">${money(x.price)}</td><td class="r">${money(num(x.units)*num(x.price))}</td><td><a href="#" data-act="stchargedel" data-kind="one_time" data-i="${i}">×</a></td></tr>`).join("")}
      </tbody></table>`:`<div style="display:flex;gap:12px;align-items:center;border:1px solid var(--line);border-radius:6px;padding:14px">${ic("dollar")}<div><b>There are no unbilled charges.</b><div class="mut sml">If you add extra recurring charges or one time charges, they will appear here before going on the next invoice.</div></div></div>`}</div></div>
    <div class="st-sec"><div class="hd">Invoices, Credits, &amp; Payments<span class="sp"></span><span class="mut sml">Balance <b style="color:${num(d.balance)>0?"var(--warn)":"inherit"}">${money(d.balance)}</b></span><a href="#" data-act="stpaymodal" data-id="${a.id}" data-kind="Credit">Add Credit</a><a href="#" data-act="stpaymodal" data-id="${a.id}">Add Payment</a></div>
      <div class="tw" style="border:0;box-shadow:none"><table class="tight"><thead><tr><th>Description</th><th>Status</th><th>Date</th><th>Late By</th><th class="r">Amount</th><th class="r">Balance</th></tr></thead><tbody>
      ${items.map(x=>x.t==="i"?`<tr class="row" data-act="stinv" data-id="${x.i.id}"><td><a href="#" data-act="stinv" data-id="${x.i.id}">${esc(x.i.inv_no)}</a></td><td>${pill(invState(x.i))}</td><td>${dt(x.i.invoiced)}</td><td>${x.i.status==="Unpaid"?`<span style="${x.i.due<today()?"color:var(--bad);font-weight:600":""}">${dt(x.i.due)}</span>`:""}</td><td class="r">${money(x.i.amount)}</td><td class="r">${money(x.i.balance)}</td></tr>`
        :`<tr><td>${esc(x.p.description||x.p.kind)}${(d.applied||[]).some(l=>l.payment_id===x.p.id)?`<div class="mut sml">Paid ${d.applied.filter(l=>l.payment_id===x.p.id).map(l=>`${esc(l.inv_no)} ${money(l.amount)}`).join(", ")}</div>`:""}${num(x.p.refunded)>0&&x.p.kind==="Payment"?`<div class="mut sml">${money(x.p.refunded)} given back</div>`:""}</td><td>${esc(x.p.status||"")}</td><td>${dt(x.p.paid_at)}</td><td></td><td class="r">${x.p.kind==="Refund"?"-":""}${money(x.p.amount)}</td><td class="r">${money(x.p.unapplied)}${canRefund(x.p)?` <a href="#" data-act="strefund" data-id="${x.p.id}" class="sml">Refund</a>`:""}${d.applied&&num(x.p.unapplied)>0&&x.p.status==="Successful"&&x.p.kind!=="Refund"?` <a href="#" data-act="stapply" data-id="${x.p.id}" class="sml">Apply</a>`:""}${d.applied&&x.p.kind==="Credit"?` <a href="#" data-act="stcrdel" data-id="${x.p.id}" class="sml">Delete</a>`:""}</td></tr>`).join("")||'<tr><td colspan="6" class="mut">No items for this account.</td></tr>'}
      </tbody></table></div></div>
    <div class="st-sec"><div class="hd">Payment Methods<span class="sp"></span><a href="#" data-act="stcardadd">${a.stripe_pm?"Replace card":"Add Payment Method"}</a></div><div class="bd">
      ${a.stripe_pm?`<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">${ic("dollar")}<b>${esc(a.card_on_file||"Card on file")}</b><span class="mut sml">saved in Stripe</span><span class="sp" style="flex:1"></span>
        ${num(d.balance)>0?`<button class="btn pri sm" data-act="stcharge_go" data-amt="${d.balance}">Charge card ${money(withFee(d.balance,a))}</button><span class="mut sml">${feeTxt(d.balance,a,"balance")}</span>`:""}<button class="btn sm link" data-act="stcardrm">Remove</button></div>
        <div class="mut sml" style="margin-top:6px">${a.auto_collect?"Auto-Collection is on: this card is charged automatically on each billing day.":"Auto-Collection is off: turn it on under Customer Information to charge this card automatically on each billing day."}${"waive_card_fee" in a&&FEE()?` Card fee: ${a.waive_card_fee?"none for this customer":FEE()+"%"}${isAdm()?` <a href="#" data-act="sttoggle" data-f="waive_card_fee">${a.waive_card_fee?"Charge the fee again":"Waive the card fee"}</a>`:""}.`:""}</div>`
      :a.card_on_file?`${ic("dollar")} ${esc(a.card_on_file)} <span class="mut sml">(copied from Smart Moving, not saved in Stripe, so it can't be charged here)</span>`:'<span class="mut">No payment method configured.</span>'}</div></div>
    <div class="st-sec"><div class="hd">Notes<span class="sp"></span><a href="#" data-act="stnote">Add Note</a></div><div class="bd">
      ${(a.notes||[]).map((n,i)=>`<div style="border-left:3px solid var(--line);padding:4px 0 4px 10px;margin:6px 0"><div class="mut sml">${esc(n.by||"")} · ${dt(String(n.at).slice(0,10))} <a href="#" data-act="stnotedel" data-i="${i}" style="margin-left:6px">delete</a></div><div style="white-space:pre-wrap">${esc(n.text)}</div></div>`).join("")||'<span class="mut">No notes for this account.</span>'}</div></div>
    <div class="st-sec"><div class="hd">Customer's Jobs<span class="sp"></span><span class="mut sml">Every job with this phone or email</span></div><div class="tw" style="border:0;box-shadow:none"><table class="tight"><tbody>
      ${(d.jobs||[]).map(j=>`<tr class="row" data-act="stjob" data-id="${j.id}"><td><a href="#" data-act="stjob" data-id="${j.id}">${esc(j.quote_number)}</a></td><td>${esc(j.service_type||"")}</td><td>${dt(j.service_date)}</td><td>${bdg(j.status)}</td></tr>`).join("")||'<tr><td class="mut">No jobs found for this customer.</td></tr>'}</tbody></table></div></div>`}
  </div></div>`;
}
ACT.statab=el=>{S.acctTab=el.dataset.t;route()};
ACT.stacc=el=>{S.open[el.dataset.k]=!S.open[el.dataset.k];renderAcct().catch(fail)};
ACT.stjobinv=el=>{ST.oppId=el.dataset.id;openOpp(el.dataset.id,"inventory")};
const cur=()=>S.cur&&S.cur.a;
async function save(patch,msg){try{await stc("save",{id:cur().id,patch});closeModal();if(msg)toast(msg);await renderAcct()}catch(e){fail(e)}}
ACT.sttoggle=el=>{const f=el.dataset.f;if(f==="auto_collect"&&!cur().auto_collect&&!cur().stripe_pm){toast("Add a card first (Payment Methods › Add Payment Method), then turn on Auto-Collection",true);return}save({[f]:!cur()[f]},"Saved")};
ACT.stedit_contact=()=>{const a=cur();const ph=(a.phones||[]).concat([{},{}]).slice(0,Math.max(2,(a.phones||[]).length));
  formWin(`<h2>Edit customer</h2><div class="grid" style="margin-top:8px">${fld("Name *","se_name",a.customer_name,"text","w2")}${sel("Customer type","se_type",a.customer_type,["Residential","Commercial"])}${fld("Email","se_email",a.email,"email")}
  ${ph.map((p,i)=>fld("Phone "+(i+1),"se_ph"+i,p.number||"","tel")+sel("Phone type","se_pt"+i,p.type||"Mobile",PHONE_TYPES)).join("")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stsavecontact" data-n="${ph.length}">Save</button></div>`)};
ACT.stsavecontact=el=>{const phones=[];for(let i=0;i<+el.dataset.n;i++){const n=$("#se_ph"+i).value.trim();if(n)phones.push({number:n,type:$("#se_pt"+i).value})}
  save({customer_name:$("#se_name").value.trim(),customer_type:$("#se_type").value,email:$("#se_email").value.trim(),phones},"Customer saved")};
ACT.stedit_info=()=>{const a=cur();
  modal(`<h2>Customer Information</h2><div class="grid" style="margin-top:8px">${sel("Warehouse","se_wh",a.warehouse,LIST("warehouses"))}${fld("Linked job #","se_job",a.job_no||"","text","",'placeholder="e.g. 15777"')}
  ${fld("Billing address","se_ba",a.bill_address,"text","w2")}${fld("City","se_bc",a.bill_city)}${fld("State","se_bs",a.bill_state)}${fld("Postal code","se_bz",a.bill_zip)}
  ${fld("Date in","se_di",a.date_in,"date")}${fld("Est. date out","se_do",a.est_date_out,"date")}${fld("Date out","se_dout",a.date_out,"date")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stsaveinfo">Save</button></div>`)};
ACT.stsaveinfo=async()=>{const job=$("#se_job").value.trim();const patch={warehouse:$("#se_wh").value,bill_address:$("#se_ba").value,bill_city:$("#se_bc").value,bill_state:$("#se_bs").value,bill_zip:$("#se_bz").value,
  date_in:$("#se_di").value,est_date_out:$("#se_do").value,date_out:$("#se_dout").value,job_no:job};
  if(job!==(cur().job_no||"")){if(!job)patch.opp_id="";else{try{const r=await stc("search_jobs",{q:job.split("-")[0]});const m=(r||[]).find(x=>String(x.quote_number)===job.split("-")[0]);if(!m){toast("No job "+job+" found",true);return}patch.opp_id=m.id}catch(e){fail(e);return}}}
  save(patch,"Saved")};
ACT.stedit_rates=()=>{const a=cur();
  modal(`<h2>Storage Rates</h2><div class="grid" style="margin-top:8px">${sel("Storage type","se_st",a.storage_type,["SIT","Permanent"])}<span></span>
  ${sel("Storage charge method","se_sm",a.storage_method,STORAGE_METHODS)}${fld("Storage rate","se_sr",a.storage_rate,"number")}
  ${sel("Valuation charge method","se_vm",a.valuation_method||"",VAL_METHODS)}${fld("Valuation rate","se_vr",a.valuation_rate,"number")}
  ${sel("Pre-Pay / Post-Pay","se_pp",a.prepay,["Pre-Pay","Post-Pay"])}${sel("Billing cycle","se_bm",a.bill_mode==="anniversary"?"Month to month (move-in day)":"Fixed day",["Fixed day","Month to month (move-in day)"])}
  ${fld("Bill on day (1-31)","se_bd",a.bill_day||1,"number","",'min="1" max="31"')}${fld("Next invoice","se_ni",a.next_invoice,"date")}${S.cur.billed_through?fld("Billed through","se_bt",S.cur.billed_through,"date")+`<p class="mut sml" style="align-self:end">The next invoice starts the day after this. The date moves by itself with every invoice.</p>`:""}
  <label class="chk"><input type="checkbox" id="se_tx" ${a.taxable?"checked":""}> Taxable</label>${fld("Tax rate %","se_tr",a.tax_rate||0,"number")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stsaverates">Save</button></div>`)};
ACT.stsaverates=()=>save({storage_type:$("#se_st").value,storage_method:$("#se_sm").value,storage_rate:$("#se_sr").value,valuation_method:$("#se_vm").value,valuation_rate:$("#se_vr").value||0,
  prepay:$("#se_pp").value,bill_mode:$("#se_bm").value.startsWith("Month")?"anniversary":"fixed",bill_day:$("#se_bd").value,next_invoice:$("#se_ni").value,...($("#se_bt")?{billed_through:$("#se_bt").value}:{}),taxable:$("#se_tx").checked,tax_rate:$("#se_tr").value||0},"Rates saved");
ACT.stedit_util=async()=>{const a=cur();await cfg();
  modal(`<h2>Storage Utilization</h2><div class="grid" style="margin-top:8px">${fld("Total volume (cu ft)","se_v",a.volume,"number")}${fld("Total weight (lbs)","se_w",a.weight,"number")}${fld("Moving pads used","se_p",a.pads||0,"number")}</div>
  <h3 style="margin:14px 0 6px">Oversized items</h3><datalist id="ov_dl">${CF.oversized.map(o=>`<option value="${esc(o.name)}">${money(o.monthlyFee)}</option>`).join("")}</datalist><div id="se_ov">${(a.oversized||[]).map((x,i)=>ovRow(x,i)).join("")}</div><button class="btn sm" data-act="stovadd">${ic("plus")}Add oversized item</button>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stsaveutil">Save</button></div>`,true)};
const ovRow=(x,i)=>`<div class="grid se-ovr" data-item="${esc(x.item_id||"")}" style="grid-template-columns:2fr 1fr 1fr 1fr auto;align-items:end;margin-bottom:6px">${fld("Item","ov_i"+i,x.item||"","text","",'list="ov_dl" data-chg="stovpick"')}${sel("Zone","ov_z"+i,x.zone||"",zonesFor((cur()||{}).warehouse))}${fld("Monthly fee","ov_f"+i,x.fee??0,"number")}${fld("Qty","ov_q"+i,x.qty??1,"number")}<button class="btn sm link" data-act="stovdel" aria-label="Remove">×</button></div>`;
/* an item from Settings brings its monthly fee */
CHG.stovpick=el=>{const o=CF&&CF.oversized.find(x=>x.name===el.value.trim()),f=$("[id^=ov_f]",el.closest(".se-ovr"));if(o&&f&&!num(f.value))f.value=num(o.monthlyFee)};
ACT.stovadd=()=>{const box=$("#se_ov");box.insertAdjacentHTML("beforeend",ovRow({},Date.now()))};
ACT.stovdel=el=>el.closest(".se-ovr").remove();
const readOv=()=>$$(".se-ovr").map(r=>{const v=$$("input,select",r).map(i=>i.value);return {item:v[0].trim(),zone:v[1],fee:num(v[2]),qty:num(v[3])||1,...(r.dataset.item?{item_id:r.dataset.item}:{})}}).filter(x=>x.item);
ACT.stsaveutil=()=>save({volume:$("#se_v").value,weight:$("#se_w").value,pads:$("#se_p").value||0,oversized:readOv()},"Saved");
ACT.stlotadd=()=>formWin(`<h2>Add Lot Number</h2><div class="grid" style="margin-top:8px">${fld("Number *","sl_n","","text","w2")}${sel("Color","sl_c","",LIST("lot_colors"))}${fld("From *","sl_f","")}${fld("To *","sl_t","")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stlotsave">Add</button></div>`);
ACT.stlotsave=()=>{const n=$("#sl_n").value.trim();if(!n||!$("#sl_f").value||!$("#sl_t").value){toast("Fill in number, from and to",true);return}
  save({lots:[...(cur().lots||[]),{number:n,color:$("#sl_c").value,from:$("#sl_f").value,to:$("#sl_t").value}]},"Lot number added")};
ACT.stlotdel=async el=>{if(!await ask("Remove this lot number?","","Remove"))return;const l=[...(cur().lots||[])];l.splice(+el.dataset.i,1);save({lots:l})};
ACT.stcharge=el=>{const kind=el.dataset.kind||"one_time";
  formWin(`<h2>Add Charge</h2><div class="grid" style="margin-top:8px">${sel("Recurring or one time","sch_k",kind==="recurring"?"Recurring (every month)":"One time (next invoice)",["One time (next invoice)","Recurring (every month)"],"w2",'data-chg="stchk"')}
  <label class="w2">Charge Type *<select id="sch_t">${opts(kind==="recurring"?LIST("recurring_types"):LIST("one_time_types"),"",true)}</select></label>
  ${fld("Custom name","sch_n","","text","w2",'placeholder="Only for Custom"')}${fld("Units *","sch_u",1,"number")}${fld("Per unit amount *","sch_p","","number")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stchargesave">Add</button></div>`)};
CHG.stchk=el=>{$("#sch_t").innerHTML=opts(el.value.startsWith("Rec")?LIST("recurring_types"):LIST("one_time_types"),"",true)};
ACT.stchargesave=async()=>{const t=$("#sch_t").value==="Custom"?$("#sch_n").value.trim():$("#sch_t").value;if(!t||!$("#sch_p").value){toast("Pick a charge type and amount",true);return}
  try{await stc("charge_add",{id:cur().id,kind:$("#sch_k").value.startsWith("Rec")?"recurring":"one_time",item:t,units:$("#sch_u").value,price:$("#sch_p").value});closeModal();toast("Charge added");renderAcct()}catch(e){fail(e)}};
ACT.stchargedel=async el=>{if(!await ask("Remove this charge?","<p>It will not be on the next invoice.</p>","Remove"))return;try{await stc("charge_del",{id:cur().id,kind:el.dataset.kind,idx:+el.dataset.i});renderAcct()}catch(e){fail(e)}};
ACT.stcardadd=async()=>{S.lastCard=cur().stripe_pm?cur().card_on_file:null;try{const r=await stc("card_link",{id:cur().id});cardModal(r,null)}catch(e){fail(e)}};
function cardModal(r,inv){S.cardWait=true;const a=cur()||{};S.cardBal=S.cur?num(S.cur.balance):null;S.cardInv=inv;
  modal(`<h2>${inv?"Card payment":"Add card"}${r.livemode===false?' <span class="mut sml">(Stripe TEST mode)</span>':""}</h2>
  <p style="margin-top:8px">${inv?`This opens Stripe's secure payment page for this invoice ${feeOf(a)?`(plus the ${feeOf(a)}% card fee)`:"(no card fee)"}. The card is also saved for next month.`:"The card is typed into Stripe's secure page. The card number never touches the CRM; we keep only the brand and last 4 digits."}</p>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0"><a class="btn pri" href="${esc(r.url)}" target="_blank" rel="noopener">${ic("dollar")}Open secure card form</a>
    ${a.email||S.payEmail?`<button class="btn" data-act="stcardmail" data-url="${esc(r.url)}" data-inv="${inv||""}">${ic("mail")}Email it to ${esc(a.email||S.payEmail)}</button>`:""}
    <button class="btn" data-act="stcardcopy" data-url="${esc(r.url)}">Copy link</button></div>
  <p class="mut sml">Taking the card over the phone? Open the form and type it in for the customer. Or send the link: it works for 24 hours.</p>
  <div id="st_cardstat" class="banner" style="margin-top:10px">Waiting for the card…</div>
  <div style="text-align:right;margin-top:12px"><button class="btn" data-act="stcarddone">Close</button></div>`);
  pollCard()}
async function pollCard(){if(!S.cardWait||!$("#st_cardstat"))return;try{const st=await stc("card_check",{id:cur().id});const box=$("#st_cardstat");if(!box)return;
  if(st.has_card&&st.card_on_file&&st.card_on_file!==S.lastCard){box.innerHTML="✓ Card saved: <b>"+esc(st.card_on_file)+"</b>"+(num(st.balance)?" · balance now "+money(st.balance):"");box.style.borderLeftColor="var(--accent)";S.cardWait=false;S.lastCard=st.card_on_file;setTimeout(()=>{closeModal();renderAcct()},1800);return}
  /* the same card used again: the payment shows as a smaller balance */
  if(S.cardInv&&S.cardBal!=null&&num(st.balance)<S.cardBal-.004){box.innerHTML="✓ Paid. The balance is now "+money(st.balance);box.style.borderLeftColor="var(--accent)";S.cardWait=false;setTimeout(()=>{closeModal();renderAcct()},1800);return}}catch(_){}
  setTimeout(pollCard,4000)}
ACT.stcarddone=()=>{S.cardWait=false;closeModal();renderAcct()};
ACT.stcardmail=async el=>{try{await stc("card_email",{id:cur().id,url:el.dataset.url,invoice_id:el.dataset.inv||null});toast("Sent to the customer")}catch(e){fail(e)}};
ACT.stcardcopy=async el=>{try{await navigator.clipboard.writeText(el.dataset.url);toast("Link copied")}catch(_){prompt("Copy this link",el.dataset.url)}};
ACT.stcardrm=async()=>{if(!await ask("Remove this card?","<p>The card is taken off the account and Auto-Collection turns off.</p>","Remove Card"))return;try{await stc("card_remove",{id:cur().id});renderAcct()}catch(e){fail(e)}};
ACT.stcharge_go=async el=>{const a=cur();if(!await ask("Charge the card now?",`<p>Charge <b>${money(withFee(el.dataset.amt,a))}</b> to ${esc(a.card_on_file)}.</p><p class="mut sml">${feeTxt(el.dataset.amt,a,"balance")}</p>`,"Charge Card"))return;
  try{const r=await stc("charge",{id:a.id,invoice_id:el.dataset.inv||null,amount:el.dataset.amt});if(!r.ok)throw new Error("The card was not charged: "+(r.error||"declined"));toast(r.recovered?"Stripe had already taken this payment of "+money(r.amount)+". It is saved now, not charged again.":"Charged "+money(r.amount));closeModal();renderAcct()}catch(e){fail(e);renderAcct()}};
ACT.stcard=()=>{const a=cur();modal(`<h2>Payment Method</h2><div class="grid" style="margin-top:8px;grid-template-columns:1fr">${fld("Card or account on file","scd",a.card_on_file||"","text","",'placeholder="e.g. Visa Credit Ending 3780"')}</div>
  <p class="mut sml" style="margin-top:8px">Only write the card brand and last 4 digits here — never the full card number. Charging the card itself happens in Stripe.</p>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stcardsave">Save</button></div>`)};
ACT.stcardsave=()=>{const v=$("#scd").value.trim();if(/\d{8,}/.test(v.replace(/[\s-]/g,""))){toast("Only the last 4 digits, please",true);return}save({card_on_file:v},"Saved")};
ACT.stnote=()=>formWin(`<h2>Add Note</h2><textarea id="snt" style="min-height:120px;margin-top:8px" placeholder="Unit number, gate code, what was agreed…"></textarea><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stnotesave">Add Note</button></div>`);
ACT.stnotesave=async()=>{try{await stc("note_add",{id:cur().id,text:$("#snt").value});closeModal();renderAcct()}catch(e){fail(e)}};
ACT.stnotedel=async el=>{if(!await ask("Delete this note?","","Delete"))return;try{await stc("note_del",{id:cur().id,idx:+el.dataset.i});renderAcct()}catch(e){fail(e)}};
ACT.staudit=()=>{const a=cur();modal(`<h2>Audit History</h2><div style="margin-top:10px;max-height:60vh;overflow:auto">${[...(a.audit||[])].reverse().map(x=>`<div style="display:flex;gap:12px;padding:6px 0;border-bottom:1px solid var(--line)"><div class="mut sml nw" style="min-width:120px">${dtt(x.at)}<br>${esc(x.by||"")}</div><div>${esc(x.text)}</div></div>`).join("")||'<p class="mut">Nothing yet.</p>'}</div><div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`)};
/* closing: the unbilled days first, then the balance, then the account */
ACT.stclose=()=>stCloseWin(S.closeDay||cur().date_out||today());
async function stCloseWin(day){const d=S.cur,a=d.a;let v=null;S.closeDay=null;try{v=await stc("bill_preview",{id:a.id,mode:"final",date:day})}catch(_){}
  const bal=num(v?v.balance:d.balance),left=v&&v.has_lines&&num(v.total)>0,adm=isAdm()&&v;
  stPanel("Close Storage Account",`${fld("Date out","sc_day",day,"date","",'data-chg="stcloseday"')}
  ${left?`<div class="st-note"><b>Not billed yet: ${money(v.total)}</b><div class="sml" style="margin-top:4px">${v.lines.map(l=>`${esc(l.item)}${l.note?` (${esc(l.note)})`:""} ${money(l.amount)}`).join("<br>")}</div><div style="margin-top:8px"><button class="btn sm pri" data-act="stfinalgo">Create final invoice</button></div></div>`
    :v&&v.billed_through>day?`<div class="st-note">Storage is already billed through ${dt(v.billed_through)}. Nothing is given back by itself for the days after ${dt(day)}: use Add Credit or a refund if you want to.</div>`:v?`<p>✓ Everything up to ${dt(day)} is billed.</p>`:""}
  ${bal>0?`<div class="st-note bad"><b>The customer still owes ${money(bal)}.</b><div class="sml" style="margin-top:4px">The balance must be $0 before the account can be closed. Take the payment, or void or edit the invoice.</div><div style="margin-top:8px"><button class="btn sm" data-act="stpaymodal" data-id="${a.id}" data-amt="${bal}">Add Payment</button></div>${adm?`<label class="chk" style="margin-top:10px"><input type="checkbox" id="sc_force"> Close it anyway, with ${money(bal)} still owed (admins only)</label>`:""}</div>`:`<p>✓ The account balance is $0.</p>`}
  ${v&&num(v.unused)>0?`<p>⚠ ${money(v.unused)} of unused money is still on the account.</p>`:""}${v&&num(v.releases)>0?`<p>⚠ ${v.releases} release request${num(v.releases)>1?"s are":" is"} still open. Finish or cancel ${num(v.releases)>1?"them":"it"} on the Inventory tab.</p>`:""}
  <p>✓ ${d.containers.length} container${d.containers.length===1?"":"s"} will be released. Monthly billing stops.</p>`,
  `<button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stclosego">Close Account</button>`)}
CHG.stcloseday=el=>{if(el.value)stCloseWin(el.value)};
ACT.stfinalgo=async()=>{const day=$("#sc_day").value;try{const i=await stc("final_invoice",{id:cur().id,date:day});toast("Final invoice "+i.inv_no+" created");S.closeDay=day;await renderAcct();await stCloseWin(day)}catch(e){fail(e)}};
ACT.stclosego=async()=>{try{await stc("close",{id:cur().id,date:$("#sc_day").value,force:!!($("#sc_force")&&$("#sc_force").checked)});closeModal();toast("Account closed");renderAcct()}catch(e){fail(e)}};
ACT.streopen=()=>stReopenWin("");
async function stReopenWin(day){const a=cur();let v=null;try{v=await stc("bill_preview",{id:a.id,mode:"reopen",date:day||null})}catch(_){}
  stPanel("Reopen Account",`<p>The account becomes active again and monthly billing goes on.</p>${v?`${fld("Bill storage from","sr_from",v.from,"date","",'data-chg="streopenday"')}<div class="st-note">Next invoice <b>${dt(v.next_invoice)}</b> for ${dt(v.from)} – ${dt(v.to)}: about ${money(v.total)}.<div class="mut sml" style="margin-top:4px">The time the account was closed is not billed.</div></div>`:""}`,`<button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="streopengo">Yes, reopen</button>`)}
CHG.streopenday=el=>{if(el.value)stReopenWin(el.value)};
ACT.streopengo=async()=>{const f=$("#sr_from");try{const r=await stc("reopen",{id:cur().id,...(f?{from:f.value}:{})});closeModal();toast(r&&r.next_invoice?"Account reopened. Next invoice "+dt(r.next_invoice):"Account reopened");renderAcct()}catch(e){fail(e)}};
/* what to do right after an invoice is made (Smart Moving's two boxes) */
const genOpts=(a,amt)=>`<div><label class="chk"><input type="checkbox" id="sg_c" ${a.stripe_pm&&amt>=.5?"":"disabled"}> Auto Charge ${a.stripe_pm?`<span class="mut sml">${esc(a.card_on_file||"card")} · ${money(withFee(amt,a))}${feeOf(a)?` with the ${feeOf(a)}% card fee`:""}</span>`:'<span class="mut sml">no card saved</span>'}</label><label class="chk" style="margin-top:8px"><input type="checkbox" id="sg_m" ${a.email?"":"disabled"}> Email Copy of Invoice to Customer <span class="mut sml">${esc(a.email||"no email address")}</span></label></div>`;
const genTbl=(L,tot)=>`<table class="tight"><thead><tr><th>Charge</th><th class="r">Units</th><th class="r">Amount</th></tr></thead><tbody>${L.map(l=>`<tr><td>${esc(l.item)}${l.note?` <span class="mut sml">(${esc(l.note)})</span>`:""}</td><td class="r">${l.kind==="discount"||l.kind==="tax"?"":esc(l.units??1)}</td><td class="r">${money(l.amount)}</td></tr>`).join("")}<tr><td><b>Total</b></td><td></td><td class="r"><b>${money(tot)}</b></td></tr></tbody></table>`;
async function genDone(i){const c=$("#sg_c")&&$("#sg_c").checked&&num(i.balance)>=.5,m=$("#sg_m")&&$("#sg_m").checked,f=await stFinish(i,c,m);closeModal();toast(f.bad||f.ok,!!f.bad);renderAcct()}
ACT.stbillnow=async()=>{const a=cur();if(a.status!=="Active"){toast("Only active accounts are billed",true);return}let v=null;try{v=await stc("bill_preview",{id:a.id,mode:"next"})}catch(_){}
  stPanel("Create the next invoice now",v?`<p>Storage <b>${dt(v.from)} – ${dt(v.to)}</b>, with everything under Unbilled Charges.</p>${genTbl(v.lines,v.total)}<p class="mut sml">These days are then billed.${v.after?` The next invoice is on ${dt(v.after)}.`:""} To invoice only single charges, use Invoice Now under Unbilled Charges.</p>${genOpts(a,num(v.total))}`:`<p>Create the next monthly invoice for this account now?</p>`,`<button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stbillgo">Generate Invoice</button>`)};
ACT.stbillgo=async()=>{try{await genDone(await stc("bill_now",{id:cur().id}))}catch(e){fail(e)}};
ACT.stinvgen=()=>{const a=cur(),L=[...document.querySelectorAll(".sub:checked")].map(c=>({idx:+c.value,...a.one_time[+c.value]}));if(!L.length){toast("Tick the charges to invoice first",true);return}S.gen=L;
  const X=L.map(l=>({...l,amount:Math.round(num(l.units??1)*num(l.price)*100)/100})),t=X.reduce((s,l)=>s+l.amount,0);
  stPanel("Invoice Now",`${genTbl(X,t)}<p class="mut sml">Only these charges are invoiced${num(a.tax_rate)?", plus tax":""}. The monthly invoice stays on ${dt(a.next_invoice)}.</p>${genOpts(a,t)}`,`<button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stinvgengo">Generate Invoice</button>`)};
ACT.stinvgengo=async()=>{try{await genDone(await stc("charges_invoice",{id:cur().id,items:S.gen}))}catch(e){fail(e)}};
ACT.stemaillast=()=>{const i=(S.cur.invoices||[])[0];if(!i){toast("No invoices yet",true);return}ACT.stinv({dataset:{id:i.id}})};
ACT.stassign=async()=>{await cfg();contPick("Add Container","<p class=\"mut sml\">Empty containers of this account's warehouse.</p>","stassigngo","");S.cpk=(S.cpk||[]).filter(c=>!c.account_id)};
ACT.stassigngo=async el=>{const r=$('#stg_panel input[name=cpk]:checked');if(!r)return toast("Choose a container",true);const c=(S.cpk||[]).find(x=>x.id===r.value);if(!c||c.account_id===cur().id)return toast("This container is already on the account",true);if(!await contCost(c))return;
  el.disabled=true;try{await uic("container_assign",{id:c.id,account_id:cur().id});closeP();toast("Container "+c.number+" added");renderAcct()}catch(e){el.disabled=false;fail(e)}};
ACT.stunassign=async el=>{const a=cur(),less=a.storage_method==="By Container"?num(a.storage_rate):0;if(!await ask("Remove this container?",`<p>The container is released from this account, and items in it no longer have a container.${less?` The monthly charges go down by <b>${money(less)}</b>.`:""}</p>`,"Remove Container"))return;try{await uic("container_assign",{id:el.dataset.id,account_id:""});renderAcct()}catch(e){fail(e)}};

/* ---------- Create Account wizard (8 steps, like Smart Moving) ---------- */
const STEPS=["Basic Information","Storage Settings","Containers","Oversized Items","Lot Numbers","Recurring Charges","Warehouse Handling","Invoice Creation"];
function newWiz(){const w={step:0,customer_type:"Residential",auto:true,mail_inv:true,collect:"",rate_edit:false,max:0,mode:"existing",cust:null,job:null,customer_name:"",phones:[{number:"",type:"Mobile"}],email:"",bill_address:"",bill_city:"",bill_state:"",bill_zip:"",
  warehouse:LIST("warehouses")[0]||"24/7 Secure Facility",storage_type:"SIT",date_in:today(),est_date_out:"",volume:"",weight:"",pads:0,containers:[],oversized:[],lots:[],
  storage_method:"By Flat Rate",storage_rate:0,valuation_method:"By Flat Rate",valuation_rate:0,handling_method:"By CWT",handling_rate:0,handling_units:"",
  recurring:[],one_time:[],discounts:[],pay:"",card_on_file:"",bill_choice:"first",bill_day:1,prepay:""};applyPreset(w,BIG().default_rate);return w}
ACT.stnew=()=>{S.w=newWiz();S.from=S.page==="wiz"?S.from:S.page;S.page="wiz";if((location.hash||"").slice(1)!=="storage")location.hash="storage";else route()};
window.startStorageAccount=async oppId=>{S.w=newWiz();S.from=S.page==="wiz"?"dash":(S.page||"dash");S.page="wiz";if(oppId)await pickJobById(oppId);if((location.hash||"").slice(1)!=="storage")location.hash="storage";else route()};
ACT.stfromjob=el=>window.startStorageAccount(el.dataset.id);
async function pickJobById(id){try{const b=await api("opp",{id});const o=b.opp;const w=S.w;
  w.mode="existing";w.cust={opp_id:o.id,name:o.customer_name,phone:o.phone,email:o.email};
  w.job={id:o.id,quote_number:o.quote_number,service_date:o.service_date,volume:o.volume,service_type:o.service_type};
  fillFromJob(o);await fromEstimate(w,o)}catch(e){fail(e)}}
function fillFromJob(o){const w=S.w;w.customer_name=o.customer_name||w.customer_name;if(o.phone)w.phones=[{number:o.phone,type:"Mobile"}];if(o.email)w.email=o.email;
  const addr=o.dest_address||o.origin_address||o.address||"";if(addr&&!w.bill_address){const m=addr.match(/^(.*?),\s*([^,]+),\s*([A-Za-z .]+?)\s+(\d{5})/);if(m){w.bill_address=m[1];w.bill_city=m[2];w.bill_state=m[3];w.bill_zip=m[4]}else w.bill_address=addr}
  if(/commercial/i.test([o.move_type,o.move_size,o.service_type].join(" ")))w.customer_type="Commercial";
  if(num(o.volume)){w.volume=num(o.volume);w.weight=Math.round(num(o.weight)||num(o.volume)*7)}if(o.service_date)w.date_in=String(o.service_date).slice(0,10)}

/* the storage details typed on the job's Storage tab come along, so nothing is typed twice */
async function fromEstimate(w,o){const e=o&&o.extra&&o.extra.storage_estimate;if(!e||typeof e!=="object")return;await cfg();const d=v=>/^\d{4}-\d\d-\d\d/.test(String(v||""))?String(v).slice(0,10):"";
  const wh=CF.warehouses.find(x=>x.id===e.warehouseId);if(wh)w.warehouse=wh.name;if(d(e.moveInDate))w.date_in=d(e.moveInDate);if(d(e.estimatedMoveOutDate))w.est_date_out=d(e.estimatedMoveOutDate);
  const ty=/perm/i.test(e.storageType||"")?"Permanent":"SIT";if(ty!==w.storage_type){w.storage_type=ty;applyPreset(w,w.rate_id)}if(num(e.volume))w.volume=num(e.volume);if(num(e.weight))w.weight=Math.round(num(e.weight));
  const sit=w.storage_type==="SIT",rm=e.storageRecurringMethod,rr={ByCWT:num(e.recurringPerHundredWeightFirstDayAmount)+(sit?29*num(e.recurringPerHundredWeightAdditionalDayAmount):0),ByContainer:num(e.recurringPerContainer),ByFlatRate:num(e.recurringFlatRate),ByCubicFoot:num(e.recurringPerCubicFoot)}[rm];
  if(rr){w.storage_method=PM[rm];w.storage_rate=Math.round(rr*100)/100;w.rate_edit=true}
  const hm=e.warehouseHandlingMethod,hr={ByCWT:num(e.warehouseHandlingPerCWTFee),ByContainer:num(e.warehouseHandlingPerContainerFee),ByHour:num(e.warehouseHandlingHourlyRate)*Math.max(1,num(e.warehouseHandlingNumberOfCrew)||1),ByCubicFoot:num(e.warehouseHandlingCubicFootRate)}[hm];
  if(hm==="")w.handling_method="";else if(hr){w.handling_method=PM[hm];w.handling_rate=hr;if(hm==="ByHour")w.handling_units=Math.round(num(e.warehouseHandlingMinutes)/60*100)/100||1}
  const vm=e.storageValuationMethod,vr={ByCWT:num(e.valuationPerHundredWeightAmount),ByFlatRate:num(e.valuationFlatRate),ByCubicFoot:num(e.valuationPerCubicFoot)}[vm];if(vm==="")w.valuation_method="";else if(vr){w.valuation_method=PM[vm];w.valuation_rate=vr}
  if((e.oversizedItems||[]).length)w.oversized=e.oversizedItems.map(x=>({item:x.name,zone:"",fee:num(x.price),qty:num(x.quantity)||1}));if((e.discounts||[]).length)w.discounts=e.discounts.map(x=>({kind:x.name}));w.fromEst=true}

/* money math, same as the database */
function wizLines(w){const L=[];const u=m=>m==="By Cubic Foot"?num(w.volume):m==="By CWT"?Math.round(num(w.weight))/100:m==="By Container"?w.containers.length:1;
  const nm={"By Cubic Foot":"Cubic Foot Rate","By CWT":"CWT Rate","By Container":"Container Rate","By Flat Rate":"Flat Rate"};
  if(num(w.storage_rate))L.push({item:nm[w.storage_method]+" Storage",units:u(w.storage_method),price:num(w.storage_rate),kind:"storage"});
  if(w.valuation_method&&num(w.valuation_rate))L.push({item:nm[w.valuation_method]+" Valuation",units:u(w.valuation_method),price:num(w.valuation_rate),kind:"storage"});
  w.oversized.forEach(x=>{if(num(x.fee))L.push({item:"Oversized: "+x.item,units:num(x.qty)||1,price:num(x.fee),kind:"storage"})});
  w.recurring.forEach(x=>L.push({item:x.item,units:num(x.units)||1,price:num(x.price),kind:"recurring"}));
  L.forEach(l=>l.amount=Math.round(l.units*l.price*100)/100);return L}
function handlingLine(w){if(!num(w.handling_rate)||!w.handling_method)return null;const m=w.handling_method;
  const u=m==="By Cubic Foot"?num(w.volume):m==="By CWT"?Math.round(num(w.weight))/100:m==="By Container"?w.containers.length:m==="By Hour"?(num(w.handling_units)||1):1;
  const a=Math.round(u*num(w.handling_rate)*100)/100;return {item:"Warehouse Handling",units:1,price:a,amount:a,kind:"one_time"}}
function billInfo(w){const din=pd(w.date_in||today());const mode=w.bill_choice==="anniv"?"anniversary":"fixed";const day=w.bill_choice==="first"?1:w.bill_choice==="anniv"?din.getDate():num(w.bill_day)||1;
  let fb;if(mode==="anniversary"){fb=new Date(din.getFullYear(),din.getMonth()+1,Math.min(din.getDate(),new Date(din.getFullYear(),din.getMonth()+2,0).getDate()))}
  else{const last=m=>new Date(din.getFullYear(),m+1,0).getDate();fb=new Date(din.getFullYear(),din.getMonth(),Math.min(day,last(din.getMonth())));if(fb<=din)fb=new Date(din.getFullYear(),din.getMonth()+1,Math.min(day,last(din.getMonth()+1)))}
  const days=Math.min(Math.max(Math.round((fb-din)/864e5),0),30);
  /* moved in on the billing day: the first period is a whole month, also in February */
  const whole=din.getDate()===Math.min(day,new Date(din.getFullYear(),din.getMonth()+1,0).getDate());return {mode,day,fb,days,prorate:mode!=="anniversary"&&days<30&&!whole}}
/* discount rules and warehouse tax from Settings, the same ones the database uses */
function stRules(){if(S.rules)return S.rules;if(!S.rulesP)S.rulesP=stc("bill_rules").then(r=>{S.rules=r||{};if(S.page==="wiz"&&S.w&&S.w.step===7){readStep();renderWiz()}}).catch(()=>{S.rules={}});return {}}
const HALF="First Month 50% off",r2=v=>Math.round(num(v)*100)/100;
function wizTotals(w){const L=wizLines(w),b=billInfo(w);const monthly=L.reduce((s,l)=>s+l.amount,0);
  const first=L.map(l=>({...l,amount:b.prorate?Math.round(l.amount*b.days/30*100)/100:l.amount}));const storageFirst=first.reduce((s,l)=>s+l.amount,0);
  const one=[...(handlingLine(w)?[handlingLine(w)]:[]),...w.one_time.map(x=>({...x,amount:Math.round(num(x.units||1)*num(x.price)*100)/100}))];const oneT=one.reduce((s,l)=>s+l.amount,0);
  /* discounts by their Settings rule first, then credits (only what fits), then tax: the same order as crm_storage_calc */
  const R=stRules(),gross=storageFirst+oneT,stor=first.filter(l=>l.kind==="storage").reduce((s,l)=>s+l.amount,0),T=(R.tax||{})[w.warehouse]||{},rate=num(T.rate),perm=/perm/i.test(w.storage_type)?"Perm":"SIT";
  const tk=l=>l.kind==="storage"?(/^Oversized:/.test(l.item)?"OS Item":(/Valuation$/.test(l.item)?"Valuation ":"Monthly ")+perm):["Hourly Labor","Monthly Perm","Monthly SIT","Valuation Perm","Valuation SIT","Vault Access","Warehouse Handling"].includes(l.item)?l.item:"Custom";
  const isT=l=>rate>0&&(T.types||[]).includes(tk(l)),all=[...first,...one];let room=Math.max(gross,0),sr=Math.max(stor,0),disc=0,credit=0,base=all.filter(isT).reduce((s,l)=>s+l.amount,0);const discs=[];
  w.discounts.filter(x=>x.kind!=="Credit").forEach(x=>{const u=(R.discounts||{})[x.kind]||(x.kind===HALF?{type:"pct",amount:.5,scope:"storage"}:null);if(!u)return;const st=u.scope==="storage",bs=st?stor:gross;
    const v=r2(Math.min(Math.max(u.type==="fixed"?num(u.amount):r2(bs*num(u.amount)),0),room,st?sr:room));if(v<=0)return;const tb=all.filter(l=>isT(l)&&(!st||l.kind==="storage")).reduce((s,l)=>s+l.amount,0);if(bs>0)base-=r2(v*tb/bs);room-=v;sr=Math.min(sr-(st?v:0),room);disc+=v;discs.push({kind:x.kind,amount:v})});
  w.discounts.filter(x=>x.kind==="Credit").forEach(x=>{const v=r2(Math.min(num(x.amount),room));if(v<=0)return;base-=r2(v*Math.max(base,0)/room);room-=v;credit+=v});
  const tax=rate>0?r2(Math.max(base,0)*rate/100):0;
  return {L,b,monthly,first,storageFirst,one,oneT,disc,credit,discs,tax,rate,total:r2(gross-disc-credit+tax)}}

function renderWiz(){const w=S.w;
  const stepsNav=`<div class="st-steps"><h3>Steps</h3>${STEPS.map((s,i)=>`<button data-act="stwstep" data-i="${i}" class="${i===w.step?"on":i<w.max+1&&i<w.step?"done":""}" ${i>w.max?"disabled":""}><i>${i+1}</i>${s}</button>`).join("")}</div>`;
  const acts=(last)=>`<div class="acts">${w.step===0?`<button class="btn link" data-act="stwcancel">Cancel</button>`:`<button class="btn" data-act="stwback">Go Back</button>`}<button class="btn pri" data-act="${last?"stwcreate":"stwnext"}">${last?"Create Account":"Continue"}</button></div>`;
  let body="";
  if(w.step===0){
    body=`<h2>Basic Information</h2><p class="mut sml">Confirm the information below is correct. Edit anything that isn't and press continue.</p>
    <label>Storage Type<select data-chg="stwmode"><option value="existing" ${w.mode==="existing"?"selected":""}>Existing Customer</option><option value="new" ${w.mode==="new"?"selected":""}>New Customer</option></select></label>
    ${w.mode==="existing"?(w.cust?`<label>Existing Customer<div class="st-chip"><b>${esc(w.cust.name||"")}</b><span class="mut sml">${esc(w.cust.phone||"")} ${esc(w.cust.email||"")}</span><span class="sp"></span><a href="#" data-act="stwclearcust">Change</a></div></label>`
      :`<label>Existing Customer<input type="search" id="sw_cq" placeholder="Search Customers" title="Name, phone, email or job number" data-chg="stwcq" autocomplete="off"></label><div id="sw_cres"></div>`)
     +`<label>Link Job (optional)${w.job?`<div class="st-chip"><b>${esc(w.job.quote_number)}</b><span class="mut sml">${esc(w.job.service_type||"")} · ${dt(w.job.service_date)}${num(w.job.volume)?" · "+num(w.job.volume)+" cu ft":""}</span><span class="sp"></span><a href="#" data-act="stwclearjob">Remove</a></div>`:`<div id="sw_jobs"><button class="btn sm" data-act="stwjobs">+ Add a job</button></div>`}</label>`
    :fld("New Customer *","sw_name",w.customer_name)}
    <div class="g2">${fld("Billing Address","sw_ba",w.bill_address)}${fld("City","sw_bc",w.bill_city)}${fld("State / Province","sw_bs",w.bill_state)}${fld("Postal Code","sw_bz",w.bill_zip)}
    ${w.phones.map((p,i)=>fld("Phone Number","sw_ph"+i,p.number,"tel")+`<label>Phone Type<select id="sw_pt${i}">${opts(PHONE_TYPES,p.type||"Mobile",false)}</select></label>`).join("")}</div>
    <a href="#" data-act="stwaddph" class="sml">⊕ Add Another Number</a>${fld("Email Address","sw_em",w.email,"email")}
    <label>Customer Type<select id="sw_ct">${opts(["Residential","Commercial"],w.customer_type,false)}</select></label>`;
  }else if(w.step===1){
    body=`<h2>Storage Settings</h2><p class="mut sml">Enter the total weight, volume, storage type, storage date, and move out date (if known).${w.fromEst?" The details from the job's Storage tab are filled in.":""}</p><div class="g2">
    <label>Warehouse *<select id="sw_wh">${opts(LIST("warehouses"),w.warehouse,false)}</select></label><label>Storage Type<select id="sw_st">${opts(["SIT","Permanent"],w.storage_type,false)}</select></label>
    ${fld("Move In Date *","sw_di",w.date_in,"date")}${fld("Estimated Move Out Date","sw_do",w.est_date_out,"date")}
    ${fld("Total Volume (cuft) *","sw_v",w.volume,"number")}${fld("Total Weight (lbs) *","sw_w",w.weight,"number")}</div>${fld("Moving Pads Used *","sw_p",w.pads,"number")}`;
  }else if(w.step===2){
    body=`<h2>Containers</h2><p class="mut sml">Add all of the containers needed to store the customer's belongings below.</p><div style="text-align:right"><a href="#" data-act="stwcont">⊕ Add Containers</a></div>
    <div class="tw"><table class="tight"><thead><tr><th>Container</th><th>Type</th><th>Zone</th><th>Location</th><th></th></tr></thead><tbody>${w.containers.map((c,i)=>`<tr><td>${esc(c.number)}</td><td>${esc(c.ctype||"")}</td><td>${esc(c.zone||"")}</td><td>${esc(c.location||"")}</td><td><a href="#" data-act="stwcontdel" data-i="${i}">×</a></td></tr>`).join("")||'<tr><td colspan="5" class="mut">No containers added yet.</td></tr>'}</tbody></table></div>`;
  }else if(w.step===3){
    body=`<h2>Oversized Items</h2><p class="mut sml">Add all of the oversized items below.</p><div style="text-align:right"><a href="#" data-act="stwov">⊕ Add Oversized Items</a></div>
    <div class="tw"><table class="tight"><thead><tr><th>Item</th><th class="r">Cost</th><th class="r">Qty</th><th class="r">Total</th><th>Zone</th><th></th></tr></thead><tbody>${w.oversized.map((x,i)=>`<tr><td>${esc(x.item)}</td><td class="r">${money(x.fee)}</td><td class="r">${num(x.qty)}</td><td class="r">${money(num(x.fee)*num(x.qty))}</td><td>${esc(x.zone||"")}</td><td><a href="#" data-act="stwovdel" data-i="${i}">×</a></td></tr>`).join("")||'<tr><td colspan="6" class="mut">No oversized items added yet.</td></tr>'}</tbody></table></div>`;
  }else if(w.step===4){
    body=`<h2>Lot Numbers</h2><p class="mut sml">Add all of the lot numbers below.</p><div style="text-align:right"><a href="#" data-act="stwlot">⊕ Add Lot Number</a></div>
    <div class="tw"><table class="tight"><thead><tr><th>Number</th><th>Color</th><th>From</th><th>To</th><th></th></tr></thead><tbody>${w.lots.map((l,i)=>`<tr><td style="white-space:normal">${esc(l.number)}</td><td>${esc(l.color||"")}</td><td>${esc(l.from)}</td><td>${esc(l.to)}</td><td><a href="#" data-act="stwlotdel" data-i="${i}">×</a></td></tr>`).join("")||'<tr><td colspan="5" class="mut">No lot numbers added yet.</td></tr>'}</tbody></table></div>`;
  }else if(w.step===5){
    const t=wizTotals(w);const lab=m=>m==="By Cubic Foot"?"Per Cubic Foot Fee":m==="By CWT"?"Per CWT Fee":m==="By Container"?"Per Container Fee":"Flat Rate";
    const qty=m=>m==="By Cubic Foot"?` (${num(w.volume)}cuft)`:m==="By CWT"?` (${Math.round(num(w.weight))/100} CWT)`:m==="By Container"?` (${w.containers.length} containers)`:"";
    const amt=k=>t.L.filter(l=>l.item.endsWith(k)).reduce((s,l)=>s+l.amount,0);
    body=`<h2>Recurring Charges</h2><p class="mut sml">Select how the recurring charges are calculated.</p>
    ${(BIG().rate_presets||[]).length?`<label style="display:block;max-width:300px;margin-bottom:10px">Storage Rate <span class="mut sml">(fills the rates below)</span><select data-chg="stwpreset"><option value="">Choose a storage rate</option>${BIG().rate_presets.map(r=>`<option value="${esc(r.id)}" ${r.id===w.rate_id?"selected":""}>${esc(r.name)}</option>`).join("")}</select></label>`:""}
    <div style="display:flex;border-bottom:1px solid var(--line);padding-bottom:4px"><b>Storage${qty(w.storage_method)}</b><span class="sp" style="flex:1"></span>${money(amt("Storage"))}</div>
    <div class="g2"><label>Charge Method *<select id="sw_sm" data-chg="stwcalc">${opts(STORAGE_METHODS,w.storage_method,false)}</select></label>${fld(lab(w.storage_method)+" *","sw_sr",w.storage_rate,"number","",'data-chg="stwcalc"')}</div>
    <div style="display:flex;border-bottom:1px solid var(--line);padding-bottom:4px;margin-top:6px"><b>Valuation${w.valuation_method?qty(w.valuation_method):""}</b><span class="sp" style="flex:1"></span>${money(amt("Valuation"))}</div>
    <div class="g2"><label>Charge Method<select id="sw_vm" data-chg="stwcalc"><option value="">None</option>${opts(VAL_METHODS,w.valuation_method,false)}</select></label>${w.valuation_method?fld(lab(w.valuation_method)+" *","sw_vr",w.valuation_rate,"number","",'data-chg="stwcalc"'):"<span></span>"}</div>
    <div class="st-tot"><div>Total Monthly Charge: <b>${money(t.monthly)}</b></div></div>`;
  }else if(w.step===6){
    const h=handlingLine(w);const lab=w.handling_method==="By Cubic Foot"?"Per Cubic Foot Fee":w.handling_method==="By CWT"?"Per CWT Fee":w.handling_method==="By Container"?"Per Container Fee":w.handling_method==="By Hour"?"Per Hour Fee":"Fee";
    body=`<h2>Warehouse Handling</h2><p class="mut sml">Select how the warehouse handling charges are calculated.</p><div class="g2">
    <label>Rate Type<select id="sw_hm" data-chg="stwcalc"><option value="">None</option>${opts(HANDLING_METHODS,w.handling_method,false)}</select></label>${w.handling_method?fld(lab+" *","sw_hr",w.handling_rate,"number","",'data-chg="stwcalc"'):"<span></span>"}
    ${w.handling_method==="By Hour"?fld("Hours","sw_hu",w.handling_units||1,"number","",'data-chg="stwcalc"'):""}</div><div class="st-tot"><div>Total Fee: <b>${h?money(h.amount):"--"}</b></div></div>`;
  }else{
    const t=wizTotals(w);const din=pd(w.date_in||today());const b=t.b;const who_=w.customer_type==="Commercial"?"Client":"Customer";
    const due=w.prepay==="Pre-Pay"?"Total Due Now":w.prepay==="Post-Pay"?"Total Due "+(b.fb.getMonth()+1)+"/"+b.fb.getDate():"Total Due";
    const tbl=(rows,tot,label)=>`<div class="tw"><table class="tight"><thead><tr><th>Item</th><th class="r">Units</th><th class="r">Unit Price</th><th class="r">Amount</th><th></th></tr></thead><tbody>${rows}<tr><td><b>${label}</b></td><td></td><td></td><td class="r"><b>${money(tot)}</b></td><td></td></tr></tbody></table></div>`;
    body=`<h2>Invoice Settings &amp; Preview</h2>
    <div style="display:flex;align-items:end"><div><h3>Recurring</h3><span class="mut sml">Charges to be invoiced monthly.</span></div><span class="sp" style="flex:1"></span><a href="#" data-act="stwcharge" data-kind="recurring">⊕ Add Charge</a></div>
    ${tbl(t.L.map(l=>`<tr><td>${esc(l.item)}</td><td class="r">${l.units}</td><td class="r">${money(l.price)}</td><td class="r">${money(l.amount)}</td><td>${l.kind==="recurring"?`<a href="#" data-act="stwchargedel" data-kind="recurring" data-i="${w.recurring.findIndex(x=>x.item===l.item)}">×</a>`:""}</td></tr>`).join(""),t.monthly,"Total Recurring")}
    <div style="display:flex;align-items:end"><div><h3>One Time</h3><span class="mut sml">Charges to be invoiced once.</span></div><span class="sp" style="flex:1"></span><a href="#" data-act="stwcharge" data-kind="one_time">⊕ Add Charge</a></div>
    ${tbl(t.one.map((l,i)=>`<tr><td>${esc(l.item)}</td><td class="r">${num(l.units)||1}</td><td class="r">${money(l.price)}</td><td class="r">${money(l.amount)}</td><td>${l.item==="Warehouse Handling"&&handlingLine(w)&&i===0?"":`<a href="#" data-act="stwchargedel" data-kind="one_time" data-i="${w.one_time.indexOf(w.one_time.find(x=>x.item===l.item&&num(x.price)===num(l.price)))}">×</a>`}</td></tr>`).join(""),t.oneT,"Total One Time")}
    <div style="display:flex;align-items:center"><h3>Discounts &amp; Credits</h3><span class="sp" style="flex:1"></span><select data-chg="stwdisc" aria-label="Add discount or credit" style="width:auto"><option value="">⊕ Add Discount/Credit</option>${[...new Set([...LIST("discounts"),"Credit"])].map(x=>`<option>${esc(x)}</option>`).join("")}</select></div>
    ${w.discounts.map((x,i)=>`<div class="st-chip">${esc(x.kind)}${x.amount?" · "+money(x.amount):""}<span class="sp"></span><a href="#" data-act="stwdiscdel" data-i="${i}">Remove</a></div>`).join("")}
    <h3>Store Payment Information</h3><span class="mut sml">Store a payment method for this storage account?</span>
    ${["Credit Card","Debit Card"].map(p=>`<div class="st-pay ${w.pay===p?"on":""}" data-act="stwpay" data-p="${p}">${ic("dollar")}<b>${p}</b><span class="sp" style="flex:1"></span>→</div>`).join("")}
    ${w.pay?`<div class="banner" style="border-left-color:var(--accent)">After you press Create Account, Stripe's secure card form opens${w.prepay==="Pre-Pay"&&w.collect!=="send"?" for the first invoice, and the card is saved":" to save the card"}. ${w.auto?"Auto-Collection will be on, so the card is charged on each billing day.":"The card is not charged by itself on billing days."} Card payments add a ${FEE()}% card fee.</div>
    <label class="chk"><input type="checkbox" id="sw_auto" data-chg="stwbill" ${w.auto?"checked":""}> Enroll in Auto Payment</label>`:""}
    <label class="chk"><input type="checkbox" id="sw_mail" data-chg="stwbill" ${w.mail_inv?"checked":""}> <span>Email Copy of Invoice to ${who_}<br><span class="mut sml">Each new monthly invoice is emailed when it is created.</span></span></label>
    <h3>What day of the month should the ${who_.toLowerCase()} be invoiced?</h3>
    <label class="chk"><input type="radio" name="sw_bill" value="first" data-chg="stwbill" ${w.bill_choice==="first"?"checked":""}> 1st of the Month</label>
    <label class="chk"><input type="radio" name="sw_bill" value="anniv" data-chg="stwbill" ${w.bill_choice==="anniv"?"checked":""}> ${din.getDate()}${["th","st","nd","rd"][(din.getDate()%10>3||[11,12,13].includes(din.getDate()))?0:din.getDate()%10]} of the Month <span class="mut sml">Month to Month billing</span></label>
    <label class="chk"><input type="radio" name="sw_bill" value="custom" data-chg="stwbill" ${w.bill_choice==="custom"?"checked":""}> Custom ${w.bill_choice==="custom"?`<select id="sw_bd" data-chg="stwbill" style="width:auto">${Array.from({length:28},(_,i)=>`<option ${i+1===num(w.bill_day)?"selected":""}>${i+1}</option>`).join("")}</select>`:""}</label>
    <h3>Will the ${who_.toLowerCase()} pre-pay or post-pay?</h3>
    <label class="chk"><input type="radio" name="sw_pp" value="Pre-Pay" data-chg="stwpp" ${w.prepay==="Pre-Pay"?"checked":""}> <span><b>Pre-Pay</b><br><span class="mut sml">Bill ${who_.toLowerCase()} now and collect recurring charges in advance.</span></span></label>
    ${w.prepay==="Pre-Pay"?`<div class="st-lnkp"><label class="chk"><input type="radio" name="sw_col" value="now" data-chg="stwcol" ${w.collect==="now"?"checked":""}> Collect Now</label><label class="chk"><input type="radio" name="sw_col" value="send" data-chg="stwcol" ${w.collect==="send"?"checked":""}> Send Invoice${w.email?` <span class="mut sml">to ${esc(w.email)}</span>`:""}</label></div>`:""}
    <label class="chk"><input type="radio" name="sw_pp" value="Post-Pay" data-chg="stwpp" ${w.prepay==="Post-Pay"?"checked":""}> <span><b>Post-Pay</b><br><span class="mut sml">Bill ${who_.toLowerCase()} on the next due date for accumulated storage charges.</span></span></label>
    <div class="st-tot" style="border-top:1px solid var(--line);padding-top:10px">${w.prepay?`<div>Storage Charges <span class="mut sml">(${din.toLocaleDateString("en-US",{month:"short"})} ${din.getDate()} to ${new Date(b.fb-864e5).toLocaleDateString("en-US",{month:"short",day:"numeric"})})</span><b>${money(t.storageFirst)}</b></div>
      <div>One Time Charges<b>${money(t.oneT)}</b></div>${t.discs.map(x=>`<div>${esc(x.kind)}<b>-${money(x.amount)}</b></div>`).join("")}${t.credit?`<div>Credit<b>-${money(t.credit)}</b></div>`:""}<div>Sub Total<b>${money(t.total-t.tax)}</b></div>${t.tax?`<div>Tax (${t.rate}%)<b>${money(t.tax)}</b></div>`:""}<div style="font-size:18px">${due}<b>${money(t.total)}</b></div>`
      :`<div class="mut">Pick pre-pay or post-pay to see the total.</div>`}</div>`;
  }
  $("#view").innerHTML=`<div class="ph"><div><div class="kick">Storage</div><h1>Create Account</h1></div></div><div class="st-wiz">${stepsNav}<div class="st-form">${body}${acts(w.step===7)}</div></div>`;wizGate();
}
/* Continue and Create Account stay off until the step is filled; the reason shows when you point at the button */
function wizGate(){const b=$(".st-form [data-act=stwnext],.st-form [data-act=stwcreate]"),w=S.w;if(!b||!w)return;readStep();
  const e=check()||(w.step<7?null:!w.prepay?"Pick pre-pay or post-pay.":w.prepay==="Pre-Pay"&&!w.collect?"Pick Collect Now or Send Invoice.":null);b.disabled=!!e;b.title=e||""}
/* small windows: the blue button stays off until every box marked * is filled */
const FORM_ACTS=["stwcontadd","stwovsave","stwlotsave","stwchargesave","stwcredgo","stlotsave","stchargesave","stpaysave","stnotesave","stsavecontact"].map(a=>`[data-act=${a}]`).join();
function formWin(html,wide){modal(html,wide);winGate()}
function winGate(){const m=$("#modal.open"),bs=m?$$(FORM_ACTS,m):[];if(!bs.length)return;const nt=$("#snt",m),cl=$("#swc_list",m);
  const off=$$("label",m).some(l=>{const i=$("input,select,textarea",l);return i&&!l.closest("[hidden]")&&String(l.firstChild.textContent).trim().endsWith("*")&&!String(i.value).trim()})||!!(nt&&!nt.value.trim())||!!(cl&&!$("input:checked",cl));
  bs.forEach(x=>{x.disabled=off})}
["input","change"].forEach(t=>document.addEventListener(t,e=>{const c=e.target.dataset&&e.target.dataset.chg;if(t==="input"&&(c==="stwcq"||c==="stwcq2"))CHG[c](e.target);if(e.target.closest(".st-form"))wizGate();else if(e.target.closest("#modal"))setTimeout(winGate,0)}));
const wv=id=>{const e=$("#"+id);return e?e.value:undefined};
function readStep(){const w=S.w;
  if(w.step===0){if(w.mode==="new")w.customer_name=wv("sw_name")??w.customer_name;["ba","bc","bs","bz"].forEach(k=>{const v=wv("sw_"+k);if(v!==undefined)w[{ba:"bill_address",bc:"bill_city",bs:"bill_state",bz:"bill_zip"}[k]]=v});
    w.phones=w.phones.map((p,i)=>({number:wv("sw_ph"+i)??p.number,type:wv("sw_pt"+i)??p.type}));if(wv("sw_em")!==undefined)w.email=wv("sw_em");w.customer_type=wv("sw_ct")||w.customer_type}
  if(w.step===1){w.warehouse=wv("sw_wh");const st=wv("sw_st");if(st&&st!==w.storage_type){w.storage_type=st;if(w.rate_id&&!w.rate_edit)applyPreset(w,w.rate_id)}w.date_in=wv("sw_di");w.est_date_out=wv("sw_do");w.volume=wv("sw_v");w.weight=wv("sw_w");w.pads=wv("sw_p")}
  if(w.step===5){w.storage_method=wv("sw_sm");w.storage_rate=wv("sw_sr");w.valuation_method=wv("sw_vm");if(wv("sw_vr")!==undefined)w.valuation_rate=wv("sw_vr")}
  if(w.step===6){w.handling_method=wv("sw_hm");if(wv("sw_hr")!==undefined)w.handling_rate=wv("sw_hr");if(wv("sw_hu")!==undefined)w.handling_units=wv("sw_hu")}
  if(w.step===7){if(wv("sw_card")!==undefined)w.card_on_file=wv("sw_card");if(wv("sw_bd")!==undefined)w.bill_day=wv("sw_bd");const c=id=>{const e=$("#"+id);return e?e.checked:null};if(c("sw_auto")!==null)w.auto=c("sw_auto");if(c("sw_mail")!==null)w.mail_inv=c("sw_mail")}}
function check(st){const w=S.w;if(st===undefined)st=w.step;const none=v=>v===""||v==null;
  if(st===0){if(w.mode==="existing"&&!w.cust)return"Search and pick the customer, or switch to New Customer.";if(w.mode==="new"&&!String(w.customer_name).trim())return"Enter the customer's name."}
  if(st===1){if(!w.warehouse)return"Pick a warehouse.";if(!w.date_in)return"Enter the move in date.";if(none(w.volume)||none(w.weight))return"Enter the total volume and weight.";if(none(w.pads))return"Enter the moving pads used, or 0.";if(w.est_date_out&&w.est_date_out<w.date_in)return"Move out can't be before move in."}
  if(st===5){if(none(w.storage_rate))return"Enter the storage rate.";if(w.valuation_method&&none(w.valuation_rate))return"Enter the valuation rate, or choose None."}
  if(st===6&&w.handling_method&&none(w.handling_rate))return"Enter the warehouse handling rate, or choose None.";
  return null}
/* every step up to the one being opened is checked again, so a cleared field is never skipped */
function checkTo(i){for(let k=0;k<i;k++){const e=check(k);if(e){S.w.step=k;renderWiz();toast(e,true);return false}}return true}
ACT.stwnext=()=>{readStep();const e=check();if(e){toast(e,true);return}S.w.step++;S.w.max=Math.max(S.w.max,S.w.step);renderWiz()};
ACT.stwback=()=>{readStep();S.w.step--;renderWiz()};
ACT.stwstep=el=>{readStep();const i=+el.dataset.i;if(i>S.w.max)return;if(i>S.w.step&&!checkTo(i))return;S.w.step=i;renderWiz()};
ACT.stwcancel=async()=>{if(!await ask("Cancel this new storage account?","<p>What you filled in is not kept.</p>","Yes, Cancel","Keep Editing"))return;S.w=null;S.page=S.from||"dash";route()};
CHG.stwmode=el=>{readStep();S.w.mode=el.value;renderWiz()};
/* searches while typing, not only after leaving the box */
CHG.stwcq=async(el,e)=>{if(e&&e.type==="change")return;clearTimeout(CHG.stwcq.t);CHG.stwcq.t=setTimeout(async()=>{const q=el.value.trim();const box=$("#sw_cres");if(!box)return;if(q.length<2){box.innerHTML="";return}
  try{const r=await stc("search_customers",{q});S.cres=r;box.innerHTML=`<div class="st-res">${r.map((c,i)=>`<button data-act="stwpick" data-i="${i}"><b>${esc(c.name||"")}</b> <span class="mut sml">${esc(c.phone||"")} · ${esc(c.email||"")} · last job ${esc(c.quote_number)}</span></button>`).join("")||'<p class="mut" style="padding:10px">No customers found. Switch to New Customer to add one.</p>'}</div>`}catch(e){fail(e)}},300)};
ACT.stwpick=async el=>{readStep();const c=S.cres[+el.dataset.i];const w=S.w;w.cust=c;w.customer_name=c.name;if(c.phone)w.phones=[{number:c.phone,type:"Mobile"}];if(c.email)w.email=c.email;
  if(c.address&&!w.bill_address){const m=String(c.address).match(/^(.*?),\s*([^,]+),\s*([A-Za-z .]+?)\s+(\d{5})/);if(m){w.bill_address=m[1];w.bill_city=m[2];w.bill_state=m[3];w.bill_zip=m[4]}else{w.bill_address=c.address;w.bill_city=c.city||"";w.bill_zip=c.zip||""}}
  renderWiz()};
ACT.stwclearcust=()=>{readStep();S.w.cust=null;S.w.job=null;renderWiz()};
ACT.stwclearjob=()=>{readStep();S.w.job=null;renderWiz()};
ACT.stwjobs=async()=>{readStep();const w=S.w;if(!w.cust){toast("Pick the customer first",true);const q=$("#sw_cq");if(q)q.focus();return}try{const r=await stc("search_jobs",{phone:w.cust.phone||"",email:w.cust.email||"",q:w.cust.phone||w.cust.email?"":w.cust.name});S.jres=r;
  $("#sw_jobs").innerHTML=`<div class="st-res">${r.map((j,i)=>`<button data-act="stwpickjob" data-i="${i}"><b>${esc(j.quote_number)}</b> <span class="mut sml">${esc(j.service_type||"")} · ${dt(j.service_date)} · ${esc(j.status)}${num(j.volume)?" · "+num(j.volume)+" cu ft":""}</span></button>`).join("")||'<p class="mut" style="padding:10px">No jobs for this customer.</p>'}</div>`}catch(e){fail(e)}};
ACT.stwpickjob=async el=>{readStep();const j=S.jres[+el.dataset.i];S.w.job=j;const w=S.w;if(num(j.volume)){w.volume=num(j.volume);w.weight=Math.round(num(j.volume)*7)}if(j.service_date)w.date_in=String(j.service_date).slice(0,10);
  try{const o=(await api("opp",{id:j.id})).opp;if(S.w===w&&w.job===j){if(num(o.weight))w.weight=Math.round(num(o.weight));await fromEstimate(w,o)}}catch(e){fail(e)}renderWiz()};
ACT.stwaddph=()=>{readStep();S.w.phones.push({number:"",type:"Mobile"});renderWiz()};
ACT.stwcont=async()=>{try{const d=await uic("containers",{view:"empty"}).catch(e=>{if(!noFn(e))throw e;return stc("containers",{view:"empty"})});const have=new Set(S.w.containers.map(c=>c.id));S.empty=d.rows.filter(c=>!have.has(c.id)&&(!c.warehouse||!S.w.warehouse||c.warehouse===S.w.warehouse));
  formWin(`<h2>Add Container</h2><div style="display:flex;gap:8px;margin:8px 0"><select id="swc_by" style="width:130px;flex:none"><option>Number</option><option>Location</option></select><input type="search" id="swc_q" placeholder="Number" data-chg="stwcq2"></div>
  <label class="chk"><input type="checkbox" checked disabled> Search only empty containers</label><div class="st-res" id="swc_list" style="margin-top:8px">${S.empty.map(c=>`<label class="chk" style="padding:6px 10px;border-bottom:1px solid var(--line)"><input type="checkbox" value="${c.id}"> <b>${esc(c.number)}</b> <span class="mut sml">${esc([c.ctype,c.zone,c.location].filter(Boolean).join(" · "))}</span></label>`).join("")||'<p class="mut" style="padding:10px">No containers found. Add containers on the Containers tab first.</p>'}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stwcontadd">Add</button></div>`)}catch(e){fail(e)}};
CHG.stwcq2=el=>{const q=el.value.toLowerCase(),by=$("#swc_by").value;$$("#swc_list label").forEach((l,i)=>{const c=S.empty[i];l.style.display=((by==="Location"?c.location:c.number)||"").toLowerCase().includes(q)?"":"none"})};
ACT.stwcontadd=()=>{const ids=$$("#swc_list input:checked").map(i=>i.value);S.w.containers.push(...S.empty.filter(c=>ids.includes(c.id)));closeModal();renderWiz()};
ACT.stwcontdel=el=>{S.w.containers.splice(+el.dataset.i,1);renderWiz()};
ACT.stwov=async()=>{await cfg();formWin(`<h2>Add Oversized Item</h2><div class="grid" style="margin-top:8px;grid-template-columns:1fr">
  <label>Select Item<select id="sov_s" data-chg="stwovs"><option>Custom</option>${CF.oversized.filter(o=>o.name!=="Custom").map(o=>`<option value="${esc(o.name)}" data-fee="${num(o.monthlyFee)}">${esc(o.name)}${num(o.monthlyFee)?" ("+money(o.monthlyFee)+")":""}</option>`).join("")}</select></label><div id="sov_nb">${fld("Name *","sov_n","")}</div>
  <label>Zone<select id="sov_z"><option value="">Zone</option>${opts(zonesFor(S.w.warehouse),"",false)}</select></label>${fld("Monthly Fee *","sov_f",0,"number")}${fld("Quantity *","sov_q",1,"number")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn" data-act="stwovsave" data-more="1">Save and Add Another</button><button class="btn pri" data-act="stwovsave">Add</button></div>`)};
CHG.stwovs=el=>{const c=el.value==="Custom";$("#sov_nb").hidden=!c;$("#sov_f").value=c?0:el.selectedOptions[0].dataset.fee||0};
ACT.stwovsave=el=>{const nm=$("#sov_s").value==="Custom"?$("#sov_n").value.trim():$("#sov_s").value;if(!nm){toast("Enter the item name",true);return}
  S.w.oversized.push({item:nm,zone:$("#sov_z").value,fee:num($("#sov_f").value),qty:num($("#sov_q").value)||1});
  if(el.dataset.more){$("#sov_n").value="";$("#sov_f").value=0;$("#sov_q").value=1;winGate();toast("Added")}else{closeModal();renderWiz()}};
ACT.stwovdel=el=>{S.w.oversized.splice(+el.dataset.i,1);renderWiz()};
ACT.stwlot=()=>formWin(`<h2>Add Lot Number</h2><div class="grid" style="margin-top:8px;grid-template-columns:1fr">${fld("Number *","swl_n","")}<label>Color<select id="swl_c"><option value="">Color</option>${opts(LIST("lot_colors"),"",false)}</select></label>${fld("From *","swl_f","")}${fld("To *","swl_t","")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stwlotsave">Add</button></div>`);
ACT.stwlotsave=()=>{const n=$("#swl_n").value.trim();if(!n||!$("#swl_f").value||!$("#swl_t").value){toast("Fill in number, from and to",true);return}S.w.lots.push({number:n,color:$("#swl_c").value,from:$("#swl_f").value,to:$("#swl_t").value});closeModal();renderWiz()};
ACT.stwlotdel=el=>{S.w.lots.splice(+el.dataset.i,1);renderWiz()};
CHG.stwcalc=()=>{S.w.rate_edit=true;readStep();renderWiz()};
CHG.stwcol=el=>{readStep();S.w.collect=el.value;renderWiz()};
const PM={ByCWT:"By CWT",ByContainer:"By Container",ByFlatRate:"By Flat Rate",ByCubicFoot:"By Cubic Foot",ByHour:"By Hour"};
function applyPreset(w,id){const r=(BIG().rate_presets||[]).find(x=>x.id===id);w.rate_id=id||"";if(!r)return;const perm=/perm/i.test(w.storage_type||""),pre=perm?"permanent":"sit";
  const m=PM[r[pre+"DefaultMethod"]]||"By Flat Rate";w.storage_method=m;
  w.storage_rate=m==="By CWT"?num(r[pre+"PerHundredWeightFirstDayAmount"]):m==="By Cubic Foot"?num(r[pre+"PerCubicFoot"]):num(r[pre+"PerContainer"]);
  const vm=r.storageValuationDefaultMethod?PM[r.storageValuationDefaultMethod]||"By Flat Rate":"";w.valuation_method=vm;
  w.valuation_rate=vm==="By Cubic Foot"?num(r.storageValuationPerCubicFoot):vm==="By CWT"?num(r.storageValuationPerHundredWeightAmount):0;/* Settings has no flat valuation price: that box is per CWT */
  const hm=r.warehouseDefaultMethod?PM[r.warehouseDefaultMethod]||"By CWT":"";w.handling_method=hm;
  w.handling_rate=hm==="By Container"?num(r.warehouseHandlingPerContainer):hm==="By Hour"?num(r.warehouseHandlingPerHour):hm==="By Cubic Foot"?num(r.warehouseHandlingPerCubicFoot):num(r.warehouseHandlingPerHundredWeightAmount)}
CHG.stwpreset=el=>{readStep();applyPreset(S.w,el.value);S.w.rate_edit=false;renderWiz();toast(el.value?"Rates filled from the storage rate. Check them before continuing.":"")};
ACT.stwcharge=el=>{const rec=el.dataset.kind==="recurring";
  formWin(`<h2>${rec?"Add Recurring Charge":"Add One Time Charge"}</h2><div class="grid" style="margin-top:8px;grid-template-columns:1fr"><label>Charge Type *<select id="swch_t">${opts(rec?LIST("recurring_types"):LIST("one_time_types"),"",true)}</select></label>
  ${fld("Custom name","swch_n","","text","",'placeholder="Only for Custom"')}${fld("Units *","swch_u",1,"number")}${fld("Per Unit Amount *","swch_p","","number")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stwchargesave" data-kind="${el.dataset.kind}">Add</button></div>`)};
ACT.stwchargesave=el=>{const t=$("#swch_t").value==="Custom"?$("#swch_n").value.trim():$("#swch_t").value;if(!t||$("#swch_p").value===""){toast("Pick a charge type and amount",true);return}
  (el.dataset.kind==="recurring"?S.w.recurring:S.w.one_time).push({item:t,units:num($("#swch_u").value)||1,price:num($("#swch_p").value)});closeModal();renderWiz()};
ACT.stwchargedel=el=>{const i=+el.dataset.i;if(i<0)return;(el.dataset.kind==="recurring"?S.w.recurring:S.w.one_time).splice(i,1);renderWiz()};
CHG.stwdisc=el=>{readStep();const k=el.value;if(!k)return;if(k==="Credit"){renderWiz();formWin(`<h2>Add Credit</h2><div class="grid" style="margin-top:8px;grid-template-columns:1fr">${fld("Amount *","swcr_a","","number")}</div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stwcredgo">Add</button></div>`);return}if(!S.w.discounts.some(x=>x.kind===k))S.w.discounts.push({kind:k});renderWiz()};
ACT.stwcredgo=()=>{const a=num($("#swcr_a").value);if(!(a>0)){toast("Enter an amount",true);return}S.w.discounts.push({kind:"Credit",amount:a});closeModal();renderWiz()};
ACT.stwdiscdel=el=>{readStep();S.w.discounts.splice(+el.dataset.i,1);renderWiz()};
ACT.stwpay=el=>{readStep();S.w.pay=S.w.pay===el.dataset.p?"":el.dataset.p;renderWiz()};
CHG.stwbill=el=>{readStep();if(el.name==="sw_bill")S.w.bill_choice=el.value;renderWiz()};
CHG.stwpp=el=>{readStep();const w=S.w;w.prepay=el.value;if(w.prepay==="Pre-Pay"&&!w.collect&&w.pay)w.collect="now";renderWiz()};
ACT.stwcreate=()=>{readStep();const w=S.w;if(!checkTo(7))return;if(!w.prepay){toast("Pick pre-pay or post-pay",true);return}
  if(w.prepay==="Pre-Pay"){if(!w.collect){toast("Pick Collect Now or Send Invoice",true);return}if(w.collect==="send"&&!/@/.test(w.email||"")){toast("Send Invoice needs an email address (step 1)",true);return}}if(w.card_on_file&&/\d{8,}/.test(w.card_on_file.replace(/[\s-]/g,""))){toast("Only the card brand and last 4 digits, please",true);return}
  const t=wizTotals(w);const b=t.b;const when=w.prepay==="Pre-Pay"?iso(new Date()):iso(b.fb);const next=new Date(b.fb.getFullYear(),b.fb.getMonth()+(w.prepay==="Pre-Pay"?0:1),b.fb.getDate());
  modal(`<h2>Create account?</h2><p style="margin-top:10px">An invoice for <b>${money(t.total)}</b> will be created on <b>${sdate(when)}</b>. Subsequent invoices will be created for <b>${money(t.monthly)} (plus any taxes and credit card fees, and less any remaining discounts)</b> every month beginning on <b>${sdate(iso(next))}</b>.</p>${w.prepay==="Pre-Pay"&&w.collect==="send"&&t.total>0?`<p>The invoice will be emailed to <b>${esc(w.email)}</b> now.</p>`:""}
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stwcreatego">Yes, proceed</button></div>`)};
ACT.stwcreatego=async el=>{const w=S.w;el.disabled=true;
  const p={customer_name:w.mode==="existing"&&w.cust?w.cust.name:w.customer_name,customer_type:w.customer_type,phones:w.phones.filter(x=>String(x.number).trim()),email:w.email,
    bill_address:w.bill_address,bill_city:w.bill_city,bill_state:w.bill_state,bill_zip:w.bill_zip,opp_id:w.job?w.job.id:"",job_no:w.job?String(w.job.quote_number):"",
    warehouse:w.warehouse,storage_type:w.storage_type,date_in:w.date_in,est_date_out:w.est_date_out,volume:w.volume,weight:w.weight,pads:w.pads,
    storage_method:w.storage_method,storage_rate:w.storage_rate,valuation_method:w.valuation_method,valuation_rate:w.valuation_rate,
    handling_method:w.handling_method,handling_rate:w.handling_rate,handling_units:w.handling_units,recurring:w.recurring,one_time:w.one_time,discounts:w.discounts,
    bill_day:billInfo(w).day,bill_mode:billInfo(w).mode,prepay:w.prepay,card_on_file:"",auto_collect:!!w.pay&&w.auto,lots:w.lots,oversized:w.oversized,container_ids:w.containers.map(c=>c.id),auto_send:w.mail_inv};
  const wantCard=!!w.pay,collect=w.prepay==="Pre-Pay"?w.collect:"";
  try{const r=await stc("create",p);closeModal();toast("Storage account "+r.acct_no+" created");S.w=null;S.from="accounts";S.page="acct";S.acctTab="details";S.acct=r.id;S.open={info:true,rates:true,util:false,lots:false};
    await renderAcct();
    const due=r.invoice&&num(r.invoice.balance)>0?r.invoice:null;
    if(collect==="send"&&due){await stc("invoice_send",{id:due.id});toast("Invoice "+(due.inv_no||"")+" emailed")}
    if(collect==="now"&&due&&!wantCard)ACT.stpaymodal({dataset:{id:r.id,inv:due.id,amt:due.balance,kind:"Payment"}});
    if(wantCard){const inv=due&&collect!=="send"?due.id:null;const l=await stc("card_link",{id:r.id,invoice_id:inv});S.lastCard=null;cardModal(l,inv)}
  }catch(e){el.disabled=false;fail(e)}};

/* ---------- show the customer's storage on the lead / job page ---------- */
if(typeof showOpp==="function"&&!window.__stHooked){window.__stHooked=true;const orig=showOpp;
  showOpp=function(b,tab){const r=orig.apply(this,arguments);const id=b&&b.opp&&b.opp.id;if(id&&S.saving&&S.pend){const pn=S.pend;S.pend=null;linkOutb(pn,b.opp)}
    if(id)stc("for_opp",{id}).then(d=>{if(!ST.oppId||ST.oppId!==id)return;const v=$("#view");if(!v||$("#st_oppbar"))return;
      const rows=d.rows||[];const st=b.opp.service_type||"";if(!rows.length&&!/storage/i.test(st)&&!d.flagged)return;
      const bar=document.createElement("div");bar.id="st_oppbar";bar.className="banner";bar.style.cssText="display:flex;align-items:center;gap:10px;flex-wrap:wrap;border-left-color:var(--accent)";
      bar.innerHTML=`${ic("box")}<b>Storage</b>${rows.map(a=>`<a href="#" data-act="stacct" data-id="${a.id}">${esc(a.acct_no)}</a> ${pill(a.status)} <span class="mut sml">${money(a.monthly_total)}/mo${num(a.balance)?" · balance "+money(a.balance):""}</span>`).join(" · ")||'<span class="mut sml">This customer has no storage account yet.</span>'}<span class="sp" style="flex:1"></span><button class="btn sm" data-act="stfromjob" data-id="${id}">${ic("plus")}Create storage account</button>`;
      v.insertBefore(bar,v.firstChild)}).catch(()=>{});
    return r}}

/* ---------- Inventory with photos, customer storage page link, release requests ---------- */
async function inv(action,p={}){setBusy(1);try{
  if(MODE==="mcp"){const u=new TextEncoder().encode(JSON.stringify(p));let bin="";for(let i=0;i<u.length;i+=0x8000)bin+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
    const res=await mcp.callTool("Supabase","execute_sql",{project_id:CFG.project,query:"select public.crm_storage_inv('"+action.replace(/[^a-z_]/g,"")+"', convert_from(decode('"+btoa(bin)+"','base64'),'UTF8')::jsonb) as r"},{cache:false});
    const rows=extractRows(res);if(!rows||!rows.length)throw new Error("Unexpected reply from the database.");return rows[0].r}
  return await restCall("crm_storage_inv",{action,p},true)}finally{setBusy(-1)}}
const CONDS=["Good","Scratched","Dented","Chipped","Torn","Stained","Broken","Other"];
const DMG=["Scratched","Dented","Chipped","Torn","Stained","Broken","Bent","Loose","Marred","Missing part","Rubbed","Water damage","Other"], DLOC=["Front","Back","Left side","Right side","Top","Bottom","Corner","Edge","Leg","Inside","Drawer","Door"];
const PACKT=["Packed by owner","Packed by company","Crated","Wrapped","Not packed"];
const ROOMS=()=>{const r=BOOT.settings&&BOOT.settings.rooms;return Array.isArray(r)?r:String(r||"Bedroom\nDining Room\nKids Room\nKitchen\nLiving Room\nOffice\nOutdoor\nOther").split("\n").filter(Boolean)};
const portalUrl=tok=>MODE==="rest"?location.origin+location.pathname+"?s="+tok:"";
const sfetch=(path,opt)=>fetch(CFG.url+"/storage/v1/"+path,{...opt,headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,...(opt&&opt.headers||{})}});
async function signPaths(paths){if(!paths.length||MODE!=="rest")return {};try{const r=await sfetch("object/sign/crm-files",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600,paths})});
  const j=await r.json();const m={};(j||[]).forEach(x=>{if(x.signedURL)m[x.path]=CFG.url+"/storage/v1"+x.signedURL});return m}catch(_){return {}}}
async function loadStThumbs(){const im=$$("img[data-stthumb]").filter(i=>!i.getAttribute("src"));if(!im.length)return;const C=S.sgn||(S.sgn={}),need=[...new Set(im.map(i=>i.dataset.stthumb))].filter(p=>!C[p]||Date.now()-C[p].t>3e6);
  if(need.length){const m=await signPaths(need);Object.keys(m).forEach(p=>{C[p]={u:m[p],t:Date.now()}})}im.forEach(i=>{const c=C[i.dataset.stthumb];if(c)i.src=c.u})}
/* Smart Moving's words and colours for items and requests (the database keeps its own names) */
const ITS={"In storage":["In Storage","in"],"Release requested":["Requested","rq"],"Scheduled":["Scheduled","sc"],"In transit":["In Transit","tr"],"Released":["Released","out"]};
const itPill=s=>{const x=ITS[s]||[s,"sc"];return `<span class="stg-pill it-${x[1]}">${esc(x[0])}</span>`};
const RLS={New:["Awaiting Review","it-rq"],Scheduled:["Scheduled","it-sc"],"Moved to Opp":["Moved to Opp","it-tr"],Completed:["Completed","it-out"],Cancelled:["Cancelled","Void"]};
const rlPill=s=>{const x=RLS[s]||[s,"it-sc"];return `<span class="stg-pill ${x[1]}">${esc(x[0])}</span>`};
const relOpen=r=>["New","Scheduled","Moved to Opp"].includes(r.status);
const relType=r=>/pick/i.test(r.delivery||"")?"Pickup":"Delivery";
const IVF=()=>({q:"",dam:false,st:"",room:"",cont:"",only:false,x:"",y:"",z:"",zone:"",from:"",to:"",lot:"",pack:"",type:"",asg:""});
const plural=(n,w)=>n+" "+w+(n===1?"":"s");

const _renderAcct=renderAcct;
renderAcct=async function(){await cfg();await _renderAcct();if(S.acctTab==="inventory")await renderInv();if(S.acctTab==="files")await renderFiles()};

/* the items after the search and the filters */
function ivList(){const d=S.inv2,f=S.iv,q=f.q.trim().toLowerCase(),C=Object.fromEntries((S.cur.containers||[]).map(c=>[c.id,c]));
  return d.items.filter(i=>{const c=C[i.container_id]||{};
    return (!q||[i.name,i.description,i.container,i.location,i.item_no,i.lot_no].join(" ").toLowerCase().includes(q))&&(!f.dam||(i.damages||[]).length||(i.condition&&i.condition!=="Good"))&&(!f.st||i.status===f.st)&&(!f.room||(i.room||"")===f.room)&&(!f.cont||(i.container||"")===f.cont)
    &&(!f.only||S.selIt.has(i.id))&&["x","y","z"].every(k=>!f[k]||String(c[k]||"").toLowerCase()===f[k].toLowerCase())&&(!f.zone||(i.zone||c.zone||"")===f.zone)&&(!f.from||String(i.entered_on||i.created_at||"").slice(0,10)>=f.from)&&(!f.to||String(i.entered_on||i.created_at||"").slice(0,10)<=f.to)
    &&(!f.lot||String(i.lot_no||i.tag||"").toLowerCase().includes(f.lot.toLowerCase()))&&(!f.pack||(i.packing_type||"")===f.pack)&&(!f.type||(f.type==="oversized")===!!i.oversized)&&(!f.asg||(f.asg==="yes")===!!(i.container_id||i.container))})}
const advN=()=>["x","y","z","zone","from","to","lot","pack","type","asg"].filter(k=>S.iv[k]).length;
const tagBadges=i=>{const T=[...new Set([...(i.tags||[]),...(i.tag?[i.tag]:[])])],D=n=>{const t=((CF&&CF.tags)||[]).find(x=>x.name===n);return t&&t.description?`title="${esc(t.description)}"`:""};
  return T.length||i.oversized?`<div class="stg-tags">${i.oversized?`<span class="stg-tag ov" title="${esc(i.oversized.name||"")} ${money(i.oversized.fee)} a month">Oversized</span>`:""}${T.slice(0,3).map(n=>`<span class="stg-tag" ${D(n)}>${esc(n)}</span>`).join("")}${T.length>3?`<span class="stg-tag" title="${esc(T.slice(3).join(", "))}">+${T.length-3} more</span>`:""}</div>`:""};
function ivRows(){const L=ivList();return L.map(i=>`<tr class="row" data-act="stitopen" data-id="${i.id}"><td><input type="checkbox" data-chg="stitsel" data-act="stnoop" data-id="${i.id}" aria-label="Select ${esc(i.name)}" ${S.selIt.has(i.id)?"checked":""}></td><td>${i.item_no}</td>
      <td>${(i.photos||[]).length?`<img class="stg-th" data-stthumb="${esc(i.photos[0].path)}" alt="${plural(i.photos.length,"photo")}">`:`<span class="stg-th stg-th0">${ic("box")}</span>`}</td>
      <td style="white-space:normal;min-width:160px"><b>${esc(i.name)}</b>${(i.damages||[]).length?` <span class="stg-dmg" title="${esc(i.damages.map(d=>(d.types||[]).join(", ")).join("; "))}">Damaged</span>`:""}${i.condition&&i.condition!=="Good"||i.condition_notes?`<div class="mut sml">${esc([i.condition!=="Good"?i.condition:"",i.condition_notes].filter(Boolean).join(": "))}</div>`:""}${tagBadges(i)}</td>
      <td>${esc(i.room||"")}</td><td class="r">${num(i.qty)}</td><td style="white-space:normal">${esc([i.container,i.location,i.zone].filter(Boolean).join(" · "))||'<span class="mut">--</span>'}</td>
      <td>${itPill(i.status)}${i.released_at?`<div class="mut sml">${dts(i.released_at)}</div>`:""}</td><td class="r">${kb("stitkb",{id:i.id},"Choices for "+i.name)}</td></tr>`).join("")||`<tr><td colspan="9" class="mut">${S.inv2.items.length?"No items match your filters. Try choosing a different filter or changing your search.":`No items yet. Press Add Item${S.inv2.job_inventory?", or Import Items to bring in the inventory of a job":""}. Open an item to add photos from a phone.`}</td></tr>`}
function ivBar(){const n=S.selIt.size,t=S.inv2.items.length;if(!n)return "";const open=cur().status!=="Closed";
  return `<b>${n} of ${t} selected</b><label class="chk"><input type="checkbox" data-chg="stivonly" ${S.iv.only?"checked":""}> Show selected only</label><span class="sp" style="flex:1"></span>${open?`<button class="btn pri sm" data-act="stoutb">Create Opportunity</button>`:""}<button class="btn sm" data-act="stitbulk">Actions ▾</button><button class="btn sm link" data-act="stitclear">Clear</button>`}
function ivDraw(){const b=$("#iv_tb"),r=$("#iv_bar");if(!b||!r)return;b.innerHTML=ivRows();r.innerHTML=ivBar();r.hidden=!S.selIt.size;const L=ivList(),all=$("#iv_all");if(all)all.checked=!!L.length&&L.every(i=>S.selIt.has(i.id));const c=$("#iv_cnt");if(c)c.textContent=L.length===S.inv2.items.length?"":"Showing "+L.length+" of "+S.inv2.items.length;const a=$("#iv_adv");if(a)a.textContent="Advanced Filters"+(advN()?" ("+advN()+")":"");loadStThumbs()}

async function renderInv(){const box=$("#st_invbox");if(!box)return;const a=cur();const d=await inv("items",{id:a.id});S.inv2=d;if(!S.selIt||S.selAcct!==a.id){S.selIt=new Set();S.selAcct=a.id;S.iv=IVF()}
  const its=d.items;S.selIt=new Set([...S.selIt].filter(id=>its.some(i=>i.id===id)));
  const cnt=s=>its.filter(i=>s.includes(i.status)).reduce((t,i)=>t+num(i.qty),0),url=portalUrl(d.portal_token),f=S.iv,code=CF&&CF.portal_code,open=a.status!=="Closed";
  const uniq=k=>[...new Set(its.map(i=>i[k]).filter(Boolean))].sort(),fs=(k,first,L)=>`<select class="cj-f" data-chg="stivf" data-f="${k}" aria-label="${first}"><option value="">${first}</option>${L.map(o=>{const v=Array.isArray(o)?o:[o,o];return `<option value="${esc(v[0])}" ${f[k]===v[0]?"selected":""}>${esc(v[1])}</option>`}).join("")}</select>`;
  box.innerHTML=`
  <div class="st-sec"><div class="hd">Customer's storage page<span class="sp"></span>${url?`<button class="btn sm" data-act="stpcopy" data-url="${esc(url)}">Copy link</button><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">Open</a>${a.email?`<button class="btn sm" data-act="stpmail" data-url="${esc(url)}">${ic("mail")}Email to customer</button>`:""}`:'<span class="mut sml">Open the CRM from its web address to get the link</span>'}</div>
    <div class="bd mut sml">A private page for this customer: their items with photos, invoices, card payment, and a form to ask for items back. ${code===undefined?"Keep the link private.":code?"The customer gets a security code by email or text before the page opens.":"No password needed; anyone with the link can open it."}</div></div>
  <div class="st-sec"><div class="hd">Inventory<span class="mut sml" style="font-weight:400">${plural(its.reduce((t,i)=>t+num(i.qty),0),"piece")} · ${cnt(["In storage"])} in storage · ${cnt(["Release requested","Scheduled","In transit"])} going out · ${cnt(["Released"])} released</span><span class="sp"></span>
      ${d.job_inventory&&open?`<button class="btn sm" data-act="stitimport">Import Items</button>`:""}<button class="btn sm" data-act="stitprint">${ic("doc")}Print</button>${open?`<button class="btn pri sm" data-act="stitem">${ic("plus")}Add Item</button>`:""}</div>
    ${its.length?`<div class="filters stg-ivf"><input type="search" placeholder="Search" value="${esc(f.q)}" data-chg="stivf" data-stlive="stivf" data-f="q" aria-label="Search items">${fs("st","All Statuses",Object.keys(ITS).map(k=>[k,ITS[k][0]]))}${fs("room","All Rooms",uniq("room"))}${fs("cont","All Containers",uniq("container"))}<label class="chk"><input type="checkbox" data-chg="stivf" data-f="dam" ${f.dam?"checked":""}> Show only damaged</label><button class="btn sm" id="iv_adv" data-act="stivadv">Advanced Filters</button><span class="mut sml" id="iv_cnt"></span></div>`:""}
    <div class="bd stg-bar" id="iv_bar" hidden></div>
    <div class="tw" style="border:0;box-shadow:none"><table class="tight"><thead><tr><th style="width:28px"><input type="checkbox" id="iv_all" data-chg="stitall" aria-label="Select all"></th><th>#</th><th>Photo</th><th>Item</th><th>Room</th><th class="r">Qty</th><th>Container / Location</th><th>Status</th><th style="width:36px"></th></tr></thead><tbody id="iv_tb"></tbody></table></div></div>
  <div class="st-sec"><div class="hd">Release Requests</div><div class="tw" style="border:0;box-shadow:none"><table class="tight stg-rel"><thead><tr><th>Request</th><th>Type</th><th>Source</th><th>Status</th><th class="r"># of Items</th><th>Requested Date</th><th>Destination</th><th>Notes</th><th style="width:36px"></th></tr></thead><tbody>${d.releases.map(relRow).join("")||'<tr><td colspan="9" class="mut">No release requests yet</td></tr>'}</tbody></table></div></div>`;
  ivDraw()}
const relIts=r=>r.all_items&&!(r.item_ids||[]).length?S.inv2.items:(r.item_ids||[]).map(id=>S.inv2.items.find(i=>i.id===id)||{id,name:"Item removed from the inventory",gone:1});
function relRow(r){const o=r.opp;return `<tr><td><b>${esc(r.no||"")}</b><div class="mut sml">${dts(iso(new Date(r.created_at)))}</div></td><td>${relType(r)}</td><td>${r.source==="Portal"?"Customer":esc(r.source||"Office")}</td>
  <td>${rlPill(r.status)}${o?`<div class="sml">Job <a href="#" data-act="stjob" data-id="${o.id}">${esc(o.quote)}</a></div>`:r.job_no?`<div class="sml">Job ${esc(r.job_no)}</div>`:""}${r.scheduled_date&&r.status!=="Cancelled"?`<div class="mut sml">For ${dts(r.scheduled_date)}</div>`:""}${r.status==="Cancelled"&&r.cancelled_by?`<div class="mut sml">by ${esc(r.cancelled_by)}</div>`:""}</td>
  <td class="r"><a href="#" data-act="strelitems" data-id="${r.id}">${relIts(r).length}</a></td><td>${r.wanted_date?dts(r.wanted_date):"--"}</td><td style="white-space:normal;min-width:120px">${relType(r)==="Pickup"?"Customer pickup":esc(r.address||"--")}</td>
  <td style="white-space:normal;min-width:110px">${[r.contact_phone?esc(fph(r.contact_phone)):"",r.notes?esc(r.notes):"",r.staff_note?`<span class="mut">Office: ${esc(r.staff_note)}</span>`:""].filter(Boolean).join("<br>")||"--"}</td><td class="r nw">${r.status==="New"?`<button class="btn sm" data-act="stoutb" data-rel="${r.id}" title="Create the outbound job for this request">+ Opportunity</button>`:""}${relOpen(r)?kb("strelkb",{id:r.id},"Choices for request "+r.no):""}</td></tr>`}
ACT.stnoop=(el,e)=>e.stopPropagation();
document.addEventListener("input",e=>{const el=e.target.closest&&e.target.closest("[data-stlive]");if(el&&CHG[el.dataset.stlive])CHG[el.dataset.stlive](el,e)});
CHG.stivf=el=>{S.iv[el.dataset.f]=el.type==="checkbox"?el.checked:el.value;ivDraw()};
CHG.stivonly=el=>{S.iv.only=el.checked;ivDraw()};
CHG.stitsel=el=>{el.checked?S.selIt.add(el.dataset.id):S.selIt.delete(el.dataset.id);if(!S.selIt.size)S.iv.only=false;ivDraw()};
CHG.stitall=el=>{ivList().forEach(i=>el.checked?S.selIt.add(i.id):S.selIt.delete(i.id));if(!S.selIt.size)S.iv.only=false;ivDraw()};
ACT.stitclear=()=>{S.selIt=new Set();S.iv.only=false;ivDraw()};
ACT.stivadv=()=>{const f=S.iv,cs=S.cur.containers||[],o=k=>[...new Set(cs.map(c=>c[k]).filter(Boolean))];
  panel("Advanced Filters",`<div class="stg-g3">${["x","y","z"].map(k=>pf(LBL(k),"va_"+k,f[k],{list:o(k),blank:"Any"})).join("")}</div>${pf("Zone","va_zone",f.zone,{list:[...new Set([...(CF?CF.zones.map(z=>z.name):[]),...S.inv2.items.map(i=>i.zone)].filter(Boolean))],blank:"Any"})}
  <div class="stg-g2">${pf("Date Entered Storage from","va_from",f.from,{t:"date"})}${pf("to","va_to",f.to,{t:"date"})}</div>${pf("Lot Number","va_lot",f.lot)}${pf("Packing Type","va_pack",f.pack,{list:[...new Set([...PACKT,...S.inv2.items.map(i=>i.packing_type)].filter(Boolean))],blank:"Any"})}
  <label class="sx-f"><span>Item Type</span><select id="va_type">${[["","Any"],["oversized","Oversized"],["regular","Not oversized"]].map(x=>`<option value="${x[0]}" ${f.type===x[0]?"selected":""}>${x[1]}</option>`).join("")}</select></label><label class="sx-f"><span>Assigned to a container</span><select id="va_asg">${[["","Any"],["yes","Yes"],["no","No"]].map(x=>`<option value="${x[0]}" ${f.asg===x[0]?"selected":""}>${x[1]}</option>`).join("")}</select></label>`,
  `<button class="btn" data-act="stivadvgo" data-clear="1">Clear</button><button class="btn pri" data-act="stivadvgo">Apply</button>`)};
ACT.stivadvgo=el=>{["x","y","z","zone","from","to","lot","pack","type","asg"].forEach(k=>{S.iv[k]=el.dataset.clear?"":$("#va_"+k).value.trim()});closeP();ivDraw()};
ACT.stpcopy=async el=>{try{await navigator.clipboard.writeText(el.dataset.url);toast("Link copied")}catch(_){prompt("Copy this link",el.dataset.url)}};
ACT.stpmail=async el=>{if(!await ask("Email the storage page link?",`<p>It goes to <b>${esc(cur().email)}</b>.</p>`,"Send"))return;try{await inv("portal_email",{id:cur().id,url:el.dataset.url});toast("Sent to the customer")}catch(e){fail(e)}};

/* ---------- actions on one item or on the ticked items ---------- */
const itOf=id=>S.inv2.items.find(x=>x.id===id);
const itAct=(label,op,id,bad)=>[label,"stitop",id?{op,id}:{op},bad];
ACT.stitkb=(el,e)=>{e.stopPropagation();const i=itOf(el.dataset.id);if(!i)return;const inS=i.status==="In storage",out=i.status==="Released";
  kmenu(el,[["View Details","stitopen",{id:i.id}],out?null:["Edit","stitem",{id:i.id}],out?null:[i.notes?"Edit note":"Add note","stitnote",{id:i.id}],inS?["Add Damage","stdmg",{id:i.id}]:null,out?null:itAct("Add to Container","cont",i.id),i.container_id||i.container?itAct("Remove from Container","uncont",i.id):null,out?null:itAct("Add Tags","tags",i.id),
    out?null:i.oversized?itAct("Unmark as Oversized","unover",i.id):itAct("Mark as Oversized","over",i.id),inS&&cur().status!=="Closed"?itAct("Request release","rel",i.id):null,out||i.status==="Release requested"?itAct("Mark in storage","in",i.id):null,out?null:itAct("Mark released","out",i.id),inS?itAct("Remove from Inventory","remove",i.id,1):null])};
ACT.stitbulk=el=>kmenu(el,[itAct("Add to Container","cont"),itAct("Remove from Container","uncont"),itAct("Mark as Oversized","over"),itAct("Unmark as Oversized","unover"),itAct("Add Tags","tags"),itAct("Clear All Tags","untag"),cur().status!=="Closed"?itAct("Request release","rel"):null,itAct("Mark released","out"),itAct("Mark in storage","in"),itAct("Remove from Inventory","remove",null,1)]);
async function bulk(op,p,msg){try{await inv("items_bulk",{id:cur().id,item_ids:S.opIds,op,...p});closeP();toast(msg);S.selIt=new Set();S.iv.only=false;await renderAcct();return true}catch(e){fail(e)}}
ACT.stitop=async el=>{const op=el.dataset.op,ids=S.opIds=el.dataset.id?[el.dataset.id]:[...S.selIt],n=ids.length,L=ids.map(itOf).filter(Boolean),what=n===1?esc(L[0].name):plural(n,"item");if(!n)return;
  if(op==="uncont"){if(await ask("Remove from Container?",`<p>${what} will no longer be in a container. The container stays on the account.</p>`,"Remove from Container"))bulk("container_clear",{},"Removed from the container");return}
  if(op==="unover"){const fee=L.reduce((t,i)=>t+(i.oversized?num(i.oversized.fee)*num(i.qty):0),0);if(await ask("Unmark as Oversized?",`<p>${what}: the oversized charge${fee?" of "+money(fee)+" a month":""} comes off the account.</p>`,"Unmark"))bulk("unoversize",{},"Oversized mark removed");return}
  if(op==="untag"){if(await ask("Clear All Tags?",`<p>All tags come off ${what}.</p>`,"Clear All Tags"))bulk("tags_clear",{},"Tags cleared");return}
  if(op==="remove"){if(await ask("Remove from Inventory?",`<p>${what} will be removed from this account for good, together with ${n===1?"its":"their"} notes, damages and photos.</p><p class="mut sml">Use Mark released when an item left the warehouse.</p>`,"Remove from Inventory","Cancel",1))bulk("remove",{},n===1?"Item removed":n+" items removed");return}
  if(op==="out"||op==="in"){if(op==="out"&&!await ask("Mark released?",`<p>${what} left the warehouse. ${n===1?"It comes":"They come"} out of the container, and any oversized charge for ${n===1?"it":"them"} stops.</p>`,"Mark released"))return;
    try{await inv("items_status",{id:cur().id,item_ids:ids,status:op==="out"?"Released":"In storage"});S.selIt=new Set();S.iv.only=false;toast("Saved");renderAcct()}catch(e){fail(e)}return}
  if(op==="tags"){await cfg(true);const T=CF.tags.map(t=>t.name);panel("Add Tags",`<p class="mut">${what}</p>${CF.tags.map(t=>`<label class="chk stg-ck"><input type="checkbox" class="stg_t" value="${esc(t.name)}"> <span>${esc(t.name)}${t.description?`<br><span class="mut sml">${esc(t.description)}</span>`:""}</span></label>`).join("")||'<p>No tags yet. Add them in Settings › Storage › Inventory Tags.</p>'}`,`${cancelBtn}${T.length?'<button class="btn pri" data-act="stitopgo" data-op="tags">Add Tags</button>':""}`);return}
  if(op==="over"){await cfg(true);const O=CF.oversized;panel("Mark as Oversized",`<p class="mut">${what}</p><label class="sx-f"><span>Oversized Item Type *</span><select id="ov_t" data-chg="stovt"><option value="">Select</option>${O.map(o=>`<option value="${esc(o.name)}" data-fee="${num(o.monthlyFee)}">${esc(o.name)}${num(o.monthlyFee)?" ("+money(o.monthlyFee)+")":""}</option>`).join("")}<option value="*">New type</option></select></label><div id="ov_nw" hidden>${pf("Name *","ov_n","")}</div>${pf("Monthly Fee *","ov_f","",{t:"number"})}${pf("Zone","ov_z",(L[0]||{}).zone||"",{list:zonesFor(cur().warehouse),blank:zonesFor(cur().warehouse).length?"Select a zone":"No zones added yet"})}<p class="mut sml">The fee is for each piece and is added to the monthly charges of this account.</p>`,`${cancelBtn}<button class="btn pri" data-act="stitopgo" data-op="over">Mark as Oversized</button>`);return}
  if(op==="cont"){contPick("Add to Container",`<p class="mut">${what}</p>`,"stitopgo","cont");return}
  if(op==="rel"){relPanel(ids);return}};
CHG.stovt=el=>{const o=el.selectedOptions[0];$("#ov_nw").hidden=el.value!=="*";if(el.value&&el.value!=="*")$("#ov_f").value=o.dataset.fee||0};
ACT.stitopgo=async el=>{const op=el.dataset.op;
  if(op==="tags"){const t=$$(".stg_t").filter(c=>c.checked).map(c=>c.value);if(!t.length)return toast("Choose at least one tag",true);el.disabled=true;if(!await bulk("tags_add",{tags:t},"Tags added"))el.disabled=false;return}
  if(op==="over"){const v=$("#ov_t").value,nm=v==="*"?$("#ov_n").value.trim():v,fee=$("#ov_f").value;if(!nm)return toast("Choose the oversized item type",true);if(fee==="")return toast("Monthly Fee is required",true);el.disabled=true;if(!await bulk("oversize",{name:nm,fee:num(fee),zone:$("#ov_z").value},"Marked as oversized"))el.disabled=false;return}
  if(op==="cont"){const r=$('#stg_panel input[name=cpk]:checked');if(!r)return toast("Choose a container",true);const c=(S.cpk||[]).find(x=>x.id===r.value);if(!await contCost(c))return;el.disabled=true;if(!await bulk("container_set",{container_id:c.id},"Put in container "+c.number))el.disabled=false}};
/* containers of this account plus the empty ones of its warehouse */
async function acctConts(){const d=await uic("containers",{view:"all"}),a=cur();return d.rows.filter(c=>c.account_id===a.id||!c.account_id&&(!c.warehouse||!a.warehouse||c.warehouse===a.warehouse)).sort((x,y)=>(y.account_id?1:0)-(x.account_id?1:0))}
const cpkRows=L=>L.map(c=>`<label class="chk stg-ck"><input type="radio" name="cpk" value="${c.id}"> <span><b>${esc(c.number)}</b> <span class="mut sml">${esc(stLoc(c))}${c.account_id?" · on this account":" · empty"}</span></span></label>`).join("")||'<p class="mut">No containers found. Add containers on the Containers tab first.</p>';
async function contPick(title,top,act,op){try{S.cpk=await acctConts();panel(title,`${top}<label class="sx-f"><span>Search containers</span><input type="search" data-stlive="stcpk" placeholder="Number or location"></label><div id="cpk_l">${cpkRows(S.cpk)}</div>`,`${cancelBtn}<button class="btn pri" data-act="${act}" data-op="${op}">Add</button>`)}catch(e){fail(e)}}
CHG.stcpk=el=>{const q=el.value.trim().toLowerCase();$("#cpk_l").innerHTML=cpkRows(S.cpk.filter(c=>(c.number+" "+stLoc(c)).toLowerCase().includes(q)))};
/* one more container on an account that pays by container costs more each month: say so first */
async function contCost(c){const a=cur();if(!c||c.account_id===a.id)return true;let add=0;if(a.storage_method==="By Container")add+=num(a.storage_rate);
  return add?ask("Add this container?",`<p>This account is billed by container. Container ${esc(c.number)} adds <b>${money(add)}</b> a month.</p>`,"Add Container"):true}

/* ---------- item window: Details, Photos, Activity Log ---------- */
ACT.stitopen=(el,e)=>{if(e&&e.target.closest&&e.target.closest("input"))return;itemPanel(el.dataset.id,el.dataset.t)};
function itemPanel(id,tab){const i=itOf(id);if(!i)return closeP();tab=S.ipTab=tab||"details";const c=(S.cur.containers||[]).find(x=>x.id===i.container_id)||{},out=i.status==="Released",inS=i.status==="In storage";
  const v=(k,x)=>`<div><span>${k}</span><b>${x===""||x==null?"--":x}</b></div>`;let body;
  if(tab==="photos")body=`<label class="btn" style="cursor:pointer">${ic("plus")}Add Photos<input type="file" accept="image/*" multiple hidden data-chg="stphotoup" data-id="${i.id}"></label><div class="stg-ph">${(i.photos||[]).map((p,k)=>`<figure><img data-stthumb="${esc(p.path)}" alt="Photo ${k+1}" data-act="stphotos" data-id="${i.id}"><figcaption class="mut sml">${dtt(p.at)} ${esc(p.by||"")} · <a href="#" data-act="stphotodel" data-id="${i.id}" data-k="${k}">Remove</a></figcaption></figure>`).join("")||'<p class="mut">No photos yet.</p>'}</div>`;
  else if(tab==="log")body=[...(i.log||[])].reverse().map(x=>`<div class="stg-log"><div class="mut sml">${dtt(x.at)} · ${esc(x.by||"")}</div>${esc(x.text)}</div>`).join("")||`<p class="mut">Nothing yet.</p>`;
  else body=`<div style="margin-bottom:10px">${itPill(i.status)}${i.released_at?` <span class="mut sml">${dt(i.released_at)}</span>`:""}</div>${tagBadges(i)}<div class="stg-kv">${v("Item Number",i.item_no)}${v("Lot Number",esc(i.lot_no||""))}${v("Room",esc(i.room||""))}${v("Quantity",num(i.qty))}${v("Volume",num(i.cuft)?num(i.cuft)+" cu ft":"")}${v("Weight",num(i.weight)?num(i.weight)+" lbs":"")}${v("Packing Type",esc(i.packing_type||""))}${v("Entered Storage",dt(i.entered_on||String(i.created_at||"").slice(0,10)))}
      ${v("Container",esc(i.container||""))}${v("Zone",esc(i.zone||c.zone||""))}${c.id?["x","y","z"].map(k=>v(esc(LBL(k)),esc(c[k]||""))).join(""):v("Location",esc(i.location||""))}${v("Condition",esc([i.condition,i.condition_notes].filter(Boolean).join(": ")))}${i.oversized?v("Oversized",esc(i.oversized.name)+" · "+money(i.oversized.fee)+"/mo"):""}</div>
    ${i.description?`<h4>Description</h4><p>${esc(i.description)}</p>`:""}${i.notes?`<h4>Notes</h4><p style="white-space:pre-wrap">${esc(i.notes)}</p>`:""}
    <h4 style="display:flex">Damages<span style="flex:1"></span>${inS?`<a href="#" data-act="stdmg" data-id="${i.id}">Add Damage</a>`:""}</h4>${(i.damages||[]).map(d=>`<div class="stg-log"><b>${esc((d.types||[]).join(", "))}</b>${(d.locations||[]).length?` <span class="mut">${esc(d.locations.join(", "))}</span>`:""}${d.text?`<div>${esc(d.text)}</div>`:""}<div class="mut sml">${dtt(d.at)} · ${esc(d.by||"")}${inS?` · <a href="#" data-act="stdmg" data-id="${i.id}" data-d="${esc(d.id)}">Edit</a> · <a href="#" data-act="stdmgdel" data-id="${i.id}" data-d="${esc(d.id)}">Delete</a>`:""}</div></div>`).join("")||'<p class="mut">No damages.</p>'}`;
  panel(`#${i.item_no} ${i.name}`,body,`<button class="btn" data-act="stgx">Close</button>${out?"":`<button class="btn pri" data-act="stitem" data-id="${i.id}">Edit</button>`}`,`<div class="stg-tabs" role="tablist">${[["details","Details"],["photos",`Photos (${(i.photos||[]).length})`],["log","Activity Log"]].map(t=>`<button role="tab" class="${t[0]===tab?"on":""}" data-act="stitopen" data-id="${i.id}" data-t="${t[0]}">${t[1]}</button>`).join("")}</div>`);loadStThumbs()}
const reItem=async(id,tab)=>{await renderInv();if(id&&itOf(id))itemPanel(id,tab)};
/* add or edit an item */
ACT.stitem=async el=>{const i=el.dataset.id&&itOf(el.dataset.id)||{},last=i.id?{}:S.lastIt||{};if(i.status==="Released")return itemPanel(i.id);
  try{await cfg();S.cpk=await acctConts()}catch(e){if(!noFn(e))return fail(e);S.cpk=null}
  const cid=i.container_id||last.container_id||"",L=S.cpk||[],T=[...new Set([...CF.tags.map(t=>t.name),...(i.tags||[])])],free=!S.cpk||i.container&&!i.container_id;
  panel(i.id?"Edit Item #"+i.item_no:"Add Item",`${pf("Item *","si_n",i.name||"",{x:'placeholder="e.g. Sofa (3 seater)"'})}<div class="stg-g2">${pf("Room","si_r",i.room||last.room||"",{x:'list="si_rl"'})}<datalist id="si_rl">${ROOMS().map(r=>`<option>${esc(r)}</option>`).join("")}</datalist>${pf("Quantity","si_q",i.qty||1,{t:"number"})}
    ${pf("Volume (cu ft)","si_cf",i.cuft??"",{t:"number"})}${pf("Weight (lbs)","si_w",i.weight??"",{t:"number"})}</div>${pf("Description","si_d",i.description||"")}
    <div class="stg-g2">${pf("Condition","si_c",i.condition||"Good",{list:CONDS})}${pf("Condition notes","si_cn",i.condition_notes||"",{x:'placeholder="e.g. scratch on left side"'})}${pf("Packing Type","si_pk",i.packing_type||last.packing_type||"",{list:PACKT,blank:"Select"})}${pf("Lot Number","si_lot",i.lot_no||last.lot_no||"")}</div>
    ${S.cpk?`<label class="sx-f"><span>Container</span><select id="si_ct" data-chg="stsict"><option value="">Not in a container</option>${L.map(c=>`<option value="${c.id}" ${c.id===cid?"selected":""}>${esc(c.number)} · ${esc(stLoc(c)||c.ctype||"")}${c.account_id?"":" (empty)"}</option>`).join("")}</select></label>`:""}
    <div id="si_free" ${cid&&!free?"hidden":""}><div class="stg-g2">${free?pf("Container (typed by hand)","si_cx",i.container||""):""}${pf("Location in warehouse","si_l",i.location||"")}${pf("Zone","si_z",i.zone||last.zone||"",{list:zonesFor(cur().warehouse),blank:"Select a zone"})}</div></div>
    ${T.length?`<div class="sx-f"><span>Tags</span></div><div class="stg-tgl">${T.map(t=>`<label class="chk"><input type="checkbox" class="si_tg" value="${esc(t)}" ${(i.tags||[]).includes(t)?"checked":""}> ${esc(t)}</label>`).join("")}</div>`:""}${i.tag?pf("Tag typed by hand","si_t",i.tag):""}
    ${pf("Notes (the customer sees these)","si_nt",i.notes||"",{area:3,x:'maxlength="500" placeholder="The customer sees this note on their storage page"'})}`,`${cancelBtn}${i.id?"":'<button class="btn" data-act="stitsave" data-more="1">Save and Add Another</button>'}<button class="btn pri" data-act="stitsave" data-id="${i.id||""}">${i.id?"Save":"Add Item"}</button>`)};
CHG.stsict=el=>{$("#si_free").hidden=!!el.value};
ACT.stitsave=async el=>{const g=id=>{const e=$("#"+id);return e?e.value.trim():undefined},cid=g("si_ct"),p={id:cur().id,item_id:el.dataset.id||null,name:g("si_n"),room:g("si_r"),qty:g("si_q"),cuft:g("si_cf"),weight:g("si_w"),description:g("si_d"),condition:g("si_c"),condition_notes:g("si_cn"),packing_type:g("si_pk"),lot_no:g("si_lot"),notes:g("si_nt"),tags:$$(".si_tg").filter(c=>c.checked).map(c=>c.value)};
  if(!p.name)return toast("Item is required",true);if(cid!==undefined)p.container_id=cid;if(!cid){p.container=g("si_cx")||"";p.location=g("si_l")||"";p.zone=g("si_z")||""}if(g("si_t")!==undefined)p.tag=g("si_t");
  const c=(S.cpk||[]).find(x=>x.id===cid);if(c&&!await contCost(c))return;
  el.disabled=true;try{const r=await inv("item_save",p);S.lastIt={room:p.room,container_id:cid||"",zone:p.zone,packing_type:p.packing_type,lot_no:p.lot_no};toast("Saved");const joined=c&&!c.account_id;
    if(el.dataset.more){joined?await renderAcct():await renderInv();ACT.stitem({dataset:{}})}else{closeP();if(joined)await renderAcct();else await renderInv();if(p.item_id)itemPanel(r.item_id||p.item_id)}}catch(e){el.disabled=false;fail(e)}};
ACT.stitnote=el=>{const i=itOf(el.dataset.id);panel(i.notes?"Edit note":"Add note",`<p class="mut">${esc(i.name)}</p>${pf("Note","sn_t",i.notes||"",{area:6,x:'maxlength="500"'})}<p class="mut sml">Up to 500 characters. The customer sees this note on their storage page.</p>`,`${cancelBtn}${i.notes?`<button class="btn" data-act="stitnotego" data-id="${i.id}" data-rm="1">Remove note</button>`:""}<button class="btn pri" data-act="stitnotego" data-id="${i.id}">Save</button>`)};
ACT.stitnotego=async el=>{const i=itOf(el.dataset.id);el.disabled=true;try{await inv("item_save",{id:cur().id,item_id:i.id,name:i.name,room:i.room,qty:i.qty,cuft:i.cuft,condition:i.condition,condition_notes:i.condition_notes,container:i.container,location:i.location,notes:el.dataset.rm?"":$("#sn_t").value.trim()});closeP();toast("Saved");renderInv()}catch(e){el.disabled=false;fail(e)}};
ACT.stdmg=el=>{const i=itOf(el.dataset.id),d=(i.damages||[]).find(x=>x.id===el.dataset.d)||{},ck=(c,L,on)=>`<div class="stg-tgl">${[...new Set([...L,...(on||[])])].map(t=>`<label class="chk"><input type="checkbox" class="${c}" value="${esc(t)}" ${(on||[]).includes(t)?"checked":""}> ${esc(t)}</label>`).join("")}</div>`;
  panel(d.id?"Edit Damage":"Add Damage",`<p class="mut">#${i.item_no} ${esc(i.name)}</p><div class="sx-f"><span>Damage Type *</span></div>${ck("dg_t",DMG,d.types)}<div class="sx-f"><span>Location</span></div>${ck("dg_l",DLOC,d.locations)}${pf("Description","dg_x",d.text||"",{area:4,x:'maxlength="500"'})}`,`${cancelBtn}<button class="btn pri" data-act="stdmggo" data-id="${i.id}" data-d="${esc(d.id||"")}">Save</button>`)};
ACT.stdmggo=async el=>{const g=c=>$$("."+c).filter(x=>x.checked).map(x=>x.value),types=g("dg_t");if(!types.length)return toast("Choose at least one damage type",true);el.disabled=true;try{await inv("damage_save",{item_id:el.dataset.id,damage_id:el.dataset.d||null,types,locations:g("dg_l"),text:$("#dg_x").value.trim()});toast("Damage saved");await reItem(el.dataset.id)}catch(e){el.disabled=false;fail(e)}};
ACT.stdmgdel=async el=>{if(!await ask("Delete this damage?","<p>This cannot be undone.</p>","Delete","Cancel",1))return;try{await inv("damage_delete",{item_id:el.dataset.id,damage_id:el.dataset.d});await reItem(el.dataset.id)}catch(e){fail(e)}};
async function shrink(file){try{const bmp=await createImageBitmap(file,{imageOrientation:"from-image"});const k=Math.min(1,1600/Math.max(bmp.width,bmp.height));const c=document.createElement("canvas");c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);
  c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);return await new Promise(r=>c.toBlob(b=>r(b||file),"image/jpeg",0.82))}catch(_){return file}}
CHG.stphotoup=async el=>{const files=[...el.files].filter(f=>/^image\//.test(f.type));if(!files.length)return;if(MODE!=="rest")return toast("Open the CRM from its web address to add photos",true);
  const a=cur(),it=itOf(el.dataset.id),added=[];toast("Uploading "+files.length+" photo"+(files.length>1?"s":"")+"…");
  try{await inv("items",{id:a.id});setBusy(1);let k=0;
    for(const f of files){const blob=await shrink(f),path="storage/"+a.acct_no+"/"+it.item_no+"-"+Date.now()+"-"+(k++)+".jpg";
      const r=await sfetch("object/crm-files/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{"Content-Type":"image/jpeg"},body:blob});
      if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error("Upload failed: "+(j.message||r.status))}
      added.push({path,name:f.name,at:new Date().toISOString(),by:(BOOT.me||{}).name||""})}
    setBusy(-1);await inv("item_photos",{item_id:it.id,photos:[...(it.photos||[]),...added]});toast(added.length+" photo"+(added.length>1?"s":"")+" added");reItem(it.id,"photos")
  }catch(e){setBusy(-1);if(added.length){try{await inv("item_photos",{item_id:it.id,photos:[...(it.photos||[]),...added]})}catch(_){}}fail(e);reItem(it.id,"photos").catch(()=>{})}};
ACT.stphotos=async el=>{const it=itOf(el.dataset.id);if(!it)return;const m=await signPaths((it.photos||[]).map(p=>p.path));closeP();
  modal(`<h2>#${it.item_no} ${esc(it.name)}</h2><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin-top:10px;max-height:70vh;overflow:auto">${(it.photos||[]).map((p,k)=>`<figure style="margin:0"><a href="${esc(m[p.path]||"#")}" target="_blank" rel="noopener"><img src="${esc(m[p.path]||"")}" alt="Photo ${k+1}" style="width:100%;border-radius:8px;background:var(--panel2)"></a><figcaption class="mut sml">${dtt(p.at)} ${esc(p.by||"")}</figcaption></figure>`).join("")}</div>
  <div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`,true)};
ACT.stphotodel=async el=>{if(!await ask("Remove this photo?","<p>The photo comes off this item.</p>","Remove","Cancel",1))return;const it=itOf(el.dataset.id);const ph=[...(it.photos||[])];ph.splice(+el.dataset.k,1);try{await inv("item_photos",{item_id:it.id,photos:ph});reItem(it.id,"photos")}catch(e){fail(e)}};
/* Import Items: pick a job of this customer, then all or some of its items; what came in before is skipped */
ACT.stitimport=async()=>{try{const d=await inv("import_list",{id:cur().id});S.imp=d.jobs||[];if(!S.imp.length)return toast("No job of this customer has an inventory",true);S.impJob=0;impDraw()}catch(e){if(!noFn(e)&&!/unknown inventory/i.test(e.message||""))return fail(e);toast("This needs the storage update in the database first",true)}};
function impDraw(){const J=S.imp[S.impJob],left=J.items.filter(i=>!i.imported);
  panel("Import Items",`<label class="sx-f"><span>Opportunity</span><select data-chg="stimpjob">${S.imp.map((j,k)=>`<option value="${k}" ${k===S.impJob?"selected":""}>${esc(j.quote_number)} · ${esc(j.service_type||"")} · ${dt(j.service_date)}${j.items.every(i=>i.imported)?" (fully imported)":""}</option>`).join("")}</select></label>
  ${left.length?`<label class="chk stg-ck"><input type="radio" name="imp_m" value="all" data-chg="stimpm" checked> Import all inventory items (${left.length})</label><label class="chk stg-ck"><input type="radio" name="imp_m" value="some" data-chg="stimpm"> Select specific items to import</label>`:'<p>Every item of this job is on the account already.</p>'}
  <div id="imp_l" ${left.length?"hidden":""}>${J.items.map(i=>`<label class="chk stg-ck"><input type="checkbox" class="imp_k" value="${esc(i.key)}" ${i.imported?"disabled":""}> <span>${esc(i.name)} <span class="mut sml">${esc(i.room||"")} · Qty ${num(i.qty)}${num(i.cuft)?" · "+num(i.cuft)+" cu ft":""}</span>${i.imported?' <span class="stg-tag">Already imported</span>':""}</span></label>`).join("")}</div><p class="mut sml">These are the items on the job's inventory list. Check that each one is really in the warehouse.</p>`,`${cancelBtn}${left.length?'<button class="btn pri" data-act="stimpgo">Import Items</button>':""}`)}
CHG.stimpjob=el=>{S.impJob=+el.value;impDraw()};CHG.stimpm=el=>{$("#imp_l").hidden=el.value!=="some"};
ACT.stimpgo=async el=>{const J=S.imp[S.impJob],some=$('#stg_panel input[name=imp_m]:checked').value==="some",keys=some?$$(".imp_k").filter(c=>c.checked).map(c=>c.value):J.items.filter(i=>!i.imported).map(i=>i.key);if(!keys.length)return toast("Choose at least one item",true);
  el.disabled=true;try{const r=await inv("items_import",{id:cur().id,opp_id:J.id,keys});closeP();toast(plural(r.added??keys.length,"item")+" imported");renderInv()}catch(e){el.disabled=false;fail(e)}};

/* ---------- release requests ---------- */
function relPanel(ids){const a=cur(),bad=ids.map(itOf).filter(i=>i&&i.status!=="In storage");if(bad.length)return toast("These items are already released or on another request: "+bad.map(i=>i.name).join(", "),true);S.relIds=ids;
  panel("Release request",`<p class="mut">${plural(ids.length,"item")} selected.</p><label class="sx-f"><span>Type</span><select id="sr_h"><option value="Deliver">Delivery</option><option value="Pick up at warehouse">Pickup</option></select></label>${pf("Requested Date","sr_d","",{t:"date"})}${pf("Destination","sr_a",[a.bill_address,a.bill_city,a.bill_state,a.bill_zip].filter(Boolean).join(", "))}${pf("Notes","sr_n","",{area:3})}`,`${cancelBtn}<button class="btn pri" data-act="stitrelsave">Create request</button>`)}
ACT.stitrelsave=async el=>{el.disabled=true;try{const r=await inv("release_add",{id:cur().id,item_ids:S.relIds,wanted_date:$("#sr_d").value,delivery:$("#sr_h").value,address:$("#sr_h").value==="Deliver"?$("#sr_a").value:"",notes:$("#sr_n").value});S.selIt=new Set();S.iv.only=false;closeP();toast("Release request "+(r.no||"")+" created");renderAcct()}catch(e){el.disabled=false;fail(e)}};
const relBy=id=>S.inv2.releases.find(x=>x.id===id);
ACT.strelkb=(el,e)=>{const r=relBy(el.dataset.id);if(!r)return;kmenu(el,[["View items","strelitems",{id:r.id}],r.status==="New"?["Create Opportunity","stoutb",{rel:r.id}]:null,[r.status==="New"?"Schedule":"Change date or job","strelsched",{id:r.id}],["Mark completed","streldone",{id:r.id}],["Cancel request","strelcancel",{id:r.id},1]])};
ACT.strelitems=el=>{const r=relBy(el.dataset.id),L=relIts(r);panel("Request "+(r.no||""),`<div style="margin-bottom:10px">${rlPill(r.status)}</div>${L.map(i=>`<div class="stg-log"><b>${esc(i.name)}</b>${i.gone?"":` <span class="mut sml">#${i.item_no} · Qty ${num(i.qty)}${i.container?" · "+esc(i.container):""}</span> ${itPill(i.status)}`}</div>`).join("")}`,'<button class="btn" data-act="stgx">Close</button>')};
ACT.strelsched=el=>{const r=relBy(el.dataset.id);panel("Schedule request "+(r.no||""),`${pf("Date *","rs_d",r.scheduled_date||r.wanted_date||"",{t:"date"})}${pf("Outbound job #","rs_j",r.job_no||"")}${pf("Office note","rs_n",r.staff_note||"",{area:3})}`,`${cancelBtn}<button class="btn pri" data-act="strelschedsave" data-id="${r.id}">Save</button>`)};
ACT.strelschedsave=async el=>{if(!$("#rs_d").value)return toast("Pick a date",true);const r=relBy(el.dataset.id);el.disabled=true;try{await inv("release_save",{release_id:r.id,status:r.status==="Moved to Opp"?"Moved to Opp":"Scheduled",scheduled_date:$("#rs_d").value,job_no:$("#rs_j").value.trim(),staff_note:$("#rs_n").value});closeP();toast("Scheduled");renderAcct()}catch(e){el.disabled=false;fail(e)}};
ACT.streldone=async el=>{const r=relBy(el.dataset.id);if(!await ask("Mark this request completed?",`<p>${plural(relIts(r).length,"item")} change to Released. They come out of their containers, and their oversized charges stop.</p>`,"Mark completed"))return;try{await inv("release_save",{release_id:r.id,status:"Completed"});toast("Completed");renderAcct()}catch(e){fail(e)}};
ACT.strelcancel=async el=>{const r=relBy(el.dataset.id),o=r.opp;if(!await ask("Cancel this request?",`<p>Request ${esc(r.no||"")} will be cancelled and its items go back to In Storage.</p>${o?`<p class="st-warn">Job ${esc(o.quote)} stays open. Close it on the job page if it is not needed.</p>`:""}`,"Yes, Cancel Request","No, Keep Request",1))return;try{await inv("release_save",{release_id:r.id,status:"Cancelled"});toast("Request cancelled");renderAcct()}catch(e){fail(e)}};

/* ---------- Create Opportunity: the CRM's own New Opportunity window, filled in; a person checks and saves it ---------- */
ACT.stoutb=async el=>{const rel=el.dataset.rel?relBy(el.dataset.rel):null,ids=rel?(rel.item_ids||[]):[...S.selIt];
  if(!rel){const bad=ids.map(itOf).filter(i=>i&&i.status!=="In storage");if(bad.length)return toast("These items are already released or on another request: "+bad.map(i=>i.name).join(", "),true)}
  let od=[];try{od=(await uic("next_contact",{id:cur().id})).overdue||[]}catch(e){if(!noFn(e))return fail(e)}
  if(od.length&&!await ask("Overdue Invoices",`<p>This customer has overdue invoices:</p>${od.map(i=>`<div>${esc(i.inv_no)} · due ${dt(i.due)} · <b>${money(i.balance)}</b></div>`).join("")}<p style="margin-top:10px">Do you want to continue?</p>`,"Confirm"))return;
  S.outb={rel:rel?rel.id:null,ids};const ty=rel?relType(rel):"Delivery";
  modal(`<h2>Create Outbound Opportunity</h2><p class="mut" style="margin-top:6px">${rel?"Request "+esc(rel.no||"")+" · ":""}${plural(rel?relIts(rel).length:ids.length,"item")}</p>${["Delivery","Pickup"].map(t=>`<label class="chk stg-ck"><input type="radio" name="ob_t" value="${t}" ${t===ty?"checked":""}> <span><b>${t}</b><br><span class="mut sml">${t==="Delivery"?"We bring the items to the customer.":"The customer picks the items up at the warehouse."}</span></span></label>`).join("")}
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stoutbgo">Continue</button></div>`)};
function hookWz(){if(hookWz.on||!ACT.wzsave||!ACT.sxnewopp)return;hookWz.on=1;const n=ACT.sxnewopp,s=ACT.wzsave;ACT.sxnewopp=function(){S.pend=null;return n.apply(this,arguments)};
  ACT.wzsave=async function(){S.saving=!!S.pend;try{return await s.apply(this,arguments)}finally{S.saving=false}}}
ACT.stoutbgo=async()=>{if(!window.crmNewOpp)return toast("Open the Sales page once, then try again",true);const o=S.outb,a=cur(),ty=$('#modal input[name=ob_t]:checked').value,rel=o.rel?relBy(o.rel):null;closeModal();await cfg();hookWz();
  const w=CF.warehouses.find(x=>x.name===a.warehouse)||CF.warehouses[0]||{},ad=typeof w.address==="object"&&w.address?w.address:{street:w.address||w.street||w.addressLine1},p1=(a.phones||[])[0]||{},v={name:a.customer_name||"",phone:p1.number||"",email:a.email||"",service:"Storage Out Bound"};
  if(p1.type)v.ptype=p1.type;if(rel&&(rel.scheduled_date||rel.wanted_date)){v.date=rel.scheduled_date||rel.wanted_date;v.tbd=false}const full=ad.fullAddress||ad.street||ad.addressLine1||"";
  if(full)Object.assign(v,ad.city||w.city?{o_custom:true,o_street:ad.street||ad.addressLine1||full,o_city:ad.city||w.city||"",o_state:ad.state||w.state||"",o_zip:ad.zip||ad.zipCode||ad.postalCode||w.zip||w.postalCode||""}:{o_addr:full});
  const to=rel?rel.address:[a.bill_address,a.bill_city,a.bill_state,a.bill_zip].filter(Boolean).join(", ");if(ty==="Delivery"&&to)v.d_addr=to;
  window.crmNewOpp(v);S.pend={acct:a.id,acct_no:a.acct_no,rel:o.rel,no:rel&&rel.no,ids:o.ids,delivery:ty==="Pickup"?"Pick up at warehouse":"Deliver",address:ty==="Delivery"?to:"",notes:rel&&rel.notes||"",names:(rel?relIts(rel):o.ids.map(itOf)).filter(Boolean).map(i=>`${num(i.qty)||1} x ${i.name}`)}};
/* the job was saved: put the request and the items on it */
async function linkOutb(P,opp){try{if(P.rel)await inv("release_save",{release_id:P.rel,opp_id:opp.id,...(opp.service_date?{scheduled_date:String(opp.service_date).slice(0,10)}:{})});
    else{const r=await inv("release_add",{id:P.acct,item_ids:P.ids,delivery:P.delivery,address:P.address,wanted_date:opp.service_date?String(opp.service_date).slice(0,10):"",opp_id:opp.id});P.no=r.no}
    S.selIt=new Set();toast(`Storage items are on this job${P.no?" (request "+P.no+")":""}`);
    try{await api("activity_add",{opp_id:opp.id,kind:"note",body:`Storage account ${P.acct_no}${P.no?", request "+P.no:""}. ${P.delivery==="Deliver"?"Delivery":"Pickup at the warehouse"}.\nItems: ${P.names.join(", ")}${P.notes?"\nCustomer's notes: "+P.notes:""}`});if(ST.oppId===opp.id)route()}catch(_){}
  }catch(e){toast("The job was saved, but its storage items were not linked: "+(e.message||e)+" Open the storage account and put the job number on the request.",true)}}
ACT.stitprint=()=>{const a=cur(),its=ivList();printWin("Inventory "+a.acct_no,`<h2>Elite Furniture Moving – storage inventory</h2><p><b>${esc(a.customer_name||"")}</b> · account ${esc(a.acct_no)} · printed ${esc(dt(today()))}</p><table><tr><th>#</th><th>Item</th><th>Room</th><th>Qty</th><th>Condition</th><th>Container / location</th><th>Lot</th><th>Status</th></tr>${its.map(i=>`<tr><td>${i.item_no}</td><td>${esc(i.name)}</td><td>${esc(i.room||"")}</td><td>${num(i.qty)}</td><td>${esc([i.condition,i.condition_notes,...(i.damages||[]).map(d=>(d.types||[]).join(", ")+((d.locations||[]).length?" ("+d.locations.join(", ")+")":""))].filter(Boolean).join(": "))}</td><td>${esc([i.container,i.location].filter(Boolean).join(" · "))}</td><td>${esc(i.lot_no||i.tag||"")}</td><td>${esc((ITS[i.status]||[i.status])[0])}</td></tr>`).join("")}</table><p style="margin-top:40px">Customer signature: ______________________ &nbsp; Date: __________</p>`)};

/* ---------- Files & Photos on the account itself ---------- */
async function renderFiles(){const d=S.cur,a=d.a,L=a.files||[],can="files" in a;const box=$("#st_files")||(()=>{const s=$$(".st-acct>div")[1];const o=s&&s.querySelector(".subtabs+.st-sec");if(!o)return null;const n=document.createElement("div");n.id="st_files";o.before(n);n.after(o);if(!d.opp)o.remove();return n})();if(!box)return;
  const img=f=>/^image\//.test(f.type||"")||/\.(jpe?g|png|webp|gif)$/i.test(f.name||"");
  box.innerHTML=!can?"":`<div class="st-sec"><div class="hd">Files &amp; Photos<span class="sp"></span><label class="btn pri sm" style="cursor:pointer;display:inline-flex;flex-direction:row;align-items:center;gap:6px;white-space:nowrap">${ic("plus")}Upload<input type="file" multiple hidden data-chg="stfileup"></label></div><div class="bd">${L.length?`<div class="stg-ph">${L.map(f=>`<figure>${img(f)?`<img data-stthumb="${esc(f.path)}" alt="${esc(f.name)}" data-act="stfileopen" data-path="${esc(f.path)}">`:`<button class="stg-file" data-act="stfileopen" data-path="${esc(f.path)}">${ic("doc")}</button>`}<figcaption class="sml"><a href="#" data-act="stfileopen" data-path="${esc(f.path)}">${esc(f.name)}</a><div class="mut">${dtt(f.at)} ${esc(f.by||"")} · <a href="#" data-act="stfiledel" data-path="${esc(f.path)}">Remove</a></div></figcaption></figure>`).join("")}</div>`:'<p class="mut">No files yet. Upload photos, signed papers or anything else for this account.</p>'}</div></div>`;loadStThumbs()}
CHG.stfileup=async el=>{const files=[...el.files];if(!files.length)return;if(MODE!=="rest")return toast("Open the CRM from its web address to add files",true);const big=files.find(f=>f.size>20*1048576);if(big)return toast(big.name+" is too large (20 MB is the most)",true);const a=cur();let n=0;toast("Uploading "+plural(files.length,"file")+"…");
  try{await uic("next_contact",{id:a.id})/* renews the sign-in */;for(const f of files){const im=/^image\/(jpeg|png|webp|heic|heif)/.test(f.type),b=im?await shrink(f):f,ty=im&&b!==f?"image/jpeg":f.type||"application/octet-stream",nm=im&&b!==f?f.name.replace(/\.[^.]+$/,"")+".jpg":f.name,path="storage/"+a.acct_no+"/files/"+Date.now()+"-"+(n)+"-"+nm.replace(/[^A-Za-z0-9._-]+/g,"_").replace(/\.{2,}/g,".").slice(-80);
      const r=await sfetch("object/crm-files/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{"Content-Type":ty},body:b});if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error("Upload failed: "+(j.message||r.status))}
      await uic("file_add",{id:a.id,file:{path,name:nm,size:b.size||f.size,type:ty}});n++}toast(plural(n,"file")+" added")}catch(e){fail(e)}renderAcct().catch(fail)};
ACT.stfileopen=async el=>{const w=window.open("","_blank");const m=await signPaths([el.dataset.path]),u=m[el.dataset.path];if(!u){if(w)w.close();return toast("The file could not be opened",true)}if(w)w.location.href=u;else location.href=u};
ACT.stfiledel=async el=>{if(!await ask("Remove this file?","<p>It comes off this account.</p>","Remove","Cancel",1))return;try{await uic("file_remove",{id:cur().id,path:el.dataset.path});renderAcct()}catch(e){fail(e)}};
/* the Close window also says what happens to open release requests */
(function(){const c=ACT.stclose;ACT.stclose=async function(el,e){await c.call(this,el,e);try{const r=await uic("next_contact",{id:cur().id}),n=num(r.open_requests),h=$("#modal.open .mbox h2");if(n&&h&&/close/i.test(h.textContent)){const p=document.createElement("p");p.className="st-warn";p.id="st_clreq";p.textContent=`${plural(n,"open release request")} will be cancelled and ${n===1?"its":"their"} items go back to In Storage.`;const last=h.parentElement.lastElementChild;last.before(p)}}catch(_){}}})();

/* ---------- Export, storage settings, card refunds ---------- */
ACT.stprint=()=>print();
ACT.stexport=()=>{const t=$("#view table");if(!t){toast("Nothing to export",true);return}
  const rows=[...t.querySelectorAll("tr")].map(tr=>[...tr.children].map(c=>'"'+(c.querySelector(".sv-kb")&&!c.innerText.replace("⋮","").trim()?"":c.querySelector(".stg-ok")?c.querySelector(".stg-ok").title:c.innerText).replace(/\s+/g," ").trim().replace(/"/g,'""')+'"').join(","));
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["﻿"+rows.join("\r\n")],{type:"text/csv"}));a.download="storage-"+S.page+"-"+today()+".csv";document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)};
const HASMORE=()=>BIG().late_fee_days!==undefined;
const canRefund=p=>HASMORE()&&isAdm()&&MODE==="rest"&&p.kind==="Payment"&&p.status==="Successful"&&/pi_[A-Za-z0-9]+/.test(p.description||"")&&p.id;
const LISTS=[["warehouses","Warehouses"],["recurring_types","Monthly charge types"],["one_time_types","One-time charge types"],["discounts","Discounts"],["container_types","Container types"],["oversized_items","Oversized items"]];
async function renderStSettings(){if(BIG().rate_presets!==undefined){$("#view").innerHTML=head("Storage Settings")+tabs()+`<div class="st-sec" style="max-width:720px"><div class="hd">Storage settings are in one place</div><div class="bd"><p>Warehouses (with the late fee and grace period), storage rates, zones, container types, oversized items, discounts, inventory tags, the card fee, the customer emails and the security code are all under <b>Settings › Storage</b>.</p><p style="margin-top:10px"><button class="btn pri" data-act="stgoset">Open Settings › Storage</button></p></div></div>`;return}const b=BIG(),ta=(k,l)=>`<label>${l} <span class="mut sml">(one per line)</span><textarea id="ss_${k}" rows="4">${esc((b[k]||[]).join("\n"))}</textarea></label>`;
  $("#view").innerHTML=head("Storage Settings")+tabs()+`<div class="st-sec" style="max-width:820px"><div class="hd">Card payments</div><div class="bd"><div class="grid">${fld("Card fee % added to card payments","ss_fee",b.card_fee_pct??3,"number")}</div></div></div>
  ${HASMORE()?`<div class="st-sec" style="max-width:820px"><div class="hd">Late fees</div><div class="bd"><div class="grid">${fld("Late fee $ (0 = off)","ss_lf",b.late_fee??0,"number")}${fld("Plus % of the unpaid balance","ss_lfp",b.late_fee_pct??0,"number")}${fld("Days after the due date","ss_lfd",b.late_fee_days??5,"number")}</div><p class="mut sml" style="margin-top:8px">Added once to an unpaid invoice on active accounts, unless the account is set to Waive Late Fees.</p></div></div>
  <div class="st-sec" style="max-width:820px"><div class="hd">Emails to the customer</div><div class="bd"><label class="chk"><input type="checkbox" id="ss_rc" ${b.send_receipts!==false?"checked":""}> Email a receipt after every card payment</label><label class="chk" style="margin-top:6px"><input type="checkbox" id="ss_pc" ${b.portal_code?"checked":""}> Ask customers for an emailed security code before showing their storage page</label><label class="chk" style="margin-top:6px"><input type="checkbox" id="ss_dc" ${b.send_declined!==false?"checked":""}> Email the customer when the automatic monthly charge is declined, with a link to pay</label></div></div>`:""}
  <div class="st-sec" style="max-width:820px"><div class="hd">Lists used when creating accounts</div><div class="bd"><div class="grid">${LISTS.map(x=>ta(x[0],x[1])).join("")}</div></div></div>
  <button class="btn pri" data-act="stsetsave">Save settings</button>`}
ACT.stgoset=()=>{location.hash="settings";setTimeout(()=>{const b=document.createElement("a");b.dataset.r="storage/common";try{ACT.sxgo(b)}catch(_){}},400)};
ACT.stsetsave=async()=>{const patch={card_fee_pct:num($("#ss_fee").value)};LISTS.forEach(x=>{patch[x[0]]=$("#ss_"+x[0]).value.split("\n").map(v=>v.trim()).filter(Boolean)});
  if(!patch.warehouses.length){toast("Keep at least one warehouse",true);return}
  if($("#ss_lf")){patch.late_fee=Math.max(0,num($("#ss_lf").value));patch.late_fee_pct=Math.max(0,num($("#ss_lfp").value));patch.late_fee_days=Math.max(0,Math.round(num($("#ss_lfd").value)));patch.send_receipts=$("#ss_rc").checked;patch.send_declined=$("#ss_dc").checked;if($("#ss_pc"))patch.portal_code=$("#ss_pc").checked}
  try{await stc("settings_save",{patch});BOOT.settings.storage={...BIG(),...patch};toast("Storage settings saved")}catch(e){fail(e)}};
ACT.strefund=el=>{const d=S.cur||{},pay=((d.payments)||[]).find(x=>x.id===el.dataset.id);if(!pay)return;const mx=Math.round((num(pay.amount)+num(pay.fee)-num(pay.refunded))*100)/100;
  modal(`<h2>Refund to the card</h2><p class="mut sml">${esc(pay.description||"")}</p><div class="grid" style="margin-top:8px">${fld("Amount to send back (up to "+money(mx)+")","rf_amt",mx,"number")}</div>
  <label class="chk" style="margin-top:10px"><input type="checkbox" id="rf_open"> Put this amount back on the invoice as still owed</label>${num(pay.unapplied)>0?`<p class="mut sml" style="margin-top:8px">${money(pay.unapplied)} of this payment is not used on an invoice. That part is given back first.</p>`:""}
  <p class="mut sml" style="margin-top:8px">This sends real money back to the customer's card through Stripe. It cannot be undone.</p>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn bad" data-act="strefundgo" data-id="${pay.id}">Refund</button></div>`)};
ACT.strefundgo=async el=>{const amt=num($("#rf_amt").value);if(!(amt>0)){toast("Enter an amount",true);return}const reopen=$("#rf_open").checked;if(!await ask("Refund to the card?",`<p>Send <b>${money(amt)}</b> back to the customer's card. It cannot be undone.</p>`,"Refund","Cancel",true))return;
  try{setBusy(1);await restCall("crm_storage_more",{action:"refund",p:{payment_id:el.dataset.id,amount:amt,reopen}},true);closeModal();toast(money(amt)+" refunded");renderAcct()}catch(e){fail(e)}finally{setBusy(-1)}};
/* the page shell can be drawn before this file loads: add the menu link then, and draw Storage if it is the page being opened */
(function(){const r=document.getElementById("rail");if(!r||r.querySelector('[data-r="storage"]'))return;const a=document.createElement("a");a.href="#storage";a.dataset.r="storage";a.innerHTML=ic("box")+"<span>Storage</span>";
  const b=r.querySelector('[data-r="accounting"]');r.insertBefore(a,b?(b.closest(".fold")||b):null);if((location.hash||"").slice(1)==="storage"&&document.getElementById("view")){try{route()}catch(_){}}})();
})();


/* ============ Customer's private storage page (opened with ?s=<token>, no sign-in) ============ */
(function(){const tok=window.__storagePortal;if(!tok)return;
const SKEY="sp_sess_"+tok;let SESSN=null;try{SESSN=localStorage.getItem(SKEY)}catch(_){}
const call=(action,p)=>restCall("crm_storage_portal",{token:tok,action,p:{...(p||{}),session:SESSN||""}},false);
const auth=(action,p)=>restCall("crm_storage_portal_auth",{token:tok,action,p:p||{}},false);
const photo=(id,n)=>CFG.url+"/functions/v1/crm-storage-photo?t="+tok+"&i="+id+"&n="+n+(SESSN?"&s="+SESSN:"");
const P={d:null,x:{},tab:"overview",sel:new Set(),busy:false};
const root=()=>$("#root");
if(!$("#modal")){const m=document.createElement("div");m.id="modal";document.body.appendChild(m)}
if(!$("#toast")){const t=document.createElement("div");t.id="toast";document.body.appendChild(t)}
const st=document.createElement("style");st.textContent=`
body{background:#fff}.spin{max-width:1040px;margin:0 auto;padding:0 14px}
.sptop{background:#fff}.sptop .spin{display:flex;gap:10px;align-items:center;padding-top:6px;padding-bottom:6px;font-size:12.5px;line-height:1.25}.sptop svg{color:#7fdf7f;width:18px;height:18px}
.sphero{background:#7fdf7f;color:#0b1f10;padding:22px 0 86px}.sphd{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}.sphd img{height:96px;display:block;margin-bottom:10px;filter:brightness(0)}
.sphd h1{margin:2px 0;font-size:28px;font-weight:500;color:#0b1f10}.spbal{text-align:right;align-self:center}.spbal .amt{font-size:34px;font-weight:300;line-height:1.2}.spbal a{color:#0b1f10;display:inline-block;margin-top:14px;font-weight:500}
.spcard{background:var(--panel2,#f3f6f9);box-shadow:0 1px 6px rgba(0,0,0,.12);margin-top:-86px;position:relative;padding-bottom:14px}
.spt{display:flex;gap:6px;align-items:center;background:var(--panel);padding:0 14px;flex-wrap:wrap}.spt button{background:none;border:0;border-bottom:2px solid transparent;padding:12px 16px;font:inherit;color:var(--muted);cursor:pointer}.spt button.on{border-color:#14532d;color:var(--text);font-weight:600}.sprl{color:var(--text);font-weight:600}
.spbody{background:var(--panel);margin:14px 14px 0;padding:18px}.spbx{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding-bottom:18px;border-bottom:1px solid var(--line)}
.spbx>div{background:var(--panel2,#f3f6f9);padding:12px 8px;line-height:1.5;overflow-wrap:anywhere}.spbx h4{margin:0 0 4px;font-size:13px;font-weight:600}.spbx b{font-size:17px;font-weight:500;display:block}
.spsec{display:flex;align-items:center;margin:18px 0 10px}.spsec h3{margin:0;font-size:17px;font-weight:500}.spsec a{color:#4fbf4f;font-weight:600}.sppm{border:1px solid #8a8f96;padding:14px;margin-bottom:18px;padding-bottom:14px}
.spsec+.tw,.sppm{border-radius:0}.sprq{font-size:15px;padding-bottom:12px;border-bottom:1px solid var(--line);margin-bottom:8px}.sprq a{font-size:20px;text-decoration:none;color:var(--text);padding-right:6px}
.spv{text-align:center;padding:44px 18px 30px!important;border:1px solid var(--line)}.spv h3{font-size:19px;font-weight:500;margin:0 0 12px}.spv .vq{font-size:16px;color:var(--muted);margin:0 0 22px}.spv input{text-align:left}
.vopt{display:flex;gap:14px;align-items:center;width:100%;max-width:290px;margin:0 auto 12px;text-align:left;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:16px 18px;font:inherit;color:var(--text);cursor:pointer}.vopt:hover{border-color:#7fdf7f}
.spempty{border:1px solid #8a8f96;padding:28px;display:flex;gap:14px;align-items:center}.spempty .bx{background:var(--panel2,#f3f6f9);padding:14px;display:flex}
.spg{border:1px solid var(--line)}.spi{display:flex;align-items:center;gap:10px;padding:7px 10px;border-top:1px solid var(--line)}.spi:first-child{border-top:0}
.spi.on{background:var(--accent-soft)}.spi .ph0,.spi img{width:44px;height:44px;border-radius:6px;flex:0 0 44px;background:var(--panel2);object-fit:cover;display:block}.spi img{cursor:pointer}
.spi .bd{flex:1;min-width:0;line-height:1.35}.spi .bd b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.spp{display:inline-block;font-size:11px;font-weight:600;border-radius:10px;padding:1px 8px;color:#fff;white-space:nowrap}
.spbar{position:sticky;bottom:0;background:var(--panel);border:1px solid var(--line);padding:8px 10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px;box-shadow:0 -2px 10px rgba(0,0,0,.08)}
@media (max-width:700px){.spbx{grid-template-columns:1fr}.sphd img{height:64px}.sphd h1{font-size:22px}.spbal{text-align:left}.spbal .amt{font-size:26px}}`;document.head.appendChild(st);
const dt=d=>{if(!d)return "—";const t=String(d);return sdate(t.length>10?iso(new Date(t)):t)};
const fphp=p=>{const d=String(p||"").replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(p||"")};
const pillc=s=>({"In Storage":"#306eba","Requested":"#b45309","In Progress":"#7c3aed","In Transit":"#7c3aed","Released":"#15803d","Paid":"#2c3a33","Unpaid":"var(--warn)","Overdue":"var(--bad)","Scheduled":"#5b6672","Completed":"#15803d","Cancelled":"#7b8794"}[s]||"#5b6672");
const pill=s=>`<span class="spp" style="background:${pillc(s)}">${esc(s)}</span>`;
const IW={"In storage":"In Storage","Release requested":"Requested","In transit":"In Transit"},iw=s=>IW[s]||s,RW={New:"Requested","Moved to Opp":"In Progress"},rw=s=>RW[s]||s,rty=r=>/pick/i.test(r.delivery||"")?"Pickup":"Delivery";
document.addEventListener("input",e=>{const el=e.target.closest&&e.target.closest("[data-splive]");if(!el||!CHG[el.dataset.chg])return;const id=el.id;CHG[el.dataset.chg](el,e);const n=id&&document.getElementById(id);if(n&&n!==el){n.focus();try{n.setSelectionRange(n.value.length,n.value.length)}catch(_){}}});
const withFee=v=>Math.round(Number(v||0)*(1+Number(P.d.fee_pct||0)/100)*100)/100;
const invState=i=>i.status==="Unpaid"&&i.due&&i.due<iso(new Date())?"Overdue":i.status;
function err(e){if(/VERIFY_REQUIRED/.test(e&&e.message||"")){needVerify().catch(()=>{});return}toast(String(e&&e.message||e),true)}
async function load(){const [d,x]=await Promise.all([call("get"),restCall("crm_storage_portal_info",{token:tok,session:SESSN||null},false).catch(()=>({}))]);P.d=d;P.x=x||{};draw()}
function draw(){const d=P.d,x=P.x||{},a=d.account,co=d.company||{},avail=d.items.filter(i=>i.status==="In storage"),due=Number(d.balance||0);
  document.title="Storage Account "+a.acct_no+" – "+(co.name||"Elite Furniture Moving");
  let body="";
  if(P.tab==="items"){
    const F=P.if||(P.if={q:"",st:"",rm:"",dm:false}),q=F.q.trim().toLowerCase(),so=(v,cur,l)=>`<option value="${esc(v)}" ${cur===v?"selected":""}>${esc(l||v)}</option>`,dam=i=>(i.damages||[]).length||(i.condition&&i.condition!=="Good"),L=d.items.filter(i=>(!q||[i.name,i.description,i.item_no,i.room,...(i.tags||[])].join(" ").toLowerCase().includes(q))&&(!F.st||iw(i.status)===F.st)&&(!F.rm||i.room===F.rm)&&(!F.dm||dam(i)));P.ilist=L;const av=L.filter(i=>i.status==="In storage");
    body=d.items.length?`<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px"><input id="spi_q" type="search" data-chg="spif" data-splive data-k="q" value="${esc(F.q)}" placeholder="Search" aria-label="Search items" style="max-width:220px"><select data-chg="spif" data-k="st" aria-label="Status" style="max-width:160px">${so("",F.st,"All Statuses")}${["In Storage","Requested","Scheduled","In Transit","Released"].map(v=>so(v,F.st)).join("")}</select><select data-chg="spif" data-k="rm" aria-label="Room" style="max-width:170px">${so("",F.rm,"All Rooms")}${[...new Set(d.items.map(i=>i.room).filter(Boolean))].sort().map(v=>so(v,F.rm)).join("")}</select><label class="chk" style="font-size:13px"><input type="checkbox" data-chg="spif" data-k="dm" ${F.dm?"checked":""}> Show only damaged</label></div>
    <p class="mut sml" style="margin:0 0 8px">${a.status==="Active"&&avail.length?`Press Select on the items you want back, then Request these items.${av.length>1?` <a href="#" data-act="spselall">Select all ${av.length} items</a>`:""}`:""}</p><div class="spg">${L.map(i=>`<div class="spi ${P.sel.has(i.id)?"on":""}">
      ${i.photos?`<img src="${photo(i.id,0)}" loading="lazy" alt="${esc(i.name)}" title="See photos" data-act="spitem" data-id="${i.id}">`:`<div class="ph0"></div>`}
      <div class="bd"><b><a href="#" data-act="spitem" data-id="${i.id}">${esc(i.name)}</a></b><span class="mut sml">#${i.item_no}${i.room?" · "+esc(i.room):""} · Qty ${i.qty} · ${esc(i.condition||"Good")}${i.condition_notes?" – "+esc(i.condition_notes):""}${i.photos>1?" · "+i.photos+" photos":""}</span></div>
      ${i.status!=="In storage"||a.status!=="Active"?pill(iw(i.status)):""}
      ${a.status==="Active"&&i.status==="In storage"?`<button class="btn sm ${P.sel.has(i.id)?"pri":""}" data-act="spsel" data-id="${i.id}">${P.sel.has(i.id)?"✓ Selected":"Select"}</button>`:""}</div>`).join("")||'<div class="spi mut">No items match your search.</div>'}</div>
      ${a.status==="Active"&&avail.length?`<div class="spbar"><b>${P.sel.size} selected</b><span style="flex:1"></span><button class="btn" data-act="spreq" data-all="1">Request everything back</button><button class="btn pri" data-act="spreq" ${P.sel.size?"":"disabled"}>Request these items</button></div>`:""}`
      :`<div class="spempty"><div class="bx">${ic("box")}</div><div><b>No inventory items yet</b><div class="mut sml">Items will appear here once they've been checked in to the warehouse.</div></div></div>`;
  }else if(P.tab==="requests"){
    const F=P.rq||(P.rq={q:"",st:"",ty:""}),q=F.q.trim().toLowerCase(),all=d.releases.map((r,k)=>({...r,no:r.no||d.releases.length-k,s:rw(r.status),n:(r.item_ids||[]).length||(r.all_items?d.items.length:r.count)}));P.rows=all;
    const rows=all.filter(r=>(!F.st||r.s===F.st)&&(!F.ty||rty(r)===F.ty)&&(!q||[r.no,r.s,rty(r),r.address,r.notes,r.wanted_date?dt(r.wanted_date):"",dt(r.created_at)].join(" ").toLowerCase().includes(q)));
    const sopt=(v,cur,l)=>`<option value="${esc(v)}" ${cur===v?"selected":""}>${esc(l||v)}</option>`;
    body=`<div class="sprq"><a href="#" data-act="sptab" data-t="overview">‹</a> <b>Storage Requests</b></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><input id="sprq_q" type="search" data-splive data-chg="sprqf" data-k="q" value="${esc(F.q)}" placeholder="Search requests" style="max-width:220px"><select data-chg="sprqf" data-k="st" style="max-width:160px">${sopt("",F.st,"All Statuses")}${["Requested","In Progress","Scheduled","Completed","Cancelled"].map(v=>sopt(v,F.st)).join("")}</select><select data-chg="sprqf" data-k="ty" style="max-width:200px">${sopt("",F.ty,"All Types")}${["Delivery","Pickup"].map(v=>sopt(v,F.ty)).join("")}</select></div>
    <div class="tw" style="border:0;box-shadow:none"><table class="tight"><thead><tr><th>Request #</th><th>Type</th><th>Status</th><th># of items</th><th>Preferred date</th><th>Requested on</th><th>Scheduled</th><th>Destination</th><th>Notes</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.no)}</td><td>${rty(r)}</td><td>${pill(r.s)}</td><td><a href="#" data-act="spreqitems" data-id="${r.id}">${r.n}</a></td><td>${r.wanted_date?dt(r.wanted_date):"—"}</td><td>${dt(r.created_at)}</td><td>${r.scheduled_date?dt(r.scheduled_date):"—"}</td><td style="white-space:normal;min-width:130px">${rty(r)==="Pickup"?"Warehouse":esc(r.address||"—")}</td><td style="white-space:normal;min-width:110px">${esc(r.notes||"—")}</td><td>${r.status==="New"?`<button class="btn sm" data-act="spcancel" data-id="${r.id}">Cancel Request</button>`:""}</td></tr>`).join("")||'<tr><td colspan="10" class="mut" style="text-align:center;padding:16px">No storage requests found.</td></tr>'}</tbody></table></div>`;
  }else{
    body=`<div class="spbx"><div><h4>Billing Contact</h4><b>${esc(co.name||"")}</b><div>${esc(co.email||"")}</div><div>${esc(co.phone||"")}</div></div>
      <div><h4>My Info</h4><b>${esc(a.customer_name||"")}</b><div>${esc(x.email||"")}</div><div>${esc(fphp(x.phone))}</div></div>
      <div><h4>Storage Details</h4><b>${num(x.volume)} cuft / ${num(x.weight)} lbs</b><div>${num(x.containers)} Containers</div><div class="mut sml">${money(a.monthly_total)} a month${a.next_invoice?" · next invoice "+dt(a.next_invoice):""}</div></div></div>
    <div class="spsec"><h3>Your Payment Method</h3><span style="flex:1"></span>${a.status==="Active"?`<a href="#" data-act="spcard">${a.card_on_file?"Change Payment Method":"Add Payment Method"}</a>`:""}</div>
    <div class="sppm">${a.card_on_file?`<b>${esc(a.card_on_file)}</b>${a.auto_collect?' <span class="mut sml">· charged automatically each month</span>':""}`:"No payment method has been set."}</div>
    <div class="spsec"><h3>${d.invoices.length>1?"Invoices":"Recent Invoice"}</h3></div>
    <div class="tw" style="box-shadow:none"><table class="tight"><thead><tr><th>Invoice number</th><th>Status</th><th>Bill date</th><th>Paid on</th><th class="r">Amount</th></tr></thead><tbody>${d.invoices.map(i=>`<tr class="row" data-act="spinv" data-id="${i.id}"><td><a href="#" data-act="spinv" data-id="${i.id}"><b>${esc(i.inv_no)}</b></a></td><td>${pill(invState(i))}</td><td>${dt(i.invoiced)}</td><td>${i.paid_on?dt(i.paid_on):"--"}</td><td class="r">${money(i.amount)}</td></tr>`).join("")||'<tr><td colspan="5" class="mut">No invoices yet.</td></tr>'}</tbody></table></div>`;
  }
  root().innerHTML=`<div class="sptop"><div class="spin">${ic("phone")}<div>Call us anytime<br><b>${esc(co.phone||"")}</b></div></div></div>
  <div class="sphero"><div class="spin sphd"><div><img src="${LOGO}" alt="${esc(co.name||"")}"><div class="sml">Storage Account #${esc(a.acct_no)} <span class="spp" style="background:${a.status==="Active"?"#22c55e":"#5b6672"}">${esc(a.status)}</span></div><h1>Your Storage Account</h1><div class="sml">Move In Date: <b>${dt(a.date_in)}</b></div></div>
    <div class="spbal"><div class="sml">Balance Due</div><div class="amt">${money(due)}</div>${due>0?`${x.due?`<div class="sml">Payment Due: ${dt(x.due)}</div>`:""}<a href="#" data-act="sppay">Make a payment</a>${Number(d.fee_pct)?`<div class="sml">${d.fee_pct}% card fee applies</div>`:""}`:""}</div></div></div>
  <div class="spin"><div class="spcard">${P.tab==="requests"?"":`<div class="spt" role="tablist"><button data-act="sptab" data-t="overview" class="${P.tab==="overview"?"on":""}" role="tab">Overview</button><button data-act="sptab" data-t="items" class="${P.tab==="items"?"on":""}" role="tab">Inventory (${d.items.length})</button><span style="flex:1"></span><a href="#" data-act="sptab" data-t="requests" class="sprl">View Storage Requests (${d.releases.length})</a></div>`}
    ${P.note?`<div class="banner" style="border-left-color:var(--accent);margin:10px 12px 0">${esc(P.note)}</div>`:""}<div class="spbody">${body}</div></div>
    <p class="mut sml" style="margin:18px 0 40px;text-align:center">${esc(co.name||"")} · ${esc(co.address||"")} · ${esc(co.phone||"")}<br>This page is private to you. Please don't share the link.</p></div>`}
CHG.sprqf=el=>{(P.rq||(P.rq={q:"",st:"",ty:""}))[el.dataset.k]=el.value;draw()};
CHG.spif=el=>{P.if[el.dataset.k]=el.type==="checkbox"?el.checked:el.value;draw()};
ACT.spselall=()=>{(P.ilist||[]).filter(i=>i.status==="In storage").forEach(i=>P.sel.add(i.id));draw()};
ACT.spreqitems=el=>{const r=P.rows.find(x=>x.id===el.dataset.id);if(!r)return;const L=(r.item_ids||[]).length?r.item_ids.map(id=>P.d.items.find(i=>i.id===id)).filter(Boolean):P.d.items;
  modal(`<h2>Request ${esc(r.no)}</h2><div style="max-height:60vh;overflow:auto;margin-top:8px">${L.map(i=>`<div style="padding:7px 0;border-bottom:1px solid var(--line)"><b>${esc(i.name)}</b> <span class="mut sml">#${i.item_no}${i.room?" · "+esc(i.room):""} · Qty ${i.qty}</span></div>`).join("")||'<p class="mut">No items.</p>'}</div><div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`)};
ACT.spcancel=el=>{const r=P.rows.find(x=>x.id===el.dataset.id);if(!r)return;modal(`<h2>Cancel this request?</h2><p style="margin:10px 0 16px">Request ${esc(r.no)} will be cancelled and your items stay in storage.</p><div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="btn" data-act="closemodal">No, Keep Request</button><button class="btn bad" data-act="spcancelgo" data-id="${r.id}">Yes, Cancel Request</button></div>`)};
ACT.spcancelgo=async el=>{if(P.busy)return;P.busy=true;try{await call("release_cancel",{release_id:el.dataset.id});closeModal();P.note="Your request was cancelled.";await load()}catch(e){closeModal();err(e)}finally{P.busy=false}};
/* one item: details, damages, photos, what happened to it */
ACT.spitem=el=>{const i=P.d.items.find(x=>x.id===el.dataset.id);if(!i)return;const v=(k,x)=>x?`<div><div class="mut sml">${k}</div>${esc(x)}</div>`:"",can=P.d.account.status==="Active"&&i.status==="In storage";
  modal(`<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><h2 style="margin:0">${esc(i.name)}</h2>${pill(iw(i.status))}</div><div style="max-height:66vh;overflow:auto;margin-top:12px"><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px">${v("Item number","#"+i.item_no)}${v("Room",i.room)}${v("Quantity",i.qty)}${v("Volume",Number(i.cuft)?i.cuft+" cu ft":"")}${v("Weight",Number(i.weight)?i.weight+" lbs":"")}${v("Packing type",i.packing_type)}${v("Entered storage",i.entered_on?dt(i.entered_on):"")}${v("Condition",[i.condition||"Good",i.condition_notes].filter(Boolean).join(" – "))}${v("Tags",(i.tags||[]).join(", "))}</div>
  ${i.description?`<h3 style="margin:14px 0 4px;font-size:15px">Description</h3>${esc(i.description)}`:""}${i.notes?`<h3 style="margin:14px 0 4px;font-size:15px">Notes</h3><div style="white-space:pre-wrap">${esc(i.notes)}</div>`:""}
  ${(i.damages||[]).length?`<h3 style="margin:14px 0 4px;font-size:15px">Damages</h3>${i.damages.map(d=>`<div style="padding:5px 0"><b>${esc((d.types||[]).join(", "))}</b>${(d.locations||[]).length?" · "+esc(d.locations.join(", ")):""}${d.text?`<div class="mut sml">${esc(d.text)}</div>`:""}</div>`).join("")}`:""}
  ${i.photos?`<h3 style="margin:14px 0 6px;font-size:15px">Photos</h3><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px">${Array.from({length:i.photos},(_,k)=>`<a href="${photo(i.id,k)}" target="_blank" rel="noopener"><img src="${photo(i.id,k)}" loading="lazy" alt="Photo ${k+1} of ${esc(i.name)}" style="width:100%;height:110px;object-fit:cover;border-radius:8px;background:var(--panel2)"></a>`).join("")}</div>`:""}
  ${(i.log||[]).length?`<details style="margin-top:14px"><summary style="cursor:pointer;color:var(--link)">View Item Activity Log</summary>${[...i.log].reverse().map(l=>`<div style="padding:5px 0;border-bottom:1px solid var(--line)"><span class="mut sml">${dt(l.at)}</span> ${esc(l.text)}</div>`).join("")}</details>`:""}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button>${can?`<button class="btn pri" data-act="spreqone" data-id="${i.id}">Request Item</button>`:""}</div>`,true)};
ACT.spreqone=el=>{P.sel.add(el.dataset.id);draw();ACT.spreq({dataset:{}})};
ACT.sptab=el=>{P.tab=el.dataset.t;P.note="";draw()};
ACT.spsel=el=>{P.sel.has(el.dataset.id)?P.sel.delete(el.dataset.id):P.sel.add(el.dataset.id);draw()};
ACT.spphotos=el=>{const i=P.d.items.find(x=>x.id===el.dataset.id);if(!i)return;
  modal(`<h2>#${i.item_no} ${esc(i.name)}</h2><div class="mut sml">Condition: ${esc(i.condition||"Good")}${i.condition_notes?" – "+esc(i.condition_notes):""}</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;margin-top:10px;max-height:72vh;overflow:auto">${Array.from({length:i.photos},(_,k)=>`<a href="${photo(i.id,k)}" target="_blank" rel="noopener"><img src="${photo(i.id,k)}" loading="lazy" alt="Photo ${k+1} of ${esc(i.name)}" style="width:100%;border-radius:8px;background:var(--panel2)"></a>`).join("")}</div><div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`,true)};
ACT.spinv=async el=>{const i=P.d.invoices.find(x=>x.id===el.dataset.id);if(!i)return;call("invoice_view",{invoice_id:i.id}).catch(()=>{});
  modal(`<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><h2 style="margin:0">Invoice ${esc(i.inv_no)}</h2>${pill(invState(i))}</div><div class="mut sml">Invoiced ${dt(i.invoiced)} · Due ${dt(i.due)}${i.period_from?` · Storage ${dt(i.period_from)} – ${dt(i.period_to)}`:""}${i.paid_on?" · Paid "+dt(i.paid_on):""}</div>
  <table style="margin-top:10px"><thead><tr><th>Item</th><th class="r">Amount</th></tr></thead><tbody>${(i.lines||[]).map(l=>`<tr><td>${esc(l.item)}${l.note?` <span class="mut sml">(${esc(l.note)})</span>`:""}</td><td class="r">${money(l.amount)}</td></tr>`).join("")}<tr><td class="r"><b>Total</b></td><td class="r"><b>${money(i.amount)}</b></td></tr><tr><td class="r">Balance</td><td class="r"><b>${money(i.balance)}</b></td></tr></tbody></table>
  <div style="display:flex;gap:8px;justify-content:flex-end;align-items:center;flex-wrap:wrap;margin-top:14px">${i.status==="Unpaid"&&Number(i.balance)>0?`${Number(P.d.fee_pct)?`<span class="mut sml">includes ${P.d.fee_pct}% card fee</span>`:""}<button class="btn pri" data-act="sppay" data-id="${i.id}">Pay ${money(withFee(i.balance))} by card</button>`:""}<button class="btn" data-act="spprint">Print</button><button class="btn" data-act="closemodal">Close</button></div>`)};
ACT.spprint=()=>window.print();
async function toStripe(action,p){if(P.busy)return;P.busy=true;toast("Opening the secure payment page…");try{const r=await call(action,{...p,return:location.origin+location.pathname+"?s="+tok});try{sessionStorage.setItem("sp_back",action)}catch(_){}location.href=r.url;setTimeout(()=>{P.busy=false},5000)/* came back with the Back button: can try again */}catch(e){P.busy=false;err(e)}}
ACT.sppay=el=>toStripe("pay",{invoice_id:el.dataset.id||null});
ACT.spcard=()=>toStripe("card",{});
ACT.spreq=el=>{const all=!!el.dataset.all;if(!all&&!P.sel.size)return;const names=all?"All items in storage":P.d.items.filter(i=>P.sel.has(i.id)).map(i=>i.name).join(", ");const tm=new Date(Date.now()+2*864e5);
  modal(`<h2>Ask us to call you about getting items back</h2><p class="sml" style="margin:6px 0 10px"><b>${all?"Everything":P.sel.size+" item"+(P.sel.size===1?"":"s")}</b>: ${esc(names)}</p><div class="grid">
    ${fld("Date you would like them","rq_d","","date","",'min="'+iso(tm)+'"')}<label>How<select id="rq_h" data-chg="sprqh"><option value="Deliver">Delivery</option><option value="Pick up at warehouse">Pickup</option></select></label><div class="grid" style="grid-column:1/-1" id="rq_ab">${fld("Street","rq_a","","text","w2")}${fld("City","rq_c","")}${fld("State","rq_s","CA")}${fld("ZIP code","rq_z","")}</div>${fld("Your name","rq_n",P.d.account.customer_name||"")}${fld("Best phone number","rq_p","","tel")}${fld("Anything we should know","rq_t","","text","w2")}</div>
    <p class="mut sml" style="margin-top:8px">This is a request for a call, not a booking. Getting items out of storage takes our crew a few hours of loading, so we will call you to pick a date and give you the price.</p>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="spreqsend" data-all="${all?1:""}">Request a call</button></div>`)};
CHG.sprqh=el=>{$("#rq_ab").style.display=el.value==="Deliver"?"":"none"};
ACT.spreqsend=async el=>{if(P.busy)return;const all=!!el.dataset.all;if($("#rq_h").value==="Deliver"&&(!$("#rq_a").value.trim()||!$("#rq_c").value.trim())){toast("Please enter the street and city",true);return}P.busy=true;
  const g=k=>$("#rq_"+k).value.trim(),addr=$("#rq_h").value==="Deliver"?[g("a"),g("c"),[g("s"),g("z")].filter(Boolean).join(" ")].filter(Boolean).join(", "):"";
  try{const r=await call("release",{all_items:all,item_ids:[...P.sel],wanted_date:$("#rq_d").value,delivery:$("#rq_h").value,address:addr,contact_name:$("#rq_n").value,contact_phone:$("#rq_p").value,notes:$("#rq_t").value});
    closeModal();P.sel=new Set();P.tab="requests";P.note="Thanks. "+(r&&r.no?"Your request number is "+r.no+". ":"")+"We will call you to pick a date and give you the price.";await load()}catch(e){err(e)}finally{P.busy=false}};
const V={info:null,step:"pick",msg:"",email:""};
function drawVerify(){const i=V.info||{},co=i.company||{};document.title="Verify Identity";
  const inner=V.step==="pick"?`<p class="vq">Where would you like to receive your security code?</p>
      ${i.email?`<button class="vopt" data-act="spvsend" data-via="email">${ic("mail")}<span><b>Email</b><br><span class="mut sml">${esc(i.email)}</span></span><span style="flex:1"></span>→</button>`:""}${i.phone?`<button class="vopt" data-act="spvsend" data-via="sms">${ic("phone")}<span><b>Text Message</b><br><span class="mut sml">${esc(i.phone)}</span></span><span style="flex:1"></span>→</button>`:""}${!i.email&&!i.phone?`<div class="banner bad">We have no email address or mobile number on file for this account. Please call us.</div>`:""}`
    :`<p class="vq">We've sent a security code to ${esc(V.email||i.email||"")}</p>
      <label style="display:block;max-width:260px;margin:0 auto;text-align:left">Enter code *<input id="spv_code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="Enter code"></label>
      <div style="display:flex;gap:8px;justify-content:center;margin-top:12px"><button class="btn" data-act="spvback">Cancel</button><button class="btn pri" data-act="spvgo">Verify</button></div>
      <p class="sml" style="margin-top:18px">Didn't get a code?<br><a href="#" data-act="spvsend">Resend Code</a></p>`;
  root().innerHTML=`<div class="sptop"><div class="spin">${ic("phone")}<div>Call us anytime<br><b>${esc(co.phone||"")}</b></div></div></div>
  <div class="sphero"><div class="spin sphd"><div><img src="${LOGO}" alt="${esc(co.name||"")}"><div class="sml">Storage Account #${esc(i.acct_no||"")}</div><h1>Your Storage Account</h1><div class="sml">Move In Date: <b>${dt(i.date_in)}</b></div></div></div></div>
  <div class="spin"><div class="spcard"><div class="spbody spv"><h3>Verify your identity</h3>${V.msg?`<div class="banner bad" style="max-width:420px;margin:10px auto">${esc(V.msg)}</div>`:""}${inner}
    <p style="margin-top:34px">Need help? Contact: <a href="tel:${esc(String(co.phone||"").replace(/[^0-9+]/g,""))}">${esc(co.phone||"")}</a></p></div></div></div>`;
  const c=$("#spv_code");if(c){c.focus();c.addEventListener("keydown",e=>{if(e.key==="Enter")ACT.spvgo()})}}
ACT.spvsend=async el=>{if(P.busy)return;const via=(el&&el.dataset&&el.dataset.via)||V.via||"email";V.via=via;P.busy=true;V.msg="";try{const r=await auth("send",{via});V.email=r.to||r.email;V.step="code";toast("Code sent")}catch(e){V.msg=e.message||String(e)}finally{P.busy=false;drawVerify()}};
ACT.spvback=()=>{V.step="pick";V.msg="";drawVerify()};
ACT.spvgo=async()=>{if(P.busy)return;const code=($("#spv_code")||{}).value||"";if(code.replace(/\D/g,"").length<6){V.msg="Enter the 6-digit code from the email.";drawVerify();return}P.busy=true;V.msg="";
  try{const r=await auth("verify",{code});if(r.wrong){V.msg="That code is not right. Please try again.";P.busy=false;drawVerify();return}
    SESSN=r.session;try{localStorage.setItem(SKEY,SESSN)}catch(_){}P.busy=false;await load()}catch(e){P.busy=false;V.msg=e.message||String(e);drawVerify()}};
async function needVerify(){SESSN=null;try{localStorage.removeItem(SKEY)}catch(_){}V.info=await auth("info");V.step="pick";V.msg="";drawVerify()}
(async()=>{try{let back=null;try{back=sessionStorage.getItem("sp_back");sessionStorage.removeItem("sp_back")}catch(_){}
  if(back){P.note=back==="pay"?"Thank you. If you just paid, it can take a minute to show here.":"Thank you. If you just saved a card, it can take a minute to show here."}
  await load();if(back)setTimeout(()=>load().catch(()=>{}),70000)}
 catch(e){if(/VERIFY_REQUIRED/.test(e&&e.message||"")){try{await needVerify();return}catch(e2){e=e2}}root().innerHTML=`<div class="center"><h1>Storage</h1><div class="banner bad" style="margin-top:12px">${esc(e.message||e)}</div></div>`}})();
})();
