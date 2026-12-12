/* Smart Moving per-job Profitability copy (read-only).
   Paste in a signed-in Smart Moving tab after setting window.__pk to the key in sm_private_settings 'CRM_INGEST_KEY_PROFIT'
   (valid 6 hours). It only GETs /opportunities/{id}/profitability/totals and /expenses (the same calls the Profitability
   tab makes) and saves them with RPC crm_ingest_profit into sm_profit_exp. It never presses Recalculate Expenses.
   The sign-in token never leaves the page. Result: window.__pfResult. */
(async()=>{
const API='https://smartmoving-prod-api2.azurewebsites.net/api/';
const SB='https://bkymlwbzrfsqdgpiyeed.supabase.co/rest/v1/rpc/',KEY='sb_publishable_dHJPMSW3sfZMFoX1E7lhTA__Q2xmZji';
const rpc=async(fn,body)=>{const r=await fetch(SB+fn,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw new Error(fn+' '+r.status+' '+await r.text());return r.json()};
const U=JSON.parse(localStorage.getItem('SmartMoving.CurrentUser'));
const sm=async p=>{const r=await fetch(API+p,{headers:{Authorization:'Bearer '+U.token}});if(!r.ok)return null;const t=await r.text();return t?JSON.parse(t):null};
const ids=await rpc('crm_ingest_profit_ids',{k:window.__pk,since:window.__pfSince||'2025-10-01'});
const res={total:ids.length,saved:0,withExpenses:0,errors:0};window.__pfResult=res;
let buf=[];
const flush=async()=>{if(!buf.length)return;const r=await rpc('crm_ingest_profit',{k:window.__pk,rows:buf});res.saved+=r.saved||0;buf=[]};
for(let i=0;i<ids.length;i+=6){
  await Promise.all(ids.slice(i,i+6).map(async x=>{try{
    const [t,e]=await Promise.all([sm('opportunities/'+x.id+'/profitability/totals'),sm('opportunities/'+x.id+'/expenses')]);
    if(Array.isArray(e)&&e.length)res.withExpenses++;
    buf.push({id:x.id,q:x.q,t,e:Array.isArray(e)?e:[]});
  }catch(_){res.errors++}}));
  if(buf.length>=60)await flush();
}
await flush();res.done=true;
})();
