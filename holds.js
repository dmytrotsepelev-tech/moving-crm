/* Moving CRM — dispatch holds (thread "Smart Moving look", Dec 16). Like Smart Moving's dispatch holds:
   keep a crew, truck and time on a day for a job that isn't booked yet, until a set time.
   Adds a "Holds" button to the Dispatch top bar (dispatch.js is not edited) and a pop-up to list, add, extend and release holds.
   Data: RPC crm_dispatch_hold. A hold ends by itself when its job is booked, lost or cancelled. Nothing is sent to anyone. */
(function(){
"use strict";
const H={ok:null,list:[]};
const st=document.createElement("style");st.textContent=".hd-g{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.hd-b{white-space:nowrap}.hd-g label{min-width:0}.hd-g input{width:100%;min-width:0;box-sizing:border-box}@media(max-width:700px){.hd-b{white-space:normal!important}.hd-b .btn{width:100%;margin:2px 0}.hd-g{grid-template-columns:repeat(2,minmax(0,1fr))}}";document.head.appendChild(st);
const e_=s=>esc(s==null?"":String(s));
const today=()=>(typeof BOOT!=="undefined"&&BOOT.today)||new Date().toISOString().slice(0,10);
const fd=d=>{const x=new Date(d+"T12:00:00");return isNaN(x)?d:x.toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"})};
const ft=t=>{const x=new Date(t);return isNaN(x)?"":x.toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})};
async function call(p){const r=await restCall("crm_dispatch_hold",{p:p||{}},true);H.list=(r&&r.holds)||[];H.ok=true;return H.list}
async function probe(){if(H.ok!==null)return H.ok;try{await call({});}catch(e){H.ok=false}return H.ok}
function btn(){const top=document.querySelector("#view .dx-top");if(!top||top.querySelector(".hd-btn"))return;
  probe().then(ok=>{if(!ok||top.querySelector(".hd-btn"))return;const n=H.list.length;
    top.insertAdjacentHTML("beforeend",`<a href="#" class="dx-flt hd-btn" data-act="hdopen" title="Holds keep a crew and truck on a day for a job that isn't booked yet">Holds${n?" ("+n+")":""}</a>`)})}
new MutationObserver(()=>{if((location.hash||"").startsWith("#dispatch"))btn()}).observe(document.body,{childList:true,subtree:true});
function draw(){const L=H.list;const rows=L.length?L.map(h=>`<tr${h.expired?' style="opacity:.6"':""}><td>${fd(h.day)}</td><td>${e_(h.label||"Hold")}${h.opp_status?` <span class="mut sml">${e_(h.opp_status)}</span>`:""}${h.note?`<div class="mut sml">${e_(h.note)}</div>`:""}</td>
  <td>${h.crews} crew · ${h.men} men · ${h.hours} h · ${h.trucks} truck${h.trucks==1?"":"s"}${h.win?`<div class="mut sml">${e_(h.win)}</div>`:""}</td>
  <td>${h.expired?'<b style="color:#e0413a">Ran out</b> ':""}${ft(h.until)}<div class="mut sml">by ${e_(h.created_by||"")}</div></td>
  <td class="hd-b"><button class="btn" data-act="hdext" data-id="${h.id}">+24 h</button> <button class="btn" data-act="hdrel" data-id="${h.id}">Release</button></td></tr>`).join(""):`<tr><td colspan="5" class="mut">No holds in the next 60 days.</td></tr>`;
  modal(`<h3>Dispatch Holds</h3><p class="mut sml">A hold keeps crew and truck time on a day for a job that isn't booked yet. It ends by itself when the job is booked, lost or cancelled, or you release it.</p>
  <div style="max-height:300px;overflow:auto"><table class="tbl" style="width:100%"><thead><tr><th>Day</th><th>Job</th><th>Crew</th><th>Hold until</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
  <h4 style="margin:14px 0 6px">New hold</h4>
  <div class="hd-g">
   <label>Quote #<input id="hd_q" placeholder="17007"></label><label>Day<input id="hd_d" type="date" value="${today()}"></label>
   <label>Arrival window<input id="hd_w" placeholder="8-9 AM"></label><label>Hold until<input id="hd_u" type="datetime-local"></label>
   <label>Crews<input id="hd_c" type="number" min="1" value="1"></label><label>Men<input id="hd_m" type="number" min="1" value="2"></label>
   <label>Hours<input id="hd_h" type="number" min="0.5" step="0.5" value="8"></label><label>Trucks<input id="hd_t" type="number" min="0" value="1"></label>
   <label style="grid-column:1/-1">Note<input id="hd_n" placeholder="Waiting on deposit"></label></div>
  <p class="mut sml">No quote number? Leave it empty to hold time without a job. Hold until is 48 hours from now when left empty.</p>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px"><button class="btn" data-act="closemodal">Close</button><button class="btn pri" data-act="hdadd">Add Hold</button></div>`,true)}
const refreshBtn=()=>{const b=document.querySelector("#view .hd-btn");if(b)b.textContent="Holds"+(H.list.length?" ("+H.list.length+")":"")};
ACT.hdopen=async()=>{try{await call({});draw()}catch(e){fail(e)}};
ACT.hdadd=async()=>{const v=id=>($("#"+id)||{}).value||"";const u=v("hd_u");
  try{await call({action:"add",quote:v("hd_q"),day:v("hd_d"),win:v("hd_w"),until:u?new Date(u).toISOString():"",crews:v("hd_c"),men:v("hd_m"),hours:v("hd_h"),trucks:v("hd_t"),note:v("hd_n")});draw();refreshBtn();toast("Hold added")}catch(e){fail(e)}};
ACT.hdrel=async el=>{if(!confirm("Release this hold?"))return;try{await call({action:"release",id:el.dataset.id});draw();refreshBtn();toast("Hold released")}catch(e){fail(e)}};
ACT.hdext=async el=>{try{await call({action:"extend",id:el.dataset.id,hours:24});draw();toast("Hold extended 24 hours")}catch(e){fail(e)}};
})();
