/* Check before sending (Dec 26, 2026), like the required fields and quote checks in Salesforce, HubSpot and PandaDoc. Pressing Send Estimate first looks at the job. When something the customer
   would notice is wrong (a $0 price, no email, a move date in the past, no driving miles) a short list opens, and nothing is marked as sent yet. "Send anyway" goes on as before.
   A job with nothing wrong goes straight to the Send window. Nothing is stored and nothing is sent from here. */
(function(){
"use strict";
if(typeof ACT==="undefined"||!ACT.sendest)return;
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}),blank=v=>!String(v==null?"":v).trim();
const VERY_HIGH=30000; /* the highest job ever booked was $27,000 */
/* [how bad (2 = the customer cannot use the estimate, 1 = worth a look), text, tab with the field] */
function problems(o){const L=[],c=CALC||{},ex=o.extra||{},add=(n,t,tab)=>L.push([n,t,tab]),tot=num(c.total),hourly=EST.method==="hourly";
  if(!(tot>0))add(2,"The price is $0.","estimate");
  else if(tot>VERY_HIGH)add(2,`The price is ${money(tot)}, higher than any job booked before. Look for a typing mistake in the size or the charges.`,"estimate");
  else if(isLDMove(o)&&tot<1000)add(2,`${money(tot)} is a local price, but this is a long-distance move. Almost every long-distance move booked was $1,750 or more.`,"estimate");
  if(!(num(c.vol)>0)&&!hourly)add(1,"There is no size: no item list and no cubic feet.","inventory");
  if(blank(o.email)&&blank(o.phone))add(2,"There is no email and no phone number to send it to.","profile");
  else if(blank(o.email))add(1,"There is no email. You can only copy the link into a text.","profile");
  else if(!/^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i.test(String(o.email).trim()))add(2,`The email does not look right: ${o.email}`,"profile");
  const d=String(o.service_date||"").slice(0,10),gu=ex.good_until||"";
  if(!d)add(1,"There is no move date.","sales");else if(d<today())add(2,`The move date has passed: ${sdate(d)}.`,"sales");
  if(gu&&gu<today()&&!o.signed_at)add(2,`"Price Good Until" ended ${sdate(gu)}. The customer cannot sign online.`,"estimate");
  [["origin","pickup"],["dest","drop-off"]].forEach(([k,n])=>{if(blank(o[k+"_address"])&&blank(o[k+"_city"])&&blank(o[k+"_zip"]))add(1,`There is no ${n} address, not even a city.`,"sales")});
  if(EST.method!=="flat"&&tot>0&&!num(EST.rt_miles)&&!isLDMove(o))add(1,"The driving miles are not saved, so only the minimum fuel charge is in the price.","estimate");
  return L.sort((a,b)=>b[0]-a[0])}
window.crmSendProblems=problems;
const TAB={estimate:"Estimate",inventory:"Inventory",profile:"Customer",sales:"Sales"};
const send=ACT.sendest;
ACT.sendest=async el=>{const o=P&&P.opp;if(!o||typeof EST==="undefined"||!EST)return send(el);
  let L=[];try{if(typeof calcEstimate==="function")CALC=calcEstimate(EST,o);L=problems(o)}catch(_){return send(el)}
  /* things the customer named in a text, email or call that are not on the item list (typelist.js) */
  if(window.crmTypeList&&!P.opp.signed_at)try{const m=await crmTypeList.notListed();if(m.length)L.push([1,`The customer mentioned ${m.slice(0,6).join(", ")}${m.length>6?" and more":""}, not on the item list.`,"inventory"])}catch(_){}
  /* boxes or beds missing from the item list (askitems.js) */
  if(window.crmAskMust&&!P.opp.signed_at)try{const m=crmAskMust();if(m.length)L.push([1,`The item list has no ${m.join(" and no ")}. Nearly every home of this size has them.`,"inventory"])}catch(_){}
  if(!L.length)return send(el);
  modal(`<h2>Check before sending</h2><p class="mut" style="margin:0 0 10px">Nothing has been sent yet.</p>
   <ul class="sk-u">${L.map(x=>`<li class="${x[0]>1?"sk-bad":""}"><span>${esc(x[1])}</span><button class="btn sm" data-act="skfix" data-t="${x[2]}">Open ${TAB[x[2]]}</button></li>`).join("")}</ul>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap"><button class="btn" data-act="closemodal">Cancel</button><button class="btn ${L[0][0]>1?"":"pri"}" data-act="skgo">Send anyway</button></div>`)};
ACT.skgo=()=>{closeModal();return send()};
ACT.skfix=el=>{closeModal();if(el.dataset.t==="inventory"&&typeof go==="function")return go("inventory");ACT.otab({dataset:{t:el.dataset.t}})};
const st=document.createElement("style");
st.textContent=".sk-u{list-style:none;margin:0;padding:0}.sk-u li{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 0 10px 12px;border-bottom:1px solid var(--line);border-left:3px solid var(--warn)}.sk-u li.sk-bad{border-left-color:var(--bad)}.sk-u li+li{margin-top:4px}.sk-u .btn{flex:none}";
document.head.appendChild(st);
})();
