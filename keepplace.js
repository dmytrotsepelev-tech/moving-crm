/* ============ Keep your place on refresh (Daniel, Dec 17: "refresh ... takes me to the front of the CRM").
   - The customer page keeps the customer and its tab in the address: ?job=<opportunity id>&t=<tab>#opp,
     so a browser refresh or a copied link opens the same customer on the same tab (Sales, Estimate,
     Files & Photos, Storage, Claims, Accounting, Profit...). Inventory works the same (#inventory).
   - Sub-pages kept for this browser tab: Sales page tab and leads view/sort, Settings section, Dispatch view.
   - The scroll position of each page is put back after a refresh. */
(function(){
"use strict";
if(typeof ST==="undefined"||typeof route!=="function")return;
const KEY="crm_place";
const h=()=>(location.hash||"#home").slice(1).split("/")[0];
const onOpp=()=>h()==="opp"||h()==="inventory"||h()==="surveycal";
const qs=()=>new URLSearchParams(location.search);
const idOk=s=>/^[0-9a-f-]{36}$/i.test(s||"");
let saved={};try{saved=JSON.parse(sessionStorage.getItem(KEY)||"{}")||{}}catch(_){}
/* 1. sub-page state comes back before the first page is drawn */
try{
  if(saved.salesTab&&ST.sales)ST.sales.tab=saved.salesTab;
  if(saved.leads&&ST.leads)Object.assign(ST.leads,saved.leads);
  if(saved.set)ST.set=saved.set;
  if(saved.disp)ST.disp=saved.disp;
  const t=qs().get("t");if(t&&/^[a-z]{2,20}$/.test(t))ST.otab=t;
}catch(_){}
function place(){return h()+"|"+(onOpp()?(ST.oppId||"")+"|"+(ST.otab||""):(ST.sales&&ST.sales.tab)||"")}
function scroller(){const v=document.getElementById("view");return v&&v.scrollHeight>v.clientHeight+5&&getComputedStyle(v).overflowY!=="visible"?v:null}
function getY(){const v=scroller();return Math.max(window.scrollY||0,v?v.scrollTop:0)}
function setY(y){const v=scroller();if(v)v.scrollTop=y;window.scrollTo(0,y)}
/* 2. a refresh on #opp / #inventory loads the customer from the address before drawing */
let restoring=false,restored=false;
const orig=route;
window.route=function(){
  if(onOpp()&&!ST.oppId&&!restoring){const id=qs().get("job");
    if(idOk(id)&&!restored){restoring=true;const want=h(),t=qs().get("t");
      const v=document.getElementById("view");if(v){v.innerHTML='<p class="mut">Loading…</p>';v.dataset.cur=""}
      api("opp",{id}).then(b=>{restoring=false;restored=true;
        showOpp(b,t&&/^[a-z]{2,20}$/.test(t)?t:(ST.otab||"sales"));
        if(want!=="opp")setTimeout(()=>{location.hash=want},0);
        backScroll()}).catch(e=>{restoring=false;restored=true;try{orig()}catch(_){}if(typeof fail==="function")fail(e)});
      return}}
  return orig.apply(this,arguments)};
/* 3. write the place into the address and remember sub-pages */
let lastSave="";const T0=Date.now();
function sync(){
  if(typeof BOOT==="undefined"||!BOOT)return;
  const q=qs();let ch=false;
  if(onOpp()&&ST.oppId&&!restoring){
    if(q.get("job")!==ST.oppId){q.set("job",ST.oppId);ch=true}
    if(q.get("t")!==(ST.otab||"sales")){q.set("t",ST.otab||"sales");ch=true}
  }else if(!onOpp()&&(q.has("job")||q.has("t"))){q.delete("job");q.delete("t");ch=true}
  if(ch){const s=q.toString();try{history.replaceState(history.state,"",location.pathname+(s?"?"+s:"")+location.hash)}catch(_){}}
  const o={salesTab:ST.sales&&ST.sales.tab,leads:ST.leads&&{view:ST.leads.view,sort:ST.leads.sort},set:ST.set,disp:ST.disp,scroll:saved.scroll||{}};
  const y=getY();if(!restoring&&!pendingY&&Date.now()-T0>3000)o.scroll[place()]=y;
  const j=JSON.stringify(o);if(j!==lastSave){lastSave=j;saved=o;try{sessionStorage.setItem(KEY,j)}catch(_){}}
}
setInterval(sync,700);
/* 4. after a refresh, scroll back to where the page was (waits for the page to finish drawing) */
let pendingY=0;
function backScroll(){const y=(saved.scroll||{})[place()]||0;if(y<40)return;pendingY=y;let n=0;
  const t=setInterval(()=>{n++;const v=scroller(),max=v?v.scrollHeight-v.clientHeight:document.documentElement.scrollHeight-innerHeight;
    if(max>=y-20||n>25){setY(Math.min(y,max));pendingY=0;clearInterval(t)}},200)}
let first=true;
const watch=setInterval(()=>{if(typeof BOOT==="undefined"||!BOOT)return;clearInterval(watch);
  if(onOpp()&&!ST.oppId&&idOk(qs().get("job"))){window.route()}   /* the first draw already ran before this file loaded */
  else if(first){first=false;setTimeout(backScroll,600)}},150);
})();
