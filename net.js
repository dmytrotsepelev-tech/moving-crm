/* Connection guard: loaded first on every CRM page, so all calls to our database go through it (restCall and plain fetch alike).
   A browser says "Failed to fetch" when the connection drops for a moment (Wi-Fi switch, computer waking up, weak signal).
   - Reading, and saves that give the same result when sent twice, are simply sent again.
   - Everything else (payments, texts, emails, new records) is NEVER sent twice. After a quiet spell the line is checked first,
     so the real request goes out only on a working connection.
   Nobody sees "Failed to fetch": if the internet is really down the message says so in plain words.
   New database function? It is treated as "never send twice" until it is listed in SAFE below. */
(function(){
"use strict";
if(window.__netGuard||typeof window.fetch!=="function")return;
const HOST="https://bkymlwbzrfsqdgpiyeed.supabase.co",KEY="sb_publishable_dHJPMSW3sfZMFoX1E7lhTA__Q2xmZji";
const raw=window.fetch.bind(window);
const WAITS=[400,1200,2500];   /* pauses before the 2nd, 3rd and 4th try */
const QUIET=15000;             /* no answer from the server for this long: check the line before a send-once request */
const DOWN="The internet connection dropped. Check your internet and try again.";
const UNSENT="The internet connection dropped, so nothing was sent. Check your internet and try again.";
const MAYBE="The internet connection dropped while this was being sent. Refresh the page to see if it went through before you try again.";
let lastOk=0;

const set=s=>{const o=new Set(s.split(" "));return a=>o.has(a)};
const any=()=>true;
/* database functions that may be sent again: value gets (action, p, whole body) */
const SAFE={
  /* reads */
  crm_audience:any,crm_book_check:any,crm_claim_form_get:any,crm_claim_links_for:any,crm_claim_photos:any,crm_crew_clock:any,crm_crew_clocked:any,crm_crew_points:any,crm_crew_event:a=>a==="list",crm_cs_counts:any,
  crm_cs_scorecard:any,crm_task_stage:any,crm_claim_tasks:any,crm_pay_sums:any,crm_dispatch_get:any,crm_extra_jobs:any,crm_dispatch_steps:any,crm_trips:(x,p)=>p.a!=="save"||!!p.id,crm_dispatch_hold:a=>!a||a==="list",crm_estimate_shown:any,crm_pacing:any,crm_doc_templates:any,crm_home_sm:any,crm_inventory_history:any,crm_job_margin:any,crm_job_pulse:any,
  crm_jobtabs:any,crm_leads:any,crm_fu_list:any,crm_marketing:any,crm_mkt_daily_get:any,crm_motive2:any,crm_motive_clips:any,crm_motive_rec:any,crm_mover_rankings:any,crm_portal_options:any,crm_est_visits:any,crm_send_later:a=>a!=="add",crm_field_history:any,crm_portal_seen:any,crm_est_options:a=>a!=="add",crm_job_calls:any,
  crm_mover_sheet:any,crm_needs_attention:any,crm_portal_tpl:any,crm_portal_type:any,crm_profit:any,crm_rating_jobs:any,crm_reputation:any,crm_sales_dash_rep:any,crm_reviews:any,
  crm_sales_goal_actuals:any,crm_sales_rankings:any,crm_sales_report:any,crm_sign_proof:any,crm_signed_estimate:any,crm_doc_versions:any,crm_sm_dispatch:any,crm_sm_sales:any,
  crm_health:any,crm_settings_hist:(a,p)=>((p&&p.action)||a)!=="restore",crm_sm_settings:any,crm_smacct:any,crm_storage_portal_info:any,crm_training_list:any,crm_web_list:any,
  /* whole-record saves: the second copy writes the same thing */
  crm_dispatch_save:any,crm_dispatch_meta_save:any,crm_inbox:any,crm_my_signature:any,crm_my_account:any,crm_calendar_link:a=>!a,crm_notif:any,
  /* functions that both read and write */
  crm_accounts:(a,p)=>a==="save"?!!p.id:a!=="save",
  crm_acct:set("balances job jobs period periods"),
  crm_api:(a,p)=>a==="save_opp"?!!p.id:API(a),
  crm_briefing:set("get save"),
  crm_scripts:set("list"),crm_similar:any,crm_meet:set("get try"),crm_quote_form:set("get"),crm_text_results:any,crm_email_results:any,crm_line_reach:any,crm_talk_search:any,crm_missed_open:any,crm_quote_form_office:(a,p)=>!p||p.action!=="save",crm_meet_pub:set("get"),
  crm_reports_own:(a,p)=>a!=="save"||!!p.id,crm_next:any,crm_coach:any,crm_demand:any,crm_demand_rules:any,crm_territory:any,crm_winback:a=>a!=="log",
  crm_mailchimp_api:set("get switch"),crm_search_fields:any,crm_two_step:a=>!a,
  crm_claim_pub:set("get"),
  crm_claim_x:set("get"),
  crm_claims_api:set("get list"),
  crm_client:(a,p)=>a==="contact_save"?!!p.id:CLIENT(a),
  crm_confirm_status:a=>a!=="set",
  crm_dm:set("list"),
  crm_fleet3:set("boot timeline req requests geo geo_visits people thread shares video image send share_stop geo_active"),
  crm_fleet_team:set("walks week timecards trucks truck_save quals quals_save walk_seen walk_remove"),
  crm_fleet_more:set("stops tank battery tank_save papers paper_ok paper_no note_get note_save"),
  crm_fleet_book:set("incidents incident_add assets progress place_save asset_remove incident_remove"),
  crm_fleet2:set("boot driver_days inspections fuel alerts docs driver_save coach_save alert_done rule_save"),
  crm_fleet_work_api:set("list"),
  crm_crew_fleet:any, /* a report carries its own id (op), so a second copy is not added */
  crm_insights:a=>a!=="email",
  crm_motive:set("day events faults hos jobs_gps service_list status track vehicles"),
  crm_motive_maint:set("list"),
  crm_pay:set("cards crew_pending"),
  crm_payx:set("invoice_info move_find"),
  crm_portal:set("get"),
  crm_portal_inventory:set("get price"),
  crm_sales:(a,p)=>a==="extra_save"?!p.log:SALES(a),
  crm_sales_tab:a=>a!=="fu_create",
  crm_service:set("claims job list rankings ticket"),
  crm_signed_doc:a=>!a,
  crm_contract_draft:any,crm_signed_files:any,
  crm_storage:set("account accounts aging bill_preview bill_rules containers dash for_opp invoice invoices search_customers search_jobs"),
  crm_storage_inv:set("import_list items releases"),
  crm_storage_ui:set("config containers dash next_contact"),
  crm_tpl:set("list"),
  crm_vmdrop:set("get me"),
  tt_api:set("activity beat blocks_delete blocks_move blocks_restore hours now projects report report_delete report_save reports_list state summary user_save users week_lock")
};
const API=set("boot sales_dash opps opp calendar customers reports accounting tasks users portal_preview signed_view doc_signed_view home_dash audit_list sms_usage sm_ref sm_templates mail_status stripe_status setting_save settings_seed activity_done");
const CLIENT=set("get contacts contact_del link unlink");
const SALES=set("call_lines day_load days_load doc_applies docs_for followups goals goals_save id_check leads leads2 lost_reasons opp_extra");

function canRepeat(url,opt){
  const m=String(opt&&opt.method||"GET").toUpperCase(),path=url.slice(HOST.length).split("?")[0];
  if(m==="GET"||m==="HEAD")return true;
  if(m==="POST"&&path.startsWith("/storage/v1/object/sign/"))return true;
  if(m==="POST"&&path==="/auth/v1/token")return true; /* a refresh whose answer got lost may be repeated */
  const fn=(path.match(/^\/rest\/v1\/rpc\/([a-z0-9_]+)$/)||[])[1];
  if(!fn||!Object.prototype.hasOwnProperty.call(SAFE,fn))return false;
  let b;try{b=JSON.parse(opt.body)||{}}catch(_){return false}
  const p=b.p&&typeof b.p==="object"?b.p:{};
  return !!SAFE[fn](String(b.action||b.op||p.action||p.a||""),p,b);
}
function netErr(msg,cause){const e=new Error(msg);e.name="NetError";e.net=true;e.cause=cause;return e}
const aborted=(e,opt)=>(e&&e.name==="AbortError")||!!(opt&&opt.signal&&opt.signal.aborted);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
/* the pause before the next try; while the computer reports no internet, wait up to 3 s for it to come back */
async function pause(i){
  if(navigator.onLine===false)await new Promise(r=>{const done=()=>{clearTimeout(t);window.removeEventListener("online",done);r()},t=setTimeout(done,3000);window.addEventListener("online",done)});
  await sleep(WAITS[i]+Math.random()*200);
}
/* one request, with its whole answer: a connection lost half way through the answer counts as lost.
   Files are left to stream. */
async function once(url,opt){
  const r=await raw(url,opt);
  if(/^\/(rest|auth)\//.test(url.slice(HOST.length)))await r.clone().arrayBuffer();
  lastOk=Date.now();return r;
}
async function lineOk(){
  for(let i=0;;i++){
    const c=new AbortController(),t=setTimeout(()=>c.abort(),6000);
    try{await raw(HOST+"/auth/v1/settings",{headers:{apikey:KEY},cache:"no-store",signal:c.signal});lastOk=Date.now();return}
    catch(e){if(i>=WAITS.length)throw netErr(UNSENT,e)}
    finally{clearTimeout(t)}
    await pause(i);
  }
}
async function guarded(url,opt){
  if(canRepeat(url,opt)){
    for(let i=0;;i++){
      try{return await once(url,opt)}
      catch(e){if(aborted(e,opt))throw e;lastOk=0;if(i>=WAITS.length)throw netErr(DOWN,e)}
      await pause(i);
    }
  }
  if(Date.now()-lastOk>QUIET||navigator.onLine===false)await lineOk();
  try{return await once(url,opt)}
  catch(e){if(aborted(e,opt))throw e;lastOk=0;throw netErr(MAYBE,e)}
}
window.fetch=function(input,opt){
  /* only our database; a page that is closing (keepalive) must send at once */
  if(typeof input!=="string"||!input.startsWith(HOST+"/")||(opt&&opt.keepalive))return raw(input,opt);
  return guarded(input,opt);
};
window.__netGuard={canRepeat};
})();

/* A page is many files. When one of them does not arrive (a blink of the connection, a new version going live at that moment), the screens
   that need it stay broken until someone refreshes. So the page opens itself again, once; if that did not help, it says so. */
(function(){
"use strict";
if(window.__fileGuard)return;window.__fileGuard=true;
let lost=0;
const own=t=>t&&t.tagName==="SCRIPT"&&t.src&&t.src.startsWith(location.origin+"/");
window.addEventListener("error",e=>{if(own(e.target))lost++},true);
window.addEventListener("load",()=>{
  if(!lost)return;
  let last=0;try{last=+sessionStorage.getItem("crm_refile")||0;sessionStorage.setItem("crm_refile",Date.now())}catch(_){last=Date.now()}
  if(Date.now()-last>120000&&navigator.onLine!==false){location.reload();return}
  const b=document.createElement("div");b.setAttribute("role","alert");b.style.cssText="position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99999;background:#1f2937;color:#fff;padding:10px 14px;border-radius:8px;font:14px/1.4 system-ui,sans-serif;display:flex;gap:12px;align-items:center;max-width:92vw";
  b.append("Part of this page did not load.");const k=document.createElement("button");k.type="button";k.textContent="Open again";k.style.cssText="background:#fff;color:#1f2937;border:0;border-radius:6px;padding:6px 10px;font:inherit;cursor:pointer";k.onclick=()=>location.reload();b.append(k);document.body.append(b);
});
})();
