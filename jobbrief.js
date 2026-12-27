/* The story so far (Dec 26, 2026), like the record summary of HubSpot, Close and Salesforce, but made with plain rules: no AI, nothing leaves the CRM.
   A card on the Sales tab of a lead, an open quote or a booked job, and in the Preview: when the lead came in, how many calls and talks, who has to answer, the price and whether the customer
   opened the estimate email, the next follow-up and the last note. For the person who picks up a job of somebody else. It only reads what the job already has. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof esc!=="function")return;
const E=s=>esc(s==null?"":String(s)),num=x=>+x||0;
const plain=s=>String(s||"").replace(/<(style|script)[\s\S]*?<\/\1>/gi," ").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
const cut=(s,n)=>{s=plain(s);return s.length>n?s.slice(0,n).replace(/\s+\S*$/,"")+"…":s};
const pday=t=>{if(/^\d{4}-\d\d-\d\d$/.test(String(t||"")))return t;const d=new Date(t);return isNaN(d)?"":d.toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"})};
const gap=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5);
/* "today", "yesterday", "on Dec 20" */
const on=(t,today)=>{const d=/^\d{4}-\d\d-\d\d$/.test(t)?t:pday(t);if(!d)return "";const n=gap(d,today);return n===0?"today":n===1?"yesterday":n===-1?"tomorrow":"on "+sdate(d)};
const times=n=>n===1?"once":n===2?"twice":n+" times";
const STOP=/^[^a-z]*(stop|stop ?all|unsubscribe|opt ?out|stop texting( me)?)[^a-z]*$/i;
/* B: the job as crm_api opp returns it. Returns [{t: text, w: true when somebody has to do something}] */
function lines(B){const o=B.opp,today=BOOT.today,L=[],add=(t,w)=>L.push({t,w:!!w,c:/call|text|signed|opened|arrive/i.test(t)&&!/follow-up|^Last note/i.test(t)}),open=/^(lead|opportunity)$/.test(o.status);
  const since=String(o.created_at||""),n0=since?gap(pday(since),today):null;
  if(since)add(`Came in ${on(since,today)}${o.source?" from "+o.source:""}${n0>1?`, ${n0} days ago`:""}.`);
  /* the same person's other jobs (same Smart Moving customer, phone or email). In 12 months 42 of 59 leads from past customers booked, 14% of the others */
  const was=(B.related||[]).filter(r=>r&&r.service_date),mv=was.filter(r=>/^(completed|closed)$/.test(r.status)).sort((a,b)=>String(b.service_date).localeCompare(String(a.service_date))),up=was.filter(r=>r.status==="booked"&&String(r.service_date).slice(0,10)>=today);
  if(mv.length){const m=mv[0],t=num(m.actual_total)||num(m.est_total);L.push({t:`Moved with us ${mv.length===1?"before":times(mv.length)+" before"}, ${mv.length===1?"":"last "}on ${sdate(m.service_date)}${m.origin_city&&m.dest_city?` from ${m.origin_city} to ${m.dest_city}`:""}${t>0?`, ${money(t)}`:""} (#${m.quote_number}).`,g:true,c:true})}
  if(up.length)L.push({t:`Also has a booked move on ${sdate(up[0].service_date)} (#${up[0].quote_number}).`,g:true,c:true});
  /* calls: RingCentral keeps the length of each call. The same phone number can have older moves, so only what came after this lead counts */
  const from=since?new Date(Date.parse(since)-36e5).toISOString():"",ev=(B.comms||[]).filter(c=>c.at&&Date.parse(c.at)>=Date.parse(from||0)).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  const calls=ev.filter(c=>c.channel==="call"),out=calls.filter(c=>/^out/i.test(c.direction||"")),talks=calls.filter(c=>num(c.dur)>=60&&!/voice|missed|no answer|busy/i.test(c.result||""));
  if(calls.length){const l=talks[0];add((out.length?`We called ${times(out.length)}`:"The customer called us")+(l?` and there ${talks.length===1?"was one talk":`were ${talks.length} talks`}. The last one was ${on(l.at,today)}, ${Math.round(l.dur/60)} min${l.rep?" with "+l.rep:""}.`:", but there was no talk longer than a minute yet."),!l&&open)}
  else if(open)add("No calls with this customer yet.",true);
  /* who has to answer: the newest text either way */
  const tx=ev.filter(c=>c.channel==="sms"),tin=tx.find(c=>/^in/i.test(c.direction||"")),last=ev.find(c=>/^out/i.test(c.direction||""));
  if(tin){const q=cut(tin.text,140);if(STOP.test(tin.text||""))add(`The customer asked to stop texts ${on(tin.at,today)}.`,true);
    else{const wait=!last||Date.parse(last.at)<Date.parse(tin.at),nothing=/^\W*(ok|okay|thanks|thank you|thx|got it|great|perfect|sounds good|yes|no|👍)\W*$/i.test(tin.text||"");add(`${wait&&!nothing?"The customer is waiting for an answer to a text":"The customer's last text"} ${on(tin.at,today)}${q?`: “${q}”`:"."}`,wait&&!nothing)}}
  else if(tx.length&&open)add(`We sent ${tx.length===1?"one text":tx.length+" texts"}, no answer by text yet.`);
  /* price */
  const p=num(o.est_total);if(p>0){let s=`Price ${money(p)}`;if(o.signed_at)s+=`, signed ${on(o.signed_at,today)}`;else{const m=(B.sm||[]).find(a=>a.kind==="email"&&a.direction!=="inbound"&&/estimate|quote/i.test(a.subject||"")&&!/quote request/i.test(a.subject||"")),lk=(B.activities||[]).filter(a=>/^Customer opened the estimate link/i.test(a.body||"")).map(a=>a.created_at).sort().pop(),op=m&&m.opened&&!m.bounced;
      if(o.sent_at)s+=`, sent ${on(o.sent_at,today)}`;if(m&&m.bounced)s+=", and an estimate email did not arrive";else if(lk)s+=`${o.sent_at?" and":","} the customer opened it ${on(lk,today)}`;else if(op)s+=`${o.sent_at?" and":","} the email was opened ${on(m.opened,today)}`;s+=", not signed in the CRM"}
    add(s+".",/did not arrive/.test(s))}else if(open)add("No price yet.",true);
  if(o.service_date){const n=gap(today,o.service_date);add(n<0?`The move date, ${sdate(o.service_date)}, has passed.`:`Moves ${on(o.service_date,today)}.`,n<0||open&&n<=3)}else if(open)add("No move date yet.",true);
  const A=B.activities||[],t=A.filter(a=>a.kind==="task"&&!a.done).sort((a,b)=>String(a.due_at||"9").localeCompare(String(b.due_at||"9")))[0];
  if(t){const d=pday(t.due_at),late=d&&d<today;add(`${late?"Follow-up is late, it was due":"Next follow-up"} ${d?on(d,today):"without a date"}${cut(t.body,90)?": "+cut(t.body,90):""}`,late)}else if(open)add("No next follow-up.",true);
  const nt=[...A.filter(a=>a.kind==="note"&&plain(a.body)).map(a=>({t:a.created_at,b:a.body,w:a.created_by})),...(B.sm||[]).filter(a=>a.kind==="note"&&plain(a.body)).map(a=>({t:a.at,b:a.body,w:a.author}))].sort((a,b)=>Date.parse(b.t)-Date.parse(a.t))[0];
  if(nt)add(`Last note ${on(nt.t,today)}${nt.w?" by "+nt.w:""}: ${cut(nt.b,160)}`);
  return L}
const list=(B,short)=>`<ul class="jb-l">${lines(B).filter(x=>!short||x.c).map(x=>`<li${x.w?' class="w"':x.g?' class="g"':""}>${E(x.t)}</li>`).join("")}</ul>`;
/* for the Preview panel, which already shows the date, the source, the next step and the notes */
window.crmBrief=(B,all)=>{try{return B&&B.opp&&/^(lead|opportunity|booked)$/.test(B.opp.status||"")?`<h3>The story so far</h3>${list(B,!all)}`:""}catch(_){return ""}};
/* salestab.js puts this under the Stops card */
window.crmStoryCard=o=>{try{if(!/^(lead|opportunity|booked)$/.test(o.status||"")||typeof P==="undefined"||!P||!P.opp||P.opp.id!==o.id)return "";
  return `<div class="st-card" id="jb_card"><h3>The Story So Far</h3>${list(Object.assign({},P,{opp:o}))}</div>`}catch(_){return ""}};
const st=document.createElement("style");st.textContent=".jb-l{list-style:none;margin:0;padding:0}.jb-l li,#pk .jb-l li{border:0;position:relative;padding:3px 0 3px 16px;font-size:13.5px;line-height:1.45;overflow-wrap:anywhere}.jb-l li:before{content:'';position:absolute;left:2px;top:10px;width:6px;height:6px;border-radius:50%;background:var(--line)}.jb-l li.w:before,#pk .jb-l li.w:before{background:#e8590c}.jb-l li.w{font-weight:600}.jb-l li.g:before,#pk .jb-l li.g:before{background:var(--ok,#2e9e5b)}.jb-l li.g{font-weight:600}";
document.head.appendChild(st);
})();
