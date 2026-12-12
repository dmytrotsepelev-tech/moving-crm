/* Smart Moving -> CRM Sales tab copy (read only in Smart Moving): follow-ups, inbound lead raw body, user names.
   How to run: set window.__salesKey to the current CRM_INGEST_KEY_SALES key (sm_private_settings, short-lived),
   then paste this file into a signed-in Smart Moving tab. It only sends GET requests to Smart Moving and writes
   to the CRM through crm_ingest_sales. The Smart Moving token stays inside the page.
   Result: window.__salesResult. Optional: window.__salesOnly = ['opportunity id', ...] to copy just those jobs. */
(async()=>{
const SB='https://bkymlwbzrfsqdgpiyeed.supabase.co/rest/v1/rpc/',PK='sb_publishable_dHJPMSW3sfZMFoX1E7lhTA__Q2xmZji',K=window.__salesKey;
const sm=async p=>{const U=JSON.parse(localStorage.getItem('SmartMoving.CurrentUser'));const r=await fetch('https://smartmoving-prod-api2.azurewebsites.net/api/'+p,{headers:{Authorization:'Bearer '+U.token}});if(r.status===404||r.status===204)return null;if(!r.ok)throw new Error(r.status);const x=await r.text();return x?JSON.parse(x):null};
const rpc=async(fn,body)=>{const r=await fetch(SB+fn,{method:'POST',headers:{apikey:PK,'Content-Type':'application/json'},body:JSON.stringify(body)});const x=await r.text();if(!r.ok)throw new Error(fn+' '+r.status+' '+x.slice(0,120));return x?JSON.parse(x):null};
const Q=String.fromCharCode(63);
let list=await rpc('crm_ingest_sales_list',{k:K});
if(Array.isArray(window.__salesOnly))list=list.filter(r=>window.__salesOnly.includes(r.o));
const users={};
try{(await sm('settings/users')||[]).forEach(u=>{users[u.id]=u.displayName})}catch(e){}
Object.assign(users,{'cfffa9b3-c469-4720-abae-d18183cae250':'System User','d2f5c9bf-291a-4729-8e8e-b89b4181126a':'Customer','e22873de-a3ad-416c-abe9-3e6c5493038d':'API User'});
const keep=f=>({id:f.id,due:f.dueDateTime||f.dueDate,dt:f.dueTime,type:f.type,who:f.assignedToDisplayName,whoId:f.assignedToId,title:f.title,notes:f.notes,done:f.completed?1:0,doneAt:f.completedAtUtc,created:f.createdAtUtc,rule:f.automatedFollowUpRuleName});
let ok=0,bad=0,buf=[],first=true;
const flush=async()=>{if(!buf.length&&!first)return;await rpc('crm_ingest_sales',{k:K,rows:buf,users:first?users:null});first=false;buf=[]};
const one=async r=>{try{
  const [fu,raw]=await Promise.all([sm('followups/opportunities/'+r.o+Q+'excludeCompleted=false'),sm('opportunities/'+r.o+'/inbound-lead-raw-body').catch(()=>null)]);
  const rb=raw==null?null:(typeof raw==='string'?raw:(raw.requestBodyString||null));
  buf.push({o:r.o,q:r.q,fu:(Array.isArray(fu)?fu:[]).map(keep),raw:rb||null});ok++}catch(e){bad++}};
for(let i=0;i<list.length;i+=4){await Promise.all(list.slice(i,i+4).map(one));if(buf.length>=40)await flush()}
await flush();
window.__salesResult='ok '+ok+' jobs, '+bad+' failed, '+Object.keys(users).length+' users';
})().catch(e=>{window.__salesResult='FAILED '+e.message});
