/* Smart Moving Files & Photos and Storage estimate copy -> CRM (sm_reference kinds 'smj_files' and 'smj_storage',
   read by jobtabs.js via crm_jobtabs). Read-only in Smart Moving: GET opportunities/{id}/files and /storage only.
   Storage: a saved SM estimate (id set) is copied whole; an unsaved one keeps only SM's volume and weight (unsaved:true). The SM token stays in the SM window.
   How to run:
   1. In a CRM admin tab: paste crmSide's body and run it. It opens a Smart Moving window.
   2. In that Smart Moving window: paste smSide's body and run smSide("2026-10-01") (jobs with a service date from then on).
   Progress: window.__jt in the SM window. Only jobs with at least one file are saved; a job that already
   has a copy is saved again even when SM now shows none, so deletions in SM carry over. */

function crmSide(){
  window.addEventListener("message",async ev=>{
    if(ev.origin!=="https://app.smartmoving.com")return;const m=ev.data||{};
    try{
      if(m.t==="jt-ids"){const ids=await restCall("crm_smj_ids",{since:m.since},true);const have=await restCall("crm_smj_have",{kind:"smj_files"},true).catch(()=>[]);ev.source.postMessage({t:"jt-ids",ids,have},ev.origin)}
      if(m.t==="jt-save"){const n=await restCall("crm_smj_save",{kind:m.kind||"smj_files",items:m.items},true);ev.source.postMessage({t:"jt-saved",n,seq:m.seq},ev.origin)}
    }catch(e){ev.source.postMessage({t:"jt-err",seq:m.seq,err:String(e&&e.message||e)},ev.origin)}
  });
  window.open("https://app.smartmoving.com/home","smjt");
}

function smSide(since){
  const API="https://smartmoving-prod-api2.azurewebsites.net/api/";
  const tok=()=>{const u=JSON.parse(localStorage.getItem("SmartMoving.CurrentUser")||"{}");return u.accessToken||u.token};
  const get=async p=>{for(let a=0;a<3;a++){const r=await fetch(API+p,{headers:{Authorization:"Bearer "+tok()}});if(r.ok)return r.json();if(r.status===404)return null;await new Promise(s=>setTimeout(s,1500*(a+1)))}return null};
  const ask=(t,extra)=>new Promise(res=>{const h=ev=>{const d=ev.data||{};if((d.t===t||d.t==="jt-err")&&(extra==null||d.seq===extra.seq)){removeEventListener("message",h);res(d)}};addEventListener("message",h);window.opener.postMessage(Object.assign({t:t==="jt-saved"?"jt-save":t},extra||{}),"https://booking.elitefurnituremoving.com")});
  const LISTS=["documentFiles","customerFiles","inventoryFiles","preMoveFiles","descriptiveInventoryFiles","postMoveFiles","claimsFiles"];
  const map=f=>{const o={id:f.id,n:f.name,cat:f.category,mb:f.fileSizeInMb,ft:f.fileType,u:f.url,th:f.thumbnailUrl,at:f.createdAtUtc,by:f.uploadedBy,app:f.uploadedFromApplication};
    if(f.notes)o.note=f.notes;if(f.claimId)o.claim=f.claimId;if(f.opportunityInventoryItemId||f.descriptiveInventoryItemId)o.inv=f.opportunityInventoryItemId||f.descriptiveInventoryItemId;
    Object.keys(o).forEach(k=>o[k]==null&&delete o[k]);return o};
  window.__jt={done:0,total:0,saved:0,withFiles:0,err:null,running:true};
  (async()=>{
    const r=await ask("jt-ids",{since});if(r.t==="jt-err"){window.__jt.err=r.err;return}
    const ids=r.ids||[],have=new Set(r.have||[]);window.__jt.total=ids.length;let buf=[],sbuf=[],seq=0;
    for(let i=0;i<ids.length;i+=5){
      const part=await Promise.all(ids.slice(i,i+5).map(async id=>{const x=await get(`opportunities/${id}/files`).catch(()=>null);if(!x)return null;
        const files=LISTS.flatMap(k=>x[k]||[]).map(map);if(!files.length&&!have.has(id))return null;
        return {key:id,data:{photos:x.photosCount||0,docs:x.documentsCount||0,files,synced:new Date().toISOString()}}}));
      const st=await Promise.all(ids.slice(i,i+5).map(async id=>{const x=await get(`opportunities/${id}/storage`).catch(()=>null);if(!x)return null;
        return {key:id,data:x.id?Object.assign({},x,{synced:new Date().toISOString()}):{unsaved:true,volume:x.volume,weight:x.weight,synced:new Date().toISOString()}}}));
      st.forEach(p=>{if(p)sbuf.push(p)});
      if(sbuf.length>=25||(i+5>=ids.length&&sbuf.length)){const s=await ask("jt-saved",{items:sbuf,kind:"smj_storage",seq:++seq});if(s.t==="jt-err"){window.__jt.err=s.err;break}window.__jt.storage=(window.__jt.storage||0)+s.n;sbuf=[]}
      part.forEach(p=>{if(p){buf.push(p);if(p.data.files.length)window.__jt.withFiles++}});window.__jt.done=Math.min(ids.length,i+5);
      if(buf.length>=25||(i+5>=ids.length&&buf.length)){const s=await ask("jt-saved",{items:buf,seq:++seq});if(s.t==="jt-err"){window.__jt.err=s.err;break}window.__jt.saved+=s.n;buf=[]}
    }
    window.__jt.running=false;
  })();
}
