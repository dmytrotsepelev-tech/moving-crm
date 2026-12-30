/* ============ Scheduling like Smart Moving (thread "CRM scheduling = SmartMoving", Dec 20 2026)
   Checked read-only against Smart Moving's Estimate tab (only dialogs opened and cancelled there):
   - One Smart Action button over the estimate: Send Estimate (not sent) -> Book (sent) -> Confirm (booked).
     Its menu holds the same items, in the same order, as Smart Moving's menu at each stage.
   - Book: "Unable to Book" until the customer has signed (Cancel / Send Estimate); once signed,
     "Book Opportunity?" with the contacts list and Yes, Proceed.
   - Confirm: "Confirm Opportunity?" ("Confirm the Moving job for 12/22/2026?"), contacts, Yes, Proceed.
   - Unbook: "Unbook this opportunity?" / "Are you sure you wish to proceed?" / Yes, proceed.
   - Job badge: Unscheduled until the job is on the dispatch board, then Scheduled (green), like SM.
     Header status: Booked (booked, not on the board) / Scheduled (on the board).
   - Service Date dialog: date box + calendar, Availability with < >, 5 days with price, one tile per
     arrival window, "N% booked" (CRM day load), Cancel / Apply (Apply greyed until something changes).
   Nothing here sends a text or an email: the contact tick boxes are shown like Smart Moving, but the
   CRM's "Opportunity Booked" / "Job Confirmed" messages are not sent from the CRM (templates are off).
   Hooks used by estimate.js (head button, job badge) and salestab.js (header status). */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof modal!=="function")return;
const BLUE="#306eba";
const isAdmin=()=>!!(typeof BOOT!=="undefined"&&BOOT&&BOOT.me&&BOOT.me.role==="admin");
const me=()=>{try{return (typeof meRep==="function"&&meRep())||(BOOT&&BOOT.me&&BOOT.me.name)||""}catch(_){return ""}};
const e=s=>typeof esc==="function"?esc(s):String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const mdy=d=>{if(!d)return "";const [y,m,dd]=String(d).slice(0,10).split("-");return m+"/"+dd+"/"+y};
const addD=(d,n)=>{const x=new Date(d+"T12:00:00");x.setDate(x.getDate()+n);return x.toISOString().slice(0,10)};
const winList=()=>String(SET.windows||"").split("\n").map(s=>s.trim()).filter(Boolean);
const svc=o=>o.service_type||"Moving";

/* ---------- CSS, sizes and colours measured on Smart Moving ---------- */
const css=document.createElement("style");
css.textContent=`
#modal .mbox.sf-dlg{width:min(500px,100%);border-radius:9px;padding:32px;box-sizing:border-box;margin:auto 0;color:rgba(0,0,0,.87);border:0}
#modal .mbox.sf-dlg.sf-wide{width:min(764px,100%)}
.sf-dlg h2{font-size:24px;font-weight:600;margin:0 0 18px;line-height:1.3}
.sf-dlg .sf-p{font-size:16px;color:rgba(0,0,0,.64);margin:0 0 14px}
.sf-dlg .sf-g{font-size:16px;color:#5c5c5c;margin:0 0 8px}
.sf-dlg .sf-l{font-size:16px;margin:8px 0 4px}
.sf-dlg .sf-ct{display:flex!important;flex-direction:row!important;text-align:left!important;font-weight:400!important;color:rgba(0,0,0,.87)!important;align-items:center;gap:8px;border:1.5px solid #999;border-radius:3px;background:rgba(0,0,0,.05);padding:10px 11px;font-size:13px;margin-bottom:6px}
.sf-dlg .sf-ct span{text-align:left;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sf-dlg .sf-ct input{width:17px!important;height:17px;min-width:17px;padding:0!important;flex:none;accent-color:${BLUE};margin:0}
.sf-ft{display:flex;gap:6px;justify-content:flex-end;align-items:center;margin-top:24px}
.sf-b{height:45px;padding:9px 10.4px;font-size:16px;font-weight:500;letter-spacing:0;border-radius:3px;border:1.5px solid transparent;background:transparent;color:${BLUE};cursor:pointer;font-family:inherit}
.sf-b.pri{background:${BLUE};border-color:${BLUE};color:#fff}
.sf-b:disabled{opacity:.65;cursor:default}
.sf-note{font-size:12px;color:rgba(0,0,0,.5);margin-top:6px}
.sf-adm{margin-right:auto;font-size:12px;color:rgba(0,0,0,.5);background:none;border:0;text-decoration:underline;cursor:pointer;padding:0}
.sf-sa{position:relative;display:inline-flex}
.sf-sa .sf-m{height:38px;display:inline-flex;align-items:center;gap:6px;background:${BLUE};border:1.5px solid ${BLUE};color:#fff;font-size:15px;padding:6px 12px;border-radius:3px 0 0 3px;cursor:pointer;font-family:inherit}
.sf-sa .sf-a{height:38px;background:${BLUE};border:1.5px solid ${BLUE};border-left:1px solid rgba(255,255,255,.35);color:#fff;padding:6px 9px;border-radius:0 3px 3px 0;cursor:pointer}
.sf-sa .sf-m svg,.sf-sa .sf-a svg{width:16px;height:16px}
.sf-menu{display:none;position:absolute;right:0;top:calc(100% + 4px);z-index:40;min-width:205px;letter-spacing:-.168px;box-sizing:border-box;background:#fff;border:1.5px solid rgba(17,17,17,.15);border-radius:4px;box-shadow:0 2px 10px rgba(0,0,0,.18);padding:8px 0}
.sf-menu div{padding:4px 24px;font-size:16px;line-height:24px;color:rgba(0,0,0,.87);cursor:pointer;white-space:nowrap}
.sf-menu div[role=menuitem]:focus-visible{outline-offset:-2px}.sf-menu div:hover{background:rgba(0,0,0,.05)}
.sf-menu div.off{color:rgba(0,0,0,.38);cursor:default;background:none}
.sf-held{margin-left:8px;font-size:12px;background:rgba(0,0,0,.05);border-radius:4px;padding:3px 6px;color:rgba(0,0,0,.64)}
.chipg.sf-sch{background:#65c87a!important;color:#fff!important;border-color:#65c87a!important}
.sf-dt{display:flex;border:1.5px solid #999;border-radius:3px;height:47px;box-sizing:border-box;align-items:center;margin:4px 0 24px}.sf-dt:focus-within{border-color:#306eba;box-shadow:0 0 0 .5px #306eba}.sf-dl{display:block;font-size:14px;font-weight:600;line-height:20px;color:rgba(0,0,0,.64)}.sf-er{font-size:14px;line-height:20px;color:#c5221f;margin:-16px 0 0}
.sf-dt input{flex:1;border:0!important;height:44px!important;min-height:0!important;font-size:16px;padding:0 16px!important;background:transparent;color:#495057;outline:none;box-shadow:none!important}
.sf-av{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;height:24px}
.sf-av b{font-size:14px;font-weight:700}
.sf-av button{background:none;border:0;cursor:pointer;font-size:24px;line-height:1;color:rgba(0,0,0,.64);padding:0 6px}
.sf-days{display:grid;grid-template-columns:repeat(5,1fr);gap:0}
.sf-day{border:1.5px solid rgba(0,0,0,.1);margin-left:-1.5px;padding:8px 9px 8px;display:flex;flex-direction:column;gap:6px;min-height:290px}
.sf-day:first-child{margin-left:0}
.sf-day.on{border-color:${BLUE};position:relative;z-index:1}
.sf-dh{display:flex;justify-content:space-between;font-size:13px;color:#5c5c5c}
.sf-day.on .sf-dh span:first-child{color:${BLUE};font-weight:600}
.sf-tile{font-size:13px;font-weight:700;background:#fff;border:1.5px solid rgba(0,0,0,.2);border-radius:3px;padding:8px 6px;min-height:60px;cursor:pointer;color:rgba(0,0,0,.87);font-family:inherit;line-height:1.35}
.sf-tile.on{background:${BLUE};border-color:${BLUE};color:#fff}
.sf-tile:disabled{opacity:.45;cursor:default}
.sf-pc{margin-top:auto;font-size:13px;text-decoration:underline;color:rgba(0,0,0,.87)}
.sf-pc.lock{color:#d33}
.sf-cl{font-size:12px;color:#d33;font-weight:600}
@media(max-width:600px){.sf-days{overflow-x:auto;grid-template-columns:repeat(5,minmax(96px,1fr))}}
@media (prefers-color-scheme:dark){}
`;
document.head.appendChild(css);
function dlg(html,wide){const m=modal(html);const b=m&&m.querySelector(".mbox");if(b){b.classList.add("sf-dlg");if(wide)b.classList.add("sf-wide")}return m}
function contacts(o){
  const nm=o.customer_name||"Customer",em=o.email?` (${o.email})`:"";
  return `<div class="sf-l">Opportunity Contacts:</div><label class="sf-ct"><span title="${e(nm+em)}">${e(nm+em)}</span><input type="checkbox" id="sf_c0" ${o.email||o.phone?"checked":""} aria-label="Notify ${e(nm)}"></label>
   <div class="sf-note">Ticked: the CRM gets the message ready and you press Send. Nothing goes out by itself.</div>`}
/* read the tick before the window closes; after the change is saved, the bar of jobnotice.js offers the message */
const tickd=()=>{const c=document.getElementById("sf_c0");return !!(c&&c.checked)};
const tell=(on,id,kind)=>{if(on&&window.crmTell&&P&&P.opp&&P.opp.id===id)window.crmTell(kind,P.opp)};
const smInUse=()=>{const v=SET.sm_in_use;return v===undefined||v===null||v===true||v==="true"};

/* ---------- dispatch board placement (Scheduled / Unscheduled) ---------- */
const BOARD={};let boardBusy={};
async function boardCheck(o){
  if(!o||!o.service_date||!["booked","completed","closed"].includes(o.status))return;
  const k=o.id+"|"+o.service_date;if(boardBusy[k])return;boardBusy[k]=1;
  try{const g=await restCall("crm_dispatch_get",{p:{day:o.service_date}},true);const d=(g&&g.days&&g.days[o.service_date])||{};
    const on=Object.values(d.jobs||{}).some(j=>j&&j.opp===o.id&&j.slot);BOARD[o.id]=on;paintStatus()}catch(_){}
  setTimeout(()=>{delete boardBusy[k]},20000)}
function stateOf(o){const b=["booked","completed","closed"].includes(o.status);if(!b)return "un";if(o.status!=="booked")return "sch";return BOARD[o.id]===true?"sch":BOARD[o.id]===false?"un":"sch"}
window.sfJobBadge=function(o){boardCheck(o);const s=stateOf(o);return `<span id="sf_jst" class="chipg ${s==="sch"?"st-ok sf-sch":""}">${s==="sch"?"Scheduled":"Unscheduled"}</span>`};
/* the second, third ... job of an estimate: its own card on the board of its own day (saved there with xopp and xj) */
const XB={};
window.sfJobBadgeX=function(o,j){const done=["completed","closed"].includes(o.status),k=o.id+"|"+j.id+"|"+j.date,day=/^\d{4}-\d\d-\d\d/.test(j.date||"")?j.date.slice(0,10):"";
  const put=()=>{const b=document.getElementById("sf_jst");if(b&&b.dataset.x===k){const on=done||XB[k]===true;b.className="chipg "+(on?"st-ok sf-sch":"");b.textContent=on?"Scheduled":"Unscheduled"}};
  if(!done&&o.status==="booked"&&day&&!boardBusy[k]){boardBusy[k]=1;restCall("crm_dispatch_get",{p:{day}},true).then(g=>{const d=(g&&g.days&&g.days[day])||{};XB[k]=Object.values(d.jobs||{}).some(x=>x&&x.xopp===o.id&&x.xj===j.id&&x.slot);put()},()=>{});setTimeout(()=>{delete boardBusy[k]},20000)}
  const on=done||XB[k]===true;return `<span id="sf_jst" data-x="${e(k)}" class="chipg ${on?"st-ok sf-sch":""}">${on?"Scheduled":"Unscheduled"}</span>`};
window.sfHeadStatus=function(o,txt){if(o&&o.status==="booked"){boardCheck(o);return BOARD[o.id]===false?"Booked":"Scheduled"}return txt};
function paintStatus(){const o=P&&P.opp;if(!o)return;const b=document.getElementById("sf_jst");
  if(b&&!b.dataset.x){const s=stateOf(o);b.textContent=s==="sch"?"Scheduled":"Unscheduled";b.classList.toggle("st-ok",s==="sch");b.classList.toggle("sf-sch",s==="sch")}
  const h=document.querySelector(".sh-st");if(h&&o.status==="booked"){const i=h.querySelector("i");h.textContent=BOARD[o.id]===false?"Booked":"Scheduled";if(i)h.prepend(i)}}

/* ---------- Smart Action button + menu (replaces SX.bookMenu) ---------- */
const svg={book:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="5" width="16" height="15" rx="1"/><path d="M4 10h16M8 3v4M16 3v4M12 12.500v5M9.500 15h5"/></svg>',
  send:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 7l9 6 9-6"/></svg>',
  ok:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 12l5 5 9-10"/></svg>',
  dn:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>'};
/* a lead that nobody made an estimate for yet: the button is "Create Estimate" */
const rawLead=window.crmRawLead=o=>o.status==="lead"&&!o.sent_at&&(o.extra||{}).created_as!=="opportunity"&&!(num(o.est_total)>0)&&!!window.crmLeadEst;
function stage(o){const x=o.extra||{};if(rawLead(o))return "create";if(o.status==="lead"||o.status==="opportunity")return o.sent_at?"book":"send";if(o.status==="booked")return x.confirmed==="yes"?"confirmed":"confirm";return o.status}
/* A finished job goes on in Accounting, in Smart Moving's order: Mark Completed, Finalize, Close Out Job. The button on the Estimate tab
   says what is next and opens the Accounting tab. Finishing is for the office (admin, dispatch); salespeople see the status only. */
const office=()=>/^(admin|dispatcher|dispatch|office)$/i.test((typeof BOOT!=="undefined"&&BOOT&&BOOT.me&&BOOT.me.role)||""); /* the same roles as in sales.js */
const STG={},ACCL={pending:"Finalize",finalized:"Close Out Job",paid:"Close Out Job",closed:"Open Accounting"},stgBusy={};
function stageCheck(o){if(!office()||o.status!=="completed"||stgBusy[o.id])return;stgBusy[o.id]=1;setTimeout(()=>{delete stgBusy[o.id]},8000);
  restCall("crm_acct",{action:"job",p:{id:o.id}},true).then(d=>{STG[o.id]=d.job.stage;const b=document.querySelector('.sf-m[data-act="sfacc"]');if(b&&P&&P.opp&&P.opp.id===o.id)b.innerHTML=svg.ok+(ACCL[d.job.stage]||"Open Accounting")},()=>{})}
/* called by the Accounting tab each time it is drawn (the header follows in accpay.js) */
window.sfAccSync=d=>{if(d&&d.job)STG[d.job.id]=d.job.stage};
ACT.sfacc=()=>{if(!office())return toast("Only the office (admin or dispatch) can finish a job.",true);ST.otab="accounting";renderOpp();window.scrollTo(0,0)};
ACT.sxmarkclosed=ACT.sxcloseyes=()=>{try{closeModal()}catch(_){}ACT.sfacc()};
function smartAction(){
  const o=P.opp,x=o.extra||{},hold=x.hold,st=stage(o);stageCheck(o);
  const holdItem=["sxhold",hold&&hold.on?"Release Dispatch Slot":"Hold Dispatch Slot"];
  const RE=["sfreopen",svg.ok,"Reopen"];
  const main={create:["sxleadest",svg.send,"Create Estimate"],send:["sendest",svg.send,"Send Estimate"],book:["book",svg.book,"Book"],confirm:["sfconfirm",svg.ok,"Confirm"],confirmed:office()?["book",svg.ok,"Mark Completed","completed"]:null,closed:office()?["sfacc",svg.ok,"Open Accounting"]:null,completed:office()?["sfacc",svg.ok,ACCL[STG[o.id]]||"Open Accounting"]:null,cancelled:RE,lost:RE,bad_lead:RE}[st];
  const items={
    create:[["sfmarklost","Mark Lost"],["sxdup","Duplicate Opportunity"]],
    send:[["book","Book"],holdItem,["preview","Preview Estimate"],["sfmarklost","Mark Lost"],["sxinvoice","Send Invoice"],["sxdup","Duplicate Opportunity"]],
    book:[holdItem,["preview","Preview Estimate"],["sendest","Send Estimate"],["sfmarklost","Mark Lost"],["sxinvoice","Send Invoice"],["sxdup","Duplicate Opportunity"]],
    confirm:[["sfunbook","Unbook"],["preview","Preview Estimate"],["sendest","Send Estimate"],["","Send Invoice"],["sfcustconf","Send Customer Confirmation"],["sxdup","Duplicate Opportunity"],["cjopen","Cancel Job"]],
    confirmed:[["sfunbook","Unbook"],["preview","Preview Estimate"],["sendest","Send Estimate"],["","Send Invoice"],["sfcustconf","Send Customer Confirmation"],["sxdup","Duplicate Opportunity"],["cjopen","Cancel Job"]],
    completed:[["preview","Preview Estimate"],["sendest","Send Estimate"],["sxinvoice","Send Invoice"],["sxdup","Duplicate Opportunity"]]
  }[st]||[["preview","Preview Estimate"],["sxdup","Duplicate Opportunity"]];
  const mb=main?`<button class="sf-m" data-act="${main[0]}" data-s="${main[3]||"booked"}">${main[1]}${main[2]}</button>`:`<span class="sf-m" style="cursor:default">${e((typeof STAT!=="undefined"&&STAT[o.status])||o.status)}</span>`;
  return `<span class="sx-bm sf-sa">${mb}<button class="sf-a" data-act="sxbm" aria-label="More actions">${svg.dn}</button>
   <div id="sxbm" class="sf-menu" role="menu" style="display:none">${items.map(a=>a[0]?`<div role="menuitem" tabindex="0" data-act="${a[0]}" ${a[0]==="book"?'data-s="booked"':""}>${a[1]}</div>`:`<div class="off">${a[1]}</div>`).join("")}</div></span>
   ${hold&&hold.on?`<span class="sf-held" title="Held by ${e(hold.by||"")}">Slot held ${typeof sdate==="function"?sdate(hold.date):hold.date}</span>`:""}`;
}
window.SX=Object.assign(window.SX||{},{bookMenu:smartAction,smartAction});
window.sfSmartAction=smartAction;
/* Escape closes the menu; opened with the keyboard, the first line gets the focus */
document.addEventListener("keydown",ev=>{const m=document.getElementById("sxbm");if(ev.key!=="Escape"||!m||m.style.display==="none")return;m.style.display="none";if(m.contains(document.activeElement)){const b=m.parentElement.querySelector(".sf-a");if(b)b.focus()}});
document.addEventListener("click",ev=>{if(ev.detail||!ev.isTrusted||!ev.target.closest||!ev.target.closest(".sf-a"))return;const m=document.getElementById("sxbm"),f=m&&m.style.display!=="none"&&m.querySelector("[role=menuitem]");if(f)f.focus()});
/* menu items close the menu */
document.addEventListener("click",ev=>{const it=ev.target.closest&&ev.target.closest("#sxbm div[data-act]");if(it){const m=document.getElementById("sxbm");if(m)m.style.display="none"}},true);

/* ---------- Book ---------- */
const _book=ACT.book;
ACT.book=async el=>{
  const s=(el&&el.dataset&&el.dataset.s)||"booked";if(s==="closed")return ACT.sfacc();
  if(s==="completed"){if(!office())return toast("Only the office (admin or dispatch) can mark a job completed.",true);
    if(P.opp.service_date&&P.opp.service_date>BOOT.today)return toast("The move date is "+mdy(P.opp.service_date)+". A job can be completed on its move date or later.",true);
    return dlg(`<h2>Mark this job completed?</h2><p class="sf-p">The job goes to Accounting, Pending Finalize. There you enter the actual hours, finalize the charges and close it out.</p>
     <div class="sf-ft"><button class="sf-b" data-act="closemodal">Cancel</button><button class="sf-b pri" data-act="sfcompgo">Yes, Proceed</button></div>`)}
  if(s!=="booked")return _book(el);
  const o=P.opp,signed=!!(o.signed_at||(o.extra||{}).accepted_at);
  if(!signed){
    return dlg(`<h2>Unable to Book</h2><p class="sf-p" style="color:rgba(0,0,0,.87);font-size:15px">The estimate cannot be booked until the customer has signed and/or agreed to the estimate.</p>
     <div class="sf-ft">${isAdmin()||typeof can==="function"&&can("CanBookBeforeEstimateIsSigned")?`<button class="sf-adm" data-act="sfbookgo" title="For admins and roles that may book before the estimate is signed">Book without a signature</button>`:""}<button class="sf-b" data-act="closemodal">Cancel</button><button class="sf-b pri" data-act="sfsendest">Send Estimate</button></div>`)}
  dlg(`<h2>Book Opportunity?</h2><p class="sf-g">Choose which contact(s) to notify.</p>${contacts(o)}
   <div class="sf-ft"><button class="sf-b" data-act="closemodal">Cancel</button><button class="sf-b pri" data-act="sfbookgo">Yes, Proceed</button></div>`);
};
/* saving the estimate takes a moment. When another job was opened meanwhile, the answer must not book, confirm or unbook that one */
const still=id=>P&&P.opp&&P.opp.id===id||(toast("Nothing was changed: another job was opened too soon. Open the first one and press again.",true),false);
ACT.sfsendest=()=>{closeModal();ACT.sendest()};
/* the status list on the Estimate tab goes the same way, and shows the real status again when a change is not allowed */
const _oppf=CHG.oppf;
CHG.oppf=async function(el){if(!el||el.dataset.f!=="status")return _oppf.apply(this,arguments);const v=el.value,was=P.opp.status;
  if(v==="closed"||(v==="completed"&&was!=="booked")){el.value=was;return was==="completed"||was==="closed"?ACT.sfacc():toast("Book the job first",true)}
  if(v==="completed"){el.value=was;return ACT.book({dataset:{s:v}})}
  /* a finalized or closed job keeps its status until it is reset in Accounting, so the two always agree. When the stage is not known yet, ask first */
  if(was==="closed"||was==="completed"){if(!office()){el.value=was;return toast("This job is finished. Only the office can change its status.",true)}
    const id=P.opp.id;try{STG[id]=(await restCall("crm_acct",{action:"job",p:{id}},true)).job.stage}catch(err){el.value=was;return fail(err)}
    if(!still(id))return;if(STG[id]!=="pending"&&STG[id]!=="upcoming"){el.value=was;return toast("This job is already "+(STG[id]==="closed"?"closed":"finalized")+". Press Reset on its Accounting tab first, then change its status.",true)}}
  const r=await _oppf.apply(this,arguments);if(el.isConnected&&P&&P.opp)el.value=P.opp.status;return r};
ACT.sfcompgo=async el=>{if(el)el.disabled=true;closeModal();const id=P.opp.id;try{if(typeof saveEstimate==="function")await saveEstimate(true)}catch(_){}
  if(!still(id))return;await patchOpp({status:"completed"},"");if(!still(id)||P.opp.status!=="completed")return;STG[id]="pending";ACT.sfacc();toast("Job completed. Press Finalize to enter the final charges.")};
ACT.sfbookgo=async el=>{const on=tickd();if(el)el.disabled=true;closeModal();const id=P.opp.id;try{if(typeof saveEstimate==="function")await saveEstimate(true)}catch(_){}
  if(!still(id))return;await patchOpp({status:"booked"},"Booked");if(P.opp.status==="booked")tell(on,id,"booked")};

/* ---------- Confirm ---------- */
ACT.sfconfirm=()=>{const o=P.opp;let J=[];try{J=[{type:svc(o),date:o.service_date}].concat(typeof EST!=="undefined"&&EST&&Array.isArray(EST.jobs)?EST.jobs:[])}catch(_){}
  const many=J.length>1;
  dlg(`<h2>Confirm Opportunity?</h2>${many?`<p class="sf-p">Choose which job(s) are confirmed.</p>${J.map((j,i)=>`<label class="sf-ct"><span>${e(j.type||svc(o))} ${e(mdy(j.date||o.service_date))}</span><input type="checkbox" class="sf-jb" value="${i}" checked></label>`).join("")}`:`<p class="sf-p">Confirm the ${e(svc(o))} job for ${e(mdy(o.service_date))}?</p>`}
   <p class="sf-g">Choose which contact(s) to notify.</p>${contacts(o)}
   <div class="sf-ft"><button class="sf-b" data-act="closemodal">Cancel</button><button class="sf-b pri" data-act="sfconfirmgo">Yes, Proceed</button></div>`)};
ACT.sfconfirmgo=async el=>{
  /* several jobs on one opportunity: only the ticked ones are confirmed. The first is the move itself, the others keep their own mark */
  const on=tickd(),id=P.opp.id,T=[...document.querySelectorAll(".sf-jb")];if(T.length&&!T.some(x=>x.checked))return toast("Tick at least one job",true);
  if(T.length>1&&Array.isArray(EST.jobs)){T.slice(1).forEach((x,i)=>{if(EST.jobs[i])EST.jobs[i].confirmed=x.checked});const first=T[0].checked;if(!first)closeModal();try{await saveEstimate(true)}catch(_){}if(!still(id))return;if(!first){renderOpp();return toast("Confirmed. The first job is still not confirmed.")}}
  if(el)el.disabled=true;const o=P.opp,ex={...(o.extra||{})};ex.confirmed="yes";
  ex.cust_confirm={status:"confirmed",by:me(),at:new Date().toISOString(),how:"Confirm button"};closeModal();await patchOpp({extra:ex},"Job confirmed");if((P.opp.extra||{}).confirmed==="yes")tell(on,id,"confirmed")};

/* ---------- Unbook ---------- */
const may=p=>typeof can!=="function"||can(p)||(toast("Your role cannot do this. Ask an admin.",true),false);
ACT.sfunbook=()=>may("UnbookJobs")&&dlg(`<h2>Unbook this opportunity?</h2><p class="sf-p">Are you sure you wish to proceed?</p>
  <div class="sf-ft"><button class="sf-b" data-act="closemodal">Cancel</button><button class="sf-b pri" data-act="sfunbookgo">Yes, proceed</button></div>`);
ACT.sfunbookgo=async el=>{if(el)el.disabled=true;const id=P.opp.id,ex={...(P.opp.extra||{})};delete ex.confirmed;delete ex.cust_confirm;closeModal();
  if(EST&&Array.isArray(EST.jobs)&&EST.jobs.some(j=>j.confirmed)){EST.jobs.forEach(j=>delete j.confirmed);try{await saveEstimate(true)}catch(_){}}
  if(!still(id))return;await patchOpp({status:"opportunity",extra:ex},"Unbooked")};

/* ---------- Reopen a cancelled job, a lost quote or a bad lead: back to an open one, not booked, without the old reasons ---------- */
ACT.sfreopen=()=>{const o=P.opp,back=o.sent_at||num(o.est_total)>0?"opportunity":"lead";
  dlg(`<h2>Reopen this ${o.status==="cancelled"?"job":back}?</h2><p class="sf-p">It becomes an open ${back==="lead"?"lead":"opportunity"} again${o.status==="cancelled"?". It is not booked and not on the dispatch board until you book it":""}.</p>
  <div class="sf-ft"><button class="sf-b" data-act="closemodal">Cancel</button><button class="sf-b pri" data-act="sfreopengo" data-s="${back}">Yes, proceed</button></div>`)};
ACT.sfreopengo=async el=>{el.disabled=true;const ex={...(P.opp.extra||{})};["confirmed","cust_confirm","cancel_reason","cancel_note","cancel_by","cancel_at","lost_reason"].forEach(k=>delete ex[k]);closeModal();
  await patchOpp({status:el.dataset.s,extra:ex},"Reopened")};

/* ---------- Mark Lost (one lead, with a reason, like the leads list) ---------- */
let LR=null;
ACT.sfmarklost=async()=>{try{LR=LR||await sapi("lost_reasons",{})}catch(err){return fail(err)}const L=(LR&&LR.lost)||[];
  dlg(`<h2>Mark Lost</h2><label class="sf-l" style="display:block">Lost reason<select id="sf_lr" style="width:100%;margin-top:4px"><option value="">Pick a reason…</option>${L.map(x=>`<option>${e(x)}</option>`).join("")}</select></label>
   <div class="sf-ft"><button class="sf-b" data-act="closemodal">Cancel</button><button class="sf-b pri" data-act="sfmarklostgo">Mark Lost</button></div>`)};
ACT.sfmarklostgo=async el=>{const v=($("#sf_lr")||{}).value;if(!v)return toast("Pick a reason",true);el.disabled=true;
  try{await sapi("bulk",{ids:[P.opp.id],status:"lost",reason:v});closeModal();openOpp(P.opp.id,ST.otab||"estimate");toast("Marked lost")}catch(err){el.disabled=false;fail(err)}};

/* ---------- Send Customer Confirmation: puts the message in the Sales tab text box; you press Send ---------- */
ACT.sfcustconf=()=>{const o=P.opp,x=o.extra||{},t=(SET.templates||[]).find(t=>/customer confirmation/i.test(t.name||""));
  const first=String(o.customer_name||"").trim().split(/\s+/)[0]||"there";
  const body=t&&t.body&&typeof fillTags==="function"&&typeof docContext==="function"?(()=>{try{const ctx=docContext(oppFull(),SET,"");return fillTags(t.body,ctx,false)}catch(_){return ""}})():"";
  const msg=body||`Hi ${first}, this is Elite Furniture Moving confirming your move on ${typeof sdate==="function"?sdate(o.service_date):o.service_date}${x.arrival_window?", "+x.arrival_window:""}. Please reply YES to confirm.`;
  dlg(`<h2>Send Customer Confirmation</h2><p class="sf-g">This message goes into the Text box on the Sales tab. Nothing is sent until you press Send Text there.</p><textarea id="sf_cc" style="width:100%;min-height:110px">${e(msg)}</textarea>
   <div class="sf-ft"><button class="sf-b" data-act="closemodal">Cancel</button><button class="sf-b pri" data-act="sfcustconfgo">Put in Text box</button></div>`)};
ACT.sfcustconfgo=()=>{const v=$("#sf_cc").value;closeModal();ST.otab="sales";renderOpp();setTimeout(()=>{try{ACT.stcomp&&ACT.stcomp({dataset:{t:"text"}})}catch(_){}setTimeout(()=>{const b=document.getElementById("st_body");if(b){b.value=v;b.dispatchEvent(new Event("input",{bubbles:true}));b.focus()}},200)},150)};

/* ---------- Service Date with availability (replaces ACT.smxdate) ---------- */
const SD={};
const rateNote=d=>{const R=Array.isArray(SET.rate_overrides)?SET.rate_overrides:[];const t=R.filter(r=>r.date===d);
  if(t.find(r=>r.type==="closed"))return {closed:true,txt:"Closed"};const r=t.find(r=>r.type==="rate"&&Number(r.rate)>0);
  if(r)return {txt:"$"+Number(r.rate).toFixed(2)+"/cuft"};const h=Number((SET.tariff||{}).hourly_rate)||0;return {txt:h?"$"+h.toFixed(2):""}};
/* movers and trucks with a day off (daysoff.js), so nobody promises a day without them; the % stays the server's */
const offNote=d=>{const L=window.crmDaysOff?Object.values(window.crmDaysOff(d)):[],t=L.filter(x=>x.kind==="truck").length,c=L.length-t;
  return L.length?`<span class="mut sml" style="display:block;text-align:center" title="${e(L.map(x=>x.name).join(", "))}">${[t?t+" truck"+(t===1?"":"s"):"",c?c+" mover"+(c===1?"":"s"):""].filter(Boolean).join(", ")} off</span>`:""};
/* a closed day: only an admin can move a job onto it, also when the date is typed */
const sdShut=()=>!isAdmin()&&SD.d!==SD.d0&&!!rateNote(SD.d).closed;
const okDay=d=>/^20[2-9]\d-\d\d-\d\d$/.test(d||"");
const sdReady=()=>{const ap=document.getElementById("sf_sdok");if(ap)ap.disabled=!(okDay(SD.d)&&!sdShut()&&(SD.d!==SD.d0||SD.w!==SD.w0))};
let SDN=0;
async function sdDraw(){
  sdReady();const my=++SDN;const days=[-2,-1,0,1,2].map(n=>addD(SD.base,n)),W=winList();let L={};
  try{L=(typeof sapi==="function"?await sapi("days_load",{from:days[0],to:days[4]}):null)||{}}catch(_){}
  const box=document.getElementById("sf_days");if(!box||my!==SDN)return;
  box.innerHTML=days.map(d=>{const dt=new Date(d+"T12:00:00"),lab=dt.toLocaleDateString("en-US",{weekday:"short"})+" "+dt.getDate(),rn=rateNote(d),l=L[d]||{},pct=Number(l.pct)||0;
    const tip=l.jobs!=null?`${l.jobs} booked local job${l.jobs===1?"":"s"}, ${Math.round((Number(l.man_hours)||0)*10)/10} of ${Number(l.capacity_man_hours)||0} man-hours${l.locked?". Locked until the empty day next to it has a job.":""}`:"";
    return `<div class="sf-day ${d===SD.d?"on":""}"><div class="sf-dh"><span>${e(lab)}</span><span>${rn.closed?`<span class="sf-cl">Closed</span>`:e(rn.txt)}</span></div>
     ${W.map(w=>`<button class="sf-tile ${d===SD.d&&w===SD.w?"on":""}" data-act="sfsdpick" data-d="${d}" data-w="${e(w)}" ${rn.closed&&!isAdmin()?"disabled":""}>${e(w)}</button>`).join("")}
     <span class="sf-pc ${l.locked?"lock":""}" title="${e(tip)}">${pct}% booked${l.locked?" · LOCKED":""}</span>${offNote(d)}</div>`}).join("");
  sdReady();
}
/* another job than the first keeps its date in the estimate (window.estJob, estimate.js), never on the opportunity */
ACT.smxdate=()=>{const o=P.opp,x=o.extra||{},j=SD.j=window.estJob?window.estJob.cur():null;SD.d0=(j?j.date:o.service_date)||"";SD.w0=(j?j.window:x.arrival_window)||"";SD.d=SD.d0;SD.w=SD.w0;SD.base=SD.d||BOOT.today;
  dlg(`<label class="sf-dl" for="sf_sd">Service Date</label><div class="sf-dt"><input type="date" id="sf_sd" value="${e(SD.d)}" data-chg="sfsddate" aria-label="Service Date"></div>
   <div class="sf-av"><b>Availability</b><span><button data-act="sfsdnav" data-n="-5" aria-label="Earlier days">‹</button><button data-act="sfsdnav" data-n="5" aria-label="Later days">›</button></span></div>
   <div class="sf-days" id="sf_days"><div class="mut sml" style="grid-column:1/-1;padding:20px">Loading…</div></div>
   <div class="sf-ft"><button class="sf-b" data-act="closemodal">Cancel</button><button class="sf-b pri" id="sf_sdok" data-act="sfsdok" disabled>Apply</button></div>`,true);
  sdDraw()};
ACT.sfsdnav=el=>{SD.base=addD(SD.base,+el.dataset.n);sdDraw()};
ACT.sfsdpick=el=>{SD.d=el.dataset.d;SD.w=el.dataset.w;const i=document.getElementById("sf_sd");if(i)i.value=SD.d;sdDraw()};
/* while the year is being typed the box holds dates like 0002-12-30: the days stay as they are and Apply waits */
CHG.sfsddate=el=>{SD.d=el.value;if(okDay(el.value)){SD.base=el.value;sdDraw()}else{document.querySelectorAll("#sf_days .on").forEach(x=>x.classList.remove("on"));sdReady()}};
ACT.sfsdok=async el=>{if(!okDay(SD.d))return toast("Pick a date",true);if(sdShut())return toast("This day is closed. Ask an admin to open it.",true);el.disabled=true;if(SD.j){closeModal();if(window.estJob.put(SD.j.id,{date:SD.d,window:SD.w}))toast("Changes saved!");return}const ex={...(P.opp.extra||{}),...(SD.w?{arrival_window:SD.w}:{})};closeModal();
  await patchOpp({service_date:SD.d,extra:ex},"Changes saved!")};
ACT.smxdateok=ACT.sfsdok;
/* ---------- End date: its own small window like the service date (it opened the whole "Edit job details" block). What Smart Moving opens here was not looked at ---------- */
const ED={};
const edWrong=v=>okDay(v)&&!!ED.from&&v<ED.from;
ACT.smxenddate=()=>{const o=P.opp,j=ED.j=window.estJob?window.estJob.cur():null;ED.from=(j?j.date:o.service_date)||"";ED.v0=(j?j.end_date:(o.extra||{}).end_date)||"";
  dlg(`<label class="sf-dl" for="sf_ed">End Date</label><div class="sf-dt"><input type="date" id="sf_ed" value="${e(ED.v0)}" ${ED.from?`min="${e(ED.from)}"`:""}></div><div class="sf-er" id="sf_eder" role="alert" hidden>The end date is before the service date (${e(mdy(ED.from))}).</div>
   <div class="sf-ft"><button class="sf-b" data-act="closemodal">Cancel</button><button class="sf-b pri" id="sf_edok" data-act="sfedok" disabled>Apply</button></div>`)};
document.addEventListener("input",ev=>{if(ev.target.id!=="sf_ed")return;const v=ev.target.value,bad=edWrong(v);document.getElementById("sf_eder").hidden=!bad;document.getElementById("sf_edok").disabled=!okDay(v)||bad||v===ED.v0});
ACT.sfedok=async el=>{const v=(document.getElementById("sf_ed")||{}).value;if(!okDay(v)||edWrong(v)||el.disabled)return;el.disabled=true;closeModal();
  if(ED.j){if(window.estJob.put(ED.j.id,{end_date:v}))toast("Changes saved!");return}await patchOpp({extra:{...(P.opp.extra||{}),end_date:v}},"Changes saved!")};
})();
