/* Keyboard shortcuts and copy (Dec 26, 2026), like HubSpot, Close and Attio.
   On a job: N note, T text, E email, C call, F follow-up, J and K the next and previous job of the list. Everywhere: / search, ? the list of keys.
   They only open a box or a page, nothing is saved or sent by a key. Nothing happens while somebody types or a window is open.
   Copy: point at a phone number or an email address on a page and a small "Copy" button appears (computers only). */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof BOOT==="undefined"||/[?&](e|s|i|quote|estview)=/.test(location.search))return;
const onJob=()=>(location.hash||"").slice(1)==="opp"&&typeof P!=="undefined"&&P&&P.opp;
const COMP={n:"note",t:"text",e:"email",c:"call"};
const LIST=[["On a job",[["N","Write a note"],["T","Write a text"],["E","Write an email"],["C","Call or log a call"],["F","Create a follow-up"],["J","Next job in the list"],["K","Previous job in the list"]]],["Everywhere",[["/","Search for a page, a customer or a job"],["?","Show these keys"],["Esc","Close a window"]]]];
const typing=el=>!!(el&&(el.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
const busy=()=>!!document.querySelector("#modal.open,#st-dr,#qk,#smdocv,#dcpanel.open,.jt-modal-bg,.jt-lb-bg,[role=dialog][aria-modal=true]");
/* the Sales tab first, then the box; the box is looked for a few times because the tab draws itself */
function sales(then){const have=()=>document.querySelector(".st-comp");if(!have()){ST.otab="sales";renderOpp()}let n=0;(function wait(){if(have())return then();if(++n<20)setTimeout(wait,80)})()}
function comp(t){sales(()=>{const on=document.querySelector(`.st-tabs [data-t="${t}"]`);if(on&&!on.classList.contains("on"))on.click();setTimeout(()=>{const b=t==="email"?(document.querySelector("#st_to")||document.querySelector("#st_subj")):document.querySelector("#st_body");if(b){b.scrollIntoView({block:"center"});b.focus()}},60)})}
ACT.keyhelp=()=>modal(`<h2>Keyboard shortcuts</h2>${LIST.map(([g,L])=>`<h3 style="margin:14px 0 6px;font-size:14px">${g}</h3><dl class="kb-l">${L.map(k=>`<dt><kbd>${esc(k[0])}</kbd></dt><dd>${esc(k[1])}</dd>`).join("")}</dl>`).join("")}<p class="mut sml">The keys work when you are not typing. A key never saves or sends anything.</p><div style="text-align:right"><button class="btn pri" data-act="closemodal">OK</button></div>`);
document.addEventListener("keydown",e=>{
  if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.repeat||e.isComposing||!BOOT||typing(e.target)||busy())return;const k=e.key.length===1?e.key.toLowerCase():"";
  if(k==="?"){e.preventDefault();ACT.keyhelp();return}
  if(k==="/"){e.preventDefault();document.dispatchEvent(new KeyboardEvent("keydown",{key:"k",ctrlKey:true,bubbles:true,cancelable:true}));return}
  if(e.shiftKey||!onJob())return;
  if(COMP[k]){e.preventDefault();comp(COMP[k])}
  else if(k==="f"){e.preventDefault();sales(()=>{if(ACT.stfuopen)ACT.stfuopen()})}
  else if(k==="j"||k==="k"){const b=document.querySelector(`#ln [data-act=lngo][data-d="${k==="j"?1:-1}"]`);if(b&&!b.disabled){e.preventDefault();b.click()}}});
/* copy */
const SEL='a[href^="tel:"],a[href^="mailto:"],#sh-ct [data-act="stmailto"],#sh-ct [data-id="hphone"]';let btn=null,cur=null,hide=0;const gone=()=>{if(btn)btn.style.display="none";cur=null};
const value=a=>{let h=a.getAttribute("href")||"";if(!/^(tel|mailto):/i.test(h)){const t=a.textContent;h=/@/.test(t)?"mailto:"+encodeURIComponent(t.trim()):"tel:"+t}if(/^mailto:/i.test(h)){try{return decodeURIComponent(h.slice(7).split("?")[0])}catch(_){return h.slice(7).split("?")[0]}}const d=h.replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:h.slice(4)};
if(matchMedia("(hover:hover)").matches){
  document.addEventListener("mouseover",e=>{const a=e.target.closest&&e.target.closest(SEL);if(e.target===btn){clearTimeout(hide);return}
    if(!a||a.matches(".btn,.st-mi")||!a.textContent.trim()){if(cur){clearTimeout(hide);hide=setTimeout(gone,350)}return}
    clearTimeout(hide);cur=a;if(!btn){btn=document.createElement("button");btn.id="kb_copy";btn.type="button";btn.textContent="Copy";btn.addEventListener("click",async ev=>{ev.stopPropagation();ev.preventDefault();if(!cur)return;const v=value(cur);try{await navigator.clipboard.writeText(v);toast("Copied "+v)}catch(_){toast("This browser did not let the CRM copy. Select the text and press Ctrl+C.",true)}gone()});document.body.appendChild(btn)}
    const r=a.getBoundingClientRect();btn.setAttribute("aria-label","Copy "+value(a));btn.style.display="block";btn.style.left=Math.max(4,Math.min(innerWidth-56,r.left+r.width/2-25))+"px";btn.style.top=(r.top>34?r.top-26:r.bottom+3)+"px"});
  addEventListener("scroll",gone,true);addEventListener("hashchange",gone)}
const st=document.createElement("style");st.textContent="#kb_copy{position:fixed;z-index:110;width:50px;height:24px;padding:0;border:0;border-radius:4px;background:#222;color:#fff;font:600 12px/24px inherit;font-family:inherit;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}.kb-l{display:grid;grid-template-columns:52px 1fr;gap:7px 10px;margin:0;align-items:center}.kb-l dd{margin:0}.kb-l kbd{display:inline-block;min-width:26px;text-align:center;padding:3px 7px;border:1px solid var(--line);border-bottom-width:2px;border-radius:4px;font:600 12px/1.3 inherit;font-family:inherit}";
document.head.appendChild(st);
})();
