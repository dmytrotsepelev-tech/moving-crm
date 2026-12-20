/* Tahometer -> CRM time tracker import (read only towards Tahometer).
   How to run: open the Tahometer Activity page for one person (…/app/activity/dec-21?year=2026&project_id=79926&user_id=<tid>),
   paste this file into the page, then:  await ttWalk({k:"<tracker.tt_conf import_key>", fn:"https://<project>.supabase.co/functions/v1/tt-import",
   tid:<tid>, email:"<crm or tahometer email>", from:"2025-03-01"})
   It never calls Tahometer itself: it presses the page's own "previous day" arrow, lets Tahometer load each day the normal way,
   reads that day's answer (activity_info) and sends it to the CRM edge function tt-import, which copies the screenshots from
   Tahometer's S3 into the CRM's private storage. Progress: window.__imp. Stop: window.__imp.stop=true. */
(()=>{
const P=XMLHttpRequest.prototype;
if(!P.__ttHook){ P.__ttHook=1; const oo=P.open, so=P.send; window.__ttLast=null;
  P.open=function(m,u){this.__u=String(u);return oo.apply(this,arguments)};
  P.send=function(b){const x=this;x.addEventListener('load',()=>{ if(/activity\/activity_info/.test(x.__u||'')){ try{ window.__ttLast={req:JSON.parse(b),res:JSON.parse(x.responseText)} }catch(e){} } });return so.apply(this,arguments)}; }
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function recsOf(res, tid){
  const out=[]; let other=0;
  for(const blk of (res.activity||[])) for(const h of Object.keys(blk)) for(const el of blk[h]) for(const k of Object.keys(el)){
    const s=el[k]; if(!s||s.type!=='activity'||!s.activity) continue; const a=s.activity;
    if(a.is_deleted) continue; if(+a.user_id!==+tid){other++;continue;}
    out.push({id:a.id, at:a.activity_at, screen_at:a.screen_at, mins:a.tracked_minutes, title:a.window_title||'', mc:a.monitor_count||1,
      img:s.image||'', k:[1,2,3,4,5,6,7,8,9,10].map(i=>a['k'+i]||0), m:[1,2,3,4,5,6,7,8,9,10].map(i=>a['m'+i]||0)});
  }
  return {out, other, offline:(res.offline||[]).length, comments:(res.comments||[]).length};
}
async function prevDay(cur){
  const want=new Date(cur+'T12:00:00Z'); want.setUTCDate(want.getUTCDate()-1); const w=want.toISOString().slice(0,10);
  for(let attempt=0;attempt<4;attempt++){
    window.__ttLast=null; const b=document.querySelector('[class*="ActivityFilters_left_button"]'); if(!b) throw new Error('no arrow');
    if(attempt===0) b.click();
    for(let i=0;i<80;i++){ await sleep(200); const L=window.__ttLast; if(L&&L.req.date===w) return {day:w,res:L.res}; if(L&&L.req.date<w) return {day:L.req.date,res:L.res}; }
    // nothing came: read the date the page shows and try once more from there
    const shown=(document.querySelector('input')||{}).value||''; if(attempt<3) { b.click(); }
  }
  throw new Error('no answer after '+cur);
}
window.ttWalk=async function(o){
  const st=window.__imp=window.__imp&&window.__imp.keep?window.__imp:{days:0,seen:0,slots:0,shots:0,saved:0,err:[],other:0,offline:0,comments:0,perUser:{},stop:false};
  st.running=true; st.stop=false; st.cur='';
  const pu=st.perUser[o.tid]=st.perUser[o.tid]||{email:o.email,days:0,slots:0,shots:0,first:null,last:null};
  const send=async(body)=>{ for(let t=0;t<4;t++){ try{ const r=await fetch(o.fn,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({k:o.k,...body})}); const j=await r.json(); if(j.ok) return j; throw new Error(j.error||r.status);}catch(e){ if(t===3) throw e; await sleep(4000);} } };
  const inflight=new Set(); let day=o.start||new Date(Date.now()+86400000).toISOString().slice(0,10);
  while(!st.stop){
    let got; try{ got=await prevDay(day); }catch(e){ st.err.push(o.tid+' '+day+' '+e.message); break; }
    day=got.day; st.cur=o.tid+' '+day; if(day<o.from) break; st.seen++;
    const r=recsOf(got.res,o.tid); st.other+=r.other; st.offline+=r.offline; st.comments+=r.comments;
    if(!r.out.length) continue;
    if(!pu.last)pu.last=day; pu.first=day;
    while(inflight.size>=3) await Promise.race(inflight);
    const d=day, p=send({kind:'day',tid:o.tid,email:o.email,day:d,recs:r.out}).then(j=>{st.days++;pu.days++;st.slots+=j.slots;pu.slots+=j.slots;st.shots+=j.shots;st.saved+=j.saved;pu.shots+=j.saved; if(j.fails&&j.fails.length)st.err.push(d+' '+j.fails[0]);})
      .catch(e=>st.err.push(o.tid+' '+d+' '+e.message)).finally(()=>inflight.delete(p));
    inflight.add(p);
  }
  await Promise.all(inflight); st.running=false; return pu;
};
})();
