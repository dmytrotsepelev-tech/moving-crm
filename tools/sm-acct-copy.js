/* SmartMoving Accounting -> CRM archive (read-only in SmartMoving: GET calls only).
   Run in a signed-in app.smartmoving.com tab:  smAcctCopy({key:"<CRM_INGEST_KEY_ACCT>", parts:["crew","balances","jobs","oppacct","payroll"]})
   Saves through RPC crm_ingest_smacct into sm_acct_jobs, sm_acct_opp, sm_acct_balances, sm_payroll_periods,
   sm_payroll_dept, sm_payroll_emp, sm_crew_members. Progress in window.__ac. The SM token never leaves the page.
   Options: since:"YYYY-MM-DD" (oppacct/payroll only for jobs/periods on or after that date, for the nightly refresh). */
async function smAcctCopy(o){
  const SB="https://bkymlwbzrfsqdgpiyeed.supabase.co/rest/v1/rpc/crm_ingest_smacct";
  const ANON="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJreW1sd2J6cmZzcWRncGl5ZWVkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE5NTA4OTYsImV4cCI6MjEwNzUyNjg5Nn0.KIPHIcp8aSldhY6Lf6bXU4Obq6IJRnQc24X-texq22o";
  const API="https://smartmoving-prod-api2.azurewebsites.net/api/";
  const tok=()=>JSON.parse(localStorage.getItem("SmartMoving.CurrentUser")||"{}").token;
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const get=async p=>{for(let a=0;a<4;a++){const r=await fetch(API+p,{headers:{Authorization:"Bearer "+tok()}});if(r.ok){const t=await r.text();return t?JSON.parse(t):null}if(r.status===404)return null;await sleep(1500*(a+1))}throw new Error("SM GET failed "+p.split("?")[0])};
  const put=async(kind,items)=>{if(!items.length)return 0;for(let a=0;a<4;a++){const r=await fetch(SB,{method:"POST",headers:{apikey:ANON,Authorization:"Bearer "+ANON,"Content-Type":"application/json"},body:JSON.stringify({k:o.key,kind,items})});if(r.ok){const j=await r.json();return j.saved||0}if(r.status<500&&r.status!==429)throw new Error("CRM save "+kind+" "+r.status+" "+(await r.text()).slice(0,200));await sleep(2000*(a+1))}throw new Error("CRM save failed "+kind)};
  const pages=async(path,size=100)=>{const out=[];for(let p=1;;p++){const r=await get(path+(path.includes("?")?"&":"?")+"page="+p+"&pageSize="+size);const a=(r&&r.pageResults)||[];out.push(...a);if(!r||r.lastPage||!a.length)break}return out};
  const pool=async(list,n,fn)=>{let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<list.length){const x=list[i++];try{await fn(x)}catch(e){S.errors.push(String(e.message||e).slice(0,160))}}}))};
  const scrub=x=>Object.fromEntries(Object.entries(x).filter(([k])=>!/license|licence|birth|dob|ssn|social|street|city|state|zip|tax|passport|background|physical|password|mfa|twofactor/i.test(k)));
  const S=window.__ac={step:"",done:{},errors:[],running:true,started:new Date().toISOString()};
  const parts=o.parts||["crew","balances","jobs","oppacct","payroll"],since=o.since||"";
  const d8=v=>{const s=String(v||"");return s.length===8?s.slice(0,4)+"-"+s.slice(4,6)+"-"+s.slice(6):s.slice(0,10)};
  try{
    if(parts.includes("crew")){S.step="crew";const c=await get("settings/users/crew");S.done.crew=await put("crew",(c||[]).map(scrub))}
    if(parts.includes("balances")){S.step="balances";const t0=new Date().toISOString();const b=await pages("accounting/opportunity-account-balances/search?query=");let n=0;for(let i=0;i<b.length;i+=200)n+=await put("balances",b.slice(i,i+200));if(b.length)await put("balances_reset",{before:t0});S.done.balances=n}
    let jobs=[];
    if(parts.includes("jobs")||parts.includes("oppacct")){S.step="jobs";jobs=await pages("accounting/jobs/search?criteria[0].parameter=Status&criteria[0].comparisonType=Equal&criteria[0].value=AllBooked");
      if(parts.includes("jobs")){let n=0;for(let i=0;i<jobs.length;i+=200)n+=await put("jobs",jobs.slice(i,i+200));S.done.jobs=n}}
    if(parts.includes("oppacct")){S.step="oppacct";const m=new Map();jobs.filter(j=>!since||d8(j.jobDate)>=since).forEach(j=>m.set(j.opportunityId,j.quoteNumber));
      const ids=[...m.entries()];S.oppTotal=ids.length;S.done.oppacct=0;let buf=[];
      const flush=async()=>{const b=buf;buf=[];S.done.oppacct+=await put("oppacct",b)};
      await pool(ids,4,async([id,q])=>{const [jb,tt]=await Promise.all([get(`opportunities/${id}/accounting/jobs`),get(`opportunities/${id}/accounting/totals`)]);buf.push({id,q,jobs:jb||[],totals:tt});if(buf.length>=25)await flush()});
      await flush()}
    if(parts.includes("payroll")){S.step="payroll";const per=(await pages("payroll-periods?year=&activeOnly=false&closedOnly=false")).filter(p=>!since||d8(p.endDate)>=since);
      S.perTotal=per.length;S.done.periods=0;S.done.dept=0;S.done.emp=0;
      for(const p of per){const [st,ds]=await Promise.all([get(`payroll-periods/${p.id}/stats`),get(`payroll-periods/${p.id}/department-summaries`)]);
        await put("periods",[{row:p,stats:st,depts:ds}]);S.done.periods++;
        const emps=new Map();
        for(const d of (ds||[]).filter(d=>d.hasData)){const [dst,dd]=await Promise.all([get(`payroll-periods/${p.id}/departments/${encodeURIComponent(d.department)}/stats`),get(`payroll-periods/${p.id}/departments/${encodeURIComponent(d.department)}/details`)]);
          S.done.dept+=await put("dept",[{period:p.id,dept:d.department,stats:dst,rows:dd||[]}]);(dd||[]).forEach(e=>emps.set(e.employeeId,e.employeeDisplayName))}
        const eb=[];await pool([...emps.entries()],4,async([eid,name])=>{const [es,ed]=await Promise.all([get(`employees/${eid}/stats?payrollPeriodId=${p.id}`),get(`employees/${eid}/details?payrollPeriodId=${p.id}`)]);eb.push({period:p.id,emp:eid,name,stats:es,rows:ed||[]})});
        for(let i=0;i<eb.length;i+=20)S.done.emp+=await put("emp",eb.slice(i,i+20));
      }}
  }catch(e){S.errors.push(String(e.message||e).slice(0,200))}
  S.step="done";S.running=false;S.ended=new Date().toISOString();return S;
}
