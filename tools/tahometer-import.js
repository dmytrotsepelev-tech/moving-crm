/* Tahometer -> CRM time tracker import (read only towards Tahometer).
   How to run: open Tahometer's Activity page for one person on the day AFTER the newest day to copy
   (…/app/activity/dec-21?year=2026&project_id=79926&user_id=<tid>), paste this file into the page's console, then
     ttWalk({k:"<tracker.tt_conf import_key>", fn:"https://<project>.supabase.co/functions/v1/tt-import",
             tid:<tid>, email:"<crm or tahometer email>", start:"2026-12-21", from:"2025-03-01", par:10})
   It never calls Tahometer itself: it presses the page's own "previous day" arrow, lets Tahometer load each day the normal way,
   reads that day's answer (activity_info) and sends it to the CRM edge function tt-import, which copies the screenshots from
   Tahometer's S3 into the CRM's private storage. Progress: window.__imp. Stop: window.__imp.stop=true. Keep the tab in front. */
(()=>{
const P=XMLHttpRequest.prototype;
if(!P.__ttHook){ P.__ttHook=1; const oo=P.open, so=P.send;
  P.open=function(m,u){this.__u=String(u);return oo.apply(this,arguments)};
  P.send=function(b){const x=this;x.addEventListener('load',()=>{ if(/activity\/activity_info/.test(x.__u||'')){ try{ const L={req:JSON.parse(b),res:JSON.parse(x.responseText)}; window.__ttLast=L; if(window.__ttNotify) window.__ttNotify(L); }catch(e){} } });return so.apply(this,arguments)}; }
window.__ttRecs=function(res, tid){
  const out=[]; let other=0;
  for(const blk of (res.activity||[])) for(const h of Object.keys(blk)) for(const el of blk[h]) for(const k of Object.keys(el)){
    const s=el[k]; if(!s||(s.type!=='activity'&&s.type!=='no_screen')||!s.activity) continue; const a=s.activity; // no_screen = time tracked without a picture
    if(a.is_deleted) continue; if(+a.user_id!==+tid){other++;continue;}
    out.push({id:a.id, at:a.activity_at, screen_at:a.screen_at, mins:a.tracked_minutes, title:a.window_title||'', mc:a.monitor_count||1,
      img:s.type==='activity'?(s.image||''):'', k:[1,2,3,4,5,6,7,8,9,10].map(i=>a['k'+i]||0), m:[1,2,3,4,5,6,7,8,9,10].map(i=>a['m'+i]||0)});
  }
  return {out, other, off:(res.offline||[]).map(o=>({id:o.id,start_at:o.start_at,duration:o.duration,description:o.description})), offline:(res.offline||[]).length, comments:(res.comments||[]).length};
};
window.__ttPrev=function(curDay){
  // one click on the page's own "previous day" arrow, then wait for that day's answer (no second click, so no day is skipped;
  // if Tahometer still jumps, the skipped range is kept in __imp.gaps)
  const want=new Date(curDay+'T12:00:00Z'); want.setUTCDate(want.getUTCDate()-1); const w=want.toISOString().slice(0,10);
  return new Promise((res,rej)=>{
    const b=()=>document.querySelector('[class*="ActivityFilters_left_button"]'); let t2=null;
    const fn=(L)=>{ if(L.req.date<=w){ window.__ttNotify=null; clearTimeout(t2);
        if(L.req.date<w){ const st=window.__imp; st.gaps=st.gaps||[]; st.gaps.push(L.req.date+'..'+w); }
        res({day:L.req.date,res:L.res}); } };
    window.__ttNotify=fn;
    setTimeout(()=>{ if(!b()) return rej(new Error('no arrow')); b().click(); t2=setTimeout(()=>{ if(window.__ttNotify===fn){ window.__ttNotify=null; rej(new Error('no answer after '+curDay)); } }, 60000); }, 500);
  });
};
window.ttWalk=async function(o){
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const st=window.__imp=window.__imp||{days:0,seen:0,slots:0,shots:0,saved:0,err:[],other:0,offline:0,comments:0,perUser:{}};
  st.running=true; st.stop=false; st.cur='';
  const pu=st.perUser[o.tid]=st.perUser[o.tid]||{email:o.email,days:0,slots:0,shots:0,first:null,last:null};
  const send=async(body)=>{ for(let t=0;t<4;t++){ try{ const r=await fetch(o.fn,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({k:o.k,...body})}); const j=await r.json(); if(j.ok) return j; throw new Error(j.error||r.status);}catch(e){ if(t===3) throw e; await sleep(4000);} } };
  const inflight=new Set(); let day=o.start;
  while(!st.stop){
    let got; try{ got=await window.__ttPrev(day); }catch(e){ st.err.push(o.tid+' '+day+' '+e.message); break; }
    day=got.day; st.cur=o.tid+' '+day; if(day<o.from) break; st.seen++;
    const r=window.__ttRecs(got.res,o.tid); st.other+=r.other; st.offline+=r.offline; st.comments+=r.comments;
    if(!r.out.length&&!r.off.length) continue;
    if(!pu.last)pu.last=day; pu.first=day;
    while(inflight.size>=(o.par||3)) await Promise.race(inflight);
    const d=day, p=send({kind:'day',tid:o.tid,email:o.email,day:d,recs:r.out,offline:r.off}).then(j=>{st.days++;pu.days++;st.slots+=j.slots;pu.slots+=j.slots;st.shots+=j.shots;st.saved+=j.saved;pu.shots+=j.saved; if(j.fails&&j.fails.length)st.err.push(d+' '+j.fails[0]);})
      .catch(e=>st.err.push(o.tid+' '+d+' '+e.message)).finally(()=>inflight.delete(p));
    inflight.add(p);
  }
  await Promise.all(inflight); st.running=false; pu.done=new Date().toISOString(); return pu;
};
})();
