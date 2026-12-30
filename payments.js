/* ============ Payments add-ons, like Smart Moving: pre-authorize (hold a card, charge it later), cards on file
   (every card charge saves the card automatically), and an emailed receipt when the customer wants one.
   Works on top of the lead page's payment panel from sales.js. Data: crm_pay (database), Stripe.
   Owned by the "CRM customer service" chat. ============ */
(function(){
if(typeof ACT==="undefined"||typeof VIEWS==="undefined")return;
const pay=(action,p)=>restCall("crm_pay",{action,p},true);
const PC={opp:null,cards:[],holds:[],loading:false};
const cardTxt=c=>`${(c.brand||"card").replace(/^./,x=>x.toUpperCase())} •••• ${c.last4}`;

async function loadCards(force){if(typeof P==="undefined"||!P||!P.opp||MODE!=="rest")return;
  if(PC.loading||(!force&&PC.opp===P.opp.id))return;PC.loading=true;
  try{const d=await pay("cards",{opp_id:P.opp.id});PC.opp=P.opp.id;PC.cards=d.cards||[];PC.holds=d.holds||[];
    if(d.open===0&&PC.wasOpen){PC.wasOpen=false;try{if(typeof setBundle==="function"){setBundle(await api("opp",{id:P.opp.id}));renderOpp()}}catch(_){}}
    PC.wasOpen=d.open>0;PC.known=P.opp.id}catch(e){console.warn(e)}finally{PC.loading=false}drawBox()}
/* SmartMoving's line on top of the right column while no card is saved. Empty until the answer is in, so it never says something untrue */
const cardBanner=()=>PC.known===P.opp.id&&!PC.cards.length&&!PC.holds.length?'<div class="sgb"><span>Credit/Debit Card <b>NOT</b> Saved on File</span> <span class="i">ⓘ</span></div>':"";
window.crmCardBanner=()=>`<div id="es_cardb" title="A card is saved the first time it is charged or held">${cardBanner()}</div>`;
/* the count after "Cards", the orange dot after "Payments": both only once the answer for this job is in */
const known=()=>typeof P!=="undefined"&&P&&P.opp&&PC.known===P.opp.id,smCards=()=>((typeof P!=="undefined"&&P&&P.smx&&P.smx.cards)||[]).length;
window.crmCardBadge=()=>{const n=known()?PC.cards.length||smCards():0;return n?`<b class="pc-n">${n}</b>`:""};
window.crmPayDot=()=>known()&&!PC.cards.length&&!smCards()&&!PC.holds.length?'<i class="pc-dot" role="img" title="No card is saved on file" aria-label="No card is saved on file">i</i>':"";
window.crmPayCards=()=>({known:known(),cards:PC.cards,holds:PC.holds});window.crmCardsLoad=()=>loadCards(false); /* the Accounting page shows the same cards and holds */
function drawBox(){if(window.accPayHolds)window.accPayHolds();const bg=$("#pc_badge"),dt=$("#pc_dot");if(bg)bg.innerHTML=window.crmCardBadge();if(dt)dt.innerHTML=window.crmPayDot();const cb=$("#es_cardb");if(cb&&typeof P!=="undefined"&&P&&P.opp)cb.innerHTML=cardBanner();const box=$("#pc_box");if(!box)return;const adm=BOOT.me&&BOOT.me.role==="admin";
  box.innerHTML=`${PC.holds.length?`<div class="sml mut" style="margin:10px 0 6px">Pre-authorized (held, not charged yet)</div>${PC.holds.map(h=>`<div class="line"><span>${esc(h.card||"Card")} <span class="chip gray">${esc(h.kind)}</span><small>held ${sdate(String(h.created_at).slice(0,10))} · expires ${sdate(String(h.expires_at).slice(0,10))}</small></span>
      <span><b>${money(Number(h.amount)+Number(h.fee||0))}</b> <a href="#" class="sml" data-act="pchcap" data-id="${esc(h.id)}">charge</a> · <a href="#" class="sml" data-act="pchrel" data-id="${esc(h.id)}">release</a></span></div>`).join("")}`:""}
   ${PC.cards.length||PC.holds.length||smCards()||!known()?`<div style="display:flex;align-items:center;margin:10px 0 6px"><span class="sml mut">Cards on file</span><span style="flex:1"></span><a href="#" class="pc-add" data-act="pctype">${ic("plus")}Add Card</a></div>`:""}
   ${PC.cards.length?PC.cards.map(c=>`<div class="line"><span>${esc(cardTxt(c))}<small>expires ${esc(c.exp)}</small></span><span>${adm?`<a href="#" class="sml" data-act="pcrm" data-id="${esc(c.id)}">remove</a>`:""}</span></div>`).join("")
     :!known()?'<p class="mut sml" style="margin:0">Loading…</p>':PC.holds.length||smCards()?'<p class="mut sml" style="margin:0">No card saved yet. The card is saved automatically the first time it is charged or held.</p>'
     :`<div class="pc-none" title="The card is also saved by itself the first time it is charged or held"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.500 5H20a1.500 1.500 0 0 1 1.500 1.500v11M18.500 19H4a1.500 1.500 0 0 1-1.500-1.500v-11A1.500 1.500 0 0 1 4 5h.5M2.500 10H9.500M14.500 10h7M3 3l18 18"/></svg><b>No cards on file</b><p>Save a card to speed up payments and pre-authorize them.</p><button class="btn pri" data-act="pctype">${ic("plus")}Add a card</button></div>`}
   <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-act="pclink" title="Link where the customer pays the balance by card (${feeWord()})">Pay link</button></div>`}

/* the job's Payments card gets the holds and saved cards */
if(typeof window.payCard==="function"){const orig=window.payCard;window.payCard=function(){const h=orig();PC.opp=null;setTimeout(()=>loadCards(),0);
  return h.replace(/<\/div>\s*$/,`<div id="pc_box"></div><div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-act="pchold">Pre-authorize Payment</button><button class="btn sm" data-act="pclink" title="Link where the customer pays the balance by card (${feeWord()})">Pay link</button></div></div>`)}}

/* payment options panel: add "Pre-authorize Payment" on top */
const origPay=ACT.sxpay;
ACT.sxpay=(...a)=>{origPay&&origPay(...a);const box=document.querySelector("#sxpanel [data-act=sxpayform]");if(!box)return;
  box.parentElement.insertAdjacentHTML("afterbegin",`<div class="line" data-act="pchold" style="cursor:pointer;border:1px solid var(--accent);border-radius:6px;padding:16px;margin-bottom:8px"><span>${ic("lock")} &nbsp;Pre-authorize Payment<small style="display:block">Hold the amount on the card, charge it after the move</small></span><span>→</span></div>`);loadCards()};
ACT.pchold=()=>{PC.hold=true;const b=document.createElement("div");b.dataset.m="Credit Card";if(!$("#sxpanel"))origPay&&origPay();ACT.sxpayform(b)};

/* the card form: saved card choice, pre-authorize and email receipt */
const origForm=ACT.sxpayform;
ACT.sxpayform=el=>{const hold=!!PC.hold;PC.hold=false;origForm(el);const m=el.dataset.m,card=/Card/.test(m),o=P.opp,amtL=$("#pp_amt")&&$("#pp_amt").closest("label");
  if(!amtL)return;
  const extra=`${card?`<label>Card<select id="pp_card"><option value="type">New card: type the number in (customer on the phone)</option><option value="">New card: send the customer a link to pay</option>${PC.cards.map(c=>`<option value="${esc(c.id)}">${esc(cardTxt(c))} (on file)</option>`).join("")}</select></label>
    <label class="chk"><input type="checkbox" id="pp_hold" style="width:18px;height:18px;flex:none" ${hold?"checked":""}> Pre-authorize only: hold the amount on the card now, charge it later (a hold lasts 7 days)</label>`:""}
    <label class="chk"><input type="checkbox" id="pp_rcpt" ${o.email?"checked":""} ${o.email?"":"disabled"}> Send receipt to ${esc(o.customer_name||"the customer")}${o.email?` <span class="mut sml">(${esc(o.email)})</span>`:' <span class="mut sml">(no email on file)</span>'}</label>`;
  amtL.insertAdjacentHTML("afterend",extra);
  if(hold){const k=$("#pp_kind");if(k&&k.value==="payment"){}const b=document.querySelector('[data-act="sxpaycard"]');if(b)b.textContent="Pre-authorize card";}
  const h=$("#pp_hold");if(h)h.onchange=()=>{const b=document.querySelector('[data-act="sxpaycard"]');if(b)b.textContent=h.checked?"Pre-authorize card":"Charge card"};
  if(card&&!PC.cards.length)loadCards(true).then(()=>{const s=$("#pp_card");if(s&&PC.cards.length&&s.options.length===1)s.insertAdjacentHTML("beforeend",PC.cards.map(c=>`<option value="${esc(c.id)}">${esc(cardTxt(c))} (on file)</option>`).join(""))});
};

/* Charge card: saved card goes straight through; a new card opens Stripe's page (the card is saved for next time) */
ACT.sxpaycard=async el=>{const num=v=>Number(v)||0,amt=num($("#pp_amt").value),kind=$("#pp_kind").value,hold=!!($("#pp_hold")&&$("#pp_hold").checked),
  rcpt=!!($("#pp_rcpt")&&$("#pp_rcpt").checked),cardId=($("#pp_card")||{}).value||"",fee=$("#pp_fee")&&$("#pp_fee").checked&&kind!=="deposit"?feePct():0;
  if(!amt||amt<1)return toast("Enter the amount",true);if(kind==="refund")return toast("To refund a card payment, use the ⋮ menu next to that payment",true);
  const tot=amt+(fee?Math.round(amt*fee)/100:0);
  if(cardId==="type"){typeCard({then:{opp_id:P.opp.id,amount:amt,kind,fee_pct:fee,hold,receipt:rcpt},tot});return}
  if(cardId){const c=PC.cards.find(x=>x.id===cardId);
    modal(`<h2>${hold?"Pre-authorize":"Charge"} ${money(tot)}?</h2><p>${hold?"Hold":"Charge"} <b>${money(tot)}</b> on ${esc(c?cardTxt(c):"the saved card")} for move #${esc(P.opp.quote_number)}${fee?` (includes the ${fee}% card fee)`:""}.${hold?" Nothing is charged until you press “charge” on the hold.":""}</p>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="pcsavedgo">${hold?"Pre-authorize":"Charge"} ${money(tot)}</button></div>`);
    PC.pending={opp_id:P.opp.id,amount:amt,kind,fee_pct:fee,hold,receipt:rcpt,card_id:cardId};return}
  const w=window.open("","stripe_pay","width=520,height=760");el.disabled=true;el.textContent="Opening…";
  try{const d=await pay("checkout",{opp_id:P.opp.id,amount:amt,kind,fee_pct:fee,hold,receipt:rcpt});if(w&&!w.closed)w.location.href=d.url;
    const pn=$("#sxpanel");if(pn)pn.remove();PC.wasOpen=true;
    modal(`<h2>${hold?"Card pre-authorization page is open":"Card page is open"}</h2><p class="sml">${money(tot)}${hold?" will be <b>held</b>, not charged, until you press “charge” on the hold (up to 7 days)":""}. The card is saved on file for next time${rcpt?", and the customer gets an emailed receipt":""}. It shows under Payments within about a minute. The link works for 24 hours.</p>
      <label>Payment link<input id="pc_url" readonly value="${esc(d.url)}"></label><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;justify-content:flex-end"><button class="btn" data-act="copyfrom" data-src="pc_url">Copy link</button><a class="btn" href="${esc(d.url)}" target="_blank" rel="noopener">Open again</a><button class="btn pri" data-act="closemodal">Done</button></div>`);
    pollAfter()}
  catch(e){if(w)w.close();el.disabled=false;el.textContent=hold?"Pre-authorize card":"Charge card";fail(e)}};
ACT.pcsavedgo=async el=>{el.disabled=true;el.textContent="Charging…";
  try{const r=await pay("charge_saved",PC.pending);
    if(r&&r.status==="needs_link"){el.disabled=false;el.textContent="Charge card";const pn=$("#sxpanel");if(pn)pn.remove();
      modal(`<h2>Customer confirms with their bank</h2><p class="sml">Card payments of $2,000 or more are confirmed by the customer, so the bank verifies the cardholder. Send this link. Their saved card is offered on the page; they tap Pay and enter the code from their bank. Nothing is charged until they do.</p>
      <label>Payment link (${money(r.amount)})<input id="pc_url" readonly value="${esc(r.url)}"></label><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;justify-content:flex-end"><button class="btn" data-act="copyfrom" data-src="pc_url">Copy link</button><button class="btn pri" data-act="closemodal">Done</button></div>`);
      try{pollAfter()}catch(_){}
      return}
    if(r&&r.status==="declined"){el.disabled=false;el.textContent="Try again";
      modal(`<h2 style="color:var(--bad,#c62828)">Declined</h2><p><b>${esc(r.card||"The saved card")}</b> was declined by the bank for <b>${money(r.amount)}</b>.</p><p class="sml">Bank answer: ${esc(r.message||"Declined")}</p><p class="sml mut">The customer was not charged. This is saved in the job's activity. Ask for another card or another way to pay.</p><div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn pri" data-act="closemodal">OK</button></div>`);
      try{if(typeof P!=="undefined"&&P&&P.opp&&typeof openOpp==="function")openOpp(P.opp.id)}catch(_){}
      return}
    closeModal();const pn=$("#sxpanel");if(pn)pn.remove();if(r.bundle&&typeof setBundle==="function")setBundle(r.bundle);
    toast(r.status==="authorized"?"Card pre-authorized (held)":"Card charged");PC.opp=null;renderOpp()}catch(e){el.disabled=false;el.textContent="Try again";fail(e)}};
/* Dec 22, 2026 (Daniel): type the card the customer reads over the phone. Stripe's own card box: the number goes from this
   browser straight to Stripe and is saved on file for this job; the CRM only keeps brand, last 4 and expiry. Then the charge
   (or hold) runs on the saved card, same as "on file" (payments of $2,000+ still go to the customer's bank by link). */
async function typeCard(o){o=o||{};const nm=P.opp.customer_name||"";
  modal(`<h2>${o.then?(o.then.hold?"Pre-authorize ":"Charge ")+money(o.tot):"Add a card"}</h2><p class="sml mut" style="margin-top:0">Type the card the customer reads to you. It is saved on file for move #${esc(P.opp.quote_number)}.</p>
   <label>Name on card<input id="tc_name" value="${esc(nm)}" autocomplete="off"></label>
   <label style="margin-top:8px">Card</label><div id="tc_card" style="border:1px solid var(--line);border-radius:6px;padding:12px;background:#fff;min-height:44px"><span class="mut sml">Loading the secure card box…</span></div>
   <div id="tc_err" class="sml" style="color:var(--bad,#c62828);margin-top:6px"></div>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" id="tc_go" disabled>${o.then?(o.then.hold?"Save card and pre-authorize ":"Save card and charge ")+money(o.tot):"Save card"}</button></div>`);
  let si,stripe,card;
  try{if(!window.Stripe)await new Promise((ok,no)=>{const sc=document.createElement("script");sc.src="https://js.stripe.com/v3/";sc.onload=ok;sc.onerror=()=>no(new Error("The card box could not load. Check the internet connection."));document.head.appendChild(sc)});
    si=await pay("setup_card",{opp_id:P.opp.id});if(!si.pk)throw new Error("Stripe publishable key is missing (Settings → Payments)");
    stripe=window.Stripe(si.pk);card=stripe.elements().create("card",{disableLink:true,style:{base:{fontSize:"16px"}}});const box=$("#tc_card");if(!box)return;box.innerHTML="";card.mount(box);$("#tc_go").disabled=false}
  catch(e){const er=$("#tc_err");if(er)er.textContent=e.message||String(e);return}
  $("#tc_go").onclick=async ev=>{const b=ev.currentTarget,er=$("#tc_err");b.disabled=true;const was=b.textContent;b.textContent="Saving card…";er.textContent="";
    try{const r=await stripe.confirmCardSetup(si.secret,{payment_method:{card,billing_details:{name:$("#tc_name").value.trim()||nm}}});
      if(r.error)throw new Error(r.error.message);
      const sv=await pay("setup_done",{opp_id:P.opp.id,id:r.setupIntent.id});PC.opp=null;await loadCards(true);
      if(!o.then){closeModal();toast("Card saved on file: "+(sv.card||"card"));return}
      b.textContent=o.then.hold?"Pre-authorizing…":"Charging…";PC.pending={...o.then,card_id:sv.card_id};await ACT.pcsavedgo(b)}
    catch(e){b.disabled=false;b.textContent=was;er.textContent=e.message||String(e)}}}
ACT.pctype=(el,e)=>{if(e)e.preventDefault();typeCard({})};
function pollAfter(){let n=0;const t=setInterval(()=>{n++;if(n>24||typeof P==="undefined"||!P||(location.hash||"")!=="#opp"){clearInterval(t);return}loadCards(true)},15000)}

/* holds: charge (all or part) or release */
ACT.pchcap=(el,e)=>{if(e)e.preventDefault();const h=PC.holds.find(x=>x.id===el.dataset.id);if(!h)return;const tot=Number(h.amount);
  modal(`<h2>Charge the held card</h2><p class="sml">${esc(h.card||"Card")} · held ${money(Number(h.amount)+Number(h.fee||0))}. You can charge less than the hold; the rest is released.</p>
   <label>Amount to charge (before card fee)<input id="pc_cap" type="number" step="0.01" value="${tot}" max="${tot}"></label>
   <label class="chk" style="margin-top:8px"><input type="checkbox" id="pc_rc" ${P.opp.email?"checked":""} ${P.opp.email?"":"disabled"}> Email a receipt to the customer</label>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="pchcapgo" data-id="${esc(h.id)}">Charge</button></div>`)};
ACT.pchcapgo=async el=>{el.disabled=true;try{const r=await pay("capture",{id:el.dataset.id,amount:$("#pc_cap").value,receipt:$("#pc_rc").checked});closeModal();if(r.bundle&&typeof setBundle==="function")setBundle(r.bundle);toast("Charged");PC.opp=null;renderOpp()}catch(e){el.disabled=false;fail(e)}};
ACT.pchrel=(el,e)=>{if(e)e.preventDefault();const h=PC.holds.find(x=>x.id===el.dataset.id);if(!h)return;
  modal(`<h2>Release the hold?</h2><p>The ${money(Number(h.amount)+Number(h.fee||0))} hold on ${esc(h.card||"the card")} is cancelled and the customer is not charged.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Keep the hold</button><button class="btn bad" data-act="pchrelgo" data-id="${esc(h.id)}">Release</button></div>`)};
ACT.pchrelgo=async el=>{el.disabled=true;try{await pay("release",{id:el.dataset.id});closeModal();toast("Hold released");loadCards(true)}catch(e){el.disabled=false;fail(e)}};
ACT.pcrm=async(el,e)=>{if(e)e.preventDefault();try{await pay("remove_card",{card_id:el.dataset.id});toast("Card removed");loadCards(true)}catch(x){fail(x)}};

/* Record only (cash, Zelle, check…): email a receipt too if ticked */
const origSave=ACT.sxpaysave;
ACT.sxpaysave=async el=>{const rc=$("#pp_rcpt"),want=rc&&rc.checked,amt=Number($("#pp_amt").value)||0,kind=$("#pp_kind").value,m=el.dataset.m,id=P.opp.id;
  await origSave(el);
  if(want&&amt>0&&kind!=="refund"&&!$("#sxpanel")){try{await pay("receipt",{opp_id:id,amount:amt,kind,card:m,ref:"Recorded in CRM"});toast("Receipt emailed")}catch(e){fail(e)}}};

/* ---------- Pay link: the customer pays the remaining balance online (pay.html) ---------- */
const payUrl=()=>{const b=((SET.company&&SET.company.portal_base)||(location.origin+location.pathname)).replace(/[^/]*$/,"");return b+"pay.html?t="+P.opp.portal_token};
const pcDep=()=>{const o=P.opp,D=SET.deposits||{},c=(typeof CALC!=="undefined"&&CALC)||{};let d=Number(c.deposit)||Number(D[o.move_type||"Local"])||Number(D.Local)||300;const t=Number(o.est_total)||0;return t>0?Math.min(d,t):d};
const pcDepDue=()=>{const o=P.opp;return o.actual_total==null&&["lead","opportunity","booked"].includes(o.status)&&(Number(o.payments_total)||0)<pcDep()};
const pcLinkOf=k=>payUrl()+(k==="deposit"?"&k=deposit":"");
const pcMsgOf=k=>{const o=P.opp,fn=(String(o.customer_name||"").trim().split(/\s+/)[0])||"there",m=n=>"$"+Number(n).toLocaleString(undefined,{maximumFractionDigits:2});
  return k==="deposit"?`Hi ${fn}, this is Elite Furniture Moving. To reserve your move date for move #${o.quote_number}, please pay the ${m(pcDep())} deposit here: ${pcLinkOf(k)}`
   :`Hi ${fn}, this is Elite Furniture Moving. Thank you for moving with us! You can pay your balance for move #${o.quote_number} by card here: ${pcLinkOf(k)}`};
ACT.pclink=el=>{const o=P.opp;if(!o.portal_token)return toast("This job has no customer link yet",true);
  const k=(el&&el.dataset&&el.dataset.k)||(pcDepDue()?"deposit":"balance"),url=pcLinkOf(k),m=n=>"$"+Number(n).toLocaleString(undefined,{maximumFractionDigits:2});
  modal(`<h2>Pay link</h2>
   <div class="subtabs" role="tablist" style="margin:6px 0 10px"><button role="tab" class="${k==="deposit"?"on":""}" data-act="pclink" data-k="deposit">Deposit · ${m(pcDep())}</button><button role="tab" class="${k==="balance"?"on":""}" data-act="pclink" data-k="balance">Balance / total bill</button></div>
   <p class="sml">${k==="deposit"?`The customer pays the ${m(pcDep())} deposit by card to reserve the move date. Exactly that amount is charged; its ${feePct()}% card fee is added to the bill by itself. It can be paid any day before the move, records itself here and saves the card on file.${pcDepDue()?"":" <b>This job already has its deposit (or is past the deposit stage), so the customer will not be asked for one.</b>"}`
     :`The customer sees the balance, ${feeIn()?"with the card fee already in it,":`the ${feePct()}% card fee`} and pays by card. It records itself here, saves the card on file and emails a receipt. It opens for payment on the move day; before that it offers the deposit if none is paid.`}</p>
   <label>Link<input id="pc_pl" readonly value="${esc(url)}"></label>
   <label style="margin-top:8px;display:block">Text to ${esc(o.customer_name||"customer")}${o.phone?" · "+esc(o.phone):""}<textarea id="pc_pm" style="min-height:90px;width:100%">${esc(pcMsgOf(k))}</textarea></label>
   <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="copyfrom" data-src="pc_pl">Copy link</button><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open</a>
   ${o.phone?`<button class="btn pri" data-act="pclinksms">Send text</button>`:""}<button class="btn" data-act="closemodal">Close</button></div>`)};
ACT.pclinksms=async el=>{el.disabled=true;try{const b=await api("sms_send",{opp_id:P.opp.id,body:$("#pc_pm").value});if(typeof setBundle==="function")setBundle(b);closeModal();toast("Pay link texted")}catch(e){el.disabled=false;fail(e)}};

/* the Payments card is drawn by smx.js now: fill #pc_box whenever it appears empty */
new MutationObserver(()=>{const b=document.getElementById("pc_box");if(b&&!b.dataset.pc&&typeof P!=="undefined"&&P&&P.opp){b.dataset.pc="1";if(PC.opp===P.opp.id&&!PC.loading)drawBox();else loadCards(true)}}).observe(document.body,{childList:true,subtree:true});

/* ---------- crew-recorded cash / Zelle / check wait for the office to confirm the money ---------- */
const CREWP={opp:null,rows:[],busy:false,at:0};
async function crewPend(force){if(typeof P==="undefined"||!P||!P.opp||MODE!=="rest")return;if(CREWP.busy||(!force&&CREWP.opp===P.opp.id&&Date.now()-CREWP.at<20000))return drawCrew();
  CREWP.busy=true;try{const d=await pay("crew_pending",{opp_id:P.opp.id});CREWP.opp=P.opp.id;CREWP.at=Date.now();CREWP.rows=d.rows||[]}catch(e){console.warn(e)}finally{CREWP.busy=false}drawCrew()}
/* on the Estimate tab and, since Dec 29, on the Accounting tab too: crew cash was invisible there */
function drawCrew(){const card=document.querySelector(".pc2,.ac-pay");if(!card)return;let b=card.querySelector("#pc_crew");
  if(!CREWP.rows.length){if(b)b.remove();return}
  if(!b){b=document.createElement("div");b.id="pc_crew";const hd=card.querySelector(".ch,.hdx");(hd?hd.nextSibling?card.insertBefore(b,hd.nextSibling):card.appendChild(b):card.prepend(b))}
  b.innerHTML=`<div class="banner warn" style="margin:8px 0;padding:8px 10px"><b>Crew says they collected money. Confirm it came in:</b>
   ${CREWP.rows.map(r=>`<div style="display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap"><span>${money(r.amount)} ${esc(r.method)} · ${esc(String(r.note||"").replace(/ · waiting for the office to confirm/,""))}</span><span style="flex:1"></span>
   <button class="btn sm pri" data-act="pccrewok" data-id="${r.id}">Confirm</button><button class="btn sm" data-act="pccrewno" data-id="${r.id}">Not received</button></div>`).join("")}
   <div class="mut sml" style="margin-top:6px">It is not counted in the balance until you confirm.</div></div>`}
async function crewAct(el,action){el.disabled=true;try{const r=await pay(action,{id:el.dataset.id});if(r.bundle&&typeof setBundle==="function")setBundle(r.bundle);toast(action==="confirm_crew"?"Payment confirmed":"Marked as not received");CREWP.opp=null;if(document.querySelector(".ac-pay")&&typeof route==="function")route();else if(typeof renderOpp==="function")renderOpp()}catch(e){el.disabled=false;fail(e)}}
ACT.pccrewok=el=>crewAct(el,"confirm_crew");
ACT.pccrewno=el=>crewAct(el,"reject_crew");
new MutationObserver(()=>{const c=document.querySelector(".pc2,.ac-pay");if(c&&!c.dataset.cw){c.dataset.cw="1";crewPend(false)}}).observe(document.body,{childList:true,subtree:true});
})();
