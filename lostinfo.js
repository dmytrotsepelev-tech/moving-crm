/* Mark Lost with the details that Pipedrive and HubSpot ask for: the reason, who got the job and at what price, and one more call before the move.
   One window for both Mark Lost buttons of a job (Sales tab and the header). The reason is saved as before (crm_sales bulk); the details become one note and,
   when picked, one follow-up (crm_api activity_add). Nothing is sent to the customer. Loaded after salestab.js, schedflow.js and setlists.js. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof sapi!=="function")return;
const E=s=>esc(s==null?"":String(s)),RIVAL=/price|another mover|other mover|competitor|too (high|expensive)/i,AGAIN=/price|mover|competitor|availab|review|contact|expensive/i;
const today=()=>BOOT.today||new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});
const days=(a,b)=>Math.round((Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/864e5);
/* three days before the move, or tomorrow when that is closer; none when the move is tomorrow or past */
const lastDay=o=>{const sd=String(o.service_date||"").slice(0,10),t=today();if(!sd||days(t,sd)<2)return "";return addDays(t,Math.max(1,days(t,sd)-3))};
let LR=null,ID=null;
const ours=o=>num(o.est_total);
const gap=()=>{const b=$("#li_gap"),o=P.opp;if(!b)return;const t=num($("#li_price").value.replace(/[$,\s]/g,"")),m=ours(o);b.textContent=!t||!m?"":t<m?`${money0(m-t)} less than our ${money0(m)} (${Math.round((1-t/m)*100)}%)`:t>m?`${money0(t-m)} more than our ${money0(m)}`:`The same as our ${money0(m)}`};
function parts(){const v=$("#li_r").value,a=$("#li_rival"),c=$("#li_again"),d=lastDay(P.opp);a.hidden=!RIVAL.test(v);c.hidden=!d||!AGAIN.test(v);$("#li_call").checked=!c.hidden&&RIVAL.test(v)&&days(today(),String(P.opp.service_date).slice(0,10))>=4}
ACT.sfmarklost=ACT.stlost=async()=>{const o=P.opp;ID=o.id;try{LR=LR||await sapi("lost_reasons",{})}catch(e){return fail(e)}if(!P||!P.opp||P.opp.id!==ID)return;
  const L=(LR&&LR.lost)||[],d=lastDay(o);
  modal(`<h2>Mark Lost</h2><p class="mut" style="margin:0 0 12px">#${E(o.quote_number)} ${E(o.customer_name||"")}</p>
   <label class="li-l">Reason<select id="li_r" data-chg="lireason"><option value="">Pick a reason…</option>${L.map(x=>`<option>${E(x)}</option>`).join("")}</select></label>
   <div id="li_rival" hidden><div class="li-2"><label class="li-l">Who got the job<input id="li_who" maxlength="80" placeholder="If the customer said it"></label><label class="li-l">Their price<input id="li_price" inputmode="decimal" maxlength="12" placeholder="$"></label></div><div id="li_gap" class="mut sml" role="status"></div></div>
   <label class="li-l">Note<textarea id="li_note" rows="2" maxlength="1000" placeholder="What the customer said"></textarea></label>
   <div id="li_again" hidden><label class="li-c"><input type="checkbox" id="li_call"> Call once more before the move, on <input type="date" id="li_day" aria-label="Day of the call" min="${today()}" max="${E(String(o.service_date||"").slice(0,10))}" value="${d}"></label><div class="mut sml">Other movers cancel or change their price in the last days. The follow-up shows on Tasks.</div></div>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn st-danger" data-act="ligo">Mark Lost</button></div>`)};
/* the window "Delete quote" has its own Mark Lost button */
ACT.stlostyes=()=>{closeModal();return ACT.stlost()};
CHG.lireason=parts;
document.addEventListener("input",e=>{if(e.target.id==="li_price")gap()});
ACT.ligo=async el=>{const o=P&&P.opp,v=($("#li_r")||{}).value;if(!v)return toast("Pick a reason",true);if(!o||o.id!==ID)return closeModal();
  const rv=!$("#li_rival").hidden,who=rv?$("#li_who").value.trim():"",raw=rv?$("#li_price").value.replace(/[$,\s]/g,""):"",note=$("#li_note").value.trim(),call=!$("#li_again").hidden&&$("#li_call").checked,day=$("#li_day").value;
  if(raw&&!(/^\d+(\.\d+)?$/.test(raw)&&+raw>0))return toast("Their price has to be a number",true);
  if(call&&(!day||day<today()))return toast("Pick a day for the call",true);
  const m=ours(o),facts=[who&&"Went with "+who,raw&&`Their price ${money0(+raw)}${m?", ours "+money0(m):""}`].filter(Boolean).join(". "),body=[facts?`Lost: ${v}. ${facts}.`:note?`Lost: ${v}.`:"",note].filter(Boolean).join("\n");
  el.disabled=true;
  try{const r=await sapi("bulk",{ids:[o.id],status:"lost",reason:v});if(r&&r.changed===0){closeModal();return toast("Only an open lead or quote can be marked lost. For a booked job use Cancel Job.",true)}}catch(e){el.disabled=false;return fail(e)}
  BOOT_AT=0;closeModal();let bad=false;
  if(body||call){const p={opp_id:o.id,kind:"note",body};if(call)p.followup={due_at:day,task_type:"call",body:"Lost, but the move is still ahead. Ask if the other mover is confirmed."};try{await api("activity_add",p)}catch(e){bad=true}}
  await openOpp(o.id,ST.otab||"sales");toast(bad?"Marked lost, but the note was not saved. Please add it again.":call?"Marked lost. The call is on Tasks for "+sdate(day)+".":"Marked lost",bad)};
const st=document.createElement("style");
st.textContent=`.li-l{display:block;margin:0 0 12px}.li-l select,.li-l input,.li-l textarea{display:block;width:100%;margin-top:4px;box-sizing:border-box}.li-2{display:grid;grid-template-columns:1fr 150px;gap:0 12px}#li_gap{margin:-6px 0 12px;min-height:1em}#li_gap:empty{display:none}#modal #li_again .li-c{display:flex;flex-direction:row;gap:8px;align-items:center;justify-content:flex-start;flex-wrap:wrap}#modal #li_again .li-c input{width:auto;margin:0}#li_rival[hidden],#li_again[hidden]{display:none}@media(max-width:480px){.li-2{grid-template-columns:1fr}}`;
document.head.appendChild(st);
})();
