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
 "inventory":"inventory","document-library":"docs","customer-portal-common":"portal","crm-tariff":"tariff",
 "trucks":"fleet","crew-members":"crew","quote-form":"embedform","javascript-form":"jsform","integrations":"integrations","text-message-usage":"smsusage",
 "crm-sales-scripts":"scripts","additional-services":"services","deposits":"deposits","valuation":"valuation",
 "arrival-windows":"windows","crm-sales-templates":"templates","crm-referral-source":"sources","crm-email":"email"};
const OWN={},HEAD={},PRE={},PRET={},AFTER={}; /* route -> async renderer (custom Smart Moving-style pages) */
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
const DESC={"lead-statuses":"Configure custom lead statuses for use in estimates. These work alongside SmartMoving's built-in statuses.","email-and-sms-templates":"Customize your templates","job-cancellation":"Reasons a job can be cancelled."};
const GSTART=[["Company Settings","company"],["Estimates","estimate-common"],["Tariffs","tariffs"],["Sales","sales-common"],["Customer Portal","customer-portal-common"],["Smart Reputation","smart-reputation-settings/crew-review-bonuses"],["Forms & Documents","document-library"],["Dispatch","dispatch-common"],["Claims","claims/general-settings"],["Crew App","crew-app-general-settings"],["Storage","storage/common"],["Accounting & Profitability","accounting-common"],["Integrations","integrations"],["Workflow Automation","workflow-automation/automation-rules"],["1.0 Legacy Settings","additional-services"]];
let MENU=null;
function groups(){if(MENU)return MENU;const flat=[];((SMS&&SMS.menu)||[]).forEach(g=>g.items.forEach(i=>flat.push(i)));const out=[];let curg=null;
 flat.splice(Math.max(0,flat.findIndex(i=>i.u==="/settings/email-and-sms-templates")+1),0,{u:"/settings/crm-email",l:"Email (info@ mailbox)"});
 {const a=flat.findIndex(i=>i.u==="/settings/smart-reputation-settings/crew-review-bonuses");if(a>=0)flat.splice(a+1,0,{u:"/settings/smart-reputation/manage-accounts",l:"Manage Accounts"});const b=flat.findIndex(i=>i.u==="/settings/smart-reputation/marketing-spend");if(b>=0)flat.splice(b+1,0,{u:"/settings/smart-reputation/reply-settings",l:"Reply Settings"})}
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
 const pg=pageOf(r);const uh=UI(r)&&(UI(r).h||[]).find(x=>x.length<60&&!/^(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/.test(x));const title0=uh||(pg&&pg.title&&!/^(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/.test(pg.title)&&pg.title.length<60?pg.title:labelOf(r))||"Settings";const title=String(title0).replace(/\s+help$/,"");
 const desc=DESC[r]||(pg&&pg.desc&&!/\n/.test(pg.desc)&&!/^\+|^Add /.test(pg.desc)&&pg.desc.length<300?pg.desc:"");
 const shell=content=>`<div class="sx"><div class="sx-search"><input id="sx_q" placeholder="Search settings..." value="${esc(SMQ)}" data-chg="sxq"></div><div class="sx-wrap">${r==="tariffs"&&ST.sxt&&typeof tmenuHtml==="function"?tmenuHtml():menuHtml(r)}<div class="sx-main">${content}</div></div></div>`;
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
const KEY2R={};Object.entries(WORKING).forEach(([r,k])=>KEY2R[k]=r);Object.assign(KEY2R,{company:"company",users:"user-management",statuses:"lead-statuses",sources:"referral-source",templates:"sales-templates",emailtpl:"email-and-sms-templates",windows:"arrival-windows",tariff_edit:"crm-tariff",scripts:"sales-scripts"});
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
const store=async(r,v)=>{await api("setting_save",{key:ckey(r),value:v});SET[ckey(r)]=v;if(AFTER[r]){try{await AFTER[r](v)}catch(_){}}BOOT_AT=0;toast("Saved");route()};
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
  <div class="sx-card"><div class="sx-ch"><b>Driver License Info</b></div><div class="sx-grid2"><label class="sx-f">Drivers License Number<input disabled placeholder="Not stored in the CRM"></label>${inp("licenseClass","License Class",{ph:"Class"})}${inp("driversLicenseExpires","Driver License Expires",{t:"date"})}${inp("physicalExpirationDate","Physical Expiration Date",{t:"date"})}</div></div>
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
/* ---------- Move & Room Size Presets: two tables like Smart Moving; move sizes also feed the CRM's Move size list ---------- */
const MRP={move:"/settings/move-sizes",room:"/settings/room-sizes"};
const mrsOf=()=>{const e=edited("move-room-size");if(e&&e.move)return JSON.parse(JSON.stringify(e));const pg=pageOf("move-room-size");const d=(pg&&pg.data)||{};const g=k=>JSON.parse(JSON.stringify(d[MRP[k]]||[])).sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0));return {move:g("move"),room:g("room")}};
OWN["move-room-size"]=async r=>{const t=mrsOf();const fmt=n=>n==null||n===""?"--":Number(n).toLocaleString("en-US",{useGrouping:false});
 const card=(k,h,b)=>`<div class="sx-card" style="margin-bottom:14px"><div class="sx-ch"><b style="font-weight:500;font-size:14px">${h}</b><span class="sp"></span><a class="sx-lnk" data-act="sxmrs" data-k="${k}" data-i="-1">⊕Add ${b}</a></div>
 <table class="sx-t sx-mrs"><thead><tr><th style="width:26px"></th><th>NAME</th><th>DESCRIPTION</th><th>CUBIC FEET</th><th>WEIGHT</th><th style="width:34px"></th></tr></thead><tbody>${t[k].map((x,i)=>`<tr><td class="sx-g"><span class="sx-mv" data-act="sxmrsmv" data-k="${k}" data-i="${i}" data-d="-1" title="Move up">☰</span></td><td>${esc(x.name)}</td><td>${esc(x.description||"--")}</td><td>${fmt(x.volume)}</td><td>${x.volume==null||x.volume===""?"--":fmt(Math.round(x.volume*7))}</td><td><button class="sx-kb" data-act="sxmrskb" data-k="${k}" data-i="${i}">⋮</button></td></tr>`).join("")||`<tr><td colspan="6" class="mut" style="text-align:center;padding:16px">Nothing added yet.</td></tr>`}</tbody></table></div>`;
 return card("move","Move Sizes","Move Size")+card("room","Room Sizes","Room Size")};
HEAD["move-room-size"]=()=>" ";
AFTER["move-room-size"]=async v=>{const txt=(v.move||[]).map(x=>`${x.name} | ${x.volume==null?"":x.volume}`).join("\n");await api("setting_save",{key:"sizes",value:txt});SET.sizes=txt};
function mrsPanel(k,i){const t=mrsOf();const x=i>=0?t[k][i]:{name:"",description:"",volume:""};const one=k==="move"?"Move Size":"Room Size";
 sidePanel(`${one} Settings`,`<label class="sx-f">Name *<input id="sx_mr_n" value="${esc(x.name)}" placeholder="Name"></label><label class="sx-f">Description<input id="sx_mr_d" value="${esc(x.description||"")}" placeholder="Description"></label><label class="sx-f">Cubic Feet<input id="sx_mr_v" type="number" min="0" value="${esc(x.volume??"")}" placeholder="Cubic Feet"></label>`,
  i>=0?`<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxmrsok" data-k="${k}" data-i="${i}">Save</button>`:`<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxmrsok" data-k="${k}" data-i="-1">Create</button><button class="btn pri" data-act="sxmrsok" data-k="${k}" data-i="-1" data-more="1">Create and Add Another</button>`)}
/* ---------- Property Types: enabled boxes and names like Smart Moving; enabled names feed the CRM's Property type lists ---------- */
OWN["property-types"]=async r=>{const v=cur(r)||[];const ord=v.map((x,i)=>[x,i]).sort((a,b)=>(a[0].sortOrder||0)-(b[0].sortOrder||0));
 return `<p class="sx-d" style="font-size:11.5px;margin:-8px 0 12px">Note that the 'Other' setting, if enabled, will always show at the bottom of the list when creating a new entry.</p><div class="sx-card sx-pt" style="max-width:440px" data-chg="sxauto" data-r="${r}"><table><thead><tr><th>Enabled</th><th>Property Type</th></tr></thead><tbody>${ord.map(([x,i])=>`<tr><td><span class="sx-g">☰</span><input type="checkbox" data-p="${i}.isActive" data-t="b" ${x.isActive?"checked":""} ></td><td><input data-p="${i}.name" data-t="s" value="${esc(x.name)}" ${x.canEdit?"":"readonly"} class="${x.canEdit?"":"sx-ro"}"></td></tr>`).join("")}</tbody></table></div>`};
HEAD["property-types"]=()=>" ";
AFTER["property-types"]=async v=>{const a=(v||[]).filter(x=>x.isActive&&x.name).sort((a,b)=>(a.propertyType==="Other")-(b.propertyType==="Other")||(a.sortOrder||0)-(b.sortOrder||0)).map(x=>x.name);if(!a.length)return;const txt=a.join("\n");await api("setting_save",{key:"property_types",value:txt});SET.property_types=txt};
Object.assign(ACT,{
 sxmrs:el=>{if(!isAdm())return toast("Only an admin can change settings.",true);mrsPanel(el.dataset.k,+el.dataset.i)},
 sxmrskb:el=>kbMenu(el,`<button data-act="sxmrs" data-k="${el.dataset.k}" data-i="${el.dataset.i}">✎ Edit</button><button data-act="sxmrsmv" data-k="${el.dataset.k}" data-i="${el.dataset.i}" data-d="-1">↑ Move up</button><button data-act="sxmrsmv" data-k="${el.dataset.k}" data-i="${el.dataset.i}" data-d="1">↓ Move down</button><button data-act="sxmrsdel" data-k="${el.dataset.k}" data-i="${el.dataset.i}" style="color:var(--bad)">🗑 Delete</button>`),
 sxmrsok:async el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const k=el.dataset.k,i=+el.dataset.i;const g=id=>document.getElementById(id).value.trim();const n=g("sx_mr_n");if(!n)return toast("Name is required.",true);const vs=g("sx_mr_v");if(vs!==""&&!(+vs>=0))return toast("Cubic Feet must be a number.",true);
  const t=mrsOf();const o={name:n,description:g("sx_mr_d")||"",volume:vs===""?null:+vs};if(i>=0)Object.assign(t[k][i],o);else t[k].push({id:"crm-"+Math.random().toString(36).slice(2,10),...o,sortOrder:(t[k].length?Math.max(...t[k].map(x=>x.sortOrder||0)):0)+1});
  try{await store("move-room-size",t);if(el.dataset.more)mrsPanel(k,-1);else document.getElementById("sx_panel")?.remove()}catch(e){fail(e)}},
 sxmrsmv:async el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const k=el.dataset.k,i=+el.dataset.i,j=i+(+el.dataset.d);const t=mrsOf();if(j<0||j>=t[k].length)return;[t[k][i],t[k][j]]=[t[k][j],t[k][i]];t[k].forEach((x,n)=>x.sortOrder=n+1);try{await store("move-room-size",t)}catch(e){fail(e)}},
 sxmrsdel:async el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const k=el.dataset.k,i=+el.dataset.i;const t=mrsOf();if(!confirm("Delete “"+t[k][i].name+"” in the CRM? Smart Moving is not changed."))return;t[k].splice(i,1);try{await store("move-room-size",t)}catch(e){fail(e)}}});
async function syncStatuses(list){const v=list.map(s=>s.name).filter(Boolean).join("\n");try{await api("setting_save",{key:"lead_statuses",value:v});SET.lead_statuses=v}catch(_){}}
/* ---------- Tariffs like Smart Moving: Tariff Library cards, then each tariff's own menu with 17 pages ---------- */
const TSUB=[["Core/Global Setup",[["common","Common"],["periods","Periods"]]],["Core Labor Rates",[["hourly-moving-rates","Hourly Moving Rates"],["materials","Materials"],["packing","Packing Rates"]]],
 ["Transportation Rates",[["distance-rates","Distance Rates"],["trip-and-travel-fees","Trip and Travel Fees"],["fuel-surcharges","Fuel Surcharges"],["shuttle-fees","Shuttle Fees"]]],
 ["Add-ons/Extra Services",[["additional-services","Additional Services"],["bulky-items","Bulky Items"],["storage-in-transit-fees","Storage In Transit"]]],["Protection",[["valuation","Valuation"]]],
 ["Defaults/Automations",[["not-to-exceed-defaults","Not-to-Exceed Defaults"],["pricing-method-defaults","Pricing Method Defaults"],["auto-pricing-rules","Auto-Pricing Rules"],["auto-pricing-engine","Auto-Pricing Engine"]]]];
const TSUBL=Object.fromEntries(TSUB.flatMap(g=>g[1]));
const tkey=(id,sub)=>"smx:t:"+id+":"+sub;
const tcopy=(id,sub)=>{const x=SMS&&SMS["tariff:"+id+":"+sub];return x&&x.data?x.data:{}};
const TV=(id,sub)=>JSON.parse(JSON.stringify(SET[tkey(id,sub)]||tcopy(id,sub)));
const tlist=()=>{const v=cur("tariffs");return Array.isArray(v)?v:[]};
const tsel=(id,sub,re)=>{const d=TV(id,sub);const k=Object.keys(d).find(k=>/^\/select-lists\//.test(k)&&re.test(k));return k?d[k]:null};
const tsave=async(id,sub,d,quiet)=>{if(!isAdm())return toast("Only an admin can change settings.",true);await api("setting_save",{key:tkey(id,sub),value:d});SET[tkey(id,sub)]=d;if(!quiet){toast("Saved");route()}};
const tset=(o,segs,v)=>{let c=o;segs.slice(0,-1).forEach((k,i)=>{if(c[k]==null||typeof c[k]!=="object")c[k]=/^\d+$/.test(segs[i+1])?[]:{};c=c[k]});c[segs[segs.length-1]]=v};
const tget=(o,segs)=>segs.reduce((a,k)=>a==null?a:a[k],o);
const tperiods=(id,sub)=>{const d=TV(id,sub);const k=Object.keys(d).find(k=>/\/periods$/.test(k));return k?d[k]:[]};
const tbranches=()=>{for(const t of tlist()){const l=tsel(t.id,"common",/branches/);if(l)return l}return [{id:"",name:"San Diego"}]};
/* an input bound to one value in a tariff page: data-k = api path, data-p = dot path inside it */
const tin=(k,p,v,o={})=>{const a=`data-k="${esc(k)}" data-p="${esc(p)}"`;
 if(o.t==="b")return `<label class="sx-tog"><input type="checkbox" ${a} data-t="b" ${v?"checked":""}><i></i></label>`;
 if(o.t==="cb")return `<input type="checkbox" ${a} data-t="b" ${v?"checked":""}>`;
 if(o.sel)return `<select ${a} data-t="${o.num?"n":"s"}">${o.blank?`<option value="">${esc(o.blank)}</option>`:""}${o.sel.map(x=>`<option value="${esc(x.id)}" ${String(x.id)===String(v??"")?"selected":""}>${esc(x.name)}</option>`).join("")}</select>`;
 if(o.t==="n")return o.pre?`<span class="sx-pre"><i>${o.pre}</i><input type="number" step="any" ${a} data-t="n" value="${esc(v??"")}" placeholder="${esc(o.ph||"")}"></span>`:`<input type="number" step="any" ${a} data-t="n" value="${esc(v??"")}" placeholder="${esc(o.ph||"")}">`;
 if(o.t==="ta")return `<textarea ${a} data-t="s" style="min-height:90px">${esc(v??"")}</textarea>`;
 return `<input ${a} data-t="s" value="${esc(v??"")}" placeholder="${esc(o.ph||"")}">`};
const tfield=(label,html,req)=>`<label class="sx-f">${esc(label)}${req?" *":""}${html}</label>`;
/* menu shown in place of the settings menu while a tariff is open */
function tmenuHtml(){const id=ST.sxt,sub=ST.sxts||"common";const open=ST.sxtg||TSUB.find(g=>g[1].some(x=>x[0]===sub))[0];
 return `<div class="sx-menu"><button class="sx-tback" data-act="sxtback">‹&nbsp; BACK</button>${TSUB.map(([g,items])=>{const on=open===g;return `<button class="sx-g1 ${on?"open":""}" data-act="sxtgrp" data-g="${esc(g)}"><span>${esc(g)}</span><i>${on?"⌄":"›"}</i></button>${on?`<div class="sx-g2">${items.map(([s,l])=>`<button class="${s===sub?"on":""}" data-act="sxtsub" data-s="${s}">${esc(l)}</button>`).join("")}</div>`:""}`}).join("")}</div>`}
/* Tariff Library */
function tlib(){const L=tlist();const br=Object.fromEntries(tbranches().map(b=>[b.id,b.name]));
 return `<div class="sx-card sx-tlib"><div class="sx-ch"><b style="font-weight:500;font-size:16px">Tariff Library</b><span class="sp"></span><button class="btn pri" data-act="sxtadd">Add Tariff (${L.length}/50)</button></div>
 <div class="sx-tcards">${L.map((t,i)=>{const b=t.appliesToAllBranches?"All":(t.appliesToBranches||[]).map(x=>x.branchName||br[x.branchId]||"").filter(Boolean).join(", ")||"None";const o=t.appliesToAllOpportunityTypes?"All":(t.appliesToOpportunityTypes||[]).join(", ")||"None";
  const mod=t.lastModifiedAtUtc?`Last modified ${new Date(t.lastModifiedAtUtc).toLocaleString("en-US",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"})}${t.lastModifiedByDisplayName?" by "+t.lastModifiedByDisplayName:""}`:"";
  return `<div class="sx-tcard"><a class="sx-name" data-act="sxtopen" data-id="${esc(t.id)}">${esc(t.name)}</a><div>Branches: ${esc(b)}</div><div>Opportunity Types: ${esc(o)}</div>
  <div class="sx-tcf"><span title="${esc(mod)}">🕓</span><span class="sp"></span><button class="sx-kb" data-act="sxtkb" data-i="${i}">⋮</button><label class="sx-tog"><input type="checkbox" data-chg="sxtlib" data-i="${i}" ${t.isEnabled?"checked":""}><i></i></label></div></div>`}).join("")}</div>
 <p class="mut sml" style="margin:10px 2px 0">The CRM's own estimate pricing is under <a class="sx-lnk" data-act="sxgo" data-r="crm-tariff">CRM estimate pricing</a>.</p></div>`}
/* page header inside a tariff */
const thead=(id,sub,right)=>{const t=tlist().find(x=>x.id===id)||{};return `<div class="sx-th"><div><small>${esc((t.name||"").toUpperCase())}</small><h2 class="sx-h">${esc(TSUBL[sub]||sub)} <span class="sx-q" title="Smart Moving help">ⓘ</span></h2></div><span class="sp"></span>${right||""}</div>`};
/* Common */
function tCommon(id){const d=TV(id,"common");const k=Object.keys(d).find(k=>/\/common$/.test(k)&&!/select-lists/.test(k));if(!k)return tEmpty(id,"common");const v=d[k];
 const dens=tsel(id,"common",/density-factor/)||[5,6,7,8].map(n=>({id:n,name:n.toFixed(2)}));const bind=tsel(id,"common",/binding-types/)||[{id:"Binding",name:"Binding"},{id:"NonBinding",name:"Non-Binding"}];
 const brs=tbranches(),ots=tsel(id,"common",/opportunity-types/)||[{id:"Local",name:"Local"},{id:"Intrastate",name:"Intrastate"},{id:"Interstate",name:"Interstate"}];
 const chips=(f,all,list)=>`<div class="sx-chips" data-k="${esc(k)}" data-f="${f}">${list.map(x=>`<label class="sx-chip"><input type="checkbox" data-act="sxtchip" data-id="${esc(x.id)}" ${(v[f]||[]).includes(x.id)||v[all]?"checked":""}> ${esc(x.name)}</label>`).join("")}</div>`;
 return `<div class="sx-card" style="max-width:680px" data-tauto="common"><div class="sx-grid2">${tfield("Tariff Name",tin(k,"name",v.name),1)}${tfield("Volume to Weight Ratio",tin(k,"volumeToWeightRatio",v.volumeToWeightRatio,{sel:dens,num:1}),1)}
 <div class="sx-f">Applies To Branches${chips("appliesToBranchIds","appliesToAllBranches",brs)}</div><div class="sx-f">Applies To Opportunity Types${chips("appliesToOpportunityTypes","appliesToAllOpportunityTypes",ots)}</div>
 ${tfield("Minimum Booking Amount",tin(k,"minimumBookingAmount",v.minimumBookingAmount,{t:"n"}),1)}${tfield("Default Binding Type",tin(k,"defaultBindingType",v.defaultBindingType,{sel:bind}))}</div></div>`}
/* Periods */
function tPeriods(id){const P=tperiods(id,"periods");const k=Object.keys(TV(id,"periods")).find(k=>/\/periods$/.test(k))||"/settings/tariffs/"+id+"/periods";
 const ds=p=>(p.periodDates||[]).map(x=>`${d8s(x.startDate)}${x.areTheSameDate?"":" - "+d8s(x.endDate)}`).join(", ");
 return `<div class="sx-card" style="max-width:720px" data-tauto="periods"><table class="sx-t"><thead><tr><th>NAME</th><th>DATES</th><th>DEFAULT</th><th>ENABLED</th><th style="width:34px"></th></tr></thead><tbody>${P.map((p,i)=>`<tr><td>${esc(p.name)}</td><td>${esc(ds(p)||"--")}</td><td>${p.isDefault?'<span class="sx-ck">✓</span>':""}</td><td>${tin(k,i+".isEnabled",p.isEnabled,{t:"b"})}</td><td><button class="sx-kb" data-act="sxtperkb" data-i="${i}">⋮</button></td></tr>`).join("")}</tbody></table></div>`}
const d8s=n=>{n=String(n||"");return n.length===8?`${n.slice(4,6)}/${n.slice(6)}/${n.slice(0,4)}`:n};
const d8=s=>s?Number(s.replace(/-/g,"")):null;const d8i=n=>{n=String(n||"");return n.length===8?`${n.slice(0,4)}-${n.slice(4,6)}-${n.slice(6)}`:""};
function tperPanel(id,i){const P=tperiods(id,"periods");const p=i>=0?P[i]:{name:"",periodDates:[{startDate:null,endDate:null}]};const x=(p.periodDates||[])[0]||{};
 sidePanel(i>=0?"Edit Period":"New Period",`<label class="sx-f">Name *<input id="sx_tp_n" value="${esc(p.name)}" placeholder="Name"></label><div class="sx-grid2"><label class="sx-f">Start Date *<input id="sx_tp_s" type="date" value="${d8i(x.startDate)}"></label><label class="sx-f">End Date *<input id="sx_tp_e" type="date" value="${d8i(x.endDate)}"></label></div>`,
  `<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxtperok" data-i="${i}">${i>=0?"Save":"Create"}</button>`)}
/* hourly grids (Hourly Moving Rates and Packing hourly) */
const TDAYS=[["monday","MON"],["tuesday","TUES"],["wednesday","WED"],["thursday","THURS"],["friday","FRI"],["saturday","SAT"],["sunday","SUN"]];
const tcap=s=>s[0].toUpperCase()+s.slice(1);
function hgrid(k,v,flat,trucks,title){const arr="defaultRates";const R=(v[arr]||[]).map((r,i)=>[r,i]);const crew=R.filter(([r])=>r.numberOfCrew>=1),addC=R.filter(([r])=>r.numberOfCrew===-1&&r.numberOfTrucks!==-1),addT=R.filter(([r])=>r.numberOfCrew===-1&&r.numberOfTrucks===-1);
 const sub=`<tr><td></td>${TDAYS.map(()=>`<td class="sx-hrt">${flat?"Flat Rt<br>Hr Rt":"Hr Rt"}</td>`).join("")}</tr>`;
 const cells=i=>TDAYS.map(([d])=>`<td>${flat?tin(k,`${arr}.${i}.${d}FlatRate`,v[arr][i][d+"FlatRate"],{t:"n",pre:"$"}):""}${tin(k,`${arr}.${i}.${d}HourlyRate`,v[arr][i][d+"HourlyRate"],{t:"n",pre:"$"})}</td>`).join("");
 const head=`<tr><th></th>${TDAYS.map(([,l])=>`<th>${l}</th>`).join("")}</tr>`;
 return `<div class="sx-card sx-hg"><div class="sx-hgh">${tin(k,"isEnabled",v.isEnabled,{t:"b"})}<b>${esc(title)}</b></div><table class="sx-hgt">${head}
 <tr><td class="sx-rl">Min Hours</td>${TDAYS.map(([d])=>`<td>${tin(k,"minimumHours"+tcap(d),v["minimumHours"+tcap(d)],{t:"n"})}</td>`).join("")}</tr>${sub}
 ${crew.map(([r,i])=>`<tr><td class="sx-rl">${r.numberOfCrew} Crew${crew.length>1&&r===crew[crew.length-1][0]?` <a class="sx-x" data-act="sxtcrewdel" data-k="${esc(k)}" data-i="${i}" title="Remove">✕</a>`:""}</td>${cells(i)}</tr>`).join("")}
 <tr><td colspan="8" class="sx-hga"><a class="sx-lnk" data-act="sxtcrew" data-k="${esc(k)}">⊕ Add Crew</a><a class="sx-lnk" data-act="sxtcopy" data-k="${esc(k)}">⧉ Copy to all days</a></td></tr></table>
 <div class="sx-hgh">${tin(k,"usePerAdditionalRates",v.usePerAdditionalRates,{t:"b"})}<b>Automatically Add Resources Based on Auto-Pricing Settings</b> <span class="mut" style="font-style:italic">ⓘ (Additional crew may be assigned based on your settings.)</span></div>
 <table class="sx-hgt">${head}${sub}${addC.map(([r,i])=>`<tr><td class="sx-rl">Per Add'l Crew</td>${cells(i)}</tr>`).join("")}${trucks?addT.map(([r,i])=>`<tr><td class="sx-rl">Per Add'l Truck</td>${cells(i)}</tr>`).join(""):""}</table></div>`}
function tHourly(id,sub){const d=TV(id,sub);const ks=Object.keys(d);const ck=ks.find(k=>/hourly-moving\/common-settings$/.test(k));const c=ck?d[ck]:{};
 const hk=ks.find(k=>/period-rates\/.+\/hourly$/.test(k)),fk=ks.find(k=>/period-rates\/.+\/flat-plus-hourly$/.test(k));
 let h=sub==="hourly-moving-rates"&&ck?`<div class="sx-card"><div class="sx-hgh" style="border:0"><b style="font-weight:500">Common</b> <span class="mut" style="font-style:italic">(Applies to all periods)</span></div><div class="sx-hgh">Do your hourly rates vary by the number of trucks? ${tin(ck,"useVariedHourlyRatesByNumberOfTrucks",c.useVariedHourlyRatesByNumberOfTrucks,{t:"b"})}</div></div>`:"";
 if(hk)h+=hgrid(hk,d[hk],false,c.useVariedHourlyRatesByNumberOfTrucks,sub==="packing"?"Hourly Packing Rates":"Hourly Rates");
 if(fk)h+=hgrid(fk,d[fk],true,c.useVariedHourlyRatesByNumberOfTrucks,sub==="packing"?"Flat Rate Plus Hourly Packing Rates":"Flat Rate Plus Hourly Rates");
 const rest=ks.filter(k=>k!==ck&&k!==hk&&k!==fk&&!/\/periods$/.test(k)&&!/^\/select-lists\//.test(k));
 return `<div data-tauto="${sub}">${h}${rest.map(k=>tgen(id,sub,k,d[k])).join("")}</div>`}
/* fee pages: Smart Moving shows each fee as a card that opens */
const FEEC={"trip-and-travel-fees":"Trip and Travel Fee","fuel-surcharges":"Fuel Surcharge","shuttle-fees":"Shuttle Fee","additional-services":"Additional Service","storage-in-transit-fees":"Storage In Transit Fee"};
function tFees(id,sub){const d=TV(id,sub);const k=Object.keys(d).find(k=>/category=/.test(k));if(!k)return tEmpty(id,sub);const L=d[k]||[];const types=tsel(id,"auto-pricing-rules",/job-charge-types/)||[];const tn=Object.fromEntries(types.map(x=>[x.id,x.name.replace(/\b\w/g,c=>c.toUpperCase())]));
 ST.sxtopen=ST.sxtopen||{};
 return `<div data-tauto="${sub}"><div class="sx-fl"><a class="sx-lnk" data-act="sxtfx" data-v="0">Collapse All</a><a class="sx-lnk" data-act="sxtfx" data-v="1">Expand All</a></div>${L.length?L.map((f,i)=>{const on=ST.sxtopen[f.id];const st=f.settings||{};return `<div class="sx-card sx-fee"><div class="sx-feeh"><input data-k="${esc(k)}" data-p="${i}.name" data-t="s" value="${esc(f.name)}"><span>${esc(tn[f.pricingType]||hum(f.pricingType||""))}</span><span class="sp"></span>
  <button class="sx-kb" data-act="sxtfo" data-id="${esc(f.id)}">${on?"⌃":"‹"}</button><button class="sx-trash" data-act="sxtfdel" data-k="${esc(k)}" data-i="${i}" title="Delete">🗑</button></div>
  ${on?`<div class="sx-feeb"><b>Commissions</b><div class="sx-grid2"><div class="sx-tf">Pay to sales people ${tin(k,i+".paySalesCommission",f.paySalesCommission,{t:"b"})}</div><div class="sx-tf">Pay to crew ${tin(k,i+".payCrewCommission",f.payCrewCommission,{t:"b"})}</div></div>
  <b>Options</b><div class="sx-tf" style="max-width:300px">Name/description editable ${tin(k,i+".areChargeNameAndDescriptionEditable",f.areChargeNameAndDescriptionEditable,{t:"cb"})}</div>
  ${"chargePerNumberOfTrucks" in f?`<div class="sx-tf" style="max-width:300px">Charge per number of trucks ${tin(k,i+".chargePerNumberOfTrucks",f.chargePerNumberOfTrucks,{t:"cb"})}</div>`:""}
  <b>Profitability</b><label class="sx-f" style="max-width:300px">Cost of Goods ⓘ${tin(k,i+".cost",f.cost,{t:"n",pre:"$",ph:"Cost of Goods"})}</label>
  <div class="sx-feeset">${Object.entries(st).filter(([,x])=>x==null||typeof x!=="object").map(([sk,x])=>`<label class="sx-f">${esc(hum(sk))}${typeof x==="boolean"?tin(k,`${i}.settings.${sk}`,x,{t:"cb"}):tin(k,`${i}.settings.${sk}`,x,{t:"n",pre:/amount|rate|price|cost|fee/i.test(sk)?"$":""})}</label>`).join("")}</div></div>`:""}</div>`}).join(""):`<div class="sx-card mut" style="text-align:center;padding:22px">No ${esc(TSUBL[sub].toLowerCase())} added yet.</div>`}</div>`}
function tfeePanel(id,sub){const types=tsel(id,"auto-pricing-rules",/job-charge-types/)||[{id:"FlatFee",name:"Flat fee"}];
 sidePanel("New "+FEEC[sub],`<label class="sx-f">Name *<input id="sx_tf_n" placeholder="Name"></label><label class="sx-f">Pricing Type *<select id="sx_tf_t">${types.map(x=>`<option value="${esc(x.id)}" ${x.id==="FlatFee"?"selected":""}>${esc(x.name.replace(/\b\w/g,c=>c.toUpperCase()))}</option>`).join("")}</select></label><label class="sx-f">Amount<span class="sx-pre"><i>$</i><input id="sx_tf_a" type="number" step="any"></span></label>`,
  `<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxtfok" data-s="${sub}">Create</button>`)}
/* Distance Rates */
function tDist(id){const d=TV(id,"distance-rates");const k=Object.keys(d).find(k=>/\/distance-rates$/.test(k)&&!/select-lists/.test(k));const L=k?d[k]:[];
 if(ST.sxtdr!=null){const r=L.find(x=>x.id===ST.sxtdr);return tDistRates(id,r)}
 return `<div class="sx-card" style="max-width:660px" data-tauto="distance-rates"><table class="sx-t"><thead><tr><th>NAME</th><th>TYPE</th><th style="width:34px"></th></tr></thead><tbody>${L.map((x,i)=>`<tr><td>${esc(x.name)}</td><td>${esc(hum(x.type||"").replace(/^By/,"By ").replace(/ +/g," "))}</td><td><button class="sx-kb" data-act="sxtdrkb" data-i="${i}">⋮</button></td></tr>`).join("")||`<tr><td colspan="3" class="mut" style="text-align:center;padding:16px">No distance rates yet.</td></tr>`}</tbody></table></div>`}
function tDistRates(id,r){if(!r)return "";const sk="dr:"+r.id;const d=TV(id,sk);const k=Object.keys(d).find(k=>/\/distance-rates\/[^/]+\/periods\//.test(k));
 const back=`<div class="sx-th"><div><small>${esc(((tlist().find(x=>x.id===id)||{}).name||"").toUpperCase())}</small><h2 class="sx-h"><a class="sx-lnk" data-act="sxtdrback" style="color:inherit;text-decoration:none">‹</a>&nbsp; Distance Rate: ${esc(r.name)}</h2></div></div>`;
 if(!k)return back+`<div class="sx-card mut" style="padding:18px">This distance rate's mileage table has not been copied from Smart Moving yet.</div>`;
 const v=d[k];const D=v.distanceRangeStartsOrdered||[],M=v.measurementRangeStartsOrdered||[];const u=v.isByWeight?"LBS":"CUFT";const OV=v.orderedValues||[];
 const rl=(a,i,suf)=>i<a.length-1?`${a[i]}-${a[i+1]-1}${suf?" "+suf:""}`:`${a[i]}${suf?" "+suf:""} ${suf?"AND UP":"and up"}`;
 const per=P=>tperiods(id,"periods").map(p=>`<option ${k.endsWith(p.id)?"selected":""}>${esc(p.name)}</option>`).join("");
 return back+`<div class="sx-card" data-tauto="${sk}"><div class="sx-drt"><label class="sx-f" style="max-width:240px">Period<select disabled>${per()||"<option>Default</option>"}</select></label><span class="sp"></span>
 ${["Copy Rates","Auto Scale Rates","Upload Distance Rates","Edit Mileage Ranges","Edit Volume Ranges","Download Distance Rates"].map(x=>`<a class="sx-lnk" data-act="sxtdrtool" data-x="${x}">${x}</a>`).join("")}</div>
 <div style="overflow:auto"><table class="sx-drm"><thead><tr><th>MILES</th>${M.map((m,j)=>`<th>${esc(rl(M,j,u))}</th>`).join("")}</tr></thead><tbody>${D.map((dd,i)=>`<tr><td class="sx-rl">${esc(rl(D,i))}</td>${M.map(m=>{const x=OV.findIndex(o=>o.distance===dd&&o.measurement===m);return `<td>${x>=0?tin(k,"orderedValues."+x+".value",OV[x].value,{t:"n",pre:"$"}):""}</td>`}).join("")}</tr>`).join("")}</tbody></table></div></div>`}
/* generic SM-looking renderer for any other copied value */
const NAMEK=["name","description","title","label"];const TYPEK=["type","pricingType","feeCategory","category","pricingMethodDefaultType","costPer","pricing"];
function tgen(id,sub,k,v){if(Array.isArray(v)){const objs=v.length&&v.every(x=>x&&typeof x==="object"&&!Array.isArray(x));
  if(!v.length)return `<div class="sx-card mut" style="text-align:center;padding:22px">Nothing added yet.</div>`;
  if(!objs)return `<div class="sx-card">${v.map((x,i)=>tfield("#"+(i+1),tin(k,String(i),x,{t:typeof x==="number"?"n":"s"}))).join("")}</div>`;
  const keys=Object.keys(v[0]);const nk=NAMEK.find(x=>keys.includes(x));const tk=TYPEK.find(x=>keys.includes(x)&&x!==nk);const scal=keys.filter(x=>x!==nk&&x!==tk&&x!=="id"&&!/Id$|sortOrder/.test(x)&&v.every(o=>o[x]==null||typeof o[x]!=="object"));
  const cols=[nk,tk].filter(Boolean).concat(scal.filter(x=>x!=="isEnabled").slice(0,nk?2:5));const hasEn=keys.includes("isEnabled");
  return `<div class="sx-card"><table class="sx-t"><thead><tr>${cols.map(c=>`<th>${esc(hum(c).toUpperCase())}</th>`).join("")}${keys.includes("ruleConditionSet")?"<th>CONDITIONS</th>":""}${hasEn?"<th>ENABLED</th>":""}<th style="width:34px"></th></tr></thead><tbody>${v.map((o,i)=>`<tr>${cols.map((c,j)=>`<td>${j===0&&c===nk?`<a class="sx-name" data-act="sxtrow" data-k="${esc(k)}" data-s="${esc(sub)}" data-i="${i}">${esc(o[c]||"(no name)")}</a>`:typeof o[c]==="boolean"?(o[c]?'<span class="sx-ck">✓</span>':""):esc(o[c]==null||o[c]===""?"--":typeof o[c]==="string"?hum(o[c]).replace(/<[^>]*>/g,"").slice(0,80):o[c])}</td>`).join("")}
   ${keys.includes("ruleConditionSet")?`<td>${esc(condTxt(o.ruleConditionSet))}</td>`:""}${hasEn?`<td>${tin(k,i+".isEnabled",o.isEnabled,{t:"b"})}</td>`:""}<td><button class="sx-kb" data-act="sxtrowkb" data-k="${esc(k)}" data-s="${esc(sub)}" data-i="${i}">⋮</button></td></tr>`).join("")}</tbody></table></div>`}
 if(v&&typeof v==="object"){const e=Object.entries(v).filter(([x])=>x!=="id"&&!/Id$/.test(x));const sc=e.filter(([,x])=>x==null||typeof x!=="object"),ob=e.filter(([,x])=>x&&typeof x==="object");
  return `<div class="sx-card">${sc.length?`<div class="sx-grid2">${sc.map(([x,y])=>typeof y==="boolean"?`<div class="sx-tf">${esc(hum(x))} ${tin(k,x,y,{t:"b"})}</div>`:tfield(hum(x),tin(k,x,y,{t:typeof y==="number"?"n":"s"}))).join("")}</div>`:""}
  ${ob.map(([x,y])=>Array.isArray(y)&&y.length&&y.every(o=>o&&typeof o==="object"&&Object.values(o).every(z=>z==null||typeof z!=="object"))?`<div class="sx-sub"><div class="sx-subh">${esc(hum(x))}</div><table class="sx-t sx-tsm"><thead><tr>${Object.keys(y[0]).filter(c=>c!=="id").map(c=>`<th>${esc(hum(c).toUpperCase())}</th>`).join("")}</tr></thead><tbody>${y.map((o,i)=>`<tr>${Object.keys(y[0]).filter(c=>c!=="id").map(c=>`<td>${tin(k,`${x}.${i}.${c}`,o[c],{t:typeof o[c]==="number"?"n":typeof o[c]==="boolean"?"cb":"s"})}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`:`<div class="sx-sub"><div class="sx-subh">${esc(hum(x))}</div>${tgen(id,sub,k+"\u0001"+x,y).replace(/class="sx-card"/,'class="sx-inner"')}</div>`).join("")}</div>`}
 return `<div class="sx-card">${esc(String(v??""))}</div>`}
const condTxt=c=>{if(!c)return "--";if(c.operator==="Always")return "Always";return (c.operator==="All"?"All of: ":"Any of: ")+(c.conditions||[]).map(x=>`${hum(x.propertyToCheck||"")} ${hum(x.operator||"").toLowerCase()} ${x.value1??""}${x.operator==="Between"?" and "+x.value2:""}`).join("; ")};
const tEmpty=(id,sub)=>`<div class="sx-card mut" style="text-align:center;padding:22px">Nothing has been set up on this page yet.</div>`;
/* a row editor for generic tables */
function trowPanel(id,sub,k,i){const d=TV(id,sub);const L=tget(d,k.split("\u0001"))||[];const o=i>=0?L[i]:Object.fromEntries(Object.entries(L[0]||{name:""}).map(([x,y])=>[x,typeof y==="number"?0:typeof y==="boolean"?false:y&&typeof y==="object"?(Array.isArray(y)?[]:y):""]));
 const f=Object.entries(o).filter(([x,y])=>x!=="id"&&!/Id$|sortOrder/.test(x)&&(y==null||typeof y!=="object"));
 sidePanel(i>=0?"Edit":"New",f.map(([x,y])=>typeof y==="boolean"?`<label class="sx-chk"><input type="checkbox" data-p="${esc(x)}" data-t="b" ${y?"checked":""}> ${esc(hum(x))}</label>`:/description/i.test(x)&&String(y||"").length>60?`<label class="sx-f">${esc(hum(x))}<textarea data-p="${esc(x)}" data-t="s" style="min-height:160px">${esc(y||"")}</textarea></label>`:`<label class="sx-f">${esc(hum(x))}<input data-p="${esc(x)}" data-t="${typeof y==="number"?"n":"s"}" ${typeof y==="number"?'type="number" step="any"':""} value="${esc(y??"")}"></label>`).join(""),
  `<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxtrowok" data-k="${esc(k)}" data-s="${esc(sub)}" data-i="${i}">${i>=0?"Save":"Create"}</button>`)}
const NEWB={"periods":"+ New Period","distance-rates":"+ New Distance Rate","materials":"+ New Material","bulky-items":"+ New Bulky Item","valuation":"+ New Valuation","not-to-exceed-defaults":"+ New Not-to-Exceed Default","pricing-method-defaults":"+ New Pricing Method Default","auto-pricing-rules":"+ Add Rule",
 "trip-and-travel-fees":"+ New Trip and Travel Fee","fuel-surcharges":"+ New Fuel Surcharge","shuttle-fees":"+ New Shuttle Fee","additional-services":"+ New Additional Service","storage-in-transit-fees":"+ New Storage In Transit Fee"};
function tpage(id){const sub=ST.sxts||"common";let b;
 if(sub==="common")b=tCommon(id);else if(sub==="periods")b=tPeriods(id);else if(sub==="hourly-moving-rates"||sub==="packing")b=tHourly(id,sub);else if(FEEC[sub])b=tFees(id,sub);else if(sub==="distance-rates")b=tDist(id);else if(sub==="auto-pricing-rules")b=tRules(id);
 else{const d=TV(id,sub);const ks=Object.keys(d).filter(k=>!/^\/select-lists\//.test(k)&&!/\/periods$/.test(k));b=ks.length?`<div data-tauto="${sub}">${ks.map(k=>tgen(id,sub,k,d[k])).join("")}</div>`:tEmpty(id,sub)}
 const right=NEWB[sub]&&!(sub==="distance-rates"&&ST.sxtdr!=null)?`<button class="btn pri" data-act="sxtnew" data-s="${sub}">${NEWB[sub]}</button>`:"";
 return (sub==="distance-rates"&&ST.sxtdr!=null?"":thead(id,sub,right))+b}
OWN["tariffs"]=async r=>ST.sxt?tpage(ST.sxt):tlib();
HEAD["tariffs"]=()=>ST.sxt?false:" ";
DESC.tariffs=DESC.tariffs||"";
/* clicks */
const tlistSave=async L=>store("tariffs",L);
Object.assign(ACT,{
 sxtopen:el=>{ST.sxt=el.dataset.id;ST.sxts="common";ST.sxtg="";ST.sxtdr=null;route()},
 sxtback:()=>{ST.sxt=null;ST.sxtdr=null;route()},
 sxtgrp:el=>{ST.sxtg=ST.sxtg===el.dataset.g?"-":el.dataset.g;const m=document.querySelector("#view .sx-menu");if(m)m.outerHTML=tmenuHtml()},
 sxtsub:el=>{ST.sxts=el.dataset.s;ST.sxtdr=null;route()},
 sxtadd:el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const T=(pageOf("tariffs")&&pageOf("tariffs").data["/select-lists/tariffs/templates"])||[{id:"1",name:"Empty"}];
  sidePanel("Add Tariff",`<label class="sx-f">Name *<input id="sx_ta_n" placeholder="Name"></label><label class="sx-f">Template *<select id="sx_ta_t">${T.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}<option value="copy">Copy of an existing tariff…</option></select></label><label class="sx-f" id="sx_ta_cw">Copy From<select id="sx_ta_c">${tlist().map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</select></label>`,
  `<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxtaddok">Add</button>`)},
 sxtaddok:async()=>{const n=document.getElementById("sx_ta_n").value.trim();if(!n)return toast("Name is required.",true);const t=document.getElementById("sx_ta_t").value;const from=t==="copy"?document.getElementById("sx_ta_c").value:null;await tcopyTo(from,n,t);document.getElementById("sx_panel")?.remove()},
 sxtkb:el=>kbMenu(el,`<button data-act="sxtcp" data-i="${el.dataset.i}">⧉ Copy</button><button data-act="sxtdel" data-i="${el.dataset.i}" style="color:var(--bad)">🗑 Delete</button>`),
 sxtcp:async el=>{const t=tlist()[+el.dataset.i];await tcopyTo(t.id,"Copy of "+t.name,String(t.templateId||1))},
 sxtdel:async el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const L=JSON.parse(JSON.stringify(tlist()));const t=L[+el.dataset.i];if(!confirm("Delete the tariff “"+t.name+"” in the CRM? Smart Moving is not changed."))return;L.splice(+el.dataset.i,1);try{await tlistSave(L)}catch(e){fail(e)}},
 sxtchip:async el=>{const box=el.closest(".sx-chips");const id=ST.sxt;const d=TV(id,"common");const k=box.dataset.k,f=box.dataset.f;const ids=[...box.querySelectorAll("input:checked")].map(x=>x.dataset.id);d[k][f]=ids;d[k][f==="appliesToBranchIds"?"appliesToAllBranches":"appliesToAllOpportunityTypes"]=false;try{await tsave(id,"common",d,true);await tsyncLib(id,d[k]);toast("Saved")}catch(e){fail(e)}},
 sxtperkb:el=>kbMenu(el,`<button data-act="sxtper" data-i="${el.dataset.i}">✎ Edit</button><button data-act="sxtperdel" data-i="${el.dataset.i}" style="color:var(--bad)">🗑 Delete</button>`),
 sxtper:el=>tperPanel(ST.sxt,+el.dataset.i),
 sxtperok:async el=>{const id=ST.sxt,i=+el.dataset.i;const g=x=>document.getElementById(x).value;const n=g("sx_tp_n").trim();if(!n||!g("sx_tp_s")||!g("sx_tp_e"))return toast("Name, start and end dates are required.",true);
  const d=TV(id,"periods");const k=Object.keys(d).find(k=>/\/periods$/.test(k))||"/settings/tariffs/"+id+"/periods";d[k]=d[k]||[];const pd=[{startDate:d8(g("sx_tp_s")),endDate:d8(g("sx_tp_e")),areTheSameDate:g("sx_tp_s")===g("sx_tp_e")}];
  if(i>=0)Object.assign(d[k][i],{name:n,periodDates:pd});else d[k].push({id:"crm-"+Math.random().toString(36).slice(2,10),name:n,isDefault:false,isEnabled:true,sortOrder:d[k].length,periodDates:pd});try{await tsave(id,"periods",d);document.getElementById("sx_panel")?.remove()}catch(e){fail(e)}},
 sxtperdel:async el=>{const id=ST.sxt,i=+el.dataset.i;const d=TV(id,"periods");const k=Object.keys(d).find(k=>/\/periods$/.test(k));if(d[k][i].isDefault)return toast("The default period can't be deleted.",true);if(!confirm("Delete the period “"+d[k][i].name+"” in the CRM?"))return;d[k].splice(i,1);try{await tsave(id,"periods",d)}catch(e){fail(e)}},
 sxtcrew:async el=>{const id=ST.sxt,sub=ST.sxts,k=el.dataset.k;const d=TV(id,sub);const v=d[k];const crew=v.defaultRates.filter(r=>r.numberOfCrew>=1);const last=crew[crew.length-1]||{numberOfCrew:0};const nr=Object.fromEntries(Object.keys(last).map(x=>[x,/Rate$/.test(x)?0:last[x]]));nr.numberOfCrew=(last.numberOfCrew||0)+1;nr.numberOfTrucks=last.numberOfTrucks||0;
  const at=v.defaultRates.indexOf(last)+1;v.defaultRates.splice(at,0,nr);if(Array.isArray(v.cashRates))v.cashRates.splice(at,0,JSON.parse(JSON.stringify(nr)));try{await tsave(id,sub,d)}catch(e){fail(e)}},
 sxtcrewdel:async el=>{const id=ST.sxt,sub=ST.sxts,k=el.dataset.k,i=+el.dataset.i;const d=TV(id,sub);d[k].defaultRates.splice(i,1);if(Array.isArray(d[k].cashRates)&&d[k].cashRates[i])d[k].cashRates.splice(i,1);try{await tsave(id,sub,d)}catch(e){fail(e)}},
 sxtcopy:async el=>{const id=ST.sxt,sub=ST.sxts,k=el.dataset.k;const d=TV(id,sub);const v=d[k];TDAYS.slice(1).forEach(([dy])=>{v["minimumHours"+tcap(dy)]=v.minimumHoursMonday;v.defaultRates.forEach(r=>{r[dy+"HourlyRate"]=r.mondayHourlyRate;r[dy+"FlatRate"]=r.mondayFlatRate})});try{await tsave(id,sub,d);toast("Monday copied to every day")}catch(e){fail(e)}},
 sxtfo:el=>{ST.sxtopen=ST.sxtopen||{};ST.sxtopen[el.dataset.id]=!ST.sxtopen[el.dataset.id];route()},
 sxtfx:el=>{const d=TV(ST.sxt,ST.sxts);const k=Object.keys(d).find(k=>/category=/.test(k));ST.sxtopen={};if(el.dataset.v==="1")(d[k]||[]).forEach(f=>ST.sxtopen[f.id]=1);route()},
 sxtfdel:async el=>{const id=ST.sxt,sub=ST.sxts,k=el.dataset.k,i=+el.dataset.i;const d=TV(id,sub);if(!confirm("Delete “"+d[k][i].name+"” from this tariff in the CRM? Smart Moving is not changed."))return;d[k].splice(i,1);try{await tsave(id,sub,d)}catch(e){fail(e)}},
 sxtfok:async el=>{const id=ST.sxt,sub=el.dataset.s;const n=document.getElementById("sx_tf_n").value.trim();if(!n)return toast("Name is required.",true);const d=TV(id,sub);let k=Object.keys(d).find(k=>/category=/.test(k));
  if(!k){const p=(tperiods(id,"periods")[0]||{}).id||"default";k=`/settings/tariffs/${id}/fees/period-fees/${p}?category=${({"trip-and-travel-fees":"TripAndTravelFees","fuel-surcharges":"FuelSurcharges","shuttle-fees":"ShuttleFees","additional-services":"AdditionalServices","storage-in-transit-fees":"StorageInTransitFees"})[sub]}`;d[k]=[]}
  const a=document.getElementById("sx_tf_a").value;const f={id:"crm-"+Math.random().toString(36).slice(2,10),cost:null,name:n,settings:{amount:a===""?0:+a},sortOrder:d[k].length,feeCategory:k.split("category=")[1],pricingType:document.getElementById("sx_tf_t").value,payCrewCommission:false,paySalesCommission:false,chargePerNumberOfTrucks:false,areChargeNameAndDescriptionEditable:false};
  d[k].push(f);ST.sxtopen=ST.sxtopen||{};ST.sxtopen[f.id]=1;try{await tsave(id,sub,d);document.getElementById("sx_panel")?.remove()}catch(e){fail(e)}},
 sxtnew:el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const sub=el.dataset.s,id=ST.sxt;if(sub==="periods")return tperPanel(id,-1);if(FEEC[sub])return tfeePanel(id,sub);
  const d=TV(id,sub);let k=Object.keys(d).find(k=>!/^\/select-lists\//.test(k)&&!/\/periods$/.test(k)&&Array.isArray(d[k]));if(!k){k="/settings/tariffs/"+id+"/"+sub;d[k]=[];SET[tkey(id,sub)]=d}trowPanel(id,sub,k,-1)},
 sxtdrkb:el=>kbMenu(el,`<button data-act="sxtrow" data-k="${esc(Object.keys(TV(ST.sxt,"distance-rates")).find(k=>/\/distance-rates$/.test(k)&&!/select-lists/.test(k))||"")}" data-s="distance-rates" data-i="${el.dataset.i}">✎ Edit</button><button data-act="sxtdrrates" data-i="${el.dataset.i}">✎ Edit Period Rates</button><button data-act="sxtrowdel" data-k="${esc(Object.keys(TV(ST.sxt,"distance-rates")).find(k=>/\/distance-rates$/.test(k)&&!/select-lists/.test(k))||"")}" data-s="distance-rates" data-i="${el.dataset.i}" style="color:var(--bad)">🗑 Delete</button>`),
 sxtdrrates:el=>{const d=TV(ST.sxt,"distance-rates");const k=Object.keys(d).find(k=>/\/distance-rates$/.test(k)&&!/select-lists/.test(k));ST.sxtdr=d[k][+el.dataset.i].id;route()},
 sxtdrback:()=>{ST.sxtdr=null;route()},
 sxtdrtool:el=>toast(el.dataset.x+": edit the numbers right in the table. Bulk tools come later."),
 sxtrow:el=>{if(!isAdm())return toast("Only an admin can change settings.",true);trowPanel(ST.sxt,el.dataset.s,el.dataset.k,+el.dataset.i)},
 sxtrowkb:el=>kbMenu(el,`<button data-act="sxtrow" data-k="${esc(el.dataset.k)}" data-s="${esc(el.dataset.s)}" data-i="${el.dataset.i}">✎ Edit</button><button data-act="sxtrowdel" data-k="${esc(el.dataset.k)}" data-s="${esc(el.dataset.s)}" data-i="${el.dataset.i}" style="color:var(--bad)">🗑 Delete</button>`),
 sxtrowok:async el=>{const id=ST.sxt,sub=el.dataset.s,segs=el.dataset.k.split("\u0001"),i=+el.dataset.i;const d=TV(id,sub);const L=tget(d,segs)||[];const base=i>=0?L[i]:{};const o=readFields(document.querySelector("#sx_panel .xp-b"),JSON.parse(JSON.stringify(base)));
  const nk=NAMEK.find(x=>x in o);if(nk&&!String(o[nk]||"").trim())return toast("Name is required.",true);if(i>=0)L[i]=o;else{o.id="crm-"+Math.random().toString(36).slice(2,10);L.push(o)}tset(d,segs,L);try{await tsave(id,sub,d);document.getElementById("sx_panel")?.remove()}catch(e){fail(e)}},
 sxtrowdel:async el=>{const id=ST.sxt,sub=el.dataset.s,segs=el.dataset.k.split("\u0001"),i=+el.dataset.i;const d=TV(id,sub);const L=tget(d,segs)||[];const nm=L[i]&&(L[i].name||L[i].description)||"this row";if(!confirm("Delete “"+nm+"” in the CRM? Smart Moving is not changed."))return;L.splice(i,1);tset(d,segs,L);try{await tsave(id,sub,d)}catch(e){fail(e)}}});
/* every input inside a tariff page saves itself */
Object.assign(CHG,{sxtlib:async el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const L=JSON.parse(JSON.stringify(tlist()));L[+el.dataset.i].isEnabled=el.checked;try{await tlistSave(L)}catch(e){fail(e)}}});
document.addEventListener("change",async e=>{const el=e.target;if(!el.dataset||!el.dataset.k||el.closest("[data-chg]")||!el.closest("[data-tauto]")||!ST.sxt)return;if(!isAdm())return toast("Only an admin can change settings.",true);
 const sub=el.closest("[data-tauto]").dataset.tauto,id=ST.sxt;const d=TV(id,sub);const segs=el.dataset.k.split("\u0001").concat(el.dataset.p.split("."));let v=el.dataset.t==="b"?el.checked:el.value;if(el.dataset.t==="n")v=v===""?null:Number(v);
 if(el.dataset.t==="m")v=[...el.selectedOptions].map(o=>o.value);
 if(el.dataset.t==="fee"){if(!v)return;const a=tget(d,segs)||[];a.push(v);v=a}
 if(el.dataset.t==="prop"){const lk=LISTP[v];v=lk?{[lk]:[],propertyToCheck:v}:{value1:0,value2:0,operator:"GreaterThan",propertyToCheck:v}}
 tset(d,segs,v);try{await tsave(id,sub,d,true);if(/^(fee|prop)$/.test(el.dataset.t)||/\.operator$/.test(el.dataset.p)){toast("Saved");return route()}if(sub==="common"){const k=Object.keys(d).find(k=>/\/common$/.test(k)&&!/select-lists/.test(k));await tsyncLib(id,d[k])}toast("Saved");if(el.dataset.t==="b"&&/isEnabled$|usePerAdditionalRates|useVaried/.test(el.dataset.p))route()}catch(err){fail(err)}});
async function tsyncLib(id,c){const L=JSON.parse(JSON.stringify(tlist()));const t=L.find(x=>x.id===id);if(!t||!c)return;const br=Object.fromEntries(tbranches().map(b=>[b.id,b.name]));
 Object.assign(t,{name:c.name,appliesToAllBranches:!!c.appliesToAllBranches,appliesToBranches:(c.appliesToBranchIds||[]).map(b=>({branchId:b,branchName:br[b]||""})),appliesToAllOpportunityTypes:!!c.appliesToAllOpportunityTypes,appliesToOpportunityTypes:c.appliesToOpportunityTypes||[],lastModifiedAtUtc:new Date().toISOString(),lastModifiedByDisplayName:BOOT.me.name||""});
 await api("setting_save",{key:ckey("tariffs"),value:L});SET[ckey("tariffs")]=L}
async function tcopyTo(from,name,templateId){if(!isAdm())return toast("Only an admin can change settings.",true);const nid="crm-"+Math.random().toString(36).slice(2,10);const L=JSON.parse(JSON.stringify(tlist()));
 const src=from?L.find(x=>x.id===from):null;const t=Object.assign(src?JSON.parse(JSON.stringify(src)):{appliesToBranches:[],appliesToAllBranches:true,appliesToOpportunityTypes:[],appliesToAllOpportunityTypes:true,tariffRatingEngine:"SmartMoving"},{id:nid,name,isEnabled:false,templateId:+templateId||1,lastModifiedAtUtc:new Date().toISOString(),lastModifiedByDisplayName:BOOT.me.name||""});
 try{if(src){for(const [s] of Object.entries(TSUBL)){const raw=JSON.stringify(TV(from,s));if(raw==="{}")continue;const d=JSON.parse(raw.split(from).join(nid));if(s==="common"){const k=Object.keys(d).find(k=>/\/common$/.test(k)&&!/select-lists/.test(k));if(k)d[k].name=name}await tsave(nid,s,d,true)}}
  else{await tsave(nid,"common",{["/settings/tariffs/"+nid+"/common"]:{id:nid,name,templateId:+templateId||1,minimumWeight:0,appliesToBranchIds:[],defaultBindingType:"Binding",volumeToWeightRatio:7,appliesToAllBranches:true,minimumBookingAmount:0,appliesToOpportunityTypes:[],appliesToAllOpportunityTypes:true}},true);
   await tsave(nid,"periods",{["/settings/tariffs/"+nid+"/periods"]:[{id:"crm-p-"+nid,name:"Default",isDefault:true,isEnabled:true,sortOrder:0,periodDates:[{startDate:Number(new Date().getFullYear()+"0101"),endDate:Number(new Date().getFullYear()+"1231"),areTheSameDate:false}]}]},true)}
  L.push(t);await tlistSave(L);toast("Tariff added (turned off until you switch it on)")}catch(e){fail(e)}}


/* Auto-Pricing Rules: cards like Smart Moving (toggle + name, conditions, fees to add) */
const LISTP={Branch:"branchIds",ServiceType:"serviceTypes",JobStateByDestination:"jobStates",JobStateByOrigin:"jobStates",OpportunityType:"opportunityTypes",BindingType:"bindingTypes",JobCharges:"jobChargeNames",JobChargeCategories:"chargeCategories"};
function tfeeNames(id){const out=[];Object.keys(FEEC).forEach(sub=>{const d=TV(id,sub);Object.keys(d).filter(k=>/category=/.test(k)).forEach(k=>(d[k]||[]).forEach(f=>{if(f.name&&!out.includes(f.name))out.push(f.name)}))});return out}
function tlistFor(id,prop){const L=re=>tsel(id,"auto-pricing-rules",re)||tsel(id,"common",re)||[];
 return ({Branch:()=>tbranches(),ServiceType:()=>L(/service-types/),JobStateByDestination:()=>L(/states/),JobStateByOrigin:()=>L(/states/),OpportunityType:()=>L(/opportunity-types/).length?L(/opportunity-types/):["Local","Intrastate","Interstate"].map(x=>({id:x,name:x})),BindingType:()=>L(/binding-types/),JobCharges:()=>tfeeNames(id).map(x=>({id:x,name:x})),JobChargeCategories:()=>L(/charge-categories/)}[prop]||(()=>[]))()}
function tRules(id){const sub="auto-pricing-rules";const d=TV(id,sub);const k=Object.keys(d).find(k=>!/^\/select-lists\//.test(k)&&Array.isArray(d[k]));const R=k?d[k]:[];
 const ops=tsel(id,sub,/condition-operators/)||[{id:"Always",name:"Rule ALWAYS applies"},{id:"Any",name:"If ANY of the following conditions are met"},{id:"All",name:"If ALL of the following conditions are met"}];
 const props=tsel(id,sub,/condition-properties/)||[];const nops=tsel(id,sub,/two-numbers-operators/)||[];const fees=tfeeNames(id);ST.sxtopen=ST.sxtopen||{};
 return `<div data-tauto="${sub}" style="max-width:760px"><div class="sx-fl"><a class="sx-lnk" data-act="sxtfx2" data-v="0">Collapse All</a><a class="sx-lnk" data-act="sxtfx2" data-v="1">Expand All</a></div>
 ${R.map((r,i)=>{const on=ST.sxtopen[r.id];const cs=r.ruleConditionSet||{operator:"Always",conditions:[]};const P=`${i}.ruleConditionSet`;
  return `<div class="sx-card sx-fee"><div class="sx-feeh">${tin(k,i+".isEnabled",r.isEnabled,{t:"b"})}<input data-k="${esc(k)}" data-p="${i}.name" data-t="s" value="${esc(r.name)}"><span class="sp"></span><button class="sx-kb" data-act="sxtfo" data-id="${esc(r.id)}">${on?"⌄":"‹"}</button><button class="sx-trash" data-act="sxtrowdel" data-k="${esc(k)}" data-s="${sub}" data-i="${i}" title="Delete">🗑</button></div>
  ${on?`<div class="sx-feeb"><div style="max-width:340px">${tin(k,P+".operator",cs.operator,{sel:ops})}</div>
  ${cs.operator==="Always"?"":`${(cs.conditions||[]).map((c,j)=>{const ak=Object.keys(c).find(x=>Array.isArray(c[x]));const cp=`${P}.conditions.${j}`;
   return `<div class="sx-cond"><select data-k="${esc(k)}" data-p="${cp}" data-t="prop">${props.map(x=>`<option value="${esc(x.id)}" ${x.id===c.propertyToCheck?"selected":""}>${esc(x.name)}</option>`).join("")}</select>
   ${ak?`<span>is</span><select multiple size="3" data-k="${esc(k)}" data-p="${cp}.${ak}" data-t="m">${tlistFor(id,c.propertyToCheck).map(x=>`<option value="${esc(x.id)}" ${c[ak].includes(x.id)?"selected":""}>${esc(x.name)}</option>`).join("")}</select>`
   :`<span>is</span>${tin(k,cp+".operator",c.operator,{sel:nops})}${tin(k,cp+".value1",c.value1,{t:"n"})}${c.operator==="Between"?`<span>and</span>${tin(k,cp+".value2",c.value2,{t:"n"})}`:""}`}
   <button class="sx-trash" data-act="sxtcdel" data-k="${esc(k)}" data-i="${i}" data-j="${j}" title="Remove">🗑</button></div>`}).join("")}
  <a class="sx-lnk" data-act="sxtcadd" data-k="${esc(k)}" data-i="${i}">+ Add new condition</a>`}
  <div style="font-size:13px">Then add the following fee(s):</div><div class="sx-rfees">${(r.feeNames||[]).map((f,j)=>`<span class="sx-rfee">▤ ${esc(f)} <a class="sx-x" data-act="sxtrfdel" data-k="${esc(k)}" data-i="${i}" data-j="${j}">✕</a></span>`).join("")}
  <select data-k="${esc(k)}" data-p="${i}.feeNames" data-t="fee"><option value="">+ Add fee</option>${fees.filter(f=>!(r.feeNames||[]).includes(f)).map(f=>`<option>${esc(f)}</option>`).join("")}</select></div></div>`:""}</div>`}).join("")||`<div class="sx-card mut" style="text-align:center;padding:22px">No rules yet.</div>`}</div>`}
Object.assign(ACT,{
 sxtfx2:el=>{const d=TV(ST.sxt,"auto-pricing-rules");const k=Object.keys(d).find(k=>!/^\/select-lists\//.test(k)&&Array.isArray(d[k]));ST.sxtopen={};if(el.dataset.v==="1")(d[k]||[]).forEach(f=>ST.sxtopen[f.id]=1);route()},
 sxtcadd:async el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const sub=ST.sxts,id=ST.sxt;const d=TV(id,sub);const r=d[el.dataset.k][+el.dataset.i];r.ruleConditionSet=r.ruleConditionSet||{operator:"All",conditions:[]};r.ruleConditionSet.conditions.push({value1:0,value2:0,operator:"GreaterThan",propertyToCheck:"Cuft"});try{await tsave(id,sub,d)}catch(e){fail(e)}},
 sxtcdel:async el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const sub=ST.sxts,id=ST.sxt;const d=TV(id,sub);d[el.dataset.k][+el.dataset.i].ruleConditionSet.conditions.splice(+el.dataset.j,1);try{await tsave(id,sub,d)}catch(e){fail(e)}},
 sxtrfdel:async el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const sub=ST.sxts,id=ST.sxt;const d=TV(id,sub);d[el.dataset.k][+el.dataset.i].feeNames.splice(+el.dataset.j,1);try{await tsave(id,sub,d)}catch(e){fail(e)}}});

/* Tariffs menu: Opportunity Types, Valuation Templates, Handicaps like Smart Moving */
const pdata=(r,re)=>{const e=edited(r);if(e!==undefined)return JSON.parse(JSON.stringify(e));const pg=pageOf(r);const d=(pg&&pg.data)||{};const out={};Object.keys(d).filter(k=>!/^\/select-lists\//.test(k)).forEach(k=>out[k]=JSON.parse(JSON.stringify(d[k])));return out};
const pselect=(r,k)=>{const pg=pageOf(r);return (pg&&pg.data&&pg.data[k])||[]};
const NOPS=[{id:"EqualTo",name:"Equal to"},{id:"GreaterThan",name:"Greater Than"},{id:"LessThan",name:"Less Than"},{id:"Between",name:"Between"}];
OWN["tariff-opportunity-type-settings"]=async r=>{const d=pdata(r);const k="/settings/tariffs/opportunity-type-settings";const L=d[k]||[];
 const card=(ot,txt)=>{const i=L.findIndex(x=>x.opportunityType===ot);const o=L[i]||{};return `<div class="sx-card sx-otc"><h3>${ot}</h3><p>${txt}</p>${i<0?"":`<div class="sx-cond" style="padding:0"><span style="color:var(--text)">Mileage Origin To Destination is</span><select data-p="${k}.${i}.operator" data-t="s">${NOPS.map(x=>`<option value="${x.id}" ${x.id===o.operator?"selected":""}>${x.name}</option>`).join("")}</select><input type="number" data-p="${k}.${i}.mileageDistance1" data-t="n" value="${esc(o.mileageDistance1??"")}" style="width:80px!important">${o.operator==="Between"?`<span>and</span><input type="number" data-p="${k}.${i}.mileageDistance2" data-t="n" value="${esc(o.mileageDistance2??"")}" style="width:80px!important">`:""}</div>`}</div>`};
 return `<div data-chg="sxotauto" data-r="${r}" style="max-width:680px">${card("Local","All opportunities will be marked as \"Local\" by default.").replace(/<div class="sx-cond"[\s\S]*$/,"</div>")}${card("Intrastate","Mark an opportunity as intrastate when the origin and destination are in the same state/province and:")}${card("Interstate","Mark an opportunity as interstate when the origin and destination are not in the same state/province and:")}</div>`};
DESC["tariff-opportunity-type-settings"]="Define how SmartMoving determines when to automatically change the opportunity type for new estimates.";
HEAD["tariff-opportunity-type-settings"]=()=>" ";
/* Handicaps */
const HCAT=[{id:"Stairs",name:"Stairs"},{id:"Elevator",name:"Elevator"},{id:"LongCarry",name:"Long Carry"}],HTYP=[{id:"Minutes",name:"Minutes"},{id:"Percent",name:"Percent"}];
const hval=h=>h.handicapType==="Percent"?Math.round(h.value*100)+"%":h.value+" min";
OWN["tariff-handicaps"]=async r=>{const d=pdata(r);const L=d["/settings/tariffs/handicaps"]||[];const c=d["/settings/tariffs/handicaps/common-settings"]||{};const opt=(cat,v)=>`<option value="">--</option>`+L.filter(h=>h.handicapCategory===cat).map(h=>`<option value="${esc(h.id)}" ${h.id===v?"selected":""}>${esc(h.name)}</option>`).join("");
 const ord=["Stairs","Elevator","LongCarry"];const rows=L.map((h,i)=>[h,i]).sort((a,b)=>ord.indexOf(a[0].handicapCategory)-ord.indexOf(b[0].handicapCategory));
 return `<div style="max-width:680px"><div class="sx-card" data-chg="sxotauto" data-r="${r}"><div class="sx-ch"><b style="font-weight:500">Common</b></div><div class="sx-grid2">
 <label class="sx-f">Stairs Default Handicap<select data-p="/settings/tariffs/handicaps/common-settings.stairsDefaultHandicapId" data-t="s">${opt("Stairs",c.stairsDefaultHandicapId)}</select></label>
 <label class="sx-f">Long Carry Default Handicap<select data-p="/settings/tariffs/handicaps/common-settings.longCarryDefaultHandicapId" data-t="s">${opt("LongCarry",c.longCarryDefaultHandicapId)}</select></label>
 <label class="sx-f">Elevator Default Handicap<select data-p="/settings/tariffs/handicaps/common-settings.elevatorDefaultHandicapId" data-t="s">${opt("Elevator",c.elevatorDefaultHandicapId)}</select></label></div></div>
 <div class="sx-card"><table class="sx-t"><thead><tr><th>NAME</th><th>CATEGORY</th><th>HANDICAP</th><th style="width:34px"></th></tr></thead><tbody>${rows.map(([h,i])=>`<tr><td>${esc(h.name)}</td><td>${esc((HCAT.find(x=>x.id===h.handicapCategory)||{}).name||h.handicapCategory)}</td><td>${esc(hval(h))}</td><td><button class="sx-kb" data-act="sxhkb" data-i="${i}">⋮</button></td></tr>`).join("")}</tbody></table></div></div>`};
HEAD["tariff-handicaps"]=()=>isAdm()?`<button class="btn pri" data-act="sxhed" data-i="-1">+ New Handicap</button>`:" ";
function hPanel(i){const d=pdata("tariff-handicaps");const L=d["/settings/tariffs/handicaps"]||[];const h=i>=0?L[i]:{name:"",handicapCategory:"Stairs",handicapType:"Minutes",value:""};const v=h.handicapType==="Percent"&&h.value!==""?Math.round(h.value*10000)/100:h.value;
 sidePanel(i>=0?"Edit Handicap":"Add New Handicap",`<label class="sx-f">Name *<input id="sx_h_n" value="${esc(h.name)}" placeholder="Name"></label><label class="sx-f">Category *<select id="sx_h_c">${HCAT.map(x=>`<option value="${x.id}" ${x.id===h.handicapCategory?"selected":""}>${x.name}</option>`).join("")}</select></label>
 <label class="sx-f">Type *<select id="sx_h_t" onchange="document.getElementById('sx_h_u').textContent=this.value==='Percent'?'%':'minutes'">${HTYP.map(x=>`<option value="${x.id}" ${x.id===h.handicapType?"selected":""}>${x.name}</option>`).join("")}</select></label>
 <label class="sx-f">Value *<span class="sx-post"><input id="sx_h_v" type="number" step="any" value="${esc(v??"")}" placeholder="Value"><i id="sx_h_u">${h.handicapType==="Percent"?"%":"minutes"}</i></span></label>`,
 `<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxhok" data-i="${i}">${i>=0?"Save":"+ Add New"}</button>`)}
Object.assign(ACT,{sxhed:el=>hPanel(+el.dataset.i),
 sxhkb:el=>kbMenu(el,`<button data-act="sxhed" data-i="${el.dataset.i}">✎ Edit</button><button data-act="sxhdel" data-i="${el.dataset.i}" style="color:var(--bad)">🗑 Delete</button>`),
 sxhok:async el=>{const i=+el.dataset.i;const g=x=>document.getElementById(x).value;if(!g("sx_h_n").trim()||g("sx_h_v")==="")return toast("Name and value are required.",true);const d=pdata("tariff-handicaps");const k="/settings/tariffs/handicaps";d[k]=d[k]||[];const t=g("sx_h_t");const val=Number(g("sx_h_v"));
  const o=Object.assign(i>=0?d[k][i]:{id:"crm-"+Math.random().toString(36).slice(2,10),longCarryUnit:null},{name:g("sx_h_n").trim(),handicapCategory:g("sx_h_c"),handicapType:t,value:t==="Percent"?val/100:val});if(o.handicapCategory==="LongCarry"&&!o.longCarryUnit)o.longCarryUnit=100;if(i<0)d[k].push(o);try{await store("tariff-handicaps",d);document.getElementById("sx_panel")?.remove()}catch(e){fail(e)}},
 sxhdel:async el=>{const i=+el.dataset.i;const d=pdata("tariff-handicaps");const k="/settings/tariffs/handicaps";const h=d[k][i];if(!confirm("Delete the handicap “"+h.name+"” in the CRM? Smart Moving is not changed."))return;d[k].splice(i,1);const c=d["/settings/tariffs/handicaps/common-settings"]||{};Object.keys(c).forEach(x=>{if(c[x]===h.id)c[x]=null});try{await store("tariff-handicaps",d)}catch(e){fail(e)}}});
/* Valuation Templates */
const VTYPE=[{id:"ReleasedValueProtection",name:"Released Value Protection"},{id:"FullValueProtection",name:"Full Value Protection"},{id:"ReplacementCostCoverage",name:"Replacement Cost Coverage"},{id:"Other",name:"Other"}];
const VPM=[{id:"Released",name:"Released"},{id:"FlatRate",name:"Flat Rate"},{id:"PercentOfDeclaredValue",name:"Percent of Declared Value"},{id:"RatePerThousand",name:"Rate per $1,000 of Declared Value"}];
const vtLabel=v=>v.valuationPricingMethod==="Released"?"Released Value Protection":((VTYPE.find(x=>x.id===v.type)||{}).name||hum(v.type||""));
OWN["tariff-valuation-templates"]=async r=>{const d=pdata(r);const L=d["/settings/tariffs/valuation-templates"]||[];
 return `<div class="sx-card" style="max-width:680px"><table class="sx-t"><thead><tr><th style="width:18px"></th><th>NAME</th><th>TYPE</th><th>DEDUCTIBLES</th><th style="width:34px"></th></tr></thead><tbody>${L.map((v,i)=>`<tr><td class="sx-g">☰</td><td><a class="sx-name" data-act="sxved" data-i="${i}">${esc(v.name)}</a></td><td>${esc(vtLabel(v))}</td><td>${(v.deductiblesOrdered||[]).length?v.deductiblesOrdered.map(x=>"$"+Number(x).toFixed(2)).join(", "):"--"}</td><td><button class="sx-kb" data-act="sxvkb" data-i="${i}">⋮</button></td></tr>`).join("")}</tbody></table></div>`};
HEAD["tariff-valuation-templates"]=()=>isAdm()?`<button class="btn pri" data-act="sxved" data-i="-1">+ Valuation Template</button>`:" ";
function vPanel(i){const d=pdata("tariff-valuation-templates");const L=d["/settings/tariffs/valuation-templates"]||[];const v=i>=0?L[i]:{name:"",type:"",valuationPricingMethod:"",crewAppDescription:"",customerPortalDescription:"",customerPortalTooltip:"",deductiblesOrdered:[0]};
 const sel=(id,list,val,ph)=>`<select id="${id}"><option value="">${ph}</option>${list.map(x=>`<option value="${x.id}" ${x.id===val?"selected":""}>${x.name}</option>`).join("")}</select>`;
 sidePanel(i>=0?"Edit Valuation Template":"Add Valuation Template",`<label class="sx-f">Name *<input id="sx_v_n" value="${esc(v.name)}" placeholder="Name"></label><label class="sx-f">Valuation Type *${sel("sx_v_t",VTYPE,v.type,"Valuation Type")}</label><label class="sx-f">Pricing Method *${sel("sx_v_m",VPM,v.valuationPricingMethod,"Pricing Method")}</label>
 <label class="sx-f">Crew App Description * ⓘ<small class="sx-cap">Allow crew members to upsell valuation from the crew app. Enable this in Crew App General Settings.</small><textarea id="sx_v_c" placeholder="Crew App Description">${esc(v.crewAppDescription||"")}</textarea></label>
 <label class="sx-f">Customer Portal Description * ⓘ<small class="sx-cap">Allow customers to upgrade their valuation via their estimate. Enable this in Settings &gt; Customer Portal &gt; Online Estimates.</small><textarea id="sx_v_p" placeholder="Customer Portal Description">${esc(v.customerPortalDescription||"")}</textarea></label>
 <label class="sx-f">Customer Portal Tooltip ⓘ<textarea id="sx_v_tt" placeholder="Customer Portal Tooltip">${esc(v.customerPortalTooltip||"")}</textarea></label>
 <div class="sx-f">Deductibles<small class="sx-cap">When editing a number, you can also press 'Enter' to quickly add more rows.</small><div id="sx_v_d">${(v.deductiblesOrdered&&v.deductiblesOrdered.length?v.deductiblesOrdered:[0]).map(x=>`<span class="sx-pre" style="margin:0 6px 6px 0"><i>$</i><input type="number" step="any" class="sx-vd" value="${esc(x)}" style="width:90px"></span>`).join("")}</div><a class="sx-lnk" data-act="sxvdadd">+ Add Another Deductible</a></div>`,
 `<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxvok" data-i="${i}">${i>=0?"Save":"Create"}</button>`)}
Object.assign(ACT,{sxved:el=>{if(!isAdm())return toast("Only an admin can change settings.",true);vPanel(+el.dataset.i)},
 sxvkb:el=>kbMenu(el,`<button data-act="sxved" data-i="${el.dataset.i}">✎ Edit</button><button data-act="sxvdel" data-i="${el.dataset.i}" style="color:var(--bad)">🗑 Delete</button>`),
 sxvdadd:()=>{const w=document.getElementById("sx_v_d");w.insertAdjacentHTML("beforeend",`<span class="sx-pre" style="margin:0 6px 6px 0"><i>$</i><input type="number" step="any" class="sx-vd" value="0" style="width:90px"></span>`);w.lastElementChild.querySelector("input").focus()},
 sxvok:async el=>{const i=+el.dataset.i;const g=x=>document.getElementById(x).value;if(!g("sx_v_n").trim()||!g("sx_v_t")||!g("sx_v_m")||!g("sx_v_c").trim()||!g("sx_v_p").trim())return toast("Fill in every field marked *.",true);
  const d=pdata("tariff-valuation-templates");const k="/settings/tariffs/valuation-templates";d[k]=d[k]||[];const ded=[...document.querySelectorAll("#sx_v_d .sx-vd")].map(x=>x.value).filter(x=>x!=="").map(Number);
  const o=Object.assign(i>=0?d[k][i]:{id:"crm-"+Math.random().toString(36).slice(2,10),costPer:"One",sortOrder:d[k].length},{name:g("sx_v_n").trim(),type:g("sx_v_t"),valuationPricingMethod:g("sx_v_m"),crewAppDescription:g("sx_v_c"),customerPortalDescription:g("sx_v_p"),customerPortalTooltip:g("sx_v_tt")||null,deductiblesOrdered:ded,deductiblesOrderedAsCurrency:ded.map(x=>"$"+x.toFixed(2))});if(i<0)d[k].push(o);try{await store("tariff-valuation-templates",d);document.getElementById("sx_panel")?.remove()}catch(e){fail(e)}},
 sxvdel:async el=>{const i=+el.dataset.i;const d=pdata("tariff-valuation-templates");const k="/settings/tariffs/valuation-templates";if(!confirm("Delete the valuation template “"+d[k][i].name+"” in the CRM? Smart Moving is not changed."))return;d[k].splice(i,1);try{await store("tariff-valuation-templates",d)}catch(e){fail(e)}}});
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.classList&&e.target.classList.contains("sx-vd")){e.preventDefault();ACT.sxvdadd()}});
Object.assign(CHG,{sxotauto:async(el,e)=>{if(!isAdm())return toast("Only an admin can change settings.",true);const box=el.closest("[data-r]");const r=box.dataset.r;const d=pdata(r);const t=e&&e.target;if(!t||!t.dataset.p)return;const p=t.dataset.p;const j=p.lastIndexOf("/");const dot=p.indexOf(".",j);const k=p.slice(0,dot),rest=p.slice(dot+1).split(".");
 let v=t.dataset.t==="n"?(t.value===""?null:Number(t.value)):t.value===""&&t.tagName==="SELECT"?null:t.value;d[k]=d[k]||{};tset(d[k],rest,v);try{await store(r,d)}catch(err){fail(err)}}});
/* ===== Sales pages like Smart Moving (v5): Lead Providers, Referral Sources, Sales Scripts, Sales Templates ===== */
const s5d=s=>{if(!s)return"--";const d=new Date(s);return isNaN(d)?"--":d.toLocaleDateString("en-US",{month:"long",day:"numeric",year:"numeric"})};
const s5s=s=>{if(!s)return"--";const d=new Date(s);return isNaN(d)?"--":(d.getMonth()+1)+"/"+d.getDate()+"/"+d.getFullYear()};
const s5t=h=>{const d=document.createElement("div");d.innerHTML=s5c(String(h||"").replace(/<br\s*\/?>/gi,"\n").replace(/<\/(p|div|li|h\d)>/gi,"\n"));return(d.textContent||"").replace(/ /g," ").replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim()};
const s5c=h=>String(h||"").replace(/<(script|style|iframe|object|embed)[\s\S]*?<\/\1>/gi,"").replace(/<(script|iframe|object|embed)[^>]*>/gi,"").replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,"").replace(/javascript:/gi,"");
const s5id=()=>"crm-"+Math.random().toString(36).slice(2,10);
const s5me=()=>({displayName:(BOOT.me&&BOOT.me.name)||"CRM"});
const s5m=n=>"$"+Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g,",");
const s5rte=(id,html)=>`<div class="sx-rte"><div class="sx-rtb">${[["bold","<b>B</b>"],["italic","<i>I</i>"],["underline","<u>U</u>"],["insertOrderedList","1≡"],["insertUnorderedList","•≡"],["justifyLeft","⇤"],["justifyCenter","↔"],["removeFormat","Tx"]].map(([c,l])=>`<button type="button" title="${c}" onmousedown="event.preventDefault();document.execCommand('${c}')">${l}</button>`).join("")}</div><div class="sx-rtx" id="${id}" contenteditable="true" data-ph="Type something">${s5c(html)}</div></div>`;
const s5gate=()=>{if(!isAdm()){toast("Only an admin can change settings.",true);return false}return true};

/* --- Lead Providers --- */
OWN["lead-providers"]=async r=>{const d=pdata(r);const L=d["/leads/providers"]||[];
 return `<div class="sx-card"><table class="sx-t sx-lp"><thead><tr><th style="width:80px">COMPANY</th><th></th><th>CAN SEND PRICING</th><th>UNIT COST</th><th>FORWARD TO</th><th></th></tr></thead><tbody>${L.map((p,i)=>{const on=!!p.isEnabled;
  const cost=on?`<a class="sx-lnk" data-act="sxlpset" data-i="${i}" data-f="pricePerLead">${p.pricePerLead!=null&&p.pricePerLead!==""?s5m(p.pricePerLead):"click to set"}</a>`:"not enabled";
  const fwd=on?`<a class="sx-lnk" data-act="sxlpset" data-i="${i}" data-f="carbonCopyAddress">${p.carbonCopyAddress?esc(p.carbonCopyAddress):"click to set"}</a>`:"not enabled";
  return `<tr><td><label class="sx-tog"><input type="checkbox" data-chg="sxlpon" data-i="${i}" ${on?"checked":""}><i></i></label></td><td>${esc(p.name)}</td><td>${p.canSendPricingInfo?"✓":""}</td><td>${cost}</td><td>${fwd}</td><td style="text-align:right">${on?`<a class="sx-lnk" data-act="sxlpins" data-i="${i}">View Instructions</a>`:""}</td></tr>`}).join("")}</tbody></table></div>`};
HEAD["lead-providers"]=()=>" ";
DESC["lead-providers"]="Control which lead providers will be available to your team";
Object.assign(ACT,{
 sxlpset:el=>{if(!s5gate())return;const i=+el.dataset.i,f=el.dataset.f;const p=(pdata("lead-providers")["/leads/providers"]||[])[i]||{};const v=p[f]??"";
  const s=document.createElement("span");s.className="sx-ie";s.innerHTML=`<input id="sx_ie" ${f==="pricePerLead"?'type="number" step="0.01" min="0"':'type="email" placeholder="email@example.com"'} value="${esc(v)}" onkeydown="if(event.key==='Enter')this.nextElementSibling.click();if(event.key==='Escape')this.parentNode.querySelector('.x').click()"><button class="ok" data-act="sxlpok" data-i="${i}" data-f="${f}">✓</button><button class="x" data-act="sxlpx">✕</button>`;el.replaceWith(s);s.querySelector("input").focus()},
 sxlpx:()=>route(),
 sxlpok:async el=>{const i=+el.dataset.i,f=el.dataset.f;const raw=document.getElementById("sx_ie").value.trim();const d=pdata("lead-providers");const L=d["/leads/providers"];if(f==="pricePerLead"){if(raw!==""&&!(Number(raw)>=0))return toast("Enter a cost of 0 or more.",true);L[i][f]=raw===""?null:Number(raw)}else{if(raw&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(raw))return toast("Enter a valid email address.",true);L[i][f]=raw||null}try{await store("lead-providers",d)}catch(e){fail(e)}},
 sxlpins:el=>{const i=+el.dataset.i;const pg=pageOf("lead-providers");const p=(pdata("lead-providers")["/leads/providers"]||[])[i]||{};const brs=(pg&&pg.data&&pg.data["/select-lists/branches"])||[];
  modal(`<div class="sx-lpm"><h2>${esc(p.name)} Setup</h2><p>Contact ${esc(p.name)}, and ask them to enable integration with Smart Moving.</p>
  <p class="sml" style="margin:10px 0 4px">Choose Branch: <select id="sx_lpb" style="border:0;color:var(--accent,#2563eb);background:none;font:inherit;padding:0"><option value="">Primary Branch</option>${brs.map(b=>`<option value="${esc(b.id||"")}">${esc(b.name||b.description||"")}</option>`).join("")}</select></p>
  <p class="mut sml" style="font-style:italic;margin:0 0 8px">Leads will go to your primary branch.</p>
  ${isAdm()&&p.inboundAddress?`<div class="sx-copy"><input id="sx_lpa" readonly value="${esc(p.inboundAddress)}"><button type="button" title="Copy" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById('sx_lpa').value);this.textContent='✓'">⧉</button></div>`:`<p class="mut sml">${p.inboundAddress?"Only an admin can see the lead address.":"No lead address for this provider."}</p>`}
  ${p.additionalSetupInformation?`<p class="sml">${esc(p.additionalSetupInformation)}</p>`:""}
  <p class="mut sml" style="margin-top:8px">This address belongs to Smart Moving, so leads sent to it keep going to Smart Moving.</p>
  <div style="display:flex;gap:14px;justify-content:flex-end;align-items:center;margin-top:16px"><a class="sx-lnk" data-act="sxlpsend">Send Instructions</a><button class="btn pri" data-act="closemodal">Ok</button></div></div>`)},
 sxlpsend:()=>toast("Sending is switched off while Smart Moving is still in use. Copy the address instead.",true)});
Object.assign(CHG,{sxlpon:async el=>{if(!s5gate()){el.checked=!el.checked;return}const d=pdata("lead-providers");d["/leads/providers"][+el.dataset.i].isEnabled=el.checked;try{await store("lead-providers",d)}catch(e){fail(e)}}});

/* --- Referral Sources --- */
const rsAll=()=>{const d=pdata("referral-source");d["/settings/referral-sources"]=d["/settings/referral-sources"]||[];d["/settings/referral-sources/archived"]=d["/settings/referral-sources/archived"]||[];return d};
OWN["referral-source"]=async r=>{const d=rsAll();const A=d["/settings/referral-sources"].filter(x=>!x.isLeadProvider&&!x.deletedAtUtc).sort((a,b)=>(b.isStatic?1:0)-(a.isStatic?1:0)||String(a.description).localeCompare(String(b.description)));
 const B=d["/settings/referral-sources/archived"].filter(x=>!x.isLeadProvider).sort((a,b)=>String(a.description).localeCompare(String(b.description)));const tab=ST.rstab||"a";const q=(ST.rsq||"").toLowerCase();const adm=isAdm();
 const tabs=`<div class="sx-rst"><button class="${tab==="a"?"on":""}" data-act="sxrstab" data-t="a">Active <em>${A.length}</em></button><button class="${tab==="b"?"on":""}" data-act="sxrstab" data-t="b">Archived <em>${B.length}</em></button><span class="sp"></span>${tab==="b"?'<small class="mut">Archived sources stay on historical jobs and reports</small>':""}</div>`;
 const body=tab==="a"?`<table class="sx-t"><thead><tr><th>DESCRIPTION</th><th>IS PUBLIC <span title="Public sources are shown to customers on your web forms">ⓘ</span></th><th style="width:34px"></th></tr></thead><tbody>${A.map(s=>`<tr><td>${s.isStatic?`<b style="font-weight:500">${esc(s.description)}</b> <span class="sx-badge">System</span>`:`<a class="sx-name" data-act="sxrsren" data-id="${esc(s.id)}">${esc(s.description)}</a>`}</td><td>${s.isPublic?'<span style="color:#16a34a">Yes</span>':"No"}</td><td>${adm?`<button class="sx-kb" data-act="sxrskb" data-id="${esc(s.id)}">⋮</button>`:""}</td></tr>`).join("")}</tbody></table>
  ${adm?`<div class="sx-rsadd"><input id="sx_rsn" maxlength="80" onkeydown="if(event.key==='Enter')this.nextElementSibling.click()"><a class="sx-lnk" data-act="sxrsadd">⊕ Add New Referral Source</a></div>`:""}`
 :`<input class="sx-rsq" placeholder="Search archived sources..." value="${esc(ST.rsq||"")}" data-chg="sxrsq"><table class="sx-t"><thead><tr><th>DESCRIPTION</th><th>ARCHIVED ON</th><th style="width:34px"></th></tr></thead><tbody>${B.filter(s=>!q||String(s.description).toLowerCase().includes(q)).map(s=>`<tr><td>${esc(s.description)}</td><td>${s.deletedAtUtc?new Date(s.deletedAtUtc).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}):"--"}</td><td>${adm?`<button class="sx-kb" data-act="sxrskb2" data-id="${esc(s.id)}">⋮</button>`:""}</td></tr>`).join("")||'<tr><td colspan="3" class="mut">No archived sources</td></tr>'}</tbody></table>`;
 return `<div class="sx-card" style="max-width:420px"><p style="color:#ea580c;margin:0 0 10px">Don't add lead providers here. Doing so will cause the lead provider to be listed twice.</p>${tabs}${body}</div>
 <p class="mut sml" style="margin:10px 2px 0">Starting rates and monthly spend for each source are under <a class="sx-lnk" data-act="sxgo" data-r="crm-referral-source">CRM source pricing and spend</a>.</p>`};
HEAD["referral-source"]=()=>" ";
DESC["referral-source"]=" ";
const rsSave=async(d,addName)=>{await store("referral-source",d);if(addName){const o=Object.assign({},SET.sources||{});if(!o[addName]){o[addName]={rate:null,spend:0};try{await api("setting_save",{key:"sources",value:o});SET.sources=o}catch(_){}}}};
Object.assign(ACT,{
 sxrstab:el=>{ST.rstab=el.dataset.t;route()},
 sxrskb:el=>{const d=rsAll();const s=d["/settings/referral-sources"].find(x=>x.id===el.dataset.id);if(!s)return;kbMenu(el,`<button data-act="sxrspub" data-id="${esc(s.id)}">▣ ${s.isPublic?"Make Private":"Make Public"}</button>${s.isStatic?"":`<button data-act="sxrsarc" data-id="${esc(s.id)}" style="color:var(--bad)">🗄 Archive</button>`}`)},
 sxrskb2:el=>kbMenu(el,`<button data-act="sxrsres" data-id="${esc(el.dataset.id)}">↺ Restore</button>`),
 sxrspub:async el=>{if(!s5gate())return;const d=rsAll();const s=d["/settings/referral-sources"].find(x=>x.id===el.dataset.id);if(!s)return;s.isPublic=!s.isPublic;try{await rsSave(d)}catch(e){fail(e)}},
 sxrsarc:async el=>{if(!s5gate())return;const d=rsAll();const L=d["/settings/referral-sources"];const i=L.findIndex(x=>x.id===el.dataset.id);if(i<0)return;if(!confirm("Archive “"+L[i].description+"” in the CRM? Smart Moving is not changed."))return;const s=L.splice(i,1)[0];s.deletedAtUtc=new Date().toISOString();d["/settings/referral-sources/archived"].push(s);try{await rsSave(d)}catch(e){fail(e)}},
 sxrsres:async el=>{if(!s5gate())return;const d=rsAll();const L=d["/settings/referral-sources/archived"];const i=L.findIndex(x=>x.id===el.dataset.id);if(i<0)return;const s=L.splice(i,1)[0];s.deletedAtUtc=null;d["/settings/referral-sources"].push(s);try{await rsSave(d,s.description)}catch(e){fail(e)}},
 sxrsadd:async()=>{if(!s5gate())return;const n=(document.getElementById("sx_rsn").value||"").trim();if(!n)return toast("Type a name first.",true);const d=rsAll();if(d["/settings/referral-sources"].some(x=>!x.deletedAtUtc&&String(x.description).toLowerCase()===n.toLowerCase()))return toast("That source is already in the list.",true);d["/settings/referral-sources"].push({id:s5id(),isPublic:true,isStatic:false,affiliates:[],description:n,deletedAtUtc:null,affiliateCount:0,isLeadProvider:false});try{await rsSave(d,n)}catch(e){fail(e)}},
 sxrsren:el=>{if(!s5gate())return;const d=rsAll();const s=d["/settings/referral-sources"].find(x=>x.id===el.dataset.id);if(!s)return;const w=document.createElement("span");w.className="sx-ie";w.innerHTML=`<input id="sx_ie" value="${esc(s.description)}" maxlength="80" onkeydown="if(event.key==='Enter')this.nextElementSibling.click();if(event.key==='Escape')this.parentNode.querySelector('.x').click()"><button class="ok" data-act="sxrsrenok" data-id="${esc(s.id)}">✓</button><button class="x" data-act="sxlpx">✕</button>`;el.replaceWith(w);w.querySelector("input").focus()},
 sxrsrenok:async el=>{const n=document.getElementById("sx_ie").value.trim();if(!n)return toast("The name can't be empty.",true);const d=rsAll();const s=d["/settings/referral-sources"].find(x=>x.id===el.dataset.id);if(!s)return;s.description=n;try{await rsSave(d,n)}catch(e){fail(e)}}});
Object.assign(CHG,{sxrsq:el=>{ST.rsq=el.value;route()}});

/* --- Sales Scripts & Rebuttals --- */
const ssAll=()=>{const d=pdata("sales-scripts");d["/settings/sales-scripts"]=d["/settings/sales-scripts"]||[];d["/settings/rebuttals"]=d["/settings/rebuttals"]||[];d["/settings/sales-script-greetings"]=d["/settings/sales-script-greetings"]||{};return d};
const ssText=d=>{const out=[];const g=d["/settings/sales-script-greetings"]||{};if(g.incomingGreeting)out.push("# Incoming Greeting\n"+s5t(g.incomingGreeting));if(g.outboundGreeting)out.push("# Outgoing Greeting\n"+s5t(g.outboundGreeting));
 d["/settings/sales-scripts"].slice().sort((a,b)=>(a.type===b.type?0:a.type==="Incoming"?-1:1)||(a.sortOrder||0)-(b.sortOrder||0)).forEach(s=>out.push(`# ${s.type==="Incoming"?"Incoming":"Outgoing"} - ${s.name}\n${s5t(s.body)}`));
 d["/settings/rebuttals"].slice().sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0)).forEach(s=>out.push(`# Rebuttal - ${s.name}\n${s5t(s.body)}`));return out.join("\n\n")};
const ssSave=async d=>{await store("sales-scripts",d);try{const t=ssText(d);await api("setting_save",{key:"x_scripts",value:t});SET.x_scripts=t}catch(_){}};
OWN["sales-scripts"]=async r=>{const d=ssAll();const S=d["/settings/sales-scripts"].slice().sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0));const R=d["/settings/rebuttals"].slice().sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0));const adm=isAdm();const who=s=>esc((s.lastUpdatedBy||{}).displayName||"--");
 const card=(inc,title,g,gl)=>`<div class="sx-card sx-ss"><div class="sx-ch"><b>${title}</b><span class="sp"></span>${adm?`<a class="sx-lnk" data-act="sxssed" data-id="" data-t="${inc?"Incoming":"Outbound"}">⊕Add Script</a>`:""}</div><table class="sx-t"><thead><tr><th>TYPE</th><th>NAME</th><th>LAST EDITED BY</th><th>MODIFIED</th><th style="width:34px"></th></tr></thead><tbody>
  <tr><td colspan="4">${gl}</td><td>${adm?`<button class="sx-kb" data-act="sxsgkb" data-g="${g}">⋮</button>`:""}</td></tr>
  ${S.filter(s=>(s.type==="Incoming")===inc).map(s=>`<tr><td><span class="sx-g">☰</span> ${inc?"Incoming":"Outbound"}</td><td><a class="sx-name" data-act="sxssed" data-id="${esc(s.id)}">${esc(s.name)}</a></td><td>${who(s)}</td><td>${s5d(s.lastUpdatedAtUtc)}</td><td>${adm?`<button class="sx-kb" data-act="sxsskb" data-id="${esc(s.id)}" data-k="s">⋮</button>`:""}</td></tr>`).join("")}</tbody></table></div>`;
 return `${card(true,"Incoming Calls","incomingGreeting","Incoming Greeting")}${card(false,"Outgoing Calls","outboundGreeting","Outgoing Greeting")}
 <div class="sx-card sx-ss"><div class="sx-ch"><b>Rebuttals</b><span class="sp"></span>${adm?'<a class="sx-lnk" data-act="sxrbed" data-id="">⊕Add Rebuttal</a>':""}</div><table class="sx-t"><thead><tr><th>NAME</th><th>MODIFIED</th><th>AUTHOR</th><th style="width:34px"></th></tr></thead><tbody>${R.map(s=>`<tr><td><span class="sx-g">☰</span> <a class="sx-name" data-act="sxrbed" data-id="${esc(s.id)}">${esc(s.name)}</a></td><td>${s5d(s.lastUpdatedAtUtc)}</td><td>${who(s)}</td><td>${adm?`<button class="sx-kb" data-act="sxsskb" data-id="${esc(s.id)}" data-k="r">⋮</button>`:""}</td></tr>`).join("")||'<tr><td colspan="4" class="mut">No rebuttals yet</td></tr>'}</tbody></table></div>
 <p class="mut sml" style="margin:10px 2px 0">These scripts open from the Sales scripts button at the top of every page.</p>`};
HEAD["sales-scripts"]=()=>" ";
function ssPanel(id,type){const d=ssAll();const s=id?d["/settings/sales-scripts"].find(x=>x.id===id):{name:"",type:type||"Incoming",body:""};if(!s)return;
 sidePanel(id?"Update Sales Script":"Add Sales Script",`<div class="sx-grid2"><label class="sx-f">Name *<input id="sx_ss_n" value="${esc(s.name)}" placeholder="Name"></label><label class="sx-f">Type<select id="sx_ss_t"><option value="Incoming" ${s.type==="Incoming"?"selected":""}>Incoming</option><option value="Outbound" ${s.type!=="Incoming"?"selected":""}>Outbound</option></select></label></div>${s5rte("sx_ss_b",s.body)}`,
 `<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxssok" data-id="${esc(id||"")}">${id?"Update":"Create"}</button>`)}
function rbPanel(id){const d=ssAll();const s=id?d["/settings/rebuttals"].find(x=>x.id===id):{name:"",body:"",salesScriptIds:[]};if(!s)return;const ids=s.salesScriptIds||[];const S=d["/settings/sales-scripts"].slice().sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0));
 const grp=(inc,l)=>`<p class="sx-rbg">${l}</p>${S.filter(x=>(x.type==="Incoming")===inc).map(x=>`<label class="sx-rbx"><span>${esc(x.name)}</span><input type="checkbox" class="sx_rb_s" value="${esc(x.id)}" ${ids.includes(x.id)?"checked":""} onchange="var p=document.getElementById('sx_rb_c');if(p)p.textContent=document.querySelectorAll('.sx_rb_s:checked').length"></label>`).join("")}`;
 sidePanel(id?"Update Sales Rebuttal":"Add Sales Rebuttal",`<label class="sx-f" style="max-width:240px">Name *<input id="sx_rb_n" value="${esc(s.name)}" placeholder="Name"></label>
 <a class="sx-rbh" onclick="var b=document.getElementById('sx_rb_l');b.hidden=!b.hidden;this.firstChild.textContent=b.hidden?'Show Assigned Sales Scripts (':'Hide Assigned Sales Scripts ('">Hide Assigned Sales Scripts (<span id="sx_rb_c">${ids.length}</span>) ⌄</a><div id="sx_rb_l">${grp(true,"Incoming")}${grp(false,"Outbound")}</div>${s5rte("sx_rb_b",s.body)}`,
 `<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxrbok" data-id="${esc(id||"")}">${id?"Update":"Create"}</button>`)}
Object.assign(ACT,{
 sxssed:el=>{if(el.dataset.id===""&&!s5gate())return;ssPanel(el.dataset.id,el.dataset.t)},
 sxrbed:el=>{if(el.dataset.id===""&&!s5gate())return;rbPanel(el.dataset.id)},
 sxsskb:el=>{const k=el.dataset.k,id=el.dataset.id;kbMenu(el,`<button data-act="${k==="s"?"sxssed":"sxrbed"}" data-id="${esc(id)}">✎ Edit</button><button data-act="sxssdel" data-k="${k}" data-id="${esc(id)}" style="color:var(--bad)">🗑 Delete</button>`)},
 sxsgkb:el=>kbMenu(el,`<button data-act="sxsged" data-g="${el.dataset.g}">✎ Edit</button>`),
 sxsged:el=>{if(!s5gate())return;const g=el.dataset.g;const d=ssAll();sidePanel(g==="incomingGreeting"?"Incoming Greeting":"Outgoing Greeting",`<p class="mut sml" style="margin:0 0 8px">Shown at the top of every ${g==="incomingGreeting"?"incoming":"outgoing"} call script. Tags like @UserName and @CustomerFirstName are filled in.</p>${s5rte("sx_sg_b",d["/settings/sales-script-greetings"][g]||"")}`,`<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxsgok" data-g="${g}">Update</button>`)},
 sxsgok:async el=>{const d=ssAll();d["/settings/sales-script-greetings"][el.dataset.g]=s5c(document.getElementById("sx_sg_b").innerHTML);try{await ssSave(d);document.getElementById("sx_panel")?.remove()}catch(e){fail(e)}},
 sxssok:async el=>{if(!s5gate())return;const id=el.dataset.id;const n=document.getElementById("sx_ss_n").value.trim();if(!n)return toast("Name is required.",true);const d=ssAll();const L=d["/settings/sales-scripts"];let s=id&&L.find(x=>x.id===id);const t=document.getElementById("sx_ss_t").value;
  if(!s){s={id:s5id(),sortOrder:Math.max(0,...L.filter(x=>(x.type==="Incoming")===(t==="Incoming")).map(x=>x.sortOrder||0))+1};L.push(s)}Object.assign(s,{name:n,type:t,body:s5c(document.getElementById("sx_ss_b").innerHTML),lastUpdatedBy:s5me(),lastUpdatedAtUtc:new Date().toISOString()});try{await ssSave(d);document.getElementById("sx_panel")?.remove()}catch(e){fail(e)}},
 sxrbok:async el=>{if(!s5gate())return;const id=el.dataset.id;const n=document.getElementById("sx_rb_n").value.trim();if(!n)return toast("Name is required.",true);const d=ssAll();const L=d["/settings/rebuttals"];let s=id&&L.find(x=>x.id===id);
  if(!s){s={id:s5id(),sortOrder:Math.max(0,...L.map(x=>x.sortOrder||0))+1};L.push(s)}Object.assign(s,{name:n,body:s5c(document.getElementById("sx_rb_b").innerHTML),salesScriptIds:[...document.querySelectorAll(".sx_rb_s:checked")].map(x=>x.value),lastUpdatedBy:s5me(),lastUpdatedAtUtc:new Date().toISOString()});try{await ssSave(d);document.getElementById("sx_panel")?.remove()}catch(e){fail(e)}},
 sxssdel:async el=>{if(!s5gate())return;const k=el.dataset.k;const d=ssAll();const L=d[k==="s"?"/settings/sales-scripts":"/settings/rebuttals"];const i=L.findIndex(x=>x.id===el.dataset.id);if(i<0)return;if(!confirm("Delete “"+L[i].name+"” in the CRM? Smart Moving is not changed."))return;L.splice(i,1);if(k==="s")d["/settings/rebuttals"].forEach(b=>{b.salesScriptIds=(b.salesScriptIds||[]).filter(x=>x!==el.dataset.id)});try{await ssSave(d)}catch(e){fail(e)}}});

/* --- Sales Templates (the CRM's own template list, used by the job Sales tab) --- */
const stSM=()=>((pageOf("sales-templates")||{}).data||{})["/settings/sales-templates"]||[];
OWN["sales-templates"]=async r=>{const T=SET.templates||[];const sm=stSM();const by={};sm.forEach(x=>by[String(x.name).trim()+"|"+String(x.type).toLowerCase()]=x);const adm=isAdm();
 const miss=sm.filter(x=>!T.some(t=>String(t.name).trim()===String(x.name).trim()&&t.kind===String(x.type).toLowerCase()));
 const card=(kind,title)=>{const L=T.map((t,i)=>[t,i]).filter(([t])=>t.kind===kind);return `<div class="sx-card" style="margin-bottom:14px"><div class="sx-ch" style="border-bottom:1px solid var(--line,#e3e6ea);padding-bottom:12px;margin-bottom:12px"><b style="font-weight:500;font-size:15px">${title}</b><span class="sp"></span>${kind==="email"&&adm?`<button class="btn pri" data-act="sxsted" data-i="-1">Add Sales Template (${T.length}/100)</button>`:""}</div>
  <table class="sx-t"><thead><tr><th style="width:18px"></th><th style="width:24%">NAME</th><th>PREVIEW</th><th style="width:110px">CREATED ON</th><th style="width:34px"></th></tr></thead><tbody>${L.map(([t,i])=>{const s=by[String(t.name).trim()+"|"+t.kind];const pv=s5t(t.body).replace(/\s+/g," ");return `<tr><td class="sx-g">☰</td><td><a class="sx-name" data-act="sxsted" data-i="${i}" style="text-decoration:underline">${esc(t.name)}</a></td><td class="sx-pv">${esc(pv.slice(0,95))}${pv.length>95?" ...":""}</td><td>${s?s5s(s.createdAtUtc):(t.created?s5s(t.created):"--")}</td><td>${adm?`<button class="sx-kb" data-act="sxstkb" data-i="${i}">⋮</button>`:""}</td></tr>`}).join("")||'<tr><td colspan="5" class="mut">No templates yet</td></tr>'}</tbody></table></div>`};
 return `${miss.length&&adm?`<p class="sx-note">${miss.length} template${miss.length===1?" is":"s are"} in Smart Moving but not in the CRM yet. <a class="sx-lnk" data-act="sxstimp">Copy ${miss.length===1?"it":"them"} into the CRM</a></p>`:""}${card("email","Email")}${card("text","Text")}`};
HEAD["sales-templates"]=()=>" ";
const stSave=async T=>{await api("setting_save",{key:"templates",value:T});SET.templates=T;BOOT_AT=0;toast("Saved");document.getElementById("sx_panel")?.remove();route()};
function stPanel(i){const T=SET.templates||[];const t=i>=0?T[i]:{name:"",kind:"email",subject:"",body:""};const tags=typeof TAGHELP!=="undefined"?TAGHELP:"@CustomerName, @CompanyName";
 sidePanel(i>=0?"Edit Sales Template":"Add Sales Template",`<label class="sx-f">Template Name *<input id="sx_st_n" value="${esc(t.name)}" placeholder="Template Name"></label>
 <label class="sx-f">Template Type<select id="sx_st_k" onchange="document.getElementById('sx_st_sw').hidden=this.value!=='email'"><option value="email" ${t.kind==="email"?"selected":""}>Email</option><option value="text" ${t.kind==="text"?"selected":""}>Text</option></select></label>
 <label class="sx-f" id="sx_st_sw" ${t.kind==="email"?"":"hidden"}>Subject<input id="sx_st_s" value="${esc(t.subject||t.name||"")}" placeholder="Subject"></label>
 <label class="sx-f">Message<textarea id="sx_st_b" rows="14" placeholder="Type something">${esc(s5t(t.body))}</textarea><small class="sx-cap">Tags you can use: ${esc(tags)}</small></label>`,
 `<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sxstok" data-i="${i}">${i>=0?"Update":"Create"}</button>`)}
Object.assign(ACT,{
 sxsted:el=>{const i=+el.dataset.i;if(i<0){if(!s5gate())return;if((SET.templates||[]).length>=100)return toast("The limit is 100 templates.",true)}stPanel(i)},
 sxstkb:el=>kbMenu(el,`<button data-act="sxsted" data-i="${el.dataset.i}">✎ Edit</button><button data-act="sxstdup" data-i="${el.dataset.i}">⧉ Duplicate</button><button data-act="sxstdel" data-i="${el.dataset.i}" style="color:var(--bad)">🗑 Delete</button>`),
 sxstok:async el=>{if(!s5gate())return;const i=+el.dataset.i;const n=document.getElementById("sx_st_n").value.trim();if(!n)return toast("Template name is required.",true);const T=JSON.parse(JSON.stringify(SET.templates||[]));const k=document.getElementById("sx_st_k").value;
  if(T.some((t,j)=>j!==i&&t.name===n&&t.kind===k))return toast("A template with that name already exists.",true);const o=i>=0?T[i]:{created:new Date().toISOString()};Object.assign(o,{name:n,kind:k,body:document.getElementById("sx_st_b").value});if(k==="email")o.subject=document.getElementById("sx_st_s").value.trim()||n;else delete o.subject;if(i<0)T.push(o);try{await stSave(T)}catch(e){fail(e)}},
 sxstdup:async el=>{if(!s5gate())return;const T=JSON.parse(JSON.stringify(SET.templates||[]));if(T.length>=100)return toast("The limit is 100 templates.",true);const o=Object.assign({},T[+el.dataset.i]);let n=o.name+" (copy)",c=2;while(T.some(t=>t.name===n&&t.kind===o.kind))n=o.name+" (copy "+(c++)+")";o.name=n;o.created=new Date().toISOString();T.splice(+el.dataset.i+1,0,o);try{await stSave(T)}catch(e){fail(e)}},
 sxstdel:async el=>{if(!s5gate())return;const T=JSON.parse(JSON.stringify(SET.templates||[]));const t=T[+el.dataset.i];if(!t||!confirm("Delete the template “"+t.name+"” in the CRM? Smart Moving is not changed."))return;T.splice(+el.dataset.i,1);try{await stSave(T)}catch(e){fail(e)}},
 sxstimp:async()=>{if(!s5gate())return;const T=JSON.parse(JSON.stringify(SET.templates||[]));const miss=stSM().filter(x=>!T.some(t=>String(t.name).trim()===String(x.name).trim()&&t.kind===String(x.type).toLowerCase())).sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0));let n=0;for(const x of miss){if(T.length>=100)break;const o={name:x.name,kind:String(x.type).toLowerCase(),body:s5t(x.body),created:x.createdAtUtc||new Date().toISOString()};if(o.kind==="email")o.subject=x.subject||x.name;T.push(o);n++}
  if(!confirm("Copy "+n+" template"+(n===1?"":"s")+" from Smart Moving into the CRM?"))return;try{await stSave(T)}catch(e){fail(e)}}});
/* ===== Customer Portal + Smart Reputation like Smart Moving (v6) ===== */
delete WORKING["customer-portal-common"];
const s6menu=(el,html,cls)=>{document.getElementById("sx_kbm")?.remove();const m=document.createElement("div");m.id="sx_kbm";if(cls)m.className=cls;const b=el.getBoundingClientRect();
 m.style.cssText=`position:fixed;top:${Math.min(b.bottom+2,innerHeight-120)}px;left:${Math.max(8,Math.min(b.left,innerWidth-300))}px`;m.innerHTML=html;document.body.appendChild(m);setTimeout(()=>document.addEventListener("click",()=>m.remove(),{once:true}),0)};
const s6tog=(on,attrs)=>`<label class="sx-tog"><input type="checkbox" ${on?"checked":""} ${attrs}><i></i></label>`;
const s6row=(on,attrs,title,desc,extra)=>`<div class="sx6-row">${s6tog(on,attrs)}<div class="sx6-rt"><b>${title}</b>${desc?`<p>${desc}</p>`:""}${extra||""}</div></div>`;
/* quiet save: no re-render (for editors that save on blur) */
const s6quiet=async(r,v)=>{await api("setting_save",{key:ckey(r),value:v});SET[ckey(r)]=v;if(AFTER[r]){try{await AFTER[r](v)}catch(_){}}BOOT_AT=0;toast("Saved")};
/* caret memory, so a tag goes where the cursor was */
let S6R=null;document.addEventListener("selectionchange",()=>{const s=getSelection();if(s&&s.rangeCount){const n=s.anchorNode;const ed=n&&(n.nodeType===1?n:n.parentElement)?.closest?.(".sx-rtx");if(ed)S6R={id:ed.id,range:s.getRangeAt(0).cloneRange()}}});
const S6TG=["Company Tags","Customer Tags","Stop Tags","Trip Information Tags","Job Information Tags","Estimated Storage Tags","Charge Tags"];
const s6tagBar=id=>{const g=(SMS&&SMS["tags:portal"]&&SMS["tags:portal"].groups)||{};return `<div class="sx6-tags">${S6TG.filter(n=>g[n]).map(n=>`<button type="button" class="sx6-tb" data-act="sx6tags" data-ed="${id}" data-g="${esc(n)}">${esc(n)} ⌄</button>`).join("")}</div>`};
Object.assign(ACT,{
 sx6tags:el=>{const g=((SMS&&SMS["tags:portal"]&&SMS["tags:portal"].groups)||{})[el.dataset.g]||[];
  s6menu(el,`<input class="sx6-tq" placeholder="Search tags" onclick="event.stopPropagation()" oninput="var q=this.value.toLowerCase();this.parentNode.querySelectorAll('button').forEach(function(b){b.hidden=q&&b.textContent.toLowerCase().indexOf(q)<0})">${g.map(([l,t])=>`<button data-act="sx6tagins" data-ed="${el.dataset.ed}" data-t="${esc(t)}">${esc(l)}</button>`).join("")}`,"sx6-tagm")},
 sx6tagins:el=>{const ed=document.getElementById(el.dataset.ed);if(!ed)return;ed.focus();const s=getSelection();if(S6R&&S6R.id===ed.id){s.removeAllRanges();s.addRange(S6R.range)}else{const rg=document.createRange();rg.selectNodeContents(ed);rg.collapse(false);s.removeAllRanges();s.addRange(rg)}
  document.execCommand("insertText",false,el.dataset.t);S6SAVE[ed.id]&&S6SAVE[ed.id](ed)}});
const S6SAVE={};/* editor id -> save(editorEl) */
document.addEventListener("focusout",e=>{const t=e.target;if(t&&t.classList&&t.classList.contains("sx-rtx")&&S6SAVE[t.id]&&t.dataset.v!==t.innerHTML){t.dataset.v=t.innerHTML;S6SAVE[t.id](t)}});

/* --- Customer Portal: Common --- */
const CP="customer-portal-common",CPK="/settings/customer-portal/common";
const cpAll=()=>{const d=pdata(CP);d[CPK]=d[CPK]||{};if(d.thanks===undefined)d.thanks=(SET.portal&&SET.portal.thanks)||"";return d};
const CP_GENERIC=`<p><strong>CONSENT TO ELECTRONIC RECORDS AND SIGNATURES</strong></p><p>By checking the box below, you agree that we may provide your estimate, order for service, bill of lading, inventory and any other moving documents to you electronically, and that you may sign them electronically.</p><p>Your electronic signature has the same legal effect as a handwritten signature. You may ask for a paper copy of any document at no charge by contacting our office.</p><p>You may withdraw this consent at any time by contacting us before your move. To view and keep these documents you need a device with internet access and a program that can open PDF files.</p><p>Please keep a copy of all documents for your records.</p>`;
OWN[CP]=async r=>{const d=cpAll(),c=d[CPK];const adm=isAdm();
 const esa=c.requireElectronicSignatureAgreement?`<div class="sx6-ed"><div class="sx6-edh"><b>Electronic Records and Signatures Disclosure</b><span class="sp"></span>${adm?`<a class="sx-lnk" data-act="sx6cptpl">Apply Template ⌄</a>`:""}</div>${s5rte("sx6_esa",c.electronicSignatureAgreementBody||"")}<p class="mut sml" style="margin:6px 0 0">Saves when you click outside the box. Customers see this on the signing page.</p></div>`:"";
 return `<div class="sx-card"><h3 class="sx6-ct">Estimates &amp; Signatures</h3>
  ${s6row(c.estimateSignaturesEnabled,`data-chg="sx6cp" data-k="estimateSignaturesEnabled"`,"Enable estimate signing","Allow customers to sign estimates through the Customer Portal.")}
  ${s6row(c.depositsEnabled,`data-chg="sx6cp" data-k="depositsEnabled"`,"Enable customer deposits",`You can configure the deposit amount in your <a class="sx-lnk" data-act="sxgo" data-r="deposits">accounting settings</a>. The branch must also have a <a class="sx-lnk" data-act="sxgo" data-r="payment-gateways">gateway</a> configured before you can take deposits through the portal for related estimates.`)}
  ${s6row(c.requireElectronicSignatureAgreement,`data-chg="sx6cp" data-k="requireElectronicSignatureAgreement"`,"Require electronic signature agreement","When enabled, customers are required to agree to an electronic signature agreement. You can customize the Electronic Records and Signatures Disclosure once this setting is on.",esa)}
  <div class="sx6-row sx6-num"><div class="sx6-rt"><b>Minimum notice for online booking (business hours)</b><p>Customers can't sign or accept online within this many business hours of the first job's arrival window. Holidays and off-hours don't count. Leave blank to turn off.</p></div><span class="sx6-suf"><input type="number" min="0" step="1" value="${c.minimumBookingNoticeBusinessHours??""}" data-chg="sx6cpn" ${adm?"":"disabled"}><em>hrs</em></span></div>
 </div>
 <div class="sx-card"><h3 class="sx6-ct">Storage</h3>
  ${s6row(c.showInventoryItemActivityLog,`data-chg="sx6cp" data-k="showInventoryItemActivityLog"`,"Show Item-Level Activity Log","When enabled, customers can view a full activity history for each stored item in their portal, including movement, scanning, and status events. Disable this to keep operational activity internal to your team.")}
 </div>
 <div class="sx-card"><h3 class="sx6-ct">Message after signing <span class="sx-badge">CRM</span></h3><p class="mut sml" style="margin:0 0 8px">What customers see after they sign in the CRM's signing page.</p>
  <textarea class="sx6-ta" rows="2" data-chg="sx6cpth" ${adm?"":"disabled"}>${esc(d.thanks||"")}</textarea></div>`};
HEAD[CP]=()=>" ";DESC[CP]=" ";
AFTER[CP]=async v=>{const c=v[CPK]||{};const p=Object.assign({},SET.portal||{},{require_consent:!!c.requireElectronicSignatureAgreement,consent_text:s5t(c.electronicSignatureAgreementBody||""),thanks:v.thanks||""});await api("setting_save",{key:"portal",value:p});SET.portal=p};
S6SAVE.sx6_esa=async ed=>{if(!isAdm())return;const d=cpAll();d[CPK].electronicSignatureAgreementBody=s5c(ed.innerHTML);try{await s6quiet(CP,d)}catch(e){fail(e)}};
Object.assign(CHG,{
 sx6cp:async el=>{if(!s5gate()){el.checked=!el.checked;return}const d=cpAll();d[CPK][el.dataset.k]=el.checked;try{await store(CP,d)}catch(e){fail(e)}},
 sx6cpn:async el=>{if(!s5gate())return;const v=el.value.trim();if(v!==""&&!(+v>=0))return toast("Enter 0 or more hours, or leave it blank.",true);const d=cpAll();d[CPK].minimumBookingNoticeBusinessHours=v===""?null:Math.round(+v);try{await s6quiet(CP,d)}catch(e){fail(e)}},
 sx6cpth:async el=>{if(!s5gate())return;const d=cpAll();d.thanks=el.value.trim();try{await s6quiet(CP,d)}catch(e){fail(e)}}});
Object.assign(ACT,{
 sx6cptpl:el=>s6menu(el,`<button data-act="sx6cpap" data-t="g">Generic Agreement</button><button data-act="sx6cpap" data-t="c">California</button>`),
 sx6cpap:async el=>{if(!s5gate())return;const sm=((pageOf(CP)||{}).data||{})[CPK]||{};const body=el.dataset.t==="c"?(sm.electronicSignatureAgreementBody||""):CP_GENERIC;
  if(!confirm("Replace the disclosure text with the "+(el.dataset.t==="c"?"California":"Generic Agreement")+" template?"))return;const d=cpAll();d[CPK].electronicSignatureAgreementBody=body;try{await store(CP,d)}catch(e){fail(e)}}});

/* --- Customer Portal: Online Estimates (one page per pricing type) --- */
const CT="customer-portal-types",CTK="/settings/customer-portal-types";
const CT_ATT={"b36a200e":[0,1],"35e70245":[0,1],"14fd61e6":[0],"294d7475":[0,1],"84b20ec3":[2,0],"2b356392":[2,0]};
const CT_URL=["https://smfilestore.blob.core.windows.net/docs/understanding-valuation-and-insurance.pdf","https://docs.cpuc.ca.gov/word_pdf/REPORT/23025.pdf","https://smfilestore.blob.core.windows.net/common-documents/RightsandResponsibilitiesBooklet_2022Update.pdf"];
const ctAll=()=>{const d=pdata(CT);d[CTK]=d[CTK]||[];const names=(SMS&&SMS["tags:portal"]&&SMS["tags:portal"].attachments)||{};
 d[CTK].forEach(t=>{if(!t.crmAttachments)t.crmAttachments=(CT_ATT[String(t.id).slice(0,8)]||[]).map(i=>({name:names[CT_URL[i]]||CT_URL[i].split("/").pop(),url:CT_URL[i]}));t.customerPortalValuationSettings=t.customerPortalValuationSettings||{}});return d};
const ctFind=(d,id)=>d[CTK].find(t=>t.id===id);
const PD={HourlyRate:"Hourly Rate",EstimatedPrice:"Estimated Price",PriceRange:"Price Range",HourlyRange:"Hourly Range"};
const ctSave=async(d,t,quiet)=>{t.lastEditedAtUtc=new Date().toISOString();t.lastEditedByUser=s5me();return quiet?s6quiet(CT,d):store(CT,d)};
OWN[CT]=async r=>{const d=ctAll();if(ST.cpt){const t=ctFind(d,ST.cpt);if(t)return ctDetail(t)}ST.cpt=null;
 const L=d[CTK];const loc=L.filter(t=>!(t.appliesToOpportunityTypes||[]).includes("Interstate")),ist=L.filter(t=>(t.appliesToOpportunityTypes||[]).includes("Interstate"));
 const row=(t,pre)=>`<a class="sx6-ctr" data-act="sx6ct" data-id="${esc(t.id)}"><span>${esc(String(t.name).replace(pre,"").trim())}</span><small class="mut">${t.lastEditedByUser?`Last edited by ${esc(t.lastEditedByUser.displayName||"")} ${s5s(t.lastEditedAtUtc).replace(/\/(\d{2})(\d{2})$/,"/$2")}`:""}</small><i>›</i></a>`;
 return `<div class="sx6-two"><div class="sx-card"><h3 class="sx6-ct">Local/Intrastate</h3>${loc.map(t=>row(t,/^Local\/Intrastate/)).join("")}</div><div class="sx-card"><h3 class="sx6-ct">Interstate</h3>${ist.map(t=>row(t,/^Interstate/)).join("")}</div></div>`};
HEAD[CT]=()=>ST.cpt?false:" ";DESC[CT]="Configure your online estimate for each pricing type";
function ctDetail(t){const adm=isAdm();const hourly=(t.appliesToPricingTypes||[]).length===1&&t.appliesToPricingTypes[0]==="Hourly";const v=t.customerPortalValuationSettings;
 const sh=(label,k,inv)=>{const on=inv?!t[k]:!!t[k];return `<div class="sx6-sh"><span>${label}</span><label><input type="radio" name="sx6_${k}" ${on?"checked":""} data-chg="sx6ctr" data-k="${k}" data-v="${inv?"0":"1"}" ${adm?"":"disabled"}> Show</label><label><input type="radio" name="sx6_${k}" ${on?"":"checked"} data-chg="sx6ctr" data-k="${k}" data-v="${inv?"1":"0"}" ${adm?"":"disabled"}> Hide</label></div>`};
 const vt=(((pageOf("tariff-valuation-templates")||{}).data||{})["/settings/tariffs/valuation-templates"])||[];const en=v.enabledValuationTemplates||[];
 const val=v.allowCustomerToAddValuation?`<div class="sx6-sub"><p class="sx6-l">Valuation options customers can pick</p>${vt.map(x=>`<label class="sx6-ck"><input type="checkbox" ${en.includes(x.id)?"checked":""} data-chg="sx6ctvt" data-vid="${esc(x.id)}" ${adm?"":"disabled"}> ${esc(String(x.name).trim())}</label>`).join("")||'<p class="mut sml">No valuation templates yet.</p>'}
  ${s6row(v.showRecommendedTemplate,`data-chg="sx6ctv" data-k="showRecommendedTemplate"`,"Show a recommended option","",v.showRecommendedTemplate?`<select class="sx6-sel" data-chg="sx6ctrec" ${adm?"":"disabled"}><option value="">Pick the recommended option</option>${vt.filter(x=>en.includes(x.id)).map(x=>`<option value="${esc(x.id)}" ${v.recommendedTemplateId===x.id?"selected":""}>${esc(String(x.name).trim())}</option>`).join("")}</select>`:"")}
  ${s6row(v.requireValuationSelection,`data-chg="sx6ctv" data-k="requireValuationSelection"`,"Require a valuation choice before signing","")}
  ${s6row(v.enableValuationReminder,`data-chg="sx6ctv" data-k="enableValuationReminder"`,"Remind customers to choose valuation","")}</div>`:"";
 const att=t.crmAttachments||[];
 return `<div class="sx6-dh"><a class="sx6-back" data-act="sx6ctback">‹</a><h2 class="sx-h">${esc(t.name)}</h2></div>
 <div class="sx-card"><h3 class="sx6-ct">General Settings</h3>
  <div class="sx6-sh"><span>Pricing display</span><a class="sx-lnk" data-act="sx6ctpd" ${adm?"":'style="pointer-events:none"'}>${esc(PD[t.pricingDisplay]||t.pricingDisplay||"Estimated Price")} ⌄</a></div>
  ${sh("Truck and crew count","showCrewAndTruckInfo")}${sh("Job contracts and addendums","showJobDocuments")}${sh("Sales person contact info","hideSalesPersonContactInfo",1)}${sh("Dates for unbooked jobs","hideDatesOnUnbookedJobs",1)}${sh("Inventory information","showInventoryCard")}</div>
 <div class="sx-card"><h3 class="sx6-ct">Charges Table</h3>
  ${sh(hourly?"Hourly rate:":"Distance rate details:","showLaborRateInCharges")}${t.pricingDisplay==="HourlyRate"?sh("Price for minimum hours:","showPriceForMinimum"):""}${t.pricingDisplay==="HourlyRange"?sh("Hourly price range:","showHourlyPriceRange"):""}${sh("Payments","showPayments")}${sh("Line-item subtotals","showLineItemSubtotals")}</div>
 <div class="sx-card"><h3 class="sx6-ct">Upsell Valuation</h3>${s6row(v.allowCustomerToAddValuation,`data-chg="sx6ctv" data-k="allowCustomerToAddValuation"`,"Allow customers to add valuation to their estimate","Customers will be able to view, modify, and configure the valuation added to their job. Charges will automatically be updated based on the valuation selected.",val)}</div>
 <div class="sx-card"><div class="sx6-edh"><h3 class="sx6-ct" style="margin:0">Attachments</h3><span class="sp"></span>${adm?`<a class="sx-lnk" data-act="sx6atmenu">⊕ Add Attachment</a>`:""}</div>
  <table class="sx-t"><thead><tr><th style="width:24px"></th><th>NAME</th><th>URL</th><th style="width:34px"></th></tr></thead><tbody>${att.map((a,i)=>`<tr draggable="${adm}" data-i="${i}" class="sx6-drag"><td class="mut" style="cursor:grab">⠿</td><td>${esc(a.name)}</td><td><a href="${esc(a.url)}" target="_blank" rel="noopener" class="sx-lnk sx6-url">${esc(a.url)}</a></td><td>${adm?`<button class="sx-kb" data-act="sx6atkb" data-i="${i}">⋮</button>`:""}</td></tr>`).join("")||'<tr><td colspan="4" class="mut">No attachments</td></tr>'}</tbody></table></div>
 <div class="sx-card"><h3 class="sx6-ct">Header Notes</h3>${s6tagBar("sx6_hn")}${s5rte("sx6_hn",t.headerNotes||"")}</div>
 <div class="sx-card"><h3 class="sx6-ct">Footer Notes</h3>${s6tagBar("sx6_fn")}${s5rte("sx6_fn",t.footerNotes||"")}<p class="mut sml" style="margin:8px 0 0">Changes save on their own when you click outside a box.</p></div>`}
const ctEd=f=>async ed=>{if(!isAdm()||!ST.cpt)return;const d=ctAll();const t=ctFind(d,ST.cpt);if(!t)return;t[f]=s5c(ed.innerHTML);try{await ctSave(d,t,true)}catch(e){fail(e)}};
S6SAVE.sx6_hn=ctEd("headerNotes");S6SAVE.sx6_fn=ctEd("footerNotes");
const ctMut=async fn=>{if(!s5gate())return false;const d=ctAll();const t=ctFind(d,ST.cpt);if(!t)return false;fn(t);try{await ctSave(d,t)}catch(e){fail(e)}return true};
Object.assign(CHG,{
 sx6ctr:el=>ctMut(t=>t[el.dataset.k]=el.dataset.v==="1"),
 sx6ctv:async el=>{if(!await ctMut(t=>t.customerPortalValuationSettings[el.dataset.k]=el.checked))el.checked=!el.checked},
 sx6ctvt:el=>ctMut(t=>{const v=t.customerPortalValuationSettings;const s=new Set(v.enabledValuationTemplates||[]);el.checked?s.add(el.dataset.vid):s.delete(el.dataset.vid);v.enabledValuationTemplates=[...s];if(v.recommendedTemplateId&&!s.has(v.recommendedTemplateId))v.recommendedTemplateId=null}),
 sx6ctrec:el=>ctMut(t=>t.customerPortalValuationSettings.recommendedTemplateId=el.value||null)});
Object.assign(ACT,{
 sx6ct:el=>{ST.cpt=el.dataset.id;route()},
 sx6ctback:()=>{ST.cpt=null;route()},
 sx6ctpd:el=>s6menu(el,Object.entries(PD).map(([k,l])=>`<button data-act="sx6ctpds" data-v="${k}">${l}</button>`).join("")),
 sx6ctpds:el=>ctMut(t=>t.pricingDisplay=el.dataset.v),
 sx6atmenu:el=>s6menu(el,`<button data-act="sx6atadd" data-m="url">Via Url</button><button data-act="sx6atadd" data-m="up">Via Upload</button>`),
 sx6atadd:el=>{const up=el.dataset.m==="up";sidePanel("Add Attachment",`<label class="sx-f">Name *<input id="sx6_atn" placeholder="Name"></label>${up?`<label class="sx-f">File *<input id="sx6_atf" type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"></label><p class="mut sml">The file is stored with your CRM files and linked here.</p>`:`<label class="sx-f">URL *<input id="sx6_atu" placeholder="Download Url"></label>`}`,`<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sx6atok" data-m="${up?"up":"url"}" data-i="-1">Add</button>`)},
 sx6atok:async el=>{const i=+el.dataset.i;const n=(document.getElementById("sx6_atn")||{}).value?.trim();if(!n)return toast("Enter a name.",true);let u="";
  if(el.dataset.m==="up"){const f=document.getElementById("sx6_atf").files[0];if(!f)return toast("Pick a file.",true);try{u=await s6upload(f)}catch(e){return toast("Upload failed: "+(e.message||e),true)}}
  else{u=document.getElementById("sx6_atu").value.trim();if(!/^https?:\/\/\S+$/i.test(u))return toast("Enter a full web address that starts with https://",true)}
  document.getElementById("sx_panel")?.remove();await ctMut(t=>{t.crmAttachments=t.crmAttachments||[];if(i>=0)t.crmAttachments[i]={name:n,url:u};else t.crmAttachments.push({name:n,url:u})})},
 sx6atkb:el=>kbMenu(el,`<button data-act="sx6ated" data-i="${el.dataset.i}">Edit</button><button data-act="sx6atdel" data-i="${el.dataset.i}" style="color:var(--bad)">Delete</button>`),
 sx6ated:el=>{const d=ctAll();const t=ctFind(d,ST.cpt);const a=(t.crmAttachments||[])[+el.dataset.i];if(!a)return;sidePanel("Edit Attachment",`<label class="sx-f">Name *<input id="sx6_atn" value="${esc(a.name)}"></label><label class="sx-f">URL *<input id="sx6_atu" value="${esc(a.url)}"></label>`,`<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sx6atok" data-m="url" data-i="${el.dataset.i}">Save</button>`)},
 sx6atdel:el=>{if(!confirm("Remove this attachment from the online estimate?"))return;ctMut(t=>t.crmAttachments.splice(+el.dataset.i,1))}});
const s6upload=async f=>{if(f.size>15e6)throw new Error("file is over 15 MB");const path="portal-attachments/"+Date.now()+"-"+f.name.replace(/[^\w.\-]+/g,"_");
 const h={apikey:CFG.key,Authorization:"Bearer "+((typeof SESS!=="undefined"&&SESS&&SESS.access_token)||CFG.key)};
 const res=await fetch(CFG.url+"/storage/v1/object/crm-files/"+path,{method:"POST",headers:Object.assign({"Content-Type":f.type||"application/octet-stream"},h),body:f});if(!res.ok)throw new Error(await res.text());
 const sg=await fetch(CFG.url+"/storage/v1/object/sign/crm-files/"+path,{method:"POST",headers:Object.assign({"Content-Type":"application/json"},h),body:JSON.stringify({expiresIn:315360000})});const j=await sg.json();if(!j.signedURL)throw new Error("could not make a link");return CFG.url+"/storage/v1"+j.signedURL};
/* drag to reorder attachments */
document.addEventListener("dragstart",e=>{const tr=e.target.closest&&e.target.closest("tr.sx6-drag");if(tr)e.dataTransfer.setData("text/sx6",tr.dataset.i)});
document.addEventListener("dragover",e=>{if(e.target.closest&&e.target.closest("tr.sx6-drag"))e.preventDefault()});
document.addEventListener("drop",e=>{const tr=e.target.closest&&e.target.closest("tr.sx6-drag");if(!tr)return;const from=+e.dataTransfer.getData("text/sx6"),to=+tr.dataset.i;if(isNaN(from)||from===to)return;e.preventDefault();ctMut(t=>{const a=t.crmAttachments;a.splice(to,0,a.splice(from,1)[0])})});
const _sxgo6=ACT.sxgo;ACT.sxgo=el=>{ST.cpt=null;ST.msm=null;return _sxgo6(el)};

/* --- Smart Reputation: Crew Review Bonuses --- */
const CB="smart-reputation-settings/crew-review-bonuses",CBK="/settings/marketing/crew-bonus";
const cbAll=()=>{const d=pdata(CB);d[CBK]=d[CBK]||{amount:null,sources:[],isEnabled:false};return d};
OWN[CB]=async r=>{const c=cbAll()[CBK];const adm=isAdm();
 return `<div class="sx-card" style="max-width:640px"><div class="sx6-edh"><h3 class="sx6-ct" style="margin:0">Crew Bonuses</h3><span class="sp"></span>${s6tog(c.isEnabled,`data-chg="sx6cb" data-k="isEnabled" ${adm?"":"disabled"}`)}</div>
  <p class="sml" style="margin:8px 0 14px">Use this page to configure whether you let crew members receive a bonus every time they receive a 5-star review. You will be able to view this information from the Crew Scoreboard, as well as the Payroll reports.</p>
  ${c.isEnabled?`<p class="sx6-l">Bonus Configuration</p><div class="sx-grid2"><label class="sx-f">Amount *<span class="sx6-pre"><em>$</em><input type="number" min="0" step="0.01" value="${c.amount??""}" data-chg="sx6cba" ${adm?"":"disabled"}></span></label>
  <label class="sx-f">Review Sources *<span class="sx6-ms">${["SmartMoving-only"].map(s=>`<label class="sx6-ck"><input type="checkbox" ${(c.sources||[]).includes(s)?"checked":""} data-chg="sx6cbs" data-s="${s}" ${adm?"":"disabled"}> ${s}</label>`).join("")}</span></label></div>`:""}</div>`};
HEAD[CB]=()=>" ";DESC[CB]=" ";
Object.assign(CHG,{
 sx6cb:async el=>{if(!s5gate()){el.checked=!el.checked;return}const d=cbAll();d[CBK].isEnabled=el.checked;try{await store(CB,d)}catch(e){fail(e)}},
 sx6cba:async el=>{if(!s5gate())return;const v=el.value.trim();if(!(+v>=0)||v==="")return toast("Enter a bonus amount of 0 or more.",true);const d=cbAll();d[CBK].amount=+(+v).toFixed(2);try{await s6quiet(CB,d)}catch(e){fail(e)}},
 sx6cbs:async el=>{if(!s5gate()){el.checked=!el.checked;return}const d=cbAll();const s=new Set(d[CBK].sources||[]);el.checked?s.add(el.dataset.s):s.delete(el.dataset.s);if(!s.size){el.checked=true;return toast("Pick at least one review source.",true)}d[CBK].sources=[...s];try{await s6quiet(CB,d)}catch(e){fail(e)}}});

/* --- Smart Reputation: Marketing Spend (Smart Moving's months + CRM edits) --- */
const MS="smart-reputation/marketing-spend";
const MON=["January","February","March","April","May","June","July","August","September","October","November","December"];
const msSources=()=>{const d=((pageOf(MS)||{}).data||{});const k=Object.keys(d).find(x=>/^\/marketing\/marketing-spend\//.test(x));const map={};(d[k]||[]).forEach(s=>map[s.referralSourceId]=s.referralSourceDescription);
 const all=((pageOf("referral-source")||{}).data||{})["/settings/referral-sources"]||[];all.forEach(s=>{if(!map[s.id]&&!s.deletedAtUtc&&!s.isLeadProvider)map[s.id]=s.description});
 ((edited("referral-source")||{})["/settings/referral-sources"]||[]).forEach(s=>{if(!map[s.id]&&!s.deletedAtUtc&&!s.isLeadProvider)map[s.id]=s.description});return map};
const msMonth=ym=>{const sm=((SMS&&SMS.mspend&&SMS.mspend.months)||{})[ym]||[];const ed=((edited(MS)||{}).months||{})[ym]||{};const names=msSources();const out={};
 Object.entries(names).forEach(([id,n])=>out[id]={id,name:n,cpl:null,cpm:null});sm.forEach(x=>{out[x.id]=Object.assign(out[x.id]||{id:x.id,name:x.name},{cpl:x.cpl??null,cpm:x.cpm??null})});
 Object.entries(ed).forEach(([id,v])=>{out[id]=Object.assign(out[id]||{id,name:names[id]||v.name||id},{cpl:v.cpl??null,cpm:v.cpm??null})});return Object.values(out)};
OWN[MS]=async r=>{const now=new Date();const y=(ST.msm&&ST.msm.y)||now.getFullYear(),m=(ST.msm&&ST.msm.m)||now.getMonth()+1;const ym=y+"-"+String(m).padStart(2,"0");
 const sort=(ST.msm&&ST.msm.s)||"name",dir=(ST.msm&&ST.msm.d)||1;const rows=msMonth(ym).sort((a,b)=>{const va=a[sort],vb=b[sort];if(sort==="name")return dir*String(va).localeCompare(String(vb));return dir*((va??-1)-(vb??-1))});
 const years=[];for(let i=2023;i<=now.getFullYear()+1;i++)years.push(i);const adm=isAdm();
 const cell=(x,f)=>{const v=x[f];const lbl=v!=null?s5m(v):(f==="cpl"?"Set cost per lead":"Set cost per month");return adm?`<a class="sx-lnk ${v==null?"sx6-unset":""}" data-act="sx6msed" data-id="${esc(x.id)}" data-f="${f}">${lbl}</a>`:(v!=null?s5m(v):"--")};
 const th=(f,l,tip)=>`<th><a class="sx6-sort" data-act="sx6mss" data-s="${f}">${l}${tip?` <span title="${tip}">ⓘ</span>`:""}${sort===f?(dir>0?" ▲":" ▼"):""}</a></th>`;
 const tot=rows.reduce((s,x)=>s+(+x.cpm||0),0);
 return `<div class="sx6-msh"><a class="sx-lnk" data-act="sx6msmon">${MON[m-1]} ⌄</a><a class="sx-lnk" data-act="sx6msyr" data-y="${years.join(",")}">${y} ⌄</a><span class="sp"></span><span class="mut sml">Total cost per month: <b>${s5m(tot)}</b></span></div>
 <div class="sx-card"><table class="sx-t"><thead><tr>${th("name","REFERRAL SOURCE")}${th("cpl","COST PER LEAD","The amount you pay for each lead from this source")}${th("cpm","COST PER MONTH","A flat amount you pay this source each month")}</tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.name)}</td><td>${cell(x,"cpl")}</td><td>${cell(x,"cpm")}</td></tr>`).join("")||'<tr><td colspan="3" class="mut">No referral sources</td></tr>'}</tbody></table></div>
 <p class="mut sml" style="margin:10px 2px 0">Months up to the copy date come from Smart Moving. Cost per month for the current month also updates the CRM's monthly spend used by the marketing reports.</p>`};
HEAD[MS]=()=>" ";DESC[MS]="Track what you pay each referral source, by month";
Object.assign(ACT,{
 sx6mss:el=>{const s=el.dataset.s;const o=ST.msm||{};ST.msm=Object.assign({},o,{s,d:o.s===s?-(o.d||1):1});route()},
 sx6msmon:el=>s6menu(el,MON.map((n,i)=>`<button data-act="sx6msset" data-m="${i+1}">${n}</button>`).join("")),
 sx6msyr:el=>s6menu(el,el.dataset.y.split(",").map(y=>`<button data-act="sx6msset" data-y="${y}">${y}</button>`).join("")),
 sx6msset:el=>{const n=new Date();const o=Object.assign({y:n.getFullYear(),m:n.getMonth()+1},ST.msm||{});if(el.dataset.m)o.m=+el.dataset.m;if(el.dataset.y)o.y=+el.dataset.y;ST.msm=o;route()},
 sx6msed:el=>{if(!s5gate())return;const id=el.dataset.id,f=el.dataset.f;const n=new Date();const o=ST.msm||{};const ym=(o.y||n.getFullYear())+"-"+String(o.m||n.getMonth()+1).padStart(2,"0");const x=msMonth(ym).find(z=>z.id===id)||{};
  const s=document.createElement("span");s.className="sx-ie";s.innerHTML=`<input id="sx_ie" type="number" step="0.01" min="0" value="${x[f]??""}" onkeydown="if(event.key==='Enter')this.nextElementSibling.click();if(event.key==='Escape')this.parentNode.querySelector('.x').click()"><button class="ok" data-act="sx6msok" data-id="${esc(id)}" data-f="${f}" data-ym="${ym}">✓</button><button class="x" data-act="sxlpx">✕</button>`;el.replaceWith(s);s.querySelector("input").focus()},
 sx6msok:async el=>{const raw=document.getElementById("sx_ie").value.trim();if(raw!==""&&!(+raw>=0))return toast("Enter 0 or more, or leave it blank.",true);const {id,f,ym}=el.dataset;
  const e=JSON.parse(JSON.stringify(edited(MS)||{months:{}}));e.months=e.months||{};const mo=e.months[ym]=e.months[ym]||{};const x=msMonth(ym).find(z=>z.id===id)||{};mo[id]=Object.assign({name:x.name,cpl:x.cpl??null,cpm:x.cpm??null},mo[id]||{});mo[id][f]=raw===""?null:+(+raw).toFixed(2);
  try{await store(MS,e)}catch(err){return fail(err)}
  const n=new Date();if(f==="cpm"&&ym===n.getFullYear()+"-"+String(n.getMonth()+1).padStart(2,"0")&&x.name){const o=Object.assign({},SET.sources||{});o[x.name]=Object.assign({rate:null},o[x.name]||{},{spend:mo[id].cpm||0});try{await api("setting_save",{key:"sources",value:o});SET.sources=o}catch(_){}}}});
/* for reports: spend per source name between two dates (cost per month prorated by days) */
window.crmMarketingSpend=(from,to)=>{const a=new Date(from),b=new Date(to);const out={};if(isNaN(a)||isNaN(b))return out;
 for(let d=new Date(a.getFullYear(),a.getMonth(),1);d<=b;d=new Date(d.getFullYear(),d.getMonth()+1,1)){const ym=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");const dim=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
  const s=Math.max(a,d),e=Math.min(b,new Date(d.getFullYear(),d.getMonth(),dim));const days=Math.max(0,Math.round((e-s)/864e5)+1);
  msMonth(ym).forEach(x=>{const o=out[x.name]=out[x.name]||{monthly:0,cpl:null};o.monthly+=(+x.cpm||0)*days/dim;if(x.cpl!=null)o.cpl=x.cpl})}
 Object.values(out).forEach(o=>o.monthly=Math.round(o.monthly*100)/100);return out};

/* --- Smart Reputation: Review Settings --- */
const RV="smart-reputation/review-settings",RVR="/settings/subpar-review-reasons",RVS="/settings/marketing/review-screening",RVN="/settings/marketing/review-notification";
const STARF=["isOneStarRatingEnabled","isTwoStarsRatingEnabled","isThreeStarsRatingEnabled","isFourStarsRatingEnabled","isFiveStarsRatingEnabled"];
const rvAll=()=>{const d=pdata(RV);d[RVR]=d[RVR]||[];d[RVS]=d[RVS]||{isReviewScreeningEnabled:false};d[RVN]=d[RVN]||[];return d};
OWN[RV]=async r=>{const d=rvAll(),s=d[RVS];const adm=isAdm();const N=d[RVN];
 const scr=s.isReviewScreeningEnabled?`<div class="sx6-sub"><p class="sx6-l">Trigger for ratings up to: <span title="Customers who rate at or below this value will see the private feedback form, not a public review prompt.">ⓘ</span></p>
  <div class="sx6-stars"><span class="mut sml">Screen ratings up to:</span>${STARF.map((f,i)=>`<button class="sx6-star ${s[f]?"on":""}" data-act="sx6rvst" data-n="${i+1}" ${adm?"":"disabled"}>${i+1}★</button>`).join("")}</div>
  <p class="sx6-l" style="margin-top:16px">Subpar Review Reasons</p><p class="mut sml" style="margin:0 0 8px">Customers who are screened will be asked to pick a reason. You can customize these options.</p>
  <div class="sx6-chips">${d[RVR].map(x=>`<span class="sx6-chip"><a data-act="sx6rved" data-id="${esc(x.id)}">${esc(x.description)}</a>${adm?`<button data-act="sx6rvdel" data-id="${esc(x.id)}" title="Remove">✕</button>`:""}</span>`).join("")}<span class="sx6-chip sx6-fixed">Other</span>${adm?`<a class="sx-lnk" data-act="sx6rved" data-id="">+ Add Reason</a>`:""}</div></div>`:"";
 return `<div class="sx-card"><div class="sx6-edh"><h3 class="sx6-ct" style="margin:0">Review Screening</h3><span class="sp"></span>${s6tog(s.isReviewScreeningEnabled,`data-chg="sx6rvon" ${adm?"":"disabled"}`)}</div>
  <p class="sml" style="margin:8px 0 2px">When enabled, low-rated internal reviews are captured privately instead of being sent to a public review site.</p>
  <p class="mut sml" style="margin:0 0 6px">Intercept low-rated reviews before they reach Google or Facebook. Set your threshold, capture private feedback, and route happy customers to leave a public review. <a class="sx-lnk" data-act="sx6rvhow">How does screening work?</a></p>${scr}</div>
 <div class="sx-card"><div class="sx6-edh"><div><h3 class="sx6-ct" style="margin:0">Review Notifications</h3><p class="mut sml" style="margin:2px 0 0">Get notified when reviews meet certain conditions.</p></div><span class="sp"></span>${adm?`<button class="btn pri" data-act="sx6rvn" data-i="-1">Create Notification</button>`:""}</div>
  <p class="mut sml" style="margin:10px 0 6px">${N.length} notification setting${N.length===1?"":"s"}</p>
  <table class="sx-t"><thead><tr><th>NOTIFICATION</th><th>LAST UPDATED</th><th>TRIGGERED</th><th style="width:34px"></th></tr></thead><tbody>${N.map((n,i)=>`<tr><td><a class="sx-name" data-act="sx6rvn" data-i="${i}">${esc(n.name)}</a><br><small class="mut">${(n.stars||[]).sort().reverse().map(x=>x+"★").join(" ")} · ${esc(n.reviewType||"SmartMoving Only")}</small></td><td>${s5s(n.updatedAtUtc)}</td><td>${n.triggered||0}</td><td>${adm?`<button class="sx-kb" data-act="sx6rvnkb" data-i="${i}">⋮</button>`:""}</td></tr>`).join("")||'<tr><td colspan="4" class="mut" style="text-align:center;padding:18px">No notifications created yet.</td></tr>'}</tbody></table></div>`};
HEAD[RV]=()=>" ";DESC[RV]="Configure reminders, screening, notifications, and more.";
const rvSave=async(d,quiet)=>quiet?s6quiet(RV,d):store(RV,d);
Object.assign(CHG,{sx6rvon:async el=>{if(!s5gate()){el.checked=!el.checked;return}const d=rvAll();d[RVS].isReviewScreeningEnabled=el.checked;try{await rvSave(d)}catch(e){fail(e)}}});
Object.assign(ACT,{
 sx6rvst:async el=>{if(!s5gate())return;const n=+el.dataset.n;const d=rvAll();STARF.forEach((f,i)=>d[RVS][f]=i<n);try{await rvSave(d)}catch(e){fail(e)}},
 sx6rved:el=>{if(!s5gate())return;const id=el.dataset.id;const x=rvAll()[RVR].find(z=>z.id===id)||{description:""};
  sidePanel("Subpar Review Reasons Settings",`<label class="sx-f">Description *<input id="sx6_rvd" maxlength="80" value="${esc(x.description)}" placeholder="Description"></label>`,`<button class="btn" data-act="sxclose">Cancel</button>${id?`<button class="btn pri" data-act="sx6rvok" data-id="${esc(id)}">Save</button>`:`<button class="btn pri" data-act="sx6rvok" data-id="">Create</button><button class="btn" data-act="sx6rvok" data-id="" data-more="1">Create and Add Another</button>`}`);setTimeout(()=>document.getElementById("sx6_rvd")?.focus(),0)},
 sx6rvok:async el=>{const v=document.getElementById("sx6_rvd").value.trim();if(!v)return toast("Enter a description.",true);const d=rvAll();const L=d[RVR];if(L.some(z=>z.description.toLowerCase()===v.toLowerCase()&&z.id!==el.dataset.id)||v.toLowerCase()==="other")return toast("That reason is already on the list.",true);
  if(el.dataset.id){const x=L.find(z=>z.id===el.dataset.id);if(x)x.description=v}else L.push({id:s5id(),description:v});
  try{await rvSave(d,!!el.dataset.more)}catch(e){return fail(e)}if(el.dataset.more){const i=document.getElementById("sx6_rvd");i.value="";i.focus()}else document.getElementById("sx_panel")?.remove()},
 sx6rvdel:async el=>{if(!s5gate())return;const d=rvAll();const x=d[RVR].find(z=>z.id===el.dataset.id);if(!x||!confirm(`Remove "${x.description}" from the reasons list?`))return;d[RVR]=d[RVR].filter(z=>z!==x);try{await rvSave(d)}catch(e){fail(e)}},
 sx6rvhow:()=>modal(`<div class="sx6-how"><h2>How Review Screening Works</h2>
  <ol><li><b>A review request goes out after the move.</b> The customer opens the review page and picks a star rating.</li>
  <li><b>Is the rating at or below your threshold?</b>
   <div class="sx6-flow"><div><em class="no">Yes</em><p>The customer sees a private <b>"What went wrong?"</b> form and picks a reason.</p><p>A Customer Service ticket is created so your team can follow up.</p><p>The customer sees a <b>"Thank you for your feedback"</b> page.</p></div>
   <div><em class="yes">No</em><p>The customer sees a <b>"Let Others Know"</b> page with your public review links.</p><p>A follow-up email encourages them to post on Google.</p><p>Public links come from <a class="sx-lnk" data-act="sxgo" data-r="social-media" onclick="document.getElementById('modal').classList.remove('open')">Company Settings — Social Media</a>.</p></div></div></li></ol>
  <p class="mut sml">Screening applies only to internal reviews collected through review request emails. Reviews customers leave directly on Google or Facebook aren't screened.</p>
  <div style="text-align:right;margin-top:12px"><button class="btn pri" data-act="closemodal">Got it</button></div></div>`,true),
 sx6rvn:el=>{if(!s5gate())return;const i=+el.dataset.i;const n=rvAll()[RVN][i]||{name:"",list:"",reviewType:"SmartMoving Only",stars:[]};
  sidePanel(i>=0?"Edit Notification":"Create Notification",`<label class="sx-f">Notification Name *<input id="sx6_nn" value="${esc(n.name)}" placeholder="Notification Name"></label>
  <label class="sx-f">Notification List <span title="Email addresses of the people to tell, separated by commas">ⓘ</span><input id="sx6_nl" value="${esc(n.list||"")}" placeholder="name@company.com, name2@company.com"></label>
  <label class="sx-f">Review Type<select id="sx6_nt"><option>SmartMoving Only</option></select></label>
  <div class="sx-f">Review Stars *<div class="sx6-starck">${[5,4,3,2,1].map(s=>`<label class="sx6-ck"><input type="checkbox" value="${s}" ${(n.stars||[]).includes(s)?"checked":""}> ${"★".repeat(s)}</label>`).join("")}</div></div>
  <p class="mut sml">Notifications are saved here. Nothing is emailed while Smart Moving is still in use.</p>`,`<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="sx6rvnok" data-i="${i}">Save</button>`)},
 sx6rvnok:async el=>{const i=+el.dataset.i;const name=document.getElementById("sx6_nn").value.trim();const list=document.getElementById("sx6_nl").value.trim();const stars=[...document.querySelectorAll(".sx6-starck input:checked")].map(x=>+x.value);
  if(!name)return toast("Enter a notification name.",true);if(!stars.length)return toast("Pick at least one star rating.",true);if(list&&list.split(",").some(x=>!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.trim())))return toast("Check the email addresses in the notification list.",true);
  const d=rvAll();const o={id:(d[RVN][i]||{}).id||s5id(),name,list,reviewType:document.getElementById("sx6_nt").value,stars,updatedAtUtc:new Date().toISOString(),triggered:(d[RVN][i]||{}).triggered||0};if(i>=0)d[RVN][i]=o;else d[RVN].push(o);
  document.getElementById("sx_panel")?.remove();try{await rvSave(d)}catch(e){fail(e)}},
 sx6rvnkb:el=>kbMenu(el,`<button data-act="sx6rvn" data-i="${el.dataset.i}">Edit</button><button data-act="sx6rvndel" data-i="${el.dataset.i}" style="color:var(--bad)">Delete</button>`),
 sx6rvndel:async el=>{if(!s5gate())return;const d=rvAll();const n=d[RVN][+el.dataset.i];if(!n||!confirm(`Delete the notification "${n.name}"?`))return;d[RVN].splice(+el.dataset.i,1);try{await rvSave(d)}catch(e){fail(e)}}});

/* --- Smart Reputation: Manage Accounts + Reply Settings (paid add-ons in Smart Moving; simple CRM versions) --- */
const MA="smart-reputation/manage-accounts",RS="smart-reputation/reply-settings";
const SITES=[["googleUrl","Google"],["facebookUrl","Facebook"],["yelpUrl","Yelp"],["bbbUrl","Better Business Bureau"]];
OWN[MA]=async r=>{const sm=pdata("social-media")["/settings/company/social-media"]||{};const e=edited(MA)||{};const adm=isAdm();
 return `<div class="sx-card"><p class="sml" style="margin:0 0 10px">The review sites your customers are sent to. Links come from <a class="sx-lnk" data-act="sxgo" data-r="social-media">Company Settings — Social Media</a>; you can add a separate "write a review" link for each site.</p>
 <table class="sx-t"><thead><tr><th>SITE</th><th>PROFILE</th><th>WRITE A REVIEW LINK</th></tr></thead><tbody>${SITES.map(([k,l])=>`<tr><td>${l}</td><td>${sm[k]?`<a class="sx-lnk" href="${esc(sm[k])}" target="_blank" rel="noopener">Open profile</a>`:'<span class="mut">Not set</span>'}</td><td>${adm?`<input class="sx6-in" value="${esc((e[k]||{}).review||"")}" placeholder="https://" data-chg="sx6ma" data-k="${k}">`:esc((e[k]||{}).review||"--")}</td></tr>`).join("")}</tbody></table>
 <p class="mut sml" style="margin:10px 0 0">In Smart Moving this page connects Google and Facebook accounts and is a paid add-on that isn't turned on for your company.</p></div>`};
HEAD[MA]=()=>" ";DESC[MA]="Connect the review sites you collect reviews on";
Object.assign(CHG,{sx6ma:async el=>{if(!s5gate())return;const v=el.value.trim();if(v&&!/^https?:\/\/\S+$/i.test(v))return toast("Enter a full web address that starts with https://",true);const e=JSON.parse(JSON.stringify(edited(MA)||{}));e[el.dataset.k]={review:v};try{await s6quiet(MA,e)}catch(err){fail(err)}}});
OWN[RS]=async r=>{const e=edited(RS)||{on:false,rules:{}};const adm=isAdm();const R=e.rules||{};
 return `<div class="sx-card"><div class="sx6-edh"><h3 class="sx6-ct" style="margin:0">Suggested replies</h3><span class="sp"></span>${s6tog(e.on,`data-chg="sx6rson" ${adm?"":"disabled"}`)}</div>
 <p class="sml" style="margin:8px 0 12px">Write a reply for each star rating. When a new review comes in, the CRM offers the matching reply for you to copy and post. Nothing is posted for you. Tags: @CustomerFirstName, @CompanyName.</p>
 ${e.on?[5,4,3,2,1].map(s=>`<label class="sx-f">${"★".repeat(s)} reviews<textarea class="sx6-ta" rows="2" data-chg="sx6rsr" data-s="${s}" ${adm?"":"disabled"} placeholder="Thanks so much, @CustomerFirstName!">${esc(R[s]||"")}</textarea></label>`).join(""):""}
 <p class="mut sml" style="margin:6px 0 0">In Smart Moving, automatic replies are a paid add-on that isn't turned on for your company.</p></div>`};
HEAD[RS]=()=>" ";DESC[RS]="Set up replies to new reviews";
Object.assign(CHG,{
 sx6rson:async el=>{if(!s5gate()){el.checked=!el.checked;return}const e=JSON.parse(JSON.stringify(edited(RS)||{rules:{}}));e.on=el.checked;try{await store(RS,e)}catch(err){fail(err)}},
 sx6rsr:async el=>{if(!s5gate())return;const e=JSON.parse(JSON.stringify(edited(RS)||{on:true,rules:{}}));e.rules=e.rules||{};e.rules[el.dataset.s]=el.value.trim();try{await s6quiet(RS,e)}catch(err){fail(err)}}});

/* ===== Forms & Documents like Smart Moving (v7): Document Library + editor, Embedded Form, JavaScript Form ===== */
delete WORKING["document-library"];delete WORKING["quote-form"];delete WORKING["javascript-form"];
const D7L="document-library",D7K="/settings/documents";
const D7_TYPE={Contract:"Contract",Estimate:"Estimate",Addendum:"Addendum",Invoice:"Invoice",TripPlanning:"Trip Planning",WorkOrder:"Work Order",DescriptiveInventory:"Descriptive Inventory",WarehouseRelease:"Warehouse Release"};
const D7_ENT={Job:"Job",Opportunity:"Opportunity",StorageInvoice:"Storage"};
const D7_TG=["Company Tags","Customer Tags","Stop Tags","Trip Information Tags","Trip Planning Tags","Military Information Tags","Job Information Tags","Estimated Storage Tags","Charge Tags"];
const d7Pg=()=>((pageOf(D7L)||{}).data)||{};
const d7SM=()=>d7Pg()[D7K]||[];
const d7Tpl=()=>d7Pg()[D7K+"/templates"]||[];
const d7Idx=()=>JSON.parse(JSON.stringify(SET["smx:"+D7L]||{added:[],deleted:[]}));
const d7Get=id=>{const o=SET["smx:doc:"+id];if(o&&typeof o==="object")return JSON.parse(JSON.stringify(o));const s=d7SM().find(d=>d.id===id);return s?JSON.parse(JSON.stringify(s)):null};
const d7All=()=>{const ix=d7Idx();const del=new Set(ix.deleted||[]);const ids=[...d7SM().map(d=>d.id),...(ix.added||[])].filter((x,i,a)=>a.indexOf(x)===i&&!del.has(x));return ids.map(d7Get).filter(Boolean).sort((a,b)=>String(a.title).localeCompare(String(b.title)))};
const d7Badge=d=>(d.appliesToEntityType==="StorageInvoice"&&d.type==="Invoice")?"Storage Invoice":(D7_ENT[d.appliesToEntityType]||d.appliesToEntityType||"")+" "+(D7_TYPE[d.type]||d.type||"");
const d7Changed=d=>!d.lastPublishedUtc||(d.lastModifiedAtUtc&&new Date(d.lastModifiedAtUtc)>new Date(d.lastPublishedUtc));
const dlx=d=>d.lastPublishedUtc&&d7Changed(d);
const d7Will=d=>{if(d.appliesToEntityType==="StorageInvoice")return false;const e=k=>!(d[k]||[]).length;return e("appliesToJobTypes")||e("appliesToBranchIds")||e("appliesToTariffIds")||e("appliesToPricingTypes")||e("appliesToOpportunityTypes")};
const d7Full=s=>{if(!s)return"";const d=new Date(s);return isNaN(d)?"":d.toLocaleString("en-US",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"})};
/* keep the doc's own markup (inline styles, tokens, widgets); only drop scripts and handlers */
const d7c=h=>String(h||"").replace(/<(script|iframe|object|embed|style)[\s\S]*?<\/\1>/gi,"").replace(/<(script|iframe|object|embed|link|meta)[^>]*>/gi,"").replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,"").replace(/javascript:/gi,"");
const d7Put=async(d,{quiet,isNew}={})=>{d.lastModifiedAtUtc=new Date().toISOString();d.lastModifiedByDisplayName=s5me().displayName;d.willNotApplyToAnything=d7Will(d);
 await api("setting_save",{key:"smx:doc:"+d.id,value:d});SET["smx:doc:"+d.id]=d;
 if(isNew){const ix=d7Idx();ix.added=[...(ix.added||[]).filter(x=>x!==d.id),d.id];ix.deleted=(ix.deleted||[]).filter(x=>x!==d.id);await api("setting_save",{key:"smx:"+D7L,value:ix});SET["smx:"+D7L]=ix}
 BOOT_AT=0;toast("Saved");if(!quiet)route()};
const d7Names=()=>{const pg=k=>((pageOf(k)||{}).data)||{};
 const st={};(pg("service-types")["/settings/service-types"]||[]).forEach(s=>{if(s.jobType)st[s.jobType]=s.name});
 const br={};(pg("branches")["/settings/branches"]||[]).forEach(b=>br[b.id]=b.name);(pg("quote-form")["/select-lists/branches"]||[]).forEach(b=>br[b.id]=br[b.id]||b.name);
 const tf={"53d61cf8-f298-489b-9b60-afee00318623":"Interstate"};(pg("tariffs")["/settings/tariffs"]||[]).forEach(t=>tf[t.id]=t.name);
 return {st,br,tf}};
const D7_JT=["Moving","Packing","MovingAndPacking","LoadOnly","UnloadOnly","Commercial","StorageInBound","StorageOutBound","InnerHouse","JunkRemoval","LaborOnly"];
const d7JtName=(st,k)=>st[k]||({MovingAndPacking:"Moving and Packing",LoadOnly:"Load Only",UnloadOnly:"Unload Only",StorageInBound:"Storage In",StorageOutBound:"Storage Out",InnerHouse:"Inner House",JunkRemoval:"Junk Removal",LaborOnly:"Labor Only"}[k])||String(k).replace(/^Custom0?(\d+)$/,"Custom $1");
const d7Sum=(arr,nm)=>!arr.length?"None":nm(arr[0])+(arr.length>1?` plus ${arr.length-1} more`:"");

/* --- list --- */
OWN[D7L]=async r=>{if(ST.dlid){const d=ST.dlnew||d7Get(ST.dlid);if(d)return d7Editor(d)}ST.dlid=null;ST.dlnew=null;D7D=null;
 const L=d7All();const adm=isAdm();
 return `<div class="sx-ph"><div><h2 class="sx-h">Documents <small class="sx7-tot">· ${L.length} TOTAL</small></h2></div><span class="sp"></span>${adm?`<button class="btn sx7-pub" data-act="sx7pub">Publish to Existing Jobs</button><button class="btn pri" data-act="sx7new">+ New Document</button>`:""}</div>
 <div class="sx7-grid">${L.map(d=>{const ch=dlx(d);return `<div class="sx7-card"><div class="sx7-ct"><a class="sx-lnk sx7-t" data-act="sx7ed" data-id="${esc(d.id)}">${esc(d.title)}</a><span class="sp"></span>${d.willNotApplyToAnything?`<span class="sx7-no" title="Document will not apply to any jobs.">🗎</span>`:ch?`<span class="sx7-i on" title="Document has changed since it was last published.">ⓘ</span>`:""}</div>
  <span class="sx7-badge">${esc(d7Badge(d))}</span>
  <div class="sx7-bot"><div><div class="sx7-m"><b>Modified:</b> ${s5s(d.lastModifiedAtUtc)} - ${esc(d.lastModifiedByDisplayName||"--")} <i class="sx7-i" title="${esc(d7Full(d.lastModifiedAtUtc))}">ⓘ</i></div>
  <div class="sx7-m"><b>Published:</b> ${d.lastPublishedUtc?`${s5s(d.lastPublishedUtc)} - ${esc(d.lastPublishedByDisplayName||"--")} <i class="sx7-i" title="${esc(d7Full(d.lastPublishedUtc))}">ⓘ</i>`:"Never"}</div></div><span class="sp"></span>${adm?`<button class="sx-kb" data-act="sx7kb" data-id="${esc(d.id)}">⋮</button>`:""}</div></div>`}).join("")}</div>`};
HEAD[D7L]=()=>false;

/* --- editor --- */
let D7D=null;/* the doc being edited (unsaved draft) */
const D7_W=[["header","Header"],["overview","Move Overview"],["col2","2 Column Layout"],["col3","3 Column Layout"],["pb","Page Break"],["tbl","Table w/ Border"],["inv","Inventory Table"],["tl","Job Timeline"],["sig","Signature Box",1],["ini","Initials Box",1],["tb","Textbox",1],["ta","Textarea",1],["cb","Checkbox",1]];
const d7Tok=t=>`<span class="email-trigger-special-token fr-deletable" contenteditable="false">${esc(t)}</span>`;
const d7Wid=()=>"id"+Date.now()+String(Math.floor(Math.random()*1e5)).padStart(5,"0");
const d7Widget=(w,req)=>{const id=d7Wid(),rq=req?"true":"false";const td=n=>`<td style="width:${(100/n).toFixed(4)}%;"><br></td>`;
 return {header:`<header class="clearfix"><table class="table"><tbody><tr><td>${d7Tok("@CompanyLogo")}</td><td style="text-align: right;">${d7Tok("@CompanyName")} | ${d7Tok("@CompanyPhone")}<br>${d7Tok("@CompanyAddress")}</td></tr></tbody></table></header><p><br></p>`,
  overview:`<table class="table"><tbody><tr><td><strong>Customer</strong><br>${d7Tok("@CustomerName")}<br>${d7Tok("@CustomerPhoneNumber")}<br>${d7Tok("@CustomerEmail")}</td><td><strong>Job</strong><br>#${d7Tok("@JobNumber")} ${d7Tok("@JobType")}<br>${d7Tok("@JobDate")} ${d7Tok("@ArrivalWindow")}<br>${d7Tok("@MoveSizeName")}</td></tr><tr><td><strong>Origin</strong><br>${d7Tok("@OriginFormatted")}</td><td><strong>Destination</strong><br>${d7Tok("@DestinationFormatted")}</td></tr></tbody></table><p><br></p>`,
  col2:`<table class="table" style="width: 100%;"><tbody><tr>${td(2)+td(2)}</tr></tbody></table><p><br></p>`,
  col3:`<table class="table" style="width: 100%;"><tbody><tr>${td(3)+td(3)+td(3)}</tr></tbody></table><p><br></p>`,
  pb:`<div class="layout-helper page-break-after fr-deletable" contenteditable="false">Page Break</div><p><br></p>`,
  tbl:`<table class="table table-bordered" style="width: 100%;"><tbody><tr>${td(2)+td(2)}</tr><tr>${td(2)+td(2)}</tr></tbody></table><p><br></p>`,
  inv:`<div class="layout-helper inventory-table fr-deletable" contenteditable="false">Inventory Table</div><p><br></p>`,
  tl:`<div class="layout-helper job-timeline fr-deletable" contenteditable="false">Job Timeline</div><p><br></p>`,
  sig:`<div class="signature-wrapper"><div class="signature fr-deletable" contenteditable="false" data-id="${id}" data-required="${rq}"><div class="layout-helper">Signature (${req?"required":"optional"})</div></div><div class="signature-label">Customer Signature</div></div><p><br></p>`,
  ini:`<div class="initials-wrapper"><div class="initials fr-deletable" contenteditable="false" data-id="${id}" data-required="${rq}"><div class="layout-helper">Initial (${req?"req.":"opt."})</div></div><div class="initial-label">Customer Initials</div></div>`,
  tb:`<input data-id="${id}" type="text" class="textbox" data-required="${rq}">`,
  ta:`<textarea data-id="${id}" class="textbox" data-required="${rq}"></textarea>`,
  cb:`<input data-id="${id}" type="checkbox" class="checkbox" data-required="${rq}">`}[w]||""};
const D7_TB=[["bold","<b>B</b>","Bold"],["italic","<i>I</i>","Italic"],["underline","<u>U</u>","Underline"],["strikeThrough","<s>S</s>","Strikethrough"],["|"],["fs","T↕","Font Size"],["fc","A▾","Text Color"],["bc","▇▾","Background Color"],["pf","¶▾","Paragraph Format"],["al","≡▾","Align"],["|"],["insertOrderedList","1≡","Ordered List"],["insertUnorderedList","•≡","Unordered List"],["indent","→≡","Indent"],["outdent","←≡","Outdent"],["|"],["lnk","🔗","Insert Link"],["img","🖼","Insert Image"],["tbl","▦","Insert Table"],["insertHorizontalRule","―","Insert Horizontal Line"],["removeFormat","Tx","Clear Formatting"],["|"],["undo","↶","Undo"],["redo","↷","Redo"],["full","⛶","Fullscreen"],["code","&lt;/&gt;","Code View"]];
function d7Editor(d){if(!D7D||D7D.id!==d.id)D7D=JSON.parse(JSON.stringify(d));const x=D7D;const adm=isAdm();const g=(SMS&&SMS["tags:doc"])||{};
 const body=((x.sections||[])[0]||{}).body||"";
 return `<div class="sx7-eh"><a class="sx-lnk sx7-back" data-act="sx7back">‹ BACK</a><span class="sp"></span><button class="btn" data-act="sx7pdf">Preview PDF</button>${adm?`<button class="btn pri" id="sx7_save" data-act="sx7save" ${ST.dlnew||ST.dldirty?"":"disabled"}>Save Changes</button>`:""}</div>
 <div class="sx7-ew"><div class="sx-card sx7-wl"><b class="sx7-wh">Widgets <i class="sx7-i" title="Click a widget to add it where the cursor is in the document.">ⓘ</i></b>${D7_W.map(([k,l,two])=>two?`<div class="sx7-w2"><span>${l}</span><button data-act="sx7w" data-w="${k}" data-req="1">Required</button><button data-act="sx7w" data-w="${k}">Optional</button></div>`:`<button class="sx7-w" data-act="sx7w" data-w="${k}">${l}</button>`).join("")}</div>
 <div class="sx-card sx7-em" id="sx7_em"><div class="sx7-tr"><span class="sx7-badge">${esc(D7_TYPE[x.type]||x.type)}</span></div>
  <label class="sx-f">Document Title *<input id="sx7_title" value="${esc(x.title||"")}" oninput="ACT.sx7mark()"></label>
  <div class="sx7-tb">${D7_TB.map(([c,l,t])=>c==="|"?`<i class="sx7-sep"></i>`:`<button type="button" title="${t}" data-act="sx7tb" data-c="${c}" onmousedown="event.preventDefault()">${l}</button>`).join("")}</div>
  <div class="sx6-tags sx7-tags">${D7_TG.filter(n=>g[n]).map(n=>`<button type="button" class="sx6-tb" data-act="sx7tags" data-g="${esc(n)}" onmousedown="event.preventDefault()">${esc(n.replace(/ Tags$/,""))} ⌄</button>`).join("")}</div>
  <div class="sx-rtx sx7-doc sx7-m-${esc(String(x.margins||"None").toLowerCase())}" id="sx7_body" contenteditable="${adm?"true":"false"}" oninput="ACT.sx7mark()">${d7c(body)}</div>
  <textarea id="sx7_code" class="sx7-code" hidden oninput="ACT.sx7mark()"></textarea>
  <div class="sx7-ft"><a class="sx-lnk" data-act="sx7lay">Layout Settings</a><a class="sx-lnk" data-act="sx7app">Applies To</a><span class="sp"></span><span class="mut sml">${esc(x.pageSize||"Letter")} · ${esc(x.margins||"None")} margins · ${esc(d7Badge(x))}</span></div></div></div>`}
const d7BodyEl=()=>document.getElementById("sx7_body");
const d7Pull=()=>{if(!D7D)return null;const ed=d7BodyEl(),code=document.getElementById("sx7_code"),t=document.getElementById("sx7_title");
 const html=code&&!code.hidden?code.value:ed?ed.innerHTML:null;if(html!=null){D7D.sections=D7D.sections&&D7D.sections.length?D7D.sections:[{id:s5id(),body:""}];D7D.sections[0].body=d7c(html)}if(t)D7D.title=t.value;return D7D};
const d7Ins=html=>{const ed=d7BodyEl();if(!ed||ed.getAttribute("contenteditable")!=="true")return;ed.focus();const s=getSelection();if(S6R&&S6R.id==="sx7_body"){s.removeAllRanges();s.addRange(S6R.range)}else{const rg=document.createRange();rg.selectNodeContents(ed);rg.collapse(false);s.removeAllRanges();s.addRange(rg)}document.execCommand("insertHTML",false,html);ACT.sx7mark()};
const d7Prev=d=>{const m={None:"0.2in",Thin:"0.4in",Normal:"0.75in"}[d.margins]||"0.2in";const w=open("","_blank");if(!w)return toast("Allow pop-ups to see the preview.",true);
 w.document.write(`<!doctype html><html><head><title>${esc(d.title)}</title><style>@page{size:${d.pageSize==="Legal"?"8.5in 14in":"8.5in 11in"};margin:${m}}body{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#000;margin:0}.bar{position:sticky;top:0;background:#f3f4f6;border-bottom:1px solid #ddd;padding:8px 12px;font:13px Arial;display:flex;gap:10px;align-items:center}.bar button{padding:5px 12px}.pg{max-width:${d.pageSize==="Legal"?"8.5in":"8.5in"};margin:12px auto;background:#fff;padding:${m};box-shadow:0 0 6px rgba(0,0,0,.2)}@media print{.bar{display:none}.pg{box-shadow:none;margin:0;padding:0;max-width:none}}
 .table{width:100%;border-collapse:collapse}.table td,.table th{padding:4px 6px;vertical-align:top}.table-bordered td,.table-bordered th{border:1px solid #000}.email-trigger-special-token{background:#eef2ff;border-radius:3px;padding:0 2px}.signature{border-bottom:1px solid #000;height:44px;width:260px;position:relative}.initials{border-bottom:1px solid #000;height:30px;width:90px}.layout-helper{color:#9ca3af;font-size:10px}.page-break-after{page-break-after:always;border-top:1px dashed #bbb;margin:10px 0;text-align:center}input.textbox{border:0;border-bottom:1px solid #000;min-width:120px}textarea.textbox{width:100%;min-height:50px}img{max-width:100%}${String(d.additionalStyles||"").replace(/<\/style/gi,"")}</style></head><body><div class="bar"><b>${esc(d.title)}</b><span style="flex:1"></span><span>${esc(d.pageSize||"Letter")} · ${esc(d.margins||"None")} margins · tags show as names until the document is made for a job</span><button onclick="print()">Print / Save as PDF</button></div><div class="pg">${d7c(((d.sections||[])[0]||{}).body||"")}</div></body></html>`);w.document.close()};
const d7Set=(fs,cmd,val)=>{const ed=d7BodyEl();if(!ed)return;ed.focus();const s=getSelection();if(S6R&&S6R.id==="sx7_body"){s.removeAllRanges();s.addRange(S6R.range)}document.execCommand("styleWithCSS",false,true);document.execCommand(cmd,false,val);ACT.sx7mark()};
const _sxgo7=ACT.sxgo;ACT.sxgo=el=>{if(ST.dlid&&ST.dldirty&&!confirm("Leave without saving your changes?"))return;ST.dlid=null;ST.dlnew=null;ST.dldirty=false;D7D=null;return _sxgo7(el)};
Object.assign(ACT,{
 sx7mark:()=>{ST.dldirty=true;const b=document.getElementById("sx7_save");if(b)b.disabled=false},
 sx7ed:el=>{ST.dlid=el.dataset.id;ST.dlnew=null;ST.dldirty=false;D7D=null;route()},
 sx7back:()=>{if(ST.dldirty&&!confirm("Leave without saving your changes?"))return;ST.dlid=null;ST.dlnew=null;ST.dldirty=false;D7D=null;route()},
 sx7save:async el=>{if(!s5gate())return;const d=d7Pull();if(!d)return;if(!String(d.title||"").trim())return toast("Document Title is required.",true);el.disabled=true;
  try{await d7Put(d,{quiet:true,isNew:!!ST.dlnew});ST.dlnew=null;ST.dldirty=false;D7D=null;route()}catch(e){el.disabled=false;fail(e)}},
 sx7pdf:()=>{const d=d7Pull()||d7Get(ST.dlid);if(d)d7Prev(d)},
 sx7w:el=>d7Ins(d7Widget(el.dataset.w,!!el.dataset.req)),
 sx7tags:el=>{const g=((SMS&&SMS["tags:doc"])||{})[el.dataset.g]||[];
  s6menu(el,`<input class="sx6-tq" placeholder="Search tags" onclick="event.stopPropagation()" oninput="var q=this.value.toLowerCase();this.parentNode.querySelectorAll('button').forEach(function(b){b.hidden=q&&b.textContent.toLowerCase().indexOf(q)<0})">${g.map(([l,t])=>`<button data-act="sx7tagins" data-t="${esc(String(t).trim())}" onmousedown="event.preventDefault()">${esc(l)}</button>`).join("")}`,"sx6-tagm")},
 sx7tagins:el=>d7Ins(d7Tok(el.dataset.t)+"&nbsp;"),
 sx7tb:el=>{const c=el.dataset.c;const ed=d7BodyEl();
  if(c==="full"){document.getElementById("sx7_em")?.classList.toggle("sx7-fs");return}
  if(c==="code"){const ta=document.getElementById("sx7_code");if(!ta||!ed)return;if(ta.hidden){ta.value=ed.innerHTML;ta.hidden=false;ed.hidden=true}else{ed.innerHTML=d7c(ta.value);ta.hidden=true;ed.hidden=false}return}
  if(c==="fs")return s6menu(el,["8","10","12","14","16","18","24","30","36"].map(v=>`<button data-act="sx7fs" data-v="${v}" onmousedown="event.preventDefault()">${v}px</button>`).join(""));
  if(c==="fc"||c==="bc")return s6menu(el,`<div class="sx7-sw" onclick="event.stopPropagation()">${["#000000","#444444","#888888","#cccccc","#ffffff","#c0392b","#e67e22","#f1c40f","#27ae60","#2c82c9","#8e44ad","#16a085"].map(v=>`<button style="background:${v}" title="${v}" data-act="sx7col" data-k="${c}" data-v="${v}" onmousedown="event.preventDefault()"></button>`).join("")}</div><button data-act="sx7col" data-k="${c}" data-v="${c==="bc"?"transparent":"#000000"}" onmousedown="event.preventDefault()">Remove color</button>`);
  if(c==="pf")return s6menu(el,[["P","Normal"],["H1","Heading 1"],["H2","Heading 2"],["H3","Heading 3"],["H4","Heading 4"],["PRE","Code"]].map(([v,l])=>`<button data-act="sx7pf" data-v="${v}" onmousedown="event.preventDefault()">${l}</button>`).join(""));
  if(c==="al")return s6menu(el,[["justifyLeft","Align Left"],["justifyCenter","Align Center"],["justifyRight","Align Right"],["justifyFull","Align Justify"]].map(([v,l])=>`<button data-act="sx7al" data-v="${v}" onmousedown="event.preventDefault()">${l}</button>`).join(""));
  if(c==="lnk")return s6menu(el,`<div class="sx7-pop" onclick="event.stopPropagation()"><label class="sx-f">URL<input id="sx7_lu" placeholder="https://"></label><label class="sx-f">Text<input id="sx7_lt" placeholder="Text"></label><label class="sx7-ck"><input type="checkbox" id="sx7_lb" checked> Open in new tab</label><button class="btn pri" data-act="sx7lnk">Insert</button></div>`);
  if(c==="img")return s6menu(el,`<div class="sx7-pop" onclick="event.stopPropagation()"><label class="sx-f">Image URL<input id="sx7_iu" placeholder="https://"></label><label class="sx-f">or upload<input type="file" id="sx7_if" accept="image/*"></label><button class="btn pri" data-act="sx7img">Insert</button></div>`);
  if(c==="tbl")return s6menu(el,`<div class="sx7-pop" onclick="event.stopPropagation()"><div class="sx-grid2"><label class="sx-f">Rows<input id="sx7_tr" type="number" min="1" max="30" value="2"></label><label class="sx-f">Columns<input id="sx7_tc" type="number" min="1" max="10" value="2"></label></div><button class="btn pri" data-act="sx7tbl">Insert</button></div>`);
  d7Set(0,c)},
 sx7fs:el=>{d7Set(0,"fontSize","7");const ed=d7BodyEl();ed&&ed.querySelectorAll('font[size="7"]').forEach(f=>{const s=document.createElement("span");s.style.fontSize=el.dataset.v+"px";s.innerHTML=f.innerHTML;f.replaceWith(s)});ed&&ed.querySelectorAll('span[style*="xxx-large"]').forEach(s=>s.style.fontSize=el.dataset.v+"px")},
 sx7col:el=>d7Set(0,el.dataset.k==="fc"?"foreColor":"hiliteColor",el.dataset.v),
 sx7pf:el=>d7Set(0,"formatBlock",el.dataset.v),
 sx7al:el=>d7Set(0,el.dataset.v),
 sx7lnk:()=>{const u=(document.getElementById("sx7_lu").value||"").trim();if(!/^(https?:|mailto:|tel:)/i.test(u))return toast("Enter a link that starts with https://",true);const t=document.getElementById("sx7_lt").value||u;document.getElementById("sx_kbm")?.remove();
  d7Ins(`<a href="${esc(u)}"${document.getElementById("sx7_lb")?.checked?' target="_blank" rel="noopener"':""}>${esc(t)}</a>`)},
 sx7img:async()=>{const f=document.getElementById("sx7_if")?.files?.[0];let u=(document.getElementById("sx7_iu")?.value||"").trim();document.getElementById("sx_kbm")?.remove();
  if(f){if(!s5gate())return;if(!/^image\//.test(f.type))return toast("Pick an image file.",true);try{u=await s6upload(f)}catch(e){return fail(e)}}
  if(!/^https?:/i.test(u))return toast("Pick an image or enter a link that starts with https://",true);d7Ins(`<img src="${esc(u)}" class="fr-fic fr-dib" style="max-width:100%;">`)},
 sx7tbl:()=>{const r=Math.max(1,Math.min(30,+document.getElementById("sx7_tr").value||2)),c=Math.max(1,Math.min(10,+document.getElementById("sx7_tc").value||2));document.getElementById("sx_kbm")?.remove();
  d7Ins(`<table class="table" style="width: 100%;"><tbody>${Array.from({length:r},()=>`<tr>${Array.from({length:c},()=>`<td style="width:${(100/c).toFixed(4)}%;"><br></td>`).join("")}</tr>`).join("")}</tbody></table><p><br></p>`)},
 sx7lay:()=>{const d=d7Pull();if(!d)return;const rad=(n,v,opts)=>opts.map(o=>`<label class="sx7-rb"><input type="radio" name="${n}" value="${o}" ${v===o?"checked":""}> ${o}</label>`).join("");
  sidePanel("Document Layout",`<div class="sx-f">Margins<div class="sx7-rbs">${rad("sx7_m",d.margins||"None",["None","Thin","Normal"])}</div></div><div class="sx-f">Page Size<div class="sx7-rbs">${rad("sx7_ps",d.pageSize||"Letter",["Legal","Letter"])}</div></div>
  <label class="sx-f">Additional Styles (CSS)<small class="sx-cap">Styles used when the document is made into a PDF.</small><textarea id="sx7_css" class="sx7-css" placeholder="Enter custom CSS rules here...">${esc(d.additionalStyles||"")}</textarea></label>`,
  `<button class="btn" data-act="sxclose">Cancel</button>${isAdm()?`<button class="btn pri" data-act="sx7layok">Apply</button>`:""}`)},
 sx7layok:()=>{const d=D7D;if(!d)return;const v=n=>(document.querySelector(`input[name="${n}"]:checked`)||{}).value;d.margins=v("sx7_m")||d.margins;d.pageSize=v("sx7_ps")||d.pageSize;d.additionalStyles=document.getElementById("sx7_css").value||null;
  document.getElementById("sx_panel")?.remove();const ed=d7BodyEl();if(ed){ed.className=ed.className.replace(/sx7-m-\w+/,"sx7-m-"+String(d.margins).toLowerCase())}const ft=document.querySelector(".sx7-ft .mut");if(ft)ft.textContent=`${d.pageSize} · ${d.margins} margins · ${d7Badge(d)}`;ACT.sx7mark()},
 sx7app:()=>{const d=d7Pull();if(!d)return;const N=d7Names();const adm=isAdm();
  if(d.appliesToEntityType==="StorageInvoice"){sidePanel("Document Applies To",`<p class="mut">This document is used for storage invoices.</p>`,`<button class="btn" data-act="sxclose">Close</button>`);return}
  const jt=[...D7_JT,...(d.appliesToJobTypes||[]).filter(k=>!D7_JT.includes(k))];
  const ms=(id,label,opts,sel,nm)=>`<div class="sx-f">${label}<details class="sx7-ms" id="${id}"><summary>${esc(d7Sum(sel,nm))}</summary><div>${opts.map(o=>`<label class="sx7-ck"><input type="checkbox" value="${esc(o)}" ${sel.includes(o)?"checked":""} ${adm?"":"disabled"} onchange="ACT.sx7msum('${id}')"> ${esc(nm(o))}</label>`).join("")}</div></details></div>`;
  const brIds=[...new Set([...Object.keys(N.br),...(d.appliesToBranchIds||[])])],tfIds=[...new Set([...Object.keys(N.tf),...(d.appliesToTariffIds||[])])];
  const PT={Hourly:"Hourly",MileageRated:"Distance-Rated"},OT={Local:"Local",Intrastate:"Intrastate",Interstate:"Interstate"};
  sidePanel("Document Applies To",ms("sx7_jt","Job Types",jt,d.appliesToJobTypes||[],k=>d7JtName(N.st,k))+ms("sx7_br","Branches",brIds,d.appliesToBranchIds||[],k=>N.br[k]||"Unknown branch")+ms("sx7_tf","Tariffs",tfIds,d.appliesToTariffIds||[],k=>N.tf[k]||"Unknown tariff")
   +`<div class="sx-f"><label class="sx7-ck"><input type="checkbox" id="sx7_v1" ${d.appliesToV1?"checked":""} ${adm?"":"disabled"}> Applies To V1 <i class="sx7-i" title="Also use this document on jobs that still use the 1.0 (legacy) estimate.">ⓘ</i></label></div>`
   +ms("sx7_pt","Pricing Types",Object.keys(PT),d.appliesToPricingTypes||[],k=>PT[k]||k)+ms("sx7_ot","Opportunity Types",Object.keys(OT),d.appliesToOpportunityTypes||[],k=>OT[k]||k)
   +`<label class="sx-f">Applies to Binding Jobs<select id="sx7_bj" ${adm?"":"disabled"}><option value="" ${d.appliesToBindingJobs==null?"selected":""}>Both</option><option value="true" ${d.appliesToBindingJobs===true?"selected":""}>Binding Only</option><option value="false" ${d.appliesToBindingJobs===false?"selected":""}>Non-Binding Only</option></select></label>`,
   `<button class="btn" data-act="sxclose">Cancel</button>${adm?`<button class="btn pri" data-act="sx7appok">Apply</button>`:""}`);
  ACT.sx7msum._nm={sx7_jt:k=>d7JtName(N.st,k),sx7_br:k=>N.br[k]||"Unknown branch",sx7_tf:k=>N.tf[k]||"Unknown tariff",sx7_pt:k=>PT[k]||k,sx7_ot:k=>OT[k]||k}},
 sx7msum:id=>{const box=document.getElementById(id);if(!box)return;const v=[...box.querySelectorAll("input:checked")].map(i=>i.value);const nm=(ACT.sx7msum._nm||{})[id]||(k=>k);box.querySelector("summary").textContent=d7Sum(v,nm)},
 sx7appok:()=>{const d=D7D;if(!d)return;const g=id=>[...document.querySelectorAll(`#${id} input:checked`)].map(i=>i.value);
  d.appliesToJobTypes=g("sx7_jt");d.appliesToBranchIds=g("sx7_br");d.appliesToTariffIds=g("sx7_tf");d.appliesToPricingTypes=g("sx7_pt");d.appliesToOpportunityTypes=g("sx7_ot");d.appliesToV1=!!document.getElementById("sx7_v1")?.checked;
  const bj=document.getElementById("sx7_bj").value;d.appliesToBindingJobs=bj===""?null:bj==="true";d.willNotApplyToAnything=d7Will(d);document.getElementById("sx_panel")?.remove();ACT.sx7mark();
  if(d.willNotApplyToAnything)toast("Heads up: with these choices the document will not apply to any jobs.")},
 sx7kb:el=>{const d=d7Get(el.dataset.id);if(!d)return;const conv=d.appliesToEntityType==="Job"?"Convert to Opportunity Document":d.appliesToEntityType==="Opportunity"?"Convert to Job Document":"";
  kbMenu(el,`<button data-act="sx7ed" data-id="${esc(d.id)}">✎ Edit</button><button data-act="sx7cp" data-id="${esc(d.id)}">⧉ Copy</button><button data-act="sx7del" data-id="${esc(d.id)}" style="color:var(--bad)">🗑 Delete</button>${conv?`<button data-act="sx7cv" data-id="${esc(d.id)}">⇄ ${conv}</button>`:""}`)},
 sx7cp:async el=>{if(!s5gate())return;const d=d7Get(el.dataset.id);if(!d)return;const n=Object.assign(d,{id:s5id(),title:"Copy of "+d.title,masterDocumentId:null,lastPublishedUtc:null,lastPublishedByDisplayName:null});
  (n.sections||[]).forEach(s=>s.id=s5id());try{await d7Put(n,{isNew:true})}catch(e){fail(e)}},
 sx7del:async el=>{if(!s5gate())return;const d=d7Get(el.dataset.id);if(!d||!confirm("Delete the document “"+d.title+"” in the CRM? Documents already on jobs and signed documents are not changed. Smart Moving is not changed."))return;
  const ix=d7Idx();if((ix.added||[]).includes(d.id))ix.added=ix.added.filter(x=>x!==d.id);else ix.deleted=[...new Set([...(ix.deleted||[]),d.id])];
  try{await api("setting_save",{key:"smx:"+D7L,value:ix});SET["smx:"+D7L]=ix;BOOT_AT=0;toast("Deleted");route()}catch(e){fail(e)}},
 sx7cv:async el=>{if(!s5gate())return;const d=d7Get(el.dataset.id);if(!d)return;const to=d.appliesToEntityType==="Job"?"Opportunity":"Job";
  if(!confirm("Convert “"+d.title+"” to "+(to==="Job"?"a Job":"an Opportunity")+" document in the CRM? Smart Moving is not changed."))return;d.appliesToEntityType=to;try{await d7Put(d)}catch(e){fail(e)}},
 sx7new:()=>{if(!s5gate())return;modal(`<div class="sx7-new"><h2>Create Document</h2>
  <label class="sx-f">Document Applies To <i class="sx7-i" title="Job documents are made for each job. Opportunity documents are made once for the whole opportunity. Storage Invoice documents are used for storage billing.">ⓘ</i><select id="sx7_ne" onchange="ACT.sx7ntpl()"><option value="">Select</option><option value="Job">Job</option><option value="Opportunity">Opportunity</option><option value="StorageInvoice">Storage Invoice</option></select></label>
  <label class="sx-f">Document Title *<input id="sx7_nt" placeholder="Document Title"></label>
  <label class="sx-f">Starting Template<select id="sx7_np" disabled><option>Please specify what the document applies to</option></select></label>
  <p class="mut sml" id="sx7_nn"></p>
  <div class="sx7-mf"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="sx7newok">Create Document</button></div></div>`)},
 sx7ntpl:()=>{const e=document.getElementById("sx7_ne").value,s=document.getElementById("sx7_np");if(!e){s.disabled=true;s.innerHTML="<option>Please specify what the document applies to</option>";return}
  const T=d7Tpl().filter(t=>(t.canBeAppliedTo||[]).includes(e)),M=d7All().filter(d=>d.appliesToEntityType===e);s.disabled=false;
  s.innerHTML=`<optgroup label="Smart Moving templates">${T.map(t=>`<option value="t:${esc(t.id)}">${esc(t.name)}</option>`).join("")}</optgroup>${M.length?`<optgroup label="Copy one of your documents">${M.map(d=>`<option value="d:${esc(d.id)}">${esc(d.title)}</option>`).join("")}</optgroup>`:""}`;
  s.onchange=()=>{const v=s.value;const t=v.startsWith("t:")&&T.find(x=>"t:"+x.id===v);document.getElementById("sx7_nn").textContent=t&&!/^Blank /.test(t.name)?"Smart Moving's sample wording for this template isn't copied, so the document starts blank with this type.":""};s.onchange()},
 sx7newok:async()=>{if(!s5gate())return;const e=document.getElementById("sx7_ne").value,t=document.getElementById("sx7_nt").value.trim(),p=document.getElementById("sx7_np").value;
  if(!e)return toast("Pick what the document applies to.",true);if(!t)return toast("Document Title is required.",true);
  let type="Addendum",body="",src=null;if(p.startsWith("t:")){const x=d7Tpl().find(y=>y.id===p.slice(2));if(x)type=x.type;body=x&&/^Blank /.test(x.name)?`<p>This is a blank ${esc((D7_TYPE[type]||type).toLowerCase())}.  Place whatever content you want here.</p>`:"<p><br></p>"}else if(p.startsWith("d:")){src=d7Get(p.slice(2));if(src){type=src.type;body=((src.sections||[])[0]||{}).body||""}}
  const d={id:s5id(),type,title:t,margins:src?src.margins:"None",pageSize:src?src.pageSize:"Letter",sections:[{id:s5id(),body}],appliesToV1:false,additionalStyles:src?src.additionalStyles:null,lastPublishedUtc:null,masterDocumentId:null,appliesToJobTypes:[],appliesToBranchIds:[],appliesToTariffIds:[],automaticallyApply:false,appliesToEntityType:e,appliesToBindingJobs:null,appliesToPricingTypes:[],appliesToOpportunityTypes:[],lastPublishedByDisplayName:null};
  d.willNotApplyToAnything=d7Will(d);closeModal();ST.dlid=d.id;ST.dlnew=d;ST.dldirty=true;D7D=null;route()},
 sx7pub:()=>{if(!s5gate())return;const ch=d7All().filter(d7Changed);modal(`<div class="sx7-new"><h2>Publish to Existing Jobs</h2>
  <p>${ch.length?`${ch.length} document${ch.length===1?" has":"s have"} changed since ${ch.length===1?"it was":"they were"} last published:`:"No document has changed since it was last published."}</p>${ch.length?`<ul class="sx7-pl">${ch.map(d=>`<li>${esc(d.title)}</li>`).join("")}</ul>`:""}
  <p class="mut sml">Publishing marks these as the current version in the CRM, so jobs made from now on use them. Documents already signed by a customer are never changed. Smart Moving is not changed.</p>
  <div class="sx7-mf"><button class="btn" data-act="closemodal">Cancel</button>${ch.length?`<button class="btn pri" data-act="sx7pubok">Publish</button>`:""}</div></div>`)},
 sx7pubok:async el=>{if(!s5gate())return;el.disabled=true;const now=new Date().toISOString(),me=s5me().displayName;let n=0;
  try{for(const d of d7All().filter(d7Changed)){d.lastPublishedUtc=now;d.lastPublishedByDisplayName=me;await api("setting_save",{key:"smx:doc:"+d.id,value:d});SET["smx:doc:"+d.id]=d;n++}closeModal();BOOT_AT=0;toast(n+" document"+(n===1?"":"s")+" published in the CRM");route()}catch(e){el.disabled=false;fail(e)}}});

/* --- Embedded Form --- */
const Q7F="quote-form",Q7K="/settings/embedded-quote-form";
const q7All=()=>{const pd=((pageOf(Q7F)||{}).data)||{};const e=edited(Q7F)||{};const s=pd[Q7K]||{};return {base:s.baseUrl||"https://portal.smartmoving.com",cid:s.companyId||"",br:pd["/select-lists/branches"]||[],css:e.customCss!==undefined?e.customCss:(s.customCss||""),succ:e.successPageCustomCode!==undefined?e.successPageCustomCode:(s.successPageCustomCode||"")}};
const q7Code=(q,b,mode)=>`<iframe frameBorder="0"\n        src="${q.base}/embedded/?companyId=${q.cid}&branchId=${b}&mode=${mode}"\n        style="width: 100%; height: 100%; min-height: ${mode==="full"?880:530}px; min-width: 400px; max-width: 100%; margin:0; border-width: 0;">\n</iframe>`;
const s7warn=`<div class="sx7-warn"><b>⚠ Important: 10DLC Compliance</b><p>If your embedded form collects mobile phone numbers, you must include links to your Terms of Service and Privacy Policy on the same page as the form to comply with 10DLC regulations. Failure to do so may result in your SMS messages being blocked by carriers.</p></div>`;
const s7code=(id,txt)=>`<div class="sx7-codebox"><button class="sx7-copy" title="Copy" data-act="sx7copy" data-id="${id}">⧉</button><pre id="${id}">${esc(txt)}</pre></div>`;
OWN[Q7F]=async r=>{const q=q7All();const b0=(q.br.find(b=>b.isPrimary)||q.br[0]||{}).id||"";const adm=isAdm();
 const card=(mode,h,p)=>`<div class="sx-card sx7-fc"><div class="sx7-fh"><b>${h}</b><span class="sp"></span><select class="sx7-brs" data-chg="sx7qfbr" data-mode="${mode}">${q.br.map(b=>`<option value="${esc(b.id)}" ${b.id===b0?"selected":""}>${esc(b.name)}</option>`).join("")}</select></div><p>${p}</p>${s7code("sx7_qf_"+mode,q7Code(q,b0,mode))}</div>`;
 return `${s7warn}${card("short","Short Form","Embed this form in your website to capture basic information only.")}${card("full","Full Form","Embed this form in your website if you wish to capture additional fields, including number of stairs and referral source.")}
 <div class="sx-card sx7-fc"><div class="sx7-fh"><b>Success Page Custom Markup</b></div><label class="sx-f">Custom Markup<small class="sx-cap">Add any custom markup you wish to inject into the success page, such as tracking and/or conversion code</small><textarea id="sx7_succ" class="sx7-css" placeholder="Enter HTML, JavaScript, or other markup here..." ${adm?"":"readonly"}>${esc(q.succ)}</textarea></label></div>
 <div class="sx-card sx7-fc"><div class="sx7-fh"><b>Custom CSS</b></div><label class="sx-f">CSS Styles<small class="sx-cap">Add custom CSS styles to customize the appearance of your embedded quote form</small><textarea id="sx7_qcss" class="sx7-css" placeholder="Enter custom CSS rules here..." ${adm?"":"readonly"}>${esc(q.css)}</textarea></label></div>
 ${adm?`<div class="sx7-act"><button class="btn pri" data-act="sx7qfsave">Save Changes</button><button class="btn" data-act="sx7qfrev">Revert</button></div>`:""}
 <div class="sx-card sx7-fc"><div class="sx7-fh"><b>CRM lead intake</b></div><p>A quote form on your website can also send leads straight into the CRM at this address. Fields it accepts: name, phone, email, move_date, move_size, origin, origin_zip, destination, dest_zip, notes, source. It needs the private intake key, which is given to whoever sets up the form.</p>${s7code("sx7_qf_crm","https://bkymlwbzrfsqdgpiyeed.supabase.co/functions/v1/crm-lead-intake")}<p class="mut sml">The Smart Moving form codes above still send leads to Smart Moving. Custom markup and CSS saved here are kept in the CRM for when the CRM form replaces it.</p></div>`};
HEAD[Q7F]=()=>" ";
/* --- JavaScript Form --- */
const J7F="javascript-form";
OWN[J7F]=async r=>{const pd=((pageOf(J7F)||{}).data||{})["/settings/javascript-form"]||{};const sm=(SMS&&SMS["jsform:sample"]&&SMS["jsform:sample"].script)||"";
 const txt=`<script src="${pd.configUrl||""}"></`+`script>\n`+sm;
 return `${s7warn}<div class="sx-card sx7-fc"><div class="sx7-fh"><b>JavaScript Plugin</b></div><p>Use this script to load the JavaScript Lead Submission plugin. The markup should be placed in the footer of your website, before the closing <i>body</i> tag. <a class="sx-lnk" href="https://help.smartmoving.com" target="_blank" rel="noopener">Learn more</a></p>${s7code("sx7_jf",txt)}${pd.isLeadProviderEnabled===false?'<p class="mut sml">The JavaScript lead provider is turned off in Smart Moving.</p>':""}</div>`};
HEAD[J7F]=()=>" ";
Object.assign(ACT,{
 sx7copy:async el=>{const p=document.getElementById(el.dataset.id);if(!p)return;try{await navigator.clipboard.writeText(p.textContent);toast("Copied")}catch(_){const rg=document.createRange();rg.selectNodeContents(p);const s=getSelection();s.removeAllRanges();s.addRange(rg);toast("Press Ctrl+C to copy")}},
 sx7qfsave:async()=>{if(!s5gate())return;try{await store(Q7F,{customCss:document.getElementById("sx7_qcss").value||null,successPageCustomCode:document.getElementById("sx7_succ").value||null})}catch(e){fail(e)}},
 sx7qfrev:()=>{const q=q7All();document.getElementById("sx7_qcss").value=q.css||"";document.getElementById("sx7_succ").value=q.succ||"";toast("Reverted to the saved version")}});
Object.assign(CHG,{sx7qfbr:el=>{const q=q7All();const p=document.getElementById("sx7_qf_"+el.dataset.mode);if(p)p.textContent=q7Code(q,el.value,el.dataset.mode)}});
/* ===== v8: Dispatch settings: Arrival Windows, Fleet, Crew Members (+ edit page), Capacity, Crew Event Templates ===== */
delete WORKING["arrival-windows"];delete WORKING["trucks"];delete WORKING["crew-members"];
const X8AW="arrival-windows",X8TR="trucks",X8CM="crew-members",X8CP="capacity",X8CE="crew-event-templates";
const x8cl=o=>JSON.parse(JSON.stringify(o==null?null:o));
const x8pd=(r,p)=>{const pg=pageOf(r);return pg&&pg.data?pg.data[p]:undefined};
const x8br=()=>((x8pd(X8TR,"/select-lists/branches")||x8pd(X8CM,"/select-lists/branches")||[{name:"San Diego"}]).map(b=>b.name));
const x8h12=h=>{h=+h;const H=Math.floor(h),M=Math.round((h-H)*60);const hh=(H%12)||12;return hh+":"+String(M).padStart(2,"0")+" "+(H%24>=12?"PM":"AM")};
const x8hrs=(sel,step)=>{const o=[];for(let h=0;h<=24;h+=step||1)o.push(`<option value="${h}" ${+sel===h?"selected":""}>${x8h12(h)}</option>`);return o.join("")};
const x8d8=v=>{const t=String(v||"");if(/^\d{8}$/.test(t))return t.slice(0,4)+"-"+t.slice(4,6)+"-"+t.slice(6,8);return t?t.slice(0,10):""};
const x8d8n=s=>s?Number(String(s).replace(/-/g,"")):null;
const x8md=v=>{const t=x8d8(v);if(!t)return"--";const [y,m,d]=t.split("-");return (+m)+"/"+(+d)+"/"+y};
const x8ph=v=>{const d=String(v||"").replace(/\D/g,"").slice(-10);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:(v||"")};
const x8today=()=>{const n=new Date();return n.getFullYear()*10000+(n.getMonth()+1)*100+n.getDate()};
const x8sel=(id,opts,v,extra)=>`<select id="${id}" ${extra||""}>${opts.map(o=>{const [val,lab]=Array.isArray(o)?o:[o,o];return `<option value="${esc(val)}" ${String(val)===String(v??"")?"selected":""}>${esc(lab)}</option>`}).join("")}</select>`;
const x8fbtn=(act,lab,extra)=>`<a class="sx-fsel x8-fb" data-act="${act}" ${extra||""}>${esc(lab)} ⌄</a>`;

/* ---------- Arrival Windows (draft + Save Changes, like Smart Moving) ---------- */
const x8awAll=()=>{if(ST.x8awd)return ST.x8awd;const e=edited(X8AW);if(e)return x8cl(e);return {windows:x8cl(x8pd(X8AW,"/settings/arrival-windows")||[]),availability:x8cl(x8pd(X8AW,"/settings/dispatch/availability")||{startHour:8,endHour:18})}};
const x8awD=()=>ST.x8awd||(ST.x8awd=x8awAll());
OWN[X8AW]=async r=>{const d=x8awAll();const av=d.availability||{};const adm=isAdm();const W=(d.windows||[]).filter(w=>!w.crmDeleted);
 return `<div class="sx-card"><div class="sx-ch"><b style="font-weight:500">Dispatch Availability</b></div><div class="sx-grid2" style="max-width:520px">
  <label class="sx-f">Start Hour<select data-chg="x8awav" data-k="startHour" ${adm?"":"disabled"}>${x8hrs(av.startHour)}</select></label>
  <label class="sx-f">End Hour<select data-chg="x8awav" data-k="endHour" ${adm?"":"disabled"}>${x8hrs(av.endHour)}</select></label></div></div>
 <div class="sx-card"><div class="sx-ch" style="border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:10px"><b style="font-weight:500">Arrival Windows Settings</b><span class="sp"></span>${adm?`<a class="sx-lnk" data-act="x8awed" data-id="">⊕Add Row</a>`:""}</div>
  <table class="sx-t"><thead><tr><th>DESCRIPTION</th><th>START HOUR</th><th>END HOUR</th><th>IS DEFAULT <span title="The default window is picked first on new jobs">ⓘ</span></th><th style="width:30px"></th></tr></thead>
  <tbody>${W.map(w=>`<tr><td>${esc(w.description)}</td><td>${x8h12(w.startTime)}</td><td>${x8h12(w.endTime)}</td><td>${w.isDefault?'<span class="sx-ck">✓</span>':""}</td><td>${adm?`<button class="sx-kb" data-act="x8awkb" data-id="${esc(w.id)}">⋮</button>`:""}</td></tr>`).join("")||'<tr><td colspan="5" class="mut">No arrival windows</td></tr>'}</tbody></table></div>
 ${ST.x8awd?'<p class="mut sml">You have changes that are not saved yet. Press Save Changes at the top.</p>':""}
 <p class="mut sml">Saving also updates the arrival window list used on estimates and jobs in the CRM. Smart Moving is not changed.</p>`};
HEAD[X8AW]=()=>`<button class="btn sx-save" data-act="x8awsave" ${ST.x8awd?"":"disabled"}>Save Changes</button>`;DESC[X8AW]=" ";
function x8awPanel(id){const d=x8awD();const w=id?(d.windows||[]).find(x=>x.id===id):{startTime:8,endTime:10,description:""};if(!w)return;
 sidePanel("Arrival Window Settings",`<label class="sx-f">Start Hour<select id="x8_aws">${x8hrs(w.startTime,.5)}</select></label><label class="sx-f">End Hour<select id="x8_awe">${x8hrs(w.endTime,.5)}</select></label><label class="sx-f">Description<input id="x8_awd" value="${esc(w.description||"")}" placeholder="Description"></label>`,
 `<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="x8awok" data-id="${esc(id||"")}">${id?"Update":"Create"}</button>`)}
Object.assign(CHG,{x8awav:el=>{if(!s5gate())return;const d=x8awD();d.availability=Object.assign({},d.availability||{},{[el.dataset.k]:+el.value});route()}});
Object.assign(ACT,{
 x8awed:el=>{if(!s5gate())return;x8awPanel(el.dataset.id)},
 x8awkb:el=>{const id=el.dataset.id;const w=(x8awAll().windows||[]).find(x=>x.id===id)||{};kbMenu(el,`${w.isDefault?"":`<button data-act="x8awdef" data-id="${esc(id)}">Make Default</button>`}<button data-act="x8awed" data-id="${esc(id)}">Edit</button><button data-act="x8awdel" data-id="${esc(id)}" style="color:var(--bad)">Delete</button>`)},
 x8awok:el=>{const id=el.dataset.id;const s=+document.getElementById("x8_aws").value,e=+document.getElementById("x8_awe").value,ds=document.getElementById("x8_awd").value.trim();
  if(!ds)return toast("Enter a description.",true);if(e<=s)return toast("End Hour has to be after Start Hour.",true);
  const d=x8awD();if(id){const w=d.windows.find(x=>x.id===id);Object.assign(w,{startTime:s,endTime:e,description:ds})}else d.windows.push({id:s5id(),startTime:s,endTime:e,description:ds,isDefault:!d.windows.filter(x=>!x.crmDeleted).length});
  document.getElementById("sx_panel")?.remove();route()},
 x8awdef:el=>{if(!s5gate())return;const d=x8awD();d.windows.forEach(w=>w.isDefault=w.id===el.dataset.id);route()},
 x8awdel:el=>{if(!s5gate())return;const d=x8awD();const w=d.windows.find(x=>x.id===el.dataset.id);if(!w)return;if(!confirm(`Delete the "${w.description}" arrival window?`))return;w.crmDeleted=true;if(w.isDefault){w.isDefault=false;const n=d.windows.find(x=>!x.crmDeleted);if(n)n.isDefault=true}route()},
 x8awsave:async()=>{if(!s5gate()||!ST.x8awd)return;const d=ST.x8awd;const av=d.availability||{};if(+av.endHour<=+av.startHour)return toast("End Hour has to be after Start Hour.",true);
  try{ST.x8awd=null;await api("setting_save",{key:"windows",value:(d.windows||[]).filter(w=>!w.crmDeleted).sort((a,b)=>(b.isDefault?1:0)-(a.isDefault?1:0)).map(w=>w.description).join("\n")});SET.windows=(d.windows||[]).filter(w=>!w.crmDeleted).map(w=>w.description).join("\n");await store(X8AW,d)}catch(e){ST.x8awd=d;fail(e)}}});

/* ---------- Fleet (trucks) ---------- */
const x8trAll=()=>{const e=edited(X8TR);return e?x8cl(e):x8cl(x8pd(X8TR,"/settings/trucks")||[])};
const x8trAct=t=>t.isActive!==false&&!(t.endOfServiceDate&&+t.endOfServiceDate<x8today());
OWN[X8TR]=async r=>{if(ST.x8cal&&ST.x8cal.k==="truck")return x8calendar();
 const f=ST.x8tf||{act:"active"};const q=(f.q||"").toLowerCase();const adm=isAdm();
 const rows=x8trAll().filter(t=>!t.crmDeleted).filter(t=>(f.act==="all"||(f.act==="inactive"?!x8trAct(t):x8trAct(t)))&&(!f.br||t.branchName===f.br)&&(!q||String(t.name).toLowerCase().includes(q))).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
 return `<div class="sx-card"><div class="sx-ch"><span class="sp"></span>${adm?`<a class="sx-lnk" data-act="x8tred" data-id="">⊕Add Truck</a>`:""}</div>
  <div class="sx-uf">${x8fbtn("x8trf",{active:"Active",inactive:"Inactive",all:"All"}[f.act||"active"],'data-k="act"')}${x8fbtn("x8trf",f.br||"All Branches",'data-k="br"')}<span class="sp"></span><input class="sx-us" placeholder="Search trucks..." value="${esc(f.q||"")}" data-chg="x8trq"></div>
  <table class="sx-t"><thead><tr><th>NAME</th><th>STATUS</th><th>BRANCH</th><th>LENGTH</th><th>CAPACITY</th><th>ATTRIBUTES</th><th style="width:30px"></th></tr></thead><tbody>
  ${rows.map(t=>`<tr><td>${adm?`<a class="sx-name" data-act="x8tred" data-id="${esc(t.id)}">${esc(t.name)}</a>`:esc(t.name)}</td><td><span class="x8-st ${x8trAct(t)?"on":""}">${x8trAct(t)?"Active":"Inactive"}</span></td><td>${esc(t.branchName||"--")}</td><td>${t.length?esc(t.length)+"ft":"--"}</td><td>${t.capacity?esc(t.capacity)+"cuft":"--"}</td><td>${(t.attributes||[]).map(a=>`<span class="x8-chip">${esc(a)}</span>`).join(" ")}</td><td><button class="sx-kb" data-act="x8trkb" data-id="${esc(t.id)}">⋮</button></td></tr>`).join("")||'<tr><td colspan="7" class="mut" style="text-align:center;padding:16px">No trucks match these filters.</td></tr>'}</tbody></table></div>
  <p class="mut sml">Saving a truck also updates the Dispatch board and the truck list used for estimate capacity. Smart Moving is not changed.</p>`};
HEAD[X8TR]=()=>ST.x8cal?false:" ";DESC[X8TR]=" ";
function x8trPanel(id){const t=id?x8trAll().find(x=>x.id===id):{name:"",branchName:x8br()[0],capacity:null,length:null,endOfServiceDate:null,isActive:true,attributes:[]};if(!t)return;const at=new Set(t.attributes||[]);
 const tags=(tagsOf().truck||[]).map(x=>x.name).filter(Boolean);(t.attributes||[]).forEach(a=>{if(!tags.includes(a))tags.push(a)});
 sidePanel(id?`${t.name} Settings`:"Add Truck",`<label class="sx-f">Truck Name *<input id="x8_tn" value="${esc(t.name||"")}" placeholder="Truck Name"></label>
  <label class="sx-f">Branch *${x8sel("x8_tb",x8br(),t.branchName)}</label>
  <label class="sx-f">Capacity<span class="x8-unit"><input id="x8_tc" type="number" min="0" value="${t.capacity??""}" placeholder="Capacity"><em>cuft</em></span></label>
  <label class="sx-f">Length<span class="x8-unit"><input id="x8_tl" type="number" min="0" value="${t.length??""}" placeholder="Length"><em>feet</em></span></label>
  <label class="sx-f">End of Service Date<span class="x8-unit"><input id="x8_te" type="date" value="${x8d8(t.endOfServiceDate)}"><em class="x8-clr" onclick="document.getElementById('x8_te').value=''">✕</em></span></label>
  <label class="sx-chk" style="margin:-4px 0 14px"><input type="checkbox" id="x8_toos" ${t.isActive===false?"checked":""}> Mark out of service indefinitely</label>
  <div class="x8-cks">${tags.map(a=>`<label class="sx-chk"><input type="checkbox" class="x8_tat" value="${esc(a)}" ${at.has(a)?"checked":""}> ${esc(a)}</label>`).join("")}</div>`,
  `<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="x8trok" data-id="${esc(id||"")}">${id?"Update":"Create"}</button>`)}
const x8trSync=async(list,t)=>{try{await restCall("crm_dispatch_resource_save",{p:{id:t.id,kind:"truck",name:String(t.name).trim(),attrs:{att:t.attributes||[],cap:t.capacity||null,len:t.length||null},end_date:x8d8(t.endOfServiceDate)||"",active:!t.crmDeleted&&x8trAct(t)}},true)}catch(_){}
 const cu=(SET.tariff&&SET.tariff.truck_cuft)||1500;const lines=list.filter(x=>!x.crmDeleted&&x8trAct(x)).map(x=>`${String(x.name).trim()} | ${x.capacity||cu}`).join("\n");
 if(lines){try{await api("setting_save",{key:"trucks",value:lines});SET.trucks=lines}catch(_){}}};
Object.assign(CHG,{x8trq:el=>{ST.x8tf=Object.assign({act:"active"},ST.x8tf||{},{q:el.value});route()}});
Object.assign(ACT,{
 x8trf:el=>{const k=el.dataset.k;const items=k==="act"?[["active","Active"],["inactive","Inactive"],["all","All"]]:[["","All Branches"],...x8br().map(b=>[b,b])];s6menu(el,items.map(([v,l])=>`<button data-act="x8trfs" data-k="${k}" data-v="${esc(v)}">${esc(l)}</button>`).join(""))},
 x8trfs:el=>{ST.x8tf=Object.assign({act:"active"},ST.x8tf||{},{[el.dataset.k]:el.dataset.v});route()},
 x8tred:el=>{if(!s5gate())return;x8trPanel(el.dataset.id)},
 x8trkb:el=>{const id=el.dataset.id;kbMenu(el,`${isAdm()?`<button data-act="x8tred" data-id="${esc(id)}">Edit</button>`:""}<button data-act="x8cal" data-k="truck" data-id="${esc(id)}">Calendar</button>${isAdm()?`<button data-act="x8trdel" data-id="${esc(id)}" style="color:var(--bad)">Delete</button>`:""}`)},
 x8trok:async el=>{const id=el.dataset.id;const g=i=>document.getElementById(i);const name=g("x8_tn").value.trim();if(!name)return toast("Enter the truck name.",true);
  const list=x8trAll();let t=id?list.find(x=>x.id===id):null;if(!t){t={id:s5id(),attributes:[]};list.push(t)}
  Object.assign(t,{name,branchName:g("x8_tb").value,capacity:g("x8_tc").value===""?null:+g("x8_tc").value,length:g("x8_tl").value===""?null:+g("x8_tl").value,endOfServiceDate:x8d8n(g("x8_te").value),isActive:!g("x8_toos").checked,attributes:[...document.querySelectorAll(".x8_tat:checked")].map(c=>c.value)});
  try{document.getElementById("sx_panel")?.remove();await x8trSync(list,t);await store(X8TR,list)}catch(e){fail(e)}},
 x8trdel:async el=>{if(!s5gate())return;const list=x8trAll();const t=list.find(x=>x.id===el.dataset.id);if(!t)return;if(!confirm(`Delete truck "${t.name}"? It is hidden in the CRM and taken off the Dispatch board. Smart Moving is not changed.`))return;t.crmDeleted=true;try{await x8trSync(list,t);await store(X8TR,list)}catch(e){fail(e)}}});

/* ---------- Truck / crew calendar (simple month view) ---------- */
function x8calendar(){const c=ST.x8cal;const now=new Date();const y=c.y||now.getFullYear(),m=c.m||now.getMonth()+1;
 let name="",outFrom=null,outAll=false,hire=null;
 if(c.k==="truck"){const t=x8trAll().find(x=>x.id===c.id)||{};name=t.name||"";outFrom=t.endOfServiceDate?+t.endOfServiceDate:null;outAll=t.isActive===false}
 else{const u=x8cmList().find(x=>x.id===c.id)||{};name=u.displayName||"";outFrom=u.terminationDate?+u.terminationDate:null;hire=u.hireDate?+u.hireDate:null}
 const first=new Date(y,m-1,1),days=new Date(y,m,0).getDate(),pad=first.getDay();const cells=[];for(let i=0;i<pad;i++)cells.push('<div class="x8-cd x8-off"></div>');
 for(let d=1;d<=days;d++){const n=y*10000+m*100+d;const out=outAll||(outFrom&&n>=outFrom)||(hire&&n<hire);const tod=n===x8today();cells.push(`<div class="x8-cd ${tod?"x8-tod":""}"><b>${d}</b>${out?`<span class="x8-out">${c.k==="truck"?"Out of service":"Not working"}</span>`:""}</div>`)}
 const mn=first.toLocaleString("en-US",{month:"long"});
 return `<div class="sx-edh"><a class="sx-back" data-act="x8calx">‹</a><b style="font-size:19px">${esc(name)} Calendar</b></div>
 <div class="sx-card"><div class="sx-ch"><button class="btn" data-act="x8calm" data-d="-1">‹</button><b style="margin:0 10px">${mn} ${y}</b><button class="btn" data-act="x8calm" data-d="1">›</button><span class="sp"></span><button class="btn" data-act="x8calm" data-d="0">Today</button></div>
 <div class="x8-cal">${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d=>`<div class="x8-cw">${d}</div>`).join("")}${cells.join("")}</div></div>
 <p class="mut sml">Shows when this ${c.k==="truck"?"truck is out of service":"crew member is not working"}. Jobs and crew events for each day are on the Dispatch board.</p>`}
Object.assign(ACT,{
 x8cal:el=>{ST.x8cal={k:el.dataset.k,id:el.dataset.id};route()},
 x8calx:()=>{ST.x8cal=null;route()},
 x8calm:el=>{const c=ST.x8cal;const n=new Date();let y=c.y||n.getFullYear(),m=c.m||n.getMonth()+1;const d=+el.dataset.d;if(!d){y=n.getFullYear();m=n.getMonth()+1}else{m+=d;if(m<1){m=12;y--}if(m>12){m=1;y++}}ST.x8cal=Object.assign({},c,{y,m});route()}});

/* ---------- Crew Members ---------- */
const x8cdet=id=>{const cd=SMS&&SMS["crew:details"];if(!cd)return {};const m=cd[id]?cd:(cd.data||{});return m[id]||{}};
const x8cmEd=()=>x8cl(edited(X8CM)||{p:{},added:[],notes:{}});
const x8cmList=()=>{const e=edited(X8CM)||{};const P=e.p||{};const base=(x8pd(X8CM,"/settings/users/crew")||[]).map(u=>Object.assign(x8cl(u),P[u.id]||{}));return base.concat((e.added||[]).map(u=>Object.assign(x8cl(u),P[u.id]||{}))).filter(u=>!u.crmDeleted)};
const x8roles=()=>(x8pd(X8CM,"/select-lists/crew-roles")||[{name:"Crew Foreman"},{name:"Crew Member"},{name:"Driver"}]).map(x=>x.name);
const x8ctype=role=>/foreman/i.test(role||"")?"Foreman":/driver/i.test(role||"")?"Driver":"Member";
const x8act=u=>!u.deactivated&&!(u.terminationDate&&+u.terminationDate<=x8today());
const x8acc=u=>{const a=u.userApplicationAccess||{};return a.crewMobileApplication?"full":a.crewMobileApplicationLite?"lite":"none"};
OWN[X8CM]=async r=>{if(ST.x8cal&&ST.x8cal.k==="crew")return x8calendar();if(ST.x8cm!=null)return x8cmEdit(ST.x8cm);
 const f=ST.x8cf||{act:"active"};const q=(f.q||"").toLowerCase();
 const rows=x8cmList().filter(u=>(!f.role||u.roleName===f.role)&&(!f.acc||x8acc(u)===f.acc)&&(f.act==="all"||(f.act==="inactive"?!x8act(u):x8act(u)))&&(!f.br||u.branchName===f.br)&&(!q||[u.displayName,u.email,u.mobileNumber,u.primaryMobileNumber,u.roleName].join(" ").toLowerCase().includes(q))).sort((a,b)=>String(a.displayName).localeCompare(String(b.displayName)));
 const per=25,pages=Math.max(1,Math.ceil(rows.length/per)),pg=Math.min(ST.x8cp||1,pages),sl=rows.slice((pg-1)*per,pg*per);
 const AL={"":"Access Type",full:"Crew Application",lite:"Crew Application (Lite)",none:"No Access"};
 return `<div class="sx-card"><div class="sx-uf">${x8fbtn("x8cmf",f.role||"All Roles",'data-k="role"')}${x8fbtn("x8cmf",AL[f.acc||""],'data-k="acc"')}${x8fbtn("x8cmf",{active:"Active",inactive:"Inactive",all:"All"}[f.act||"active"],'data-k="act"')}${x8fbtn("x8cmf",f.br||"All Branches",'data-k="br"')}<span class="sp"></span><input class="sx-us" placeholder="Search crew members..." value="${esc(f.q||"")}" data-chg="x8cmq"></div>
 <div class="tw"><table class="sx-t sx-ut"><thead><tr>${["NAME","STATUS","BRANCH","MOBILE","EMAIL","ROLE","CREW APP ACCESS","HIRE DATE","TERMINATION"].map(h=>`<th>${h}</th>`).join("")}<th style="width:28px"></th></tr></thead><tbody>
 ${sl.map(u=>`<tr><td><a class="sx-name" data-act="x8cmo" data-id="${esc(u.id)}">${esc(u.displayName||"--")}</a></td><td><span class="x8-st ${x8act(u)?"on":""}">${x8act(u)?"Active":"Inactive"}</span></td><td>${esc(u.branchName||"--")}</td><td>${esc(x8ph(u.mobileNumber||u.primaryMobileNumber)||"--")}</td><td>${esc(u.email||"--")}</td><td>${esc(u.roleName||"--")}</td><td>${x8acc(u)!=="none"?'<span class="sx-ck">✓</span>':""}</td><td>${x8md(u.hireDate)}</td><td>${x8md(u.terminationDate)}</td><td><button class="sx-kb" data-act="x8cmkb" data-id="${esc(u.id)}">⋮</button></td></tr>`).join("")||'<tr><td colspan="10" class="mut" style="text-align:center;padding:16px">No crew members match these filters.</td></tr>'}</tbody></table></div>
 <div class="sx-pg"><a data-act="x8cmpg" data-p="${pg-1}">« Previous</a>${Array.from({length:pages},(_,i)=>`<a class="${i+1===pg?"on":""}" data-act="x8cmpg" data-p="${i+1}">${i+1}</a>`).join("")}<a data-act="x8cmpg" data-p="${pg+1}">Next »</a></div>
 <p class="mut sml" style="text-align:center;margin:0">${rows.length?(pg-1)*per+1:0} - ${(pg-1)*per+sl.length} of ${rows.length} Results</p></div>
 <p class="mut sml">Saving a crew member also updates the Dispatch board. Smart Moving is not changed, and nobody is texted or emailed.</p>`};
HEAD[X8CM]=()=>ST.x8cm!=null||ST.x8cal?false:(isAdm()?`<button class="btn pri" data-act="x8cmo" data-id="">+ Add Crew Member</button>`:" ");DESC[X8CM]=" ";
const X8PCT=[["movingLabor","Moving Labor"],["packingLabor","Packing Labor"],["transportation","Transportation"],["materials","Materials"],["services","Services"],["valuation","Valuation"],["tripFees","Trip Fees"],["fuelSurchargeFees","Fuel Surcharge Fees"],["prepaidStorage","Prepaid Storage"],["warehouseHandling","Warehouse Handling"],["tripAndTravel","Trip And Travel"],["bulkyItem","Bulky Item"],["shuttleFee","Shuttle Fee"],["storageInTransit","Storage In Transit"],["tips","Tips"],["split","Split"]];
const X8LEG=[["travelTimeFees","Travel Time Fees"],["truckFees","Truck Fees"],["otherFees","Other Fees"]];
function x8cmEdit(id){const base=id?x8cmList().find(x=>x.id===id):null;if(id&&!base){ST.x8cm=null;return "<p class='mut'>Crew member not found.</p>"}
 const det=id?(x8cdet(id).u||{}):{};const e=x8cmEd();const x=Object.assign({},det,base||{roleName:"Crew Member",branchName:x8br()[0],userApplicationAccess:{}},(e.p||{})[id]||{},(ST.x8tmp||{})[id||""]||{});
 delete x.driversLicenseNumber;delete x.birthday;
 const v=k=>x[k]==null?"":x[k];const tab=ST.x8ct||"general";const T=(k,l)=>`<a class="sx-tab ${tab===k?"on":""}" data-act="x8ctab" data-k="${k}">${l}</a>`;const pane=(k,h)=>`<div class="sx-upane" data-pane="${k}" style="${tab===k?"":"display:none"}">${h}</div>`;
 const inp=(k,l,o={})=>`<label class="sx-f ${o.w?"sx-w":""}">${esc(l)}${o.req?" *":""}${o.tip?TIP(o.tip):""}<input data-x8="${k}" ${o.t==="date"?'data-t8="d8"':""} type="${o.t||"text"}" value="${esc(o.t==="date"?x8d8(v(k)):k.match(/Number$/)&&!/employee/i.test(k)?String(v(k)).replace(/^\+1/,""):v(k))}" placeholder="${esc(o.ph||l)}"></label>`;
 const sel=(k,l,opts,o={})=>`<label class="sx-f">${esc(l)}${o.req?" *":""}<select data-x8="${k}">${o.req?"":'<option value="">Not Set</option>'}${opts.map(op=>{const [val,lab]=Array.isArray(op)?op:[op,op];return `<option value="${esc(val)}" ${String(val)===String(v(k))?"selected":""}>${esc(lab)}</option>`}).join("")}</select></label>`;
 const off=(l,why)=>`<label class="sx-f">${esc(l)}<input disabled value="" placeholder="${esc(why||"Not stored in the CRM")}"></label>`;
 const acc=x.userApplicationAccess||{};const tg=(k,on)=>`<label class="sx-tog"><input type="checkbox" data-x8="${k}" data-t8="b" ${on?"checked":""}><i></i></label>`;
 const phones=x.secondaryPhoneNumbers||[];const ptype=["Mobile","Home","Work","Other"];
 const general=`<div class="sx-card"><div class="sx-ch"><b>Application Access</b><span class="sp"></span><span class="mut sml" style="margin-right:10px">39 Crew App Lite Licenses Remaining</span><button class="btn" data-act="x8lic">Get more licenses (0/0)</button></div>
  <div class="sx-acc"><span><b>Crew Application</b></span>${tg("userApplicationAccess.crewMobileApplication",acc.crewMobileApplication)}</div><div class="sx-acc" style="margin-top:8px"><span><b>Crew Application (Lite)</b></span>${tg("userApplicationAccess.crewMobileApplicationLite",acc.crewMobileApplicationLite)}</div></div>
  <div class="sx-card"><div class="sx-ch"><b>Contact Info</b></div><div class="sx-grid2">${inp("displayName","Name",{req:1})}${inp("title","Title")}${inp("preferredName","Preferred Name",{tip:"Shown on the Dispatch board and crew app instead of the full name"})}${inp("email","Email",{t:"email"})}</div>
  <div class="x8-ph"><label class="sx-f">Phone Number<input data-x8="mobileNumber" value="${esc(String(v("mobileNumber")||v("primaryMobileNumber")).replace(/^\+1/,""))}" placeholder="Phone Number"></label><label class="sx-f">Type<select disabled><option>Mobile</option></select></label><span></span></div>
  ${phones.map((p,i)=>`<div class="x8-ph"><label class="sx-f"><input data-x8="secondaryPhoneNumbers.${i}.number" value="${esc(String(p.number||p.phoneNumber||"").replace(/^\+1/,""))}" placeholder="Phone Number"></label><label class="sx-f">${x8sel("",ptype,p.type||p.phoneType||"Mobile",`data-x8="secondaryPhoneNumbers.${i}.type"`)}</label><button class="sx-kb" data-act="x8phx" data-i="${i}" title="Remove">✕</button></div>`).join("")}
  <a class="sx-lnk" data-act="x8phadd" style="display:inline-block;margin:0 0 10px">⊕ Add Phone Number</a>
  <div class="sx-grid2">${inp("contactStreet","Street",{w:1})}</div><div class="sx-grid3">${inp("contactCity","City")}${inp("contactState","State/Province")}${inp("contactZip","Zip/Postal Code")}</div></div>
  <div class="sx-card"><div class="sx-ch"><b>Emergency Contact</b></div><div class="sx-grid2">${inp("emergencyContactName","Name")}${inp("emergencyContactRelationship","Relationship")}${inp("emergencyContactStreet","Street",{w:1})}</div><div class="sx-grid3">${inp("emergencyContactCity","City")}${inp("emergencyContactState","State/Province")}${inp("emergencyContactZip","Zip/Postal Code")}</div>
  <div class="sx-grid2"><label class="sx-f">Phone Number<input data-x8="emergencyContactPhone" value="${esc(String(v("emergencyContactPhone")||((x.emergencyContactPhoneNumbers||[])[0]||{}).number||"").replace(/^\+1/,""))}" placeholder="Phone Number"></label></div></div>`;
 const bgAuto=!!x.remindMeAutomatically;
 const emp=`<div class="sx-card"><div class="sx-ch"><b>Employment Info</b></div><div class="sx-grid2">${sel("roleName","Role",x8roles(),{req:1})}${inp("employeeNumber","Employee Number")}${sel("branchName","Branch",x8br(),{req:1})}${sel("employmentType","Employment Type",["Employee","Contractor"])}${sel("employmentSchedule","Employment Schedule",["Full time","Part time","Seasonal"])}<span></span>${inp("hireDate","Hire Date",{t:"date"})}${inp("terminationDate","Termination Date",{t:"date"})}${off("Date of Birth")}</div>
  <div class="sx-photo"><div class="sx-ph0">👤</div><button class="btn" disabled title="Photos stay in Smart Moving for now">Upload Photo</button></div></div>
  <div class="sx-card"><div class="sx-ch"><b>Driver License Info</b></div><div class="sx-grid2">${off("Drivers License Number")}${inp("licenseClass","License Class",{ph:"Class"})}${inp("driversLicenseExpires","Driver License Expires",{t:"date"})}${inp("physicalExpirationDate","Physical Expiration Date",{t:"date"})}</div></div>
  <div class="sx-card"><div class="sx-ch"><b>Payroll Detail</b></div><div class="sx-grid2">${sel("payType","Pay Type",["Hourly","Salary","Commission only","Hourly plus commission"])}${inp("reviewDate","Review Date",{t:"date"})}</div></div>
  <div class="sx-card"><div class="sx-ch"><b>Background Check</b></div><div class="sx-grid2">${sel("backgroundCheckStatus","Status",["Pending","Cleared","Flagged","Rejected","Expired"])}${inp("backgroundCheckProvider","Provider")}${inp("lastBackgroundCheckDate","Last Check Date",{t:"date"})}</div>
   <div class="sx-acc"><span><b>Remind me automatically</b><br><span class="mut sml">We'll calculate the next check date for you based on how often you want to recheck.</span></span>${tg("remindMeAutomatically",bgAuto)}</div>
   <div class="sx-grid2" style="margin-top:10px">${bgAuto?`<label class="sx-f">Recheck every<input data-x8="backgroundCheckIntervalCount" type="number" min="1" value="${esc(v("backgroundCheckIntervalCount"))}" placeholder="Count"></label>${sel("backgroundCheckIntervalUnit","Unit",["Months","Years"])}`:inp("nextBackgroundCheckDate","Or set the next check date yourself",{t:"date"})}
   <label class="sx-f sx-w">Notes<textarea data-x8="crmBackgroundCheckNotes" rows="3" placeholder="Optional notes about this background check">${esc(v("crmBackgroundCheckNotes"))}</textarea></label></div></div>
  <div class="sx-card"><div class="sx-ch"><b>Custom Attributes</b></div><div class="x8-cks">${(tagsOf().crew||[]).filter(t=>!t.isStatic).map(t=>`<label class="sx-chk"><input type="checkbox" class="x8_cat" value="${esc(t.name)}" ${(x.attributes||[]).includes(t.name)?"checked":""}> ${esc(t.name)}</label>`).join("")||'<span class="mut sml">No crew tags yet. Add them in Tags.</span>'}</div></div>`;
 const lab=x.laborV2||x.labor||{};const pr=(k,l)=>{const o=x[k]||{};return `<div class="x8-crow"><span>${tg(k+".isPaid",o.isPaid)}</span><b>${esc(l)}</b>${k==="tripFees"?`<select data-x8="tripFees.method"><option value="Percentage" ${o.method!=="Hours"?"selected":""}>Percentage (%)</option><option value="Hours" ${o.method==="Hours"?"selected":""}>Addt'l Hours</option></select><input data-x8="tripFees.${o.method==="Hours"?"hours":"percentage"}" data-t8="n" value="${esc((o.method==="Hours"?o.hours:o.percentage)??"")}" placeholder="${o.method==="Hours"?"Hours":"Rate"}">`:`<span class="mut">Percentage (%)</span><input data-x8="${k}.percentage" data-t8="n" value="${esc(o.percentage??"")}" placeholder="Rate">`}</div>`};
 const com=`<div class="sx-card"><div class="x8-crow"><span>${tg("laborV2.isPaid",lab.isPaid)}</span><b>Labor</b><select data-x8="laborV2.method"><option value="Hourly">Hourly ($)</option><option value="Percentage" ${lab.method==="Percentage"?"selected":""}>Percentage (%)</option></select><input data-x8="laborV2.hourlyRate" data-t8="n" value="${esc(lab.hourlyRate??"")}" placeholder="Rate"></div>
  <div class="x8-roles">${[["crewHourlyRate","Crew Member"],["foremanHourlyRate","Crew Foreman"],["driverHourlyRate","Driver"]].map(([k,l])=>`<label class="sx-f">${l}<span class="x8-unit"><em style="left:8px;right:auto">$</em><input data-x8="laborV2.${k}" data-t8="n" value="${esc(lab[k]??"")}" placeholder="Rate" style="padding-left:20px"></span></label>`).join("")}</div>
  ${X8PCT.map(([k,l])=>pr(k,l)).join("")}</div>
  <div class="sx-card"><p class="mut sml" style="margin:0 0 6px">These settings only apply to version 1.0 opportunities.</p><div class="sx-ch"><b>Legacy Compensation</b></div>${X8LEG.map(([k,l])=>pr(k,l)).join("")}</div>`;
 const notes=[...((x8cdet(id).notes)||[]),...(((e.notes||{})[id])||[])];
 const nt=`<div class="sx-card"><div class="sx-ch"><b>Notes</b></div><label class="sx-f">Add Note<textarea id="x8_note" rows="3" placeholder="Add Note"></textarea></label><button class="btn pri" data-act="x8note" data-id="${esc(id)}" style="margin:8px 0 12px" ${id?"":"disabled title='Save the crew member first'"}>Add Note</button>
  ${notes.length?notes.slice().reverse().map(n=>`<div class="x8-note"><p>${esc(n.text||n.note||n.body||n.content||"")}</p><small class="mut">${esc(n.by||n.createdBy||n.userName||"")} ${s5s(n.at||n.createdAtUtc||n.createdAt||n.date)}</small></div>`).join(""):'<p class="mut">No notes available.</p>'}</div>`;
 return `<div class="sx-uedit x8-cm"><div class="sx-edh"><a class="sx-back" data-act="x8cmback">‹</a><b style="font-size:19px">${id?"Edit "+esc(x.displayName||""):"Add Crew Member"}</b><span class="sp"></span><button class="btn sx-save" data-act="x8cmsave" data-id="${esc(id||"")}">Save</button></div>
  <div class="sx-tabs">${T("general","General")}${T("employee","Employee Info")}${T("comp","Compensation")}${T("notes","Notes")}</div>${pane("general",general)}${pane("employee",emp)}${pane("comp",com)}${pane("notes",nt)}
  <p class="mut sml">Saving changes the CRM and the Dispatch board only. Smart Moving is not changed. The driver's license number and date of birth are not kept in the CRM.</p></div>`}
const x8set=(o,p,val)=>{const ks=p.split(".");let a=o;ks.slice(0,-1).forEach((k,i)=>{if(a[k]==null||typeof a[k]!=="object")a[k]=/^\d+$/.test(ks[i+1])?[]:{};a=a[k]});a[ks[ks.length-1]]=val};
const x8read=(root,base)=>{const o=x8cl(base||{});root.querySelectorAll("[data-x8]").forEach(el=>{const t=el.dataset.t8;let val=t==="b"?el.checked:t==="d8"?x8d8n(el.value):t==="n"?(el.value===""?null:Number(el.value)):el.value.trim();if(val===""&&t!=="b")val=null;x8set(o,el.dataset.x8,val)});return o};
Object.assign(CHG,{x8cmq:el=>{ST.x8cf=Object.assign({act:"active"},ST.x8cf||{},{q:el.value});ST.x8cp=1;route()}});
document.addEventListener("input",e=>{if(e.target.closest&&e.target.closest(".x8-cm"))ST.x8dirty=true},true);
document.addEventListener("change",e=>{if(e.target.closest&&e.target.closest(".x8-cm"))ST.x8dirty=true},true);
const x8leave=fn=>{if(!ST.x8dirty)return fn();modal(`<h2>You have unsaved changes</h2><p>If you leave now, your changes will be lost.</p><div class="row" style="justify-content:flex-end;gap:8px"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn pri" id="x8_lv">Yes, Proceed</button></div>`);setTimeout(()=>{const b=document.getElementById("x8_lv");if(b)b.onclick=()=>{closeModal();ST.x8dirty=false;fn()}},0)};
Object.assign(ACT,{
 x8cmf:el=>{const k=el.dataset.k;const items=k==="role"?[["","All Roles"],...x8roles().map(r=>[r,r])]:k==="acc"?[["","All Access Types"],["full","Crew Application"],["lite","Crew Application (Lite)"],["none","No Access"]]:k==="act"?[["active","Active"],["inactive","Inactive"],["all","All"]]:[["","All Branches"],...x8br().map(b=>[b,b])];
  s6menu(el,items.map(([v,l])=>`<button data-act="x8cmfs" data-k="${k}" data-v="${esc(v)}">${esc(l)}</button>`).join(""))},
 x8cmfs:el=>{ST.x8cf=Object.assign({act:"active"},ST.x8cf||{},{[el.dataset.k]:el.dataset.v});ST.x8cp=1;route()},
 x8cmpg:el=>{const p=+el.dataset.p;if(p<1)return;ST.x8cp=p;route()},
 x8cmo:el=>{if(el.dataset.id===""&&!s5gate())return;ST.x8cm=el.dataset.id||"";ST.x8ct="general";ST.x8dirty=false;ST.x8tmp={};route()},
 x8cmback:()=>x8leave(()=>{ST.x8cm=null;ST.x8tmp={};route()}),
 x8ctab:el=>{ST.x8ct=el.dataset.k;document.querySelectorAll("#view .x8-cm .sx-upane").forEach(p=>p.style.display=p.dataset.pane===el.dataset.k?"":"none");document.querySelectorAll("#view .x8-cm .sx-tabs .sx-tab").forEach(t=>t.classList.toggle("on",t.dataset.k===el.dataset.k))},
 x8cmkb:el=>{const id=el.dataset.id;kbMenu(el,`<button data-act="x8cmo" data-id="${esc(id)}">Edit</button><button data-act="x8cal" data-k="crew" data-id="${esc(id)}">Calendar</button><button data-act="x8pw" data-id="${esc(id)}">Change Password</button>`)},
 x8pw:el=>{const u=x8cmList().find(x=>x.id===el.dataset.id)||{};sidePanel("Change Password",`<p class="sml">${esc(u.displayName||"")}</p><label class="sx-f">New Password<input type="password" disabled placeholder="New Password"></label><label class="sx-f">Confirm Password<input type="password" disabled placeholder="Confirm Password"></label><p class="mut sml">Crew passwords belong to the crew app, which still runs in Smart Moving. The CRM doesn't keep crew passwords, so nothing is changed here.</p>`,`<button class="btn" data-act="sxclose">Close</button>`)},
 x8lic:()=>sidePanel("Crew App Lite Licenses",`<p class="sml">Smart Moving shows 39 Crew App Lite licenses remaining. Licenses are bought in Smart Moving's billing, which the CRM never changes.</p>`,`<button class="btn" data-act="sxclose">Close</button>`),
 x8phadd:()=>{const root=document.querySelector("#view .x8-cm");const d=x8read(root,{});d.attributes=[...root.querySelectorAll(".x8_cat:checked")].map(c=>c.value);d.secondaryPhoneNumbers=(d.secondaryPhoneNumbers||[]).concat([{number:"",type:"Mobile"}]);ST.x8tmp=Object.assign({},ST.x8tmp||{},{[ST.x8cm||""]:d});x8redraw()},
 x8phx:el=>{const root=document.querySelector("#view .x8-cm");const d=x8read(root,{});d.attributes=[...root.querySelectorAll(".x8_cat:checked")].map(c=>c.value);(d.secondaryPhoneNumbers||[]).splice(+el.dataset.i,1);ST.x8tmp=Object.assign({},ST.x8tmp||{},{[ST.x8cm||""]:d});x8redraw()},
 x8cmsave:async el=>{if(!s5gate())return;const id=el.dataset.id;const root=document.querySelector("#view .x8-cm");const d=x8read(root,{});d.attributes=[...root.querySelectorAll(".x8_cat:checked")].map(c=>c.value);
  if(d.secondaryPhoneNumbers)d.secondaryPhoneNumbers=d.secondaryPhoneNumbers.filter(p=>p&&p.number);
  if(!d.displayName)return toast("Enter the crew member's name.",true);if(!d.roleName)return toast("Pick a role.",true);if(!d.branchName)return toast("Pick a branch.",true);
  delete d.driversLicenseNumber;delete d.birthday;d.crewType=x8ctype(d.roleName);
  const e=x8cmEd();e.p=e.p||{};e.added=e.added||[];let rid=id;
  if(!id){rid=s5id();e.added.push({id:rid,createdAtUtc:new Date().toISOString()})}
  e.p[rid]=Object.assign({},e.p[rid]||{},d);if(ST.x8tmp)delete ST.x8tmp[id||""];
  try{await restCall("crm_dispatch_resource_save",{p:{id:rid,kind:"crew",name:d.displayName,crew_type:d.crewType,end_date:x8d8(d.terminationDate)||"",active:x8act(d)}},true)}catch(err){toast("Saved, but the Dispatch board was not updated: "+(err.message||err),true)}
  ST.x8dirty=false;ST.x8cm=rid;try{await store(X8CM,e)}catch(err){fail(err)}},
 x8note:async el=>{if(!s5gate())return;const id=el.dataset.id;const t=document.getElementById("x8_note").value.trim();if(!t)return toast("Type a note first.",true);
  const root=document.querySelector("#view .x8-cm");if(root){const d=x8read(root,{});d.attributes=[...root.querySelectorAll(".x8_cat:checked")].map(c=>c.value);ST.x8tmp=Object.assign({},ST.x8tmp||{},{[id]:d})}
  const e=x8cmEd();e.notes=e.notes||{};(e.notes[id]=e.notes[id]||[]).push({text:t,by:(BOOT.me&&BOOT.me.name)||"",at:new Date().toISOString()});const dirty=ST.x8dirty;try{await s6quiet(X8CM,e);ST.x8dirty=dirty;x8redraw()}catch(err){fail(err)}}});
/* redraw the edit page keeping typed values (phone rows added/removed) */
function x8redraw(){const root=document.querySelector("#view .x8-cm");if(!root)return route();root.outerHTML=x8cmEdit(ST.x8cm||"");ST.x8dirty=true}
/* ---------- Capacity (autosave, radios) ---------- */
OWN[X8CP]=async r=>{const v=cur(r)||{};const adm=isAdm();const cc=v.selectedCapacityCalculation||"ByDispatchSlotHours";const cb=v.crmCrewBasis||"All";const fl=v.foremanLabel||"Crew Foreman",dl=v.driverLabel||"Driver";
 const rad=(name,val,on,title,desc,ex)=>`<label class="x8-rad"><input type="radio" name="x8_${name}" data-chg="x8cap" data-k="${name}" value="${val}" ${on?"checked":""} ${adm?"":"disabled"}><span><b>${title}</b>${desc?`<p>${desc}</p>`:""}${ex?`<p class="mut">${ex}</p>`:""}</span></label>`;
 const aw=`<a class="sx-lnk" data-act="sxgo" data-r="arrival-windows">configured arrival windows</a>`;
 return `<div class="sx-card x8-cap"><h3 class="sx6-ct">Capacity Calculations</h3>
  ${rad("selectedCapacityCalculation","ByCrewMembers",cc==="ByCrewMembers","Crew Member Capacity",`Hours available will be calculated based on the availability of crew members and the ${aw}`)}
  ${cc==="ByCrewMembers"?`<div class="x8-sub">${rad("crmCrewBasis","All",cb==="All",`By All Crew Members (includes ${esc(fl)} and ${esc(dl)})`,"","Ex: 10 total crew members available X 8 hour work day = 80 available hours daily")}${rad("crmCrewBasis","Foreman",cb==="Foreman","By "+esc(fl),"","Ex: 10 total crew foremans available X 8 hour work day = 80 available hours daily")}${rad("crmCrewBasis","Driver",cb==="Driver","By "+esc(dl),"","Ex: 10 total drivers available X 8 hour work day = 80 available hours daily")}</div>`:""}
  ${rad("selectedCapacityCalculation","ByTrucks",cc==="ByTrucks","Truck Capacity",`Hours available will be calculated based on the availability of trucks and the ${aw}`,"Ex: 8 trucks available X 8 hour work day = 64 available hours daily")}
  ${rad("selectedCapacityCalculation","ByDispatchSlotHours",cc==="ByDispatchSlotHours","Dispatch Slot Hours","Booked percentage will be calculated using scheduled hours against the hours available in dispatch slots")}</div>
 <div class="sx-card x8-cap"><h3 class="sx6-ct">Resource Display</h3><p class="x8-l">Resource Job Types</p>
  ${rad("selectedResourcesToAccountFor","ScheduledJobsOnly",(v.selectedResourcesToAccountFor||"ScheduledJobsOnly")==="ScheduledJobsOnly","Count resources from scheduled jobs and crew events","Only jobs on the Dispatch board and crew events that take capacity count against resources.")}
  ${rad("selectedResourcesToAccountFor","AllJobs",v.selectedResourcesToAccountFor==="AllJobs","Count resources from scheduled jobs, booked jobs, held jobs and crew events","Booked and held jobs that are not on the board yet also count against resources.")}
  <p class="x8-l">Resource Display Mode</p>
  ${rad("selectedResourceCount","ByAvailableResources",(v.selectedResourceCount||"ByAvailableResources")==="ByAvailableResources","Display a count of resources available","Show the number of resources currently free.","🚚 2 = 2 Trucks Available")}
  ${rad("selectedResourceCount","ByReservedResources",v.selectedResourceCount==="ByReservedResources","Display a count of resources reserved","Show the number of resources currently being used on a scheduled job and crew events that take capacity.","🚚 2 = 2 Trucks Reserved")}
  <p class="x8-l">Trip Resources</p><label class="sx-chk"><input type="checkbox" data-chg="x8capb" data-k="excludeTripResources" ${v.excludeTripResources?"checked":""} ${adm?"":"disabled"}> Exclude trip-planning tagged resources from capacity calculations</label></div>
 <p class="mut sml">Changes save as you pick them. Smart Moving is not changed.</p>`};
HEAD[X8CP]=()=>" ";DESC[X8CP]=" ";
Object.assign(CHG,{x8cap:async el=>{if(!s5gate())return;const v=x8cl(cur(X8CP)||{});v[el.dataset.k]=el.value;if(el.dataset.k==="selectedCapacityCalculation")v.calculationByCrew=el.value==="ByCrewMembers";try{await store(X8CP,v)}catch(e){fail(e)}},
 x8capb:async el=>{if(!s5gate())return;const v=x8cl(cur(X8CP)||{});v[el.dataset.k]=el.checked;try{await store(X8CP,v)}catch(e){fail(e)}}});

/* ---------- Crew Event Templates ---------- */
const x8ceAll=()=>x8cl(cur(X8CE)||[]);
const x8hm=m=>{m=+m||0;const h=Math.floor(m/60),mm=m%60;return h+"h"+(mm?" "+mm+"m":"")};
const x8t12=s=>{if(!s)return"--";const [h,m]=String(s).split(":").map(Number);return x8h12(h+(m||0)/60)};
OWN[X8CE]=async r=>{const L=x8ceAll().filter(t=>!t.isDeleted);const adm=isAdm();
 return `<div class="sx-card"><div class="sx-ch" style="border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:10px"><b style="font-weight:500">Templates</b><span class="sp"></span>${adm?`<a class="sx-lnk" data-act="x8ceed" data-id="">⊕Add Template</a>`:""}</div>
 <table class="sx-t"><thead><tr><th>TITLE</th><th>DURATION</th><th>START TIME</th><th>REDUCE CAPACITY</th><th>COLOR</th><th style="width:30px"></th></tr></thead><tbody>
 ${L.map(t=>`<tr><td>${esc(t.title)}</td><td>${x8hm(t.duration)}</td><td>${x8t12(t.startTime)}</td><td>${t.reduceCapacity?"Yes":"No"}</td><td><i class="x8-dot" style="background:${esc(t.color||"#ccc")}"></i></td><td>${adm?`<button class="sx-kb" data-act="x8cekb" data-id="${esc(t.id)}">⋮</button>`:""}</td></tr>`).join("")||'<tr><td colspan="6" class="mut" style="text-align:center;padding:16px">No templates yet.</td></tr>'}</tbody></table></div>
 <p class="mut sml">Templates are used when adding a crew event on the Dispatch board. Smart Moving is not changed.</p>`};
HEAD[X8CE]=()=>" ";DESC[X8CE]=" ";
function x8cePanel(id){const t=id?x8ceAll().find(x=>x.id===id):{title:"",color:"#fbd75b",reduceCapacity:false,startTime:"",duration:0,defaultCustomHourlyRate:0,notes:""};if(!t)return;
 const tms=['<option value="">+ Add Time</option>'];for(let q=0;q<96;q++){const h=Math.floor(q/4),m=(q%4)*15;const s=String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+":00";tms.push(`<option value="${s}" ${t.startTime===s?"selected":""}>${x8h12(h+m/60)}</option>`)}
 const dh=Math.floor((+t.duration||0)/60),dm=(+t.duration||0)%60;
 sidePanel(id?"Edit Template":"Add Template",`<label class="sx-f">Title *<input id="x8_ct" value="${esc(t.title||"")}" placeholder="Title"></label>
  <div class="sx-f">Event Color *<div class="x8-sw">${GCOL.map(c=>`<button type="button" class="${String(t.color).toLowerCase()===c.toLowerCase()?"on":""}" style="background:${c}" data-c="${c}" onclick="this.parentNode.querySelectorAll('button').forEach(b=>b.classList.remove('on'));this.classList.add('on')"></button>`).join("")}</div></div>
  <div class="sx-acc" style="margin-bottom:12px"><span><b>Reduce Capacity</b><br><span class="mut sml">The event takes the crew member's time out of the day's capacity.</span></span><label class="sx-tog"><input type="checkbox" id="x8_crc" ${t.reduceCapacity?"checked":""}><i></i></label></div>
  <label class="sx-f">Start Time *<select id="x8_cs">${tms.join("")}</select></label>
  <div class="sx-f">Duration *<div class="x8-dur"><input id="x8_cdh" type="number" min="0" max="24" value="${dh}"><em>h</em><select id="x8_cdm">${[0,15,30,45].map(m=>`<option value="${m}" ${dm===m?"selected":""}>${m}</option>`).join("")}</select><em>m 🕒</em></div></div>
  <label class="sx-f">Starting Rate *<span class="x8-unit"><em style="left:8px;right:auto">$</em><input id="x8_cr" type="number" min="0" step="0.01" value="${t.defaultCustomHourlyRate??0}" style="padding-left:20px"></span></label>
  <label class="sx-f">Notes<textarea id="x8_cn" rows="3" placeholder="Notes">${esc(t.notes||"")}</textarea></label>`,
  id?`<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="x8ceok" data-id="${esc(id)}">Update</button>`:`<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" data-act="x8ceok" data-id="">Create</button><button class="btn pri" data-act="x8ceok" data-id="" data-more="1">Create and Add Another</button>`)}
Object.assign(ACT,{
 x8ceed:el=>{if(!s5gate())return;x8cePanel(el.dataset.id)},
 x8cekb:el=>{const id=el.dataset.id;kbMenu(el,`<button data-act="x8ceed" data-id="${esc(id)}">Edit</button><button data-act="x8cedel" data-id="${esc(id)}" style="color:var(--bad)">Delete</button>`)},
 x8ceok:async el=>{const g=i=>document.getElementById(i);const id=el.dataset.id;const title=g("x8_ct").value.trim();const st=g("x8_cs").value;const dur=(+g("x8_cdh").value||0)*60+(+g("x8_cdm").value||0);const rate=g("x8_cr").value;
  const col=(document.querySelector(".x8-sw button.on")||{}).dataset?.c;
  if(!title)return toast("Enter a title.",true);if(!col)return toast("Pick an event color.",true);if(!st)return toast("Pick a start time.",true);if(!dur)return toast("Set a duration.",true);if(rate===""||+rate<0)return toast("Enter a starting rate (0 or more).",true);
  const L=x8ceAll();let t=id?L.find(x=>x.id===id):null;if(!t){t={id:s5id(),isDeleted:false};L.push(t)}
  Object.assign(t,{title,color:col,reduceCapacity:g("x8_crc").checked,startTime:st,duration:dur,defaultCustomHourlyRate:+rate,notes:g("x8_cn").value});
  try{document.getElementById("sx_panel")?.remove();await store(X8CE,L);if(el.dataset.more)x8cePanel("")}catch(e){fail(e)}},
 x8cedel:async el=>{if(!s5gate())return;const L=x8ceAll();const t=L.find(x=>x.id===el.dataset.id);if(!t)return;if(!confirm(`Delete the "${t.title}" template?`))return;t.isDeleted=true;try{await store(X8CE,L)}catch(e){fail(e)}}});
window.crmCrewEventTemplates=()=>x8ceAll().filter(t=>!t.isDeleted);
{const g=ACT.sxgo;ACT.sxgo=el=>{ST.x8cm=null;ST.x8cal=null;ST.x8awd=null;ST.x8tmp={};ST.x8dirty=false;return g(el)}}
/* ===== v9: Claims lists (Statuses, Commodities, Complaint Types, Settlement Types) like Smart Moving ===== */
const X9L={"claims/statuses":["STATUS","Status"],"claims/commodities":["COMMODITY","Commodity"],"claims/complaint-types":["COMPLAINT TYPE","Complaint Type"],"claims/settlement-types":["SETTLEMENT TYPE","Settlement Type"]};
const x9all=r=>JSON.parse(JSON.stringify(cur(r)||[])).sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0));
Object.keys(X9L).forEach(r=>{const [col,one]=X9L[r];
 OWN[r]=async rr=>{const L=x9all(rr).filter(x=>!x.crmDeleted);const adm=isAdm();
  return `<div class="sx-card" style="max-width:420px"><div class="sx-ch" style="border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:10px"><span class="sp"></span>${adm?`<a class="sx-lnk" data-act="x9ed" data-r="${esc(rr)}" data-id="">⊕ Add ${esc(one)}</a>`:""}</div>
  <table class="sx-t"><thead><tr><th>${col}</th><th style="width:70px">DEFAULT</th><th style="width:30px"></th></tr></thead><tbody>
  ${L.map(x=>`<tr draggable="${adm}" data-id="${esc(x.id)}" data-r="${esc(rr)}" class="x9-row"><td><span class="sx-g">☰</span> ${x.isReadOnly||!adm?esc(x.name):`<a class="sx-name" data-act="x9ed" data-r="${esc(rr)}" data-id="${esc(x.id)}">${esc(x.name)}</a>`}</td><td>${x.isDefault?'<span class="sx-ck">✓</span>':""}</td><td>${x.isDefault||!adm?"":`<button class="sx-kb" data-act="x9kb" data-r="${esc(rr)}" data-id="${esc(x.id)}">⋮</button>`}</td></tr>`).join("")||'<tr><td colspan="3" class="mut">None yet</td></tr>'}</tbody></table></div>
  <p class="mut sml">Drag rows to change the order. Changes save right away in the CRM. Smart Moving is not changed.</p>`};
 HEAD[r]=()=>" ";DESC[r]=" "});
function x9panel(r,id){const one=X9L[r][1];const x=id?x9all(r).find(z=>z.id===id):{name:""};if(!x)return;
 sidePanel(`${id?"Edit":"Add"} ${one}`,`<label class="sx-f">Name *<input id="x9_n" maxlength="100" value="${esc(x.name||"")}" placeholder="Name" onkeydown="if(event.key==='Enter')document.getElementById('x9_ok').click()"></label>`,
 `<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" id="x9_ok" data-act="x9ok" data-r="${esc(r)}" data-id="${esc(id||"")}">${id?"Update":"Create"}</button>`)}
const x9save=async(r,L)=>{L.forEach((x,i)=>x.sortOrder=i+1);await store(r,L)};
Object.assign(ACT,{
 x9ed:el=>{if(!s5gate())return;x9panel(el.dataset.r,el.dataset.id)},
 x9kb:el=>{const r=el.dataset.r,id=el.dataset.id;const x=x9all(r).find(z=>z.id===id)||{};kbMenu(el,`<button data-act="x9def" data-r="${esc(r)}" data-id="${esc(id)}">✓ Make Default</button>${x.isReadOnly?"":`<button data-act="x9ed" data-r="${esc(r)}" data-id="${esc(id)}">Edit</button><button data-act="x9del" data-r="${esc(r)}" data-id="${esc(id)}" style="color:var(--bad)">Delete</button>`}`)},
 x9ok:async el=>{const r=el.dataset.r,id=el.dataset.id;const n=document.getElementById("x9_n").value.trim();if(!n)return toast("Enter a name.",true);
  const L=x9all(r);if(L.some(z=>!z.crmDeleted&&z.id!==id&&z.name.toLowerCase()===n.toLowerCase()))return toast("That name is already in the list.",true);
  if(id){const x=L.find(z=>z.id===id);if(x)x.name=n}else L.push({id:s5id(),name:n,isDefault:!L.filter(z=>!z.crmDeleted).length,isReadOnly:false});
  try{document.getElementById("sx_panel")?.remove();await x9save(r,L)}catch(e){fail(e)}},
 x9def:async el=>{if(!s5gate())return;const L=x9all(el.dataset.r);L.forEach(z=>z.isDefault=z.id===el.dataset.id);try{await x9save(el.dataset.r,L)}catch(e){fail(e)}},
 x9del:async el=>{if(!s5gate())return;const L=x9all(el.dataset.r);const x=L.find(z=>z.id===el.dataset.id);if(!x)return;if(!confirm(`Delete "${x.name}"? Claims that already use it keep it.`))return;x.crmDeleted=true;try{await x9save(el.dataset.r,L)}catch(e){fail(e)}}});
document.addEventListener("dragstart",e=>{const tr=e.target.closest&&e.target.closest("tr.x9-row");if(!tr)return;e.dataTransfer.setData("text/x9",tr.dataset.id);e.dataTransfer.effectAllowed="move"},true);
document.addEventListener("dragover",e=>{if(e.target.closest&&e.target.closest("tr.x9-row"))e.preventDefault()},true);
document.addEventListener("drop",async e=>{const tr=e.target.closest&&e.target.closest("tr.x9-row");if(!tr)return;const from=e.dataTransfer.getData("text/x9");if(!from||from===tr.dataset.id)return;e.preventDefault();if(!s5gate())return;
 const r=tr.dataset.r;const L=x9all(r);const a=L.findIndex(z=>z.id===from),b=L.findIndex(z=>z.id===tr.dataset.id);if(a<0||b<0)return;const [m]=L.splice(a,1);L.splice(b,0,m);try{await x9save(r,L)}catch(err){fail(err)}},true);
/* for the Claims screens: the lists as set here (hidden items left out) */
window.crmClaimLists=()=>Object.fromEntries(Object.keys(X9L).map(r=>[r.split("/")[1],x9all(r).filter(x=>!x.crmDeleted)]));
/* ---------- Settings v10: Crew App (General Settings, Crew App Permissions) ---------- */
const Y1G="crew-app-general-settings",Y1P="crew-app-permissions";
const y1pd=(r,p)=>{const pg=pageOf(r);return (pg&&pg.data&&pg.data[p])||null};
const y1g=()=>{const e=edited(Y1G);if(e!==undefined)return JSON.parse(JSON.stringify(e));return JSON.parse(JSON.stringify(y1pd(Y1G,"/settings/crew-app/common")||{}))};
const y1vts=()=>{let L=null;try{L=pdata("tariff-valuation-templates")["/settings/tariffs/valuation-templates"]}catch(_){}return (L&&L.length?L:y1pd(Y1G,"/settings/tariffs/valuation-templates")||[]).filter(x=>!x.crmDeleted).slice().sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0))};
const y1money=n=>"$"+Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g,",");
const Y1MS={applicableBranches:["Applies to branches","doesApplyToAllBranches","/select-lists/branches"],applicableOpportunityTypes:["Applies to opportunity types","doesApplyToAllOpportunityTypes","/select-lists/opportunity-types"],applicableServiceTypes:["Applies to service types","doesApplyToAllServiceTypes","/select-lists/service-types"]};
const y1opts=k=>(y1pd(Y1G,Y1MS[k][2])||[]).map(x=>[x.id,x.name]);
const y1sum=(vp,k)=>{const [,allK]=Y1MS[k];if(vp[allK])return "All";const o=y1opts(k),sel=(vp[k]||[]);const names=o.filter(x=>sel.includes(x[0])).map(x=>x[1]);if(!names.length)return "None";return names.length===1?names[0]:`${names[0]} plus ${names.length-1} more`};
OWN[Y1G]=async r=>{const v=y1g(),jr=v.mobileJobResourceSettings||{},vp=v.mobileValuationPaymentSettings||{};const vts=y1vts();const en=vp.enabledValuationTemplatesForCrewApp||[];const dis=isAdm()?"":"disabled";
 const tg=(on,k)=>tog(on,`data-chg="y1tog" data-k="${k}" ${dis}`);
 const tpl=vts.map(t=>{const d=(t.deductiblesOrdered||[]);return `<tr><td>${esc((t.name||"").trim())}</td><td>${esc(vtLabel(t))}</td><td>${t.valuationPricingMethod==="Released"||!d.length?"--":d.map(y1money).join(", ")}</td><td class="y1-c"><input type="checkbox" data-chg="y1vt" data-id="${esc(t.id)}" ${en.includes(t.id)?"checked":""} ${dis}></td></tr>`}).join("");
 const rec=vp.showRecommendedTemplate?`<div class="y1-recs"><select class="sx-fsel" data-chg="y1rec" ${dis}><option value="">Select a template</option>${vts.filter(t=>en.includes(t.id)).map(t=>`<option value="${esc(t.id)}" ${t.id===vp.recommendedTemplateId?"selected":""}>${esc((t.name||"").trim())}</option>`).join("")}</select></div>`:"";
 const ms=vp.shouldRequestPaymentImmediatelyAfterValuationUpgrade?`<div class="y1-ms">${Object.keys(Y1MS).map(k=>`<label><small>${esc(Y1MS[k][0])}</small><button class="y1-msb" data-act="y1ms" data-k="${k}" ${dis}>${esc(y1sum(vp,k))}</button></label>`).join("")}</div>`:"";
 return `<div class="sx-secs y1">
 ${hsec("Checkout",hbox('Show "Tips" screen during checkout',"",tg(v.showTipScreen,"showTipScreen")))}
 ${hsec("Job Resources",hbox("Allow crew to manage team and time tracking",`Enable this setting to let team members add or remove crew and manage clock in/out times during active jobs. These changes will flow through to payroll but will not affect job rates or pricing. You can control which roles have access to this feature in <a class="sx-lnk" data-act="sxgo" data-r="${Y1P}">Crew App Permissions</a>.`,tg(jr.canAddAndRemoveCrewAndManageClockTimes,"mobileJobResourceSettings.canAddAndRemoveCrewAndManageClockTimes"))+hbox("Calculate payroll by the minute","Leave this off to keep SmartMoving's default: rounding time up to the nearest 15-minute increment. Turn it on to calculate payroll to the exact minute using crew clock-in/out times.",tg(jr.calculatePayrollByMinute,"mobileJobResourceSettings.calculatePayrollByMinute")))}
 ${hsec("Valuation",`<div class="sx-box sx-boxc">${hbox("Crew can add valuation to a job",`Allow crew members to view and edit valuation to a job. Configure specific role access in <a class="sx-lnk" data-act="sxgo" data-r="${Y1P}">Crew App Permissions</a>.`,tg(vp.canCrewAddValuationToAJob,"mobileValuationPaymentSettings.canCrewAddValuationToAJob"))}
  <div class="y1-sub"><b>Valuation templates</b><p>Configure what valuation templates are shown in the Crew App. Edit your templates under <a class="sx-lnk" data-act="sxgo" data-r="tariff-valuation-templates">Valuation Templates</a>.</p>
  <table class="y1-t"><thead><tr><th>VALUATION TEMPLATE</th><th>TYPE</th><th>DEDUCTIBLES</th><th class="y1-c">SHOW IN CREW APP</th></tr></thead><tbody>${tpl||`<tr><td colspan="4" class="mut">No valuation templates.</td></tr>`}</tbody></table></div>
  ${hbox('Show a valuation template as "Recommended"',"Allows you to add a “Recommended” label to a selected template. Helpful for guiding customers towards a specific option when upselling valuation in the Crew App.",tg(vp.showRecommendedTemplate,"mobileValuationPaymentSettings.showRecommendedTemplate"))}${rec}
  <div class="sx-box"><div><b>Collect payment immediately after selection of valuation coverage</b>${TIP("The crew app asks for payment right after the customer picks coverage. The CRM itself charges nothing.")}<p>Automatically prompt crew members to collect payment for valuation coverage after a selection has been made prior to the start of the job.</p></div><span>${tg(vp.shouldRequestPaymentImmediatelyAfterValuationUpgrade,"mobileValuationPaymentSettings.shouldRequestPaymentImmediatelyAfterValuationUpgrade")}</span></div>${ms}</div>`)}</div>`};
HEAD[Y1G]=()=>" ";
async function y1save(v){if(!isAdm())return toast("Only an admin can change settings.",true);try{await store(Y1G,v)}catch(e){fail(e)}}
Object.assign(CHG,{
 y1tog:el=>{const v=y1g();setPath(v,el.dataset.k,el.checked);y1save(v)},
 y1vt:el=>{const v=y1g();const vp=v.mobileValuationPaymentSettings=v.mobileValuationPaymentSettings||{};const s=new Set(vp.enabledValuationTemplatesForCrewApp||[]);el.checked?s.add(el.dataset.id):s.delete(el.dataset.id);vp.enabledValuationTemplatesForCrewApp=y1vts().map(t=>t.id).filter(id=>s.has(id));if(!el.checked&&vp.recommendedTemplateId===el.dataset.id)vp.recommendedTemplateId=null;y1save(v)},
 y1rec:el=>{const v=y1g();(v.mobileValuationPaymentSettings=v.mobileValuationPaymentSettings||{}).recommendedTemplateId=el.value||null;y1save(v)},
 y1msc:el=>{const k=el.dataset.k;const box=el.closest("#y1_ms");const all=box.querySelector('[data-all]');if(el.hasAttribute("data-all"))box.querySelectorAll("[data-id]").forEach(c=>c.checked=el.checked);else all.checked=[...box.querySelectorAll("[data-id]")].every(c=>c.checked)}});
Object.assign(ACT,{
 y1ms:el=>{document.getElementById("y1_ms")?.remove();const k=el.dataset.k,vp=y1g().mobileValuationPaymentSettings||{};const allK=Y1MS[k][1];const sel=vp[allK]?y1opts(k).map(x=>x[0]):(vp[k]||[]);
  const m=document.createElement("div");m.id="y1_ms";m.className="y1-pop";m.dataset.k=k;const b=el.getBoundingClientRect();m.style.cssText=`position:fixed;top:${Math.min(b.bottom+2,innerHeight-300)}px;left:${Math.max(8,Math.min(b.left,innerWidth-260))}px`;
  m.innerHTML=`<label class="y1-all"><input type="checkbox" data-all data-chg="y1msc" data-k="${k}" ${vp[allK]?"checked":""}> All</label>${y1opts(k).map(([id,n])=>`<label><input type="checkbox" data-id="${esc(id)}" data-chg="y1msc" data-k="${k}" ${sel.includes(id)?"checked":""}> ${esc(n)}</label>`).join("")}<div class="y1-popf"><button class="btn" data-act="y1msx">Cancel</button><button class="btn pri" data-act="y1msok">Done</button></div>`;
  document.body.appendChild(m);const off=e=>{if(!m.contains(e.target)&&e.target!==el){m.remove();document.removeEventListener("mousedown",off,true)}};setTimeout(()=>document.addEventListener("mousedown",off,true),0)},
 y1msx:()=>document.getElementById("y1_ms")?.remove(),
 y1msok:()=>{const m=document.getElementById("y1_ms");if(!m)return;const k=m.dataset.k;const ids=[...m.querySelectorAll("[data-id]")].filter(c=>c.checked).map(c=>c.dataset.id);const all=m.querySelector("[data-all]").checked;m.remove();
  if(!all&&!ids.length)return toast("Pick at least one, or All.",true);const v=y1g();const vp=v.mobileValuationPaymentSettings=v.mobileValuationPaymentSettings||{};vp[Y1MS[k][1]]=all;vp[k]=all?y1opts(k).map(x=>x[0]):ids;y1save(v)}});
/* Crew App Permissions: matrix like SM, CRM edits in smx:crew-app-permissions {roleId:[perms]} */
const y1cats=()=>(y1pd(Y1P,"/settings/crew-app/crew-app-permissions/permissions")||[]).filter(c=>c.isAvailable!==false).slice().sort((a,b)=>((a.permissions[0]||{}).categoryOrder||0)-((b.permissions[0]||{}).categoryOrder||0));
const y1roles=()=>{const L=JSON.parse(JSON.stringify(y1pd(Y1P,"/settings/crew-app/crew-app-permissions")||[]));const e=edited(Y1P)||{};L.forEach(x=>{if(Array.isArray(e[x.id]))x.permissionsList=e[x.id]});return L};
OWN[Y1P]=async r=>{const roles=y1roles(),cats=y1cats();const dis=isAdm()?"":"disabled";
 if(!roles.length)return `<div class="sx-card mut">This page had no settings in Smart Moving.</div>`;
 const head=c=>`<tr class="y1-ph"><th>${esc((c.displayName||"").toUpperCase())}${c.beta?' <em class="sx-new">BETA</em>':""}</th>${roles.map(x=>`<th>${esc(x.name.toUpperCase())}</th>`).join("")}</tr>`;
 const rows=c=>c.permissions.slice().sort((a,b)=>a.permissionOrder-b.permissionOrder).map(p=>`<tr><td>${esc(p.displayName)}${p.helpText?TIP(p.helpText):""}${p.comingSoon?' <em class="sx-new">COMING SOON</em>':""}</td>${roles.map(x=>`<td><input type="checkbox" data-chg="y1perm" data-role="${esc(x.id)}" data-p="${esc(p.permission)}" ${(x.permissionsList||[]).includes(p.permission)?"checked":""} ${dis||(p.comingSoon?"disabled":"")}></td>`).join("")}</tr>`).join("");
 return `<div class="sx-card y1-pm"><table class="y1-pt">${cats.map(c=>head(c)+rows(c)).join("")}</table></div>`};
HEAD[Y1P]=()=>" ";
CHG.y1perm=async el=>{if(!isAdm())return toast("Only an admin can change settings.",true);const roles=y1roles();const x=roles.find(z=>z.id===el.dataset.role);if(!x)return;const s=new Set(x.permissionsList||[]);el.checked?s.add(el.dataset.p):s.delete(el.dataset.p);const e=Object.assign({},edited(Y1P)||{});e[x.id]=[...s];try{await s6quiet(Y1P,e)}catch(err){fail(err);el.checked=!el.checked}};
window.crmCrewAppSettings=()=>({general:y1g(),permissions:Object.fromEntries(y1roles().map(x=>[x.name,x.permissionsList||[]]))});
/* Descriptive Inventory (autosave toggles) */
OWN["descriptive-inventory"]=async r=>{const v=cur(r)||{};const dis=isAdm()?"":"disabled";const tg=k=>tog(v[k],`data-p="${k}" data-t="b" ${dis}`);
 return `<div class="sx-secs" data-chg="sxauto" data-r="${esc(r)}">
 ${hsec("Workflow Settings",hbox("Require Photos for Damaged Items","Crew must add a photo when recording damage. Items with damage can’t be saved without at least one photo.",tg("requirePhotosForDamagedItems"))+hbox("Prompt the crew to update their material &amp; packing charges","Prompt the crew to update their material and packing charges based on the quantities entered during the descriptive inventory when finalizing the job.",tg("automaticallyUpdateChargesBasedOnMaterials"))+hbox('Enable "Rooms" functionality for Descriptive Inventory',`When enabled, your crew will be able to add rooms to an inventory to categorize their items. Items will be presented by room on the inventory sheet for the customer to view. Room defaults can be managed in your <a class="sx-lnk" data-act="sxgo" data-r="inventory">Inventory settings</a>.`,tg("enableRooms")))}
 <div class="sx-card sx-sec"><div class="sx-sech">Inventory Signatures <em class="sx-new">NEW</em></div>${hbox("Capture signatures once, stamp on every page.","When enabled, the customer and crew each capture their signature once on the Sign &amp; Approve sheet, then tap each page's signature field in the inventory to place it. Faster than drawing on every page, and the final PDF still carries a signature per page. Crew and shipper can still sign every page by hand from the Crew App and may be required or recommended for certain jobs.",tg("enableSignOnceMode"))}</div>
 ${hsec("QR / Barcode Scanning",hbox("Enable QR / Barcode Scanning","When enabled, crew members can scan QR codes or barcodes to identify items during initial inventory and to confirm receipt during inventory checks. Code stickers can be generated on the Estimate tab of an opportunity.",tg("enableQRAndBarcodeScanning")))}</div>`};
HEAD["descriptive-inventory"]=()=>" ";
/* Time Deduction Reasons: list like SM (lock on Clock-out, kebab Edit/Delete, drag order, Add Row) */
const Y1T="time-deduction-reasons";
const y1tl=()=>JSON.parse(JSON.stringify(cur(Y1T)||[])).sort((a,b)=>(a.sortOrder||0)-(b.sortOrder||0));
const y1lock=x=>/^clock-?out$/i.test((x.name||"").trim());
OWN[Y1T]=async r=>{const L=y1tl().filter(x=>!x.crmDeleted);const adm=isAdm();
 return `<div class="sx-card" style="max-width:420px"><div class="sx-ch" style="padding-bottom:10px"><b>Reasons</b><span class="sp"></span>${adm?`<a class="sx-lnk" data-act="y1ted" data-id="">⊕ Add Row</a>`:""}</div>
 <table class="sx-t"><thead><tr><th>NAME</th><th style="width:30px"></th></tr></thead><tbody>
 ${L.map(x=>`<tr draggable="${adm}" data-id="${esc(x.id)}" data-r="${Y1T}" class="y1-trow"><td><span class="sx-g">☰</span> ${y1lock(x)||!adm?`<span class="sx-name">${esc(x.name)}</span>`:`<a class="sx-name" data-act="y1ted" data-id="${esc(x.id)}">${esc(x.name)}</a>`}</td><td>${y1lock(x)?'<span title="Used by the crew app, can’t be changed">🔒</span>':adm?`<button class="sx-kb" data-act="y1tkb" data-id="${esc(x.id)}">⋮</button>`:""}</td></tr>`).join("")||'<tr><td colspan="2" class="mut">None yet</td></tr>'}</tbody></table></div>`};
HEAD[Y1T]=()=>" ";DESC[Y1T]="Manage common deduction reasons for the SmartMoving Crew app.";
const y1tsave=async L=>{L.forEach((x,i)=>x.sortOrder=i+1);await store(Y1T,L)};
Object.assign(ACT,{
 y1ted:el=>{if(!s5gate())return;const id=el.dataset.id;const x=id?y1tl().find(z=>z.id===id):{name:""};if(!x)return;
  sidePanel(`${id?"Edit":"Add"} Time Deduction Reason`,`<label class="sx-f">Name *<input id="y1_tn" maxlength="100" value="${esc(x.name||"")}" placeholder="Name" onkeydown="if(event.key==='Enter')document.getElementById('y1_tok').click()"></label>`,`<button class="btn" data-act="sxclose">Cancel</button><button class="btn pri" id="y1_tok" data-act="y1tok" data-id="${esc(id||"")}">${id?"Update":"Create"}</button>`)},
 y1tkb:el=>kbMenu(el,`<button data-act="y1ted" data-id="${esc(el.dataset.id)}">Edit</button><button data-act="y1tdel" data-id="${esc(el.dataset.id)}" style="color:var(--bad)">Delete</button>`),
 y1tok:async el=>{const id=el.dataset.id;const n=document.getElementById("y1_tn").value.trim();if(!n)return toast("Enter a name.",true);const L=y1tl();
  if(L.some(z=>!z.crmDeleted&&z.id!==id&&z.name.trim().toLowerCase()===n.toLowerCase()))return toast("That name is already in the list.",true);
  if(id){const x=L.find(z=>z.id===id);if(x)x.name=n}else L.push({id:s5id(),name:n,createdAtUtc:new Date().toISOString()});try{document.getElementById("sx_panel")?.remove();await y1tsave(L)}catch(e){fail(e)}},
 y1tdel:async el=>{if(!s5gate())return;const L=y1tl();const x=L.find(z=>z.id===el.dataset.id);if(!x||y1lock(x))return;if(!confirm(`Delete "${x.name}"? Time entries that already use it keep it.`))return;x.crmDeleted=true;try{await y1tsave(L)}catch(e){fail(e)}}});
document.addEventListener("dragstart",e=>{const tr=e.target.closest&&e.target.closest("tr.y1-trow");if(!tr)return;e.dataTransfer.setData("text/y1",tr.dataset.id);e.dataTransfer.effectAllowed="move"},true);
document.addEventListener("dragover",e=>{if(e.target.closest&&e.target.closest("tr.y1-trow"))e.preventDefault()},true);
document.addEventListener("drop",async e=>{const tr=e.target.closest&&e.target.closest("tr.y1-trow");if(!tr)return;const from=e.dataTransfer.getData("text/y1");if(!from||from===tr.dataset.id)return;e.preventDefault();if(!s5gate())return;
 const L=y1tl();const a=L.findIndex(z=>z.id===from),b=L.findIndex(z=>z.id===tr.dataset.id);if(a<0||b<0)return;const [m]=L.splice(a,1);L.splice(b,0,m);try{await y1tsave(L)}catch(err){fail(err)}},true);
window.crmTimeDeductionReasons=()=>y1tl().filter(x=>!x.crmDeleted).map(x=>x.name);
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
.sx-mrs td:nth-child(2){font-weight:500}.sx-mv{cursor:pointer}.sx-pt{padding:8px 14px}.sx-pt table{border-collapse:collapse;width:100%}.sx-pt th{font-size:12px;font-weight:600;text-transform:none;letter-spacing:0;color:var(--text);text-align:left;padding:6px 6px}.sx-pt td{padding:6px;border-top:1px solid var(--line)}.sx-pt td:first-child{width:70px;white-space:nowrap}.sx-pt td:first-child input{margin-left:8px}.sx-pt input[data-t="s"]{width:240px;padding:6px 8px}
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
.sx-st td input:not([type]){width:100%;padding:6px 8px}.sx-st .sx-ro{background:#eceef1!important}.sx-st .sx-suf{width:74px}.sx-st .sx-suf input{width:44px!important;padding:5px 4px!important;text-align:right}.sx-st th{text-transform:none!important;letter-spacing:0!important}.sx-st td:nth-child(2){width:210px}.sx-st td:last-child{white-space:nowrap}.sx-dot{width:14px;height:14px;border-radius:50%;border:0;cursor:pointer;display:inline-block;vertical-align:middle}
.sx-pal{display:grid;grid-template-columns:repeat(5,18px);gap:7px;padding:8px}.sx-pal button{width:18px!important;height:18px;border-radius:50%;border:0!important;padding:0!important;cursor:pointer}
.sx-tagt td{font-size:12.5px;padding:9px 6px}
.sx-tback{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line);background:none;color:var(--link);font-weight:600;font-size:12px;letter-spacing:.04em;padding:12px 14px;cursor:pointer}
.sx-tcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}.sx-tcard{border:1px solid var(--line);border-radius:4px;padding:14px 14px 10px;font-size:13px;display:flex;flex-direction:column;gap:6px;background:var(--panel)}
.sx-tcard .sx-name{font-size:15px;font-weight:500;margin-bottom:4px}.sx-tcf{display:flex;align-items:center;gap:10px;border-top:1px solid var(--line);padding-top:8px;margin-top:6px;color:var(--muted)}
.sx-th{display:flex;align-items:flex-end;gap:10px;margin:0 0 14px}.sx-th small{font-size:10.5px;letter-spacing:.06em;color:var(--muted);font-weight:600}.sx-th .sx-h{margin:2px 0 0}.sx-q{font-size:13px;color:var(--muted);cursor:help}
.sx-chips{display:flex;flex-wrap:wrap;gap:6px 14px;padding:8px 0}.sx-chip{display:inline-flex!important;flex-direction:row!important;align-items:center;gap:5px;font-size:13px;color:var(--text)}.sx-chip input{width:auto!important;margin:0}
.sx-hg{padding:0;overflow:auto}.sx-hgh{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line);font-size:14px}.sx-hgh b{font-weight:500}
.sx-hgt{border-collapse:collapse;margin:8px 12px 12px}.sx-hgt th{font-size:11px;font-weight:700;color:var(--muted);padding:6px 4px;text-align:center}.sx-hgt td{padding:3px 4px;text-align:center;vertical-align:top}.sx-hgt input{width:78px!important}.sx-hgt .sx-pre input{width:64px!important}
.sx-hgt .sx-pre{display:flex;width:100px;margin:0 auto 3px}.sx-hgt .sx-pre input{flex:1;min-width:0}.sx-hgt td>input{width:100px!important}.sx-rl{text-align:left!important;white-space:nowrap;font-size:13px;padding-right:10px!important}.sx-hrt{font-size:10.5px;color:var(--muted)}.sx-hga{text-align:left!important;padding:6px 4px!important}.sx-hga a{margin-right:18px}.sx-x{color:var(--muted);cursor:pointer;font-size:11px}
.sx-fl{display:flex;gap:16px;justify-content:flex-end;margin:-4px 0 10px}.sx-fee{padding:0;margin-bottom:10px}.sx-feeh{display:flex;align-items:center;gap:12px;padding:10px 14px}.sx-feeh input{max-width:320px;font-weight:500}.sx-feeh>span:nth-child(2){color:var(--muted);font-size:12.5px}
.sx-feeb{border-top:1px solid var(--line);padding:12px 16px;display:flex;flex-direction:column;gap:10px}.sx-feeb>b{font-weight:600;font-size:13px}.sx-tf{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px}.sx-feeset{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}
.sx-drt{display:flex;align-items:flex-end;gap:16px;flex-wrap:wrap;margin-bottom:12px}.sx-drm{border-collapse:collapse}.sx-drm th{font-size:10.5px;font-weight:700;color:var(--muted);padding:6px;white-space:nowrap;text-align:left}.sx-drm td{padding:3px 4px}.sx-drm .sx-pre input{width:70px!important}
.sx-inner{padding:4px 0}.sx-tsm td{padding:4px 6px}.sx-tsm input{max-width:120px}
.sx-cond{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-left:16px}.sx-cond select,.sx-cond input{width:auto!important;max-width:240px}.sx-cond select[multiple]{min-width:220px}.sx-cond>span{font-size:13px;color:var(--muted)}
.sx-rfees{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding-left:16px}.sx-rfee{color:var(--link);font-size:13px}.sx-rfees select{width:auto!important;max-width:260px}
.sx-feeb .sx-grid2 .sx-tf{justify-content:flex-start;gap:12px}
.sx-otc h3{font-size:17px;font-weight:400;margin:0 0 4px}.sx-otc p{font-size:12.5px;margin:0 0 12px}.sx-otc{margin-bottom:12px}
.sx-post{display:flex;border:1px solid var(--line);border-radius:4px;overflow:hidden}.sx-post input{border:0!important;flex:1}.sx-post i{font-style:normal;padding:0 10px;background:#f0f1f3;color:var(--muted);display:flex;align-items:center;font-size:12.5px}
.sx-cap{display:block;font-size:10px;letter-spacing:.03em;text-transform:uppercase;color:var(--muted);margin:2px 0 4px;font-weight:600}
.sx-lp td{padding-top:9px!important;padding-bottom:9px!important}.sx-lp td:nth-child(3){color:var(--mut,#6b7280)}
.sx-ie{display:inline-flex;gap:4px;align-items:center}.sx-ie input{width:150px!important;padding:3px 6px!important;font-size:13px}.sx-ie button{border:1px solid var(--line,#d1d5db);background:var(--card,#fff);border-radius:4px;padding:2px 7px;cursor:pointer}.sx-ie .ok{background:#2563eb;color:#fff;border-color:#2563eb}
.sx-lpm h2{margin:0 0 12px;font-size:18px;font-weight:500}.sx-copy{display:flex;border:1px solid var(--line,#d1d5db);border-radius:4px;overflow:hidden}.sx-copy input{flex:1;border:0!important;padding:8px!important;font-size:12px}.sx-copy button{border:0;border-left:1px solid var(--line,#d1d5db);background:var(--bg,#f3f4f6);padding:0 12px;cursor:pointer}
.sx-rst{display:flex;align-items:center;gap:14px;border-bottom:1px solid var(--line,#e3e6ea);margin-bottom:10px}.sx-rst button{background:none;border:0;border-bottom:2px solid transparent;padding:6px 2px;cursor:pointer;color:var(--text);font:inherit;font-size:13px}.sx-rst button.on{border-bottom-color:#2563eb;font-weight:500}.sx-rst em{font-style:normal;font-size:10px;background:var(--bg,#eef0f3);border-radius:8px;padding:1px 5px;margin-left:3px}
.sx-badge{font-size:11px;background:var(--bg,#eef0f3);border-radius:4px;padding:2px 6px;margin-left:4px}.sx-rsadd{display:flex;gap:16px;align-items:center;margin-top:10px}.sx-rsadd input{width:120px!important}.sx-rsq{width:170px!important;margin-bottom:10px}
.sx-ss{max-width:600px;margin-bottom:14px}.sx-ss td:first-child{white-space:nowrap}.sx-ss .sx-ch{border-bottom:1px solid var(--line,#e3e6ea);padding-bottom:10px;margin-bottom:10px}.sx-ss .sx-ch b{font-weight:500;font-size:15px}
.sx-rte{border:1px solid var(--line,#d1d5db);border-radius:4px;margin-top:12px}.sx-rtb{display:flex;gap:2px;padding:6px;border-bottom:1px solid var(--line,#e3e6ea)}.sx-rtb button{background:none;border:0;padding:3px 8px;cursor:pointer;color:var(--text);border-radius:3px;font-size:13px}.sx-rtb button:hover{background:var(--bg,#eef0f3)}.sx-rtx{min-height:300px;max-height:62vh;overflow:auto;padding:10px 12px;font-size:13px;outline:0}.sx-rtx:empty:before{content:attr(data-ph);color:#9ca3af}
.sx-rbh{display:block;font-weight:600;font-size:13px;margin:12px 0 4px;cursor:pointer;color:var(--text)}.sx-rbg{margin:12px 0 6px;font-size:13px}.sx-rbx{display:flex!important;flex-direction:row!important;text-align:left!important;align-items:center;justify-content:space-between;border:1px solid var(--line,#d1d5db);background:var(--bg,#f3f4f6);border-radius:4px;padding:8px 10px;margin-bottom:8px;font-size:12px}
.sx-rbx input{width:auto!important;margin:0!important;flex:none}.sx-lpm select{width:auto!important;display:inline-block!important;border:0!important;box-shadow:none!important;padding:0 4px!important;min-height:0!important;height:auto!important}.sx-pv{color:var(--text);font-size:12px;border-left:0!important;border-right:0!important}.sx-note{background:#fff7ed;border:1px solid #fed7aa;border-radius:6px;padding:8px 12px;margin:0 0 12px;font-size:13px;color:#7c2d12}
.sx6-ct{font-size:15px;font-weight:600;margin:0 0 12px}.sx6-row{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--line)}.sx6-row:first-of-type{border-top:0}.sx6-rt{flex:1;min-width:0}.sx6-rt b{font-weight:500}.sx6-rt p{margin:3px 0 0;color:var(--mut,#6b7280);font-size:13px}
.sx6-num{align-items:center}.sx6-suf,.sx6-pre{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:4px;overflow:hidden;background:var(--panel)}.sx6-suf input,.sx6-pre input{border:0;width:90px;padding:6px 8px;background:none;color:var(--text)}.sx6-suf em,.sx6-pre em{font-style:normal;padding:0 8px;color:var(--mut,#6b7280);background:var(--panel2)}
.sx6-ed{margin-top:12px}.sx6-edh{display:flex;align-items:center;gap:10px;margin-bottom:6px}.sx6-ta{width:100%;border:1px solid var(--line);border-radius:4px;padding:8px;background:var(--panel);color:var(--text);font:inherit}.sx6-in{width:100%;border:1px solid var(--line);border-radius:4px;padding:6px 8px;background:var(--panel);color:var(--text)}
.sx6-two{display:grid;grid-template-columns:1fr 1fr;gap:16px}.sx6-ctr{display:flex;align-items:center;gap:10px;padding:12px 4px;border-top:1px solid var(--line);cursor:pointer;color:var(--text);text-decoration:none}.sx6-ctr:first-of-type{border-top:0}.sx6-ctr span{flex:1;color:var(--accent,#2563eb)}.sx6-ctr i{font-style:normal;color:var(--mut,#6b7280)}.sx6-ctr:hover{background:var(--panel2)}
.sx6-dh{display:flex;align-items:center;gap:10px;margin-bottom:14px}.sx6-back{font-size:26px;line-height:1;cursor:pointer;color:var(--text);text-decoration:none;padding:0 6px}
.sx6-sh{display:flex;align-items:center;gap:18px;padding:9px 0;border-top:1px solid var(--line)}.sx6-sh:first-of-type{border-top:0}.sx6-sh>span{flex:0 0 240px}.sx6-sh label{display:inline-flex;gap:5px;align-items:center;cursor:pointer}
.sx6-sub{margin-top:10px;padding:10px 12px;border-left:3px solid var(--line);background:var(--panel2);border-radius:4px}.sx6-l{font-weight:500;margin:0 0 6px}.sx6-ck{display:flex;gap:6px;align-items:center;padding:3px 0;cursor:pointer}.sx6-sel{margin-top:6px;padding:5px 8px;border:1px solid var(--line);border-radius:4px;background:var(--panel);color:var(--text)}
.sx6-url{display:inline-block;max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom}.sx6-tags{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 6px}.sx6-tb{border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:4px;padding:4px 8px;font-size:12px;cursor:pointer}.sx6-tb:hover{background:var(--panel2)}
#sx_kbm.sx6-tagm{width:280px;max-height:320px;overflow-y:auto;overflow-x:hidden}#sx_kbm.sx6-tagm .sx6-tq{box-sizing:border-box;width:calc(100% - 16px);margin:4px 8px;padding:5px 8px;border:1px solid var(--line);border-radius:4px;background:var(--panel);color:var(--text)}
.sx6-ms{display:block;border:1px solid var(--line);border-radius:4px;padding:4px 8px}.sx6-msh{display:flex;gap:16px;align-items:center;margin-bottom:10px}.sx6-sort{cursor:pointer;color:inherit;text-decoration:none}.sx6-unset{font-style:italic}
.sx6-stars{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.sx6-star{border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:14px;padding:4px 12px;cursor:pointer}.sx6-star.on{background:#fef3c7;border-color:#f59e0b;color:#92400e}
.sx6-chips{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.sx6-chip{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line);border-radius:14px;padding:3px 6px 3px 10px;background:var(--panel)}.sx6-chip a{cursor:pointer;color:var(--text)}.sx6-chip button{border:0;background:none;cursor:pointer;color:var(--mut,#6b7280);padding:0 4px}.sx6-fixed{padding-right:10px;color:var(--mut,#6b7280)}
.sx6-starck{display:flex;flex-direction:column;color:#f59e0b}.sx6-how h2{margin:0 0 10px}.sx6-how ol{padding-left:20px}.sx6-how li{margin-bottom:10px}.sx6-flow{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:8px}.sx6-flow>div{border:1px solid var(--line);border-radius:6px;padding:10px}.sx6-flow p{margin:4px 0;font-size:13px}.sx6-flow em{font-style:normal;font-weight:600;font-size:12px;padding:2px 8px;border-radius:10px}.sx6-flow em.no{background:#fee2e2;color:#991b1b}.sx6-flow em.yes{background:#dcfce7;color:#166534}
.sx7-tot{font-size:12px;font-weight:600;color:var(--muted);letter-spacing:.04em;margin-left:4px}.sx7-pub{background:#f0883e!important;border-color:#f0883e!important;color:#fff!important;margin-right:8px}
.sx7-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}.sx7-card{background:var(--panel);border:1px solid var(--line);border-radius:4px;padding:12px 14px;display:flex;flex-direction:column;gap:6px;min-width:0}
.sx7-ct{display:flex;align-items:flex-start;gap:6px}.sx7-t{font-weight:500;font-size:14px;line-height:1.3;cursor:pointer;word-break:break-word}.sx7-no{color:#d64545;font-size:13px;cursor:help}
.sx7-badge{align-self:flex-start;background:#cfe3fb;color:#1f5fa8;border-radius:3px;font-size:11px;font-weight:600;padding:2px 7px}.sx7-m{font-size:12px;color:var(--muted)}.sx7-m b{color:var(--text);font-weight:600}.sx7-bot{display:flex;align-items:flex-end;margin-top:auto}.sx7-i{font-style:normal;cursor:help;color:var(--muted)}.sx7-i.on{color:#f0883e}
.sx7-eh{display:flex;align-items:center;gap:8px;margin-bottom:12px}.sx7-back{font-size:11px;font-weight:600;cursor:pointer}
.sx7-ew{display:grid;grid-template-columns:220px minmax(0,1fr);gap:14px;align-items:start}.sx7-wl{display:flex;flex-direction:column;gap:6px;position:sticky;top:10px}.sx7-wh{font-weight:500;margin-bottom:4px}
.sx7-w{text-align:left;background:#f7f8fa;border:1px solid var(--line);border-radius:3px;padding:7px 9px;font-size:13px;cursor:pointer;color:var(--text)}.sx7-w:hover{background:#eef3fb}
.sx7-w2{display:flex;flex-wrap:wrap;align-items:center;gap:4px;background:#f7f8fa;border:1px solid var(--line);border-radius:3px;padding:6px 9px;font-size:13px}.sx7-w2 span{flex:1 1 100%}.sx7-w2 button{font-size:11px;border:1px solid var(--line);background:#fff;border-radius:3px;padding:2px 7px;cursor:pointer;color:var(--text)}.sx7-w2 button:hover{background:#eef3fb}
.sx7-tr{margin-bottom:6px}.sx7-tb{display:flex;flex-wrap:wrap;gap:2px;border:1px solid var(--line);border-bottom:0;border-radius:3px 3px 0 0;padding:4px;background:#fafbfc}.sx7-tb button{min-width:28px;height:28px;border:0;background:none;border-radius:3px;cursor:pointer;font-size:13px;color:var(--text)}.sx7-tb button:hover{background:#e9edf3}.sx7-sep{width:1px;background:var(--line);margin:3px 4px}
.sx7-tags{border:1px solid var(--line);border-bottom:0;padding:4px;margin:0;background:#fafbfc}
.sx7-doc{border:1px solid var(--line);min-height:420px;max-height:70vh;overflow:auto;padding:16px;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif;font-size:12px}.sx7-doc.sx7-m-thin{padding:24px}.sx7-doc.sx7-m-normal{padding:44px}
.sx7-doc .table{width:100%;border-collapse:collapse}.sx7-doc .table td,.sx7-doc .table th{padding:4px 6px;vertical-align:top;border:1px dashed #d8dde5}.sx7-doc .table-bordered td,.sx7-doc .table-bordered th{border:1px solid #333}
.sx7-doc .email-trigger-special-token{background:#e8eefc;color:#2a4a8a;border-radius:3px;padding:0 3px;font-size:.95em}.sx7-doc .signature,.sx7-doc .initials{border:1px dashed #8aa0c0;background:#f4f7fc;min-height:38px;max-width:280px;display:flex;align-items:flex-end;padding:3px 6px}.sx7-doc .initials{max-width:110px;min-height:30px}
.sx7-doc .layout-helper{color:#6b7c93;font-size:10px}.sx7-doc .page-break-after,.sx7-doc .inventory-table,.sx7-doc .job-timeline{border:1px dashed #9aa;text-align:center;padding:4px;margin:8px 0;background:#fafafa}.sx7-doc input.textbox{border:0;border-bottom:1px solid #333;min-width:120px;background:#fffbe6}.sx7-doc textarea.textbox{width:100%;min-height:50px;background:#fffbe6}.sx7-doc img{max-width:100%}
.sx7-code{width:100%;min-height:420px;font:12px/1.4 ui-monospace,Menlo,monospace;border:1px solid var(--line);padding:10px;box-sizing:border-box}
.sx7-ft{display:flex;gap:16px;align-items:center;margin-top:8px}.sx7-fs{position:fixed;inset:8px;z-index:900;overflow:auto;margin:0}.sx7-fs .sx7-doc{max-height:none;min-height:calc(100vh - 260px)}
.sx7-sw{display:grid;grid-template-columns:repeat(6,22px);gap:4px;padding:6px}.sx7-sw button{width:22px;height:22px;border:1px solid #ccc;border-radius:3px;padding:0;cursor:pointer}.sx7-pop{padding:8px;width:260px;box-sizing:border-box}.sx7-pop .btn{margin-top:6px}
.sx7-ck{display:flex;align-items:center;gap:6px;font-size:13px;padding:3px 0}.sx7-rbs{display:flex;gap:14px;margin-top:4px}.sx7-rb{display:flex;align-items:center;gap:4px;font-size:13px}.sx7-css{min-height:140px;font:12px/1.4 ui-monospace,Menlo,monospace}
.sx7-ms{border:1px solid var(--line);border-radius:3px;margin-top:4px}.sx7-ms summary{padding:7px 9px;cursor:pointer;font-size:13px}.sx7-ms>div{max-height:220px;overflow:auto;padding:4px 10px;border-top:1px solid var(--line)}
.sx7-new{min-width:380px}.sx7-new h2{margin:0 0 12px;font-size:18px}.sx7-mf{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}.sx7-pl{margin:6px 0 10px 18px;padding:0;font-size:13px}
.sx7-warn{background:#fdecea;border:1px solid #f5c6c0;border-radius:4px;padding:10px 14px;margin:0 0 14px;color:#8a2c1f}.sx7-warn p{margin:4px 0 0;font-size:13px}
.sx7-fc p{font-size:13px;margin:8px 0}.sx7-fh{display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--line);margin:-2px -14px 8px;padding:0 14px 10px}.sx7-fh b{font-weight:500;white-space:nowrap}.sx7-fh .sp{flex:1}.sx7-brs{width:auto!important;flex:0 0 auto;max-width:200px;font-size:13px;border:0;color:var(--accent,#2563eb);background:none}
.sx7-codebox{position:relative;background:#f3f4f6;border-radius:3px}.sx7-codebox pre{margin:0;padding:10px 40px 10px 10px;font:12px/1.45 ui-monospace,Menlo,monospace;white-space:pre;overflow:auto;max-height:420px}.sx7-copy{position:absolute;top:6px;right:8px;border:0;background:none;cursor:pointer;font-size:15px}.sx7-act{display:flex;gap:8px;margin:0 0 14px}
@media (max-width:1200px){.sx7-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.x8-fb{cursor:pointer;text-decoration:none}.x8-st{display:inline-block;font-size:11.5px;padding:2px 8px;border-radius:10px;background:#eef0f3;color:var(--muted)}.x8-st.on{background:#e3f6ea;color:#1e8e4e}
.x8-chip{display:inline-block;font-size:11.5px;padding:2px 8px;border-radius:10px;background:#eef0f3;margin:1px 2px 1px 0}
.x8-unit{position:relative;display:block}.x8-unit input{width:100%;box-sizing:border-box;padding-right:44px}.x8-unit em{position:absolute;right:8px;top:50%;transform:translateY(-50%);font-style:normal;color:var(--muted);font-size:12px}.x8-clr{cursor:pointer}
.x8-cks{display:flex;flex-direction:column;gap:8px}.x8-ph{display:grid;grid-template-columns:1.4fr 1fr 28px;gap:10px;align-items:end;margin-bottom:8px}
.x8-crow{display:grid;grid-template-columns:44px 170px 130px 90px;align-items:center;gap:8px;padding:8px 2px;border-bottom:1px solid var(--line);font-size:13px}.x8-crow b{font-weight:500}.x8-crow input,.x8-crow select{padding:5px 6px;font-size:12.5px}
.x8-roles{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:8px 2px 12px 52px;border-bottom:1px solid var(--line)}
.x8-note{border-top:1px solid var(--line);padding:8px 0}.x8-note p{margin:0 0 2px;white-space:pre-wrap}
.x8-cal{display:grid;grid-template-columns:repeat(7,1fr);border-top:1px solid var(--line);border-left:1px solid var(--line)}.x8-cw{font-size:11px;font-weight:700;color:var(--muted);padding:6px;border-right:1px solid var(--line);border-bottom:1px solid var(--line);background:var(--panel2)}
.x8-cd{min-height:74px;padding:4px 6px;border-right:1px solid var(--line);border-bottom:1px solid var(--line);font-size:12px}.x8-cd b{font-weight:500}.x8-off{background:var(--panel2)}.x8-tod b{background:var(--link);color:#fff;border-radius:10px;padding:0 6px}.x8-out{display:block;margin-top:4px;font-size:11px;background:#fdecec;color:#b42318;border-radius:3px;padding:2px 4px}
.x8-cap .x8-rad{display:flex;gap:10px;align-items:flex-start;padding:8px 0;cursor:pointer}.x8-rad input{margin-top:3px;width:auto!important}.x8-rad b{font-weight:500;font-size:13.5px}.x8-rad p{margin:2px 0 0;font-size:12.5px;color:var(--muted)}.x8-rad p.mut{font-style:italic}
.x8-sub{margin-left:26px;border-left:2px solid var(--line);padding-left:12px}.x8-l{font-weight:600;font-size:13px;margin:14px 0 2px}
.x8-dot{display:inline-block;width:14px;height:14px;border-radius:50%}.x8-sw{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}.x8-sw button{width:24px;height:24px;border-radius:50%;border:2px solid transparent;cursor:pointer}.x8-sw button.on{border-color:var(--text);box-shadow:0 0 0 2px #fff inset}
.x8-dur{display:flex;align-items:center;gap:6px}.x8-dur input{width:70px!important}.x8-dur select{width:70px}.x8-dur em{font-style:normal;color:var(--muted)}
.y1-sub{margin:6px 0 10px}.y1-sub b{font-size:12.5px;font-weight:600}.y1-sub p{margin:3px 0 8px;font-size:12px;color:var(--mut)}.y1-t{width:100%;border-collapse:collapse;background:#fff;font-size:12px}.y1-t th{font-size:10.5px;font-weight:700;text-align:left;padding:7px 8px;border:1px solid #e3e6ea;background:#f6f7f9}.y1-t td{padding:9px 8px;border:1px solid #e3e6ea;vertical-align:middle}.y1-c{text-align:center!important;width:90px}.y1-recs{margin:-2px 0 10px}.y1-recs select{min-width:220px}
.y1-ms{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:-2px 0 4px}.y1-ms label{display:flex;flex-direction:column;gap:3px}.y1-ms small{font-size:11px;font-weight:600}.y1-msb{text-align:left;background:#fff;border:1px solid #cfd4da;border-radius:4px;padding:8px;font-size:12px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.y1-pop{z-index:9999;background:#fff;border:1px solid #d5d9de;border-radius:6px;box-shadow:0 6px 20px rgba(0,0,0,.15);padding:6px 0;width:240px;max-height:300px;overflow:auto}.y1-pop label{display:flex;gap:8px;align-items:center;padding:6px 12px;font-size:12.5px;cursor:pointer}.y1-pop label:hover{background:#f3f5f7}.y1-all{border-bottom:1px solid #eee;font-weight:600}.y1-popf{display:flex;justify-content:flex-end;gap:6px;padding:8px 10px 4px;border-top:1px solid #eee;margin-top:4px}
.y1-pm{padding:12px}.y1-pt{width:100%;border-collapse:collapse;font-size:12px}.y1-pt th,.y1-pt td{border:1px solid #e3e6ea;padding:8px 9px}.y1-pt td:not(:first-child),.y1-pt th:not(:first-child){text-align:center;width:13%}.y1-ph th{background:#f6f7f9;font-size:10.5px;font-weight:700;text-align:left}.y1-pt tr:not(.y1-ph):nth-child(even) td{background:#fafbfc}
@media (max-width:900px){.sx6-two,.sx6-flow{grid-template-columns:1fr}.sx7-grid,.sx7-ew{grid-template-columns:1fr}.sx7-wl{position:static}.sx6-sh>span{flex-basis:140px}.sx-grid2,.sx-grid3{grid-template-columns:1fr}.sx-wrap{grid-template-columns:1fr}.sx-menu{position:static;max-height:none}}`;document.head.appendChild(css);
})();
