/* Smart Moving -> CRM dispatch copy (read only in Smart Moving).
   How to run: in the CRM tab (signed in as an admin) add a message listener that calls
   restCall('crm_sm_dispatch_save',{kind,key,data},true) for messages from https://app.smartmoving.com
   with t:'smd', then open a Smart Moving tab from the CRM tab (window.open, needs a click) and paste this
   file into that Smart Moving tab. It only reads Smart Moving (GET + the POST "read" endpoints the
   dispatch screens use) and posts the results to the CRM tab. The token stays inside the page.
   Hourly mode: set window.__smdEvery=60 (minutes) before pasting; the copy then repeats while this tab and the
   CRM tab that opened it stay open. The CRM's Dispatch ⋮ menu has the on/off switch (off by default); with it on,
   the CRM tab answers these messages by itself. Stop with window.__smdStop=true. */
const __smdRun=()=>(async()=>{
const BR='c09ef318-e19e-4612-bff4-ae240124da90',B={branchIds:[BR]},CRM='https://booking.elitefurnituremoving.com';
const sm=async(m,p,b)=>{const U=JSON.parse(localStorage.getItem('SmartMoving.CurrentUser'));const r=await fetch('https://smartmoving-prod-api2.azurewebsites.net/api'+p,{method:m,headers:{'Authorization':'Bearer '+U.token,'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined});if(!r.ok)throw new Error(r.status+' '+p.split('?')[0]);const x=await r.text();return x?JSON.parse(x):null};
const acks={};window.addEventListener('message',e=>{if(e.origin===CRM&&e.data&&e.data.t==='smd_ack')acks[e.data.key]=e.data});
const post=async(kind,key,data)=>{window.opener.postMessage({t:'smd',kind,key,data},CRM);for(let i=0;i<40&&!acks[key];i++)await new Promise(r=>setTimeout(r,250));const a=acks[key];delete acks[key];if(!a||!a.ok)throw new Error('save '+key+': '+(a?a.err:'no answer'))};
const ymd=d=>d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0');
const people={},trucksAll={};
const phOf=o=>{for(const k in (o||{}))if(/phone|mobile/i.test(k)&&typeof o[k]==="string"&&o[k])return o[k];return ""};
const ad=a=>a&&a.address?[a.address.city,a.address.state,a.address.zip,a.isOrigin?1:a.isDestination?2:0,a.propertyTypeName||'',a.address.street||'']:null;
const day=async k=>{const p=k.slice(0,4)+'/'+k.slice(4,6)+'/'+k.slice(6,8);
 const [jobs,slots,trucks,crew,ev,multi,sum,cc,jc,notes]=await Promise.all([sm('POST','/dispatch/jobs/'+p,B),sm('POST','/dispatch/slots/'+p,B),sm('POST','/trucks/availability/'+p,B),sm('POST','/crew-members/availability/'+p,B),sm('POST','/dispatch/crew-event/'+p,B),sm('POST','/dispatch/multi-day-jobs/'+p,B),sm('POST','/dispatch/summary/'+p,B).catch(()=>null),sm('GET','/dispatch/'+p+'/crew-confirmations').catch(()=>[]),sm('GET','/dispatch/'+p+'/job-confirmations').catch(()=>[]),sm('GET','/dispatch/notes/'+p+'/count').catch(()=>0)]);
 crew.forEach(c=>{people[c.id]={n:c.displayName,ty:c.crewType,role:c.roleId,skills:c.crewSkillIds,term:c.isTerminated,ph:phOf(c)}});
 trucks.forEach(t=>{trucksAll[t.id]={n:t.name,cap:t.capacity,len:t.length,att:(t.attributes||[]).map(a=>a.name||a)}});
 slots.forEach(s=>{(s.crewMembers||[]).forEach(c=>{if(!people[c.id])people[c.id]={n:c.displayName,ty:c.crewType,role:c.roleId}})});
 return {d:k,notes,
  jobs:jobs.map(j=>({id:j.id,o:j.opportunityId,n:j.jobNumber,ms:j.moveSizeName,src:j.referralSource,w:j.arrivalWindow&&[j.arrivalWindow.description,j.arrivalWindow.startTime,j.arrivalWindow.endTime],v:j.volume,wt:j.weight,h:j.totalEstimatedTime,t:j.jobTypeName||j.type,c:j.customer&&j.customer.name,cid:j.customer&&j.customer.id,nc:j.numberOfCrew,nt:j.numberOfTrucks,dn:j.dispatchNotes,slot:j.dispatchSlotId,sn:j.dispatchSlotName,st:j.startTimeUtc,et:j.endTimeUtc,pub:j.isPublished,hold:j.isDispatchHeld,stops:(j.stops||[]).map(ad),conf:j.lastConfirmedAtUtc,os:j.opportunityStatus,ot:j.opportunityType,ld:j.isLongDistance,ca:j.calculatedArrivalTime,cu:j.customArrivalTime,act:j.mostRecentCrewActivity,cm:j.jobCrewMembers,tr:j.jobTruckUsages,done:j.completedAtUtc,closed:j.closedAtUtc,col:j.colorOverride,drop:j.dropOffDate,ah:j.totalActualTime,hc:j.additionalHandicapNames})),
  slots:slots.map(s=>({id:s.id,n:s.name,no:s.slotNumber,tr:(s.trucks||[]).map(t=>t.id),cm:(s.crewMembers||[]).map(c=>c.id)})),
  trucks:trucks.map(t=>[t.id,t.isAvailable?1:0,t.scheduledMinutes||0,t.isOutOfService?1:0,t.isOnMultiDay?1:0]),
  crew:crew.filter(c=>!c.isTerminated&&(c.isAvailable||c.scheduledMinutes)).map(c=>[c.id,c.isAvailable?1:0,c.scheduledMinutes||0,c.isOnMultiDay?1:0]),
  ev,multi,sum,
  cc:(cc||[]).map(x=>({id:x.crewMemberId,n:x.crewMemberName,first:x.firstArrivalWindow,cnt:x.numberOfJobsAndCrewEvents,as:x.slotNames,ok:x.isConfirmed,ph:phOf(x)})),
  jc:(jc||[]).map(x=>({id:x.id,n:x.jobNumber,t:x.type,os:x.opportunityStatus,conf:x.lastConfirmedAtUtc,sent:x.customerConfirmationSentAtUtc,cost:x.totalEstimatedCost,h:x.totalEstimatedTime,nt:x.numberOfTrucks,nc:x.numberOfCrew,v:x.volume,wt:x.weight,src:x.referralSource,sn:x.dispatchSlotName,c:x.customer&&x.customer.name,cid:x.customer&&x.customer.id,stops:(x.stops||[]).map(a=>a&&a.address?[a.address.city,a.address.zip]:null)}))}};
const from=new Date(window.__smdFrom||Date.now()-14*864e5),to=new Date(window.__smdTo||Date.now()+75*864e5),log=[];
for(let d=new Date(from);d<=to;d.setDate(d.getDate()+1)){const k=ymd(d);try{await post('smd_day',k,await day(k));log.push(k)}catch(e){log.push(k+' ERR '+e.message)}}
const s1=ymd(from),s2=ymd(to);
const [summary,capacity]=await Promise.all([sm('POST','/dispatch/summary?startDate='+s1+'&endDate='+s2,B),sm('POST','/resource/capacity/summary',{branchIds:[BR],startDate:+s1,endDate:+s2,opportunityTypes:[],isLongDistance:false,serviceTypes:[]})]);
await post('smd_range','all',{from:s1,to:s2,summary,capacity});
const g=p=>sm('GET',p).catch(()=>null);
const [roles,skills,common,dset,windows,branches,strategies]=await Promise.all([g('/select-lists/all-crew-roles'),g('/select-lists/crew-skills'),g('/settings/dispatch/common'),g('/companies/current/dispatch-settings'),g('/settings/arrival-windows'),g('/select-lists/branches'),g('/dispatch/smart-dispatch/strategies')]);
await post('smd_static','all',{people,trucks:trucksAll,roles,skills,common,dset,windows,branches,strategies});
const [trips,tripOpps]=await Promise.all([g('/dispatch/trips?branchId='+BR),g('/dispatch/trips/opportunities?page=1&pageSize=100&searchQuery=&branchId='+BR)]);
await post('smd_trips','all',{trips,opps:tripOpps});
window.__smdResult=log.filter(x=>/ERR/.test(x)).join('; ')||('ok '+log.length+' days');
})().catch(e=>{window.__smdResult='FAILED '+e.message});
(async()=>{do{await __smdRun();window.__smdLast=new Date().toISOString();if(!window.__smdEvery||window.__smdStop)break;await new Promise(r=>setTimeout(r,window.__smdEvery*60000))}while(!window.__smdStop&&window.opener)})();
