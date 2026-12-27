/* Search in a job's Activity (Sales tab): only the notes, texts, emails and calls with all the typed words stay on the
   screen, with the words marked. salestab.js calls crmActBox() for the box and crmActFind() after each drawing. */
(function(){"use strict";
let Q="",FOR=null,T=0;
const cur=()=>typeof P!=="undefined"&&P&&P.opp?P.opp.id:null;
const root=()=>document.querySelector("#st-root .af-l");
const words=()=>Q.toLowerCase().split(/\s+/).filter(Boolean);
/* a price or phone number is found with or without its commas, dashes and spaces */
const digits=s=>String(s).replace(/(\d)[,\s().-]+(?=\d)/g,"$1").replace(/\((\d)/g,"$1");
window.crmActBox=n=>{if(FOR!==cur()){FOR=cur();Q=""}
  return n<8&&!Q?"":`<div class="af-b"><input type="search" id="af_q" value="${esc(Q)}" placeholder="Search this activity" aria-label="Search this activity" autocomplete="off"><span id="af_n" class="mut" role="status"></span></div>`};
function mark(els,W){if(!window.Highlight||!CSS.highlights)return;CSS.highlights.delete("crm-find");if(!W.length||!els.length)return;const R=[];
  for(const el of els){const w=document.createTreeWalker(el.querySelector(".st-bd")||el,NodeFilter.SHOW_TEXT);let t;
    while((t=w.nextNode())){const s=t.data.toLowerCase();if(s.length!==t.data.length)continue;for(const x of W){let i=-1;while((i=s.indexOf(x,i+1))>=0&&R.length<2000){const r=new Range();r.setStart(t,i);r.setEnd(t,i+x.length);R.push(r)}}}}
  if(R.length)CSS.highlights.set("crm-find",new Highlight(...R))}
window.crmActFind=()=>{const L=root(),n=document.getElementById("af_n");if(!L)return;const W=words(),hit=[];let head=null,any=false;
  const close=()=>{if(head)head.hidden=!any};
  for(const el of L.children){
    if(el.classList.contains("st-month")){close();head=el;any=false;continue}
    if(!el.classList.contains("st-ev"))continue;
    const s=(el.querySelector(".st-bd").textContent+" "+(el.querySelector(".st-when")||{textContent:""}).textContent).toLowerCase(),d=digits(s);
    const ok=W.every(x=>s.includes(x)||(/\d{3}/.test(digits(x))&&d.includes(digits(x).replace(/^\$/,""))));
    el.hidden=!ok;el.classList.toggle("af-on",!!(ok&&W.length));if(ok){any=true;if(W.length)hit.push(el)}}
  close();mark(hit,W);
  if(n){const f=document.querySelector("#st-root .st-filt .st-chip.on"),all=!f||f.dataset.t==="all";
    n.innerHTML=!W.length?"":`${hit.length?hit.length+" found":"Nothing found"}${all?"":` in ${esc(f.textContent)}. <button class="st-lnk" data-act="stf" data-t="all">Search everything</button>`}`}};
document.addEventListener("input",e=>{if(e.target.id!=="af_q")return;Q=e.target.value.trim();clearTimeout(T);T=setTimeout(window.crmActFind,120)});
document.addEventListener("keydown",e=>{if(e.target.id==="af_q"&&e.key==="Escape"&&Q){e.preventDefault();e.stopPropagation();e.target.value=Q="";window.crmActFind()}},true);
const st=document.createElement("style");
st.textContent=`.af-b{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:0 0 12px}.af-b input{flex:0 1 320px;min-width:200px}.af-l>[hidden]{display:none!important}.af-l .af-on .st-clamp{-webkit-line-clamp:unset;max-height:none;display:block;overflow:visible}::highlight(crm-find){background:#ffe58a;color:#1a1a1a}`;
document.head.appendChild(st);
})();
