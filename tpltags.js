/* Tags in sales templates (Dec 26, 2026). A searchable "Insert Tag" list with an example of each, a search box for the
   template list, and a warning when a template has a tag the CRM does not know (the customer would see it as typed).
   The known tags are read from docContext itself, so a tag added there shows up here. */
(function(){
"use strict";
const NAMES={CustomerName:"Customer full name",FirstName:"Customer first name",CustomerPhoneNumber:"Customer phone",CustomerEmail:"Customer email",JobNumber:"Job number",JobDate:"Move date",MoveSizeName:"Move size",OriginFormatted:"Pickup address",DestinationFormatted:"Delivery address",
 StopsFormatted:"Extra stops",EstimatedJobTotal:"Estimate total",PriceSummary:"Price in one line",PriceRange:"Price range",DepositAmount:"Deposit",EstimateLink:"Link to the estimate",InventoryLink:"Link where the customer adds their items",YourName:"My name",YourFirstName:"My first name",YourPhone:"My phone",YourEmail:"My email",YourSignature:"My signature",CompanyStateLicenseNumber:"Company license",WebsiteAddress:"Company website",ReferralSource:"Lead source"};
const HIDE=/^(__|CustomField|Firstname$|MoveDate$|ServiceDate$|AssignedSalesPerson)/;
const GROUPS=[["Customer",/^(Customer|FirstName)/],["Company and me",/^(Company|Your|Website|SalesPerson)/],["Price",/Price|Total|Subtotal|Deposit|Rate|Cost|Fuel|CardFee|Valuation|EstimateLink/],["Job",/./]];
const label=k=>NAMES[k]||k.replace(/Formatted$/,"").replace(/([a-z0-9])([A-Z])/g,"$1 $2").replace(/\b([A-Z])([a-z]+)/g,(m,a,b,i)=>i?a.toLowerCase()+b:m);
/* a made-up job, never a real customer */
const DEMO={id:"demo",quote_number:"12345",customer_name:"Alex Smith",phone:"(555) 010-0100",email:"alex@example.com",service_date:"2027-03-15",origin_address:"100 First St",origin_city:"San Diego, CA",dest_address:"200 Second St",dest_city:"San Diego, CA",
 move_size:"2 Bedroom",volume:800,est_total:1200,extra:{arrival_window:"8am-10am"},estimate:{rooms:[],charges:[],calc:{lines:[],total:1200,subtotal:1200,vol:800,weight:5600,men:3,trucks:1,deposit:100}}};
let CTX=null;
function ctx(){if(CTX)return CTX;try{CTX=docContext(DEMO,SET,"https://example.com/?e=demo")}catch(e){console.warn("tags",e);CTX=null}return CTX}
const typed=t=>[...new Set((String(t||"").match(/(^|[^A-Za-z0-9._%+-])@([A-Za-z][A-Za-z0-9]*)/g)||[]).map(x=>x.slice(x.indexOf("@")+1)))];
/* unknown = would be sent as typed; table = a table that a text or note cannot show, so it comes out empty */
window.crmTagCheck=text=>{const c=ctx();if(!c)return {unknown:[],table:[]};const T=typed(text);return {unknown:T.filter(k=>!(k in c)),table:T.filter(k=>c[k]&&typeof c[k]==="object")}};
const near=k=>{const c=ctx(),l=k.toLowerCase();return Object.keys(c).find(x=>!x.startsWith("__")&&x.toLowerCase()===l)||Object.keys(c).find(x=>!x.startsWith("__")&&(x.toLowerCase().startsWith(l)||l.startsWith(x.toLowerCase())))||""};
window.crmTagNote=text=>{const r=window.crmTagCheck(text),out=[];
  r.unknown.forEach(k=>{const n=near(k);out.push(`<b>@${esc(k)}</b> is not a tag, so the customer would see it as typed.${n?` Did you mean <b>@${esc(n)}</b>?`:""}`)});
  r.table.forEach(k=>out.push(`<b>@${esc(k)}</b> is a table, which stays empty in a message.`));
  return out.map(x=>`<div class="tt-w">${x}</div>`).join("")};
window.crmTagButton=id=>`<button type="button" class="btn" data-act="ttag" data-for="${id}">Insert Tag</button>`;
const shut=()=>{const m=$("#tt_menu");if(m)m.remove()};
let FOR="";
ACT.ttag=el=>{if($("#tt_menu"))return shut();const c=ctx();if(!c)return toast("The tag list could not be loaded",true);FOR=el.dataset.for;
  const keys=Object.keys(c).filter(k=>!HIDE.test(k)&&typeof c[k]!=="object"),done=new Set();
  const h=GROUPS.map(([n,re])=>{const L=keys.filter(k=>!done.has(k)&&re.test(k));L.forEach(k=>done.add(k));return L.length?`<div class="tt-g" data-g><b>${n}</b>${L.map(k=>`<button type="button" data-act="ttagpick" data-t="@${k}"><span>${esc(label(k))}</span><small>@${k}${c[k]!==""&&c[k]!=null?" · "+esc(String(/^https/.test(c[k])?"a link":c[k]).slice(0,46)):""}</small></button>`).join("")}</div>`:""}).join("");
  const m=document.createElement("div");m.id="tt_menu";m.setAttribute("role","dialog");m.setAttribute("aria-label","Insert a tag");m.innerHTML=`<input type="search" placeholder="Search tags, for example deposit" aria-label="Search tags"><div class="tt-l">${h}<p class="mut sml tt-none" hidden>No tag matches.</p></div>`;
  document.body.appendChild(m);const b=el.getBoundingClientRect(),H=Math.min(360,innerHeight-24);m.style.maxHeight=H+"px";m.style.left=Math.max(8,Math.min(b.left,innerWidth-m.offsetWidth-8))+"px";m.style.top=Math.max(8,Math.min(b.bottom+4,innerHeight-H-12))+"px";
  const q=m.querySelector("input");q.oninput=()=>{const v=q.value.trim().toLowerCase();let n=0;m.querySelectorAll("[data-g]").forEach(g=>{let k=0;g.querySelectorAll("button").forEach(x=>{x.hidden=!!v&&!x.textContent.toLowerCase().includes(v);if(!x.hidden)k++});g.hidden=!k;n+=k});m.querySelector(".tt-none").hidden=!!n};q.focus()};
ACT.ttagpick=el=>{const f=document.getElementById(FOR),t=el.dataset.t;shut();if(!f)return;const a=f.selectionStart??f.value.length,z=f.selectionEnd??a,pre=/[A-Za-z0-9@]$/.test(f.value.slice(0,a))?" ":"",post=/^[A-Za-z0-9]/.test(f.value.slice(z))?" ":"";
  f.setRangeText(pre+t+post,a,z,"end");f.focus();f.dispatchEvent(new Event("input",{bubbles:true}))};
document.addEventListener("click",ev=>{if($("#tt_menu")&&!ev.target.closest("#tt_menu,[data-act=ttag]"))shut()},true);
document.addEventListener("keydown",ev=>{if(ev.key==="Escape"&&$("#tt_menu")){ev.stopPropagation();shut()}},true);
/* filter any list as you type: data-ttq holds the selector of the rows, data-q on a row holds what to search */
document.addEventListener("input",ev=>{const i=ev.target;if(!i.dataset||!i.dataset.ttq)return;const v=i.value.trim().toLowerCase();document.querySelectorAll(i.dataset.ttq).forEach(r=>{r.style.display=!v||(r.dataset.q||r.textContent).toLowerCase().includes(v)?"":"none"})});
const st=document.createElement("style");st.textContent=`#tt_menu{position:fixed;z-index:400;width:min(330px,calc(100vw - 16px));display:flex;flex-direction:column;background:var(--panel,#fff);color:var(--text,#222);border:1px solid var(--line,#ddd);border-radius:6px;box-shadow:0 10px 30px rgba(0,0,0,.22);box-sizing:border-box}
#tt_menu input{margin:8px;padding:8px 10px;border:1px solid var(--line,#ddd);border-radius:4px;background:var(--panel,#fff);color:inherit;font-size:14px}#tt_menu .tt-l{overflow:auto;padding-bottom:8px}
#tt_menu .tt-g>b{display:block;padding:8px 12px 4px;font-size:12px;font-weight:600}#tt_menu button{display:block;width:100%;text-align:left;border:0;background:none;color:inherit;padding:7px 12px;cursor:pointer;font:inherit}#tt_menu button[hidden],#tt_menu [data-g][hidden]{display:none}
#tt_menu button:hover,#tt_menu button:focus{background:rgba(47,111,192,.12)}#tt_menu button span{display:block;font-size:14px}#tt_menu button small{display:block;opacity:.7;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#tt_menu .tt-none{padding:8px 12px;margin:0}
.tt-w{font-size:13px;line-height:1.4;margin-top:6px;padding:8px 10px;border:1px solid #d9a441;border-radius:4px;background:rgba(217,164,65,.14)}`;document.head.appendChild(st);
})();
