/* Smart Moving -> CRM text/email watcher (read only in Smart Moving, no Make credits).
   How to run: in a signed-in Smart Moving tab set window.__watchKey to the CRM_INGEST_KEY_WATCH value
   (sm_private_settings) and paste this file. It keeps running until the tab is reloaded or closed.
   Every minute it reads Smart Moving's inbox (latest incoming texts and emails). When a new message shows up it
   copies that job's activity into the CRM (crm_ingest_sm_watch), then re-copies the same job every 5 minutes
   for 2 hours so the rep's answer is copied too. Only GET requests go to Smart Moving.
   Hourly sweep (optional): set window.__sweepIds to a list of Smart Moving opportunity ids (active leads/jobs) before
   pasting; every 60 minutes each of them is copied again (about 1 per second), so texts that were read in Smart
   Moving before the inbox check saw them still reach the CRM. Status: window.__watch.sweep.
   Status: window.__watch (last run, counts, last error). Stop: clearInterval(window.__watch.timer). */
(()=>{
if(window.__watch&&window.__watch.timer){clearInterval(window.__watch.timer);clearInterval(window.__watch.sweepTimer)}
const SB='https://bkymlwbzrfsqdgpiyeed.supabase.co/rest/v1/rpc/',PK='sb_publishable_dHJPMSW3sfZMFoX1E7lhTA__Q2xmZji',K=window.__watchKey;
const API='https://smartmoving-prod-api2.azurewebsites.net/api/';
const W=window.__watch={started:new Date().toISOString(),runs:0,copied:0,last:null,err:null,hot:{}};
let seen={};try{seen=JSON.parse(localStorage.getItem('crmWatchSeen')||'{}')}catch(e){}
const sm=async p=>{const U=JSON.parse(localStorage.getItem('SmartMoving.CurrentUser'));const r=await fetch(API+p,{headers:{Authorization:'Bearer '+U.token}});if(!r.ok)throw new Error('SM '+r.status);return r.json()};
const push=async o=>{const items=await sm('opportunities/'+o+'/activity');const r=await fetch(SB+'crm_ingest_sm_watch',{method:'POST',headers:{apikey:PK,'Content-Type':'application/json'},body:JSON.stringify({k:K,rows:[{o,items:Array.isArray(items)?items:[]}]})});if(!r.ok)throw new Error('CRM '+r.status+' '+(await r.text()).slice(0,100));W.copied++};
const tick=async()=>{W.runs++;W.last=new Date().toISOString();try{
  const box=await sm('inbox');const now=Date.now();
  for(const m of (Array.isArray(box)?box:[])){const sig=m.opportunityId+'|'+m.activityDateTimeUtc;if(!m.opportunityId||seen[sig])continue;
    await push(m.opportunityId);seen[sig]=now;W.hot[m.opportunityId]={until:now+2*36e5,next:now+5*6e4}}
  for(const o of Object.keys(W.hot)){const h=W.hot[o];if(now>h.until){delete W.hot[o];continue}if(now>=h.next){await push(o);h.next=now+5*6e4}}
  for(const s of Object.keys(seen))if(now-seen[s]>14*864e5)delete seen[s];
  localStorage.setItem('crmWatchSeen',JSON.stringify(seen));W.err=null}catch(e){W.err=String(e.message||e)}};
W.timer=setInterval(tick,60000);tick();
const S=W.sweep={runs:0,done:0,err:null,busy:false};
const sweep=async()=>{const ids=window.__sweepIds;if(!Array.isArray(ids)||S.busy)return;S.busy=true;S.runs++;S.done=0;S.started=new Date().toISOString();
  for(const o of ids){try{await push(o);S.done++}catch(e){S.err=String(e.message||e)}await new Promise(r=>setTimeout(r,500))}S.busy=false;S.finished=new Date().toISOString()};
W.sweepTimer=setInterval(sweep,36e5);
})();
