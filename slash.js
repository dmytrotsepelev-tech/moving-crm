/* Type / to find a template (Dec 26, 2026), like snippets in HubSpot and Front. In the note, email, call and text boxes of the Sales tab
   a slash at the start of a word opens the list of templates of that kind. Typing narrows it, arrows and Enter or Tab pick, Escape closes.
   In an empty box it does the same as Apply Template (with the signature). In the middle of a message only the template's words go in.
   The ones this person picked last come first (kept in this browser). Nothing is sent from here. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof docContext==="undefined")return;
const KEY="crm_slash",MAX=8,E=s=>esc(s==null?"":String(s));
let M=null,L=[],at=0,box=null;
const used=()=>{try{return JSON.parse(localStorage.getItem(KEY)||"[]")}catch(_){return []}};
const isBox=el=>el&&(el.id==="st_body"||el.id==="st_ed");
const tab=()=>{const b=document.querySelector(".st-comp .st-tabs .on[data-t]");return b?b.dataset.t:""};
const kind=()=>({text:"text",email:"email",note:"note",call:"note"})[tab()];
/* the words before the cursor, and how to put text in their place */
function before(el){if(el.id==="st_body"){if(el.selectionStart!==el.selectionEnd)return null;return el.value.slice(0,el.selectionStart)}
  const s=getSelection();if(!s.rangeCount||!s.isCollapsed||!el.contains(s.anchorNode)||s.anchorNode.nodeType!==3)return null;return s.anchorNode.data.slice(0,s.anchorOffset)}
/* "and / or" and "1/2" are not a search: the slash must start a word and be followed by a letter or by nothing */
const query=t=>{const m=t==null?null:/(?:^|\s)\/([a-z][a-z0-9' ]{0,30})?$/i.exec(t);return m?(m[1]||""):null};
function find(q){const k=kind(),U=used(),w=q.toLowerCase().split(/\s+/).filter(Boolean);
  const rank=t=>{const n=t.name.toLowerCase(),i=U.indexOf(t.kind+":"+t.name);return (w.length&&n.startsWith(w[0])?0:w.length&&w.every(x=>n.includes(x))?100:w.length?200:0)+(i<0?50:i)};
  return (SET.templates||[]).filter(t=>t.kind===k&&w.every(x=>(t.name+" "+(t.body||"")).toLowerCase().includes(x))).map((t,i)=>[rank(t),i,t]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).slice(0,MAX).map(x=>x[2])}
function shut(){if(M){M.remove();M=null}if(box){box.removeAttribute("aria-activedescendant");box=null}L=[]}
function place(){const b=box.getBoundingClientRect(),w=Math.min(420,innerWidth-16);M.style.width=w+"px";M.style.left=Math.max(8,Math.min(b.left,innerWidth-w-8))+"px";
  const h=M.offsetHeight,below=innerHeight-b.bottom;M.style.top=(below>=h+12||below>b.top?Math.min(b.bottom+4,innerHeight-h-8):Math.max(8,b.top-h-4))+"px"}
function paint(){if(!M){M=document.createElement("div");M.id="sl_menu";M.setAttribute("role","listbox");M.setAttribute("aria-label","Templates");document.body.appendChild(M)}
  M.innerHTML=L.map((t,i)=>`<button type="button" id="slm_${i}" role="option" aria-selected="${i===at}" class="${i===at?"on":""}" data-act="slashpick" data-i="${i}" tabindex="-1"><b>${E(t.name)}</b><span>${E(String(t.body||"").replace(/\s+/g," ").slice(0,90))}</span></button>`).join("");
  box.setAttribute("aria-activedescendant","slm_"+at);place()}
function look(el){const q=query(before(el));if(q==null||!kind())return shut();const R=find(q);if(!R.length)return shut();box=el;L=R;at=0;paint()}
function pick(i){const t=L[i],el=box;if(!t||!el)return shut();
  const b=before(el),q=query(b);shut();if(q==null)return;const cut=q.length+1,id=t.kind+":"+t.name;
  try{localStorage.setItem(KEY,JSON.stringify([id,...used().filter(x=>x!==id)].slice(0,12)))}catch(_){}
  const all=el.id==="st_body"?el.value:el.innerText;
  /* only the slash words in the box: the same as Apply Template */
  if(tab()!=="call"&&all.trim()===("/"+q).trim()){ACT.sttpl({dataset:{n:t.name}});const n=$(el.id==="st_ed"?"#st_ed":"#st_body");if(n){n.focus();if(n.setSelectionRange)n.setSelectionRange(n.value.length,n.value.length);n.dispatchEvent(new Event("input",{bubbles:true}))}return}
  const ctx=docContext(oppFull(),SET,portalLink()||"(estimate link)"),body=fillTags(msgFor(t.body,ctx),ctx,false);
  if(el.id==="st_body"){const z=el.selectionStart;el.focus();el.setRangeText(body,z-cut,z,"end")}
  else{const s=getSelection(),n=s.anchorNode,z=s.anchorOffset,r=document.createRange();r.setStart(n,z-cut);r.setEnd(n,z);r.deleteContents();
    const f=document.createDocumentFragment();let last=null;body.split("\n").forEach((x,i)=>{if(i)f.appendChild(last=document.createElement("br"));if(x)f.appendChild(last=document.createTextNode(x))});
    if(last){r.insertNode(f);r.setStartAfter(last);r.collapse(true);s.removeAllRanges();s.addRange(r)}}
  el.dispatchEvent(new Event("input",{bubbles:true}));
  const un=typeof window.crmTagCheck==="function"?window.crmTagCheck(t.body).unknown:[];if(un.length)toast("Replace @"+un.join(", @")+" before you send. The CRM cannot fill it in.",true)}
ACT.slashpick=el=>pick(+el.dataset.i);
document.addEventListener("input",ev=>{if(isBox(ev.target))look(ev.target)});
document.addEventListener("keydown",ev=>{if(!M||ev.isComposing)return;
  if(!box.isConnected)return shut();
  const k=ev.key;
  if(k==="ArrowDown"||k==="ArrowUp"){at=(at+(k==="ArrowDown"?1:L.length-1))%L.length;paint()}
  else if((k==="Enter"&&!ev.shiftKey&&!ev.ctrlKey&&!ev.metaKey)||k==="Tab")pick(at);
  else if(k==="Escape")shut();
  else{if(/^(Arrow(Left|Right)|Home|End)$/.test(k))shut();return}
  ev.preventDefault();ev.stopPropagation()},true);
/* keep the cursor in the box while the list is pressed */
document.addEventListener("mousedown",ev=>{if(!M)return;if(ev.target.closest("#sl_menu"))ev.preventDefault();else shut()},true);
addEventListener("hashchange",shut);addEventListener("resize",shut);
document.addEventListener("scroll",ev=>{if(M&&!(ev.target.closest&&ev.target.closest("#sl_menu")))shut()},true);
/* say that it exists, in the box itself */
const hint=()=>{const b=document.getElementById("st_body"),e=document.getElementById("st_ed");
  if(b&&!/template/.test(b.placeholder))b.placeholder+=(/…$/.test(b.placeholder)?" ":", ")+"or type / for a template";
  if(e&&!/template/.test(e.dataset.ph||""))e.dataset.ph=(e.dataset.ph||"Type something")+", or type / for a template"};
let raf=0;new MutationObserver(()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;hint();if(M&&!box.isConnected)shut()})}).observe(document.body,{childList:true,subtree:true});
const st=document.createElement("style");st.textContent=`#sl_menu{position:fixed;z-index:400;max-height:min(340px,calc(100vh - 16px));overflow:auto;background:var(--panel,#fff);color:var(--text,#222);border:1px solid var(--line,#ddd);border-radius:6px;box-shadow:0 8px 28px rgba(0,0,0,.22);padding:4px}
#sl_menu button{display:block;width:100%;text-align:left;border:0;background:none;color:inherit;padding:8px 10px;border-radius:4px;cursor:pointer;font:inherit}#sl_menu b{display:block;font-size:14px;font-weight:600}
#sl_menu span{display:block;font-size:12px;color:var(--muted,#666);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#sl_menu button.on,#sl_menu button:hover{background:var(--panel2,#f0f3f7)}`;
document.head.appendChild(st);
})();
