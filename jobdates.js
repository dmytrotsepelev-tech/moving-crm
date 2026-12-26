/* Surveys and box deliveries on the calendar (Dec 26, 2026). In Smart Moving a scheduled survey or box delivery shows up on the office
   calendar; in the CRM it was only written on the job itself, so nobody saw it on the day. Now saving either card also keeps one task on
   the job with the same date, time and person. Tasks already show under Tasks and on the Office Calendar.
   The task is found again by the MARK in its notes, so changing the date moves it, marking the survey done completes it, and clearing the
   date removes it. Office only: nothing here texts or emails anyone. */
(function(){
"use strict";
if(typeof ACT==="undefined"||!ACT.sxsurvey||!ACT.sxbox)return;
const MARK={survey:"(from the Survey card)",box_delivery:"(from the Box Delivery card)"};
const call=(id,p)=>restCall("crm_sales_tab",{p:{opp_id:id,...p}},true);
const saved=k=>((typeof P!=="undefined"&&P&&P.opp&&P.opp.extra)||{})[k]||{};
const n=v=>Number(v)||0;
/* what the task should say for the values on the card; null = no task wanted */
function want(k,v){
  if(!v.date)return null;
  if(k==="survey")return {type:/in person/i.test(v.kind||"")?"other":"call",title:"Survey: "+(v.kind||"with the customer"),who:v.by||"",due:v.date,time:/^\d\d:\d\d/.test(v.time||"")?v.time.slice(0,5):"",notes:[v.note,MARK[k]].filter(Boolean).join(" ")};
  const b=[["s","small"],["m","medium"],["l","large"],["w","wardrobe"]].filter(x=>n(v[x[0]])>0).map(x=>n(v[x[0]])+" "+x[1]).join(", ");
  return {type:"other",title:"Box delivery"+(b?": "+b:""),who:"",due:v.date,time:"",notes:[v.win&&"Time: "+v.win,MARK[k]].filter(Boolean).join(" ")};
}
async function sync(k){
  const id=P.opp.id,v=saved(k),w=want(k,v);
  try{
    let r=await call(id,{action:"get"});
    const t=(r.tasks||[]).filter(x=>String(x.notes||"").includes(MARK[k])).sort((a,b)=>(a.done?1:0)-(b.done?1:0))[0],open=t&&!t.done;
    if(v.done){if(!open)return;r=await call(id,{action:"fu_done",id:t.id})}
    else if(!w){if(!open)return;r=await call(id,{action:"fu_delete",id:t.id})}
    else{const p={...w,who:w.who||(open&&t.who)||P.opp.sales_rep||BOOT.me.name};
      r=await call(id,open?{action:"fu_edit",id:t.id,...p}:{action:"fu_create",...p});toast((k==="survey"?"Survey":"Box delivery")+" saved and on the Office Calendar")}
    BOOT_AT=0;if(P&&P.opp&&P.opp.id===id&&window.crmSalesTabSet)window.crmSalesTabSet(id,r);
  }catch(e){toast("Saved on the job, but the calendar task was not updated: "+(e.message||e),true)}
}
/* the original save shows its own error and leaves the job as it was, so only a save that went through moves the task */
const wrap=(act,k)=>{const f=ACT[act];ACT[act]=async(...a)=>{const id=P.opp.id,before=P.opp;await f(...a);if(P&&P.opp&&P.opp.id===id&&P.opp!==before)await sync(k)}};
wrap("sxsurvey","survey");wrap("sxsurveydone","survey");wrap("sxbox","box_delivery");
})();
