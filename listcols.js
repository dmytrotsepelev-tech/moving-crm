/* Columns and export on New Leads and My Leads (Dec 26, 2026), like "Edit columns" and "Export view" of HubSpot and Salesforce. Each person hides the columns they do not use, in this
   browser. Export saves the whole list with the filters that are set, not only the page on screen; admins only, because it is the customer list. leads.js calls window.crmLeadCols after it draws. */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),who=()=>(((BOOT||{}).me||{}).email||"").toLowerCase(),key=t=>"crm_cols_"+t+"_"+who(),admin=()=>((BOOT||{}).me||{}).role==="admin";
const get=t=>{try{const v=JSON.parse(localStorage.getItem(key(t))||"[]");return Array.isArray(v)?v:[]}catch(_){return []}};
const put=(t,v)=>{try{v.length?localStorage.setItem(key(t),JSON.stringify(v)):localStorage.removeItem(key(t));return true}catch(_){return false}};
const ALWAYS=/^(#|Name)$/; /* the two columns that open the lead */
let C={tab:"",cols:[],load:null,total:0},busy=false;
function css(){let s=$("#lc_css");if(!s){s=document.createElement("style");s.id="lc_css";document.head.appendChild(s)}const h=get(C.tab);
  s.textContent=C.cols.map((c,i)=>h.includes(c[1])&&!ALWAYS.test(c[1])?`.ll-main .ll-t thead tr:not(.ll-bulk)>:nth-child(${i+2}),.ll-main .ll-t tbody td:nth-child(${i+2}){display:none}`:"").join("")}
window.crmLeadCols=(tab,cols,total,load)=>{C={tab,cols,total,load};css();const b=$(".ll-bar");if(!b)return;const n=get(tab).filter(x=>cols.some(c=>c[1]===x)).length;
  const d=document.createElement("div");d.className="lc-b";d.innerHTML=`<button class="btn sm" data-act="lcolopen">Columns${n?` (${n} hidden)`:""}</button>${admin()&&total?'<button class="btn sm" data-act="lcolcsv">Export</button>':""}`;b.appendChild(d)};
ACT.lcolopen=()=>{const h=get(C.tab);modal(`<h2>Columns</h2><p class="mut" style="margin:0 0 10px">Untick what you do not need. Only your own view changes.</p><div class="lc-g">${C.cols.map(c=>ALWAYS.test(c[1])?"":`<label><input type="checkbox" value="${E(c[1])}" ${h.includes(c[1])?"":"checked"}> ${E(c[1])}</label>`).join("")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="btn" data-act="lcolall">Show all</button><button class="btn pri" data-act="lcolsave">Save</button></div>`)};
const done=v=>{if(!put(C.tab,v))return toast("This browser cannot keep the columns",true);closeModal();css();const b=$('[data-act="lcolopen"]');if(b)b.textContent="Columns"+(v.length?` (${v.length} hidden)`:"")};
ACT.lcolsave=()=>done([...document.querySelectorAll(".lc-g input:not(:checked)")].map(x=>x.value));
ACT.lcolall=()=>done([]);
/* a cell that starts with = + - or @ would run as a formula in Excel */
const cell=v=>{let t=v==null?"":String(v);if(/^[=+\-@\t]/.test(t)&&!/^-?\d+(\.\d+)?$/.test(t))t="'"+t;return /[",\n\r]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t};
const COL=[["Quote","quote"],["Name","name"],["Status","st"],["Lead status","lead_status"],["Move date","service_date"],["Move size","move_size"],["Type","opp_type"],["Estimate","est_rev"],["Source","source"],["Branch","branch"],["Salesperson","rep"],["Created","created"],["Last contact","last_comm"]];
const PAGES=60;
ACT.lcolcsv=async el=>{if(busy||!C.load||!admin())return;busy=true;const now=C;el.disabled=true;const all=[],seen=new Set();
  try{const n=Math.min(PAGES,Math.ceil(now.total/50));for(let p=1;p<=n;p++){el.textContent=`${Math.round((p-1)/n*100)}%`;const d=await now.load(p);(d.rows||[]).forEach(r=>{if(!seen.has(r.id)){seen.add(r.id);all.push(r)}});if((d.rows||[]).length<50)break}
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+[COL.map(c=>c[0]),...all.map(r=>COL.map(c=>r[c[1]]))].map(r=>r.map(cell).join(",")).join("\r\n")],{type:"text/csv"}));a.download=(now.tab==="my"?"leads-":"new-leads-")+BOOT.today+".csv";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5e3);
    toast(`Saved ${all.length} leads`+(now.total>PAGES*50?`, the first ${PAGES*50} of ${now.total}. Set a filter for the rest.`:""))}catch(e){fail(e)}finally{busy=false;if(el.isConnected){el.disabled=false;el.textContent="Export"}}};
const st=document.createElement("style");
st.textContent=".lc-b{display:flex;gap:8px;align-items:center;margin-left:auto}.lc-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:4px 14px}.lc-g label{display:flex;gap:8px;align-items:center;font-size:14px;padding:5px 0;cursor:pointer}.lc-g input{width:17px;height:17px;margin:0}";
document.head.appendChild(st);
})();
