/* Check the price in a text or email before it goes out (Dec 26, 2026). A template fills the price from the estimate screen. On a lead with no saved estimate, or one priced in Smart Moving,
   that screen only holds the minimum price, so customers with a long move were told "$372.50 guaranteed". Pressing Send now stops when the message has that price and the job does not,
   and says why. "Send anyway" goes on as before. Nothing is stored and nothing is sent from here. */
(function(){
"use strict";
if(typeof ACT==="undefined"||!ACT.stsms||!ACT.stsendmail)return;
const cents=v=>Math.round((parseFloat(String(v==null?"":v).replace(/[^0-9.]/g,""))||0)*100);
const FIND=/\$\s?\d[\d,]*(?:\.\d{1,2})?/g;
/* null when nothing is wrong, else {say, use}: use is the price saved on the job, when there is one */
function check(text,o,calc,est){const c=cents(calc&&calc.total),e=est||{};if(!c)return null;
  if(!(String(text||"").match(FIND)||[]).some(x=>cents(x)===c))return null;
  const saved=cents(o.est_total),signed=cents(o.signed_total),M=v=>money(v/100);
  if(signed&&signed===c)return null;
  if(saved===c&&typeof isLDMove==="function"&&isLDMove(o)&&c<100000)return {say:`${M(c)} is a local price, but this is a long-distance move. Almost every long-distance move booked was $1,750 or more.`};
  /* a lead that came in as Local with ZIP codes far apart (farroute.js): the calculator price is a local one */
  const far=window.crmFar?window.crmFar(o):null;if(far&&(!saved||saved===c&&c<100000))return {say:`${M(c)} is a local price. ${far.say}. Set the job type to ${far.type} first (Missing Details on the Sales tab), then apply the template again.`};
  if(!saved)return {say:`The message says ${M(c)}, but this job has no saved estimate. That is only what the estimate screen shows before the size and the miles are filled in.`};
  /* Daniel's rule (Dec 16, 2026): long-distance messages give the truck fee and the hourly rate, never a total, so the saved total is not offered here */
  if(Math.abs(saved-c)>100&&typeof isLDMove==="function"&&isLDMove(o))return {say:`The message says ${M(c)}, but this is a long-distance move with another price saved. Long-distance messages give the truck fee and the hourly rate, not a total. Apply the template again to get those words.`};
  if(Math.abs(saved-c)>100)return {say:`The message says ${M(c)}, but the price saved on this job is ${M(saved)}.`,use:saved/100,was:c};
  if(!(num(calc.vol)>0)&&!["hourly","flat"].includes(e.method))return {say:`${M(c)} is only the minimum price: this job has no item list and no cubic feet.`};
  return null}
window.crmPriceCheck=check;
let NEXT=null,HIT=null;
const box=()=>$("#st_ed")||$("#st_body");
const words=()=>{const e=$("#st_ed"),b=$("#st_body"),s=$("#st_subj");return e?((s&&s.value)||"")+"\n"+e.innerText:b?b.value:""};
function guard(name){const was=ACT[name];if(!was)return;
  ACT[name]=function(el){let h=null;try{const o=P&&P.opp;if(o&&typeof CALC!=="undefined"&&typeof EST!=="undefined")h=check(words(),o,CALC,EST)}catch(e){console.warn("price check",e)}
    if(!h)return was.apply(this,arguments);
    NEXT=()=>was.call(ACT,el);HIT=h;
    modal(`<h2>Check the price</h2><p>${esc(h.say)}</p><p class="mut">Nothing has been sent yet.</p>
     <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap"><button class="btn" data-act="closemodal">Go back</button><button class="btn" data-act="prcgo">Send anyway</button>${h.use?`<button class="btn pri" data-act="prcuse">Change to ${esc(money(h.use))}</button>`:'<button class="btn pri" data-act="prcest">Open Estimate</button>'}</div>`)}}
["stsms","stsendmail","stopensms"].forEach(guard);
ACT.prcgo=()=>{const f=NEXT;NEXT=null;closeModal();if(f)return f()};
ACT.prcest=()=>{NEXT=null;closeModal();ACT.otab({dataset:{t:"estimate"}})};
ACT.prcuse=()=>{const h=HIT;NEXT=null;closeModal();if(!h||!h.use)return;const fix=t=>t.replace(FIND,x=>cents(x)===h.was?money(h.use):x),e=box(),s=$("#st_subj");
  if(!e)return;if(e.id==="st_ed")e.innerText=fix(e.innerText);else e.value=fix(e.value);if(s)s.value=fix(s.value);
  e.dispatchEvent(new Event("input",{bubbles:true}));toast("Price changed. Read it again, then press Send.")};
})();
