/* Smart Moving -> CRM leads list + customer list copy (read only in Smart Moving: GET requests only).
   One run: set window.__leadsKey to the current CRM_INGEST_KEY_LEADS (sm_private_settings, valid 6 hours),
   then paste this file into a signed-in Smart Moving tab. The Smart Moving token stays inside the page.
   Writes through crm_ingest_leads / crm_ingest_cust_storage into sm_opp_list, sm_cust_list and sm_reference kind 'sml'.
   Batches of 100 (bigger batches hit the database time limit). Result in window.__leadsResult.
   window.__leadsOnly = 'opp' | 'cust' | 'flags' limits a run.

   Hourly refresh (OFF by default): needs crm_settings 'leads_hourly' = true AND a key in sm_private_settings
   'CRM_INGEST_KEY_LEADS_HOURLY'. Set window.__leadsKey to that hourly key and window.__leadsHourly = true,
   then paste this file into a Smart Moving tab and leave the tab open. Each hour it asks crm_ll_hourly whether it is
   still switched on and skips the run when it is not. window.__leadsStop() ends the timer in that tab. */
(()=>{
const SB='https://bkymlwbzrfsqdgpiyeed.supabase.co/rest/v1/rpc/',PK='sb_publishable_dHJPMSW3sfZMFoX1E7lhTA__Q2xmZji';
const Q=String.fromCharCode(63);
const sm=async p=>{const U=JSON.parse(localStorage.getItem('SmartMoving.CurrentUser'));const r=await fetch('https://smartmoving-prod-api2.azurewebsites.net/api/'+p,{headers:{Authorization:'Bearer '+U.token}});if(!r.ok)throw new Error(p.split(Q)[0]+' '+r.status);const x=await r.text();return x?JSON.parse(x):null};
const call=async(fn,body)=>{for(let a=0;a<3;a++){const r=await fetch(SB+fn,{method:'POST',headers:{apikey:PK,'Content-Type':'application/json'},body:JSON.stringify(body)});const x=await r.text();if(r.ok)return x?JSON.parse(x):null;if(a===2)throw new Error(fn+' '+r.status+' '+x.slice(0,120));await new Promise(z=>setTimeout(z,2000))}};
const crit=(a)=>a.map((c,i)=>`criteria[${i}].parameter=${c[0]}&criteria[${i}].comparisonType=${encodeURIComponent(c[1])}&criteria[${i}].value=${encodeURIComponent(c[2])}`).join('&');
const pages=async(base,cr,size)=>{let out=[],pg=1,last=false;while(!last&&pg<200){const d=await sm(base+Q+(cr.length?crit(cr)+'&':'')+'page='+pg+'&pageSize='+size);out=out.concat(d.pageResults||[]);last=d.lastPage||!(d.pageResults||[]).length;pg++}return out};

async function run(K,only){
  const rpc=body=>call('crm_ingest_leads',Object.assign({k:K},body));
  const log=[];
  const ref={};
  for(const [k,p] of [['lead_statuses','settings/lead-statuses'],['branches','select-lists/branches'],['sources','select-lists/referral-sources'],['users','select-lists/office-users'],['opp_statuses','select-lists/opportunity-statuses'],['move_sizes','settings/move-sizes'],['service_types','settings/service-types']]){
    try{const d=await sm(p);ref[k]=(Array.isArray(d)?d:[]).map(x=>({id:x.id,name:x.name||x.description||x.displayName||x.value}))}catch(e){log.push(k+' '+e.message)}}
  await rpc({kind:'none',rows:[],ref});
  if(!only||only==='opp'){
    const all=await pages('opportunities/summaries',[],200);
    for(let i=0;i<all.length;i+=100)await rpc({kind:'opp',rows:all.slice(i,i+100)});
    log.push('opp '+all.length);
  }
  if(!only||only==='opp'||only==='flags'){
    for(const [f,p] of [['inv','InventorySubmitted'],['acc','AcceptedNotBooked'],['tbd','MoveDateTBD'],['unread','UnreadCommunication']]){
      const rows=await pages('opportunities/summaries',[[p,'=','true']],200);
      await rpc({kind:'flags',rows:{flag:f,ids:rows.map(r=>r.id)}});log.push(f+' '+rows.length)}
    // My Leads user filter: SM's "User" criteria lists every opportunity the user is on, not only by salesperson name
    try{const us=await sm('select-lists/office-users');
      for(const u of (us||[])){const rows=await pages('opportunities/summaries',[['User','=',u.id]],200);
        const ids=rows.map(r=>r.id),name=String(u.name||u.displayName||'').trim();
        await rpc({kind:'users',rows:{user:name,reset:true,ids:[]}}); // clear first, in its own call (3 s limit)
        for(let i=0;i<ids.length;i+=250)await rpc({kind:'users',rows:{user:name,ids:ids.slice(i,i+250)}})}
      log.push('users '+(us||[]).length)}catch(e){log.push('users skipped '+e.message)}
  }
  if(!only||only==='cust'){
    const all=await pages('customers/search-list',[],200);
    for(let i=0;i<all.length;i+=100)await rpc({kind:'cust',rows:all.slice(i,i+100)});
    log.push('cust '+all.length);
    // Customer Profiles > Active Storage
    try{const st=await pages('customers/search-list',[['HasActiveStorageAccount','=','true']],200);
      await call('crm_ingest_cust_storage',{k:K,ids:st.map(r=>r.id)});log.push('storage '+st.length)}catch(e){log.push('storage skipped '+e.message)}
  }
  return 'ok '+log.join(', ');
}

const K=window.__leadsKey,only=window.__leadsOnly||'';
if(!window.__leadsHourly){
  run(K,only).then(r=>{window.__leadsResult=r}).catch(e=>{window.__leadsResult='FAILED '+e.message});
  return;
}
if(window.__leadsTimer)clearInterval(window.__leadsTimer);
const tick=async()=>{
  try{
    const s=await call('crm_ll_hourly',{k:K});
    if(!s||!s.on){window.__leadsResult='hourly refresh is switched off ('+new Date().toLocaleTimeString()+')';return}
    window.__leadsResult='running '+new Date().toLocaleTimeString();
    window.__leadsResult=(await run(K,''))+' at '+new Date().toLocaleTimeString();
  }catch(e){window.__leadsResult='FAILED '+e.message+' at '+new Date().toLocaleTimeString()}
};
window.__leadsStop=()=>{clearInterval(window.__leadsTimer);window.__leadsTimer=null;window.__leadsResult='stopped'};
window.__leadsTimer=setInterval(tick,60*60*1000);
tick();
})();
