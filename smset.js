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
const WORKING={"company":"company","user-management":"users","payment-gateways":"payments","roles-permissions":"roles","automation-rules":"automation",
 "move-room-size":"sizes","inventory":"inventory","document-library":"docs","customer-portal-common":"portal","tariffs":"tariff",
 "trucks":"fleet","crew-members":"crew","quote-form":"embedform","javascript-form":"jsform","integrations":"integrations","text-message-usage":"smsusage",
 "company-audit-activity":"audit","sales-scripts":"scripts","smartmoving-labs":"labs","additional-services":"services","deposits":"deposits","valuation":"valuation",
 "arrival-windows":"windows","property-types":"property","sales-templates":"templates","referral-source":"sources","crm-email":"email","branding":"branding","claims/audit-log":"claimsaudit"};
const OWN={}; /* route -> async renderer (custom Smart Moving-style pages) */
const hum=k=>String(k).replace(/Url$/,"").replace(/CommaDelimited$/,"").replace(/([a-z0-9])([A-Z])/g,"$1 $2").replace(/^./,c=>c.toUpperCase()).replace(/\bSms\b/g,"SMS").replace(/\bId\b/g,"ID");
const isHiddenKey=k=>/^(id|.*Id|.*Ids|sortOrder|deletedAtUtc|createdAtUtc|lastModified.*|companyId|branchId|concurrencyStamp|rowVersion|isStatic|canEdit|canDelete|usedByCount)$/.test(k);
const ckey=r=>"smx:"+r;
const edited=r=>SET[ckey(r)];
const tog=(on,attrs="")=>`<label class="sx-tog"><input type="checkbox" ${on?"checked":""} ${attrs}><i></i></label>`;
const fmtVal=v=>v===true?'<span class="sx-ck">✓</span>':v===false||v==null?"":Array.isArray(v)?esc(v.map(x=>typeof x==="object"?(x.name||x.description||""):x).filter(Boolean).join(", ")):typeof v==="object"?esc(v.fullAddress||v.name||v.description||""):esc(String(v));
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
const readFields=(root,base)=>{const o=JSON.parse(JSON.stringify(base||{}));root.querySelectorAll("[data-p]").forEach(el=>{const t=el.dataset.t;let v=t==="b"?el.checked:t==="n"?(el.value===""?null:Number(el.value)):t==="a"?el.value.split(",").map(x=>x.trim()).filter(Boolean):el.value;setPath(o,el.dataset.p,v)});return o};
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
function companyExtra(){const pg=pageOf("company");const v=cur("company")||{};const bh=v.businessHours||{};const hol=(pg&&pg.data&&pg.data["/select-lists/holidays?country=US"])||[];const tz=(pg&&pg.data&&pg.data["/select-lists/time-zones"])||[];
 const picked=new Set(((bh.holidaySettings||{}).americaHolidays)||[]);const sms=String(v.smsNumber||"").replace(/^\+1(\d{3})(\d{3})(\d{4})$/,"($1) $2-$3");
 const times=[];for(let h=0;h<24;h++)for(const m of [0,30])times.push(String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+":00");
 const tsel=(p,val)=>`<select data-p="${p}" data-t="s">${times.map(t=>`<option value="${t}" ${t===val?"selected":""}>${t12(t)}</option>`).join("")}</select>`;
 return `<div class="sx-card sx-co" data-r="company"><div class="sx-grid">
  <label class="sx-f">SMS Number<input value="${esc(sms)}" disabled title="The texting number Smart Moving registered"></label>
  <label class="sx-f">Currency<select data-p="currency" data-t="s">${["USD","CAD"].map(c=>`<option ${c===v.currency?"selected":""}>${c}</option>`).join("")}</select></label>
  <label class="sx-f">Time Zone<select data-p="ianaTzdbTimeZone" data-t="s">${(tz.length?tz:[{id:v.ianaTzdbTimeZone,name:v.ianaTzdbTimeZone}]).map(z=>`<option value="${esc(z.id)}" ${z.id===v.ianaTzdbTimeZone?"selected":""}>${esc(z.name)}</option>`).join("")}</select></label>
  <label class="sx-f">Customer Portal URL<input value="${esc(v.customerPortalUrl||"")}" data-p="customerPortalUrl" data-t="s"></label></div></div>
  <div class="sx-card sx-co"><div class="sx-subh">Business Hours</div><table class="sx-t sx-bh"><thead><tr><th>DAY</th><th>OPEN</th><th>OPENS AT</th><th>CLOSES AT</th></tr></thead><tbody>${DAYS.map(d=>{const k=d.toLowerCase()+"Settings";const x=bh[k]||{};const p="businessHours."+k;
   return `<tr><td>${d}</td><td>${tog(!x.isClosed,`data-p="${p}.isOpen" data-t="b"`)}</td><td>${tsel(p+".openingTime",x.openingTime||"08:00:00")}</td><td>${tsel(p+".closingTime",x.closingTime||"20:00:00")}</td></tr>`}).join("")}</tbody></table></div>
  <div class="sx-card sx-co"><div class="sx-subh">Holidays</div><div class="mut sml" style="margin-bottom:8px">The office is treated as closed on the days you tick.</div><div class="sx-hol">${hol.map(h=>`<label><input type="checkbox" data-hol="${esc(h.id)}" ${picked.has(h.id)?"checked":""}> ${esc(h.name)}</label>`).join("")}</div>
  <div style="margin-top:12px"><button class="btn sx-save" data-act="sxco">Save Changes</button></div></div>`}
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
  $("#view").innerHTML=shell(`<div class="setm"><div class="card sx-host">${html}</div></div>`);
  const h2=document.querySelector("#view .sx-host");if(h2){strip(h2);const t=h2.querySelector("h2");if(t){t.classList.add("sx-h");t.textContent=t.textContent.replace(/\b[a-z]/g,c=>c.toUpperCase())}}
  if(h2)h2.querySelectorAll(".sx-co").forEach(x=>x.remove());
  if(r==="company"&&h2&&pageOf("company"))h2.insertAdjacentHTML("beforeend",companyExtra());
  return}
 ST.set="sx:"+r;const b=await body(r);if(my!==RENDER||(ST.sxr||"company")!==r)return;
 const cv=cur(r);const hasForm=cv&&typeof cv==="object"&&!Array.isArray(cv)&&Object.keys(cv).some(k=>!isHiddenKey(k)&&!(Array.isArray(cv[k])&&cv[k].some(x=>x&&typeof x==="object")));
 const right=OWN[r]&&r==="email-and-sms-templates"&&ST.tplid?"":(hasForm?saveTop(r):"");
 $("#view").innerHTML=shell(`<div class="setm"><div class="card sx-host">${ST.tplid&&r==="email-and-sms-templates"?"":`<div class="sx-ph"><div><h2 class="sx-h">${esc(title)}</h2>${desc?`<p class="sx-d">${esc(desc)}</p>`:""}</div><span class="sp"></span>${adm&&right&&!/lead-statuses|bad-lead|lead-lost|job-cancel|referral/.test(r)?right:""}</div>`}${b}${adm?"":'<p class="mut sml" style="margin-top:10px">Only an admin can change settings.</p>'}</div></div>`)};
/* old ST.set keys -> routes, so links elsewhere keep working */
const KEY2R={};Object.entries(WORKING).forEach(([r,k])=>KEY2R[k]=r);Object.assign(KEY2R,{statuses:"lead-statuses",sources:"referral-source",templates:"sales-templates",emailtpl:"email-and-sms-templates",windows:"arrival-windows",tariff_edit:"tariffs"});
const _go=ACT.setgo;
/* ---------- side panel (row editor) ---------- */
const splitR=rr=>{const j=rr.indexOf("|");return j<0?[rr,""]:[rr.slice(0,j),rr.slice(j+1)]};
const getPath=(o,p)=>p.split(".").reduce((a,k)=>a&&a[k],o);
const getList=rr=>{const [r,p]=splitR(rr);const v=cur(r);return JSON.parse(JSON.stringify((p?getPath(v,p):v)||[]))};
const putList=async(rr,list)=>{const [r,p]=splitR(rr);if(!p)return store(r,list);const o=JSON.parse(JSON.stringify(cur(r)||{}));setPath(o,p,list);return store(r,o)};
function panel(r,i){CUR_R=r;const list=getList(r);const o=i>=0?list[i]:(()=>{const t=list[0]||{name:""};const n={};Object.keys(t).forEach(k=>{if(!isHiddenKey(k))n[k]=typeof t[k]==="boolean"?false:typeof t[k]==="number"?0:typeof t[k]==="string"?"":t[k]&&typeof t[k]==="object"&&!Array.isArray(t[k])?{}:Array.isArray(t[k])?[]:null});return n})();
 document.getElementById("sx_panel")?.remove();const d=document.createElement("div");d.id="sx_panel";
 d.innerHTML=`<div class="xp-bg" data-act="sxclose"></div><div class="xp"><div class="xp-h"><b>${i>=0?"Edit":"Add"} ${esc(single(splitR(r)[1]?hum(splitR(r)[1]):labelOf(r)))}</b><button data-act="sxclose">✕</button></div><div class="xp-b sx-grid1">${Object.keys(o).filter(k=>!isHiddenKey(k)).map(k=>field(k,o[k],k)).join("")}</div>
  <div class="xp-f">${i>=0?`<button class="btn link" data-act="sxdel" data-r="${esc(r)}" data-i="${i}" style="color:var(--bad)">Delete</button>`:""}<span class="sp" style="flex:1"></span><button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxrowsave" data-r="${esc(r)}" data-i="${i}">Save</button></div></div>`;document.body.appendChild(d)}
const store=async(r,v)=>{await api("setting_save",{key:ckey(r),value:v});SET[ckey(r)]=v;BOOT_AT=0;toast("Saved");route()};
Object.assign(ACT,{
 setgo:el=>{const k=el.dataset.k;if(KEY2R[k]){ST.sxr=KEY2R[k];route()}else if(_go)_go(el)},
 sxgo:el=>{ST.sxr=el.dataset.r;ST.tplid="";route()},
 sxgrp:el=>{ST.sxg=ST.sxg===el.dataset.g?"":el.dataset.g;const m=document.querySelector("#view .sx-menu");if(m)m.outerHTML=menuHtml(ST.sxr||"company")},
 sxrow:el=>{if(BOOT.me.role!=="admin")return toast("Only an admin can change settings.",true);panel(el.dataset.r,+el.dataset.i)},
 sxkb:el=>{document.getElementById("sx_kbm")?.remove();const m=document.createElement("div");m.id="sx_kbm";const b=el.getBoundingClientRect();m.style.cssText=`position:fixed;top:${b.bottom+2}px;left:${b.right-130}px`;
  m.innerHTML=`<button data-act="sxrow" data-r="${esc(el.dataset.r)}" data-i="${el.dataset.i}">Edit</button>${el.dataset.r==="lead-statuses"?`<button data-act="sxdefault" data-i="${el.dataset.i}">Make Default</button>`:""}<button data-act="sxdel" data-r="${esc(el.dataset.r)}" data-i="${el.dataset.i}" style="color:var(--bad)">Delete</button>`;document.body.appendChild(m);setTimeout(()=>document.addEventListener("click",()=>m.remove(),{once:true}),0)},
 sxclose:()=>document.getElementById("sx_panel")?.remove(),
 sxrowsave:async el=>{const r=el.dataset.r,i=+el.dataset.i;const list=getList(r);const root=document.querySelector("#sx_panel .xp-b");const base=i>=0?list[i]:{};const o=readFields(root,base);
  if(i>=0)list[i]=o;else{o.id="crm-"+Math.random().toString(36).slice(2,10);list.push(o)}try{await putList(r,list);if(r==="lead-statuses")await syncStatuses(list)}catch(e){fail(e)}},
 sxdel:async el=>{const r=el.dataset.r,i=+el.dataset.i;const list=getList(r);const nm=nameOf(list[i]);if(!confirm("Remove “"+nm+"” from the CRM's list? Smart Moving is not changed."))return;list.splice(i,1);try{await putList(r,list);if(r==="lead-statuses")await syncStatuses(list)}catch(e){fail(e)}},
 sxdefault:async el=>{const list=JSON.parse(JSON.stringify(cur("lead-statuses")||[]));list.forEach((s,j)=>s.isDefault=j===+el.dataset.i);try{await store("lead-statuses",list)}catch(e){fail(e)}},
 sxsave:async el=>{const r=el.dataset.r;
  if(r.startsWith("tpl:")){const id=r.slice(4);const m={...(SET.tpl_edit||{})};const t=(TRIG().list||[]).find(x=>x.id===id)||{};const x=tplDetail(t);
   m[id]={subject:$("#sx_tsub")?$("#sx_tsub").value:x.subject,body:$("#sx_tbody")?$("#sx_tbody").value:x.body,sms:$("#sx_tsms")?$("#sx_tsms").value:x.sms,at:new Date().toISOString(),by:BOOT.me.name||""};
   try{await api("setting_save",{key:"tpl_edit",value:m});SET.tpl_edit=m;toast("Template saved in the CRM (Smart Moving is not changed)")}catch(e){fail(e)}return}
  const host=document.querySelector("#view .sx-host .sx-card");if(!host)return;const v=readFields(host,cur(r));try{await store(r,v)}catch(e){fail(e)}},
 sxco:async()=>{if(BOOT.me.role!=="admin")return toast("Only an admin can change settings.",true);const o=JSON.parse(JSON.stringify(cur("company")||{}));
  document.querySelectorAll("#view .sx-co [data-p]").forEach(el=>{const p=el.dataset.p;if(p.endsWith(".isOpen")){setPath(o,p.replace(/\.isOpen$/,".isClosed"),!el.checked)}else setPath(o,p,el.value)});
  o.businessHours=o.businessHours||{};o.businessHours.holidaySettings=Object.assign({},o.businessHours.holidaySettings,{country:"US",americaHolidays:[...document.querySelectorAll("#view .sx-co [data-hol]")].filter(x=>x.checked).map(x=>x.dataset.hol)});
  try{await store("company",o)}catch(e){fail(e)}},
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
@media (max-width:900px){.sx-wrap{grid-template-columns:1fr}.sx-menu{position:static;max-height:none}}`;document.head.appendChild(css);
})();
