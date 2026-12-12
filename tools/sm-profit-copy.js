/* Smart Moving per-job Profitability copy (read-only).
   Paste in a signed-in Smart Moving tab after setting window.__pk to a key from sm_private_settings:
     - 'CRM_INGEST_KEY_PROFIT' (one-off copy, valid 6 hours), window.__pfSince = first service date (default 2025-10-01);
     - 'CRM_INGEST_KEY_PROFIT_DAILY' with window.__pfDaily = true: copies once now, then every night at 11:30 PM Pacific
       copies the jobs moved in the last 7 days (yesterday's jobs plus late changes) for as long as the tab stays open.
   It only GETs /opportunities/{id}/profitability/totals and /expenses (the same calls the Profitability tab makes)
   and saves them with RPC crm_ingest_profit into sm_profit_exp. It never presses Recalculate Expenses.
   The sign-in token never leaves the page. Result: window.__pfResult; nightly status: window.__pfDailyLast. */
(async()=>{
const API='https://smartmoving-prod-api2.azurewebsites.net/api/';
const SB='https://bkymlwbzrfsqdgpiyeed.supabase.co/rest/v1/rpc/',KEY='sb_publishable_dHJPMSW3sfZMFoX1E7lhTA__Q2xmZji';
const rpc=async(fn,body)=>{const r=await fetch(SB+fn,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw new Error(fn+' '+r.status+' '+await r.text());return r.json()};
const tok=()=>{const u=JSON.parse(localStorage.getItem('SmartMoving.CurrentUser')||'{}');return u.token||u.accessToken};
const sm=async p=>{const r=await fetch(API+p,{headers:{Authorization:'Bearer '+tok()}});if(!r.ok)return null;const t=await r.text();return t?JSON.parse(t):null};
async function copy(since){
  const ids=await rpc('crm_ingest_profit_ids',{k:window.__pk,since});
  const res={since,total:ids.length,saved:0,withExpenses:0,errors:0,started:new Date().toISOString()};window.__pfResult=res;
  let buf=[];
  const flush=async()=>{if(!buf.length)return;const r=await rpc('crm_ingest_profit',{k:window.__pk,rows:buf});res.saved+=r.saved||0;buf=[]};
  for(let i=0;i<ids.length;i+=6){
    await Promise.all(ids.slice(i,i+6).map(async x=>{try{
      const [t,e]=await Promise.all([sm('opportunities/'+x.id+'/profitability/totals'),sm('opportunities/'+x.id+'/expenses')]);
      if(!t){res.errors++;return}
      if(Array.isArray(e)&&e.length)res.withExpenses++;
      buf.push({id:x.id,q:x.q,t,e:Array.isArray(e)?e:[]});
    }catch(_){res.errors++}}));
    if(buf.length>=60)await flush();
  }
  await flush();res.done=true;return res;
}
const TZ={timeZone:'America/Los_Angeles'};
const today=()=>new Date().toLocaleDateString('en-CA',TZ);
const daysAgo=n=>new Date(Date.now()-n*864e5).toLocaleDateString('en-CA',TZ);
if(!window.__pfDaily){await copy(window.__pfSince||'2025-10-01');return}
if(window.__pfTimer)clearInterval(window.__pfTimer);
const run=async()=>{try{window.__pfDailyLast=await copy(daysAgo(7))}catch(e){window.__pfDailyLast={error:String(e&&e.message||e),at:new Date().toISOString()}}};
await run();
if(new Date().toLocaleTimeString('en-GB',Object.assign({hour:'2-digit',minute:'2-digit',hour12:false},TZ))>='23:30')window.__pfRanFor=today();
window.__pfTimer=setInterval(()=>{const hm=new Date().toLocaleTimeString('en-GB',Object.assign({hour:'2-digit',minute:'2-digit',hour12:false},TZ)),d=today();
  if(hm>='23:30'&&window.__pfRanFor!==d){window.__pfRanFor=d;run()}
},60000);
})();
