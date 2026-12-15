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
  "local-estimate":"1d2484de-231c-4d36-81cd-b3c20149cc06","local-contract":"8bda95f0-3aa1-4425-bc77-b3e50064f192","change-order-form":"b1997619-1f2f-490b-bdd6-b4f50029fb2c","release-of-liability-form":"9db44ec5-e6a3-4570-bbf7-b4df016433e0","full-final-compensation":"93c03a71-a6a1-4b74-9ec3-b3020126fbd3","box-delivery":"7df60e73-5549-4cfa-8409-b46e00173466","phone-estimate-waiver":"19e3793d-3e55-4808-b72b-b4f50025e432","inventory-sheet":"333bb31f-71f9-4df2-90eb-b417002388bf","storage-contract":"b95d42e8-5f41-43a5-b851-b43c017c819d",
  "estimate":"9fc9e428-764f-4b53-a673-b51300475795","inventory":"333bb31f-71f9-4df2-90eb-b417002388bf","workorder":"7d6fb833-be84-42a7-a3f8-ae240124db6f"};
const CACHE={};
async function tpl(id){
  /* a copy edited in Settings → Document Library (smset.js saves crm_settings "smx:doc:<id>") wins over the Smart Moving copy */
  const ed=(typeof SET!=="undefined"&&SET&&SET["smx:doc:"+id])||null;
  if(ed&&Array.isArray(ed.sections)&&ed.sections.some(x=>x&&x.body))return {id,title:ed.title||"",body:ed.sections.map(x=>(x&&x.body)||"").join("\n"),edited:true};
  if(CACHE[id])return CACHE[id];const t=await restCall("crm_doc_templates",{p:{id}},true);if(!t||!t.body)throw new Error("Template not found");CACHE[id]=t;return t}

/* ---------- formatting ---------- */
const phone=p=>{const d=String(p||"").replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(p||"")};
const dt=v=>{if(!v)return "";const s=String(v);if(/^\d{4}-\d{2}-\d{2}$/.test(s))return sdate(s);if(/^\d{8}$/.test(s))return sdate(s.slice(0,4)+"-"+s.slice(4,6)+"-"+s.slice(6));const d=new Date(s);return isNaN(d)?"":d.toLocaleDateString("en-US",{timeZone:TZ})};
const STATE={CA:"California",California:"California"};
function addrLines(o,p){const ex=((o.extra||{}).stops||{})[p==="origin"?"origin":"dest"]||{};const st=o[p+"_address"]||"",city=o[p+"_city"]||"",zip=o[p+"_zip"]||"";
  const state=ex.state||o[p+"_state"]||"California";const l3=[city,(STATE[state]||state)].filter(Boolean).join(", ")+(zip?" "+zip:"");
  return [st,ex.unit?"Unit #"+String(ex.unit).replace(/^#/,""):"",l3.trim()].filter(Boolean)}
/* Smart Moving's walk distance wording (100 ft steps, Standard Long Carry) */
const walkTxt=w=>{w=Math.round(N(w));return w<=0?"Less than 100 feet":w>=10?"More than 1000 feet":`${w*100} to ${(w+1)*100-1} feet`};
const FLIGHTS=["No Stairs","One Flight","Two Flights","Three Flights","Four Flights","Five Flights","Six Flights"];
/* stops between the origin and the destination (extra.stops.mid) */
function midLines(s){const state=s.state||"California";const l3=[s.city,(STATE[state]||state)].filter(Boolean).join(", ")+(s.zip?" "+s.zip:"");
  return [s.address||"",s.unit?"Unit #"+String(s.unit).replace(/^#/,""):"",l3.trim()].filter(Boolean)}

/* ---------- inventory: Smart Moving's @InventoryTable (room header + two columns of items) ---------- */
function invRows(){const E=(typeof EST!=="undefined"&&EST)||{};return (E.rooms||[]).map(r=>({name:r.name||"Room",items:(r.items||[]).map(it=>{const q=N(it.q),c=N(it.c),lb=N(it.lb);
  return {n:it.n||"Item",q,ng:N(it.ng),vol:R2(q*c),wt:R2(q*(lb>0?lb:c*7))}})}))}
function inventoryTable(){
  const rooms=invRows();if(!rooms.length)return `<p style="font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#555">No inventory entered.</p>`;
  const th=`font-family:Arial,Helvetica,sans-serif;font-size:8px;font-weight:bold;color:#000;padding:2px 4px;border:1px solid #c8c8c8;text-align:center;vertical-align:bottom`;
  const td=`font-family:Arial,Helvetica,sans-serif;font-size:8.5px;color:#000;padding:3px 4px;border:1px solid #c8c8c8`;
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

/* ---------- charges: Smart Moving's @EstimatedChargesTableNarrow ---------- */
function paidTotal(){const X=P.smx||{};const sm=(X.payments||[]).filter(p=>!p.voided).reduce((t,p)=>t+N(p.amount)-N(p.refunded),0);
  const crm=(P.payments||[]).reduce((t,p)=>t+(/refund/i.test(p.kind||"")?-Math.abs(N(p.amount)):N(p.amount)),0);return R2(sm+crm)}
function chargesNarrow(){
  const c=(typeof CALC!=="undefined"&&CALC)||{lines:[],total:0},paid=paidTotal();
  const b=`border:1px solid #b5b5b5;padding:4px 5px;font-family:Arial,Helvetica,sans-serif;font-size:9px;color:#000;vertical-align:top`;
  const rows=(c.lines||[]).map(l=>`<tr><td style="${b}">${esc(l.label)}</td><td style="${b}">${esc(l.detail||"")}</td><td style="${b};text-align:right">${money(R2(N(l.amount)-N(l.disc)))}</td></tr>`).join("");
  const sum=(l,v)=>`<tr><td style="${b};font-weight:bold">${l}</td><td style="${b}"></td><td style="${b};text-align:right;font-weight:bold">${v}</td></tr>`;
  const sub=N(c.subtotal)||(c.lines||[]).reduce((t,l)=>t+N(l.amount)-N(l.disc),0);
  return `<table style="width:100%;border-collapse:collapse"><tr><th style="${b};font-weight:bold;text-align:center;width:34%">Item</th><th style="${b};font-weight:bold;text-align:center;width:33%">Rate</th><th style="${b};font-weight:bold;text-align:center">Cost</th></tr>${rows}
    ${sum("Subtotal",money(R2(sub)))}${N(c.discount)?sum("Discount","-"+money(R2(c.discount))):""}${sum("Grand Total",money(R2(c.total)))}${`<tr><td style="${b}">Payments</td><td style="${b}"></td><td style="${b};text-align:right">${paid?"("+money(paid)+")":"--"}</td></tr>`}${sum("Balance Due",money(Math.max(0,R2(N(c.total)-paid))))}</table>`;
}
function chargesWide(){const c=(typeof CALC!=="undefined"&&CALC)||{lines:[]};const b=`padding:4px 5px;font-family:Arial,Helvetica,sans-serif;font-size:10px;color:#333`;
  return `<table style="width:100%;border-collapse:collapse"><tr style="background:#1b6ec2;color:#fff"><th style="${b};color:#fff;text-align:left">Name</th><th style="${b};color:#fff;text-align:left">Rate</th><th style="${b};color:#fff;text-align:right">Total Cost</th></tr>${(c.lines||[]).map(l=>`<tr><td style="${b}">${esc(l.label)}</td><td style="${b}">${esc(l.detail||"")}</td><td style="${b};text-align:right">${money(R2(N(l.amount)-N(l.disc)))}</td></tr>`).join("")}<tr><td colspan="2" style="${b};text-align:right;font-weight:bold">Total</td><td style="${b};text-align:right;font-weight:bold">${money(R2(c.total))}</td></tr></table>`}
function paymentsList(){const X=P.smx||{},L=[];(X.payments||[]).filter(p=>!p.voided).forEach(p=>L.push(`<div><b>${money(N(p.amount))}</b> was paid on ${dt(p.at)}${p.last4?` by ${esc(p.brand||"card")} card ending in ${esc(p.last4)}`:p.method?" by "+esc(p.method):""}.</div>`));
  (P.payments||[]).forEach(p=>L.push(`<div><b>${money(N(p.amount))}</b> was paid on ${dt(p.paid_at)}${p.method?" by "+esc(p.method):""}.</div>`));return L.join("")}

/* ---------- all tokens ---------- */
function tokens(){
  const o=P.opp,ex=o.extra||{},C=(typeof SET!=="undefined"&&SET.company)||{},c=(typeof CALC!=="undefined"&&CALC)||{},E=(typeof EST!=="undefined"&&EST)||{};
  const I=((P.smx||{}).info)||{},sj=(I.jobs||[])[0]||{},so=(ex.stops||{}).origin||{},sd=(ex.stops||{}).dest||{};const MID=Array.isArray((ex.stops||{}).mid)?ex.stops.mid:[];
  const cust=(P.smx&&P.smx.cust)||o.customer_name||"";
  const addr=String(C.address||"").split(/,\s*/);const caddr=addr.length>=3?addr.slice(0,-2).join(" ")+" "+addr[addr.length-2]+", "+addr[addr.length-1].replace(/^California\b/,"CA"):(C.address||"");
  const fmt=a=>a.map(esc).join("<br>");const hcLine=s=>`<br><span style="font-size:.92em">Stairs: ${FLIGHTS[Math.min(6,N((s||{}).flights))]||"No Stairs"} · Elevator: ${(s||{}).elevator?"Yes":"No"} · Walk distance: ${walkTxt((s||{}).walk)}</span>`;const ol=addrLines(o,"origin"),dl=addrLines(o,"dest");
  const custom=(I.custom||[]).map(x=>x.value);const hourly=E.method==="hourly";
  const T={
    CompanyLogo:`<img src="${location.origin}/logo-black.png" alt="" style="max-width:120px;max-height:62px">`,CompanyName:esc(C.name||"Elite Furniture Moving"),CompanyPhone:esc(C.phone||"(619) 731-0745"),
    CompanyStateLicenseNumber:esc(C.license||"CAL T-0192378"),CompanyAddress:esc(caddr),CompanyEmail:esc(C.email||""),CompanyWebsite:"elitefurnituremoving.com",
    CustomerName:esc(cust),CustomerAndContactNames:esc([cust].concat((P.smx&&P.smx.contacts)||[]).filter(Boolean).join(", ")),CustomerPhoneNumber:esc(phone(o.phone)),CustomerPhoneWithType:esc(phone(o.phone)),CustomerEmail:esc(o.email||""),
    ConsigneePhoneNumber:esc(phone(o.phone)),BilledAddressFormatted:fmt(ol),
    JobNumber:esc(o.quote_number+"-1"),QuoteNumber:esc(o.quote_number),JobDate:dt(o.service_date),EstimateCreatedDate:dt(o.created_at),InvoiceDate:new Date().toLocaleDateString("en-US",{timeZone:TZ}),DueDate:dt(o.service_date),
    ArrivalWindow:esc(ex.arrival_window||sj.arrival||""),PickupSpreadFirstAvailableDate:(d=>d?dt(d):"to be confirmed")((ex.windows||{}).pu_from),PickupSpreadLastAvailableDate:(d=>d?dt(d):"to be confirmed")((ex.windows||{}).pu_to||(ex.windows||{}).pu_from),DeliverySpreadFirstAvailableDate:(d=>d?dt(d):"to be confirmed")((ex.windows||{}).de_from),DeliverySpreadLastAvailableDate:(d=>d?dt(d):"to be confirmed")((ex.windows||{}).de_to||(ex.windows||{}).de_from),PickupWindow:(w=>w&&w.pu_from?dt(w.pu_from)+(w.pu_to&&w.pu_to!==w.pu_from?" to "+dt(w.pu_to):""):"to be confirmed")(ex.windows),DeliveryWindow:(w=>w&&w.de_from?dt(w.de_from)+(w.de_to&&w.de_to!==w.de_from?" to "+dt(w.de_to):""):"to be confirmed")(ex.windows),PricingType:hourly?"Hourly":"Flat Rate",Binding:hourly?"Non-Binding":"Binding",
    OriginFormatted:fmt(ol)+hcLine(so),DestinationFormatted:fmt(dl)+hcLine(sd),StopsFormatted:MID.length?MID.map(m=>`<b>${m.type==="DropOff"?"Drop-off":"Pick-up"}:</b> `+midLines(m).map(esc).join(", ")).join("<br>"):"<i>None planned</i>",
    StopsStairs:MID.map(m=>"Stairs: "+(FLIGHTS[Math.min(6,N(m.flights))]||"No Stairs")).join("<br>"),StopsElevator:MID.map(m=>"Elevator: "+(m.elevator?"Yes":"No")).join("<br>"),StopsWalkDistance:MID.map(m=>"Walk distance: "+walkTxt(m.walk)).join("<br>"),
    OriginStreet:esc(o.origin_address||""),OriginCity:esc(o.origin_city||""),OriginState:esc(so.state||"California"),OriginZip:esc(o.origin_zip||""),
    DestinationStreet:esc(o.dest_address||""),DestinationCity:esc(o.dest_city||""),DestinationState:esc(sd.state||"California"),DestinationZip:esc(o.dest_zip||""),
    OriginFlightsOfStairs:String(N(so.flights)),DestinationFlightsOfStairs:String(N(sd.flights)),OriginHasElevator:so.elevator?"Yes":"No",DestinationHasElevator:sd.elevator?"Yes":"No",
    OriginWalkDistance:walkTxt(so.walk),DestinationWalkDistance:walkTxt(sd.walk),
    Volume:f2(c.vol),Weight:Math.round(N(c.weight)).toLocaleString("en-US"),CrewCount:String(N(c.men)||""),
    CustomField01:esc(custom[0]??"0"),CustomField02:esc(custom[1]??"0"),CustomField03:esc(custom[2]??""),
    CrewMemberList:esc(o.crew_names||"--"),TruckList:esc(o.truck_names||"--"),CrewNotes:esc(((ex.notes||{}).crew)||""),CustomerNotes:esc(((ex.notes||{}).customer)||""),
    EstimatedChargesTableNarrow:chargesNarrow(),ChargesTableNarrow:chargesNarrow(),ChargesTable:chargesNarrow(),ChargesTableWide:chargesWide(),
    EstimatedJobTotal:money(R2(c.total)),JobTotal:money(R2(c.total)),EstimatedTotal:money(R2(c.total)),Discounts:N(c.discount)?money(R2(c.discount)):"$0.00",
    InventoryTable:inventoryTable(),PaymentDetailsList:paymentsList(),IsPaid:"",
    EstimatedTotalTimeFormatted:c.hours?R2(c.hours)+" hours":"",CostForMinHours:"",DoubleDriveTimeFormatted:"",EstimatedTravelTimeFormatted:"",FuelSurchargeFee:"",
    DeliverySpreadFirstAvailableDate:"",DeliverySpreadLastAvailableDate:"",AdditionalServicesTable:"",AdditionalServicesTable05:"",EstimatedMaterialsTableAll:"",FeesTableWide:"",
    TodaysDate:new Date().toLocaleDateString("en-US",{timeZone:TZ}),
  };
  return T;
}
function fill(body){const T=tokens();
  let h=String(body||"").replace(/<span[^>]*class="[^"]*special-token[^"]*"[^>]*>\s*@([A-Za-z0-9]+)\s*<\/span>/g,(m,k)=>k in T?T[k]:"");
  h=h.replace(/@([A-Z][A-Za-z0-9]+)\b/g,(m,k)=>k in T?T[k]:m);
  /* signature boxes: a clean line to sign on (signing itself stays in the CRM signing flow) */
  h=h.replace(/<div class="signature fr-deletable"[^>]*>[\s\S]*?<\/div>/g,`<div style="height:42px;border-bottom:1px solid #000;margin-top:6px"></div>`);
  /* Smart Moving page breaks: a new page when printing, a page gap in the viewer */
  h=h.replace(/<div class="layout-helper page-break-after[^"]*"[^>]*>[\s\S]*?<\/div>/g,`<div class="smpb" style="page-break-after:always;break-after:page;height:0"></div>`);
  h=h.replace(/<div class="layout-helper[^"]*"[^>]*>[\s\S]*?<\/div>/g,"");
  return h.replace(/contenteditable="[^"]*"/g,"");
}

/* ---------- viewer ---------- */
const css=document.createElement("style");
css.textContent=`#smdocv{position:fixed;inset:0;z-index:2147483000;background:#525659;display:flex;flex-direction:column}
#smdocv .bar{display:flex;align-items:center;gap:12px;background:#323639;color:#e8eaed;padding:8px 14px;font:13px Arial,sans-serif;box-shadow:0 1px 3px rgba(0,0,0,.4)}
#smdocv .bar b{font-weight:600;font-size:14px}#smdocv .bar .sp{flex:1}#smdocv .bar .muted{color:#9aa0a6;font-size:12px}
#smdocv .bar button{font:600 13px Arial,sans-serif;border:0;border-radius:4px;padding:7px 14px;cursor:pointer;background:#1a73e8;color:#fff}#smdocv .bar button.x{background:transparent;border:1px solid #777;color:#eee;font-weight:400}
#smdocv .scr{flex:1;overflow:auto;padding:22px 0 40px}
#smdocv .page{background:#fff;width:210mm;max-width:calc(100vw - 24px);min-height:297mm;margin:0 auto;padding:.35in .4in;box-sizing:border-box;box-shadow:0 1px 6px rgba(0,0,0,.5);color:#000;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.3}
#smdocv .page .smpb{display:block;height:22px!important;margin:24px -.4in;background:#525659;box-shadow:inset 0 6px 6px -6px rgba(0,0,0,.6),inset 0 -6px 6px -6px rgba(0,0,0,.6)}#smdocv .page table{border-collapse:collapse}#smdocv .page th,#smdocv .page td{text-transform:none!important;letter-spacing:normal!important;background-clip:padding-box}#smdocv .page h1,#smdocv .page h2,#smdocv .page h3{text-transform:none;letter-spacing:normal}#smdocv .page img{max-width:100%}#smdocv .page p{margin:0 0 6px}`;
document.head.appendChild(css);
let CUR=null;
async function openDoc(key,title){
  const id=MAP[key]||key;const lib=(typeof SET!=="undefined"&&SET&&SET["smx:document-library"])||{};if((lib.deleted||[]).includes(id))return false;
  let t;try{t=await tpl(id)}catch(e){return false}
  const html=fill(t.body);CUR={title:title||t.title,html};
  let v=document.getElementById("smdocv");if(v)v.remove();v=document.createElement("div");v.id="smdocv";
  v.innerHTML=`<div class="bar"><b>${esc(CUR.title)}</b><span class="muted">#${esc(P.opp.quote_number)} · ${esc((P.smx&&P.smx.cust)||P.opp.customer_name||"")}</span><span class="sp"></span><span class="muted">${t.edited?"Edited in Settings → Document Library":"Smart Moving template"}</span><button data-act="smdocprint">Print / Save PDF</button><button class="x" data-act="smdocclose">Close</button></div><div class="scr"><div class="page">${html}</div></div>`;
  document.body.appendChild(v);return true;
}
ACT.smdocclose=()=>{const v=document.getElementById("smdocv");if(v)v.remove();CUR=null};
ACT.smdocprint=()=>{if(!CUR)return;const w=window.open("","_blank");if(!w)return toast("Allow pop-ups for this page to print",true);
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(CUR.title)} #${esc(P.opp.quote_number)}</title><style>@page{size:A4;margin:.35in .4in}body{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.3;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}table{border-collapse:collapse}p{margin:0 0 6px}img{max-width:100%}</style></head><body>${CUR.html}<script>setTimeout(()=>print(),400)<\/script></body></html>`);w.document.close()};
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&document.getElementById("smdocv"))ACT.smdocclose()});

/* open documents through Smart Moving's templates; anything without a template keeps the old way */
const prevDoc=ACT.sxdoc;
ACT.sxdoc=async(el,...a)=>{
  const k=el&&el.dataset&&el.dataset.k;
  if(k&&MAP[k]&&typeof P!=="undefined"&&P&&P.opp){const d=((typeof SET!=="undefined"&&Array.isArray(SET.docs))?SET.docs:[]).find(x=>x.id===k);
    try{if(await openDoc(k,d&&d.title))return}catch(e){console.warn("smdoc",e)}}
  return prevDoc?prevDoc(el,...a):undefined;
};
window.smDocOpen=openDoc;window.smDocTokens=tokens;
})();
