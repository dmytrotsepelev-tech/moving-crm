/* Get ready for the move (Dec 26, 2026), like the move checklists of Updater, Supermove and Housecall Pro. On the customer's page of a booked job: add the move to a phone or computer calendar,
   and a short list of things to do, by week. The ticks stay on the customer's phone and nothing is sent to anybody. portal.js calls window.crmReady; it must load before portal.js. */
(function(){
"use strict";
const E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const LIST=[["As soon as you can",[["bld","Ask your building about moving rules, the elevator and where a truck can park"],["adr","Change your address with the post office, your bank and your insurance"]]],
 ["The week before",[["box","Pack your boxes, tape the bottoms and write the room on each one"],["keep","Put medicine, documents, jewelry, keys and chargers in a bag that stays with you"],["food","Use up food from the fridge and freezer"],["pic","Take pictures of your most valuable things"]]],
 ["The day before",[["frz","Empty and unplug the fridge and freezer so they can dry"],["way","Clear the hallways, stairs and doors"]]],
 ["Move day",[["prk","Keep a parking space close to the door for the truck"],["last","Check every closet, cabinet and the garage before the truck leaves"]]]];
const key=q=>"cp_ready_"+q,done=q=>{try{const a=JSON.parse(localStorage.getItem(key(q))||"[]");return Array.isArray(a)?a:[]}catch(_){return[]}};
const all=LIST.reduce((n,g)=>n+g[1].length,0),plus=(d,n)=>{const x=new Date(d+"T12:00:00Z");x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)},flat=d=>d.replace(/-/g,"");
let C=null;
const words=()=>{const w=C.window&&!/to be confirmed/i.test(C.window)?"Arrival window: "+C.window+". ":"Your arrival window will be confirmed. ";return `${w}Estimate #${C.quote}.${C.phone?` Questions? Call ${C.phone}.`:""}`};
/* o: {quote,date,days,window,from,phone,company} */
window.crmReady=o=>{if(!/^20\d\d-\d\d-\d\d$/.test(o.date||"")||o.days==null||o.days<0)return "";C=o;const D=done(o.quote),n=LIST.flatMap(g=>g[1]).filter(x=>D.includes(x[0])).length;
  const g="https://calendar.google.com/calendar/render?"+new URLSearchParams({action:"TEMPLATE",text:"Moving day with "+o.company,dates:flat(o.date)+"/"+flat(plus(o.date,1)),details:words(),location:o.from||""});
  return `<div class="cp-card cp-rdy noprint"><h2 style="margin-top:0">Get ready for your move</h2><div class="rd-c"><a class="cp-btn out" href="${E(g)}" target="_blank" rel="noopener">Add to Google Calendar</a><button type="button" class="cp-btn out" data-rdics>Add to Apple or Outlook</button></div>
   <details ${n<all?"open":""}><summary><b>Your checklist</b> <span id="rd-n">${n} of ${all} done</span></summary>${LIST.map(s=>`<h3>${s[0]}</h3>${s[1].map(x=>`<label><input type="checkbox" data-rd="${x[0]}" ${D.includes(x[0])?"checked":""}><span>${x[1]}</span></label>`).join("")}`).join("")}</details></div>`};
const ics=()=>{const x=s=>String(s||"").replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n"),fold=l=>{const out=[];while(l.length>70){out.push(l.slice(0,70));l=" "+l.slice(70)}out.push(l);return out.join("\r\n")};
  return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Moving//Estimate//EN","BEGIN:VEVENT","UID:move-"+C.quote+"@booking","DTSTAMP:"+new Date().toISOString().replace(/[-:]|\.\d+/g,""),"DTSTART;VALUE=DATE:"+flat(C.date),"DTEND;VALUE=DATE:"+flat(plus(C.date,1)),
   "SUMMARY:"+x("Moving day with "+C.company),"LOCATION:"+x(C.from),"DESCRIPTION:"+x(words()),"BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:Moving day is tomorrow","TRIGGER:-PT12H","END:VALARM","END:VEVENT","END:VCALENDAR"].map(fold).join("\r\n")+"\r\n"};
document.addEventListener("click",ev=>{if(!C||!ev.target.closest||!ev.target.closest("[data-rdics]"))return;const u=URL.createObjectURL(new Blob([ics()],{type:"text/calendar;charset=utf-8"})),a=document.createElement("a");a.href=u;a.download="moving-day.ics";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2e4)});
document.addEventListener("change",ev=>{const k=ev.target.dataset&&ev.target.dataset.rd;if(!k||!C)return;const D=done(C.quote).filter(x=>x!==k);if(ev.target.checked)D.push(k);try{localStorage.setItem(key(C.quote),JSON.stringify(D))}catch(_){}
  const n=document.querySelectorAll("[data-rd]:checked").length,b=document.getElementById("rd-n");if(b)b.textContent=`${n} of ${all} done`});
const st=document.createElement("style");
st.textContent=`.rd-c{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 14px}.cp .rd-c .cp-btn{background:none;border:1.5px solid var(--g);color:var(--g);padding:10px 12px;font-size:14px;min-height:46px}.cp-rdy summary{cursor:pointer;padding:12px 0;border-top:1px solid var(--ln)}.cp-rdy summary span{color:var(--mut);font-size:13px;margin-left:6px}.cp-rdy h3{font-size:14px;margin:12px 0 2px}
.cp .cp-rdy label{display:flex!important;flex-direction:row!important;gap:12px;color:inherit;align-items:flex-start;padding:10px 0;font-size:15px;font-weight:400;line-height:21px;cursor:pointer}.cp-rdy input{width:20px;height:20px;margin:1px 0 0;flex:none}.cp-rdy input:checked+span{color:var(--mut);text-decoration:line-through}@media(max-width:420px){.rd-c{grid-template-columns:1fr}}`;
document.head.appendChild(st);
})();
