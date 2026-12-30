/* ============ Documents in Smart Moving's own layout.
   The CRM opens each document from Smart Moving's real template (Settings → Documents, copied read-only into
   sm_doc_templates and read through crm_doc_templates) and fills the same @tokens with the job's data:
   inventory by room (going / not going / cu ft / lbs), charges, stops, stairs/elevator, crew, trucks …
   Opens in a document viewer (white Letter page, same fonts and colors as Smart Moving's PDF) with Print / Save PDF.
   Viewing only: signing, sending and signed copies keep using the existing CRM flows. ============ */
(function(){
"use strict";
if(typeof ACT==="undefined"){console.warn("smdoc.js: main CRM script not found");return}
const N=v=>{const n=parseFloat(v);return isFinite(n)?n:0};
const R2=v=>Math.round(N(v)*100)/100;
const f2=v=>R2(v).toFixed(2);
const TZ="America/Los_Angeles";
/* CRM document → Smart Moving template */
const MAP={"binding-estimate":"9fc9e428-764f-4b53-a673-b51300475795","binding-contract":"7cb7e4f3-6900-480a-afc9-b5140059d5d4","change-order":"f82e1861-916e-4159-94dd-b51300479e0f",
  "release-of-liability":"18bd5b1f-5800-46e2-a6ed-b51300366e89","ld-estimate":"f8bba386-f3cb-40a9-b24f-b4ad0022e7b0","ld-contract":"a88c1361-d5bc-49ae-9d37-b3e500650754",
  "local-estimate":"1d2484de-231c-4d36-81cd-b3c20149cc06","local-contract":"8bda95f0-3aa1-4425-bc77-b3e50064f192","change-order-form":"b1997619-1f2f-490b-bdd6-b4f50029fb2c","release-of-liability-form":"9db44ec5-e6a3-4570-bbf7-b4df016433e0","full-final-compensation":"93c03a71-a6a1-4b74-9ec3-b3020126fbd3","box-delivery":"7df60e73-5549-4cfa-8409-b46e00173466","phone-estimate-waiver":"19e3793d-3e55-4808-b72b-b4f50025e432","inventory-sheet":"333bb31f-71f9-4df2-90eb-b417002388bf","storage-contract":"b95d42e8-5f41-43a5-b851-b43c017c819d","shared-contract":"a88c1361-d5bc-49ae-9d37-b3e500650754","delivery-acceptance":"19e3793d-3e55-4808-b72b-b4f50025e432",
  "nonbinding-estimate":"9fc9e428-764f-4b53-a673-b51300475795","nonbinding-contract":"7cb7e4f3-6900-480a-afc9-b5140059d5d4","nonbinding-change-order":"f82e1861-916e-4159-94dd-b51300479e0f","estimate":"9fc9e428-764f-4b53-a673-b51300475795","inventory":"333bb31f-71f9-4df2-90eb-b417002388bf","workorder":"7d6fb833-be84-42a7-a3f8-ae240124db6f"};
const CACHE={};
/* CTX = what is being drawn: null = the job as it is now; a signed copy passes its own estimate snapshot
   {est, calc, sig:{img,name,at,inits[]}, valuation} so the PDF shows exactly what the customer signed. */
let PDFM=false; /* drawing for the PDF (docpdf.js): Smart Moving's own text sizes, the page is scaled to the paper */
const BIG=()=>PDFM||!!(CTX&&CTX.web);
let CTX=null,KEY=""; /* KEY: the document being opened in the office */
/* the job as it is now: nothing passed in, or a contract that is filled in but not finished */
const asNow=()=>!CTX||!!(CTX.sig&&CTX.sig.draft);
const curEst=()=>(CTX&&CTX.est)||((typeof EST!=="undefined"&&EST)||{});
const curCalc=()=>(CTX&&CTX.calc)||((typeof CALC!=="undefined"&&CALC)||{lines:[],total:0});
async function tpl(id,old){
  /* a copy edited in Settings → Document Library (smset.js saves crm_settings "smx:doc:<id>") wins over the Smart Moving copy */
  const ed=(typeof SET!=="undefined"&&SET&&SET["smx:doc:"+id])||null;
  if(ed&&Array.isArray(ed.sections)&&ed.sections.some(x=>x&&x.body))return {id,title:ed.title||"",body:ed.sections.map(x=>(x&&x.body)||"").join("\n"),edited:true,pageSize:ed.pageSize,margins:ed.margins};
  const ck=id+(old?":old":"");if(CACHE[ck])return CACHE[ck];const t=await restCall("crm_doc_templates",{p:old?{id,old:true}:{id}},true);if(!t||!t.body)throw new Error("Template not found");CACHE[ck]=t;return t}

/* ---------- the hourly estimate in the binding estimate's layout ----------
   Same header, addresses, columns, colors, terms and signature box; the words come from the "local-estimate" document
   (Settings, Documents), the same text the customer reads and signs online. Returns "" when the layout can't be built,
   and then Smart Moving's own local estimate template is used. */
/* Truck fee jobs (truckFee in index.html): only the long-distance estimate, and a signed copy only when it was signed in the truck fee layout */
const tfOn=(o,c)=>((CTX&&CTX.key)||KEY)==="ld-estimate"&&typeof truckFee==="function"&&(CTX&&CTX.web?CTX.tf===true:!(CTX&&CTX.sig)||String((CTX.sig.answers||{}).tf||"")==="1")?truckFee(o,c):null;
const isHourlyLayout=t=>/^# Hourly Rate/m.test(t||"")||/Hourly Rate \(Non-Binding Estimate\)/i.test(t||"");
/* Dec 29, 2026 (Daniel): the hourly estimate is drawn on Smart Moving's own local estimate page ("Estimate for Moving Services Local").
   Header, addresses with icons, the time / volume / crew / rate grid, "Is there something else I need to know?", Materials next to Job Charges,
   valuation, notes and inventory are where Smart Moving has them; the words are the CRM's "local-estimate" text. What Smart Moving's page does not
   have (form of payment, extra services, terms and conditions) follows in the same style, before the signature. Never an estimated total. */
const SM_ASK="Is there something else I need to know?",isSmLocal=b=>b.includes("Is there something else I need to know?")&&b.includes("Estimated Double Drive Time");
function hourlySm(b,text){
  const cut=b.indexOf("<h4>"+SM_ASK);if(cut<0||!isHourlyLayout(text))return "";
  const BL="rgb(44, 130, 201)",F="color:#000",S=String(text).split(/\n(?=# )/).map(x=>{const L=x.split("\n");return {t:L[0].replace(/^# /,"").trim(),l:L.slice(1).map(y=>y.trim()).filter(Boolean),used:false}});
  const take=re=>{const x=S.find(y=>!y.used&&re.test(y.t));if(x)x.used=true;return x||null};
  const lead=(y,u)=>esc(y).replace(/^([A-Z][A-Za-z ]{3,28}:) /,u?"<u>$1</u> ":"<strong>$1</strong> ");
  const head=t=>`<div style="${F};color:${BL};font-size:14px;margin:8px 0 3px">${esc(t)}</div>`;
  const body=L=>{let h="",on=false;const end=()=>{if(on){h+="</ul>";on=false}};
    L.forEach(x=>{if(/^- /.test(x)){if(!on){h+=`<ul style="${F};font-size:12px;margin:0 0 5px;padding-left:18px">`;on=true}h+=`<li>${esc(x.slice(2))}</li>`}
      else{end();h+=/^@[A-Za-z]+$/.test(x)?`<div style="${F};font-size:12px">${x}</div>`:`<p style="${F};font-size:12px;margin:0 0 5px">${lead(x)}</p>`}});end();return h};
  const sec=(re,t)=>{const x=take(re);return x?head(t||x.t)+body(x.l):""},cen=t=>`<div style="text-align:center;margin:4px 0"><strong><span style="font-size:12px">${t}</span></strong></div>`;
  const cols=(l,r)=>`<div><table class="table" style="width:100%"><tbody><tr><td style="width:50%;padding-right:15px;vertical-align:top">${l}</td><td style="width:50%;border-left:1px solid #B5B5B5;padding-left:15px;vertical-align:top">${r}</td></tr></tbody></table></div>`;
  S[0].used=true;const imp=take(/^important terms/i),tc=take(/^terms and conditions/i),acc=take(/acceptance/i),val=take(/^valuation/i);if(!imp||!tc||!acc)return "";take(/^materials/i);take(/charges$/i);take(/^inventory/i);
  /* Dec 30, 2026 (Daniel): initials right under the cancellation policy, the waiver and the valuation, where the text says "[i] ...". A text without them
     (copies signed before) keeps the one "Shipper Initials" box */
  const own=imp.l.some(x=>INI.test(x)),ask=imp.l.map(x=>INI.test(x)?iniLine(x):/^\[x\] /i.test(x)?`<p style="${F};font-size:12px;margin:6px 0 2px;padding:6px 8px;border:1px solid ${BL}"><span style="font-size:15px;color:${BL}">☑</span> ${esc(x.slice(4)).replace(/^([^.]+\.)/,"<strong>$1</strong>")}</p>`
    :`<div style="${F};font-size:12px;margin:0 0 3px"><strong>${lead(x.replace(/^Overtime is /,"Overtime charge: Overtime is "),true)}</strong></div>`).join("");
  const td=(w,x,a)=>`<td style="width:${w}%;border:1px solid #b5b5b5;padding:4px 6px;${F};font-size:12px${a||""}">${x}</td>`,row=(a,b,c)=>`<tr>${td(36,a)}${td(40,b)}${td(24,c,";text-align:right")}</tr>`;
  const charges=`<table style="width:100%;border-collapse:collapse"><tbody>${row("<strong>Item</strong>","<strong>Rate</strong>","<strong>Cost</strong>")}${row("<strong>Minimum Labor Cost<br>(Not a Total Cost)</strong>","@HourlyRate<br>@CrewCount mover(s), @TruckCount truck(s)<br>@MinJobHours hour minimum","@CostForMinHours")}${row("Estimated fuel surcharge","one-time fee","@FuelSurchargeFee")}</tbody></table>`;
  const delays=sec(/^unexpected delays/i,"Unexpected Delays?"),pay=sec(/^form of payment/i),rate=sec(/^hourly rate/i),inc=sec(/^included/i),ext=sec(/^extra services/i),det=sec(/^payment details/i);
  const rest=S.filter(x=>!x.used).map(x=>head(x.t)+body(x.l)).join("");
  const top=b.slice(0,cut).replace(/>Estimate for Moving Services</,' style="font-size: 18px;">Estimate for Moving Services<').replace(/(<span) style="color: rgb\(44, 130, 201\);" style="font-size: 18px;"/,'$1 style="color: rgb(44, 130, 201); font-size: 18px;"');
  return top+`<div style="${F};font-size:14px;font-weight:bold;margin:4px 0 8px">${SM_ASK}</div>${ask}${own?"":'<div style="width:170px"><div class="initials-wrapper"><div class="initials fr-deletable" contenteditable="false" data-required="true"><div class="layout-helper">Initial (req.)</div></div><div class="initial-label">Shipper Initials*</div></div></div>'}<hr>`+
    cols(cen("Materials")+`<div style="font-size:12px">@EstimatedMaterialsTableAll</div>`+delays,
      cen("Job Charges")+charges+cen("Additional services")+"@AdditionalServicesTable"+cen("Valuation")+`<p style="${F};font-size:12px;margin:0 0 4px">${(val?val.l.filter(x=>!INI.test(x)):["@ValuationName","@ValuationDescription"]).join("<br>")}</p>${val?val.l.filter(x=>INI.test(x)).map(iniLine).join(""):""}<table style="width:100%"><tbody><tr><td style="font-size:12px">Declared value: @ValuationValue</td><td style="font-size:12px;text-align:right">Total Valuation Charges: @ValuationFee</td></tr></tbody></table>`)+"<hr>"+
    cols(pay+inc+ext,rate+det+rest)+`<div class="layout-helper page-break-after fr-deletable" contenteditable="false">Page Break</div><div style="${F};color:${BL};font-size:18px;font-weight:bold;margin:0 0 6px">Terms and Conditions</div><hr>`+
    tc.l.map(x=>`<p style="${F};font-size:11px;line-height:1.35;margin:0 0 5px;text-align:justify">${esc(x)}</p>`).join("")+"<hr>"+
    `<div><table class="table" style="width:100%"><tbody><tr><td style="width:100%">${head(acc.t)}${body(acc.l)}</td></tr><tr><td><div class="signature-wrapper"><div class="signature fr-deletable" contenteditable="false" data-required="true"><div class="layout-helper">Signature (required)</div></div><div class="signature-label">Shipper Signature</div></div></td></tr></tbody></table></div>`+
    head("Notes")+`<div style="${F};font-size:12px">@CustomerNotes</div>`+head("Inventory")+`<div class="fr-deletable" contenteditable="false">@InventoryPage</div>`}
/* the older layout (Dec 23 to 29, 2026), only for copies signed in it: the stored page is the binding estimate. ini: the customer initialed under the valuation */
function hourlyBody(b,text,ini){if(isSmLocal(b))return hourlySm(b,text);
  const cut=b.indexOf(">Form of Payment<"),t0=b.lastIndexOf("<table",cut),sig=b.indexOf('<div class="signature-wrapper"'),pb=b.search(/<div class="layout-helper page-break-after/);
  if(cut<0||t0<0||sig<0||pb<0||!isHourlyLayout(text))return "";
  const sigHtml=b.slice(sig,b.indexOf("</td>",sig)),pbHtml=b.slice(pb,b.indexOf("</div>",pb)+6);
  const F="font-family:Arial,Helvetica,sans-serif;color:#000",G="#0A3D0F",hr=`<hr style="border:0;border-top:2px solid ${G};margin:8px 0">`;
  const S=String(text).split(/\n(?=# )/).map(x=>{const L=x.split("\n");return {t:L[0].replace(/^# /,"").trim(),l:L.slice(1).map(y=>y.trim()).filter(Boolean),used:false}});
  const head=t=>`<div style="${F};font-size:14px;font-weight:bold;color:${G};margin:10px 0 4px;line-height:1.3">${esc(t)}</div>`;
  const body=(L,ul)=>{let h="",on=false;const li=x=>{if(!on){h+=`<ul style="${F};font-size:11.5px;line-height:1.4;margin:0 0 6px;padding-left:18px">`;on=true}h+=`<li>${x}</li>`},end=()=>{if(on){h+="</ul>";on=false}};
    L.forEach(x=>{const lead=y=>esc(y).replace(/^([A-Z][A-Za-z ]{3,28}:) /,"<strong>$1</strong> ");
      if(/^\[x\] /i.test(x)){end();h+=`<p style="${F};font-size:11.5px;line-height:1.4;margin:6px 0 2px;padding:6px 8px;border:1px solid ${G}"><span style="font-size:15px;color:${G}">☑</span> ${esc(x.slice(4)).replace(/^([^.]+\.)/,"<strong>$1</strong>")}</p>`}
      else if(/^- /.test(x))li(esc(x.slice(2)));else if(/^@[A-Za-z]+$/.test(x)){end();h+=`<div style="${F};font-size:11px">${x}</div>`}
      else if(ul)li(lead(x));else{end();h+=`<p style="${F};font-size:11.5px;line-height:1.4;margin:0 0 5px">${lead(x)}</p>`}});end();return h};
  const sec=(re,ul,t)=>{const x=S.find(y=>!y.used&&re.test(y.t));if(!x)return "";x.used=true;return head(t||x.t)+body(x.l,ul)};
  const cols=(l,r)=>`<div><table class="table" style="width:100%"><tbody><tr><td style="width:50%;padding:6px 8px;vertical-align:top">${l}</td><td style="width:50%;padding:6px 8px;vertical-align:top;border-left:1px solid #B5B5B5">${r}</td></tr></tbody></table></div>`;
  S[0].used=true;
  const pay=sec(/^form of payment/i),imp=sec(/^important terms/i,true),rate=sec(/^hourly rate/i),inc=sec(/^included/i),ext=sec(/^extra services/i),chg=sec(/charges$/i,false,"Charges"),val=sec(/^valuation/i),mat=sec(/^materials/i),inv=sec(/^inventory/i);
  const tc=S.find(y=>/^terms and conditions/i.test(y.t)),acc=S.find(y=>/acceptance/i.test(y.t));if(!tc||!acc)return "";tc.used=acc.used=true;
  const rest=S.filter(x=>!x.used).map(x=>head(x.t)+body(x.l)).join("");
  return b.slice(0,t0).replace(/>Binding Estimate</,">Hourly Estimate<")+cols(pay+imp,rate+rest)+hr+
    cols(inc+ext,chg+head("Job Details")+"@HourlyJobTable"+`<p style="${F};font-size:11px;margin:4px 0 3px">This estimate is based on the job details above. The final charges are based on the actual time.</p>`)+hr+
    cols(mat,val+(ini?iniBox("Customer initials"):""))+pbHtml+`<div style="${F};font-size:18px;font-weight:bold;color:${G};text-align:center;margin:0 0 6px">Terms and Conditions</div>${hr}`+
    tc.l.map(x=>`<p style="${F};font-size:11px;line-height:1.4;margin:0 0 5px;text-align:justify">${esc(x)}</p>`).join("")+hr+
    `<div><table class="table" style="width:100%"><tbody><tr><td style="width:60%;padding:6px 8px;vertical-align:top">${head(acc.t)}${body(acc.l)}</td><td style="width:40%;padding:6px 8px;vertical-align:bottom">${sigHtml}</td></tr></tbody></table></div>`+inv+"</div>"}
/* Dec 24, 2026: the template is Smart Moving's page; the prices in its sentences come from the CRM's own document text (Settings, Documents),
   so the printed copy, the customer's page and the settings always say the same thing. A sentence is only replaced when the CRM text has it. */
const WORDS=[[/Packing is not included and is billed separately at \$16 per box\./g,/Packing is not included and is billed separately per box:[^.\n]*\./],
  [/Heavy items over 250 lbs and pianos are charged only when[^<]*?Change Order Form\./g,/Heavy items over 250 lbs[^\n]*/],
  [/Any single item over 250 lb has a heavy item fee of \$150 per item\.(?= Pianos)/g,/Any single item over 250 lb[^\n]*?(?= Pianos)/],
  [/Included at no charge: one TV box for one TV, and wardrobe boxes\./g,/Included at no charge: one TV box[^\n]*/],
  [/Waiting time caused by access problems[^<]*?may be charged\./g,/Waiting time caused by access problems[^\n]*/]];
/* typing mistakes in Smart Moving's long distance and local pages that the CRM's text already has right */
const FIXES=[["Bill of Landing","Bill of Lading"],["beacuse this is a disounted lowcost option","because this is a discounted low-cost option"],["1,5*rate","1.5*rate"],["303 Market St, Ste 102 San Diego, CA 92101","420 w16th St, National City, CA 91950"],["unless you are purchased additional","unless you purchase additional"]];
function crmWords(b,txt){txt=String(txt||"");if(!txt)return b;
  FIXES.forEach(([a,c],i)=>{if(b.includes(a)&&(!i||!txt.includes(a)))b=b.split(a).join(c)});
  if(!/No verbal agre(?!e)/.test(txt))b=b.replace(/ ?No verbal agre(?=<br>)/,"");
  WORDS.forEach(([re,find])=>{const m=txt.match(find);if(m)b=b.replace(re,()=>esc(m[0].trim()))});
  if(/please sign the gratuity request when the job is completed\./.test(txt))b=b.replace(/, or tap (?:"|&quot;|“)Gratuity(?:"|&quot;|”) in the app(?=\.)/g,"");
  if(/@CardFeePercent/.test(txt))b=b.replace(/adds a 3% card fee/g,"adds a @CardFeePercent card fee");
  if(/@SignedEstimateTotal/.test(txt))b=b.replace(/@EstimatedJobTotal/g,"@SignedEstimateTotal");
  if(/@ExtraServicesList/.test(txt))b=b.replace(/<ul[^>]*>(?:(?!<\/ul>)[\s\S])*?Packing: \$16 per box, box included[\s\S]*?<\/ul>/,"@ExtraServicesList");
  return iniBoxes(b,txt)}
/* Dec 30, 2026 (Daniel): boxes the customer initials with a tap. They are lines of the document text, "[i] Shipper initials: cancellation policy",
   "... no in-person estimate" and "... valuation", so a copy signed with an older text never gets a box the customer did not see. */
const INI=/^\[i\] Shipper initials: /,iniLine=x=>iniBox(x.slice(4)).replace("width:140px","width:230px;max-width:100%");
const noIni=t=>String(t||"").split("\n").filter(l=>!INI.test(l)).join("\n");
function iniBoxes(b,txt){const L=String(txt).split("\n").filter(l=>INI.test(l)),at=re=>{const l=L.find(x=>re.test(x));return l?iniLine(l):""},ca=at(/cancellation/i),wa=at(/in-person/i),va=at(/valuation/i);
  if(ca)b=b.replace(/Verbal cancellations will not be accepted\.[\s\S]*?<\/ul>/,m=>m+ca);
  const own=/@Valuation/.test(b); /* the binding page has no valuation of its own: the choice is written out above its box */
  const vb=va&&!own?`<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;color:#0A3D0F;margin:10px 0 4px">Valuation</div><p style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#000;line-height:1.45;margin:0 0 4px"><strong>@ValuationName</strong><br>@ValuationDescription</p>${va}`:"";
  if(wa||vb)b=b.replace(/<p [^>]*><span[^>]*>☑<\/span>(?:(?!<\/p>)[\s\S])*?in-person or video estimate[\s\S]*?<\/p>/,m=>m+wa+vb);
  if(va&&own)b=b.replace(/<div>\s*<span[^>]*>@ValuationOptionsTable<\/span>\s*<\/div>/,m=>m+va);
  return b}
/* ---------- papers Smart Moving has no template for (Dec 26, 2026) ----------
   Drawn on Smart Moving's own page with the CRM's words: the shared truck contract is the long distance contract with the two shared truck
   sections added; the delivery acceptance has the header, title line and signature box of Smart Moving's short forms. */
const secOf=(txt,re)=>{const x=String(txt||"").split(/\n(?=# )/).find(y=>re.test(y.split("\n")[0]));return x?x.split("\n").slice(1).map(l=>l.trim()).filter(Boolean):null};
const lead=y=>esc(y).replace(/^([A-Z][A-Za-z ]{3,28}:) /,"<strong>$1</strong> ");
const iniBox=l=>`<div class="initials-wrapper" style="width:140px"><div class="initials fr-deletable" contenteditable="false" data-required="true"><div class="layout-helper">Initial</div></div><div class="initial-label">${esc(l)}</div></div>`;
function sharedBody(b,txt){const a=secOf(txt,/^# Shared Truck Service/i),pr=secOf(txt,/^# Price/i),at=b.indexOf("<strong>Your Rights and Responsibilities</strong>");if(!a||at<0)return "";
  const sec=(t,L)=>`<strong>${t}</strong><br>`+L.map(l=>/^\[i\] /.test(l)?iniBox(l.slice(4)):lead(l)+"<br>").join("")+"<br>";
  const title=(String(txt).match(/^# (Shared[^\n]*)/m)||[])[1]||"Shared Truck Contract / Bill of Lading",fee=(String(txt).match(/^(The shared truck fee will not[^\n]*)/m)||[])[1];
  b=b.slice(0,at)+sec("Shared Truck Service",a)+(pr?sec("Price",pr):"")+b.slice(at);
  b=b.replace(/Bill of La(?:n)?ding \/ Contract for Moving Services/,()=>esc(title));
  return fee?b.replace(/The truck fee will not change unless[^<]*?dates\./,()=>esc(fee)):b}
function deliveryBody(b,txt){const hr=b.match(/<hr[^>]*>/);if(!hr)return "";const F=`${FONT};font-size:12px;color:#000;line-height:1.45`,L=secOf(txt,/^# Delivery Acceptance/i);if(!L)return "";
  const p=x=>`<p style="${F};margin:0 0 6px;text-align:justify">${x}</p>`;
  return b.slice(0,b.indexOf(hr[0])).replace("Phone Estimate Waiver","Delivery Acceptance")+hr[0]+p("<strong>Customer:</strong> @CustomerName")+L.filter(l=>!/^Date: @JobDate/.test(l)&&!/^Signature|^Customer Signature/i.test(l)).map(l=>p(lead(l))).join("")+hr[0]+
    `<table class="table" style="width:100%"><tbody><tr><td style="width:50%;padding:6px 8px;vertical-align:top"><div class="signature-wrapper"><div class="signature fr-deletable" contenteditable="false" data-required="true"><div class="layout-helper">Signature (required)</div></div><div class="signature-label" style="${F}">Customer Signature</div></div></td><td style="width:50%"></td></tr></tbody></table></div>`}
const ownBody=(key,b,txt)=>key==="shared-contract"?sharedBody(b,txt):key==="delivery-acceptance"?deliveryBody(b,txt):b;
const crmText=key=>{const d=((typeof SET!=="undefined"&&Array.isArray(SET.docs))?SET.docs:[]).find(x=>x&&x.id===key);return d&&d.body||""};
/* which template a document is drawn from */
async function docTpl(key,id,opts){
  if(opts&&opts.tplBody){const b=ownBody(key,crmWords(opts.tplBody,opts.tplText),opts.tplText);return {id,title:"",body:/^nonbinding-/.test(key)?nbText(b):b}} /* signed on this very page: the page saved with the signature */
  /* a contract signed before Dec 29, 2026 without its page stored keeps the page with the "will not be present" boxes */
  const old=!!(opts&&opts.sig)&&/-contract$/.test(key);
  /* a signed copy without its page stored: today's text without the initials boxes, which that customer may not have seen */
  const paged=opts&&opts.sig&&(opts.sig.answers||{}).tpl==="1",txtOf=k=>opts&&opts.sig&&!opts.sig.draft?noIni(crmText(k)):crmText(k);
  const isNb=/^nonbinding-/.test(key)||(key==="binding-estimate"&&typeof isNonBinding==="function"&&!opts&&isNonBinding(P.opp,curEst()));
  if(isNb){const t=await tpl(id,old);return {...t,title:nbText(t.title),body:nbText(t.edited?t.body:crmWords(t.body,txtOf(key)))}}
  if(key==="local-estimate"&&!(SET["smx:doc:"+id]||{}).sections){
    const said=opts&&opts.cert?opts.cert.rendered:null; /* a copy signed before this layout keeps the layout it was signed in */
    if(said==null||isHourlyLayout(said)){try{const d=(Array.isArray(SET.docs)?SET.docs:[]).find(x=>x&&x.id===key),own=opts&&opts.docText,txt=isHourlyLayout(own)?(paged?own:noIni(own)):d&&isHourlyLayout(d.body)?txtOf(key):DOC_HOURLY,b=await tpl(said==null||said.includes(SM_ASK)?id:MAP["binding-estimate"]),h=hourlyBody(b.body,txt,!!(opts&&opts.sig&&(opts.sig.inits||[]).filter(Boolean).length));if(h)return {...b,title:"Hourly Estimate",body:h,own:true}}catch(e){console.warn("hourly layout",e)}}}
  const t=await tpl(id,old);if(/^(shared-contract|delivery-acceptance)$/.test(key)){const own=ownBody(key,crmWords(t.body,crmText(key)),crmText(key));if(!own)throw new Error("No template");return {...t,title:key==="shared-contract"?"Shared Truck Contract":"Delivery Acceptance",body:own,own:true}}
  return t.edited?t:{...t,body:crmWords(t.body,txtOf(key))}}

/* ---------- formatting ---------- */
const phone=p=>{const d=String(p||"").replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(p||"")};
const dt=v=>{if(!v)return "";const s=String(v);if(/^\d{4}-\d{2}-\d{2}$/.test(s))return sdate(s);if(/^\d{8}$/.test(s))return sdate(s.slice(0,4)+"-"+s.slice(4,6)+"-"+s.slice(6));const d=new Date(s);return isNaN(d)?"":d.toLocaleDateString("en-US",{timeZone:TZ})};
const STATE={CA:"California",California:"California"};
/* the street box often holds the whole address ("961 Wild Oak Road, Chula Vista, California 91910"): keep only the street, the city line follows */
function street(st,city,zip){const s=String(st||"").trim();if(!s.includes(","))return s;const low=s.toLowerCase(),c=String(city||"").trim().toLowerCase();
  let i=c?low.lastIndexOf(", "+c):-1;if(i>0&&/^[\s,]*(?:$|[a-z. ]*,?\s*(?:\d{5})?(?:-\d{4})?\s*,?\s*(?:usa|united states)?\s*$)/i.test(s.slice(i+2+c.length)))return s.slice(0,i).trim();
  if(zip&&s.includes(zip))return s.replace(new RegExp(",?\\s*(?:CA|California)?,?\\s*"+String(zip).replace(/\W/g,"")+".*$","i"),"").trim()||s;return s}
function addrLines(o,p){const ex=((o.extra||{}).stops||{})[p==="origin"?"origin":"dest"]||{};const st=o[p+"_address"]||"",city=o[p+"_city"]||"",zip=o[p+"_zip"]||"";
  const state=ex.state||o[p+"_state"]||"California";const l3=[city,(STATE[state]||state)].filter(Boolean).join(", ")+(zip?" "+zip:"");
  return [street(st,city,zip),ex.unit?"Unit #"+String(ex.unit).replace(/^\s*(?:unit)?\s*#?\s*/i,""):"",l3.trim()].filter(Boolean)}
/* Smart Moving's walk distance wording (100 ft steps, Standard Long Carry) */
const walkTxt=w=>{w=Math.round(N(w));return w<=0?"Less than 100 feet":w>=10?"More than 1000 feet":`${w*100} to ${(w+1)*100-1} feet`};
const FLIGHTS=["No Stairs","One Flight","Two Flights","Three Flights","Four Flights","Five Flights","Six Flights"];
/* stops between the origin and the destination (extra.stops.mid) */
function midLines(s){const state=s.state||"California";const l3=[s.city,(STATE[state]||state)].filter(Boolean).join(", ")+(s.zip?" "+s.zip:"");
  return [street(s.address,s.city,s.zip),s.unit?"Unit #"+String(s.unit).replace(/^\s*(?:unit)?\s*#?\s*/i,""):"",l3.trim()].filter(Boolean)}

/* ---------- inventory: Smart Moving's @InventoryTable (room header + two columns of items) ---------- */
function invRows(){const E=curEst();return (E.rooms||[]).map(r=>({name:r.name||"Room",items:(r.items||[]).map(it=>{const q=N(it.q),c=N(it.c),lb=N(it.lb);
  return {n:it.n||"Item",q,ng:N(it.ng),vol:R2(q*c),wt:R2(q*(lb>0?lb:c*7))}})}))}
function inventoryTable(){
  const hr=curEst().method==="hourly"&&!isLDMove(P.opp),rooms=hr?invRows().filter(r=>r.items.length):invRows();if(!rooms.length)return `<p style="font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#555">${hr?esc(noItems(P.opp,hourlyFacts().vol,hourlyFacts().weight)):"No inventory entered."}</p>`;
  const th=`font-family:Arial,Helvetica,sans-serif;font-size:8px;font-weight:bold;color:#000;padding:2px 4px;border:1px solid #c8c8c8;text-align:center;vertical-align:bottom`;
  const td=`font-family:Arial,Helvetica,sans-serif;font-size:8.5px;color:#000;padding:3px 4px;border:1px solid #c8c8c8`;
  if(BIG())return webInventory(rooms);
  const cell=it=>it?`<td style="${td};text-align:left">${esc(it.n)}</td><td style="${td};text-align:center">${it.q||"--"}</td><td style="${td};text-align:center">${it.ng||"--"}</td><td style="${td};text-align:right">${f2(it.vol)}</td><td style="${td};text-align:right">${f2(it.wt)}</td>`:`<td style="${td}"></td><td style="${td}"></td><td style="${td}"></td><td style="${td}"></td><td style="${td}"></td>`;
  const hcol=`<th style="${th};text-align:left;width:26%">Item Description</th><th style="${th};width:5%">Going</th><th style="${th};width:5%">Not<br>Going</th><th style="${th};width:7%">Vol</th><th style="${th};width:7%">Wt</th>`;
  return rooms.map(r=>{const tq=r.items.reduce((t,i)=>t+i.q,0),tv=r.items.reduce((t,i)=>t+i.vol,0),tw=r.items.reduce((t,i)=>t+i.wt,0);const rows=[];
    for(let i=0;i<r.items.length;i+=2)rows.push(`<tr>${cell(r.items[i])}${cell(r.items[i+1])}</tr>`);
    const lab=`font-family:Arial,Helvetica,sans-serif;font-size:8px;color:#000;font-weight:bold`,val=`font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:bold;color:#000`;
    return `<table style="width:100%;border-collapse:collapse;border:1px solid #9a9a9a;margin-top:9px;page-break-inside:avoid"><tr>
      <td style="padding:4px 5px;width:40%"><div style="${lab}">Room Name</div><div style="${val}">${esc(r.name)}</div></td>
      <td style="padding:4px 5px;text-align:right;width:20%"><div style="${lab}">Total Going</div><div style="${val}">${tq}</div></td>
      <td style="padding:4px 5px;text-align:right;width:20%"><div style="${lab}">Total Volume</div><div style="${val}">${f2(tv)} cuft</div></td>
      <td style="padding:4px 5px;text-align:right;width:20%"><div style="${lab}">Total Weight</div><div style="${val}">${f2(tw)} lbs</div></td></tr></table>
     <table style="width:100%;border-collapse:collapse;page-break-inside:auto"><tr>${hcol}${hcol}</tr>${rows.join("")}</table>`}).join("")+
    (()=>{const all=rooms.flatMap(r=>r.items),q=all.reduce((t,i)=>t+i.q,0),v=all.reduce((t,i)=>t+i.vol,0),w=all.reduce((t,i)=>t+i.wt,0);
      return `<table style="width:100%;border-collapse:collapse;border:1px solid #9a9a9a;margin-top:9px;background:#f4f4f4"><tr><td style="padding:5px;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:bold">Inventory Totals</td><td style="padding:5px;text-align:right;font-family:Arial,Helvetica,sans-serif;font-size:11px"><b>${q}</b> items</td><td style="padding:5px;text-align:right;font-family:Arial,Helvetica,sans-serif;font-size:11px"><b>${f2(v)}</b> cuft</td><td style="padding:5px;text-align:right;font-family:Arial,Helvetica,sans-serif;font-size:11px"><b>${f2(w)}</b> lbs</td></tr></table>`})();
}

/* the same inventory with the sizes of Smart Moving's signing page (screen, not PDF) */
function webInventory(rooms){const c=it=>it?`<td>${esc(it.n)}</td><td class="r">${it.q||"--"}</td><td class="r">${it.ng||"--"}</td><td class="r">${f2(it.vol)}</td><td class="r">${f2(it.wt)}</td>`:"<td></td><td></td><td></td><td></td><td></td>",
  h='<th class="d">Item Description</th><th>Going</th><th>Not<br>Going</th><th>Vol</th><th>Wt</th>',s=(L,k)=>L.reduce((t,i)=>t+i[k],0),
  head=(a,n,L)=>`<table class="smi-r"><tbody><tr><td><small>${a}</small><b>${esc(n)}</b></td><td class="r"><small>Total Going</small><b>${s(L,"q")}</b></td><td class="r"><small>Total Volume</small><b>${f2(s(L,"vol"))} cuft</b></td><td class="r"><small>Total Weight</small><b>${f2(s(L,"wt"))} lbs</b></td></tr></tbody></table>`;
  return `<div class="smi">`+rooms.map(r=>{let t="";for(let i=0;i<r.items.length;i+=2)t+=`<tr>${c(r.items[i])}${c(r.items[i+1])}</tr>`;return head("Room Name",r.name,r.items)+`<table class="smi-t"><thead><tr>${h}${h}</tr></thead><tbody>${t}</tbody></table>`}).join("")+(rooms.length>1?head("All Rooms","Inventory Totals",rooms.flatMap(r=>r.items)):"")+"</div>"}

/* ---------- charges: Smart Moving's @EstimatedChargesTableNarrow ---------- */
function paidTotal(){if(CTX&&CTX.paid!=null)return R2(CTX.paid);const X=P.smx||{};const sm=(window.smPays?window.smPays(X,P.payments):X.payments||[]).filter(p=>!p.voided).reduce((t,p)=>t+N(p.amount)-N(p.refunded),0);
  const crm=(P.payments||[]).reduce((t,p)=>t+(/refund/i.test(p.kind||"")?-Math.abs(N(p.amount)):N(p.amount)),0);return R2(sm+crm)}
function chargesNarrow(){
  const c=curCalc(),paid=paidTotal();
  const b=`border:1px solid #b5b5b5;padding:${BIG()?"8px":"4px 5px"};font-family:Arial,Helvetica,sans-serif;font-size:${BIG()?"11px":"9px"};color:#000;vertical-align:top`;
  const nb=asNow()&&isNonBinding(P.opp,curEst())||!!CTX&&/^nonbinding-/.test(CTX.key||"");
  /* Dec 26, 2026: a truck fee job's estimate shows the truck fee and the hourly rate, no totals. A signed copy keeps what was signed; contracts keep their totals */
  const tf=tfOn(P.opp,c);
  if(tf){const th=`${b};${BIG()?"font-size:12px;":""}font-weight:bold;text-align:center`,r=(x,y,v)=>`<tr><td style="${b}">${esc(x)}</td><td style="${b}">${esc(y||"")}</td><td style="${b};text-align:right">${v}</td></tr>`,net=l=>money(R2(N(l.amount)-N(l.disc)));
    return `<table style="width:100%;border-collapse:collapse"><tr><th style="${th};width:34%">Item</th><th style="${th};width:33%">Rate</th><th style="${th}">Cost</th></tr>${tf.trucks.map(l=>r(l.label,l.detail,net(l))).join("")}${r("Loading and unloading",[tf.men?tf.men+" movers":"",tf.incT].filter(Boolean).join(". "),tf.rate?money(tf.rate)+"/hr":"hourly")}${tf.rest.map(l=>r(l.label,l.detail,net(l))).join("")}${tf.disc?r("Discount","","-"+money(R2(tf.disc))):""}${paid?r("Payments","","("+money(paid)+")"):""}<tr><td colspan="3" style="${b};font-weight:bold">${tf.note}</td></tr></table>`}
  const rows=(c.lines||[]).map(l=>`<tr><td style="${b}">${esc(nb?nbText(l.label):l.label)}</td><td style="${b}">${esc(l.detail||"")}</td><td style="${b};text-align:right">${money(R2(N(l.amount)-N(l.disc)))}</td></tr>`).join("");
  const sum=(l,v)=>`<tr><td style="${b};font-weight:bold">${l}</td><td style="${b}"></td><td style="${b};text-align:right;font-weight:bold">${v}</td></tr>`;
  const sub=N(c.subtotal)||(c.lines||[]).reduce((t,l)=>t+N(l.amount)-N(l.disc),0);
  return `<table style="width:100%;border-collapse:collapse"><tr><th style="${b};${BIG()?"font-size:12px;":""}font-weight:bold;text-align:center;width:34%">Item</th><th style="${b};${BIG()?"font-size:12px;":""}font-weight:bold;text-align:center;width:33%">Rate</th><th style="${b};${BIG()?"font-size:12px;":""}font-weight:bold;text-align:center">Cost</th></tr>${rows}
    ${sum("Subtotal",money(R2(sub)))}${N(c.discount)?sum("Discount","-"+money(R2(c.discount))):""}${sum("Grand Total",money(R2(c.total)))}${`<tr><td style="${b}">Payments</td><td style="${b}"></td><td style="${b};text-align:right">${paid?"("+money(paid)+")":"--"}</td></tr>`}${sum("Balance Due",money(Math.max(0,R2(N(c.total)-paid))))}</table>${hourlyNote(c)}`;
}
/* Dec 29, 2026 (Daniel): the hourly contract is signed once and the hours can change after it. It says so right under the charges, before
   the customer signs. A copy signed before this note existed does not get it. */
const HNOTE="This is an hourly contract.";
function hourlyNote(c){const k=(CTX&&CTX.key)||KEY;if(k!=="local-contract"||(CTX&&CTX.sig&&CTX.cert&&!String(CTX.cert.rendered||"").includes(HNOTE)))return "";
  const L=c.lines||[],lab=L.find(l=>/\/\s*hr/.test(l.detail||"")),fu=L.find(l=>/fuel/i.test((l.cat||"")+" "+(l.label||"")));if(!lab)return "";
  const d=String(lab.detail).replace(/,/g,""),rate=N((d.match(/\$([\d.]+)\s*\/\s*hr/i)||[])[1]),h=N((d.match(/×\s*([\d.]+)\s*hrs?/i)||[])[1]);if(!rate)return "";
  return `<div style="border:1px solid #b5b5b5;border-top:0;padding:${BIG()?"8px":"5px"};font-family:Arial,Helvetica,sans-serif;font-size:${BIG()?12:9.5}px;line-height:1.4;color:#000"><strong>${HNOTE}</strong> The total above is an estimate${h?" for "+h+" hours":""}. The final total is the actual hours, including double drive time, at ${money(rate)} per hour with a 3-hour minimum${fu?", plus the "+money(R2(N(fu.amount)-N(fu.disc)))+" fuel fee":""} and any materials or services used. It can be higher or lower than this estimate. The overtime rates in this contract apply after 8 hours or after 6 PM.</div>`}
function chargesWide(){const c=curCalc();const b=`padding:4px 5px;font-family:Arial,Helvetica,sans-serif;font-size:${BIG()?12:10}px;color:#333`;
  return `<table style="width:100%;border-collapse:collapse"><tr style="background:#1b6ec2;color:#fff"><th style="${b};color:#fff;text-align:left">Name</th><th style="${b};color:#fff;text-align:left">Rate</th><th style="${b};color:#fff;text-align:right">Total Cost</th></tr>${(c.lines||[]).map(l=>`<tr><td style="${b}">${esc(l.label)}</td><td style="${b}">${esc(l.detail||"")}</td><td style="${b};text-align:right">${money(R2(N(l.amount)-N(l.disc)))}</td></tr>`).join("")}<tr><td colspan="2" style="${b};text-align:right;font-weight:bold">Total</td><td style="${b};text-align:right;font-weight:bold">${money(R2(c.total))}</td></tr></table>`}
function paymentsList(){const X=P.smx||{},L=[];(window.smPays?window.smPays(X,P.payments):X.payments||[]).filter(p=>!p.voided).forEach(p=>L.push(`<div><b>${money(N(p.amount))}</b> was paid on ${dt(p.at)}${p.last4?` by ${esc(p.brand||"card")} card ending in ${esc(p.last4)}`:p.method?" by "+esc(p.method):""}.</div>`));
  (P.payments||[]).forEach(p=>L.push(`<div><b>${money(N(p.amount))}</b> was paid on ${dt(p.paid_at)}${p.method?" by "+esc(p.method):""}.</div>`));return L.join("")}


/* ---------- valuation, materials, additional services (Smart Moving's @Valuation…, @MaterialsTableAll, @AdditionalServicesTable05) ---------- */
const FONT="font-family:Arial,Helvetica,sans-serif";
function valOptions(){const raw=(CTX&&CTX.valuation!=null)?CTX.valuation:((typeof SET!=="undefined"&&SET&&SET.valuation)||"");
  return String(raw||"").split(/\n/).map(l=>l.split("|").map(x=>x.trim())).filter(a=>a[0]).map(a=>({name:a[0],fee:N(a[1]),text:a[2]||""}))}
function valChosen(){const c=curCalc(),L=valOptions(),n=String(c.valuation||"").trim();
  const hit=n?L.find(v=>v.name===n)||L.find(v=>v.name.toLowerCase()===n.toLowerCase()):null;
  return hit?{...hit,text:c.valuationText||hit.text}:(n?{name:n,fee:0,text:c.valuationText||""}:null)}
function valuationTable(){const v=valChosen();
  if(v)return `<div style="${FONT};font-size:12px;font-weight:bold;color:#000;margin:8px 0 6px">${esc(v.name)}</div><div style="${FONT};font-size:11px;color:#333;line-height:1.35">${esc(v.text)}</div>`;
  return valOptions().map(x=>`<div style="${FONT};font-size:11px;margin:4px 0"><span style="display:inline-block;width:10px;height:10px;border:1px solid #777;margin-right:6px;vertical-align:-1px"></span><b>${esc(x.name)}</b>${x.fee?" · "+money(x.fee):""}</div>`).join("")}
function valuationValue(){const o=P.opp,ex=o.extra||{},c=curCalc(),v=valChosen(),n=String((v&&(v.name+" "+v.text))||"");
  if(N(ex.declared_value))return money(N(ex.declared_value));if(/25,?000/.test(n))return money(25000);if(/home|own .*insurance/i.test(n))return money(0);return money(R2(N(c.weight)*0.6))}
const valuationFee=()=>{const v=valChosen();return money(v?R2(v.fee):0)};
/* Smart Moving's materials table: one row per material with quantity and rate, and on an hourly estimate the rest of the price list */
function materialsTable(){const c=curCalc(),E=curEst(),hr=E.method==="hourly"&&!isLDMove(P.opp);
  const M=estMaterials(E,c,hr&&(asNow()||!!c.mats)),L=M.used.concat(M.rest);
  const b=`border:1px solid #b5b5b5;padding:3px 4px;${FONT};font-size:${BIG()?11:8.5}px;color:#000`,h=b+";font-weight:bold;text-align:center",no=`<td style="${b};text-align:center">--</td><td style="${b};text-align:right">--</td>`;
  const rows=L.map(m=>`<tr><td style="${b}">${esc(m.n)}</td><td style="${b};text-align:center">${m.q||"--"}</td><td style="${b};text-align:right">${m.p==null?"--":money(m.p)}</td>${no}${no}<td style="${b};text-align:right">${m.t?money(R2(m.t)):"--"}</td></tr>`).join("")+(hr&&M.used.length?`<tr><td style="${b};font-weight:bold" colspan="7">Materials on this estimate</td><td style="${b};text-align:right;font-weight:bold">${money(R2(M.used.reduce((t,m)=>t+m.t,0)))}</td></tr>`:"");
  return `<table style="width:100%;border-collapse:collapse;margin-top:4px"><tr><th style="${h}" rowspan="2">Description</th><th style="${h}" colspan="2">Materials</th><th style="${h}" colspan="2">Packing</th><th style="${h}" colspan="2">Unpacking</th><th style="${h}" rowspan="2">Total</th></tr><tr><th style="${h}">Qty</th><th style="${h}">Rate</th><th style="${h}">Qty</th><th style="${h}">Rate</th><th style="${h}">Qty</th><th style="${h}">Rate</th></tr>${rows||`<tr><td style="${b};color:#555" colspan="8">No materials on this estimate</td></tr>`}</table>`}
/* an hourly estimate without an item list still has a volume, weight and double drive time, from its move size and addresses */
function hourlyFacts(){const c=curCalc(),o=P.opp,v=N(c.vol)||typicalVol(o.move_size,SET);return {vol:v,weight:N(c.weight)||Math.round(v*(N((SET.tariff||{}).lb_per_cuft)||7)),drive:doubleDrive(o,curEst())}}
function addServicesTable(own){const c=curCalc(),L=own||(c.lines||[]).filter(l=>/additional|service/i.test(l.cat||""));
  const b=`border:1px solid #b5b5b5;padding:${BIG()?"6px 8px":"3px 4px"};${FONT};font-size:${BIG()?11:9}px;color:#000`,h=b+";font-weight:bold;text-align:center";
  return `<table style="width:100%;border-collapse:collapse;margin:4px 0 8px"><tr><th style="${h};width:40%">Name</th><th style="${h}">Rate</th><th style="${h}">Subtotal</th></tr>${L.map(l=>`<tr><td style="${b}">${esc(l.label)}</td><td style="${b}">${esc(l.detail||"")}</td><td style="${b};text-align:right">${money(R2(N(l.amount)-N(l.disc)))}</td></tr>`).join("")}</table>`}

/* ---------- all tokens ---------- */
function tokens(){
  const o=P.opp,ex=o.extra||{},C=(typeof SET!=="undefined"&&SET.company)||{},c=curCalc(),E=curEst();
  const I=((P.smx||{}).info)||{},sj=(I.jobs||[])[0]||{},so=(ex.stops||{}).origin||{},sd=(ex.stops||{}).dest||{};const MID=Array.isArray((ex.stops||{}).mid)?ex.stops.mid:[];
  /* the CRM name wins: when the name is corrected in the CRM, every document shows the new name (Smart Moving's copy can be stale) */
  const cust=o.customer_name||(P.smx&&P.smx.cust)||"";
  const addr=String(C.address||"").split(/,\s*/);const caddr=addr.length>=3?addr.slice(0,-2).join(" ")+" "+addr[addr.length-2]+", "+addr[addr.length-1].replace(/^California\b/,"CA"):(C.address||"");
  const fmt=a=>a.map(esc).join("<br>");const hcLine=s=>`<br><span style="font-size:.92em">Stairs: ${FLIGHTS[Math.min(6,N((s||{}).flights))]||"No Stairs"} · Elevator: ${(s||{}).elevator?"Yes":"No"} · Walk distance: ${walkTxt((s||{}).walk)}</span>`;const ol=addrLines(o,"origin"),dl=addrLines(o,"dest");
  const custom=(I.custom||[]).map(x=>x.value);
  /* the numbers typed on the Sales tab; a signed copy uses the ones in the text the customer had on the screen, never today's */
  if(asNow()||CTX.web){[ex.items_to_assemble,ex.glass_items].forEach((v,i)=>{if(v!=null&&v!=="")custom[i]=v})}
  else{const said=String((CTX.cert||{}).rendered||"");[/take apart[^|\n]*[|\s]+(\d+)/i,/glass[^|\n]*to wrap[^|\n]*[|\s]+(\d+)/i].forEach((q,i)=>{const m=said.match(q);if(m)custom[i]=m[1]})}const hourly=E.method==="hourly";
  const T={
    CompanyLogo:`<img src="${location.origin}/logo-black.svg" alt="" style="width:154px;height:auto">`,CompanyName:esc(C.name||"Elite Furniture Moving"),CompanyPhone:esc(C.phone||"(619) 731-0745"),
    CompanyStateLicenseNumber:esc(C.license||"CAL T-0192378"),CompanyAddress:esc(caddr),CompanyEmail:esc(C.email||""),CompanyWebsite:"elitefurnituremoving.com",
    CustomerName:esc(cust),CustomerAndContactNames:esc([...new Set([cust].concat(((P.smx&&P.smx.contacts)||[]).filter(x=>x!==P.smx.cust)))].filter(Boolean).join(", ")),CustomerPhoneNumber:esc(phone(o.phone)),CustomerPhoneWithType:esc(phone(o.phone)),CustomerEmail:esc(o.email||""),
    ConsigneePhoneNumber:esc(phone(o.phone)),BilledAddressFormatted:fmt(ol),
    JobNumber:esc(o.quote_number+"-1"),QuoteNumber:esc(o.quote_number),JobDate:dt(o.service_date),EstimateCreatedDate:dt(o.created_at),InvoiceDate:dt(window.crmInvDate&&crmInvDate(o))||new Date().toLocaleDateString("en-US",{timeZone:TZ}),DueDate:dt(o.service_date),
    ArrivalWindow:esc(ex.arrival_window||sj.arrival||""),PickupSpreadFirstAvailableDate:(d=>d?dt(d):"to be confirmed")((ex.windows||{}).pu_from),PickupSpreadLastAvailableDate:(d=>d?dt(d):"to be confirmed")((ex.windows||{}).pu_to||(ex.windows||{}).pu_from),DeliverySpreadFirstAvailableDate:(d=>d?dt(d):"to be confirmed")((ex.windows||{}).de_from),DeliverySpreadLastAvailableDate:(d=>d?dt(d):"to be confirmed")((ex.windows||{}).de_to||(ex.windows||{}).de_from),PickupWindow:(w=>w&&w.pu_from?dt(w.pu_from)+(w.pu_to&&w.pu_to!==w.pu_from?" to "+dt(w.pu_to):""):"to be confirmed")(ex.windows),DeliveryWindow:(w=>w&&w.de_from?dt(w.de_from)+(w.de_to&&w.de_to!==w.de_from?" to "+dt(w.de_to):""):"to be confirmed")(ex.windows),PricingType:hourly?"Hourly":"Flat Rate",Binding:(ex.sm_is_binding!=null?!!ex.sm_is_binding:!hourly&&!/inter|intra|long/i.test(o.move_type||""))?"Binding":"Non-Binding",
    OriginFormatted:fmt(ol)+hcLine(so),DestinationFormatted:fmt(dl)+hcLine(sd),StopsFormatted:MID.length?MID.map(m=>`<b>${m.type==="DropOff"?"Drop-off":"Pick-up"}:</b> `+midLines(m).map(esc).join(", ")).join("<br>"):"<i>None planned</i>",
    StopsStairs:MID.map(m=>"Stairs: "+(FLIGHTS[Math.min(6,N(m.flights))]||"No Stairs")).join("<br>"),StopsElevator:MID.map(m=>"Elevator: "+(m.elevator?"Yes":"No")).join("<br>"),StopsWalkDistance:MID.map(m=>"Walk distance: "+walkTxt(m.walk)).join("<br>"),
    OriginStreet:esc(o.origin_address||""),OriginCity:esc(o.origin_city||""),OriginState:esc(so.state||"California"),OriginZip:esc(o.origin_zip||""),
    DestinationStreet:esc(o.dest_address||""),DestinationCity:esc(o.dest_city||""),DestinationState:esc(sd.state||"California"),DestinationZip:esc(o.dest_zip||""),
    OriginFlightsOfStairs:String(N(so.flights)),DestinationFlightsOfStairs:String(N(sd.flights)),OriginHasElevator:so.elevator?"Yes":"No",DestinationHasElevator:sd.elevator?"Yes":"No",
    OriginWalkDistance:walkTxt(so.walk),DestinationWalkDistance:walkTxt(sd.walk),
    Volume:f2(c.vol),Weight:Math.round(N(c.weight)).toLocaleString("en-US"),CrewCount:String(N(c.men)||""),
    CustomField01:esc(custom[0]??"0"),CustomField02:esc(custom[1]??"0"),CustomField03:esc(custom[2]??""),
    CrewMemberList:esc(o.crew_names||"--"),FullCrewList:esc(o.crew_names||"--"),SalesPersonName:esc(o.sales_rep||""),MinJobHours:"3",WarehouseAddressFull:esc(C.warehouse_address||C.address||""),TruckList:esc(o.truck_names||"--"),CrewNotes:esc(((ex.notes||{}).crew)||""),CustomerNotes:esc(((ex.notes||{}).customer)||""),
    EstimatedChargesTableNarrow:chargesNarrow(),ChargesTableNarrow:chargesNarrow(),ChargesTable:chargesNarrow(),ChargesTableWide:chargesWide(),
    EstimatedJobTotal:money(R2(c.total)),JobTotal:money(R2(c.total)),EstimatedTotal:money(R2(c.total)),Discounts:N(c.discount)?money(R2(c.discount)):CTX&&CTX.key==="full-final-compensation"||KEY==="full-final-compensation"?"____________":"$0.00",
    InventoryTable:inventoryTable(),InventoryPage:inventoryTable(),PaymentDetailsList:paymentsList(),IsPaid:"",
    EstimatedTotalTimeFormatted:c.hours?R2(c.hours)+" hours":"",CostForMinHours:"",DoubleDriveTimeFormatted:"",EstimatedTravelTimeFormatted:"",FuelSurchargeFee:"",
    AdditionalServicesTable:addServicesTable(),AdditionalServicesTable05:addServicesTable(),EstimatedMaterialsTableAll:materialsTable(),MaterialsTableAll:materialsTable(),FeesTableWide:"",
    ValuationOptionsTable:valuationTable(),ValuationValue:valuationValue(),ValuationFee:valuationFee(),ValuationName:esc((valChosen()||{}).name||""),ValuationDescription:esc((valChosen()||{}).text||""),
    CardFeePercent:N(((typeof SET!=="undefined"&&SET.tariff)||{}).card_fee_pct)+"%",
    SignedEstimateTotal:(v=>v==null?"not signed yet":money(v))(o.last_signed_total??o.signed_total??null),
    ExtraServicesList:`<ul style="${FONT};font-size:11.5px;line-height:1.4;margin:0 0 6px;padding-left:18px">${(typeof plist==="function"?plist(SET.services):[]).filter(a=>a&&a[0]).map(a=>`<li>${esc(a[0])}: ${money(a[1])}</li>`).join("")}</ul>`,
    TodaysDate:new Date().toLocaleDateString("en-US",{timeZone:TZ}),
    /* hourly estimate fields of Smart Moving's local template (filled from the CRM estimate) */
    ...(()=>{const L=Array.isArray(c.lines)?c.lines:[],lab=L.find(l=>/labor/i.test((l.cat||"")+" "+(l.label||""))&&/\/\s*hr/.test(l.detail||"")),fu=L.find(l=>/fuel/i.test((l.cat||"")+" "+(l.label||"")));
      const rate=lab?N(String(lab.detail).replace(/,/g,"").match(/\$([\d.]+)\s*\/\s*hr/i)?.[1]):N(E.rate);const men=N(c.men),trucks=N(c.trucks)||1;
      return {HourlyRate:rate?money(rate)+" per hour ("+(men||"")+(men?" movers, ":"")+trucks+" truck"+(trucks>1?"s":"")+")":"",MoveSizeName:esc(o.move_size||""),TruckCount:String(trucks),
        CostForMinHours:rate?money(R2(rate*3)):"",FuelSurchargeFee:fu?money(R2(fu.amount)):"",PricingType:hourly?"Hourly":E.method==="flat"?"Flat price":"Binding"}})(),
  };
  /* a local job saved as "guaranteed" with an hourly labor line gets the hourly estimate too: fill its tables like the page the customer signed */
  if((hourly||((CTX&&CTX.key)||KEY)==="local-estimate")&&!isLDMove(o)){const f=hourlyFacts(),d=docContext({...o,estimate:{...E,calc:c}},SET,"");
    ["HourlyJobTable","HourlyChargesTable","ExtraServicesList","CardFeePercent","CostForMinHours","HourlyRate","FuelSurchargeFee"].forEach(k=>{const v=d[k];if(v!=null&&v!=="")T[k]=typeof v==="object"?v.html:esc(v)});
    ["HourlyJobTable","HourlyChargesTable"].forEach(k=>{if(T[k])T[k]=T[k].replace(/<table>/g,'<table style="width:100%;border-collapse:collapse">').replace(/<t([dh])(?: class="mut")?( class="r")?( colspan="\d+")?>/g,(m,t,r,cs)=>`<t${t}${cs||""} style="border:1px solid #b5b5b5;padding:4px 6px;${FONT};font-size:10.5px${r?";text-align:right":";text-align:left"}">`)});
    Object.assign(T,{Volume:f2(f.vol),Weight:f.weight.toLocaleString("en-US"),DoubleDriveTimeFormatted:minText(f.drive)||"To be confirmed",MaterialsTable:T.MaterialsTableAll,InventoryPage:T.InventoryTable});
    if(((CTX&&CTX.key)||KEY)==="local-estimate"){["CrewCount","TruckCount"].forEach(k=>{if(d[k])T[k]=esc(d[k])});T.ArrivalWindow=T.ArrivalWindow||"to be confirmed";T.JobDate=T.JobDate||"to be decided";T.MoveSizeName=T.MoveSizeName||"to be confirmed";T.CustomerNotes=T.CustomerNotes||"None";
      /* every charge that is not labor, fuel or a material (those have their own tables) */
      const own=(d.__more||[]).filter(l=>!isMatLine(l));T.AdditionalServicesTable=own.length?addServicesTable(own):`<div style="${FONT};font-size:11px;text-align:center;color:#555">None on this estimate</div>`}
    /* hourly is never sold as a total: the hourly contract shows the rate, the 3 hour minimum and the fuel, like the hourly estimate */
    if(((CTX&&CTX.key)||KEY)==="local-contract"&&T.HourlyChargesTable)T.ChargesTableNarrow=T.EstimatedChargesTableNarrow=T.HourlyChargesTable}
  if((typeof isNonBinding==="function"&&isNonBinding(o,E))||tfOn(o,E.calc)){T.PricingType="Non-Binding";T.Binding="Non-Binding"}
  /* a signed copy says the type the customer saw when signing, not the type the job has now */
  {const m=CTX&&CTX.cert&&String(CTX.cert.rendered||"").match(/\bType: (Non-Binding|Binding|Hourly|Flat price)\b/);if(m){T.PricingType=m[1];if(/Binding/.test(m[1]))T.Binding=m[1]}}
  if(CTX&&CTX.over)Object.assign(T,CTX.over);
  return T;
}
function stamp(v,long){const d=new Date(v);if(isNaN(d))return "";const o={timeZone:TZ,month:"numeric",day:"numeric",year:long?"numeric":"2-digit",hour:"numeric",minute:"2-digit"};
  const s=d.toLocaleString("en-US",o).replace(",","");return long?s:s.replace(/\s?([AP])M$/,"$1")}
/* change order: the blanks the crew fills in. Printed with what was typed when it was signed (answers.fills, groups), or as an empty line. */
const FORMS=/^(change-order-form|box-delivery|inventory-sheet|storage-contract)$/;
/* Smart Moving's forms: text blanks (answers.fills) and check boxes (answers.opts; a required one is always ticked before signing) */
function formFields(h,S,A){const F=asArr(A.fills),O=asArr(A.opts),on=CTX&&CTX.field;let f=0,c=0;
  return h.replace(/<textarea[^>]*>[\s\S]*?<\/textarea>|<input\b[^>]*>/g,m=>{const req=/data-required="true"/.test(m);
    if(/type="checkbox"/.test(m)){if(req)return on?CTX.field("must",0,0,true):`<span style="font-weight:bold">${S?"&#9746;":"&#9744;"}</span>`;
      const i=c++;return on?CTX.field("check",i,0,false):`<span style="font-weight:bold">${S&&O[i]===true?"&#9746;":"&#9744;"}</span>`}
    const i=f++,ta=/^<textarea/.test(m);if(on)return CTX.field(ta?"area":"text",i,0,req);
    return `<span style="display:inline-block;min-width:${ta?"96%":"70px"};border-bottom:1px solid #777;padding:0 3px;font-weight:normal">${F[i]?esc(F[i]):"&nbsp;"}</span>`})}
function fields(h,key,S,A){if(FORMS.test(key))return formFields(h,S,A);if(!/change-order$/.test(key)&&!/PAGE 1: AT PICKUP/.test(h)&&!(CTX&&CTX.field))return h;const F=asArr(A.fills),G=asArr(A.groups);let f=0,c=0,crew=false;
  const line=(v,w)=>`<span style="display:inline-block;min-width:${w};border-bottom:1px solid #777;padding:0 3px;font-weight:normal">${v?esc(v):"&nbsp;"}</span>`;
  /* the crew lead's name is typed online where Smart Moving has the crew lead signature box, just before the date */
  h=h.replace(/<div class="signature fr-deletable"[^>]*>(?:(?!<\/td>)[\s\S])*?Crew Lead Signature/,m=>{crew=true;return "\u0001"+m});
  h=h.replace(/\u0001|<textarea[^>]*>[\s\S]*?<\/textarea>|<input\b[^>]*>/g,m=>{
    if(m==="\u0001"){const i=f++;return CTX&&CTX.field?"":F[i]?`<div style="${FONT};font-size:11px">Crew lead: ${esc(F[i])}</div>`:""}
    if(/type="checkbox"/.test(m)){const i=c++,g=i>>1,k=i%2;return CTX&&CTX.field?CTX.field("choice",g,k):`<span style="font-weight:bold">${S&&G[g]===k?"&#9746;":"&#9744;"}</span>`}
    const i=f++,ta=/^<textarea/.test(m);return CTX&&CTX.field?CTX.field(ta?"area":"text",i):line(F[i],ta?"96%":"46px")});
  return h}
function fill(body){const T=tokens();
  let h=String(body||"").replace(/<span[^>]*class="[^"]*special-token[^"]*"[^>]*>\s*@([A-Za-z0-9]+)\s*<\/span>/g,(m,k)=>{if(!(k in T))return "";
    /* the color and size the template gives a field stay on the value (white names on the black boxes of the change order form) */
    const st=(m.match(/style="([^"]*)"/)||[])[1]||"",keep=(st.match(/(?:^|;)\s*(?:color|font-size|font-weight)\s*:[^;]+/g)||[]).map(x=>x.replace(/^;?\s*/,"")).join(";"),v=String(T[k]);
    return keep&&v&&!/<(table|div|ul|img)/.test(v)?`<span style="${keep}">${v}</span>`:v});
  h=h.replace(/@([A-Z][A-Za-z0-9]+)\b/g,(m,k)=>k in T?T[k]:m);
  /* signature and initials boxes drawn the way Smart Moving's PDF does: the signature (or initials) on the left,
     the signing time centred just above a thin grey line, the template's own label under the line.
     Unsigned copies get the empty box and line. Initials come in order from what the customer typed (answers.inits). */
  /* Dec 22, 2026: the label inside a box can carry its own formatting (<span>), so match the whole helper.
     The drawn signature goes only on boxes the customer really signed: never on a mover / crew box, on delivery only when
     the customer pre-authorized delivery, and on "sign only if this applies" sections only when they ticked them.
     Initial lines: the typed initials, or a check on the option the customer picked; the others stay empty with no time. */
  let ini=0,sgi=0;const S=CTX&&CTX.sig,A=(S&&S.answers)||{},key=(CTX&&CTX.key)||"",opts=asArr(A.opts),grp=asArr(A.groups);
  const RX=/<div class="(signature|initials) fr-deletable"[^>]*>\s*(?:<div class="layout-helper">[\s\S]*?<\/div>\s*)?<\/div>/g;
  const kinds=[...h.matchAll(RX)].map(m=>m[1]),nSig=kinds.filter(k=>k==="signature").length,nIni=kinds.length-nSig;
  const isCon=/^(binding|nonbinding|ld|local|shared)-contract$/.test(key)&&(nSig===6||nSig===4),c4=isCon&&nSig===4,isSto=key==="storage-contract"&&nSig===6,shr=key==="shared-contract"?1:0; /* the shared contract has one more initials line, before the choices */ /* order: pickup customer, mover; pre-authorized customer, mover; delivery customer, mover */
  const signedBox=(i,lab)=>{if(isSto)return i===0||i===1||i===3||i===4; /* never the warehouseman's box or the delivery receipt */
    if(/^(inventory-sheet|delivery-acceptance|full-final-compensation)$/.test(key))return true;if(/mover|crew|foreman|driver|carrier/i.test(lab))return false;
    if(isCon)return i===0||(i===2&&opts[0]===true);
    if(/^release-of-liability/.test(key))return opts[i]===true;
    if(/pre-?authorized/i.test(lab))return opts[0]===true;return !/\bdelivery\b/i.test(lab)};
  const five=nIni===5+shr&&grp.length===2,picked=i=>isSto?grp[0]===i:five&&i>=shr&&(i-shr===grp[0]||i-shr===2+grp[1]); /* home protection yes / no, then the three valuation options */
  h=fields(h,key||KEY,S,A);
  h=h.replace(RX,(m,kind,off,str)=>{
    const isSig=kind==="signature",lab=str.slice(off+m.length,off+m.length+1500).replace(/^[\s\S]*?<div class="(?:signature|initial)-label"[^>]*>/,"").split("</div>")[0].replace(/<[^>]+>/g," ").replace(/<[^>]*$/,"");
    if(CTX&&CTX.box)return CTX.box(kind,isSig?sgi++:ini++,lab.replace(/&nbsp;/g," ").replace(/\s+/g," ").trim());
    let mark="",on=false,at=S&&S.at;
    if(isSig){const i0=sgi++,i=c4&&i0>1?i0+2:i0,L=lab.replace(/&nbsp;/g," ").replace(/\s+/g," ").trim();
      const own=S&&((S.boxes||[]).find(x=>x.box===i)||(isCon&&i===4&&S.delivery)||null);
      if(own||(S&&S.img&&signedBox(i,lab))){on=true;at=own?own.at:S.at;mark=`<img src="${esc(own?own.img:S.img)}" alt="Signature" style="position:absolute;left:0;bottom:3px;max-height:58px;max-width:100%;mix-blend-mode:multiply">`}
      else if(S&&S.sigId&&S.img&&!S.locked)mark=`<button class="smadd" data-act="smboxsign" data-box="${i}" data-lab="${esc(L)}">Sign here</button>`}
    else{const i=ini++,v=S?(isSto||five&&i>=shr?(picked(i)?asArr(A.ginits)[isSto||i-shr<2?0:1]||"":""):(key==="local-estimate"&&nIni===1?(S.inits||[]).slice(-1)[0]:(S.inits||[])[i])||""):"";
      if(v){on=true;mark=`<span style="position:absolute;left:6px;bottom:13px;font:italic 26px 'Segoe Script','Brush Script MT','Lucida Handwriting',cursive;color:#111">${esc(v)}</span>`}
      else if(S&&picked(i)){on=true;mark=`<span style="position:absolute;left:6px;top:4px;${FONT};font-size:12px;font-weight:bold;color:#111">&#10003; Chosen</span>`}}
    const t=on&&at?stamp(at,isSig):"";
    return `<div class="smsig" style="position:relative;height:${isSig?64:52}px;border-bottom:1px solid #b5b5b5;margin-top:4px">${mark}${t?`<span style="position:absolute;left:0;right:0;text-align:${isSig?"center":"left"};white-space:nowrap;bottom:2px;${FONT};font-size:${isSig?10:8}px;color:#444">${t}</span>`:""}</div>`});
  /* pasted Smart Moving tables carry fixed pixel widths wider than the page */
  h=h.replace(/<(table|td|th|div|span)\b([^>]*?)style="([^"]*)"/g,(m,tag,pre,st)=>/width:\s*[67]\d\d(\.\d+)?px/.test(st)?`<${tag}${pre}style="${st.replace(/(^|[;\s])width:\s*[67]\d\d(?:\.\d+)?px/g,"$1width: "+(/^t[dh]$/.test(tag)?"50%":"100%")).replace(/margin-left:\s*[\d.]+px/g,"margin-left: 0")}"`:m);
  h=h.replace(/<div contenteditable="false" style="[^"]*break-after:\s*page[^"]*">\s*(?:<[^>]+>\s*)*Page Break\s*(?:<\/[^>]+>\s*)*<\/div>/g,`<div class="smpb" style="page-break-after:always;break-after:page;height:0"></div>`);
  h=h.replace(/<div class="initial-label">/g,`<div class="initial-label" style="${FONT};font-size:10px;color:#444">`);
  /* Smart Moving page breaks: a new page when printing, a page gap in the viewer */
  h=h.replace(/<div class="layout-helper page-break-after[^"]*"[^>]*>[\s\S]*?<\/div>/g,`<div class="smpb" style="page-break-after:always;break-after:page;height:0"></div>`);
  h=h.replace(/<div class="layout-helper[^"]*"[^>]*>[\s\S]*?<\/div>/g,"");
  /* pictures kept on Smart Moving's own server: nothing instead of a broken picture if they are ever taken down */
  h=h.replace(/<img (?=[^>]*src="https:\/\/smfilestore)/g,`<img onerror="this.style.display='none'" `);
  return h.replace(/contenteditable="[^"]*"/g,"");
}

/* ---------- viewer ---------- */
/* One set of page rules for the viewer and for Print / Save PDF, so both look like Smart Moving's PDF:
   US Letter, Arial, narrow margins, borderless template tables, blue headings from the template itself. */
const PAGE_RULES=S=>`${S}{color:#000;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.3}
${S},${S} *{box-sizing:border-box}${S} table{border-collapse:collapse}${S} td,${S} th{vertical-align:top;text-transform:none!important;letter-spacing:normal!important;background-clip:padding-box}
${S} h1,${S} h2,${S} h3{text-transform:none;letter-spacing:normal;margin:4px 0;font-weight:bold}${S} h2{font-size:18px}${S} h3{font-size:14px}
${S} img{max-width:100%}${S} p{margin:0 0 6px}${S} ul,${S} ol{margin:2px 0 6px;padding-left:22px}${S} li{margin:0}
${S} header table td{vertical-align:middle}${S} .signature-wrapper,${S} .initials-wrapper{margin:6px 0 10px;page-break-inside:avoid}
${S} [data-required]:not(.smsig){display:none}`;
const css=document.createElement("style");
css.textContent=`#smdocv{position:fixed;inset:0;z-index:2147483000;background:#525659;display:flex;flex-direction:column}
#smdocv .bar{height:auto;min-height:46px;box-sizing:border-box;margin:0;overflow:visible;border-radius:0;display:flex;align-items:center;gap:12px;background:#323639;color:#e8eaed;padding:8px 14px;font:13px Arial,sans-serif;box-shadow:0 1px 3px rgba(0,0,0,.4)}
#smdocv .bar,#smdocv .tosign,#smdocv .scr.pdf .note{flex:none}#smdocv .bar b{font-weight:600;font-size:14px}#smdocv .bar .sp{flex:1}#smdocv .bar .muted{color:#9aa0a6;font-size:12px}
#smdocv .bar button{font:600 13px Arial,sans-serif;border:0;border-radius:4px;padding:7px 14px;cursor:pointer;background:#1a73e8;color:#fff}#smdocv .bar button.x{background:transparent;border:1px solid #777;color:#eee;font-weight:400}
#smdocv .scr{flex:1;overflow:auto;padding:22px 0 40px}
#smdocv .note{width:8.5in;max-width:calc(100vw - 24px);margin:0 auto 10px;background:#fff3cd;color:#5c4400;border-radius:4px;padding:8px 12px;font:13px Arial,sans-serif;box-sizing:border-box}
#smdocv .page{background:#fff;width:8.5in;max-width:calc(100vw - 24px);min-height:11in;margin:0 auto;padding:.3in .3in;box-sizing:border-box;box-shadow:0 1px 6px rgba(0,0,0,.5)}
#smdocv .scr.pdf{padding:0;display:flex;flex-direction:column;overflow:hidden}#smdocv .scr.pdf iframe{flex:1;width:100%;border:0;background:#525659}#smdocv .scr.pdf .note{margin:8px auto}
#smdocv .wait{color:#e8eaed;font:15px Arial,sans-serif;text-align:center;padding:60px 20px}
#smdocv .tosign{display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:#fff;color:#222;padding:8px 14px;font:13px Arial,sans-serif;border-bottom:1px solid #d5d9dd}#smdocv .tosign .smadd{position:static}
@media(max-width:700px){#smdocv .bar{flex-wrap:wrap}}
#smdocv .smadd{position:absolute;left:4px;bottom:8px;border:1px dashed #1a73e8;background:#eef4ff;color:#1a56b8;border-radius:4px;padding:6px 12px;font:600 12px Arial,sans-serif;cursor:pointer}
#smdocv .page .smpb{display:block;height:22px!important;margin:24px -.3in;background:#525659;box-shadow:inset 0 6px 6px -6px rgba(0,0,0,.6),inset 0 -6px 6px -6px rgba(0,0,0,.6)}
${PAGE_RULES("#smdocv .page")}`;
document.head.appendChild(css);
/* last page of a signed copy: who signed what, when, from where. Everything comes from the record saved at the moment of signing. */
function certificate(c,inl){if(!c)return "";const w=v=>{const d=new Date(v);return isNaN(d)?"":d.toLocaleString("en-US",{timeZone:TZ,month:"long",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",second:"2-digit",timeZoneName:"short"})};
  const r=(a,b)=>`<tr><td style="${FONT};font-size:11px;color:#555;padding:4px 10px 4px 0;width:170px;border-bottom:1px solid #e3e3e3">${a}</td><td style="${FONT};font-size:11px;padding:4px 0;border-bottom:1px solid #e3e3e3;word-break:break-all">${esc(b||"not recorded")}</td></tr>`;
  const blk=(t,x)=>`<div style="page-break-inside:avoid;margin:14px 0"><h3 style="color:#1b4d1b">${esc(t)}</h3>${x.img&&x.img.length>300?`<img src="${esc(x.img)}" alt="Signature" style="max-height:60px;max-width:260px;border:1px solid #ddd;padding:3px">`:""}<table style="width:100%;margin-top:4px">${r("Signed by",x.name)}${r("Date and time",w(x.at))}${r("How",x.how)}${r("IP address",x.ip)}${r("Device",x.ua)}${x.sha?r("Document fingerprint (SHA-256)",x.sha):""}</table></div>`;
  return `${inl?"":'<div class="smpb" style="page-break-after:always;break-after:page;height:0"></div>'}<div class="smcert"><h2 style="color:#1b4d1b">Electronic Signature Certificate</h2><table style="width:100%">${r("Document",c.title)}${r("Job number",String(P.opp.quote_number))}${r("Customer",P.opp.customer_name)}${r("Customer email",P.opp.email)}${c.total!=null?r("Total when signed",money(c.total)):""}</table>
   ${blk("Customer signature",c.main)}${(c.more||[]).map(x=>blk(x.label,x)).join("")}
   <p style="font-size:10px;color:#555">The signature images, times, IP addresses and devices above were recorded by Elite Furniture Moving's system when each signature was drawn.${c.rendered?" The fingerprint was calculated from the text below, which is the text the customer had on the screen when signing. The pages before this certificate are the company's print layout, filled in from the job record; the text below is the version the customer signed.":""}</p>
   ${c.rendered?`<h3 style="color:#1b4d1b">Text on the customer's screen when signing</h3><div style="white-space:pre-wrap;font-size:8.5px;line-height:1.35">${esc(c.rendered)}</div>`:""}</div>`}
/* ---------- Signed Documents Packet: one PDF with every signed paper of the job, for a card dispute (chargeback) ----------
   Summary page (what was signed, when, from where, payments, order of events), then each signed document with its certificate.
   Everything is read from the records saved at the time; nothing is filled in here. */
const when2=v=>{const d=new Date(v);return isNaN(d)?"":d.toLocaleString("en-US",{timeZone:TZ,month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"})};
let GRAB=null;
ACT.smproof=async el=>{if(typeof P==="undefined"||!P||!P.opp)return;const b=el&&el.tagName==="BUTTON"?el:null,lab=b&&b.textContent;if(b){b.disabled=true;b.textContent="Preparing…"}
  try{const o=P.opp,X=await restCall("crm_sign_proof",{p:{opp_id:o.id}},true),parts=[];
    const grab=async(f,est)=>{GRAB=[];GRAB.est=est||null;try{await f()}finally{const g=GRAB;GRAB=null;if(g.length)parts.push(g[0]);return g.length>0}};
    if(X.estimate)await grab(()=>ACT.signedview());
    for(const d of X.docs||[]){if(d.body){const h=String(d.body).replace(/<script[\s\S]*?<\/script>/gi,"").replace(/ on\w+="[^"]*"/gi,"");
        parts.push(`<div class="smterm">${h}</div>`+certificate({title:d.title,total:null,main:{name:d.name,at:d.at,ip:d.ip,ua:d.ua,sha:d.sha,how:(d.method||"Accepted online")+(String(d.consent)==="true"?". Agreed to electronic records and signatures":"")}},true))}
      else if(MAP[d.doc_id]&&await grab(()=>ACT.docview({dataset:{sig:d.id}}),d.estimate))continue;
      else{/* no print template for this one: the text as signed, with the signature */const g=await restCall("crm_signed_doc",{p:{id:d.id}},true);
        parts.push(`<h2>${esc(d.title)}</h2>`+certificate({title:d.title,total:d.total,rendered:g.rendered||"",main:{name:d.name,at:d.at,img:g.signature,ip:d.ip,ua:d.ua,sha:d.sha,how:"Drawn signature and typed name, "+(d.via||"online")+(String(d.consent)==="true"?". Agreed to electronic records and signatures":"")}},true))}}
    const td=(t,r)=>`<td style="padding:5px 8px;border:1px solid #ccc;font-size:11px;vertical-align:top;${r?"text-align:right;":""}">${t}</td>`,th=t=>`<th style="padding:5px 8px;border:1px solid #ccc;font-size:10px;text-align:left;background:#f2f5f2">${t}</th>`,tb=(h,r)=>`<table style="width:100%;margin:4px 0 12px"><tr>${h.map(th).join("")}</tr>${r.join("")}</table>`,h3=t=>`<h3 style="color:#1b4d1b;margin-top:12px">${t}</h3>`;
    const rows=[...(X.estimate?[{title:"Estimate",...X.estimate}]:[]),...(X.docs||[])];
    const pays=(P.payments||[]).filter(x=>!x.voided&&!x.adj_of).sort((a,b)=>String(a.paid_at).localeCompare(String(b.paid_at)));
    const first=`<div><table style="width:100%"><tr><td><img src="${location.origin}/logo-black.svg" alt="" style="width:154px;height:auto"></td><td style="text-align:right;font-size:11px"><b>${esc(SET.company.name||"")}</b><br>${esc(SET.company.phone||"")} | ${esc(SET.company.license||"")}<br>${esc(SET.company.address||"")}</td></tr></table>
      <h2 style="color:#1b4d1b;margin:10px 0">Signed Documents and Authorization Record</h2>
      ${tb(["Job number","Customer","Move date","From","To"],[`<tr>${td(esc(o.quote_number+"-1"))}${td(esc(o.customer_name||"")+"<br>"+esc(phone(o.phone))+"<br>"+esc(o.email||""))}${td(dt(o.service_date))}${td(esc([o.origin_address,o.origin_city,o.origin_zip].filter(Boolean).join(", ")))}${td(esc([o.dest_address,o.dest_city,o.dest_zip].filter(Boolean).join(", ")))}</tr>`])}
      ${h3("What the customer signed")}${rows.length?tb(["Document","Signed by","Date and time","Total","IP address","Saved text"],rows.map(d=>`<tr>${td("<b>"+esc(d.title)+"</b>")}${td(esc(d.name))}${td(esc(when2(d.at)))}${td(d.total!=null?money(d.total):"")}${td(esc(d.ip||"not recorded"))}${td(d.match?"Unchanged since signing":"Could not be confirmed")}</tr>`)):"<p>Nothing is signed yet.</p>"}
      ${(X.earlier||[]).length?`<p>Earlier signed versions: ${X.earlier.map(e=>esc(when2(e.at))+" by "+esc(e.name||"")+" for "+money(e.total)).join("; ")}.</p>`:""}
      ${h3("Payments")}${pays.length?tb(["Date","Type","Method","Amount"],pays.map(x=>`<tr>${td(dt(x.paid_at))}${td(esc(N(x.amount)<0?"refund":x.kind||""))}${td(esc(String(x.method||"").replace(/\s*\(stripe\)/i,"")))}${td(money(x.amount),1)}</tr>`)):"<p>No payments.</p>"}
      ${h3("Order of events")}${tb(["Date and time","Event"],(X.events||[]).map(e=>`<tr>${td(esc(when2(e.at)))}${td(esc(e.body))}</tr>`))}
      ${X.consent_text&&rows.some(d=>String(d.consent)==="true")?h3("Consent to electronic records and signatures the customer agreed to")+`<div style="white-space:pre-wrap;font-size:9px;line-height:1.35">${esc(X.consent_text)}</div>`:""}</div>`;
    const pb='<div class="smpb" style="page-break-after:always;break-after:page;height:0"></div>';ACT.smxdocclose&&ACT.smxdocclose();
    show("Signed Documents Packet",[first,...parts].join(pb),`<span class="muted">#${esc(o.quote_number)} · ${rows.length} signed</span>`,"Every signed paper of this job with its record. Print / Save PDF to send it to the card company.")
  }catch(e){fail(e)}finally{if(b&&b.isConnected){b.disabled=false;b.textContent=lab}}};
/* The document as a PDF in the browser's own PDF page, the way Smart Moving opens it. Phones and browsers that cannot show a PDF inside a page
   (and any error) get the same document as a web page. o: {title, html, plain, bar, note, tpl, opts} */
const fileName=t=>`${P&&P.opp?P.opp.quote_number+" ":""}${t}`.replace(/[^\w .()-]+/g," ").replace(/\s+/g," ").trim()+".pdf";
let SEQ=0;
function view(o){closeUrl();const my=++SEQ;CUR={title:o.title,html:o.plain||o.html,opts:o.opts||null};let v=document.getElementById("smdocv");if(v)v.remove();v=document.createElement("div");v.id="smdocv";
  const canPdf=typeof window.crmDocPdf==="function"&&typeof CompressionStream==="function"&&navigator.pdfViewerEnabled!==false&&!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)&&!(navigator.maxTouchPoints>1&&/Macintosh/.test(navigator.userAgent));
  const note=o.note?`<div class="note">${esc(o.note)}</div>`:"",plain=()=>`${note}<div class="page">${o.plain||o.html}</div>`;
  const box=document.createElement("div");box.innerHTML=o.html;const todo=canPdf?[...box.querySelectorAll(".smadd")].map(b=>`<button class="smadd" data-act="smboxsign" data-box="${esc(b.dataset.box)}" data-lab="${esc(b.dataset.lab)}">${esc(b.dataset.lab)}</button>`).join(""):"";
  v.innerHTML=`<div class="bar"><b>${esc(o.title)}</b>${o.bar||""}<button data-act="smdocsave" hidden>Download</button><button data-act="smdocprint">Print</button><button class="x" data-act="smdocclose">Close</button></div>${todo?`<div class="tosign"><b>Still to sign:</b>${todo}</div>`:""}<div class="scr${canPdf?" pdf":""}">${canPdf?`<div class="wait" role="status">Opening the document…</div>`:plain()}</div>`;
  document.body.appendChild(v);if(!canPdf)return;
  window.crmDocPdf(o.html,{tpl:o.tpl,paper:o.paper,margins:o.margins,title:fileName(o.title).replace(/\.pdf$/,"")}).then(b=>{if(my!==SEQ||!v.isConnected)return;CUR.blob=b;CUR.url=URL.createObjectURL(new File([b],fileName(o.title),{type:"application/pdf"}));
    v.querySelector(".scr").innerHTML=note+`<iframe title="${esc(o.title)}" src="${CUR.url}#navpanes=0&view=FitH"></iframe>`;v.querySelector('[data-act="smdocsave"]').hidden=false})
  .catch(e=>{console.warn("smdoc pdf",e);if(my!==SEQ||!v.isConnected)return;v.querySelector(".tosign")?.remove();const s=v.querySelector(".scr");s.className="scr";s.innerHTML=plain()})}
function closeUrl(){if(CUR&&CUR.url){const u=CUR.url;setTimeout(()=>URL.revokeObjectURL(u),60000)}}
const show=(title,html,info,note)=>view({title,html,bar:(info||"")+'<span class="sp"></span>',note});
let CUR=null;
/* signed or not, for the bar on top of a document: null for papers nobody signs (invoice, work order, inventory) */
function docSignInfo(key){if(typeof P==="undefined"||!P||!P.opp)return null;const o=P.opp;
  if(/estimate$/.test(key)&&key!=="estimate"){if(typeof window.estSignInfo==="function"){if(o.signed_at&&typeof window.estAdjust==="function"&&window.estAdjust())return ["g","ESTIMATE IS SIGNED. THIS PAGE SHOWS THE CHARGES NOW"];const x=window.estSignInfo();return [x[0],x[1].toUpperCase()]}return o.signed_at?["g","SIGNED"]:["n",""]}
  if(["invoice","workorder","inventory","estimate"].includes(key)||!MAP[key])return null;
  return (P.signatures||[]).some(g=>g.doc_id===key)?["g","SIGNED"]:["n",""]}
/* the customer typed initials under the valuation on the signing page, and this template has no box for them: they are shown next to the signature */
const withInits=(key,t,opts)=>opts&&opts.sig&&/estimate$/.test(key)&&(opts.sig.inits||[]).some(Boolean)&&t&&t.body&&!/class="initials fr-/.test(t.body)?{...t,body:t.body.replace('<div class="signature-wrapper">',m=>iniBox("Customer initials (valuation)")+m)}:t;
/* opts (optional): {calc, est, valuation, sig:{img,name,at,inits[]}, note, record:"signedview"|{sig:id}} = a signed copy */
async function openDoc(key,title,opts){
  const id=MAP[key]||key;const lib=(typeof SET!=="undefined"&&SET&&SET["smx:document-library"])||{};if((lib.deleted||[]).includes(id))return false;
  let t;try{t=await docTpl(key,id,opts)}catch(e){return false}
  t=withInits(key,t,opts);
  CTX=opts?{...opts,key}:null;KEY=key;let html,plain;const cert=certificate(opts&&opts.cert);
  try{plain=fill(t.body);PDFM=true;html=fill(t.body)}finally{CTX=null;KEY="";PDFM=false}
  if(opts&&opts.sig&&opts.sig.draft){const w=`<div style="border:1px solid #b26a00;color:#7a4a00;padding:4px 8px;margin:0 0 8px;font:bold 11px Arial,sans-serif;text-align:center">${opts.sig.ready?"Finish was pressed on the customer's link. The office has not finished this contract yet, so it is not signed.":"NOT FINISHED. Signatures below are saved so far; the contract is not signed until Finish."}</div>`;html=w+html;plain=w+plain}
  if(GRAB){GRAB.push((html+cert).replace(/<button class="smadd"[\s\S]*?<\/button>/g,""));return true} /* being collected for the packet */
  const dr=opts&&opts.sig&&opts.sig.draft?opts.sig:null,signed=opts&&opts.sig&&!dr,pil=(bg,t)=>`<span style="background:${bg};color:#fff;border-radius:4px;padding:3px 9px;font-weight:700;font-size:12px;white-space:nowrap">${esc(t)}</span>`;
  const ss=signed?["g"]:dr?["y",dr.ready?"FINISH PRESSED ON THE LINK, OFFICE FINISH STILL NEEDED":"STARTED, NOT SIGNED YET"]:docSignInfo(key),pill=signed?pil("#1e7a37","SIGNED"):ss?(ss[0]==="g"?pil("#1e7a37",ss[1]):ss[0]==="y"?pil("#b26a00",ss[1]):pil("#b3261e","NOT SIGNED")):"";
  /* the signature record (certificate) is behind its own button, as Smart Moving's paper has no such page; the Signed Documents Packet still carries it */
  view({title:title||t.title,html,plain:plain+cert,opts:opts||null,note:opts&&opts.note,tpl:t.id||id,paper:t.pageSize,margins:t.margins,
    bar:`${pill}<span class="muted">#${esc(P.opp.quote_number)}${signed?" · Signed "+esc(stamp(opts.sig.at,true)):""}</span><span class="sp"></span>${t.edited?'<span class="muted">Edited in Settings, Document Library</span>':""}${opts&&opts.record?`<button class="x" data-act="smdocrec">Signature record</button>`:""}${dr&&dr.ready&&typeof BOOT!=="undefined"&&/^admin$/i.test((BOOT.me||{}).role||"")&&ACT.confinish?`<button data-act="confinish" style="background:#1d6b3a;border-color:#1d6b3a;color:#fff;font-weight:700">Finish</button>`:""}`});return true;
}
ACT.smdocclose=()=>{const v=document.getElementById("smdocv");if(v)v.remove();closeUrl();CUR=null};
ACT.smdocsave=()=>{if(!CUR||!CUR.url)return;const a=document.createElement("a");a.href=CUR.url;a.download=fileName(CUR.title);document.body.appendChild(a);a.click();a.remove()};
/* the CRM's own e-signature record (IP, device, fingerprint, the text as signed) stays one click away */
ACT.smdocrec=()=>{const r=CUR&&CUR.opts&&CUR.opts.record;if(!r)return;ACT.smdocclose();
  if(r==="signedview")return PREV_SIGNED&&PREV_SIGNED();const b=document.createElement("button");b.dataset.sig=r.sig;return PREV_DOCVIEW&&PREV_DOCVIEW(b)};
ACT.smdocprint=()=>{if(!CUR)return;if(CUR.url){const fr=document.querySelector("#smdocv iframe");try{fr.contentWindow.focus();fr.contentWindow.print();return}catch(e){window.open(CUR.url,"_blank");return}}const w=window.open("","_blank");if(!w)return toast("Allow pop-ups for this page to print",true);
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(CUR.title)} #${esc(P.opp.quote_number)}</title><style>@page{size:letter;margin:.3in}body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}.smpb{page-break-after:always;break-after:page;height:0}/* the same table spacing and lines the viewer gets from the CRM page, so the print is the same as the screen */table{width:100%}td,th{padding:8px 9px;border-bottom:1px solid #e3e6ea}th{text-align:left;font-size:11px;font-weight:600;white-space:nowrap;background:#f7f8fa}tr:last-child td{border-bottom:0}tr{break-inside:avoid}${PAGE_RULES(".page")}</style></head><body><div class="page">${CUR.html.replace(/<button class="smadd"[\s\S]*?<\/button>/g,"")}</div><script>Promise.race([Promise.all([...document.images].map(i=>i.complete?(i.naturalWidth||i.remove(),0):new Promise(r=>{i.onload=r;i.onerror=()=>{i.remove();r()}}))),new Promise(r=>setTimeout(r,4000))]).then(()=>setTimeout(()=>print(),250))<\/script></body></html>`);w.document.close()};
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&document.getElementById("smdocv"))ACT.smdocclose()});

/* open documents through Smart Moving's templates; anything without a template keeps the old way */
const prevDoc=ACT.sxdoc;
const liveCon=k=>/contract$/.test(k||"")&&k!=="storage-contract";
const BOXN={0:"Customer (pickup)",1:"Mover (pickup)",4:"Customer (delivery)",5:"Mover (delivery)"};
async function draftOpts(k){
  const d=await restCall("crm_contract_draft",{p:{opp_id:P.opp.id,doc:k}},true);if(!d||d.signed)return null;
  const z=d.draft,bx=d.boxes||[],now=d.now&&d.now.calc?{calc:d.now.calc}:{};
  if(!z&&!bx.length)return {...now,rev:d.rev};
  const A=(z&&z.answers)||{},have=new Set(bx.map(b=>b.box));if(z&&z.signature)have.add(0);
  const names=on=>[0,1,4,5].filter(b=>have.has(b)===on).map(b=>BOXN[b]).join(", ");
  const note=(z&&z.ready_at?"Finish was pressed on the customer's link "+stamp(z.ready_at,true)+". It is finished only when an admin presses the green Finish at the top of this page (also on the Sales tab, Contract line). ":"Not finished yet. This is what is saved on the customer's link right now. ")+"Signed: "+(names(true)||"none")+"."+(names(false)?" Still empty: "+names(false)+".":"");
  return {...now,rev:d.rev,note,sig:{draft:true,ready:!!(z&&z.ready_at),img:(z&&z.signature)||"",name:(z&&z.name)||"",at:null,inits:asArr(A.inits),answers:A,boxes:bx}}}
/* a record page (crm_doc_records): plain facts with their times, never a signature */
ACT.docrecord=el=>{const r=((typeof P!=="undefined"&&P&&P.doc_records)||[]).find(x=>x.id===el.dataset.id);if(!r)return;const b=r.body||{},cell="padding:7px 8px;border:1px solid #c9c9c9;vertical-align:top;font:12px/1.45 Arial,sans-serif;text-align:left";
  const tbl=(b.rows||[]).map(x=>`<tr><td style="${cell};width:24%;font-weight:bold">${esc(x[0])}</td><td style="${cell}">${esc(x[1])}</td></tr>`).join("");
  const html=`<div style="font:12px/1.5 Arial,sans-serif;color:#111"><h1 style="font:bold 19px Arial,sans-serif;margin:0 0 4px">${esc(r.title)}</h1><p style="margin:0 0 10px;color:#444">Job #${esc(P.opp.quote_number)}, ${esc(P.opp.customer_name||"")}</p>${(b.intro||[]).map(t=>`<p style="margin:0 0 9px">${esc(t)}</p>`).join("")}<table style="width:100%;border-collapse:collapse;margin:6px 0 12px">${tbl}</table>${(b.notes||[]).map(t=>`<p style="margin:0 0 9px">${esc(t)}</p>`).join("")}<p style="margin:12px 0 0;color:#555;font-size:11px">Record written ${esc(stamp(r.at,true))} by ${esc(r.by||"the system")}.</p></div>`;
  view({title:r.title,html,paper:"Letter",bar:`<span class="muted">Record, not a signed document</span><span class="sp"></span>`})};
/* while the contract is open here, a change on the link (or a Finish) draws it again by itself */
let WT=0;
function watchCon(k,rev){clearInterval(WT);const v=document.getElementById("smdocv"),id=P.opp.id;
  WT=setInterval(async()=>{if(!v||!v.isConnected||typeof P==="undefined"||!P||!P.opp||P.opp.id!==id)return clearInterval(WT);if(document.hidden)return;
    try{const d=await restCall("crm_contract_draft",{p:{opp_id:id,doc:k}},true);if(!v.isConnected||!d||!d.signed&&d.rev===rev)return;clearInterval(WT);
      if(d.signed&&typeof api==="function"&&typeof setBundle==="function"){setBundle(await api("opp",{id}));if(!v.isConnected)return}
      ACT.sxdoc({dataset:{k}})}catch(e){}},15000)}
ACT.sxdoc=async(el,...a)=>{
  const k=el&&el.dataset&&el.dataset.k;
  if(k&&MAP[k]&&typeof P!=="undefined"&&P&&P.opp){const d=((typeof SET!=="undefined"&&Array.isArray(SET.docs))?SET.docs:[]).find(x=>x.id===k);
    /* signed: show the signed copy, with the signature on it. Dec 29, 2026 (Daniel): also when the charges changed after the signature (a note above it
       says so); the estimate as it is now opens only from "Open Current Estimate" (data-now) */
    try{const g=(P.signatures||[]).find(x=>x.doc_id===k);
      if(/-estimate$/.test(k)&&P.opp.signed_at&&typeof signState==="function"&&(signState()==="ok"||!el.dataset.now))return ACT.signedview(el);
      if(g&&!(d&&d.multi))return ACT.docview({dataset:{sig:g.id}})}catch(e){console.warn("smdoc signed copy",e)}
    /* Dec 29, 2026 (Daniel): a contract opens here with everything saved on the customer's link so far: boxes, initials, choices. The same paper as the link shows */
    let more=null;if(liveCon(k))try{more=await draftOpts(k)}catch(e){console.warn("smdoc draft",e);toast("Could not read what is signed on this contract so far. Close it and open it again.",true)}
    try{if(await openDoc(k,d&&d.title,more)){if(liveCon(k))watchCon(k,more?more.rev:null);return}}catch(e){console.warn("smdoc",e)}}
  return prevDoc?prevDoc(el,...a):undefined;
};

/* ---------- signed copies (Dec 20, 2026): open in Smart Moving's template with the signature where SM puts it ----------
   Estimate (signed online or in person on the opportunity): the estimate exactly as signed (signed_doc snapshot via RPC
   crm_signed_estimate), the drawn signature on every signature box, the typed initials on the initials boxes in order,
   and SM's time stamps. Job documents (crm_signatures): the same, from doc_signed_view. The CRM's e-signature record
   (IP, device, fingerprint, text as signed) is behind "Signature record" in the viewer bar. Anything without an SM
   template, or any error, falls back to the old pop-up. Read only: nothing is signed, changed or sent from here. */
const PREV_SIGNED=ACT.signedview,PREV_DOCVIEW=ACT.docview;
function asArr(v){if(Array.isArray(v))return v;if(typeof v==="string"){try{const x=JSON.parse(v);return Array.isArray(x)?x:[]}catch(_){return []}}return []}
function estimateKey(el,ids){
  /* the paper that was signed wins over the one the job would use today (a job can change from binding to hourly after it is signed) */
  const k=el&&el.dataset&&el.dataset.k,inMap=(ids||[]).filter(id=>MAP[id]&&/estimate/.test(id));if(inMap.length)return inMap.includes(k)?k:inMap[0];
  if(k&&MAP[k])return k;
  const fit=((typeof SET!=="undefined"&&Array.isArray(SET.docs))?SET.docs:[]).find(d=>d&&d.active!==false&&/estimate/.test(d.id||"")&&MAP[d.id]&&d.stage!=="job"&&(typeof docFits!=="function"||typeof oppType!=="function"||docFits(d,oppType(P.opp))));
  if(fit)return fit.id;
  return /inter|intra|long/i.test(P.opp.move_type||"")?"ld-estimate":(curEst().method==="hourly"?"local-estimate":isNonBinding(P.opp,curEst())?"nonbinding-estimate":"binding-estimate");
}
ACT.signedview=async(el,...a)=>{
  try{
    if(typeof P!=="undefined"&&P&&P.opp&&P.opp.signed_at){
      const d=await restCall("crm_signed_estimate",{p:{id:P.opp.id}},true);
      if(d&&d.signed_at){
        const key=estimateKey(el,d.doc_ids),est=d.estimate&&typeof d.estimate==="object"?d.estimate:null;
        const def=((typeof SET!=="undefined"&&Array.isArray(SET.docs))?SET.docs:[]).find(x=>x&&x.id===key);
        const opts=await signedOpts(P.opp.id,d,key,def,est||curEst(),(est&&est.calc)||curCalc());
        opts.note=typeof window.estAdjust==="function"&&window.estAdjust()?window.estAdjust()+". The estimate below is as the customer signed it.":"";
        if(await openDoc(key,def&&def.title,opts))return;
      }
    }
  }catch(e){console.warn("smdoc signed",e)}
  return PREV_SIGNED?PREV_SIGNED(el,...a):undefined;
};
async function signedOpts(id,d,key,def,est,calc){
        const opts={est,calc,valuation:d.valuation,
          sig:{img:d.signature||"",name:d.signed_name||"",at:d.signed_at,inits:asArr((d.answers||{}).inits),answers:d.answers||{}},
          docText:d.doc_text&&d.doc_text[key]||"",...(d.tpl&&key!=="local-estimate"?{tplBody:d.tpl,tplText:d.tpl_edited?null:d.doc_text&&d.doc_text[key]}:{}),
          cert:null,record:"signedview",note:""};
        let v={};try{v=await api("signed_view",{id})}catch(_){}
        opts.cert={title:(def&&def.title)||"Estimate",total:d.signed_total,rendered:v.rendered||"",main:{name:d.signed_name,at:d.signed_at,img:d.signature,ip:d.ip||v.ip,ua:v.ua,sha:d.sha256,how:"Drawn signature and typed name, "+(d.via||"online")+(String(v.consent)==="true"?". Agreed to electronic records and signatures":"")}};
        return opts;
}
/* Dec 29, 2026 (Daniel): the signed estimate is also kept as a PDF in the job's Files (Job record), the same paper a click in Documents opens.
   Runs by itself in the office's browser: RPC crm_signed_files lists signed estimates with no saved PDF yet, this makes them and stores them.
   Another job than the open one can be made: P is switched only inside the one synchronous fill, never across a wait. Nothing signed is changed. */
async function signedPdf(b){
  const d=await restCall("crm_signed_estimate",{p:{id:b.opp.id}},true),est=d&&d.estimate&&typeof d.estimate==="object"?d.estimate:null;
  if(!d||!d.signed_at||!d.signature||!est||!est.calc)return null;
  const key=(d.doc_ids||[]).find(x=>MAP[x]&&/estimate/.test(x));if(!key)return null;
  const def=(Array.isArray(SET.docs)?SET.docs:[]).find(x=>x&&x.id===key),opts=await signedOpts(b.opp.id,d,key,def,est,est.calc),id=MAP[key];
  const t=withInits(key,await docTpl(key,id,opts),opts),keep=P;let html;
  try{P=b;CTX={...opts,key};KEY=key;PDFM=true;html=fill(t.body)}finally{P=keep;CTX=null;KEY="";PDFM=false}
  if(!html.includes(d.signature.slice(0,200)))throw new Error("no signature on the page");
  const title=((def&&def.title)||t.title||"Estimate")+" signed";
  return {html,blob:await window.crmDocPdf(html,{tpl:t.id||id,paper:t.pageSize,margins:t.margins,title:b.opp.quote_number+" "+title}),name:title+" "+b.opp.quote_number+".pdf",at:d.signed_at}}
window.signedPdf=signedPdf;
let SAVING=false;
window.saveSignedFiles=async()=>{
  if(SAVING||document.hidden||typeof window.crmDocPdf!=="function"||typeof CompressionStream!=="function"||typeof SESS==="undefined"||!SESS||!SESS.access_token||typeof BOOT==="undefined"||!BOOT||!BOOT.me)return 0;
  SAVING=true;let n=0;
  try{const L=await restCall("crm_signed_files",{p:{action:"list"}},true);
    for(const x of (L||[]))try{const f=await signedPdf(await api("opp",{id:x.id}));if(!f)continue;
      const r=await fetch(CFG.url+"/storage/v1/object/crm-files/"+x.path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/pdf"},body:f.blob});
      if(!r.ok&&!/duplicate|exists/i.test(await r.text()))throw new Error("upload "+r.status);
      await restCall("crm_signed_files",{p:{action:"done",id:x.id,path:x.path,name:f.name}},true);n++}catch(e){console.warn("signed file",x.q,e)}
  }catch(e){console.warn("signed files",e)}finally{SAVING=false}
  return n};
setTimeout(()=>window.saveSignedFiles(),15000);setInterval(()=>window.saveSignedFiles(),300000);
ACT.docview=async(el,...a)=>{
  try{
    const id=el&&el.dataset&&el.dataset.sig;
    if(id&&typeof api==="function"){
      const d=await restCall("crm_signed_doc",{p:{id}},true);
      if(d&&d.doc_id&&MAP[d.doc_id]){
        const pe=GRAB&&GRAB.est,est=pe&&typeof pe==="object"?pe:d.estimate&&typeof d.estimate==="object"?d.estimate:null,ans=d.answers||{},con=/contract$/.test(d.doc_id),dl=d.delivery;
        const more=(d.boxes||[]).map(x=>({label:x.label,name:x.name,at:x.at,img:x.img,ip:x.ip,ua:x.ua,how:"Drawn signature, in person"+(x.by?", collected by "+x.by:"")}));
        if(con&&dl)more.push({label:"Customer signature: Delivery Acceptance",name:dl.name,at:dl.at,img:dl.img,ip:dl.ip,ua:dl.ua,sha:dl.sha256,how:"Drawn signature and typed name"});
        const opts={sig:{img:d.signature||"",name:d.signed_name||"",at:d.signed_at,inits:asArr(ans.inits),answers:ans,boxes:d.boxes||[],delivery:dl,sigId:id},
          ...(est&&est.calc?{est,calc:est.calc}:{}),record:{sig:id},...(d.tpl?{tplBody:d.tpl,tplText:d.tpl_text}:{}),
          cert:{title:d.doc_title,total:d.total,rendered:d.rendered||"",more,main:{name:d.signed_name,at:d.signed_at,img:d.signature,ip:d.ip,ua:d.ua,sha:d.sha256,how:"Drawn signature and typed name, "+(d.via||"online")+(String(d.consent)==="true"?". Agreed to electronic records and signatures":"")}}};
        /* Dec 22, 2026 (Daniel): a signed contract stays open until the office completes it: it shows the job's charges as they are now
           (crm_signed_doc returns no frozen estimate while open); once completed it is frozen and takes no more signatures */
        if(con&&d.open===true)opts.note="Signed and still open: charges and details can change until the office completes this document.";
        if(con&&d.open===false)opts.sig.locked=true;
        /* Dec 29, 2026: a contract signed with Finish is always shown as signed; a later change of the amount is said above it */
        if(con&&d.now&&d.now.total!=null){const M=n=>"$"+Number(n||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}),ch=d.total!=null&&Math.abs(Number(d.now.total)-Number(d.total))>=0.01;
          opts.note=ch?"Final charges"+(d.now.hours!=null?" for actual hours":"")+": "+M(d.now.total)+". The contract below is as the customer signed it, for "+M(d.total)+".":"Signed by the customer for "+M(d.total)+". Shown as signed."}
        if(await openDoc(d.doc_id,d.doc_title,opts))return;
      }
    }
  }catch(e){console.warn("smdoc docview",e)}
  return PREV_DOCVIEW?PREV_DOCVIEW(el,...a):undefined;
};
/* sign one empty box of a signed contract in person (mover, delivery), the way Smart Moving does: own signature, own time */
ACT.smboxsign=el=>{const r=CUR&&CUR.opts&&CUR.opts.record;if(!r||!r.sig)return;const lab=el.dataset.lab||"Signature",mover=/mover|crew/i.test(lab);
  const w=document.createElement("div");w.id="smboxm";w.className="sw-dlg";
  w.innerHTML=`<div class="sw-box" role="dialog" aria-modal="true" aria-label="Sign in person"><h2>${esc(lab)}</h2><p class="mut">The ${mover?"mover":"customer"} signs here in person. Today's date and time are saved with it.</p>
   <label class="sw-f">Full name of the person signing<input id="sb_n" autocomplete="off" value="${mover?"":esc(P.opp.customer_name||"")}"></label>
   <canvas id="sb_c" style="width:100%;height:170px;border:1px solid var(--field,#999);border-radius:3px;touch-action:none;background:#fff;display:block"></canvas><div id="sb_e" class="sw-err" role="alert"></div>
   <div class="sw-foot"><button class="btn sw-x" id="sb_x">Cancel</button><button class="btn" id="sb_k">Clear</button><button class="btn pri" id="sb_s">Save signature</button></div></div>`;
  document.body.appendChild(w);const c=w.querySelector("#sb_c"),k=2;c.width=c.clientWidth*k;c.height=170*k;const x=c.getContext("2d");x.lineWidth=2.4*k;x.lineCap=x.lineJoin="round";x.strokeStyle="#111";let dn=false,len=0,l=null;
  const pt=e=>{const b=c.getBoundingClientRect();return [(e.clientX-b.left)*k,(e.clientY-b.top)*k]};
  c.onpointerdown=e=>{e.preventDefault();c.setPointerCapture(e.pointerId);dn=true;l=pt(e)};c.onpointermove=e=>{if(!dn)return;const p=pt(e);x.beginPath();x.moveTo(...l);x.lineTo(...p);x.stroke();len+=Math.hypot(p[0]-l[0],p[1]-l[1]);l=p};c.onpointerup=c.onpointercancel=()=>{dn=false};
  w.querySelector("#sb_x").onclick=()=>w.remove();w.querySelector("#sb_k").onclick=()=>{x.clearRect(0,0,c.width,c.height);len=0};
  w.querySelector("#sb_s").onclick=async e=>{const er=w.querySelector("#sb_e"),n=w.querySelector("#sb_n").value.trim();if(n.length<3)return er.textContent="Type the full name of the person signing.";if(len<60*k)return er.textContent="Please draw the signature.";
    const b=e.currentTarget;b.disabled=true;try{await restCall("crm_signed_doc",{p:{id:r.sig,action:"sign",box:Number(el.dataset.box),label:lab,name:n,signature:c.toDataURL("image/png"),ua:navigator.userAgent}},true);w.remove();toast("Signature saved");ACT.docview({dataset:{sig:r.sig}})}catch(ex){b.disabled=false;er.textContent=ex.message||String(ex)}}};
/* ---------- the customer's page (portal.js, Dec 24, 2026): the same template, drawn from the customer link's own data ----------
   o: {key, body, text (the CRM's document text), opp, set, est, calc, valuation, paid, over, box(kind,i,label), field(kind,i,k)}. Returns {title, html}. */
window.smDocSheet=o=>{const p0=P,s0=SET;let b=String(o.body||"");
  try{SET=o.set;P={opp:o.opp,payments:[],smx:{},signatures:[]};
    if(o.hourly){if(!(o.saved&&isSmLocal(b)))b=hourlyBody(b,o.text);if(!b)return null}else if(!o.saved||/^(shared-contract|delivery-acceptance)$/.test(o.key))b=ownBody(o.key,crmWords(b,o.text),o.text);
    if(!b)return null;
    if(o.nb)b=nbText(b);
    CTX={web:true,key:o.key,est:o.est,calc:o.calc,valuation:o.valuation,paid:o.paid,over:o.over,box:o.box,field:o.field,tf:o.tf===true,sig:o.sig||null,cert:o.cert||null}; /* sig, cert: a saved version (docversions.js) */
    return {html:fill(b),body:b}}finally{CTX=null;P=p0;SET=s0}};
/* the text the document editor opens: the template with the CRM's own words in it, exactly what is printed */
window.smDocLibBody=async id=>{const key=Object.keys(MAP).find(k=>MAP[k]===id&&crmText(k)),t=await restCall("crm_doc_templates",{p:{id}},true);if(!t||!t.body)return "";if(key==="local-estimate"){const h=hourlySm(t.body,isHourlyLayout(crmText(key))?crmText(key):DOC_HOURLY);if(h)return h}return key?crmWords(t.body,crmText(key)):t.body};
window.smDocStamp=stamp;
window.smDocView=view;window.smDocOpen=openDoc;window.smDocTokens=tokens;
})();
