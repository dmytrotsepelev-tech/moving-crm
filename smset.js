/* Settings, laid out like Smart Moving's Settings (same menu, same page titles, tables, switches and side panels).
   Data: crm_sm_settings() = read-only copy of every Smart Moving settings page (sm_reference kind "sms", copied with
   tools/sm-settings-sync.js; secrets are blanked by a database trigger). Edits are the CRM's own and are saved in
   crm_settings as "smx:<page>". Pages that already drive the CRM (company, users, payments, documents, tariff, roles,
   automation...) keep their working editors, shown in the same frame. Nothing here sends anything to customers.
   Loads after settings.js and before admin.js. */
(function(){
"use strict";
if(typeof VIEWS==="undefined")return;
const PREV=VIEWS.settings; /* settings.js page (working editors) */
let SMS=null,SMS_AT=0,SMQ="";
const load=async force=>{if(SMS&&!force&&Date.now()-SMS_AT<30*60e3)return SMS;try{SMS=await restCall("crm_sm_settings",{keys:null},true)}catch(e){SMS=SMS||{}}SMS_AT=Date.now();return SMS};
const pageOf=r=>(SMS&&SMS["page:"+r])||null;
/* Smart Moving route -> settings.js key for pages that already work in the CRM */
const WORKING={"payment-gateways":"payments","roles-permissions":"roles","automation-rules":"automation",
 "move-room-size":"sizes","inventory":"inventory","document-library":"docs","customer-portal-common":"portal","tariffs":"tariff",
 "trucks":"fleet","crew-members":"crew","quote-form":"embedform","javascript-form":"jsform","integrations":"integrations","text-message-usage":"smsusage",
 "sales-scripts":"scripts","additional-services":"services","deposits":"deposits","valuation":"valuation",
 "arrival-windows":"windows","property-types":"property","sales-templates":"templates","referral-source":"sources","crm-email":"email"};
const OWN={},HEAD={},PRE={},PRET={}; /* route -> async renderer (custom Smart Moving-style pages) */
const hum=k=>String(k).replace(/Url$/,"").replace(/CommaDelimited$/,"").replace(/([a-z0-9])([A-Z])/g,"$1 $2").replace(/^./,c=>c.toUpperCase()).replace(/\bSms\b/g,"SMS").replace(/\bId\b/g,"ID");
const isHiddenKey=k=>/^(id|.*Id|.*Ids|sortOrder|deletedAtUtc|createdAtUtc|lastModified.*|companyId|branchId|concurrencyStamp|rowVersion|isStatic|canEdit|canDelete|usedByCount)$/.test(k);
const ckey=r=>"smx:"+r;
const edited=r=>SET[ckey(r)];
const tog=(on,attrs="")=>`<label class="sx-tog"><input type="checkbox" ${on?"checked":""} ${attrs}><i></i></label>`;
const fmtVal=v=>v===true?'<span class="sx-ck">✓</span>':v===false||v==null?"":Array.isArray(v)?esc(v.map(x=>typeof x==="object"?(x.name||x.description||""):x).filter(Boolean).join(", ")):typeof v==="object"?esc(v.fullAddress||v.name||v.description||""):/^\+1\d{10}$/.test(String(v))?esc(String(v).replace(/^\+1(\d{3})(\d{3})(\d{4})$/,"($1) $2-$3")):esc(String(v));
/* the main data of a page: the GET answer that holds the most */
function mainData(pg){if(!pg||!pg.data)return null;const ks=Object.keys(pg.data).filter(k=>!/^\/select-lists\//.test(k));if(!ks.length)return null;ks.sort((a,b)=>JSON.stringify(pg.data[b]).length-JSON.stringify(pg.data[a]).length);return {path:ks[0],v:pg.data[ks[0]]}}
const single=t=>String(t||"").replace(/(ch|sh|x|ss)es$/i,"$1").replace(/ies$/,"y").replace(/s$/,"");
const nameOf=o=>o&&(o.name||o.description||o.displayName||o.title||o.label||"");
/* Smart Moving's own words on each page (copied labels, headers, buttons) */
const UI=r=>(SMS&&SMS["ui:"+splitR0(r)])||null;
const splitR0=rr=>String(rr).split("|")[0];
const STOP=new Set(["is","the","a","an","of","to","for","on","in","and","by","default","enabled","list","comma","delimited","settings","setting","id","url"]);
const words=t=>String(t).replace(/([a-z0-9])([A-Z])/g,"$1 $2").toLowerCase().replace(/[^a-z0-9 ]+/g," ").split(/\s+/).filter(w=>w&&!STOP.has(w)).map(w=>w.replace(/s$/,""));
function smWord(r,k,pool){const u=UI(r);const list=(pool==="th"?(u&&u.th):(u&&[...(u.labels||[]),...(u.toggles||[])]))||[];const kw=words(k);if(!kw.length||!list.length)return null;
 let best=null,bs=0;list.forEach(l=>{const lw=words(l);if(!lw.length)return;const hit=kw.filter(w=>lw.includes(w)).length;const sc=hit/Math.max(kw.length,lw.length*0.6);if(hit&&sc>bs){bs=sc;best=l}});return bs>=0.5?best.replace(/\s*(info|help_outline|ⓘ)\s*$/i,""):null}
let USED=null;/* labels already given out on this form, so two fields never share one */
function smWordU(r,k){const u=UI(r);const list=(u&&[...(u.labels||[]),...(u.toggles||[])])||[];const kw=words(k);if(!kw.length||!list.length)return null;
 let best=null,bs=0;list.forEach(l=>{if(USED&&USED.has(l))return;const lw=words(l);if(!lw.length)return;const hit=kw.filter(w=>lw.includes(w)).length;const sc=hit/Math.max(kw.length,lw.length*0.6);if(hit&&sc>bs){bs=sc;best=l}});if(bs>=0.5){USED&&USED.add(best);return best.replace(/\s*(info|help_outline|ⓘ)\s*$/i,"")}return null}
const LBL=(r,k)=>smWordU(r,k)||hum(k);
/* order a form's fields the way Smart Moving's page lists them */
function smOrder(r,keys){const u=UI(r);const list=(u&&u.labels)||[];if(!list.length)return keys;const save=USED;USED=new Set();const pos={};
 keys.forEach(k=>{const w=smWordU(r,k);pos[k]=w?list.findIndex(l=>l.replace(/\s*(info|help_outline|ⓘ)\s*$/i,"")===w):-1});USED=save;
 return keys.map((k,i)=>[k,i]).sort((a,b)=>{const pa=pos[a[0]]<0?999+a[1]:pos[a[0]],pb=pos[b[0]]<0?999+b[1]:pos[b[0]];return pa-pb}).map(x=>x[0])}
function cols(arr){const c=[];const first=arr.find(x=>x&&typeof x==="object")||{};
 ["name","description","displayName","title","label"].forEach(k=>{if(k in first&&!c.length)c.push(k)});
 Object.keys(first).forEach(k=>{if(c.length<5&&!c.includes(k)&&!isHiddenKey(k)){const v=first[k];if(v==null||typeof v!=="object"||Array.isArray(v))if(String(v??"").length<60)c.push(k)}});return c}
/* ---------- generic Smart Moving page from its copied data ---------- */
function thCols(r,arr){const u=UI(r);if(r.includes("|")||!u||!(u.th||[]).length)return null;const first=arr.find(x=>x&&typeof x==="object");if(!first)return null;
 const keys=Object.keys(first).filter(k=>!isHiddenKey(k)||/^is[A-Z]/.test(k));const out=[],heads={};
 u.th.filter(t=>t&&t.length<40).forEach(t=>{const tw=words(t);let best=null,bs=0;keys.forEach(k=>{if(out.includes(k))return;const kw=words(k);const hit=tw.filter(w=>kw.includes(w)).length;const sc=hit/Math.max(tw.length,kw.length);if(hit&&sc>bs){bs=sc;best=k}});if(best&&bs>=0.34){out.push(best);heads[best]=t}});
 return out.length>=Math.min(2,u.th.length)?{cols:out,heads}:null}
function listCard(r,arr,opts={}){const tc=!opts.cols&&thCols(r,arr);if(tc){opts=Object.assign({},opts,{cols:tc.cols,heads:Object.assign({},tc.heads,opts.heads||{})})}const cs=opts.cols||cols(arr);const u=UI(r);const pool=u?[...(u.links||[]),...(u.buttons||[])]:[];const smAdd=!r.includes("|")&&u&&pool.find(x=>pool.filter(y=>y===x).length===1&&!/override/i.test(x)&&/^(\+|⊕|add_circle|add)?\s*(Add|New|Create)\b/i.test(x));const add=opts.add||(smAdd&&smAdd.replace(/^(\+|⊕|add_circle_outline|add_circle|add)\s*/i,""))||("Add "+(opts.item||"New"));
 return `<div class="sx-card"><div class="sx-ch"><span class="mut sml">${arr.length} item${arr.length===1?"":"s"}</span><span class="sp"></span>${opts.noadd?"":`<a class="sx-lnk" data-act="sxrow" data-r="${esc(r)}" data-i="-1">⊕ ${esc(add)}</a>`}</div>
  <table class="sx-t"><thead><tr><th style="width:26px"></th>${cs.map(c=>`<th>${esc((opts.heads&&opts.heads[c]||smWord(r,c,"th")||hum(c)).toUpperCase())}</th>`).join("")}<th style="width:34px"></th></tr></thead><tbody>
  ${arr.map((o,i)=>`<tr><td class="sx-g">☰</td>${cs.map((c,ci)=>`<td>${ci===0?`<a class="sx-name" data-act="sxrow" data-r="${esc(r)}" data-i="${i}">${fmtVal(o[c])||"(no name)"}</a>`:fmtVal(o[c])}</td>`).join("")}<td><button class="sx-kb" data-act="sxkb" data-r="${esc(r)}" data-i="${i}">⋮</button></td></tr>`).join("")||`<tr><td colspan="${cs.length+2}" class="mut" style="text-align:center;padding:18px">No items yet</td></tr>`}</tbody></table></div>`}
let CUR_R="";
function field(k,v,path){const id=`data-p="${esc(path)}"`;const hum=kk=>LBL(CUR_R,kk);
 if(typeof v==="boolean")return `<div class="sx-fr"><span>${esc(hum(k))}</span>${tog(v,id+' data-t="b"')}</div>`;
 if(typeof v==="number")return `<label class="sx-f">${esc(hum(k))}<input type="number" step="any" value="${esc(v)}" ${id} data-t="n"></label>`;
 if(v==null||typeof v==="string"){const long=v&&String(v).length>90;return long||/body|html|text|message|template|content/i.test(k)&&v&&String(v).length>40?`<label class="sx-f sx-w">${esc(hum(k))}<textarea ${id} data-t="s" style="min-height:${String(v).length>500?260:90}px">${esc(v||"")}</textarea></label>`:`<label class="sx-f">${esc(hum(k))}<input value="${esc(v||"")}" ${id} data-t="s"></label>`}
 if(Array.isArray(v)){if(v.every(x=>x==null||typeof x!=="object"))return `<label class="sx-f sx-w">${esc(hum(k))}<input value="${esc(v.join(", "))}" ${id} data-t="a"></label>`;if(!path.includes("."))return "";return `<div class="sx-sub"><div class="sx-subh">${esc(hum(k))}</div><div class="mut sml">${v.length} item${v.length===1?"":"s"}: ${esc(v.map(nameOf).filter(Boolean).slice(0,12).join(", "))}</div></div>`}
 if(typeof v==="object"){return `<div class="sx-sub"><div class="sx-subh">${esc(hum(k))}</div><div class="sx-grid">${Object.keys(v).filter(x=>!isHiddenKey(x)).map(x=>field(x,v[x],path+"."+x)).join("")}</div></div>`}
 return ""}
function formCard(r,obj){CUR_R=r;const ks=smOrder(r,Object.keys(obj).filter(k=>!isHiddenKey(k)));USED=new Set();const h=`<div class="sx-card sx-form"><div class="sx-grid1">${ks.map(k=>field(k,obj[k],k)).join("")}</div></div>`;USED=null;return h}
const setPath=(o,p,v)=>{const ks=p.split(".");let c=o;ks.slice(0,-1).forEach(k=>{if(c[k]==null||typeof c[k]!=="object")c[k]={};c=c[k]});c[ks[ks.length-1]]=v};
const readFields=(root,base)=>{const o=JSON.parse(JSON.stringify(base||{}));root.querySelectorAll("[data-p]").forEach(el=>{const t=el.dataset.t;let v=t==="b"?el.checked:t==="d8"?(el.value?Number(el.value.replace(/-/g,"")):null):t==="n"?(el.value===""?null:Number(el.value)):t==="a"?el.value.split(",").map(x=>x.trim()).filter(Boolean):el.value;setPath(o,el.dataset.p,v)});return o};
/* current value of a page: CRM edit if any, else the Smart Moving copy */
function cur(r){const e=edited(r);if(e!==undefined)return e;const m=mainData(pageOf(r));return m?m.v:null}
async function generic(r){const pg=pageOf(r),v=cur(r);
 if(v==null)return `<div class="sx-card mut">This page had no settings in Smart Moving.</div>`;
 if(Array.isArray(v))return listCard(r,v,{item:single(labelOf(r))});
 if(typeof v==="object"){const arrs=Object.keys(v).filter(k=>Array.isArray(v[k])&&v[k].some(x=>x&&typeof x==="object"));const rest=Object.keys(v).filter(k=>!arrs.includes(k)&&!isHiddenKey(k));
  return (rest.length?formCard(r,v):"")+arrs.map(k=>`<div class="sx-subh" style="margin:6px 0 8px">${esc(hum(k))}</div>`+listCard(r+"|"+k,v[k],{item:"Row"})).join("")}
 return `<div class="sx-card">${esc(String(v))}</div>`}
const SAVEBAR=r=>"";
const saveTop=r=>`<button class="btn sx-save" data-act="sxsave" data-r="${esc(r)}">Save Changes</button>`;
/* ---------- custom pages ---------- */
/* Lead Status */
OWN["lead-statuses"]=async r=>{const v=cur(r)||[];const use=SET["smx:lead-statuses:on"]!==false;
 return `<div class="sx-card" style="max-width:470px"><div class="sx-ch">${tog(use,'data-chg="sxuse" data-k="smx:lead-statuses:on"')}<b style="margin-left:10px;font-weight:500;font-size:14px">Use custom lead statuses?</b><span class="sp"></span><a class="sx-lnk" data-act="sxrow" data-r="${r}" data-i="-1">⊕ Add Lead Status</a></div>
  <table class="sx-t"><thead><tr><th style="width:26px"></th><th>LEAD STATUS</th><th style="width:70px">DEFAULT</th><th style="width:30px"></th></tr></thead><tbody>${v.map((s,i)=>`<tr><td class="sx-g">☰</td><td><a class="sx-name" data-act="sxrow" data-r="${r}" data-i="${i}">${esc(s.name)}</a></td><td>${s.isDefault?'<span class="sx-ck">✓</span>':""}</td><td><button class="sx-kb" data-act="sxkb" data-r="${r}" data-i="${i}">⋮</button></td></tr>`).join("")}</tbody></table></div>`};
/* simple name lists */
["bad-lead-reasons","lead-lost-reasons","job-cancellation","parking-options","regions","job-attributes","claims/statuses","claims/commodities","claims/complaint-types","claims/settlement-types","tags","smart-reputation/affiliate-tags"].forEach(r=>{OWN[r]=OWN[r]||(async rr=>{const v=cur(rr);if(!Array.isArray(v))return generic(rr);const k=v.length&&("name" in v[0]?"name":"description" in v[0]?"description":null);return listCard(rr,v,{cols:k?[k]:undefined,heads:k?{[k]:"NAME"}:undefined,item:"New"})})});
/* Referral Sources (the CRM's own editor is used instead: it keeps the rate and marketing spend the reports use) */
OWN["referral-source-sm"]=async r=>{const v=(cur(r)||[]).filter(x=>!x.deletedAtUtc);return listCard(r,v,{cols:["description","isLeadProvider","isPublic","affiliateCount"],heads:{description:"REFERRAL SOURCE",isLeadProvider:"LEAD PROVIDER",isPublic:"SHOWN ON WEB FORM",affiliateCount:"AFFILIATES"},add:"Add Referral Source"})};
/* Email / SMS Templates */
const TRIG=()=>(SMS&&SMS.triggers)||{list:[],detail:[]};
const tplOn=id=>!!(SET.tpl_on||{})[id];
const tplEdit=id=>(SET.tpl_edit||{})[id]||null;
/* what makes each template go out, in the CRM's words (the CRM event the sender listens for) */
const CRM_EVENT={"New Estimate Received":"lead.created → sales users","New Estimate Request Response":"lead.created from a lead provider or the website form → customer","Card on File Saved Customer Notification":"portal.card_saved → customer","Customer Confirmation Request":"button: Request confirmation (Dispatch / job)","Customer Payment Made":"payment.received → sales person","Customer Submitted Inventory":"portal.inventory_submitted → sales person","Document Completed Customer Notification":"document.signed → customer","Document Signed":"document.signed → sales person","E-Check Payment Failed":"payment.echeck_failed","Estimate Accepted":"estimate.accepted → sales person","Estimate Signed / Accepted Customer Notification":"estimate.accepted → customer","Job Cancelled":"button: Cancel job (choose to notify)","Job Confirmed":"button: Confirm job (choose to notify)","Job Reminder":"schedule: before the move date","Job Rescheduled":"button: Reschedule (choose to notify)","New Email or SMS Reply":"inbound reply → assigned user","Opportunity Booked":"button: Book (choose to notify)","Request Inventory":"button: Request inventory","Send Document":"button: Send document","Send Quote":"button: Send quote","Valuation Selection Made":"portal.valuation_selected","Job Completed":"job.completed → customer","Move Review Survey":"job.completed → customer (review request)","Payment Receipt":"button: Send receipt","Send Invoice":"button: Send invoice","Event Cancelled - Customer Notification":"calendar.event_cancelled → customer","Event Cancelled - User Notification":"calendar.event_cancelled → user","Event Scheduled - Customer Notification":"calendar.event_scheduled → customer","Event Scheduled - User Notification":"calendar.event_scheduled → user","Affiliate Welcome":"affiliate.created → affiliate",
 "Crew Job Notification":"dispatch.published → text to each crew member and helper on that day's jobs, with job time and address",
 "Crew Cancellation Notice":"job.cancelled → crew members assigned to the job",
 "Crew En Route Notification":"crew app: En route tapped → customer",
 "Customer Inventory Submitted":"portal.inventory_submitted → distribution list","Review Notification":"review.low_received → distribution list",
 "E-Check Auto-Charge Failed Notification":"storage.echeck_failed → customer","Paid Invoice Notification":"storage.invoice_paid → customer","Unpaid Invoice Notification":"storage.invoice_due → customer","Send Storage Portal":"button: Send storage portal",
 "Claim Acknowledgement":"claim.acknowledged → customer","Claim Closure":"claim.closed → customer","Claim Form":"button: Send claim form"};
/* same name in two categories (Distribution Lists copies) */
const CRM_EVENT_CAT={"Distribution Lists|Document Signed":"document.signed → distribution list","Distribution Lists|Estimate Accepted":"estimate.accepted → distribution list","Distribution Lists|Job Cancelled":"job.cancelled → distribution list","Distribution Lists|Opportunity Booked":"job.booked → distribution list","Storage|Payment Receipt":"button: Send storage receipt"};
const evOf=t=>CRM_EVENT_CAT[t.categoryName+"|"+t.name]||CRM_EVENT[t.name]||(/crew|helper|foreman|dispatch/i.test(t.categoryName+" "+t.name)?"dispatch.crew_assigned / dispatch.published → crew member":(t.isAutomatic?"automatic: "+(t.description||""):"button: "+t.name));
OWN["email-and-sms-templates"]=async r=>{const T=TRIG();const list=T.list&&T.list.length?T.list:((mainData(pageOf(r))||{}).v||[]);
 if(ST.tplid){const t=list.find(x=>x.id===ST.tplid);if(t)return tplEditor(t)}
 const cats=[];list.forEach(t=>{let c=cats.find(x=>x.n===t.categoryName);if(!c)cats.push(c={n:t.categoryName,o:t.categoryOrder,items:[]});c.items.push(t)});cats.sort((a,b)=>(a.o||0)-(b.o||0));
 const on=list.filter(t=>tplOn(t.id)).length;
 return `<div class="sx-note">Smart Moving still sends these, so every switch here is <b>off</b> and the CRM sends nothing (${on} on). The grey line under each template says what action sends it; when Smart Moving is turned off, switch a template on here and the CRM will send it on that action.</div>`+
  cats.map(c=>`<div class="sx-card sx-tc"><div class="sx-cat">${esc(c.n)}</div>${c.items.map(t=>{const e=tplEdit(t.id);const kind=(t.emailEnabled&&t.smsEnabled?"Email and SMS":t.smsEnabled?"SMS only":"Email only");
   return `<div class="sx-trow"><div style="flex:1"><a class="sx-tn" data-act="sxtpl" data-id="${esc(t.id)}">${esc(t.name)}</a> ${t.isAutomatic?'<span class="sx-auto" title="Sent automatically">⟳</span>':""}<div class="sx-td">${esc(t.description||"")}</div>
    <div class="sx-tm">${esc(kind)}, ${e?"edited in the CRM "+esc(fd(e.at)):t.lastEditedByUserDisplayName?"edited by "+esc(t.lastEditedByUserDisplayName)+" "+esc(new Date(t.lastEditedAtUtc).toLocaleDateString("en-US",{month:"numeric",day:"numeric",year:"2-digit"})):"never edited"} · <span title="Smart Moving: ${t.isEnabled?"on":"off"}">Smart Moving ${t.isEnabled?"on":"off"}</span></div>
    <div class="sx-ev">Sent when: ${esc(evOf(t))}</div></div>${tog(tplOn(t.id),`data-chg="sxtplon" data-id="${esc(t.id)}" title="CRM sends this"`)}</div>`}).join("")}</div>`).join("")};
const fd=s=>{try{return new Date(s).toLocaleDateString("en-US",{month:"short",day:"numeric"})}catch(_){return ""}};
const SAMPLE={"@FirstName":"Alex","@LastName":"Smith","@FullName":"Alex Smith","@CompanyName":"Elite Furniture Moving","@CompanyPhone":"(619) 731-0745","@ServiceDate":"12/20/2026","@JobDate":"12/20/2026","@JobType":"Moving","@ReferralSource":"Website","@LeadPhone":"(619) 555-0100","@OriginAddress":"National City, CA","@DestinationAddress":"San Diego, CA","@SalesPersonName":"Eugene","@ArrivalWindow":"8am-10am arrival","@QuoteNumber":"17277","@EstimateLink":"https://booking.elitefurnituremoving.com/...","@BranchDispatchLocation":"1720 Cleveland Avenue, National City","@CalculatedArrivalTime":"7:30 AM","@JobCountForDay":"2","@DispatchNotes":"","@RecipientFirstName":"Alex","@CrewArrivalDuration":"20"};
const fillSample=s=>String(s||"").replace(/@[A-Za-z]+/g,m=>SAMPLE[m]!==undefined?SAMPLE[m]:m);
function tplDetail(t){const d=(TRIG().detail||[]).find(x=>x&&(x.triggerId||x.id)===t.id)||{};const e=Object.assign({},tplEdit(t.id)||{},ST.tpldraft&&ST.tpldraft.id===t.id?ST.tpldraft:{});
 const pick=(...ks)=>{for(const k of ks){const v=k.split(".").reduce((o,x)=>o&&o[x],d);if(v!=null&&v!=="")return v}return ""};
 return {subject:e.subject??pick("emailSubject","subject","emailTemplate.subject","template.subject"),body:e.body??pick("emailBody","body","emailTemplate.body","template.body","htmlBody"),sms:e.sms??pick("smsBody","smsMessage","smsTemplate.body","sms","textMessage"),raw:d}}
function tplEditor(t){const x=tplDetail(t);const tab=ST.tpltab||"email";
 return `<div class="sx-ed"><div class="sx-edh"><a class="sx-back" data-act="sxtpl" data-id="">‹</a><b>${esc(t.name)}</b><span class="sp"></span><span class="mut sml" style="margin-right:12px">Test sends are off while Smart Moving runs</span>${saveTop("tpl:"+t.id)}</div>
  <div class="sx-card" style="padding:0"><div class="sx-edbar"><span class="mut">Subject:</span> <input id="sx_tsub" value="${esc(x.subject)}" ${t.emailEnabled?"":"disabled"}><span class="sp"></span><span class="mut sml">${t.emailEnabled&&t.smsEnabled?"Email &amp; SMS":t.smsEnabled?"SMS":"Email"}</span>
   ${["email","sms","preview"].map(k=>`<a class="sx-tab ${tab===k?"on":""}" data-act="sxtpltab" data-k="${k}">${k==="email"?"Email Editor":k==="sms"?"SMS Editor":"Preview"}</a>`).join("")}</div>
   <div style="padding:14px">${tab==="email"?`<div class="mut sml" style="margin-bottom:6px">HTML. Keep the @tokens; they are filled in when it is sent.</div><textarea id="sx_tbody" style="min-height:380px;font-family:ui-monospace,Menlo,monospace;font-size:12px">${esc(x.body)}</textarea>`
   :tab==="sms"?`<textarea id="sx_tsms" style="min-height:160px">${esc(x.sms)}</textarea><div class="mut sml">${String(x.sms||"").length} characters</div>`
   :`<div class="sx-prev"><div class="mut sml">Subject: <b>${esc(fillSample(x.subject))}</b></div><div class="sx-mail">${fillSample(x.body).replace(/<script[\s\S]*?<\/script>/gi,"")}</div>${x.sms?`<div class="sx-bub">${esc(fillSample(x.sms))}</div>`:""}</div>`}</div></div>
  <div class="sx-ev" style="margin-top:8px">Sent when: ${esc(evOf(t))}. CRM sending: ${tplOn(t.id)?"<b>on</b>":"off"}.</div></div>`}
/* Company Details: the parts of Smart Moving's page the CRM form doesn't have (time zone, currency, SMS number, business hours, holidays) */
const DAYS=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const t12=t=>{if(!t)return "";const [h,m]=t.split(":").map(Number);return ((h%12)||12)+":"+String(m).padStart(2,"0")+" "+(h<12?"AM":"PM")};
OWN["company"]=async r=>{const pg=pageOf("company");const v=cur("company")||{};const a=v.address||{};const C=SET.company||{};const bh=v.businessHours||{};const hol=(pg&&pg.data&&pg.data["/select-lists/holidays?country=US"])||[];const tz=(pg&&pg.data&&pg.data["/select-lists/time-zones"])||[];
 const picked=new Set(((bh.holidaySettings||{}).americaHolidays)||[]);const sms=String(v.smsNumber||"").replace(/^\+1(\d{3})(\d{3})(\d{4})$/,"($1) $2-$3");
 const times=[];for(let h=0;h<24;h++)for(const m of [0,15,30,45])times.push(String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+":00");
 const tsel=(p,val)=>`<select data-p="${p}">${times.map(t=>`<option value="${t}" ${t===val?"selected":""}>${t12(t).replace(/^(\d):/,"0$1:")}</option>`).join("")}</select>`;
 const inp=(p,l,val,o={})=>`<label class="sx-f ${o.w?"sx-w":""}">${esc(l)}${o.req?" *":""}<input data-p="${p}" value="${esc(val==null?"":val)}" ${o.ph?`placeholder="${esc(o.ph)}"`:""}>${o.hint?`<span class="sx-hint">${esc(o.hint)}</span>`:""}</label>`;
 return `<div class="sx-card sx-co sx-cod"><div class="sx-ch"><b>Company Details</b></div>
  <div class="sx-grid2">${inp("name","Company Name",v.name||C.name,{req:1,w:1})}${inp("phoneNumber","Phone Number",v.phoneNumber||C.phone,{req:1})}<label class="sx-f">System SMS Number<span class="sx-lock"><i>🔒</i><input value="${esc(sms)}" disabled></span></label>
  ${inp("stateLicenseNumber","State License Number (optionally incl. label)",v.stateLicenseNumber||C.license,{req:1,hint:"Example: 'DMV: 123456789'"})}<label class="sx-f">Time Zone *<select data-p="ianaTzdbTimeZone">${(tz.length?tz:[{id:v.ianaTzdbTimeZone,name:v.ianaTzdbTimeZone}]).map(z=>`<option value="${esc(z.id)}" ${z.id===v.ianaTzdbTimeZone?"selected":""}>${esc(z.name)}</option>`).join("")}</select></label></div>
  <div class="sx-addr">Address :</div><div class="sx-grid2">${inp("address.street","Street",a.street)}${inp("address.city","City",a.city)}${inp("address.state","State",a.state)}${inp("address.zipCode","Zip Code",a.zipCode)}${inp("websiteAddress","Website Address",v.websiteAddress||C.website,{req:1,w:1})}</div>
  <div class="sx-sep"></div><div class="sx-subh">Hours of Operation</div><div class="sx-hours">${DAYS.map(d=>{const k=d.toLowerCase()+"Settings";const x=bh[k]||{};const p="businessHours."+k;
   return `<div class="sx-hr"><b>${d}</b><label class="sx-chk"><input type="checkbox" data-p="${p}.isClosed" ${x.isClosed?"checked":""}> Closed</label>${tsel(p+".openingTime",x.openingTime||"08:00:00")}<span>-</span>${tsel(p+".closingTime",x.closingTime||"20:00:00")}</div>`}).join("")}</div>
  <div class="sx-subh" style="margin-top:14px">Holidays</div><div class="mut sml" style="margin-bottom:8px">Automatically adjust hours of operation for the following holidays:</div>
  <div class="sx-hol1"><label class="sx-chk"><input type="checkbox" data-act="sxholall" ${hol.length&&hol.every(h=>picked.has(h.id))?"checked":""}> Select All Holidays</label>${hol.map(h=>`<label class="sx-chk"><input type="checkbox" data-hol="${esc(h.id)}" ${picked.has(h.id)?"checked":""}> ${esc(h.name)}</label>`).join("")}</div></div>
  <div class="sx-card sx-co sx-cod"><div class="sx-ch"><b>CRM only</b><span class="mut sml" style="margin-left:6px">Smart Moving has no such fields</span></div><div class="sx-grid2">
  <label class="sx-f">Company Email (shown on documents)<input data-c="email" value="${esc(C.email||"")}"></label><label class="sx-f">CRM website address (for customer estimate links)<input data-c="portal_base" value="${esc(C.portal_base||"")}"></label>
  <label class="sx-f">Currency<select data-p="currency">${["USD","CAD"].map(c=>`<option ${c===(v.currency||"USD")?"selected":""}>${c}</option>`).join("")}</select></label><label class="sx-f">Customer Portal URL (Smart Moving's)<input data-p="customerPortalUrl" value="${esc(v.customerPortalUrl||"")}"></label></div></div>`};
HEAD["company"]=()=>`<button class="btn sx-save" data-act="sxco">Save Changes</button>`;
/* ---------- shell ---------- */
const DESC={"lead-statuses":"Configure custom lead statuses for use in estimates. These work alongside SmartMoving's built-in statuses.","email-and-sms-templates":"Customize your templates","referral-source":"Where your leads come from. Lead providers send leads in on their own.","bad-lead-reasons":"Reasons a lead can be marked as bad.","lead-lost-reasons":"Reasons a lead can be marked as lost.","job-cancellation":"Reasons a job can be cancelled."};
const GSTART=[["Company Settings","company"],["Estimates","estimate-common"],["Tariffs","tariffs"],["Sales","sales-common"],["Customer Portal","customer-portal-common"],["Smart Reputation","smart-reputation-settings/crew-review-bonuses"],["Forms & Documents","document-library"],["Dispatch","dispatch-common"],["Claims","claims/general-settings"],["Crew App","crew-app-general-settings"],["Storage","storage/common"],["Accounting & Profitability","accounting-common"],["Integrations","integrations"],["Workflow Automation","workflow-automation/automation-rules"],["1.0 Legacy Settings","additional-services"]];
let MENU=null;
function groups(){if(MENU)return MENU;const flat=[];((SMS&&SMS.menu)||[]).forEach(g=>g.items.forEach(i=>flat.push(i)));const out=[];let curg=null;
 flat.splice(Math.max(0,flat.findIndex(i=>i.u==="/settings/email-and-sms-templates")+1),0,{u:"/settings/crm-email",l:"Email (info@ mailbox)"});
 flat.forEach(i=>{const r=i.u.replace("/settings/","");const st=GSTART.find(x=>x[1]===r);if(st||!curg)out.push(curg={g:st?st[0]:"Company Settings",items:[]});curg.items.push(i)});return MENU=flat.length?out:[]}
const groupOf=r=>{const g=groups().find(g=>g.items.some(i=>i.u==="/settings/"+r));return g?g.g:""};
const labelOf=r=>{for(const g of groups())for(const i of g.items)if(i.u==="/settings/"+r)return i.l;return ""};
function menuHtml(sel){const m=groups();const q=SMQ.toLowerCase();const open=ST.sxg;
 return `<div class="sx-menu">${m.map(g=>{const items=g.items.filter(i=>!q||i.l.toLowerCase().includes(q)||g.g.toLowerCase().includes(q));if(!items.length)return "";const isOpen=q||open===g.g||items.some(i=>i.u.replace("/settings/","")===sel);
  return `<button class="sx-g1 ${isOpen?"open":""}" data-act="sxgrp" data-g="${esc(g.g)}"><span>${esc(g.g)}${g.g==="Workflow Automation"?' <em class="sx-new">NEW</em>':""}</span><i>${isOpen?"⌄":"›"}</i></button>${isOpen?`<div class="sx-g2">${items.map(i=>{const r=i.u.replace("/settings/","");return `<button class="${r===sel?"on":""}" data-act="sxgo" data-r="${esc(r)}">${esc(i.l)}</button>`}).join("")}</div>`:""}`}).join("")}</div>`}
async function body(r){const pg=pageOf(r);
 if(OWN[r])return OWN[r](r);
 return generic(r)}
function strip(host){/* drop the old raw copies from working pages */
 host.querySelectorAll("details").forEach(d=>{const s=(d.querySelector("summary")||{}).textContent||"";if(/What Smart Moving had|Inside this page/i.test(s)||d.classList.contains("xdeep"))d.remove()});
 host.querySelectorAll("h3").forEach(h=>{if(/^Inside this page in Smart Moving/.test(h.textContent)){const p=h.nextElementSibling;if(p&&p.tagName==="P")p.remove();h.remove()}});
 const x=host.querySelector("#x_extra");if(x){const box=x.closest("div[style*='dashed']");(box||x.parentElement).remove()}
 host.querySelectorAll("p.mut.sml").forEach(p=>{if(/Copied from Smart Moving|keeps what you had in Smart Moving|Click a row to open its settings/.test(p.textContent))p.remove()});}
let RENDER=0;
VIEWS.settings=async function(){const my=++RENDER;
 await reboot();await load();if(my!==RENDER)return;const adm=BOOT.me.role==="admin";
 let r=ST.sxr||"company";const work=WORKING[r];
 const pg=pageOf(r);const uh=UI(r)&&(UI(r).h||[]).find(x=>x.length<60&&!/^(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/.test(x));const title=uh||(pg&&pg.title&&!/^(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/.test(pg.title)&&pg.title.length<60?pg.title:labelOf(r))||"Settings";
 const desc=DESC[r]||(pg&&pg.desc&&!/\n/.test(pg.desc)&&pg.desc.length<300?pg.desc:"");
 const shell=content=>`<div class="sx"><div class="sx-search"><input id="sx_q" placeholder="Search settings..." value="${esc(SMQ)}" data-chg="sxq"></div><div class="sx-wrap">${menuHtml(r)}<div class="sx-main">${content}</div></div></div>`;
 if(work){ST.set=work;await PREV.apply(this,arguments);
  if(my!==RENDER||(ST.sxr||"company")!==r)return;
  const host=document.querySelector("#view .setm > .card:last-child");const html=host?host.innerHTML:"";
  const pre=PRE[r]?await PRE[r]():"";if(my!==RENDER)return;
  $("#view").innerHTML=shell(`<div class="setm">${pre}<div class="card sx-host sx-work">${html}</div></div>`);
  const h2=document.querySelector("#view .sx-work");if(h2){strip(h2);const t=h2.querySelector("h2");if(t){t.classList.add("sx-h");t.textContent=PRET[r]||t.textContent.replace(/\b[a-z]/g,c=>c.toUpperCase())}}
  if(h2)h2.querySelectorAll(".sx-co").forEach(x=>x.remove());
  return}
 ST.set="sx:"+r;const b=await body(r);if(my!==RENDER||(ST.sxr||"company")!==r)return;
 const cv=cur(r);const hasForm=cv&&typeof cv==="object"&&!Array.isArray(cv)&&Object.keys(cv).some(k=>!isHiddenKey(k)&&!(Array.isArray(cv[k])&&cv[k].some(x=>x&&typeof x==="object")));
 const hd=HEAD[r]?HEAD[r]():null;const right=hd===false?"":hd?hd:OWN[r]&&r==="email-and-sms-templates"&&ST.tplid?"":(hasForm?saveTop(r):"");const nohead=hd===false||(ST.tplid&&r==="email-and-sms-templates");
 $("#view").innerHTML=shell(`<div class="setm"><div class="card sx-host">${nohead?"":`<div class="sx-ph"><div><h2 class="sx-h">${esc(title)}</h2>${desc?`<p class="sx-d">${esc(desc)}</p>`:""}</div><span class="sp"></span>${adm&&right&&!/lead-statuses|bad-lead|lead-lost|job-cancel|referral/.test(r)?right:""}</div>`}${b}${adm?"":'<p class="mut sml" style="margin-top:10px">Only an admin can change settings.</p>'}</div></div>`)};
/* old ST.set keys -> routes, so links elsewhere keep working */
const KEY2R={};Object.entries(WORKING).forEach(([r,k])=>KEY2R[k]=r);Object.assign(KEY2R,{company:"company",users:"user-management",statuses:"lead-statuses",sources:"referral-source",templates:"sales-templates",emailtpl:"email-and-sms-templates",windows:"arrival-windows",tariff_edit:"tariffs"});
const _go=ACT.setgo;
/* ---------- side panel (row editor) ---------- */
const splitR=rr=>{const j=rr.indexOf("|");return j<0?[rr,""]:[rr.slice(0,j),rr.slice(j+1)]};
const getPath=(o,p)=>p.split(".").reduce((a,k)=>a&&a[k],o);
const getList=rr=>{const [r,p]=splitR(rr);const v=cur(r);return JSON.parse(JSON.stringify((p?getPath(v,p):v)||[]))};
const putList=async(rr,list)=>{const [r,p]=splitR(rr);if(!p)return store(r,list);const o=JSON.parse(JSON.stringify(cur(r)||{}));setPath(o,p,list);return store(r,o)};
function panel(r,i){if(typeof SIMPLE!=="undefined"&&SIMPLE[r]){const c=SIMPLE[r];const list=getList(r);const o=i>=0?list[i]:{};const has=k=>!list.length||k in list[0];
 const ks=c.f.map(([k,l,q])=>{const kk=has(k)?k:(k==="name"&&list.length&&"description" in list[0]?"description":k);return [kk,l,q]});
 sidePanel(c.one,ks.map(([k,l,q])=>`<label class="sx-f">${esc(l)}${q?" *":""}<input data-p="${k}" data-t="s" value="${esc(o[k]||"")}" placeholder="${esc(l)}"></label>`).join(""),
  `${i>=0?`<button class="btn link" data-act="sxdel" data-r="${esc(r)}" data-i="${i}" style="color:var(--bad);margin-right:auto">Delete</button>`:""}<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxrowsave" data-r="${esc(r)}" data-i="${i}">${i>=0?"Save":"Add"}</button>`);return}
 CUR_R=r;const list=getList(r);const o=i>=0?list[i]:(()=>{const t=list[0]||{name:""};const n={};Object.keys(t).forEach(k=>{if(!isHiddenKey(k))n[k]=typeof t[k]==="boolean"?false:typeof t[k]==="number"?0:typeof t[k]==="string"?"":t[k]&&typeof t[k]==="object"&&!Array.isArray(t[k])?{}:Array.isArray(t[k])?[]:null});return n})();
 document.getElementById("sx_panel")?.remove();const d=document.createElement("div");d.id="sx_panel";
 d.innerHTML=`<div class="xp-bg" data-act="sxclose"></div><div class="xp"><div class="xp-h"><b>${i>=0?"Edit":"Add"} ${esc(single(splitR(r)[1]?hum(splitR(r)[1]):labelOf(r)))}</b><button data-act="sxclose">✕</button></div><div class="xp-b sx-grid1">${Object.keys(o).filter(k=>!isHiddenKey(k)).map(k=>field(k,o[k],k)).join("")}</div>
  <div class="xp-f">${i>=0?`<button class="btn link" data-act="sxdel" data-r="${esc(r)}" data-i="${i}" style="color:var(--bad)">Delete</button>`:""}<span class="sp" style="flex:1"></span><button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxrowsave" data-r="${esc(r)}" data-i="${i}">Save</button></div></div>`;document.body.appendChild(d)}
const store=async(r,v)=>{await api("setting_save",{key:ckey(r),value:v});SET[ckey(r)]=v;BOOT_AT=0;toast("Saved");route()};
Object.assign(ACT,{
 setgo:el=>{const k=el.dataset.k;if(KEY2R[k]){ST.sxr=KEY2R[k];route()}else if(_go)_go(el)},
 sxgo:el=>{ST.sxr=el.dataset.r;ST.tplid="";ST.sxu=null;ST.sxcamp=null;route()},
 sxgrp:el=>{ST.sxg=ST.sxg===el.dataset.g?"":el.dataset.g;const m=document.querySelector("#view .sx-menu");if(m)m.outerHTML=menuHtml(ST.sxr||"company")},
 sxrow:el=>{if(BOOT.me.role!=="admin")return toast("Only an admin can change settings.",true);panel(el.dataset.r,+el.dataset.i)},
 sxkb:el=>{document.getElementById("sx_kbm")?.remove();const m=document.createElement("div");m.id="sx_kbm";const b=el.getBoundingClientRect();m.style.cssText=`position:fixed;top:${b.bottom+2}px;left:${b.right-130}px`;
  m.innerHTML=`<button data-act="sxrow" data-r="${esc(el.dataset.r)}" data-i="${el.dataset.i}">Edit</button>${el.dataset.r==="lead-statuses"?`<button data-act="sxdefault" data-i="${el.dataset.i}">Make Default</button>`:""}<button data-act="sxdel" data-r="${esc(el.dataset.r)}" data-i="${el.dataset.i}" style="color:var(--bad)">Delete</button>`;document.body.appendChild(m);setTimeout(()=>document.addEventListener("click",()=>m.remove(),{once:true}),0)},
 sxclose:()=>document.getElementById("sx_panel")?.remove(),
 sxrowsave:async el=>{const r=el.dataset.r,i=+el.dataset.i;const list=getList(r);const root=document.querySelector("#sx_panel .xp-b");const base=i>=0?list[i]:{};const o=readFields(root,base);
  if(i>=0)list[i]=o;else{o.id="crm-"+Math.random().toString(36).slice(2,10);list.push(o)}try{await putList(r,list);document.getElementById("sx_panel")?.remove();if(r==="lead-statuses")await syncStatuses(list)}catch(e){fail(e)}},
 sxdel:async el=>{const r=el.dataset.r,i=+el.dataset.i;const list=getList(r);const nm=nameOf(list[i]);if(!confirm("Remove “"+nm+"” from the CRM's list? Smart Moving is not changed."))return;list.splice(i,1);try{await putList(r,list);if(r==="lead-statuses")await syncStatuses(list)}catch(e){fail(e)}},
 sxdefault:async el=>{const list=JSON.parse(JSON.stringify(cur("lead-statuses")||[]));list.forEach((s,j)=>s.isDefault=j===+el.dataset.i);try{await store("lead-statuses",list)}catch(e){fail(e)}},
 sxsave:async el=>{const r=el.dataset.r;
  if(r==="branding"){if(BOOT.me.role!=="admin")return toast("Only an admin can change settings.",true);const o=JSON.parse(JSON.stringify(cur("branding")||{}));
   document.querySelectorAll("#view .sx-host [data-p]").forEach(i=>{if(i.type==="radio"){if(i.checked)setPath(o,i.dataset.p,i.value);return}let val=i.value;if(i.dataset.col){val=val.trim().replace(/^#/,"");if(val&&!/^[0-9a-f]{3,8}$/i.test(val))return;val=val?"#"+val:""}setPath(o,i.dataset.p,val)});
   const ed=document.getElementById("sx_foot"),src=document.getElementById("sx_foot_src");o.emailSettings=o.emailSettings||{};o.emailSettings.footer=src&&src.style.display!=="none"?src.value:(ed?ed.innerHTML:o.emailSettings.footer);
   const live=document.getElementById("sx_livecss");if(live&&live.dataset.pub){o.customerPortalBranding=o.customerPortalBranding||{};o.customerPortalBranding.customCss=live.value}
   const em=o.emailSettings,cp=o.customerPortalBranding||{};const xb=Object.assign({},SET.x_branding||{},{color:cp.buttonColor||"",email_color:em.emailButtonColor||"",footer:(ed?ed.innerText:"").replace(/\s+/g," ").trim()});
   try{await api("setting_save",{key:"x_branding",value:xb});SET.x_branding=xb;await store("branding",o)}catch(e){fail(e)}return}
  if(r.startsWith("tpl:")){const id=r.slice(4);const m={...(SET.tpl_edit||{})};const t=(TRIG().list||[]).find(x=>x.id===id)||{};const x=tplDetail(t);
   m[id]={subject:$("#sx_tsub")?$("#sx_tsub").value:x.subject,body:$("#sx_tbody")?$("#sx_tbody").value:x.body,sms:$("#sx_tsms")?$("#sx_tsms").value:x.sms,at:new Date().toISOString(),by:BOOT.me.name||""};
   try{await api("setting_save",{key:"tpl_edit",value:m});SET.tpl_edit=m;toast("Template saved in the CRM (Smart Moving is not changed)")}catch(e){fail(e)}return}
  const host=document.querySelector("#view .sx-host .sx-card");if(!host)return;const v=readFields(host,cur(r));try{await store(r,v)}catch(e){fail(e)}},
 sxco:async()=>{if(BOOT.me.role!=="admin")return toast("Only an admin can change settings.",true);const o=JSON.parse(JSON.stringify(cur("company")||{}));
  document.querySelectorAll("#view .sx-co [data-p]").forEach(el=>{setPath(o,el.dataset.p,el.type==="checkbox"?el.checked:el.value.trim())});
  o.businessHours=o.businessHours||{};o.businessHours.holidaySettings=Object.assign({},o.businessHours.holidaySettings,{country:"US",americaHolidays:[...document.querySelectorAll("#view .sx-co [data-hol]")].filter(x=>x.checked).map(x=>x.dataset.hol)});
  const a=o.address||{};a.fullAddress=[a.street,[a.city,[a.state,a.zipCode].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join(" ");
  if(!o.name||!o.phoneNumber)return toast("Company Name and Phone Number are required.",true);
  const C=Object.assign({},SET.company||{},{name:o.name,phone:o.phoneNumber,license:o.stateLicenseNumber||"",website:o.websiteAddress||"",address:[a.street,a.city,[a.state,a.zipCode].filter(Boolean).join(" ")].filter(Boolean).join(", ")});
  document.querySelectorAll("#view .sx-co [data-c]").forEach(el=>C[el.dataset.c]=el.value.trim());
  try{await api("setting_save",{key:"company",value:C});SET.company=C;await store("company",o)}catch(e){fail(e)}},
 sxholall:el=>{document.querySelectorAll("#view .sx-co [data-hol]").forEach(x=>x.checked=el.checked)},
 sxtpl:el=>{ST.tpldraft=null;ST.tplid=el.dataset.id||"";ST.tpltab="email";route()},
 sxtpltab:el=>{/* keep what was typed when switching tabs */const d=ST.tpldraft&&ST.tpldraft.id===ST.tplid?ST.tpldraft:{id:ST.tplid};if($("#sx_tsub"))d.subject=$("#sx_tsub").value;if($("#sx_tbody"))d.body=$("#sx_tbody").value;if($("#sx_tsms"))d.sms=$("#sx_tsms").value;ST.tpldraft=d;ST.tpltab=el.dataset.k;route()}
});
Object.assign(CHG,{
 sxq:el=>{SMQ=el.value;const m=document.querySelector("#view .sx-menu");if(m)m.outerHTML=menuHtml(ST.sxr||"company")},
 sxuse:async el=>{try{await api("setting_save",{key:el.dataset.k,value:el.checked});SET[el.dataset.k]=el.checked;toast("Saved")}catch(e){fail(e)}},
 sxtplon:async el=>{if(BOOT.me.role!=="admin"){el.checked=!el.checked;return toast("Only an admin can change this.",true)}
  if(el.checked&&!confirm("Smart Moving still sends this template. If the CRM sends it too, customers get it twice. Turn it on in the CRM anyway?")){el.checked=false;return}
  const m={...(SET.tpl_on||{})};m[el.dataset.id]=el.checked;try{await api("setting_save",{key:"tpl_on",value:m});SET.tpl_on=m;toast(el.checked?"The CRM will send this template":"The CRM will not send this template")}catch(e){fail(e);el.checked=!el.checked}}
});
/* lead statuses also feed the CRM's own status list (Sales → lead status picker) */
/* ---------- User Management: Smart Moving's list and Edit User page; CRM sign-in still saved by user_save ---------- */
let UCACHE=null,UL=[];
const UX=()=>{const v=SET["smx:user-management"];return v&&typeof v==="object"&&!Array.isArray(v)?v:{}};
const smUsers=()=>{const pg=pageOf("user-management");return (pg&&pg.data&&pg.data["/settings/users/office"])||[]};
const smBranches=()=>{const pg=pageOf("user-management");return ((pg&&pg.data&&pg.data["/select-lists/branches"])||[]).map(b=>b.name)};
const offRoles=()=>{const ed=SET.roles_edit;const l=(Array.isArray(ed)?ed:((SET.roles_sm||{}).roles||[])).filter(r=>r&&!r.crew).map(r=>r.name);
 if(!l.length){const pg=pageOf("user-management");((pg&&pg.data&&pg.data["/select-lists/office-roles"])||[]).forEach(r=>l.push(r.name))}return l};
const RMAP={admin:"Admin",sales:"Sales Person",dispatch:"Dispatch"};
const fmtPh=p=>{const d=String(p||"").replace(/\D/g,"").slice(-10);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(p||"")};
const ago=t=>{if(!t)return "";const s=(Date.now()-new Date(t))/1000;if(isNaN(s))return "";if(s<3600)return Math.max(1,Math.round(s/60))+" minutes ago";if(s<86400)return Math.round(s/3600)+" hours ago";const d=Math.round(s/86400);return d<45?d+(d===1?" day ago":" days ago"):new Date(t).toLocaleDateString()};
async function allUsers(){if(!UCACHE){try{UCACHE=await api("users")||[]}catch(_){UCACHE=[]}}
 const byE={},ux=UX();
 smUsers().forEach(s=>{const e=String(s.email||"").toLowerCase();if(!e)return;byE[e]={email:e,name:s.displayName||e,smRole:s.roleName||"",title:s.title||"",branch:s.branchName||"",office:s.phoneNumber||"",mobile:s.mobileNumber||s.primaryMobileNumber||"",last:s.lastLoggedInAt||"",active:!s.deactivated,sm:s,crm:null}});
 UCACHE.forEach(c=>{const e=String(c.email||"").toLowerCase();const o=byE[e]||(byE[e]={email:e,name:c.name||e,smRole:"",title:"",branch:"",office:"",mobile:"",last:"",sm:null});o.crm=c;o.name=c.name||o.name;o.active=c.active!==false});
 Object.values(byE).forEach(o=>{const x=ux[o.email]||{};if(x.title!=null)o.title=x.title;if(x.branchName!=null)o.branch=x.branchName;if(x.phoneNumber!=null)o.office=x.phoneNumber;if(x.mobileNumber!=null)o.mobile=x.mobileNumber;if(x.displayName&&!o.crm)o.name=x.displayName;
  o.role=o.crm?(RMAP[o.crm.role]||o.crm.role):(x.roleName||o.smRole||"")});
 return UL=Object.values(byE).sort((a,b)=>a.name.localeCompare(b.name))}
OWN["user-management"]=async r=>{const list=await allUsers();if(ST.sxu!=null)return userEdit(ST.sxu);
 const f=ST.uf||{};const roles=[...new Set(list.map(u=>u.role).filter(Boolean))].sort();const brs=[...new Set([...smBranches(),...list.map(u=>u.branch)].filter(Boolean))].sort();const q=(f.q||"").toLowerCase();
 const rows=list.filter(u=>(!f.role||u.role===f.role)&&(f.act==="all"||(f.act==="inactive"?!u.active:u.active))&&(!f.br||u.branch===f.br)&&(!q||(u.name+" "+u.email+" "+u.title+" "+u.role).toLowerCase().includes(q)));
 const sel=(k,all,opts,v)=>`<select class="sx-fsel" data-chg="sxuf" data-k="${k}"><option value="">${all}</option>${opts.map(o=>`<option value="${esc(o[0])}" ${o[0]===v?"selected":""}>${esc(o[1])}</option>`).join("")}</select>`;
 return `<div class="sx-card"><div class="sx-uf">${sel("role","All Roles",roles.map(x=>[x,x]),f.role||"")}${sel("act","Active Users",[["inactive","Inactive Users"],["all","All Users"]],f.act||"")}${sel("br","All Branches",brs.map(x=>[x,x]),f.br||"")}<span class="sp"></span><input class="sx-us" placeholder="Search..." value="${esc(f.q||"")}" data-chg="sxuf" data-k="q"></div>
 <div class="tw"><table class="sx-t sx-ut"><thead><tr>${["NAME","ROLE","TITLE","BRANCH","EMAIL","OFFICE","MOBILE","LAST LOGIN"].map(h=>`<th>${h}</th>`).join("")}<th style="width:28px"></th></tr></thead><tbody>${rows.map(u=>`<tr><td><a class="sx-name" data-act="sxuopen" data-e="${esc(u.email)}">${esc(u.name)}</a>${u.crm&&u.crm.has_login!==false?"":' <span class="sx-pill" title="This person has no CRM password yet">no CRM sign-in</span>'}</td><td>${esc(u.role)}</td><td>${esc(u.title)}</td><td>${esc(u.branch)}</td><td>${esc(u.email)}</td><td>${esc(fmtPh(u.office))}</td><td>${esc(fmtPh(u.mobile))}</td><td>${esc(ago(u.last))}</td><td><button class="sx-kb" data-act="sxukb" data-e="${esc(u.email)}">⋮</button></td></tr>`).join("")||`<tr><td colspan="9" class="mut" style="text-align:center;padding:18px">No users match</td></tr>`}</tbody></table></div></div>`};
HEAD["user-management"]=()=>ST.sxu!=null?false:`<button class="btn pri" data-act="sxuopen" data-e="">Add User</button>`;
function userEdit(e){const u=(UL||[]).find(x=>x.email===e)||null;const s=(u&&u.sm)||{};const x=Object.assign({},s,UX()[e]||{});if(u){x.displayName=u.name;x.email=u.email}
 const v=k=>x[k]==null?"":x[k];const dt=k=>{const t=String(v(k));if(/^\d{8}$/.test(t))return t.slice(0,4)+"-"+t.slice(4,6)+"-"+t.slice(6,8);return t?t.slice(0,10):""};
 const inp=(k,l,o={})=>`<label class="sx-f ${o.w?"sx-w":""}">${esc(l)}${o.req?" *":""}<input data-u="${k}" type="${o.t||"text"}" value="${esc(o.t==="date"?dt(k):k==="mobileNumber"||k==="phoneNumber"?String(v(k)).replace(/\D/g,"").slice(-10)||v(k):v(k))}" placeholder="${esc(o.ph||l)}"></label>`;
 const sel=(k,l,opts,o={})=>{const cv=o.val!=null?o.val:v(k);return `<label class="sx-f">${esc(l)}${o.req?" *":""}<select data-u="${k}"><option value="">Not Set</option>${opts.map(op=>{const [val,lab]=Array.isArray(op)?op:[op,op];return `<option value="${esc(val)}" ${String(val)===String(cv)?"selected":""}>${esc(lab)}</option>`}).join("")}</select></label>`};
 const crmRole=u&&u.crm?(u.crm.role==="admin"?"admin":(RMAP[u.crm.role]||u.crm.role)):(x.roleName||"");
 const regions=((cur("regions")||[]).map(r=>r&&r.name).filter(Boolean));const tab=ST.utab||"general";const T=(k,l)=>`<a class="sx-tab ${tab===k?"on":""}" data-act="sxutab" data-k="${k}">${l}</a>`;
 const pane=(k,h)=>`<div class="sx-upane" data-pane="${k}" style="${tab===k?"":"display:none"}">${h}</div>`;
 const cm=x.commission||{};const crow=(k,l,warn)=>`<div class="sx-crow"><span>${esc(l)}${warn?' <i class="sx-warn" title="Smart Moving shows a warning here">!</i>':""}</span><span>Percentage (%)</span><input data-uc="${k}" value="${esc(cm[k]==null?"":cm[k])}" placeholder="Rate"><span class="mut">Rate</span></div>`;
 const general=`<div class="sx-card"><div class="sx-ch"><b>Application Access</b><span class="sp"></span></div>
  <div class="sx-acc"><span><b>CRM sign-in</b><br><span class="mut sml">${u&&u.crm&&u.crm.has_login!==false?"Has a CRM password.":"No CRM password yet."} Type a new one below to set or change it (10+ characters).</span></span><label class="sx-tog"><input type="checkbox" data-u="__active" ${!u||u.active?"checked":""}><i></i></label></div>
  <div class="sx-grid2" style="margin-top:10px"><label class="sx-f">New CRM password<input data-u="__pw" type="password" autocomplete="new-password" placeholder="Leave blank to keep the current one"></label></div>
  <div class="sx-acc" style="margin-top:10px"><span><b>Pre-move Survey Application</b></span><label class="sx-tog"><input type="checkbox" data-u="hasAccessToTobe" ${x.hasAccessToTobe?"checked":""}><i></i></label></div></div>
  <div class="sx-card"><div class="sx-ch"><b>Contact Info</b></div><div class="sx-grid2">${inp("displayName","Name",{req:1})}${inp("title","Title")}${inp("email","Email",{req:1,w:1,t:"email"})}${inp("mobileNumber","Mobile")}${inp("phoneNumber","Office")}${inp("contactStreet","Street",{w:1})}</div><div class="sx-grid3">${inp("contactCity","City")}${inp("contactState","State/Province")}${inp("contactZip","Zip/Postal Code")}</div></div>
  <div class="sx-card"><div class="sx-ch"><b>Emergency Contact</b></div><div class="sx-grid2">${inp("emergencyContactName","Name")}${inp("emergencyContactRelationship","Relationship")}${inp("emergencyContactStreet","Street",{w:1})}</div><div class="sx-grid3">${inp("emergencyContactCity","City")}${inp("emergencyContactState","State/Province")}${inp("emergencyContactZip","Zip/Postal Code")}</div><div class="sx-grid2">${inp("emergencyContactPhone","Phone Number",{ph:"Phone Number"})}${sel("emergencyContactPhoneType","Type",["Mobile","Home","Work","Other"],{val:v("emergencyContactPhoneType")||"Mobile"})}</div></div>
  <div class="sx-card"><div class="sx-ch"><b>Integration Access</b></div><div class="sx-acc"><span>RingCentral</span><label class="sx-tog"><input type="checkbox" data-u="ringCentral" ${x.ringCentral?"checked":""}><i></i></label></div></div>
  <div class="sx-card"><div class="sx-ch"><b>Calendar Options</b></div><label class="sx-chk"><input type="checkbox" data-u="canBeAssignedToCalendarEntries" ${x.canBeAssignedToCalendarEntries?"checked":""}> Can be assigned to surveys and box deliveries</label></div>
  <div class="sx-card"><div class="sx-ch"><b>Region</b><span class="sp"></span><a class="sx-lnk" data-act="sxgo" data-r="regions">Manage Regions ›</a></div><div class="sx-grid2">${sel("regionName","Region",regions)}</div></div>`;
 const emp=`<div class="sx-card"><div class="sx-ch"><b>Employment Info</b></div><div class="sx-grid2">${sel("__role","Role",[["admin","Admin (everything in the CRM)"],...offRoles().map(n=>[n,n])],{req:1,val:crmRole})}${inp("employeeNumber","Employee Number")}${sel("branchName","Branch",smBranches())}${sel("employmentType","Employment Type",["Employee","Contractor"])}${sel("employmentSchedule","Employment Schedule",["Full time","Part time","Seasonal"])}<span></span>${inp("hireDate","Hire Date",{t:"date"})}${inp("terminationDate","Termination Date",{t:"date"})}${inp("birthday","Date of Birth",{t:"date"})}</div>
  <div class="sx-photo"><div class="sx-ph0">👤</div><button class="btn" disabled title="Photos stay in Smart Moving for now">Upload Photo</button></div></div>
  <div class="sx-card"><div class="sx-ch"><b>Driver License Info</b></div><div class="sx-grid2">${inp("driversLicenseNumber","Drivers License Number",{ph:"License Number"})}${inp("licenseClass","License Class",{ph:"Class"})}${inp("driversLicenseExpires","Driver License Expires",{t:"date"})}${inp("physicalExpirationDate","Physical Expiration Date",{t:"date"})}</div></div>
  <div class="sx-card"><div class="sx-ch"><b>Payroll Detail</b></div><div class="sx-grid2">${sel("payType","Pay Type",["Hourly","Salary","Commission only","Hourly plus commission"])}${inp("reviewDate","Review Date",{t:"date"})}</div></div>
  <div class="sx-card"><div class="sx-ch"><b>Background Check</b></div><div class="sx-grid2">${sel("backgroundCheckStatus","Status",["Pending","Cleared","Flagged","Rejected","Expired"])}${inp("backgroundCheckProvider","Provider")}${inp("lastBackgroundCheckDate","Last Check Date",{t:"date"})}${inp("nextBackgroundCheckDate","Or set the next check date yourself",{t:"date"})}<label class="sx-f sx-w">Notes<textarea data-u="backgroundCheckNotes" rows="3">${esc(v("backgroundCheckNotes"))}</textarea></label></div></div>`;
 const com=`<div class="sx-card"><div class="sx-ch"><b>Commission</b><span class="sp"></span><label class="sx-chk"><input type="radio" name="sx_cb" data-u="commissionBasis" value="invoice" ${(x.commissionBasis||"invoice")==="invoice"?"checked":""}> Invoice Subtotal</label><label class="sx-chk"><input type="radio" name="sx_cb" data-u="commissionBasis" value="custom" ${x.commissionBasis==="custom"?"checked":""}> Custom</label></div>${crow("local","Local Move")}${crow("intrastate","Intrastate Move")}${crow("interstate","Interstate Move")}${crow("agent","Job Done By Agent",1)}${crow("visual","Visual Estimate",1)}</div>`;
 const notes=`<div class="sx-card"><div class="sx-ch"><b>Notes</b></div><textarea data-u="notes" rows="8" style="width:100%" placeholder="Notes">${esc(v("notes"))}</textarea></div>`;
 return `<div class="sx-uedit"><div class="sx-edh"><a class="sx-back" data-act="sxuopen" data-back="1">‹</a><b style="font-size:19px">${u?"Edit "+esc(u.name):"Add User"}</b><span class="sp"></span><button class="btn sx-save" data-act="sxusave" data-e="${esc(e)}">Save</button></div>
  <div class="sx-tabs">${T("general","General")}${T("employee","Employee Info")}${T("commission","Commission")}${T("notes","Notes")}</div>${pane("general",general)}${pane("employee",emp)}${pane("commission",com)}${pane("notes",notes)}
  <p class="mut sml">Saving here changes the CRM only. Smart Moving's user is not changed.</p></div>`}
Object.assign(ACT,{
 sxuopen:el=>{if(el.dataset.back){ST.sxu=null}else{if(BOOT.me.role!=="admin")return toast("Only an admin can change users.",true);ST.sxu=el.dataset.e||"";ST.utab="general"}route()},
 sxutab:el=>{ST.utab=el.dataset.k;document.querySelectorAll("#view .sx-upane").forEach(p=>p.style.display=p.dataset.pane===el.dataset.k?"":"none");document.querySelectorAll("#view .sx-tabs .sx-tab").forEach(t=>t.classList.toggle("on",t.dataset.k===el.dataset.k))},
 sxukb:el=>{document.getElementById("sx_kbm")?.remove();const u=(UL||[]).find(x=>x.email===el.dataset.e);const m=document.createElement("div");m.id="sx_kbm";const b=el.getBoundingClientRect();m.style.cssText=`position:fixed;top:${b.bottom+2}px;left:${b.right-150}px`;
  m.innerHTML=`<button data-act="sxuopen" data-e="${esc(el.dataset.e)}">Edit</button>${u&&u.crm?`<button data-act="sxuact" data-e="${esc(el.dataset.e)}" style="${u.active?"color:var(--bad)":""}">${u.active?"Deactivate":"Activate"}</button>`:""}`;document.body.appendChild(m);setTimeout(()=>document.addEventListener("click",()=>m.remove(),{once:true}),0)},
 sxuact:async el=>{if(BOOT.me.role!=="admin")return toast("Only an admin can change users.",true);const u=(UL||[]).find(x=>x.email===el.dataset.e);if(!u||!u.crm)return;
  if(u.email===String(BOOT.me.email||"").toLowerCase()&&u.active)return toast("You can't turn off your own sign-in.",true);
  if(!confirm((u.active?"Turn off":"Turn on")+" CRM sign-in for "+u.name+"? Smart Moving is not changed."))return;
  try{await api("user_save",{name:u.crm.name||u.name,email:u.email,role:u.crm.role,password:"",active:!u.active});UCACHE=null;BOOT_AT=0;toast("Saved");route()}catch(e){fail(e)}},
 sxusave:async el=>{if(BOOT.me.role!=="admin")return toast("Only an admin can change users.",true);const root=document.querySelector("#view .sx-uedit");if(!root)return;
  const o={};root.querySelectorAll("[data-u]").forEach(i=>{const k=i.dataset.u;if(i.type==="radio"){if(i.checked)o[k]=i.value}else o[k]=i.type==="checkbox"?i.checked:i.value.trim()});
  const cm={};root.querySelectorAll("[data-uc]").forEach(i=>{if(i.value.trim()!=="")cm[i.dataset.uc]=i.value.trim()});o.commission=cm;
  const email=String(o.email||"").toLowerCase();if(!o.displayName)return toast("Name is required.",true);if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return toast("Enter a valid email.",true);if(!o.__role)return toast("Pick a role.",true);
  if(o.__pw&&o.__pw.length<10)return toast("The password needs 10 or more characters.",true);
  const me=String(BOOT.me.email||"").toLowerCase();const old=(UL||[]).find(x=>x.email===el.dataset.e);
  if(email===me&&o.__role!=="admin"&&!confirm("You are changing your own role away from Admin. You may lose access to Settings. Continue?"))return;
  if(email===me&&!o.__active)return toast("You can't turn off your own sign-in.",true);
  const pw=o.__pw,role=o.__role,active=o.__active;delete o.__pw;delete o.__role;delete o.__active;o.roleName=role==="admin"?"Admin":role;o.at=new Date().toISOString();o.by=BOOT.me.name||"";
  try{
   await api("user_save",{name:o.displayName,email,role,password:pw||"",active:!!active});
   const ux=JSON.parse(JSON.stringify(UX()));if(old&&old.email!==email)delete ux[old.email];ux[email]=o;await api("setting_save",{key:"smx:user-management",value:ux});SET["smx:user-management"]=ux;
   UCACHE=null;BOOT_AT=0;ST.sxu=null;toast("User saved in the CRM (Smart Moving is not changed)");route()}catch(e){fail(e)}}
});
Object.assign(CHG,{sxuf:el=>{ST.uf=Object.assign({},ST.uf||{},{[el.dataset.k]:el.value});route()}});
/* ---------- Branding (Smart Moving layout) ---------- */
document.addEventListener("input",e=>{const t=e.target;if(t&&t.dataset&&t.dataset.colpick){const el=document.querySelector(`#view [data-p="${t.dataset.colpick}"]`);if(el)el.value=t.value.slice(1).toUpperCase()}else if(t&&t.dataset&&t.dataset.col){const pk=document.querySelector(`#view [data-colpick="${t.dataset.p}"]`);if(pk&&/^[0-9a-f]{6}$/i.test(t.value))pk.value="#"+t.value.toLowerCase()}});
const BR_DEF={buttonColor:"#7EDD7E",buttonTextColor:"#0A3D0F",titleTextColor:"#0A3D0F",bannerColor:"#7EDD7E",bannerTextColor:"#0A3D0F",backgroundColor:"#ffffff"};
OWN["branding"]=async r=>{const v=cur(r)||{};const em=v.emailSettings||{};const cp=v.customerPortalBranding||{};const tab=ST.brtab||"company";
 const col=(p,l,val,tip)=>{const h=String(val||"").replace(/^#/,"");return `<label class="sx-f"><span>${esc(l)} *${tip?` <span class="sx-i" title="${esc(tip)}">ⓘ</span>`:""}</span><span class="sx-col"><i>#</i><input data-p="${p}" data-col="1" value="${esc(h)}" maxlength="8"><input type="color" value="#${esc(/^[0-9a-f]{6}$/i.test(h)?h:"ffffff")}" data-colpick="${p}"></span></label>`};
 const tabs=`<div class="sx-tabs">${[["company","Company"],["branches","Branches"]].map(([k,l])=>`<a class="sx-tab ${tab===k?"on":""}" data-act="sxbrtab" data-k="${k}">${l}</a>`).join("")}</div>`;
 if(tab==="branches"){const brs=(cur("branches")||[]);return tabs+`<p style="font-size:13px;margin:0 0 12px">Branch brand settings override the company brand settings for that branch.</p><div class="sx-card" style="max-width:690px"><table class="sx-t"><thead><tr><th>BRANCH</th><th>BRANDING</th></tr></thead><tbody>${(Array.isArray(brs)?brs:[]).map(b=>`<tr><td>${esc(b.name||"")}</td><td class="mut">Uses the company brand settings</td></tr>`).join("")||'<tr><td colspan="2" class="mut">No branches</td></tr>'}</tbody></table></div>`}
 return tabs+`<p style="font-size:13px;margin:0 0 12px">Company brand settings will apply to all branches by default.</p>
 <div class="sx-card sx-bc"><div class="sx-bt">Logo</div><div class="sx-logo"><img src="${esc(v.logoUrl||(typeof LOGO!=="undefined"?LOGO:""))}" alt=""><div class="sx-logob"><button class="btn pri" disabled title="The logo stays the one Smart Moving has for now">Upload New Logo</button><button class="btn" style="background:#e5533d;color:#fff;border-color:#e5533d" disabled title="The logo stays the one Smart Moving has for now">Remove Logo</button></div></div>
  <div style="margin:10px 12px 0"><b style="font-size:12.5px">Logo Display:</b><div class="sx-rad"><label class="sx-chk"><input type="radio" name="sx_ld" data-p="logoDisplay" value="Portrait" ${v.logoDisplay==="Portrait"?"checked":""}> Portrait <i>(good for square logos)</i></label><label class="sx-chk"><input type="radio" name="sx_ld" data-p="logoDisplay" value="Landscape" ${v.logoDisplay!=="Portrait"?"checked":""}> Landscape <i>(good for rectangular logos)</i></label></div></div></div>
 <div class="sx-card sx-bc"><div class="sx-bt">Email Appearance <span class="sx-i" title="Colors and footer used on emails sent to customers">ⓘ</span></div><div class="sx-grid2">${col("emailSettings.emailButtonColor","Email Button Color",em.emailButtonColor)}${col("emailSettings.backgroundColor","Background Color",em.backgroundColor)}${col("emailSettings.fontColor","Font Color",em.fontColor)}<label class="sx-f">System Email From Address *<input value="${esc(em.systemEmailFromAddress||"")}" disabled></label></div>
  <label class="sx-f">Email Footer</label><div class="sx-rte"><div class="sx-rtb">${[["bold","B"],["italic","<i>i</i>"],["underline","<u>U</u>"],["strikeThrough","<s>S</s>"],["insertOrderedList","1."],["insertUnorderedList","•"],["createLink","🔗"],["removeFormat","⌫"]].map(([c,l])=>`<button type="button" data-act="sxrte" data-c="${c}">${l}</button>`).join("")}<button type="button" data-act="sxrtesrc" title="HTML source">&lt;&gt;</button></div><div class="sx-rta" contenteditable="true" id="sx_foot">${em.footer||""}</div><textarea id="sx_foot_src" style="display:none;width:100%;min-height:200px;font-family:monospace;font-size:12px"></textarea></div></div>
 <div class="sx-card sx-bc"><div class="sx-bt">Customer Portal &amp; Storage Branding <span class="sx-i" title="Colors on the online estimate and customer portal">ⓘ</span><span class="sp"></span><a class="sx-lnk" data-act="sxbrreset" style="font-weight:600;font-size:12px">Reset to default SmartMoving colors</a><button class="btn" data-act="sxbrprev" style="margin-left:10px">Preview Colors</button></div><div class="sx-grid2">
  ${col("customerPortalBranding.buttonColor","Button Color",cp.buttonColor,"Buttons")}${col("customerPortalBranding.buttonTextColor","Button Text Color",cp.buttonTextColor,"Text on buttons")}${col("customerPortalBranding.titleTextColor","Title Text Color",cp.titleTextColor,"Titles")}${col("customerPortalBranding.bannerColor","Banner Color",cp.bannerColor,"Top banner")}${col("customerPortalBranding.bannerTextColor","Banner Text Color",cp.bannerTextColor,"Text on the banner")}${col("customerPortalBranding.backgroundColor","Background Color",cp.backgroundColor,"Page background")}</div><div id="sx_brprev"></div></div>
 <div class="sx-card sx-bc"><div class="sx-bt">Custom CSS Editor <span class="sx-i" title="Extra styling for the online estimate and customer portal">ⓘ</span><span class="sp"></span><button class="btn" data-act="sxcssprev">Preview CSS</button><button class="btn pri" data-act="sxcsspub" style="margin-left:8px">⇪ Publish CSS</button></div>
  <div class="sx-grid2"><div><b style="font-size:12.5px">✎ Draft CSS</b><div class="mut sml">Add or edit your custom CSS below. Use the "Preview" button to see how it looks before making it live.</div><textarea data-p="customerPortalBranding.previewCss" class="sx-css" spellcheck="false">${esc(cp.previewCss||cp.customCss||"")}</textarea></div>
  <div><b style="font-size:12.5px">◍ Live CSS</b><div class="mut sml">What your customers see right now when viewing their online estimate or navigating the customer portal.</div><textarea class="sx-css" readonly id="sx_livecss">${esc(cp.customCss||"")}</textarea></div></div></div>`};
HEAD["branding"]=()=>`<button class="btn sx-save" data-act="sxsave" data-r="branding">Save Changes</button>`;
function brPreview(){const g=p=>{const el=document.querySelector(`#view [data-p="customerPortalBranding.${p}"]`);return "#"+(el?el.value:"")};
 const box=document.getElementById("sx_brprev");if(box)box.innerHTML=`<div class="sx-pv" style="background:${g("backgroundColor")}"><div style="background:${g("bannerColor")};color:${g("bannerTextColor")};padding:10px 14px;font-weight:600">Your Estimate</div><div style="padding:14px"><div style="color:${g("titleTextColor")};font-weight:700;font-size:16px;margin-bottom:8px">Move Details</div><span style="display:inline-block;background:${g("buttonColor")};color:${g("buttonTextColor")};padding:8px 14px;border-radius:4px;font-weight:600">Reserve your spot</span></div></div>`}
Object.assign(ACT,{
 sxbrtab:el=>{ST.brtab=el.dataset.k;route()},
 sxrte:el=>{const c=el.dataset.c;const ed=document.getElementById("sx_foot");if(ed)ed.focus();if(c==="createLink"){const u=prompt("Link address (https://...)");if(u&&/^https?:\/\//i.test(u))document.execCommand("createLink",false,u);return}document.execCommand(c,false,null)},
 sxrtesrc:()=>{const ed=document.getElementById("sx_foot"),ta=document.getElementById("sx_foot_src");if(!ed||!ta)return;if(ta.style.display==="none"){ta.value=ed.innerHTML;ta.style.display="";ed.style.display="none"}else{ed.innerHTML=ta.value;ta.style.display="none";ed.style.display=""}},
 sxbrreset:()=>{Object.entries(BR_DEF).forEach(([k,c])=>{const el=document.querySelector(`#view [data-p="customerPortalBranding.${k}"]`);if(el){el.value=c.slice(1);const pk=document.querySelector(`#view [data-colpick="customerPortalBranding.${k}"]`);if(pk)pk.value=c.toLowerCase()}});brPreview();toast("Default colors filled in. Press Save Changes to keep them.")},
 sxbrprev:()=>brPreview(),
 sxcssprev:()=>{const ta=document.querySelector('#view [data-p="customerPortalBranding.previewCss"]');const w=window.open("","_blank","width=720,height=600");if(!w)return;const g=p=>"#"+((document.querySelector(`#view [data-p="customerPortalBranding.${p}"]`)||{}).value||"");
  w.document.write(`<!doctype html><title>CSS preview</title><style>body{font-family:sans-serif;margin:0;background:${g("backgroundColor")}}${(ta?ta.value:"").replace(/<\/style/gi,"")}</style><div class="sm-banner" style="background:${g("bannerColor")};color:${g("bannerTextColor")};padding:12px">Your Estimate</div><div style="padding:16px"><h2 style="color:${g("titleTextColor")}">Move Details</h2><a class="sm-text-branding-button-bg-color" style="background:${g("buttonColor")};color:${g("buttonTextColor")};padding:8px 14px;border-radius:4px;text-decoration:none">Reserve your spot</a><p class="call-us">Questions? Call us.</p></div>`);w.document.close()},
 sxcsspub:()=>{const ta=document.querySelector('#view [data-p="customerPortalBranding.previewCss"]');const live=document.getElementById("sx_livecss");if(ta&&live){live.value=ta.value;live.dataset.pub="1";toast("Draft copied to Live. Press Save Changes to keep it in the CRM.")}}
});
/* ---- Company Audit Activity: Smart Moving's history (copied) + every change made in the CRM ---- */
const money=n=>"$"+Number(n||0).toFixed(2);
const AFIELD={crew:"crew size",trucks:"trucks",volume:"volume",estimate:"estimate",status:"status",move_date:"move date",service_date:"move date",customer:"customer",name:"customer name",phone:"phone",email:"email",source:"source",assigned:"sales person",notes:"notes",stops:"addresses",origin:"origin",destination:"destination",inventory:"inventory",lead_status:"lead status",team:"team",start_time:"start time",arrival:"arrival window",tags:"tags",docs:"documents",extra:"other details",price:"price",deposit:"deposit"};
function crmAudit(a){let d=null;try{d=JSON.parse(a.detail||"")}catch(_){}const q=a.quote_number?"#"+a.quote_number:"";const raw=String(a.detail||"");
 if(a.action==="save_opp"){let ks=d&&d.patch?Object.keys(d.patch):[...new Set((raw.match(/"(\w+)":/g)||[]).map(x=>x.slice(1,-2)))].filter(k=>AFIELD[k]);ks=ks.filter(k=>k!=="id");const tot=(raw.match(/"total": ([\d.]+)/)||[])[1];
  return {d:`Quote ${q} updated${ks.length?": "+ks.map(k=>AFIELD[k]||k.replace(/_/g," ")).join(", "):""}${tot?` (estimate total ${money(tot)})`:""}.`,t:"Edited",c:"Sales"}}
 if(/^payment/.test(a.action)){const am=d&&d.amount!=null?money(d.amount):"";return {d:`Payment ${am}${d&&d.method?" ("+d.method+")":""} ${a.action==="payment_add"?"added to":"changed on"} quote ${q}.`,t:a.action==="payment_add"?"Created":"Edited",c:"Payments"}}
 if(a.action==="user_save")return {d:`User ${d&&d.email?d.email:""}${d&&d.role?" saved with role "+d.role:" saved"}.`.replace("  "," "),t:"Edited",c:"Users"};
 if(a.action==="setting_save")return {d:`Setting "${d&&d.key?d.key:raw.slice(0,40)}" updated.`,t:"Edited",c:"Settings"};
 const verb=/add|create|new/.test(a.action)?"Created":/del|remove/.test(a.action)?"Deleted":"Edited";
 return {d:`${String(a.action).replace(/_/g," ")}${q?" on quote "+q:""}.`,t:verb,c:q?"Sales":"Other"}}
const CATW={CrewAppGeneralSettings:"Crew App Settings","Storage:DeleteAccount":"Storage",TariffPeriods:"Tariff Periods",QuickBooks:"QuickBooks"};
OWN["company-audit-activity"]=async r=>{const adm=BOOT.me&&BOOT.me.role==="admin";let crm=[];if(adm){try{crm=await api("audit_list",{limit:500,q:""})||[]}catch(_){}}
 const sm=((SMS&&SMS.audit&&SMS.audit.rows)||[]).map(x=>({at:x[0],d:x[1]||"",t:x[2]||"",c:CATW[x[3]]||x[3]||"",by:x[4]||"",src:"sm"}));
 const rows=crm.map(a=>{const h=crmAudit(a);return {at:a.at,d:h.d,t:h.t,c:h.c,by:a.who||"",src:"crm"}}).concat(sm).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
 const q=(ST.audq||"").toLowerCase(),src=ST.audsrc||"";const f=rows.filter(x=>(!src||x.src===src)&&(!q||(x.d+" "+x.t+" "+x.c+" "+x.by).toLowerCase().includes(q)));
 const per=20,pages=Math.max(1,Math.ceil(f.length/per)),pg=Math.min(Math.max(1,ST.audpg||1),pages);const show=f.slice((pg-1)*per,pg*per);
 let a=Math.max(1,pg-9),b=Math.min(pages,a+19);a=Math.max(1,b-19);const nums=[];for(let i=a;i<=b;i++)nums.push(i);
 const when=t=>t?new Date(t).toLocaleString("en-US",{month:"numeric",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}):"";
 const at=(sm.length&&SMS.audit.at)?when(SMS.audit.at):"";
 return `<div class="sx-uf"><input class="sx-us" placeholder="Search" value="${esc(ST.audq||"")}" data-enter="sxaudq" id="sx_audq"><select class="sx-fsel" data-chg="sxaudsrc"><option value="">All activity</option><option value="crm" ${src==="crm"?"selected":""}>Made in the CRM</option><option value="sm" ${src==="sm"?"selected":""}>Smart Moving copy</option></select><span class="sp"></span><span class="mut sml">${f.length} entries${at?` · Smart Moving copy from ${esc(at)}`:""}</span></div>
 <div class="sx-card" style="padding:0"><div class="tw"><table class="sx-t sx-aud"><thead><tr><th style="width:150px">CREATED AT</th><th>DESCRIPTION</th><th style="width:110px">ACTIVITY TYPE</th><th style="width:130px">CATEGORY</th><th style="width:150px">CHANGED BY</th></tr></thead><tbody>${show.map(x=>`<tr><td class="nw">${esc(when(x.at))}</td><td>${esc(x.d)}${x.src==="crm"?' <span class="sx-pill" title="This change was made in the CRM">CRM</span>':""}</td><td>${esc(x.t)}</td><td>${esc(x.c)}</td><td>${esc(x.by)}</td></tr>`).join("")||`<tr><td colspan="5" class="mut" style="text-align:center;padding:18px">No activity matches</td></tr>`}</tbody></table></div>
 ${pages>1?`<div class="sx-pg"><a class="${pg<=1?"off":""}" data-act="sxaudpg" data-p="${pg-1}">« Previous</a>${nums.map(n=>`<a class="${n===pg?"on":""}" data-act="sxaudpg" data-p="${n}">${n}</a>`).join("")}<a class="${pg>=pages?"off":""}" data-act="sxaudpg" data-p="${pg+1}">Next »</a></div>`:""}</div>
 ${adm?"":'<p class="mut sml">Only admins see changes made in the CRM.</p>'}`};
Object.assign(ACT,{
 sxaudpg:el=>{if(el.classList.contains("off")||el.classList.contains("on"))return;ST.audpg=+el.dataset.p;route()},
 sxaudq:()=>{const i=document.getElementById("sx_audq");ST.audq=i?i.value.trim():"";ST.audpg=1;route()}
});
Object.assign(CHG,{sxaudsrc:el=>{ST.audsrc=el.value;ST.audpg=1;route()}});
/* ---- Claims Audit Log: SM's date range + Generate Log (downloads a CSV of claim forms and acknowledgements) ---- */
OWN["claims/audit-log"]=async r=>{const t=new Date(),s0=new Date(t.getFullYear(),t.getMonth(),1);const iso=d=>d.toISOString().slice(0,10);
 return `<div class="sx-card" style="max-width:560px"><p style="font-size:13px;margin:0 0 14px">Generate and download a complete record of all claim forms and claim acknowledgements for the following period.</p>
 <div class="sx-grid2"><label class="sx-f">Start Date *<input type="date" id="sx_cal_s" value="${esc(ST.cals||iso(s0))}"></label><label class="sx-f">End Date *<input type="date" id="sx_cal_e" value="${esc(ST.cale||iso(t))}"></label></div>
 <div style="margin-top:12px"><button class="btn pri" data-act="sxclaimlog">Generate Log</button></div><div id="sx_cal_out" class="mut sml" style="margin-top:10px"></div></div>`};
Object.assign(ACT,{sxclaimlog:async()=>{const s=(document.getElementById("sx_cal_s")||{}).value,e=(document.getElementById("sx_cal_e")||{}).value,out=document.getElementById("sx_cal_out");
 if(!s||!e)return toast("Pick a start and end date");if(e<s)return toast("The end date is before the start date");ST.cals=s;ST.cale=e;
 try{const res=await restCall("crm_claims_api",{action:"list",p:{}},true);const rows=(res&&res.rows)||[];const inR=d=>d&&String(d).slice(0,10)>=s&&String(d).slice(0,10)<=e;
  const ev=[];rows.forEach(c=>{if(inR(c.opened_at||c.created_at))ev.push([String(c.opened_at||c.created_at).slice(0,10),"Claim form",c]);if(inR(c.acknowledged_at))ev.push([String(c.acknowledged_at).slice(0,10),"Claim acknowledgement",c])});
  ev.sort((a,b)=>a[0].localeCompare(b[0]));const q=v=>'"'+String(v==null?"":v).replace(/"/g,'""')+'"';
  const csv=[["Date","Record","Claim #","Job #","Customer","Claim type","Status","Acknowledged by","Amount requested","Amount paid"].map(q).join(",")].concat(ev.map(([d,k,c])=>[d,k,c.claim_no,c.job_no,c.customer_name,c.claim_type,c.status,k==="Claim acknowledgement"?c.acknowledged_by:"",c.amount_requested,c.amount_paid].map(q).join(","))).join("\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download=`claims-audit-log-${s}-to-${e}.csv`;document.body.appendChild(a);a.click();a.remove();
  if(out)out.textContent=`${ev.length} record${ev.length===1?"":"s"} in this period (${rows.length} claims in the CRM). The file was downloaded.`}catch(err){fail(err)}}});
/* ---- Payment Gateways: SM's Configured Gateways + Branch Settings above the CRM's own Stripe card ---- */
PRE["payment-gateways"]=async()=>{const pg=pageOf("payment-gateways");const d=(pg&&pg.data)||{};const gws=d["/settings/payment-gateway"]||[];const brs=d["/settings/payment-gateway/branches"]||[];const x=SET["smx:payment-gateways"]||{};const xb=x.branches||{};
 const nm=g=>g.description||g.terminalId||g.id;
 return `<div class="card sx-host"><div class="sx-ph"><div><h2 class="sx-h">Payment Gateways</h2><p class="sx-d">Card processors set up in Smart Moving, and which one each branch uses.</p></div></div>
 <div class="sx-bt" style="margin:4px 0 8px">Configured Gateways</div><div class="sx-card" style="padding:0;max-width:760px"><table class="sx-t"><thead><tr><th>ID</th><th>GATEWAY</th><th>CURRENCY</th><th>ENABLED</th></tr></thead><tbody>${gws.map(g=>`<tr><td>${esc(nm(g))}</td><td>${esc(g.gatewayType||g.gateway||"")}</td><td>${esc(g.currency||"")}</td><td>${g.enabled?'<span class="sx-ck">✓</span>':""}</td></tr>`).join("")||'<tr><td colspan="4" class="mut">No gateways in Smart Moving</td></tr>'}</tbody></table></div>
 <div class="sx-bt" style="margin:16px 0 8px">Branch Settings</div><div class="sx-card" style="max-width:760px">${brs.map(b=>{const v=xb[b.id]!=null?xb[b.id]:b.terminalSettingsId;return `<div class="sx-crow" style="display:flex;align-items:center;gap:10px;margin:6px 0"><b style="width:120px">${esc(b.name)}</b><select class="sx-fsel" id="sx_pgb_${esc(b.id)}" style="min-width:220px"><option value="">(none)</option>${gws.map(g=>`<option value="${esc(g.id)}" ${g.id===v?"selected":""}>${esc(nm(g))}</option>`).join("")}</select><button class="btn" data-act="sxpgb" data-b="${esc(b.id)}">Update</button></div>`}).join("")||'<p class="mut sml">No branches</p>'}
 <p class="mut sml" style="margin:8px 0 0">Update saves the choice in the CRM only. Card payments in the CRM go through Stripe, shown below.</p></div></div>`};
Object.assign(ACT,{sxpgb:async el=>{const id=el.dataset.b;const sel=document.getElementById("sx_pgb_"+id);const x=JSON.parse(JSON.stringify(SET["smx:payment-gateways"]||{}));x.branches=x.branches||{};x.branches[id]=sel?sel.value:"";try{await api("setting_save",{key:"smx:payment-gateways",value:x});SET["smx:payment-gateways"]=x;toast("Branch gateway saved in the CRM (Smart Moving is not changed)")}catch(e){fail(e)}}});
/* ---- Text Message Usage: SM's month card (segments used, forecast, projected cost) above the CRM's RingCentral counts ---- */
PRET["text-message-usage"]="Texts on your RingCentral numbers (CRM)";
PRE["text-message-usage"]=async()=>{const pg=pageOf("text-message-usage");const d=pg&&pg.data?Object.values(pg.data)[0]||{}:{};const n=x=>Number(x||0).toLocaleString("en-US");
 const max=d.maximumForecastUsage||Math.max(d.forecastUsage||0,d.totalMessages||0,1);const used=Math.min(100,100*(d.totalMessages||0)/max),fc=Math.min(100,100*(d.forecastUsage||0)/max);
 const sk=String(d.lastSyncDateKey||"");const synced=sk.length===8?`${+sk.slice(4,6)}/${+sk.slice(6,8)}/${sk.slice(0,4)}`:"";
 const mo=sk.length===8?new Date(+sk.slice(0,4),+sk.slice(4,6)-1,1):new Date();const prev=new Date(mo.getFullYear(),mo.getMonth()-1,1).toLocaleString("en-US",{month:"long"});
 return `<div class="card sx-host"><div class="sx-ph"><div><div class="mut" style="font-size:10px;letter-spacing:.04em">TEXT MESSAGE USAGE</div><h2 class="sx-h">${esc(mo.toLocaleString("en-US",{month:"long",year:"numeric"}))}</h2></div><span class="sp"></span><span style="font-size:12.5px">Last synced: <b>${esc(synced)}</b></span></div>
 <div class="sx-tip">ⓘ SMS Segments are 160 characters. Messages are purchased in 1000 segment increments with your first 1000 included free. Track your usage with the chart below.</div>
 <div class="sx-grid2" style="align-items:start"><div class="sx-card"><div class="sx-bt">SMS Segments Used</div><div class="sx-bar"><i style="width:${fc}%" class="fc"></i><i style="width:${used}%"></i></div><div class="sx-barl"><span>0</span><span>${n(max)}</span></div>
  <div style="display:flex;gap:30px;margin:8px 0 14px"><div class="sx-leg"><i></i><div><small>CURRENT USAGE</small><b>${n(d.totalMessages)}</b></div></div><div class="sx-leg"><i class="fc"></i><div><small>FORECAST <span class="sx-i" title="Where usage ends up at this month's pace">ⓘ</span></small><b>${n(d.forecastUsage)}</b></div></div></div>
  <div class="mut sml" style="margin-bottom:10px">${n(d.outboundMessages)} sent · ${n(d.inboundMessages)} received</div><button class="btn" data-act="sxgo" data-r="email-and-sms-templates">View SMS Templates</button></div>
 <div class="sx-card sx-sum">${[["Projected Segments",n(d.forecastUsage)],["Free Segments",n(d.includedSegments)],[prev+" Segment Rollover",n(d.additionalRolloverSegmentsFromPreviousMonth)],["Additional 1,000 Segment Add-ons",n(d.additionalSMSAddons)],["Price Per Segment Add-on","$"+n(d.costPerAdditionalSegment)]].map(([a,b])=>`<div><span>${esc(a)}</span><span>${esc(b)}</span></div>`).join("")}<hr><div class="tot"><span>Projected Cost</span><span>$${n(d.additionalSegmentCost)}</span></div></div></div>
 <p class="mut sml">These are Smart Moving's numbers, copied ${esc(synced||"earlier")}. Smart Moving bills them; nothing here changes billing.</p></div>`};
/* ---- Social Media: SM's one card of links ---- */
OWN["social-media"]=async r=>{const v=cur("social-media")||{};const F=[["googleUrl","Google Url","G"],["yelpUrl","Yelp Url","✱"],["facebookUrl","Facebook Url","f"],["angiesListUrl","Angie's List Url","⌂"],["bbbUrl","BBB Url","B"]];
 return `<div class="sx-card sx-bc" style="max-width:440px;padding:0"><div class="sx-bt" style="padding:12px 14px;margin:0;border-bottom:1px solid #eef0f3">Social Media Links</div><div style="padding:6px 22px 14px;background:#f7f8fa">${F.map(([k,l,ic])=>`<label class="sx-f">${esc(l)}<span class="sx-ico"><input data-p="${k}" value="${esc(v[k]||"")}" placeholder="${esc(l)}"><i>${ic}</i></span></label>`).join("")}</div>
 <div style="padding:10px 12px;text-align:right"><button class="btn sx-save" data-act="sxsoc">Save Changes</button></div></div>`};
HEAD["social-media"]=()=>" ";
/* ---- SMS Campaigns: Registered Phone Numbers, and the registration page (read-only; the tax number stays in Smart Moving) ---- */
OWN["sms-campaign"]=async r=>{const pg=pageOf("sms-campaign");const list=(pg&&pg.data&&pg.data["/twilio/sms-campaign"])||[];const st=x=>({ReadyForUse:"Ready for use",Pending:"Pending",Rejected:"Rejected"}[x]||String(x||"").replace(/([a-z])([A-Z])/g,"$1 $2"));
 if(ST.sxcamp!=null){const c=list[ST.sxcamp]||{};const C=SET.company||{};const ro=(l,v,h)=>`<label class="sx-f">${esc(l)}<input value="${esc(v||"")}" disabled>${h?`<span class="sx-hint">${esc(h)}</span>`:""}</label>`;
  const step=(t,d,body)=>`<div class="sx-step"><div><b>${esc(t)}</b><p>${d}</p></div><div>${body}</div></div>`;
  return `<a class="sx-lnk" data-act="sxcampback" style="font-size:11px;font-weight:600">‹ BACK</a><h2 class="sx-h" style="margin:4px 0 12px">${esc(fmtVal(c.phoneNumber||""))} Campaign Registration</h2>
  <div class="sx-card" style="max-width:620px"><b style="font-size:13px">SMS Campaign Registration</b><p style="font-size:12.5px;margin:2px 0 10px">To send SMS messages, you will need to review and submit the following details to our messaging provider.</p>
  ${c.status==="ReadyForUse"?'<div class="sx-ok">Your campaign has been approved! You can now send SMS messages.</div>':`<div class="sx-warn">Status: ${esc(st(c.status))}</div>`}
  ${step("Step 1: Business Information","EIN/CBN is your business' tax identifier (most businesses have one). This basic information is needed to know what further information may be required to submit your SMS campaign.<br><br><b>All information should exactly match your corresponding tax identifier registration.</b>",`<div class="sx-f">Does your business have an EIN ?<label class="sx-chk"><input type="radio" checked disabled> Yes</label><label class="sx-chk"><input type="radio" disabled> No</label></div>${ro("Business Name *",C.name,"This must match your EIN registration exactly.")}${ro("Business Registration Number (EIN)","Kept in Smart Moving","Only enter digits please.")}${ro("Business Type","Limited Liability Corporation")}`)}
  ${step("Step 2: Business Address","The address you use as your business' official address.<br><br><b>This should match the address on your tax registration.</b>",`${ro("Street Address *","Kept in Smart Moving")}<div class="sx-grid2">${ro("City *","")}${ro("State","California")}</div>${ro("Postal Code *","")}`)}
  ${step("Step 3: Business Profile","Your business' official website and email address.",`${ro("Website",C.website)}${ro("Email *",C.email)}`)}
  ${step("Step 4: 10DLC Compliance Links","These URLs will be included in your SMS campaign registration and displayed in your embedded quote form for opt-in consent.",`${ro("Privacy Policy URL *","")}${ro("Terms of Service URL *","")}`)}
  ${step("Step 5: Point of Contact","Information of someone that can represent your business and respond to questions.",`${ro("Job Position","CEO","Pick which one is the closest match.")}<div class="sx-grid2">${ro("First Name","")}${ro("Last Name","")}</div>${ro("Email","")}${ro("Title","")}${ro("Phone Number","")}`)}
  <p class="mut sml">This registration belongs to Smart Moving's texting provider and can only be changed there. Texts sent from the CRM go through RingCentral.</p></div>`}
 return `<div class="sx-card" style="max-width:410px"><b style="font-size:13px">Registered Phone Numbers</b>${list.map((c,i)=>`<a class="sx-camp" data-act="sxcamp" data-i="${i}"><div><b>${esc(fmtVal(c.phoneNumber||""))}</b><div style="font-size:11.5px">${c.relatedBranchNames?esc(c.relatedBranchNames):"Default SMS number"}</div><div class="${c.status==="ReadyForUse"?"ok":"mut"}" style="font-size:12px">${esc(st(c.status))}</div></div><span>›</span></a>`).join("")||'<p class="mut sml">No registered numbers</p>'}</div>`};
Object.assign(ACT,{
 sxsoc:async()=>{const o=JSON.parse(JSON.stringify(cur("social-media")||{}));document.querySelectorAll('#view [data-p]').forEach(el=>{const v=el.value.trim();if(v&&!/^https?:\/\//i.test(v)){toast("Links must start with https://");throw 0}o[el.dataset.p]=v||null});await store("social-media",o)},
 sxcamp:el=>{ST.sxcamp=+el.dataset.i;route()},sxcampback:()=>{ST.sxcamp=null;route()}
});
HEAD["sms-campaign"]=()=>ST.sxcamp!=null?false:" ";
/* ---- User Application Licenses: SM's Application Access page ---- */
const LIC=[["none","No License"],["lite","Crew App Lite"],["crew","Crew App"],["survey","Pre-move Survey App"]];
OWN["user-application-licenses"]=async r=>{const pg=pageOf("user-application-licenses");const list=(pg&&pg.data&&pg.data["/settings/users/application-licenses"])||[];const x=SET["smx:user-application-licenses"]||{};
 const typeOf=u=>x[u.id]||(u.crewMobileApplicationLite?"lite":u.crewMobileApplication?"crew":u.preMoveSurveyApplication?"survey":"none");
 const m=String(pg&&pg.desc||"").match(/Lite Licenses\s*info\s*(\d+)\s*\/\s*(\d+)/);const m2=String(pg&&pg.desc||"").match(/App Licenses\s*info\s*(\d+)\s*\/\s*(\d+)/);const liteMax=m?+m[2]:50,appMax=m2?+m2[2]:0;
 const liteUsed=list.filter(u=>typeOf(u)==="lite").length,appUsed=list.filter(u=>typeOf(u)==="crew"||typeOf(u)==="survey").length;
 const ut=ST.licut||"",lt=ST.liclt||"",q=(ST.licq||"").toLowerCase();
 const rows=list.filter(u=>(!ut||(ut==="office")===!!u.isOfficeUser)&&(!lt||typeOf(u)===lt)&&(!q||String(u.userDisplayName||"").toLowerCase().includes(q))).sort((a,b)=>String(a.userDisplayName).localeCompare(String(b.userDisplayName)));
 const bar=(l,u,mx,tip)=>`<div class="sx-lic"><div><b>${l}</b> <span class="sx-i" title="${esc(tip)}">ⓘ</span></div><div style="font-size:11px;margin:4px 0"><b>${u} / ${mx}</b> used</div><div class="sx-licb"><i style="width:${mx?Math.min(100,100*u/mx):0}%"></i></div></div>`;
 return `<div class="sx-card"><div style="display:flex;align-items:center"><b style="font-size:14px">License Usage</b><span class="sp"></span><button class="btn pri" disabled title="Buying licenses is done in Smart Moving">⊕ Get more licenses</button></div>
 <div class="sx-grid2" style="margin-top:10px">${bar("Crew App Lite Licenses",liteUsed,liteMax,"Crew members who can use the lite crew app")}${bar("App Licenses",appUsed,appMax,"Full crew app and pre-move survey app licenses")}</div></div>
 <div class="sx-card" style="margin-top:12px"><div class="sx-uf"><select class="sx-fsel" data-chg="sxlicut"><option value="">Any User Types</option><option value="crew" ${ut==="crew"?"selected":""}>Crew User</option><option value="office" ${ut==="office"?"selected":""}>Office User</option></select><select class="sx-fsel" data-chg="sxliclt"><option value="">All License Types</option>${LIC.map(([k,l])=>`<option value="${k}" ${lt===k?"selected":""}>${l}</option>`).join("")}</select><span class="sp"></span><input class="sx-us" placeholder="Search users..." value="${esc(ST.licq||"")}" data-enter="sxlicq" id="sx_licq"></div>
 <div class="tw"><table class="sx-t sx-lict"><thead><tr><th>USER NAME</th><th>USER TYPE</th><th>LICENSE TYPE</th></tr></thead><tbody>${rows.map(u=>`<tr><td>${esc(u.userDisplayName||"")}</td><td>${u.isOfficeUser?"Office User":"Crew User"}</td><td><select class="sx-licsel" data-chg="sxlicset" data-id="${esc(u.id)}">${LIC.map(([k,l])=>`<option value="${k}" ${typeOf(u)===k?"selected":""}>${l}</option>`).join("")}</select></td></tr>`).join("")||'<tr><td colspan="3" class="mut" style="text-align:center;padding:16px">No users match</td></tr>'}</tbody></table></div>
 <p class="mut sml" style="margin:8px 0 0">${list.length} users. A license picked here is kept in the CRM only; Smart Moving's licenses don't change.</p></div>`};
HEAD["user-application-licenses"]=()=>" ";
Object.assign(ACT,{sxlicq:()=>{const i=document.getElementById("sx_licq");ST.licq=i?i.value.trim():"";route()}});
Object.assign(CHG,{sxlicut:el=>{ST.licut=el.value;route()},sxliclt:el=>{ST.liclt=el.value;route()},
 sxlicset:async el=>{const x=JSON.parse(JSON.stringify(SET["smx:user-application-licenses"]||{}));x[el.dataset.id]=el.value;try{await api("setting_save",{key:"smx:user-application-licenses",value:x});SET["smx:user-application-licenses"]=x;toast("License saved in the CRM");route()}catch(e){fail(e)}}});
/* ---- SmartMoving Labs ---- */
OWN["smartmoving-labs"]=async r=>{const v=cur("smartmoving-labs")||[];
 return `<p style="font-size:12.5px;margin:-4px 0 12px">Welcome to SmartMoving Labs. SmartMoving Labs is your chance to get early access to our newest and most innovative ideas, all designed to make it easier for moving companies like yours to run and grow their business. These features are currently being developed and tested and are not yet part of the main SmartMoving experience. <b>Please note:</b> Features in SmartMoving Labs are still in development and may change significantly or be removed at any time.</p>
 <div class="sx-card"><b style="font-size:13px">New Features</b>${(Array.isArray(v)?v:[]).map((f,i)=>`<div class="sx-labrow"><div><b>${esc(f.displayName||hum(f.featureFlag||""))}</b><div style="font-size:12px">${esc(f.description||"")}</div>${f.featureFlag==="DarkMode"?'<div class="mut sml">In the CRM, each person switches dark mode with the moon button at the top right.</div>':""}</div><label class="sx-sw"><input type="checkbox" data-chg="sxlab" data-i="${i}" ${f.isEnabled?"checked":""}><span></span></label></div>`).join("")}</div>`};
HEAD["smartmoving-labs"]=()=>" ";
/* ---- Distribution Lists: SM's card with branch picker; saves when a box is left ---- */
const DL=[["bookedAndCancelledEmailListCommaDelimited","Booked & Cancelled Job Notification list","Who gets an email when a job is booked or cancelled"],["estimateAcceptedEmailListCommaDelimited","Estimate Accepted/Signed Notification list","Who gets an email when a customer accepts or signs an estimate"],["inventorySubmittedEmailListCommaDelimited","Inventory Submitted Notification List","Who gets an email when a customer sends their inventory"],["documentSignedEmailListCommaDelimited","Document Signed Notification List","Who gets an email when a customer signs a document"],["newReplyReceivedEmailListCommaDelimited","New Email/SMS Received Notification List","Who gets an email when a customer replies by email or text"],["unmatchedOpportunityRepliesCommaDelimited","Unmatched Replies","Who gets replies that can't be matched to a job"]];
OWN["distribution-lists"]=async r=>{const v=cur("distribution-lists")||{};const pgd=pageOf("distribution-lists");const brs=(pgd&&pgd.data&&pgd.data["/select-lists/branches"])||[];const b=ST.dlbr||"";const o=b?((v.byBranch||{})[b]||{}):v;
 return `<div class="sx-card" style="max-width:410px"><div style="text-align:right"><select class="sx-fsel" data-chg="sxdlbr"><option value="">All Branches</option>${brs.map(x=>`<option value="${esc(x.id)}" ${b===x.id?"selected":""}>${esc(x.name)}</option>`).join("")}</select></div>
 ${DL.map(([k,l,t])=>`<label class="sx-f"><span>${esc(l)} <span class="sx-i" title="${esc(t)}">ⓘ</span></span><input data-chg="sxdl" data-k="${k}" value="${esc(o[k]||"")}" placeholder="${b?"Uses the All Branches list":""}"></label>`).join("")}
 <p class="mut sml" style="margin:6px 0 0">Separate emails with commas. Changes save when you leave a box.</p></div>`};
HEAD["distribution-lists"]=()=>" ";
Object.assign(CHG,{
 sxlab:async el=>{const v=JSON.parse(JSON.stringify(cur("smartmoving-labs")||[]));if(v[+el.dataset.i])v[+el.dataset.i].isEnabled=el.checked;await store("smartmoving-labs",v)},
 sxdlbr:el=>{ST.dlbr=el.value;route()},
 sxdl:async el=>{const val=el.value.split(/[,;\s]+/).map(x=>x.trim()).filter(Boolean);if(val.some(x=>!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)))return toast("One of those emails doesn't look right");const v=JSON.parse(JSON.stringify(cur("distribution-lists")||{}));const b=ST.dlbr||"";if(b){v.byBranch=v.byBranch||{};v.byBranch[b]=v.byBranch[b]||{};v.byBranch[b][el.dataset.k]=val.join(",")}else v[el.dataset.k]=val.join(",");await api("setting_save",{key:ckey("distribution-lists"),value:v});SET[ckey("distribution-lists")]=v;toast("Saved")}
});
/* ---------- "Common" pages: Smart Moving's small cards (label on the left, control on the right) ---------- */
const SL=(r,p)=>{const pg=pageOf(r);return ((pg&&pg.data&&pg.data[p])||[]).map(x=>[x.id,x.name])};
const TIP=t=>t?` <span class="sx-i" title="${esc(t)}">ⓘ</span>`:"";
function hrow(o,v){const val=getPath(v,o.k);const id=`data-p="${esc(o.k)}"`;let c="";
 if(o.t==="tog")c=tog(!!val,id+' data-t="b"');
 else if(o.t==="sel")c=`${o.cap?`<small class="sx-cap">${esc(o.cap)}</small>`:""}<select ${id} data-t="${o.num?"n":"s"}">${o.blank!=null?`<option value="">${esc(o.blank)}</option>`:""}${o.o.map(([a,b])=>`<option value="${esc(a)}" ${String(val)===String(a)?"selected":""}>${esc(b)}</option>`).join("")}</select>`;
 else if(o.t==="num")c=`<span class="sx-pre">${o.pre?`<i>${esc(o.pre)}</i>`:""}<input type="number" step="any" min="0" value="${esc(val??"")}" ${id} data-t="n"></span>`;
 else if(o.t==="date"){const s=String(val||"");const iso=/^\d{8}$/.test(s)?s.slice(0,4)+"-"+s.slice(4,6)+"-"+s.slice(6):s.slice(0,10);c=`<input type="date" value="${esc(iso)}" ${id} data-t="d8">`}
 else c=`<input value="${esc(val??"")}" ${id} data-t="s">`;
 return `<div class="sx-hr"><span class="sx-hl">${esc(o.l)}${o.req?" *":""}${o.t==="tog"||o.colon===false?"":":"}${TIP(o.tip)}</span><span class="sx-hc">${c}</span></div>${o.note?`<div class="sx-hn">${esc(o.note)}</div>`:""}`}
/* one card, Save Changes in its footer (Smart Moving keeps the button greyed until something changes) */
function hcard(r,title,rows,v){return `<div class="sx-card sx-hf" data-chg="sxdirty"><div class="sx-hft">${esc(title)}</div><div class="sx-hfb">${rows.map(o=>hrow(o,v)).join("")}</div><div class="sx-hff"><button class="btn sx-save" data-act="sxsave" data-r="${esc(r)}" disabled>Save Changes</button></div></div>`}
/* headed sections whose changes save at once (Smart Moving saves these pages on every change) */
function hsec(title,inner,tip){return `<div class="sx-card sx-sec"><div class="sx-sech">${esc(title)}${TIP(tip)}</div>${inner}</div>`}
function hbox(t,d,ctl){return `<div class="sx-box"><div><b>${esc(t)}</b>${d?`<p>${d}</p>`:""}</div><span>${ctl}</span></div>`}
OWN["estimate-common"]=async r=>{const v=cur(r)||{};return hcard(r,"Common",[
 {k:"defaultOpportunityVersion",l:"Default Opportunity Version",t:"sel",o:SL(r,"/select-lists/opportunity-versions"),tip:"Which estimate layout new opportunities start with. Version 2 is the newer layout with several jobs per opportunity."},
 {k:"defaultNoteSelection",l:"Default note selection",t:"sel",cap:"Default note selection",o:SL(r,"/select-lists/default-note-selections")},
 {k:"customerCanEditInventoryByDefault",l:"Customer can edit inventory on new jobs by default",t:"tog",tip:"New jobs let the customer change their inventory in the customer portal."},
 {k:"autoConfirmNewCalendarEvents",l:"Auto-confirm new surveys and box deliveries",t:"tog",tip:"Surveys and box deliveries are marked confirmed as soon as they are booked."}],v)};
OWN["sales-common"]=async r=>{const v=cur(r)||{};return hcard(r,"Common",[
 {k:"useCombinedEstimatorAndSalesPerson",l:"Enable combined sales and estimator statistics and notifications",t:"tog"},
 {k:"useAutoMarkEstimatesLost",l:"Automatically mark opportunities as lost after move date passes",t:"tog"},
 {k:"daysToWaitForAutoMarkEstimatesLost",l:"Days to wait",t:"num",req:1,colon:false},
 {k:"payCommissionToValuationSeller",l:"Pay Commission to Valuation Seller",t:"tog"}],v)};
OWN["accounting-common"]=async r=>{const v=cur(r)||{};return hcard(r,"Common",[
 {k:"payCommissionsOnSurveys",l:"Pay commission to estimators",t:"tog"},
 {k:"defaultOpportunityInvoiceDate",l:"Default Opportunity Invoice Date",t:"sel",colon:false,o:SL(r,"/select-lists/default-opportunity-invoice-date-options"),note:"Note: This setting doesn’t apply to version 1 opportunities."}],v)};
["estimate-common","sales-common","accounting-common"].forEach(r=>HEAD[r]=()=>" ");
OWN["claims/general-settings"]=async r=>{const v=cur(r)||{};const us=SL(r,"/select-lists/office-users");
 return `<div class="sx-secs" data-chg="sxauto" data-r="${esc(r)}">${hsec("Start Calculating Claims Metrics",`<p class="sx-sd">Define the start date from which the system will begin importing your move data into the Claims module. This date marks the beginning of data collection for claims insights and metrics.</p>${hrow({k:"claimsMetricsStartDate",l:"Claims Start Date",req:1,t:"date",colon:false},v)}`)}
 ${hsec("Annual Insurance Premium",hrow({k:"annualInsurancePremiumAmount",l:"Total Annual Insurance Premium",req:1,t:"num",pre:"$",colon:false},v))}
 ${hsec("Auto Assign New Claim To",`<p class="sx-sd">This user will be the default assignee for new claims created by the customer. If it is not set then it would automatically assign to the sales person of the opportunity.</p>${hrow({k:"defaultClaimAssigneeId",l:"Default Claim Assignee",t:"sel",blank:"Claim Assignee",o:us,colon:false},v)}`)}</div>`};
HEAD["claims/general-settings"]=()=>" ";
const HM=h=>`${Math.floor(h)}h ${Math.round((h%1)*60)}m`;
const JC=[["crewTruckArrival","Crew / truck arrival"],["moveSize","Move size"],["cityToCity","City to city"],["originZip","Origin zip"],["destinationZip","Destination zip"],["volumeWeight","Volume / weight"],["totalEstimatedTime","Total estimated time"],["handicaps","Handicaps"]];
OWN["dispatch-common"]=async r=>{const v=cur(r)||{};const jc=v.jobCardDisplaySettings||{};const hrs=[];for(let q=0;q<=16;q++)hrs.push(q/4);
 const lab=(k,lk,ck,ek)=>`<tr><td><small>${esc(lk)}</small><input data-p="${k}" data-t="s" value="${esc(v[k]||"")}"></td><td>${ck?`<span class="sx-colr"><i style="background:${esc(v[ck]||"#ccc")}"></i><input data-p="${ck}" data-t="s" value="${esc(v[ck]||"")}" maxlength="7"></span>`:""}</td><td><input type="checkbox" data-p="${ek}" data-t="b" ${v[ek]?"checked":""}></td></tr>`;
 return `<div class="sx-secs" data-chg="sxauto" data-r="${esc(r)}">
 ${hsec("General",hbox("Allow Multiple Truck and Crew Assignments","Assign trucks and crew to multiple slots per day.",tog(v.allowMultipleDispatchAssignments,'data-p="allowMultipleDispatchAssignments" data-t="b"'))+hbox("Default Time to Arrive","How long before the start of the first job should the crew arrive?",`<select class="sx-bare" data-p="hoursBefore" data-t="n">${hrs.map(h=>`<option value="${h}" ${+v.hoursBefore===h?"selected":""}>${HM(h)}</option>`).join("")}</select>`))}
 ${hsec("Crew Roles",`<div class="sx-box sx-boxc">${hbox("Assign Crew to Different Roles","Allow assignment of crew to different roles, each with its own hourly rate for payroll.",tog(v.assignCrewToDifferentRoles,'data-p="assignCrewToDifferentRoles" data-t="b"'))}
  ${v.assignCrewToDifferentRoles?`<div class="sx-roles"><b>Adjust Labels and Visibility</b><p>Optionally show and hide specific roles and change their labels. <a class="sx-lnk" data-act="sxgo" data-r="crew-base-rates">Need to adjust payroll?</a></p>
  <table><thead><tr><th>LABEL</th><th>LABEL COLOR</th><th>ENABLED</th></tr></thead><tbody>${lab("crewLabel","Crew Label",null,"isCrewLabelEnabled")}${lab("foremanLabel","Foreman Label","foremanColor","isForemanLabelEnabled")}${lab("driverLabel","Driver Label","driverColor","isDriverLabelEnabled")}</tbody></table></div>`:""}</div>`,"Roles show on the Dispatch board and set each person's hourly rate for payroll.")}
 ${hsec("Job Card Display",hbox("Customize Job Cards","Choose which fields appear on Dispatch Scheduling job cards for each opportunity type. When off, job cards keep the standard layout.",tog(jc.enabled,'data-p="jobCardDisplaySettings.enabled" data-t="b"'))+(jc.enabled?`<table class="sx-t sx-jc"><thead><tr><th>FIELD</th><th>LOCAL</th><th>INTRASTATE</th><th>INTERSTATE</th></tr></thead><tbody>${JC.map(([k,l])=>`<tr><td>${esc(l)}</td>${["local","intrastate","interstate"].map(t=>`<td><input type="checkbox" data-p="jobCardDisplaySettings.${t}.${k}" data-t="b" ${(jc[t]||{})[k]?"checked":""}></td>`).join("")}</tr>`).join("")}</tbody></table>`:""))}</div>`};
HEAD["dispatch-common"]=()=>" ";
Object.assign(CHG,{sxdirty:el=>{const b=el.closest(".sx-hf")?.querySelector(".sx-hff button");if(b)b.disabled=false},
 sxauto:async(el,e)=>{if(BOOT.me.role!=="admin")return toast("Only an admin can change settings.",true);const box=el.closest("[data-r]");const r=box.dataset.r;const v=readFields(box,cur(r));const tp=e&&e.target&&e.target.dataset.p;if(tp&&/Color$/.test(tp)){const c=getPath(v,tp);if(c&&!/^#[0-9a-f]{3,8}$/i.test(c))return toast("Use a color like #7ae7bf",true)}try{await store(r,v)}catch(e){fail(e)}}});
/* ---------- Estimates lists ---------- */
const GCOL=["#DC2127","#FF887C","#FFB878","#FBD75B","#7AE7BF","#51B749","#46D6DB","#5484ED","#A4BDFC","#DBADFF","#E1E1E1"];
const isAdm=()=>BOOT.me&&BOOT.me.role==="admin";
/* Custom Information Fields: three labels, each with Enabled */
OWN["custom-information-fields"]=async r=>{const v=cur(r)||{};
 return `<div class="sx-card" style="max-width:440px" data-chg="sxauto" data-r="${r}"><div class="sx-grey"><b>Customize field labels</b><p>Add customizable fields to all opportunities</p>
 <table class="sx-cif"><thead><tr><th>LABEL</th><th>ENABLED</th></tr></thead><tbody>${[1,2,3].map(n=>{const on=!!v["customField"+n+"Enabled"];return `<tr><td><small>Custom Field ${n}</small><input data-p="customField${n}Label" data-t="s" value="${esc(v["customField"+n+"Label"]||"")}" placeholder="Enter field label" ${on?"":"disabled"}></td><td><input type="checkbox" data-p="customField${n}Enabled" data-t="b" ${on?"checked":""}></td></tr>`}).join("")}</tbody></table></div></div>`};
HEAD["custom-information-fields"]=()=>" ";
/* working copies for pages saved with a Save Changes button (Price Ranges, Hourly Ranges) */
const DR={};const draft=r=>DR[r]||(DR[r]=JSON.parse(JSON.stringify(cur(r)||{})));
const pullDraft=r=>{const host=document.querySelector("#view .sx-host");if(host&&DR[r])DR[r]=readFields(host,DR[r]);return DR[r]};
const money2=n=>"$"+Number(n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
OWN["range-tables"]=async r=>{const d=draft(r);const e=d.entries||(d.entries=[]);
 return `<div class="sx-card sx-pr" style="max-width:440px;padding:0"><table class="sx-t"><thead><tr><th>COST RANGE</th><th style="text-align:right">DISPLAY AS</th></tr></thead><tbody>
 ${e.map((x,i)=>`<tr><td>${money2(i?e[i-1].value:0)} - <span class="sx-inl">$<input type="number" step="any" data-p="entries.${i}.value" data-t="n" value="${esc(x.value)}"></span></td><td style="text-align:right"><span class="sx-inl">$<input type="number" step="any" data-p="entries.${i}.lowValue" data-t="n" value="${esc(x.lowValue)}"></span> - <span class="sx-inl">$<input type="number" step="any" data-p="entries.${i}.highValue" data-t="n" value="${esc(x.highValue)}"></span> <button class="sx-trash" data-act="sxdr" data-r="${r}" data-op="del" data-i="${i}" title="Delete">🗑</button></td></tr>`).join("")||`<tr><td colspan="2" class="mut" style="text-align:center;padding:16px">No ranges yet.</td></tr>`}
 </tbody></table><div class="sx-prf"><a class="sx-lnk" data-act="sxdr" data-r="${r}" data-op="add">⊕ Add Range</a><span class="sp"></span><button class="btn" data-act="sxdr" data-r="${r}" data-op="clear" style="color:var(--bad)">Clear</button><button class="btn pri" data-act="sxdr" data-r="${r}" data-op="sample">Apply Sample Price Range Table</button></div></div>`};
const RSAMPLE={"range-tables":()=>{const m=mainData(pageOf("range-tables"));return JSON.parse(JSON.stringify((m&&m.v&&m.v.entries)||[]))},
 "hourly-ranges":()=>[{volume:0,low:0,lowDirection:"above",high:1,highDirection:"above"},{volume:500,low:0,lowDirection:"above",high:1.5,highDirection:"above"},{volume:1000,low:0.5,lowDirection:"below",high:2,highDirection:"above"},{volume:2000,low:1,lowDirection:"below",high:3,highDirection:"above"}]};
const hrDesc=x=>{const f=(h,dir)=>(dir==="below"?"-":"+")+(+h||0)+"h";return f(x.low,x.lowDirection)+" to "+f(x.high,x.highDirection)};
OWN["hourly-ranges"]=async r=>{const d=draft(r);const e=d.entries||(d.entries=[]);const basis=d.sizeBasis||"Volume";const unit=basis==="Weight"?"lbs":"cu ft";
 const ex=1000,est=7;const row=[...e].sort((a,b)=>b.volume-a.volume).find(x=>+x.volume<=ex);const lo=row?(row.lowDirection==="below"?est-row.low:est+ +row.low):est,hi=row?(row.highDirection==="below"?est-row.high:est+ +row.high):est+2;
 return `<div class="sx-card" style="max-width:440px"><div class="sx-grey sx-flex"><div><b>Apply Hourly Ranges to New Charges</b><p>For labor charges added by hand. Charges from a tariff follow its <a class="sx-lnk" data-act="sxgo" data-r="tariff-opportunity-type-settings">Pricing Method Defaults</a>.</p></div>${tog(d.applyToNewChargesAutomatically,'data-p="applyToNewChargesAutomatically" data-t="b"')}</div>
 <label class="sx-f" style="max-width:170px;margin-top:12px">Ranges Are Based On<select data-p="sizeBasis" data-t="s" data-chg="sxdrre" data-r="${r}"><option ${basis==="Volume"?"selected":""}>Volume</option><option ${basis==="Weight"?"selected":""}>Weight</option></select></label>
 <table class="sx-t" style="margin-top:10px"><thead><tr><th>${basis.toUpperCase()} (${unit.toUpperCase()})</th><th style="text-align:right">RANGE AROUND ESTIMATED TIME <span class="sx-i" title="How far below or above the estimated time each end of the customer's range lands">ⓘ</span></th><th style="width:30px"></th></tr></thead><tbody>
 ${e.map((x,i)=>`<tr><td><a class="sx-name" data-act="sxhr" data-r="${r}" data-i="${i}">${Number(x.volume||0).toLocaleString()}+ ${unit}</a></td><td style="text-align:right">${esc(hrDesc(x))}</td><td><button class="sx-trash" data-act="sxdr" data-r="${r}" data-op="del" data-i="${i}">🗑</button></td></tr>`).join("")}
 <tr><td colspan="3"><a class="sx-lnk" data-act="sxhr" data-r="${r}" data-i="-1">+ Add Range</a></td></tr></tbody></table>
 <div style="display:flex;justify-content:flex-end;gap:8px;margin:12px 0"><button class="btn" data-act="sxdr" data-r="${r}" data-op="clear" style="color:var(--bad);border-color:var(--bad)">Clear</button><button class="btn pri" data-act="sxdr" data-r="${r}" data-op="sample">Apply Sample</button></div>
 <div class="sx-info">ⓘ With these settings, a <b>${est}h</b> estimate at <b>${ex.toLocaleString()} ${unit}</b> is shown to the customer as <b>${lo}h to ${hi}h</b>. ${row?`The ${Number(row.volume).toLocaleString()}+ ${unit} row applies.`:"No row covers that size, so the default range applies."}</div></div>`};
["range-tables","hourly-ranges"].forEach(r=>HEAD[r]=()=>`<button class="btn sx-save" data-act="sxdrsave" data-r="${r}">Save Changes</button>`);
function hrPanel(r,i){const d=pullDraft(r);const e=d.entries||[];const x=i>=0?e[i]:{volume:"",low:"",lowDirection:"above",high:"",highDirection:"above"};const unit=(d.sizeBasis==="Weight")?"lbs":"cu ft";
 const dir=(k,v)=>`<label class="sx-f">Direction<select id="sx_hr_${k}"><option ${v!=="below"?"selected":""}>above</option><option ${v==="below"?"selected":""}>below</option></select></label>`;
 sidePanel(`${i>=0?"Edit":"Add"} Hourly Range`,`<label class="sx-f">${d.sizeBasis==="Weight"?"Weight":"Volume"} (${unit}) *<input id="sx_hr_v" type="number" value="${esc(x.volume)}" placeholder="${d.sizeBasis==="Weight"?"Weight":"Volume"} (${unit})"></label>
  <div class="sx-grid2"><label class="sx-f">Low End Of The Range *<span class="sx-suf"><input id="sx_hr_l" type="number" step="0.25" value="${esc(x.low)}" placeholder="Low End Of The Range"><i>hrs</i></span></label>${dir("ld",x.lowDirection)}
  <label class="sx-f">High End Of The Range *<span class="sx-suf"><input id="sx_hr_h" type="number" step="0.25" value="${esc(x.high)}" placeholder="High End Of The Range"><i>hrs</i></span></label>${dir("hd",x.highDirection)}</div>`,
  `<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxhrok" data-r="${r}" data-i="${i}">${i>=0?"Save":"Add"}</button>`)}
/* a Smart Moving style side panel (title bar, body, footer buttons) */
function sidePanel(title,bodyHtml,footHtml){document.getElementById("sx_panel")?.remove();const d=document.createElement("div");d.id="sx_panel";
 d.innerHTML=`<div class="xp-bg" data-act="sxclose"></div><div class="xp sx-xp"><div class="xp-h"><b>${esc(title)}</b><button data-act="sxclose">✕</button></div><div class="xp-b">${bodyHtml}</div><div class="xp-f"><span class="sp" style="flex:1"></span>${footHtml}</div></div>`;document.body.appendChild(d);setTimeout(()=>d.querySelector(".xp-b input")?.focus(),30)}
/* Service Types: enabled, name, scaling factor, color, activities */
const SYS_ST=new Set(["Moving","Packing","MovingAndPacking"]);
OWN["service-types"]=async r=>{const v=cur(r)||[];
 return `<div class="sx-card sx-st" style="max-width:540px" data-chg="sxauto" data-r="${r}"><table><thead><tr><th>Enabled</th><th>Service Type</th><th>Scaling Factor</th><th>Color</th><th></th></tr></thead><tbody>${v.map((s,i)=>`<tr><td><span class="sx-g">☰</span>${SYS_ST.has(s.jobType)?"":`<input type="checkbox" data-p="${i}.isActive" data-t="b" ${s.isActive?"checked":""}>`}</td>
 <td><input data-p="${i}.name" data-t="s" value="${esc(s.name)}" ${s.canEdit?"":"readonly"} class="${s.canEdit?"":"sx-ro"}"></td><td><span class="sx-suf"><input type="number" data-p="${i}.serviceTypeScalingFactorPercentAsWholeNumber" data-t="n" value="${esc(s.serviceTypeScalingFactorPercentAsWholeNumber??100)}"><i>%</i></span></td>
 <td><button class="sx-dot" style="background:${esc(s.color||"#5484ED")}" data-act="sxcolor" data-r="${r}" data-i="${i}" title="Color"></button></td><td>${s.canEdit?`<a class="sx-lnk" data-act="sxact" data-r="${r}" data-i="${i}">Set Activities</a>`:""}</td></tr>`).join("")}</tbody></table></div>`};
HEAD["service-types"]=()=>" ";
/* Truck and Crew Tags: two tables; Smart Moving's built-in tags stay hidden */
const TAGP={truck:"/settings/truck-attributes",crew:"/settings/crew-attributes"};
const tagsOf=()=>{const e=edited("tags");if(e)return JSON.parse(JSON.stringify(e));const pg=pageOf("tags");const d=(pg&&pg.data)||{};return {truck:JSON.parse(JSON.stringify(d[TAGP.truck]||[])),crew:JSON.parse(JSON.stringify(d[TAGP.crew]||[]))}};
OWN["tags"]=async r=>{const t=tagsOf();const card=(k,h)=>`<div class="sx-card" style="max-width:420px;margin-bottom:12px"><div class="sx-ch" style="border-bottom:1px solid #e3e6ea;padding-bottom:12px;margin-bottom:12px"><b style="font-weight:500;font-size:14px">${h}</b><span class="sp"></span><a class="sx-lnk" data-act="sxtag" data-k="${k}" data-i="-1">⊕Add Row</a></div>
 <table class="sx-t sx-tagt"><thead><tr><th>NAME</th><th>DESCRIPTION</th><th style="width:30px"></th></tr></thead><tbody>${t[k].map((x,i)=>x.isStatic?"":`<tr><td>${esc(x.name)}</td><td>${esc(x.description||"--")}</td><td><button class="sx-kb" data-act="sxtagkb" data-k="${k}" data-i="${i}">⋮</button></td></tr>`).join("")}</tbody></table></div>`;
 return card("truck","Truck Tag Settings")+card("crew","Crew Tag Settings")};
HEAD["tags"]=()=>" ";
function tagPanel(k,i){const t=tagsOf();const x=i>=0?t[k][i]:{name:"",description:""};const one=k==="truck"?"Truck Tag":"Crew Tag";
 sidePanel(`${i>=0?"Edit":"Add"} ${one}`,`<label class="sx-f">Name *<input id="sx_tg_n" value="${esc(x.name)}" placeholder="Name"></label><label class="sx-f">Description<input id="sx_tg_d" value="${esc(x.description||"")}" placeholder="Description"></label>`,
  i>=0?`<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxtagok" data-k="${k}" data-i="${i}">Save</button>`:`<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxtagok" data-k="${k}" data-i="-1">Create</button><button class="btn pri" data-act="sxtagok" data-k="${k}" data-i="-1" data-more="1">Create and Add Another</button>`)}
const kbMenu=(el,items)=>{document.getElementById("sx_kbm")?.remove();const m=document.createElement("div");m.id="sx_kbm";const b=el.getBoundingClientRect();m.style.cssText=`position:fixed;top:${b.bottom+2}px;left:${b.right-130}px`;m.innerHTML=items;document.body.appendChild(m);setTimeout(()=>document.addEventListener("click",()=>m.remove(),{once:true}),0)};
Object.assign(ACT,{
 sxdr:el=>{const r=el.dataset.r,op=el.dataset.op;const d=pullDraft(r)||draft(r);d.entries=d.entries||[];
  if(op==="add"){const last=d.entries[d.entries.length-1];const v=last?(+last.value||0)+25:100;d.entries.push(r==="range-tables"?{value:v,lowValue:v,highValue:v+50}:{volume:0,low:0,lowDirection:"above",high:1,highDirection:"above"})}
  if(op==="del")d.entries.splice(+el.dataset.i,1);
  if(op==="clear"){if(!confirm("Clear every row? Nothing is saved until you press Save Changes."))return;d.entries=[]}
  if(op==="sample")d.entries=RSAMPLE[r]();
  route()},
 sxdrsave:async el=>{const r=el.dataset.r;if(!isAdm())return toast("Only an admin can change settings.",true);const d=pullDraft(r)||draft(r);
  if(r==="range-tables"){d.entries=(d.entries||[]).filter(x=>x.value!=null).sort((a,b)=>a.value-b.value);if(d.entries.some(x=>x.lowValue>x.highValue))return toast("A Display As range has its low end above its high end.",true)}
  if(r==="hourly-ranges")d.entries=(d.entries||[]).sort((a,b)=>a.volume-b.volume);
  try{delete DR[r];await store(r,d)}catch(e){fail(e)}},
 sxhr:el=>hrPanel(el.dataset.r,+el.dataset.i),
 sxhrok:el=>{const r=el.dataset.r,i=+el.dataset.i;const g=id=>document.getElementById(id);const x={volume:Number(g("sx_hr_v").value),low:Number(g("sx_hr_l").value),lowDirection:g("sx_hr_ld").value,high:Number(g("sx_hr_h").value),highDirection:g("sx_hr_hd").value};
  if(g("sx_hr_v").value===""||g("sx_hr_l").value===""||g("sx_hr_h").value==="")return toast("Fill in the size and both ends of the range.",true);const d=draft(r);d.entries=d.entries||[];if(i>=0)d.entries[i]=x;else d.entries.push(x);document.getElementById("sx_panel")?.remove();route();toast("Added. Press Save Changes to keep it.")},
 sxcolor:el=>{const r=el.dataset.r,i=+el.dataset.i;kbMenu(el,`<div class="sx-pal">${GCOL.map(c=>`<button style="background:${c}" data-act="sxcolorset" data-r="${r}" data-i="${i}" data-c="${c}"></button>`).join("")}</div>`);const m=document.getElementById("sx_kbm");if(m){m.style.left=(el.getBoundingClientRect().left-8)+"px"}},
 sxcolorset:async el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const r=el.dataset.r;const v=JSON.parse(JSON.stringify(cur(r)||[]));v[+el.dataset.i].color=el.dataset.c;try{await store(r,v)}catch(e){fail(e)}},
 sxact:el=>{const r=el.dataset.r,i=+el.dataset.i;const s=(cur(r)||[])[i]||{};const A=[["hasActivityLoading","Loading"],["hasActivityFinishedLoading","Finished Loading"],["hasActivityUnloading","Unloading"]];
  kbMenu(el,A.map(([k,l])=>`<label class="sx-chk" style="padding:6px 10px" onclick="event.stopPropagation()"><input type="checkbox" data-chg="sxactset" data-r="${r}" data-i="${i}" data-k="${k}" ${s[k]?"checked":""}> ${l}</label>`).join(""))},
 sxtag:el=>tagPanel(el.dataset.k,+el.dataset.i),
 sxtagkb:el=>kbMenu(el,`<button data-act="sxtag" data-k="${el.dataset.k}" data-i="${el.dataset.i}">✎ Edit</button><button data-act="sxtagdel" data-k="${el.dataset.k}" data-i="${el.dataset.i}" style="color:var(--bad)">🗑 Delete</button>`),
 sxtagok:async el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const k=el.dataset.k,i=+el.dataset.i;const n=document.getElementById("sx_tg_n").value.trim(),ds=document.getElementById("sx_tg_d").value.trim();if(!n)return toast("Name is required.",true);
  const t=tagsOf();if(i>=0)Object.assign(t[k][i],{name:n,description:ds||null});else t[k].push({id:"crm-"+Math.random().toString(36).slice(2,10),name:n,description:ds||null,isStatic:null});
  try{await store("tags",t);if(el.dataset.more)tagPanel(k,-1);else document.getElementById("sx_panel")?.remove()}catch(e){fail(e)}},
 sxtagdel:async el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const k=el.dataset.k,i=+el.dataset.i;const t=tagsOf();if(!confirm("Delete the tag “"+t[k][i].name+"” in the CRM? Smart Moving is not changed."))return;t[k].splice(i,1);try{await store("tags",t)}catch(e){fail(e)}}});
Object.assign(CHG,{sxdrre:el=>{pullDraft(el.dataset.r);route()},
 sxactset:async el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const r=el.dataset.r;const v=JSON.parse(JSON.stringify(cur(r)||[]));v[+el.dataset.i][el.dataset.k]=el.checked;try{await api("setting_save",{key:ckey(r),value:v});SET[ckey(r)]=v;toast("Saved")}catch(e){fail(e)}}});
/* ---------- simple lists laid out like Smart Moving (card title, Add Row, one column of names, side panel) ---------- */
const SIMPLE={"job-cancellation":{card:"Reasons",th:["CANCELLATION REASONS"],one:"Job Cancellation Reason",f:[["name","Name",1]]},
 "parking-options":{card:"Parking Options Settings",th:["DESCRIPTIONS"],one:"Parking Option",f:[["description","Description",1]]},
 "regions":{card:"",top:"Add Region",th:["NAME","DESCRIPTION"],one:"Region",f:[["name","Name",1],["description","Description"]],empty:"No regions added yet."},
 "bad-lead-reasons":{card:"Reasons",th:["BAD LEAD REASONS"],one:"Bad Lead Reason",f:[["name","Name",1]]},
 "lead-lost-reasons":{card:"Lead Lost Reasons Settings",th:["NAME"],one:"Lead Lost Reason",f:[["name","Name",1]]}};
function simpleList(r){const c=SIMPLE[r];let v=cur(r);if(!Array.isArray(v))v=[];const k0=c.f[0][0];const key=v.length&&!(k0 in v[0])?("name" in v[0]?"name":"description"):k0;
 const rows=v.map((o,i)=>`<tr><td class="sx-g">☰</td><td><a class="sx-name" data-act="sxrow" data-r="${esc(r)}" data-i="${i}">${esc(o[key]||"(no name)")}</a></td>${c.f.slice(1).map(([k])=>`<td>${esc(o[k]||"--")}</td>`).join("")}<td><button class="sx-kb" data-act="sxkb" data-r="${esc(r)}" data-i="${i}">⋮</button></td></tr>`).join("");
 return `<div class="sx-card sx-sl" style="max-width:${c.f.length>1?520:440}px">${c.card||!c.top?`<div class="sx-ch"><b style="font-weight:500;font-size:14px">${esc(c.card)}</b><span class="sp"></span><a class="sx-lnk" data-act="sxrow" data-r="${esc(r)}" data-i="-1">⊕ Add Row</a></div>`:""}
 <table class="sx-t"><thead><tr><th style="width:26px"></th>${c.th.map(t=>`<th>${esc(t)}</th>`).join("")}<th style="width:34px"></th></tr></thead><tbody>${rows||`<tr><td colspan="${c.th.length+2}" class="mut" style="text-align:center;padding:16px">${esc(c.empty||"Nothing added yet.")}</td></tr>`}</tbody></table></div>`}
Object.keys(SIMPLE).forEach(r=>{OWN[r]=async rr=>simpleList(rr);HEAD[r]=()=>SIMPLE[r].top?`<button class="btn pri" data-act="sxrow" data-r="${r}" data-i="-1">${esc(SIMPLE[r].top)}</button>`:" "});
async function syncStatuses(list){const v=list.map(s=>s.name).filter(Boolean).join("\n");try{await api("setting_save",{key:"lead_statuses",value:v});SET.lead_statuses=v}catch(_){}}
const css=document.createElement("style");css.textContent=`
.sx-search{margin:-4px 0 12px}.sx-search input{width:100%;padding:8px 12px 8px 30px;border:1px solid var(--line);border-radius:4px;background:var(--panel) no-repeat 10px center;font-size:13px}
.sx-wrap{display:grid;grid-template-columns:200px minmax(0,1fr);gap:18px;align-items:start}
.sx-menu{position:sticky;top:64px;max-height:calc(100vh - 120px);overflow:auto;padding-right:4px}
.sx-g1{display:flex;justify-content:space-between;align-items:center;width:100%;border:0;background:none;color:var(--text);font-size:13.5px;padding:7px 4px;cursor:pointer;text-align:left}
.sx-g1 i{font-style:normal;color:var(--muted);font-size:15px}.sx-g1.open i{font-size:13px}
.sx-new{font-style:normal;font-size:9px;font-weight:700;background:#d9f5e3;color:#1c7c3f;border-radius:3px;padding:1px 4px;margin-left:4px}
.sx-g2{display:flex;flex-direction:column;padding:0 0 6px 6px}.sx-g2 button{border:0;background:none;text-align:left;padding:5px 6px;font-size:12px;color:var(--text);cursor:pointer;border-radius:3px}
.sx-g2 button.on{background:var(--panel2);font-weight:600}.sx-g2 button:hover{background:var(--panel2)}
.sx-main .setm{display:block}.sx-main .setm>.card{background:none;box-shadow:none;border:0;padding:0}
.sx-ph{display:flex;align-items:flex-start;gap:12px;margin:0 0 14px}.sx-h{font-size:20px!important;font-weight:600!important;margin:0 0 4px}.sx-d{color:var(--muted);font-size:13px;max-width:560px;margin:0}
.sx-host>h2.sx-h{margin-bottom:12px}
.sx-card{background:var(--panel);border:1px solid var(--line);border-radius:4px;box-shadow:0 1px 2px rgba(0,0,0,.04);padding:12px 14px;margin:0 0 14px}
.sx-ch{display:flex;align-items:center;gap:6px;padding:4px 2px 12px;border-bottom:1px solid var(--line);margin-bottom:12px}
.sx-lnk{color:var(--link);cursor:pointer;font-size:13px;text-decoration:none}
.sx-t{width:100%;border-collapse:collapse;border:1px solid var(--line)}.sx-t th{font-size:10.5px;font-weight:700;letter-spacing:.03em;text-align:left;padding:9px 8px;background:var(--panel2);color:var(--text)}
.sx-t td{padding:10px 8px;border-top:1px solid var(--line);font-size:12.5px}.sx-t tr:hover td{background:var(--panel2)}
.sx-g{color:var(--muted);font-size:11px;text-align:center;cursor:grab}.sx-name{color:var(--link);cursor:pointer}.sx-ck{color:#3fba6c;font-weight:700}
.sx-kb{border:0;background:none;color:var(--muted);cursor:pointer;font-size:16px;line-height:1}
#sx_kbm{z-index:95;background:var(--panel);border:1px solid var(--line);border-radius:4px;box-shadow:var(--shadow);min-width:130px;padding:4px 0;display:flex;flex-direction:column}#sx_kbm button{border:0;background:none;text-align:left;padding:7px 12px;cursor:pointer;color:var(--text);font-size:13px}#sx_kbm button:hover{background:var(--panel2)}
.sx-tog{position:relative;display:inline-block;width:36px;height:20px;flex:none}.sx-tog input{opacity:0;width:0;height:0;position:absolute}.sx-tog i{position:absolute;inset:0;background:#d6d9de;border-radius:20px;transition:.15s;cursor:pointer}
.sx-tog i:before{content:"";position:absolute;width:16px;height:16px;left:2px;top:2px;background:#fff;border-radius:50%;transition:.15s;box-shadow:0 1px 2px rgba(0,0,0,.25)}.sx-tog input:checked+i{background:#4cbb6c}.sx-tog input:checked+i:before{transform:translateX(16px)}.sx-tog input:disabled+i{opacity:.5;cursor:default}
.sx-form{max-width:520px}.sx-form .sx-f{margin-bottom:4px}.sx-form .sx-fr{border-bottom:0}
.sx-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px 16px}.sx-grid1{display:flex;flex-direction:column;gap:10px}
.sx-f{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--muted)}.sx-f input,.sx-f textarea{font-size:13px;color:var(--text)}.sx-w{grid-column:1/-1}
.sx-fr{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:13px;padding:6px 0;border-bottom:1px dashed var(--line)}
.sx-sub{grid-column:1/-1;border-top:1px solid var(--line);padding-top:10px;margin-top:4px}.sx-subh{font-weight:600;font-size:13px;margin-bottom:8px}
.sx-save{background:#4cbb6c!important;border-color:#4cbb6c!important;color:#fff!important}
.sx-note{background:var(--panel2);border-left:3px solid #f0a020;padding:9px 12px;font-size:12.5px;margin:0 0 14px;border-radius:3px;max-width:780px}
.sx-tc{max-width:780px;padding:14px}.sx-cat{font-weight:600;font-size:14px;margin:2px 0 12px}
.sx-trow{display:flex;gap:12px;align-items:flex-start;background:var(--panel2);border-radius:4px;padding:11px 14px;margin:0 0 10px}
.sx-tn{font-weight:600;color:var(--text);cursor:pointer;font-size:13px}.sx-tn:hover{color:var(--link)}.sx-auto{color:#2d6cc0;font-size:12px}
.sx-td{font-size:12px;margin-top:3px}.sx-tm{font-size:11px;color:var(--muted);font-style:italic;margin-top:4px}.sx-ev{font-size:11.5px;color:var(--muted);margin-top:3px}
.sx-ed{max-width:780px;margin:0 auto}.sx-edh{display:flex;align-items:center;gap:10px;margin:4px 0 14px;font-size:15px}.sx-back{cursor:pointer;color:var(--link);font-size:20px;text-decoration:none}
.sx-edbar{display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid var(--line);font-size:12.5px}.sx-edbar input{border:0;background:none;font-size:13px;min-width:260px;box-shadow:none}
.sx-tab{cursor:pointer;color:var(--link);padding:2px 0;font-size:12.5px}.sx-tab.on{color:var(--text);border-bottom:2px solid #2d6cc0;font-weight:600}
.sx-prev{display:flex;flex-direction:column;gap:12px}.sx-mail{border:1px solid var(--line);border-radius:4px;padding:14px;background:#fff;color:#222;max-height:520px;overflow:auto}.sx-bub{align-self:flex-start;max-width:340px;background:#e9edf3;color:#222;border-radius:14px;padding:9px 12px;white-space:pre-wrap;font-size:13px}
.sx-bh select{padding:4px 6px;font-size:12.5px;width:auto;min-width:120px}.sx-hol input{width:auto!important;margin:0}.sx-hol{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px 14px;font-size:12.5px}.sx-hol label{display:flex;gap:6px;align-items:center}
.sx-cod{max-width:520px}.sx-lock{position:relative;display:block}.sx-lock i{position:absolute;left:9px;top:50%;transform:translateY(-50%);font-style:normal;font-size:11px;opacity:.6}.sx-lock input{padding-left:26px!important;width:100%;background:var(--panel2)}
.sx-hint{font-size:10.5px;color:var(--muted)}.sx-addr{font-size:14px;color:var(--text);margin:4px 0 8px}.sx-sep{border-top:1px solid var(--line);margin:6px -14px 12px}
.sx-hours{display:flex;flex-direction:column;gap:8px}.sx-hr{display:grid;grid-template-columns:96px 70px 1fr 10px 1fr;align-items:center;gap:8px;font-size:12.5px}.sx-hr select{font-size:12.5px;padding:6px}
.sx-hol1{display:flex;flex-direction:column;gap:9px}.sx-hol1 input{accent-color:#2d6cc0}
.sx-bc{max-width:690px;padding:14px}.sx-bt{display:flex;align-items:center;gap:4px;font-size:15px;margin-bottom:14px}.sx-i{color:var(--muted);font-size:11px;cursor:help}
.sx-logo{border:1px dashed #6b9bd6;width:246px;padding:10px;border-radius:2px}.sx-logo img{width:100%;display:block;background:#fff}.sx-logob{display:flex;gap:8px;justify-content:flex-end;margin-top:6px}.sx-logob .btn{font-size:11.5px;padding:5px 8px}
.sx-rad{display:flex;flex-direction:column;gap:6px;margin:6px 0 4px 12px}.sx-rad i{font-size:10.5px;color:var(--muted)}
.sx-col{display:flex;align-items:center;border:1px solid var(--line);border-radius:3px;overflow:hidden;background:var(--panel)}.sx-col i{font-style:normal;background:var(--panel2);padding:7px 10px;color:var(--muted);border-right:1px solid var(--line)}.sx-col input[data-col]{border:0!important;flex:1;box-shadow:none!important;text-transform:uppercase}.sx-col input[type=color]{width:26px!important;height:22px;border:0;padding:0;margin-right:6px;background:none;cursor:pointer}
.sx-rte{border:1px solid var(--line);border-radius:3px;margin-top:4px}.sx-rtb{display:flex;gap:2px;flex-wrap:wrap;padding:6px;border-bottom:1px solid var(--line)}.sx-rtb button{border:0;background:none;min-width:26px;padding:3px 6px;cursor:pointer;color:var(--text);font-size:13px;border-radius:3px}.sx-rtb button:hover{background:var(--panel2)}
.sx-rta{min-height:220px;padding:12px;font-size:12px;outline:none;background:#fff;color:#333}.sx-css{width:100%;min-height:220px;font-family:monospace;font-size:11.5px;margin-top:6px}.sx-pv{border:1px solid var(--line);border-radius:4px;margin-top:12px;overflow:hidden}
.sx .sp{flex:1}.sx-uf{display:flex;gap:14px;align-items:center;margin:2px 0 12px}.sx-fsel{border:0!important;background:none!important;color:var(--link)!important;font-size:13px!important;padding:2px 0!important;width:auto!important;cursor:pointer;box-shadow:none!important}.sx-us{width:200px!important;font-size:12.5px}
.sx-ut td{white-space:nowrap}.sx-pg{display:flex;flex-wrap:wrap;gap:2px;justify-content:center;padding:12px}.sx-pg a{padding:5px 9px;border:1px solid #dfe3ea;border-radius:3px;font-size:12.5px;cursor:pointer;color:#1f6fd1;background:#fff}.sx-pg a.on{background:#1f6fd1;color:#fff;border-color:#1f6fd1;cursor:default}.sx-pg a.off{color:#aab;cursor:default}.sx-aud td{font-size:12.5px;vertical-align:top}.sx-ico{position:relative;display:block}.sx-ico input{padding-right:28px;width:100%}.sx-ico i{position:absolute;right:9px;top:50%;transform:translateY(-50%);font-style:normal;color:#999;font-size:12px}.sx-camp{display:flex;align-items:center;justify-content:space-between;background:#f0f1f3;padding:12px 14px;margin-top:12px;cursor:pointer;color:inherit}.sx-camp .ok{color:#3fba6c}.sx-camp span{font-size:20px}.sx-ok{background:#e3f4e6;color:#2e7d43;padding:9px 12px;font-size:12.5px;margin-bottom:12px}.sx-step{display:grid;grid-template-columns:1fr 1fr;gap:18px;background:#f3f4f6;padding:14px;margin-bottom:12px}.sx-step p{font-size:11.5px;margin:4px 0 0}.sx-step .sx-f{margin-bottom:10px}.sx-lic{background:#f3f4f6;padding:12px 10px}.sx-licb{height:4px;background:#e1e3e7;width:90%}.sx-licb i{display:block;height:4px;background:#2e9e45}.sx-licsel{width:175px!important;padding:4px 8px!important}.sx-lict td{vertical-align:middle!important;padding-top:4px!important;padding-bottom:4px!important}.sx-labrow{display:flex;align-items:center;gap:16px;background:#f3f4f6;padding:12px 14px;margin-top:10px}.sx-labrow>div{flex:1}.sx-sw{position:relative;display:inline-block;width:30px;height:16px;flex:none}.sx-sw input{opacity:0;width:0;height:0}.sx-sw span{position:absolute;inset:0;background:#ccc;border-radius:16px;cursor:pointer}.sx-sw span:before{content:"";position:absolute;width:12px;height:12px;left:2px;top:2px;background:#fff;border-radius:50%;transition:.15s}.sx-sw input:checked+span{background:#3fba6c}.sx-sw input:checked+span:before{transform:translateX(14px)}.sx-tip{background:#dbe6f6;padding:9px 12px;font-size:12.5px;font-weight:600;margin:0 0 12px;border-radius:2px}.sx-bar{position:relative;height:22px;background:#f0f0f0;margin-top:10px}.sx-bar i{position:absolute;left:0;top:0;bottom:0;background:#2f6dc4}.sx-bar i.fc,.sx-leg i.fc{background:repeating-linear-gradient(135deg,#2f6dc4 0 1px,#fff 1px 6px)}.sx-barl{display:flex;justify-content:space-between;font-size:11px;margin-top:3px}.sx-leg{display:flex;gap:6px;align-items:stretch}.sx-leg i{width:14px;background:#2f6dc4}.sx-leg small{display:block;font-size:10px;font-weight:600}.sx-leg b{font-size:14px}.sx-sum div{display:flex;justify-content:space-between;font-size:13.5px;padding:6px 0}.sx-sum .tot{font-size:16px;font-weight:600}.sx-sum .tot span:last-child{font-size:24px}.sx-sum hr{border:0;border-top:1px solid #e3e6eb;margin:8px 0}.sx-pill{font-size:10px;background:#fff3d6;color:#8a5a00;border-radius:3px;padding:1px 5px;margin-left:4px}
.sx-uedit{max-width:620px}.sx-tabs{display:flex;gap:14px;border-bottom:1px solid var(--line);margin:-6px 0 12px;padding-bottom:4px}
.sx-grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px;margin-bottom:10px}.sx-grid3{display:grid;grid-template-columns:1.2fr 1fr .8fr;gap:10px 12px;margin-bottom:10px}
.sx-grid2 select,.sx-grid3 select{font-size:13px}.sx-acc{display:flex;justify-content:space-between;align-items:center;gap:10px;background:var(--panel2);border-radius:4px;padding:12px;font-size:13px}
.sx-chk{display:inline-flex!important;flex-direction:row!important;align-items:center;gap:6px;font-size:13px;color:var(--text);white-space:nowrap}.sx-chk input{width:auto!important;margin:0}
.sx-crow{display:grid;grid-template-columns:150px 110px 60px 40px;align-items:center;gap:8px;padding:9px 4px;font-size:13px}.sx-crow input{padding:6px;font-size:12.5px}.sx-warn{font-style:normal;display:inline-block;width:13px;height:13px;border-radius:50%;background:#e08a2c;color:#fff;font-size:9px;text-align:center;line-height:13px}
.sx-photo{display:flex;align-items:center;gap:12px;margin-top:6px}.sx-ph0{width:70px;height:70px;border:1px dashed var(--line);display:flex;align-items:center;justify-content:center;font-size:26px;color:var(--muted)}
.sx-hf{max-width:440px;padding:0}.sx-hft{padding:12px 14px;border-bottom:1px solid #eef0f3;font-size:13px;font-weight:600}.sx-hfb{padding:8px 14px}
.sx-hr{display:grid;grid-template-columns:140px 1fr;gap:14px;align-items:center;padding:9px 0;font-size:12.5px}.sx-hl{color:var(--text);line-height:1.35}.sx-hc select,.sx-hc input[type=number],.sx-hc input[type=date],.sx-hc input:not([type]){max-width:170px;padding:6px 8px;font-size:12.5px}
.sx-cap{display:block;font-size:11px;color:var(--mut);margin-bottom:2px}.sx-hn{font-size:12px;color:var(--mut);margin:-2px 0 6px 154px}.sx-hff{padding:10px 14px;text-align:right;border-top:1px solid #eef0f3}.sx-hff .btn[disabled]{opacity:.45;cursor:default}
.sx-pre{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:4px;overflow:hidden}.sx-pre i{font-style:normal;padding:0 8px;color:var(--mut);background:#f6f7f9;align-self:stretch;display:flex;align-items:center}.sx-pre input{border:0!important;max-width:150px}
.sx-secs{max-width:600px;display:flex;flex-direction:column;gap:12px}.sx-sec{padding:12px 14px}.sx-sech{font-size:13px;font-weight:600;margin-bottom:10px}.sx-sd{font-size:12.5px;color:var(--mut);margin:0 0 8px;line-height:1.45}.sx-sec .sx-hr{grid-template-columns:170px 1fr}
.sx-box{display:flex;align-items:center;gap:14px;background:#f6f7f9;border-radius:6px;padding:12px 14px;margin-bottom:8px}.sx-box>div{flex:1}.sx-box b{font-size:12.5px;font-weight:600}.sx-box p{margin:3px 0 0;font-size:12px;color:var(--mut)}.sx-boxc{display:block}.sx-boxc>.sx-box{padding:0;margin:0 0 10px}
.sx-bare{border:0!important;background:transparent!important;font-size:12.5px;color:#2d63c8;width:auto!important}.sx-roles{border-top:1px solid #e3e6ea;padding-top:10px}.sx-roles>b{font-size:12px}.sx-roles p{font-size:12px;color:var(--mut);margin:3px 0 8px}
.sx-roles table{width:100%;border-collapse:collapse;font-size:12.5px}.sx-roles th{font-size:10.5px;color:var(--mut);text-align:left;font-weight:600;padding:4px 0}.sx-roles td{padding:5px 0;vertical-align:bottom}.sx-roles td small{display:block;font-size:11.5px;margin-bottom:3px}.sx-roles td input:not([type]){max-width:160px;padding:6px 8px}.sx-roles td:last-child,.sx-roles th:last-child{text-align:center;width:70px}
.sx-colr{display:inline-flex;align-items:center;gap:6px}.sx-colr i{width:14px;height:14px;border-radius:50%;display:inline-block}.sx-colr input{width:80px!important;border:0!important;background:transparent!important;font-style:italic;color:var(--mut);padding:2px!important}.sx-jc td:not(:first-child),.sx-jc th:not(:first-child){text-align:center}
.sx-grey{background:#f6f7f9;border-radius:6px;padding:14px}.sx-grey>b,.sx-grey b{font-size:12.5px;font-weight:600}.sx-grey p{font-size:12px;color:var(--mut);margin:3px 0 0}.sx-flex{display:flex;align-items:center;gap:14px}.sx-flex>div{flex:1}
.sx-cif{width:100%;margin-top:12px;border-collapse:collapse;font-size:12.5px}.sx-cif th{font-size:10.5px;color:var(--mut);text-align:left;font-weight:600;padding:4px 0}.sx-cif th:last-child,.sx-cif td:last-child{text-align:center;width:70px}.sx-cif td{padding:5px 0;vertical-align:bottom}.sx-cif small{display:block;font-size:11.5px;margin-bottom:3px}.sx-cif input:not([type]){width:100%;max-width:230px;padding:7px 9px}.sx-cif input:disabled{background:#eceef1}
.sx-pr .sx-t td{padding:9px 12px;font-size:12.5px}.sx-inl{color:#2d63c8}.sx-inl input{width:60px!important;border:0!important;border-bottom:1px dashed #9db5e6!important;background:transparent!important;color:#2d63c8;padding:1px 2px!important;font-size:12.5px;border-radius:0!important}
.sx-trash{border:0;background:none;color:#e0662b;cursor:pointer;font-size:12px;padding:0 0 0 4px}.sx-prf{display:flex;align-items:center;gap:8px;padding:10px 12px;border-top:1px solid #eef0f3}
.sx-info{background:#e3f4f7;border-radius:4px;padding:10px 12px;font-size:12.5px;color:#245a66}.sx-suf{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:4px;overflow:hidden;background:#fff}.sx-suf input{border:0!important;width:100%;min-width:0}.sx-suf i{font-style:normal;padding:0 8px;color:var(--mut);background:#f0f1f3;align-self:stretch;display:flex;align-items:center;font-size:12px}
.sx-xp .xp-b{display:block}.sx-xp .sx-f{margin-bottom:12px}
.sx-st table{width:100%;border-collapse:collapse;font-size:12.5px}.sx-st th{text-align:left;font-weight:500;padding:6px 4px;font-size:12px}.sx-st td{padding:5px 4px;border-top:1px solid #f0f1f3}.sx-st td:first-child{white-space:nowrap;width:56px}.sx-st td:first-child input{margin-left:8px;vertical-align:middle}.sx-st .sx-g{color:#888}
.sx-st td input:not([type]){width:100%;padding:6px 8px}.sx-st .sx-ro{background:#eceef1}.sx-st .sx-suf{width:74px}.sx-st .sx-suf input{width:44px!important;padding:5px 4px!important;text-align:right}.sx-st th{text-transform:none!important;letter-spacing:0!important}.sx-st td:nth-child(2){width:210px}.sx-st td:last-child{white-space:nowrap}.sx-dot{width:14px;height:14px;border-radius:50%;border:0;cursor:pointer;display:inline-block;vertical-align:middle}
.sx-pal{display:grid;grid-template-columns:repeat(5,18px);gap:7px;padding:8px}.sx-pal button{width:18px!important;height:18px;border-radius:50%;border:0!important;padding:0!important;cursor:pointer}
.sx-tagt td{font-size:12.5px;padding:9px 6px}
@media (max-width:900px){.sx-grid2,.sx-grid3{grid-template-columns:1fr}.sx-wrap{grid-template-columns:1fr}.sx-menu{position:static;max-height:none}}`;document.head.appendChild(css);
})();
