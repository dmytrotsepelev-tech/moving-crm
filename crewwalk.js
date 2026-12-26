/* ============ Movers Portal: start and end of day checklists, and "My driving" (Dec 26, 2026).
   The office writes the checklists in Fleet & GPS, Workforce, Checklists. A checklist shows here only while it is on.
   "My driving" shows the miles and safety score of the week, only for a mover the office marked as the driver.
   Uses crew.html's TOKEN, BASE, S, LS, uid, esc, shrink, getPos, post, note. Data: crm_crew_walk; pictures: crew-fleet-upload.
   Answers stay on the phone until they are sent. ============ */
(function(){
"use strict";
if(typeof TOKEN==="undefined"||!TOKEN)return;
const RPC=BASE+"/rest/v1/rpc/crm_crew_walk",UPF=BASE+"/functions/v1/crew-fleet-upload",api=(action,p)=>post(RPC,{token:TOKEN,action,p:p||{}});
const css=document.createElement("style");css.textContent=`#cw{position:fixed;inset:0;z-index:50;background:var(--bg);overflow:auto}#cw .in{max-width:640px;margin:0 auto;padding:12px 12px 110px}#cw h1{font-size:20px;margin:2px 0 12px}
#cw .st{padding:12px 0;border-bottom:1px solid var(--line)}#cw .st:last-child{border:0}#cw .st b{display:block;margin-bottom:8px;font-weight:600}.cwb{display:flex;gap:8px}.cwb button{flex:1;border:1px solid var(--line);background:#0f141a;color:var(--ink);border-radius:10px;min-height:46px;font:600 15px system-ui}
.cwb .y.on{background:#173d27;border-color:#23683e;color:#9df0bb}.cwb .n.on{background:#3b1d19;border-color:#6b2c25;color:#ffb4a8}#cw .send{position:sticky;bottom:0;background:var(--bg);padding:10px 0}
#cwbar{margin-bottom:12px}#cwbar[hidden]{display:none}#cwbar .card{margin:0 0 8px;cursor:pointer;display:flex;align-items:center;gap:10px;padding:14px;width:100%;text-align:left;color:var(--ink);font:inherit}#cwbar .card span{flex:1}#cwbar .card small{display:block;color:var(--mut,#94a3b0);margin-top:2px}#cwbar .sc{font-size:22px;font-weight:700}`;document.head.appendChild(css);
const view=document.getElementById("view"),bar=document.createElement("div");bar.id="cwbar";bar.hidden=true;view.parentNode.insertBefore(bar,view);
let I=null,D=null,W=null,box=null,pics={},busy=false,at=0;
const ORD=["start","end","any"],key=()=>"crew_walk_"+D.id,keep=()=>LS.set(key(),D);
const KN={tailgating:"following too close",unsafe_lane_change:"unsafe lane change",stop_sign_violation:"stop sign",hard_brake:"hard braking",hard_corner:"hard turn",hard_accel:"hard start",Speeding:"speeding",cell_phone:"phone",seat_belt_violation:"no seat belt"};
function paint(){const h=!I||!S.me||!!S.inv,x=h?[]:I.walks.map((w,i)=>[w,i]).sort((a,b)=>ORD.indexOf(a[0].moment)-ORD.indexOf(b[0].moment)),d=h?null:(I.week&&I.week.score!=null?[I.week,"this week"]:I.last&&I.last.score!=null?[I.last,"last week"]:null);
  const html=x.map(([w,i])=>`<button class="card" data-cwo="${i}"><span><b>${esc(w.name)}</b><small>${w.done?"Sent today. Thank you.":w.steps.length+" step"+(w.steps.length===1?"":"s")}</small></span>${w.done?"✓":"›"}</button>`).join("")
   +(d?`<div class="card" style="cursor:default"><span><b>My driving ${d[1]}</b><small>${Math.round(d[0].miles)} miles. ${Object.entries(d[0].kinds||{}).map(([k,n])=>(KN[k]||String(k).replace(/_/g," "))+(n>1?" ×"+n:"")).join(", ").replace(/^./,x=>x.toUpperCase())||"No safety events. Great job."}</small></span><span class="sc" style="flex:none">${d[0].score}</span></div>`:"");
  if(bar.dataset.h!==html){bar.dataset.h=html;bar.innerHTML=html}const e=!html;if(bar.hidden!==e)bar.hidden=e}
async function load(){if(Date.now()-at<6e4||!S.me)return;at=Date.now();try{I=await api("get")}catch(_){return}paint()}
new MutationObserver(()=>{load();paint()}).observe(view,{childList:true});document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")load()});load();
function msg(t){const m=box&&box.querySelector("#cwm");if(m){m.innerHTML=t?`<div class="err">${esc(t)}</div>`:"";if(t)m.scrollIntoView({block:"center"})}}
function close(){if(box)box.remove();box=null;document.body.style.overflow=""}
function open(i){W=I.walks[i];if(!W)return;const d=LS.get("crew_walk_"+W.id,null),sig=JSON.stringify(W.steps);D=d&&d.day===I.today&&d.sig===sig?d:{id:W.id,day:I.today,sig,op:uid()+uid(),a:{}};pics={};
  box=document.createElement("div");box.id="cw";document.body.appendChild(box);document.body.style.overflow="hidden";draw()}
function draw(){const y=box.scrollTop;box.innerHTML=`<div class="in"><button class="back" data-cwx>‹ Back</button><h1>${esc(W.name)}</h1><div id="cwm"></div>${W.done?'<div class="ok">You already sent this today. You can send it again.</div>':""}<div class="card">${W.steps.map((s,i)=>{const a=D.a[i]||{};return`<div class="st"><b>${esc(s.t)}${s.need||s.kind==="check"?"":" (optional)"}</b>${s.kind==="check"?`<div class="cwb"><button class="y ${a.v==="yes"?"on":""}" data-cwv="${i}|yes">Done</button><button class="n ${a.v==="no"?"on":""}" data-cwv="${i}|no">Not done</button></div>${a.v==="no"?`<input data-cwn="${i}" value="${esc(a.note||"")}" placeholder="Why not?" style="margin-top:8px">`:""}`
   :s.kind==="photo"?`<div class="ph">${(pics[i]||[]).map((u,j)=>`<a href="#" data-cwpx="${i}|${j}" title="Remove"><img src="${u}" alt=""></a>`).join("")}</div><label class="btn" style="display:block;margin-top:4px;text-align:center">${(pics[i]||[]).length?"Add another picture":"Take a picture"}<input type="file" accept="image/*" data-cwp="${i}" style="display:none"></label>`
   :s.kind==="number"?`<input type="number" inputmode="decimal" step="any" data-cwt="${i}" value="${esc(a.v||"")}">`:`<textarea rows="2" data-cwt="${i}">${esc(a.v||"")}</textarea>`}</div>`}).join("")}</div><div class="send"><button class="btn go" style="width:100%" data-cwsend>Send</button></div></div>`;box.scrollTop=y}
async function send(b){for(let i=0;i<W.steps.length;i++){const s=W.steps[i],a=D.a[i]||{};if(!s.need)continue;if(s.kind==="photo"?!(pics[i]||[]).length:!String(a.v||"").trim())return msg((s.kind==="check"?"Pick Done or Not done: ":s.kind==="photo"?"Take a picture: ":"Answer this: ")+s.t)}
  const w=W.steps.findIndex((s,i)=>(D.a[i]||{}).v==="no"&&s.kind==="check"&&!String(D.a[i].note||"").trim());if(w>=0)return msg("Say why this is not done: "+W.steps[w].t);
  b.disabled=true;b.textContent="Sending…";msg("");try{const answers=[];for(let i=0;i<W.steps.length;i++){const s=W.steps[i],a=D.a[i]||{},files=[];for(const u of pics[i]||[]){D.up=D.up||{};const h=i+":"+u.length+":"+u.slice(-40);if(!D.up[h]){D.up[h]=(await post(UPF,{token:TOKEN,b64:u})).path;keep()}files.push({path:D.up[h],name:"Picture"})}
      answers.push({t:s.t,kind:s.kind,v:a.v||"",...(a.v==="no"&&a.note?{note:String(a.note).slice(0,300)}:{}),...(files.length?{files}:{})})}
    let g=null;try{g=await Promise.race([getPos(),new Promise(z=>setTimeout(()=>z(null),4000))])}catch(_){}
    await api("send",{op:D.op,id:W.id,answers,gps:g?{lat:g.lat,lng:g.lng}:null});LS.set(key(),null);W.done=true;close();paint();note("Checklist sent. Thank you.",true);window.scrollTo(0,0)}
  catch(e){draw();msg(e.net?"No signal. Your answers are saved. Keep this page open and press Send again when you have signal.":e.message||String(e))}}
document.addEventListener("click",e=>{const o=e.target.closest("[data-cwo]");if(o){e.stopPropagation();open(Number(o.dataset.cwo));return}if(!box||!box.contains(e.target))return;const el=e.target.closest("button,[data-cwpx]");if(!el)return;e.stopPropagation();const d=el.dataset;
  if("cwx"in d)return close();if("cwsend"in d){if(busy)return;busy=true;return void send(el).finally(()=>{busy=false})}
  if(d.cwv){const[i,v]=d.cwv.split("|");D.a[i]={...(D.a[i]||{}),v}}else if(d.cwpx){e.preventDefault();const[i,j]=d.cwpx.split("|");if(!confirm("Remove this picture?"))return;pics[i].splice(Number(j),1)}else return;keep();draw()},true);
document.addEventListener("input",e=>{if(!box||!box.contains(e.target))return;e.stopPropagation();const el=e.target,d=el.dataset,i=d.cwt??d.cwn;if(i===undefined)return;D.a[i]={...(D.a[i]||{}),[d.cwt!==undefined?"v":"note"]:el.value};keep()},true);
document.addEventListener("change",async e=>{if(!box||!box.contains(e.target))return;e.stopPropagation();const el=e.target,k=el.dataset.cwp;if(k===undefined||!el.files[0])return;try{const u=await shrink(el.files[0]);(pics[k]=pics[k]||[]).push(u);draw()}catch(x){msg(x.message)}},true);
})();
