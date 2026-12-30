/* Quick Price (Dec 26, 2026), like the instant quote calculators of Supermove, MoveitPro and Jobber. The customer is on the phone and asks "how much?": pick the size and the two places, and
   the price range shows at once, guaranteed and hourly side by side. Nothing is saved until "Make it an opportunity", which opens New Opportunity with everything already filled in.
   The numbers come from calcEstimate, the same as on an estimate (Settings, Tariff, special rates for the day), so the estimate made from it gives the same price. Open it from the + menu or Ctrl+K. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof calcEstimate!=="function")return;
let Q=null,run=0,SM={k:"",d:null,off:false};
const FL=["No stairs","1 flight","2 flights","3 flights","4 flights","5 flights"];
const sizes=()=>plist(SET.sizes);
/* two letter state, from "City, CA" or a California ZIP; empty when it cannot be read */
const stateOf=t=>{t=String(t||"").trim();const m=t.match(/(?:,|\s)\s*([A-Z]{2})\b\s*(?:\d{5}(?:-\d{4})?)?\s*(?:,?\s*USA)?$/);if(m)return m[1];if(/\bcalifornia\b/i.test(t))return "CA";const z=t.match(/\b(\d{5})(?:-\d{4})?$/);return z&&+z[1]>=90000&&+z[1]<=96199?"CA":""};
const typeFor=()=>{const a=stateOf(Q.from),b=stateOf(Q.to),od=num(Q.od);return a&&b&&a!==b?"Interstate":od>250?"Intrastate":"Local"};
function price(method){const st=(f,e)=>({flights:num(f),elevator:!!e,walk:0}),o={move_type:"Local",move_size:Q.size,service_date:Q.date||null,source:"",extra:{stops:{origin:st(Q.f1,Q.e1),dest:st(Q.f2,Q.e2)}}};
  if(Q.legs)o.extra.legs={legs:Q.legs};
  const e=newEstimate(o);e.method=method;e.manual_vol=num(Q.vol)||"";e.rt_miles=num(Q.rt)||"";e.od_miles=num(Q.od)||"";return calcEstimate(e,o)}
function col(t,c,sub){const [lo,hi]=crmPriceRange(c.total);
  return `<div class="qp-p"><div class="mut sml">${t}</div><div class="qp-n">${money(lo).replace(/\.00$/,"")} to ${money(hi).replace(/\.00$/,"")}</div><div class="sml">${sub}</div>
   <table>${c.lines.filter(l=>l.amount>0).map(l=>`<tr><td>${esc(l.label.replace(/ \(.*/,""))}</td><td class="r">${money(l.amount)}</td></tr>`).join("")}<tr><td><b>Total</b></td><td class="r"><b>${money(c.total)}</b></td></tr></table></div>`}
function out(){const b=$("#qp_o");if(!b)return;
  if(!(num(Q.vol)>0)){b.innerHTML='<p class="mut">Pick a size, or type the cubic feet.</p>';return}
  if(typeFor()!=="Local"){b.innerHTML=`<p>This is a long distance move${num(Q.od)?`, ${num(Q.od)} miles from pickup to drop-off`:""}. It needs a full estimate, so there is no quick price for it.</p>`+paid();return}
  const g=price("guaranteed"),h=price("hourly"),crew=c=>`${c.men} movers, ${c.trucks} truck${c.trucks>1?"s":""}, about ${r2(c.hours)} hours`;
  const T=SET.tariff||{},notes=[];if(!num(Q.rt))notes.push("The drive is not known yet, so the prices have only the minimum fuel charge.");
  if(num(Q.rt)>num(T.max_rt_miles))notes.push(`The round trip is ${num(Q.rt)} miles, outside the normal local area of ${num(T.max_rt_miles)}.`);
  (g.warnings||[]).filter(w=>/Special rate/.test(w)).forEach(w=>notes.push(w));
  b.innerHTML=`<div class="qp-2">${col("Guaranteed price",g,crew(g))}${col("Hourly",h,crew(h)+", "+money(h.rate)+" an hour")}</div>${notes.map(n=>`<p class="sml qp-w">${esc(n)}</p>`).join("")}<p class="mut sml">Packing, boxes and other extras are not included.</p>`+paid()}
/* what past customers with the same kind of move paid (crm_similar), also for long distance, which has no quick price */
function paid(){if(SM.off||!(num(Q.vol)>0||Q.size))return "";const type=typeFor(),k=[type,Q.size,Q.vol,type==="Local"?"":Q.to].join("|");
  if(SM.k!==k){SM.k=k;SM.d=null;restCall("crm_similar",{p:{type,size:Q.size,vol:num(Q.vol)||null,to:type==="Local"?"":Q.to}},true).then(d=>{if(SM.k!==k)return;SM.d=d||{};const b=$("#qp_s");if(b)b.innerHTML=paidText()}).catch(e=>{if(/could not find|does not exist/i.test(String(e.message||e)))SM.off=true;if(SM.k===k)SM.k="";const b=$("#qp_s");if(b)b.innerHTML=""})}
  return `<div id="qp_s">${paidText()}</div>`}
const m0=v=>money(Math.round(num(v))).replace(/\.00$/,"");
const paidText=()=>{const d=SM.d;if(!d)return "";const n=(d.paids||[]).length;
  return n<5?`<p class="mut sml">Too few finished moves like this one to compare with.</p>`:`<div class="qp-p qp-s"><div class="mut sml">What similar customers paid</div><div class="qp-n">${m0(d.lo)} to ${m0(d.hi)}</div><div class="sml">The middle half of ${n} booked ${d.mt==="Local"?"local":"long distance"} moves close to this size${d.mt==="Local"?"":d.area?", to that part of the country":", to any place"}. Half paid under ${m0(d.mid)}.</div></div>`};
const msg=t=>{const m=$("#qp_m");if(m)m.textContent=t};
async function miles(){const a=Q.from.trim(),b=Q.to.trim(),n=++run,G=window.crmGeo;Q.legs=null;Q.rt=Q.od="";const f=$("#qp_rt");if(f)f.value="";out();if(!a||!b||!G)return msg("");
  msg("Working out the drive…");
  try{const pts=[];for(const x of [G.office(),a,b]){if(pts.length)await new Promise(r=>setTimeout(r,1100));if(n!==run)return;pts.push(await G.geocode(x))}
    const r=await fetch("https://router.project-osrm.org/route/v1/driving/"+[...pts,pts[0]].map(p=>p.join(",")).join(";")+"?overview=false"),j=await r.json();if(n!==run||!$("#qp_o"))return;if(j.code!=="Ok")throw new Error("no route");
    Q.legs=j.routes[0].legs.map(l=>({mi:r2(l.distance/1609.344),min:Math.round(l.duration/60)}));Q.rt=Math.round(Q.legs.reduce((s,l)=>s+l.mi,0));Q.od=Math.round(Q.legs[1].mi);
    if($("#qp_rt"))$("#qp_rt").value=Q.rt;msg(`${Q.od} mile${Q.od===1?"":"s"} from pickup to drop-off, ${Q.rt} round trip from the office.`);out()}
  catch(_){if(n===run)msg("The drive could not be worked out. Check the two places, or type the round trip miles.")}}
ACT.qpopen=()=>{const m=$("#x_newmenu");if(m)m.hidden=true;run++;SM.k="";Q={size:"",vol:"",date:"",from:"",to:"",f1:0,f2:0,e1:false,e2:false,rt:"",od:"",legs:null};
  const stop=(k,n,i)=>`<label class="w2">${n}<input data-chg="qpf" data-k="${k}" placeholder="City or ZIP" autocomplete="off" maxlength="120"></label><label>${n==="From"?"Stairs at pickup":"Stairs at drop-off"}<select data-chg="qpf" data-k="f${i}">${FL.map((x,j)=>`<option value="${j}">${x}</option>`).join("")}</select></label><label class="chk"><input type="checkbox" data-chg="qpf" data-k="e${i}"> Elevator</label>`;
  modal(`<div class="ph" style="margin-bottom:6px"><h2 style="margin:0">Quick Price</h2><span class="sp"></span><button class="btn" data-act="closemodal">Close</button><button class="btn pri" data-act="qpopp">Make it an opportunity</button></div><p class="mut sml" style="margin:0 0 12px">For a customer on the phone. Nothing is saved.</p>
   <div class="qp-f"><label class="w2">Size<select data-chg="qpf" data-k="size"><option value="">Pick a size</option>${sizes().map(x=>`<option>${esc(x[0])}</option>`).join("")}</select></label><label>Cubic feet<input type="number" min="0" max="20000" id="qp_v" data-chg="qpf" data-k="vol"></label><label>Move date<input type="date" data-chg="qpf" data-k="date"></label>
    ${stop("from","From",1)}${stop("to","To",2)}<label>Round trip miles<input type="number" min="0" id="qp_rt" data-chg="qpf" data-k="rt"></label><div id="qp_m" class="sml mut qp-m" role="status"></div></div>
   <div id="qp_o" aria-live="polite"></div>`,true);out()};
CHG.qpf=el=>{if(!Q)return;const k=el.dataset.k,v=el.type==="checkbox"?el.checked:el.value;if(Q[k]===v)return;Q[k]=v;
  if(k==="size"){const s=sizes().find(x=>x[0]===v);Q.vol=s&&num(s[1])>0?num(s[1]):"";$("#qp_v").value=Q.vol}
  if(k==="from"||k==="to")return miles();
  if(k==="rt"){run++;Q.legs=null;Q.od="";msg("")}
  out()};
ACT.qpopp=()=>{if(!Q||!window.crmNewOpp)return;const f=n=>num(n)>0?(num(n)===1?"1 Flight":num(n)+" Flights"):"No Stairs",v={mtype:typeFor(),o_stairs:f(Q.f1),d_stairs:f(Q.f2),o_elev:Q.e1?"Yes":"No",d_elev:Q.e2?"Yes":"No"};
  if(Q.size)v.size=Q.size;if(Q.date)v.date=Q.date;if(Q.from.trim())v.o_addr=Q.from.trim();if(Q.to.trim())v.d_addr=Q.to.trim();run++;window.crmNewOpp(v)};
/* the + menu */
const add=()=>{const m=document.getElementById("x_newmenu");if(!m||m.querySelector('[data-act="qpopen"]'))return;m.insertAdjacentHTML("beforeend",'<button class="btn link qp-b" data-act="qpopen">Quick Price</button>')};
new MutationObserver(add).observe(document.body,{childList:true,subtree:true});add();
const st=document.createElement("style");
st.textContent=`#x_newmenu .qp-b.btn{grid-column:1/-1;height:44px;border-top:1px solid var(--line)}.qp-f{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px 12px;align-items:end}.qp-f .w2{grid-column:span 2}.qp-f .chk{padding-bottom:9px}.qp-m{grid-column:span 3;padding-bottom:9px}#qp_o{margin-top:16px;min-height:120px}
#modal.open .mbox:has(.qp-f){margin-top:0;margin-bottom:0}/* stays at the top: when the window grew or shrank around its middle, the button moved away under the pointer and the press was lost */
.qp-2{display:grid;grid-template-columns:1fr 1fr;gap:14px}.qp-p{border:1px solid var(--line);border-radius:4px;padding:14px 16px}.qp-n{font-size:24px;line-height:32px;margin:2px 0 4px}.qp-p table{width:100%;margin-top:10px;border-collapse:collapse;font-size:13px}.qp-p td{padding:4px 0;border-top:1px solid var(--line)}.qp-s{margin-top:12px}.qp-w{margin:10px 0 0;padding-left:10px;border-left:3px solid var(--warn)}
@media(max-width:700px){.qp-f{grid-template-columns:1fr 1fr}.qp-m{grid-column:span 1}.qp-2{grid-template-columns:1fr}}`;
document.head.appendChild(st);
})();
