/* ============ Extras owned by the "Insights" chat: logo goes Home, address autofill on the New lead form. ============ */
(function(){
"use strict";
/* logo -> Home */
document.addEventListener("click",e=>{const b=e.target.closest("#brand");if(b){location.hash="#home"}});
const st=document.createElement("style");
st.textContent="#brand{cursor:pointer}.xaddr{position:absolute;z-index:200;background:var(--panel,#fff);color:var(--text,#111);border:1px solid var(--line,#ccc);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.25);max-height:260px;overflow:auto;font-size:13px}.xaddr div{padding:8px 10px;cursor:pointer;border-bottom:1px solid var(--line,#eee)}.xaddr div:last-child{border-bottom:0}.xaddr div:hover,.xaddr div.on{background:rgba(45,108,192,.16)}.xaddr small{display:block;opacity:.7}";
document.head.appendChild(st);

/* address autofill: type in Street address, pick a suggestion, street / city / ZIP fill in */
const MAP={n_oaddr:["n_ocity","n_ozip"],n_daddr:["n_dcity","n_dzip"]};
let box=null,timer=null,seq=0,cur=null,items=[];
const close=()=>{if(box){box.remove();box=null}items=[];cur=null};
const ABBR={California:"CA"};
function pick(i){const it=items[i],inp=cur;if(!it||!inp)return;const [c,z]=MAP[inp.id];
  inp.value=it.street;const ce=document.getElementById(c),ze=document.getElementById(z);
  if(ce&&it.city)ce.value=it.city;if(ze&&it.zip)ze.value=it.zip;close();inp.dispatchEvent(new Event("change",{bubbles:true}))}
function show(inp){close();if(!items.length)return;cur=inp;const r=inp.getBoundingClientRect();box=document.createElement("div");box.className="xaddr";
  box.style.left=(r.left+window.scrollX)+"px";box.style.top=(r.bottom+window.scrollY+2)+"px";box.style.width=Math.max(r.width,320)+"px";
  box.innerHTML=items.map((it,i)=>`<div data-i="${i}">${it.street.replace(/</g,"&lt;")}<small>${[it.city,it.state,it.zip].filter(Boolean).join(", ").replace(/</g,"&lt;")}</small></div>`).join("");
  box.addEventListener("mousedown",e=>{const d=e.target.closest("[data-i]");if(d){e.preventDefault();pick(+d.dataset.i)}});document.body.appendChild(box)}
async function lookup(inp){const q=inp.value.trim();if(q.length<5){close();return}const my=++seq;
  try{const r=await fetch("https://photon.komoot.io/api/?limit=8&lang=en&lat=32.72&lon=-117.16&q="+encodeURIComponent(q));if(!r.ok)return;const j=await r.json();if(my!==seq||document.activeElement!==inp)return;
    const num=(q.match(/^\s*(\d+[A-Za-z]?)\s/)||[])[1]||"",seen=new Set();items=[];
    (j.features||[]).forEach(f=>{const p=f.properties||{};if(p.countrycode!=="US")return;const road=p.street||(["street","house"].includes(p.type)?p.name:"");if(!road)return;
      const hn=p.housenumber||num,street=(hn?hn+" ":"")+road,city=p.city||p.town||p.village||p.locality||"",key=street+"|"+city+"|"+(p.postcode||"");
      if(seen.has(key))return;seen.add(key);items.push({street,city,zip:p.postcode||"",state:ABBR[p.state]||p.state||""})});
    show(inp)}catch(_){/* no suggestions when the lookup can't be reached */}}
document.addEventListener("input",e=>{const t=e.target;if(!t||!MAP[t.id])return;clearTimeout(timer);timer=setTimeout(()=>lookup(t),280)});
document.addEventListener("keydown",e=>{if(!box||!cur||e.target!==cur)return;const els=[...box.children];let i=els.findIndex(x=>x.classList.contains("on"));
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();i=e.key==="ArrowDown"?Math.min(i+1,els.length-1):Math.max(i-1,0);els.forEach((x,k)=>x.classList.toggle("on",k===i))}
  else if(e.key==="Enter"&&i>=0){e.preventDefault();e.stopPropagation();pick(i)}else if(e.key==="Escape"){close()}},true);
document.addEventListener("focusout",e=>{if(e.target&&MAP[e.target.id])setTimeout(close,150)});
})();
