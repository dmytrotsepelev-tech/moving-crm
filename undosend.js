/* Undo Send (Dec 27, 2026), like Gmail and HubSpot: after Send Text or Send Email on the Sales tab the message waits 5 seconds with an Undo button, then goes out as always.
   - Undo, or a click or a key in the message itself, keeps the message on the screen and sends nothing.
   - Anything else the person does (another tab, another job, leaving the page) sends it at once, so a message is never left behind.
   - If the text on the screen is not the one that was sent off, nothing goes out and the person is told.
   Loads after salestab.js and BEFORE sendcheck.js, pricecheck.js and repeatcheck.js: their questions come first, the wait is the last step. */
(function(){
"use strict";
if(typeof ACT==="undefined"||!ACT.stsms||!ACT.stsendmail)return;
const SEC=5,OWN="#st_body,#st_ed,#st_subj,#st_to,#st_cc",QUIET=/^(Tab|Shift|Control|Alt|Meta|CapsLock|Escape|Arrow\w+|Page\w+|Home|End)$/;
let H=null; /* the message that is waiting */
const val=s=>{const e=$(s);return e?(e.value!=null?e.value:e.innerText):null};
const shot=b=>[P&&P.opp&&P.opp.id,val(b),val("#st_subj"),val("#st_to"),val("#st_cc")].join("\u0001");
function clear(){const h=H;H=null;if(!h)return null;clearInterval(h.t);const b=$("#us");if(b)b.remove();if(h.el.isConnected){h.el.disabled=false;h.el.textContent=h.txt}return h}
function go(){const h=clear();if(!h)return;
  if(shot(h.box)!==h.shot)return toast("Not sent: the message on the screen changed. Please check it and press Send again.",true);
  h.was.call(ACT,h.el)}
function undo(){if(clear())toast("Not sent. The message is still here.")}
function hold(name,box,kind){const was=ACT[name];
  ACT[name]=function(el){if(H)return;
    /* nothing typed or no one to send to: the usual message about it comes right away */
    if(!String(val(box)||"").trim()||(kind==="text"&&!P.opp.phone)||!el||!el.isConnected)return was.apply(this,arguments);
    if(kind==="email"&&window.crmMail&&window.crmMail.busy())return was.apply(this,arguments);
    let left=SEC;H={was,el,box,txt:el.textContent,shot:shot(box)};el.disabled=true;el.textContent="Sending…";
    const b=document.createElement("div");b.id="us";b.setAttribute("role","status");
    b.innerHTML=`<span>Sending the ${kind} in <b>${left}</b></span><button type="button" data-us="undo">Undo</button><button type="button" data-us="now">Send now</button>`;document.body.appendChild(b);
    H.t=setInterval(()=>{if(--left<=0)return go();const n=$("#us b");if(n)n.textContent=left},1000)}}
hold("stsms","#st_body","text");hold("stsendmail","#st_ed","email");
document.addEventListener("click",e=>{const t=e.target;if(!t.closest)return;const b=t.closest("#us [data-us]");
  if(b){e.preventDefault();e.stopPropagation();return b.dataset.us==="undo"?undo():go()}
  if(!H||t.closest("#us"))return;if(t.closest(OWN))return undo();
  /* the Write to them bar counts what went out: let the message go first, the next job opens with another press */
  if(t.closest("#wq")){e.preventDefault();e.stopPropagation();return go()}
  if(t.closest("a,button,input,select,textarea,label,summary,[data-act],[contenteditable]"))go()},true);
document.addEventListener("keydown",e=>{if(!H||e.repeat||QUIET.test(e.key))return;const t=e.target;if(t.closest&&t.closest("#us"))return;if(t.closest&&t.closest(OWN))return undo();go()},true);
/* leaving the job or the page: send first */
const _r=window.renderOpp;window.renderOpp=function(){if(H)go();return _r.apply(this,arguments)};
["popstate","hashchange"].forEach(n=>window.addEventListener(n,()=>{if(H)go()},true));
document.addEventListener("visibilitychange",()=>{if(document.hidden&&H)go()});
window.addEventListener("beforeunload",e=>{if(H){go();e.preventDefault();e.returnValue=""}});
const st=document.createElement("style");
st.textContent=`#us{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:9000;display:flex;align-items:center;gap:6px;background:#22262e;color:#fff;border-radius:6px;padding:8px 10px 8px 16px;box-shadow:0 4px 18px rgba(0,0,0,.35);font-size:15px;white-space:nowrap}#us b{display:inline-block;min-width:1ch}#us button{background:none;border:0;color:#8fc1ff;font:inherit;font-weight:600;padding:8px 10px;cursor:pointer;border-radius:4px}#us button:hover{background:rgba(255,255,255,.1)}#us button:focus-visible{outline:2px solid #8fc1ff}body.wq-on #us{bottom:96px}@media(max-width:700px){#us,body.wq-on #us{bottom:150px}}@media print{#us{display:none}}`;
document.head.appendChild(st);
})();
