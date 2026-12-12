/* Smart Moving profitability copy -> CRM (read-only in Smart Moving: GET calls only).
   How to run: in a CRM admin tab, run the "CRM side" block below; it opens a Smart Moving window.
   In that Smart Moving window run the "SM side" block. It asks the CRM tab for the job list
   (crm_smj_profit_ids: booked/completed/closed jobs since Jan 1 2026), reads each job's
   Profitability (expenses + totals) and Accounting (jobs + totals), and sends them back in batches.
   The CRM tab saves them with crm_smj_profit_save:
     - sm_reference kind 'smj_profit' (key = SM opportunity id): SM's Profitability tab as it is.
     - sm_opp_extra.acc / .exp only where they are still empty (never overwrites the hourly copy),
       in the same shape profit.js already reads (P.smx.acc, P.smx.exp).
   The SM token stays in the SM window and is never printed or saved. */

/* ---------- CRM side ---------- */
function crmSide(){
  window.__pf={saved:0,err:null};
  window.addEventListener("message",async ev=>{
    if(ev.origin!=="https://app.smartmoving.com")return;const m=ev.data||{};
    try{
      if(m.t==="pf-ids"){const ids=await restCall("crm_smj_profit_ids",{},true);ev.source.postMessage({t:"pf-ids",ids},ev.origin)}
      if(m.t==="pf-save"){const n=await restCall("crm_smj_profit_save",{items:m.items},true);window.__pf.saved+=n;ev.source.postMessage({t:"pf-saved",n,seq:m.seq},ev.origin)}
    }catch(e){window.__pf.err=String(e&&e.message||e);ev.source.postMessage({t:"pf-err",seq:m.seq,err:window.__pf.err},ev.origin)}
  });
  window.__pfwin=window.open("https://app.smartmoving.com/home","smpf");
}

/* ---------- SM side ---------- */
function smSide(){
  const API="https://smartmoving-prod-api2.azurewebsites.net/api/";
  const tok=()=>{const u=JSON.parse(localStorage.getItem("SmartMoving.CurrentUser")||"{}");return u.accessToken||u.token};
  const get=async p=>{for(let a=0;a<3;a++){const r=await fetch(API+p,{headers:{Authorization:"Bearer "+tok()}});if(r.ok)return r.json();if(r.status===404)return null;await new Promise(s=>setTimeout(s,1500*(a+1)))}return null};
  const N=v=>{const n=parseFloat(v);return isFinite(n)?n:0};
  const ask=(t,extra)=>new Promise(res=>{const h=ev=>{if(ev.data&&(ev.data.t===t||ev.data.t==="pf-err")&&(extra==null||ev.data.seq===extra.seq)){removeEventListener("message",h);res(ev.data)}};addEventListener("message",h);window.opener.postMessage(Object.assign({t},extra||{}),"https://booking.elitefurnituremoving.com")});
  async function one(id,quote){
    const [ex,pt,aj,at]=await Promise.all([get(`opportunities/${id}/expenses`),get(`opportunities/${id}/profitability/totals`),get(`opportunities/${id}/accounting/jobs`),get(`opportunities/${id}/accounting/totals`)]);
    const expenses=(ex||[]).map(x=>({cat:x.category,desc:x.description,job:x.jobNumber,type:x.serviceType,total:N(x.total),auto:!!x.isAutomatedExpense,claim:x.claimNumber||null}));
    const profit={quote,revenue:pt?N(pt.revenue):null,expenses:pt?N(pt.expenses):null,profit:pt?N(pt.profit):null,pct:pt?N(pt.profitPercentage):null,lines:expenses,synced:new Date().toISOString()};
    const item={id,quote,profit};
    if(aj&&at){
      const tips=at.totalTips;
      item.acc={src:"sm-profit-sync",jobs:aj.map(j=>({id:j.id,number:j.jobNumber,date:j.jobDate,type:j.type,
        est:{c:j.estimatedNumberOfCrew,t:j.estimatedNumberOfTrucks},disp:{c:j.dispatchedNumberOfCrew,t:j.dispatchedNumberOfTrucks},act:{c:j.actualNumberOfCrew,t:j.actualNumberOfTrucks},
        tip:N(j.tipAmount),crewWages:N(j.totalCrewMemberWages),salesWages:N(j.totalSalesPeopleWages),crewOut:!!j.areCrewWagesOutOfDate,salesOut:!!j.areSalesWagesOutOfDate,
        estTotal:N(j.totalEstimatedCost),estSubtotal:N(j.estimatedSubtotal),estTax:N(j.estimatedTaxAmount),finalized:!!j.isFinalized,billed:!!j.isBilled,inProgress:!!j.isInProgress,
        completedAt:j.completedAtUtc,closedAt:j.closedAtUtc,crew:(j.crewMembers||[]).map(c=>({role:c.roleName,wages:N(c.totalWages)})),sales:(j.salesPeople||[]).map(c=>({role:c.roleName,wages:N(c.totalWages)})),trucks:(j.trucks||[]).map(t=>t.name)})),
        totals:{estSubtotal:N(at.estimatedSubtotal),actSubtotal:at.actualSubtotal,estLessDisc:N(at.estimatedSubtotalLessDiscounts),actLessDisc:at.actualSubtotalLessDiscounts,
          estTax:N(at.estimatedSalesTax),actTax:N(at.actualSalesTax),taxRate:N(at.taxRate),ccFees:N(at.totalCreditCardFees),tips:tips,estGrand:N(at.estimatedGrandTotal),actGrand:at.actualGrandTotal,
          discounts:at.discounts||[],nte:N(at.notToExceed&&at.notToExceed.actualValue),allFinalized:!!at.allJobsFinalized,payments:N(at.totalPayments),balance:N(at.balanceDue)}};
    }
    if(ex){
      const comp=expenses.filter(x=>/payroll|commission/i.test(x.cat||"")).map(x=>({cat:x.cat,job:x.job,auto:x.auto,role:/commission/i.test(x.cat)?"Salesperson":"Crew",total:x.total}));
      const other=expenses.filter(x=>!/payroll|commission|credit card/i.test(x.cat||"")).map(x=>({job:x.job,auto:x.auto,desc:x.desc,name:x.cat,total:x.total}));
      item.exp={src:"sm-profit-sync",comp,disc:[],other,fees:expenses.filter(x=>/credit card/i.test(x.cat||"")).map(x=>({desc:x.desc,total:x.total})),
        totals:pt?{net:N(pt.profit),pct:N(pt.profitPercentage),cost:N(pt.expenses),revenue:N(pt.revenue)}:null};
    }
    return item;
  }
  window.__pf={done:0,total:0,saved:0,err:null,running:true};
  (async()=>{
    const r=await ask("pf-ids");if(r.t==="pf-err"){window.__pf.err=r.err;return}
    const ids=r.ids;window.__pf.total=ids.length;let buf=[],seq=0;
    for(let i=0;i<ids.length;i+=4){
      const part=await Promise.all(ids.slice(i,i+4).map(([id,q])=>one(id,q).catch(()=>null)));
      part.forEach(x=>x&&buf.push(x));window.__pf.done=Math.min(ids.length,i+4);
      if(buf.length>=40||i+4>=ids.length){const s=await ask("pf-saved",{t:"pf-save",items:buf,seq:++seq});if(s.t==="pf-err"){window.__pf.err=s.err;break}window.__pf.saved+=s.n;buf=[]}
    }
    window.__pf.running=false;
  })();
}
