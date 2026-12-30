/* Phone numbers (Dec 26, 2026), like the number health pages of Aircall, HubSpot and Close. Marketing, Phone numbers.
   For every number we call from: of the people called for the first time, how many talked with us for a minute or more. When that share falls on one number
   while the callers stay the same, phones often show the number as "Spam likely", and then new leads do not pick up. Reads only (crm_line_reach),
   from the calls copied in from RingCentral. The page says what the numbers show and never that a number is marked, because only a phone or the carriers can tell. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),RECENT=8,BEFORE=26,STEP=4;let D=null,sel=null;
const tel=p=>`(${p.slice(0,3)}) ${p.slice(3,6)}-${p.slice(6)}`,pc=(a,b)=>b?Math.round(100*a/b):null,show=v=>v==null?"—":v+"%";
const back=(d,w)=>{const x=new Date(d+"T12:00:00Z");x.setUTCDate(x.getUTCDate()-7*w);return x.toISOString().slice(0,10)};
const md=d=>new Date(d+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"UTC"});
const sum=(L,f)=>L.filter(f).reduce((a,r)=>({n:a.n+(+r.n||0),ok:a.ok+(+r.ok||0)}),{n:0,ok:0});
/* enough calls on both sides, at least 7 points lower, and too large a gap for chance (z under -2.6) */
function fell(r,b){if(r.n<40||b.n<100)return false;const p=(r.ok+b.ok)/(r.n+b.n),d=r.ok/r.n-b.ok/b.n,se=Math.sqrt(p*(1-p)*(1/r.n+1/b.n));return se>0&&d<=-.07&&d/se<-2.6}
function lines(){const m={};D.weeks.forEach(w=>(m[w.line]=m[w.line]||[]).push(w));const a=back(D.today,RECENT),b=back(D.today,RECENT+BEFORE);
  return Object.entries(m).map(([line,W])=>{const now=sum(W,w=>w.w>=a),was=sum(W,w=>w.w<a&&w.w>=b),all=sum(W,()=>true);return{line,W,now,was,all,bad:fell(now,was),name:D.names[line]||""}}).sort((x,y)=>y.now.n-x.now.n||y.all.n-x.all.n)}
/* four weeks together, the last one ends today */
function steps(W){const out=[];for(let i=12;i>=0;i--){const a=back(D.today,(i+1)*STEP),b=back(D.today,i*STEP),s=sum(W,w=>w.w>a&&w.w<=b);out.push({...s,from:a,v:s.n>=10?100*s.ok/s.n:null})}return out}
function chart(l){const S=steps(l.W),V=S.filter(s=>s.v!=null);if(V.length<3)return '<p class="mut">Too few first calls from this number for a chart.</p>';
  const W=720,H=220,L=40,R=30,T=14,B=28,max=Math.min(100,Math.ceil(Math.max(...V.map(s=>s.v),20)/20)*20),x=i=>L+(W-L-R)*i/(S.length-1),y=v=>T+(H-T-B)*(1-v/max);
  let d="",pen=false;S.forEach((s,i)=>{if(s.v==null){pen=false;return}d+=(pen?"L":"M")+x(i).toFixed(1)+" "+y(s.v).toFixed(1);pen=true});
  const last=S.map((s,i)=>[s,i]).filter(z=>z[0].v!=null).pop();
  return `<div class="pl-c"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Share of new people reached by the first call, four weeks at a time. The table below has the numbers.">
   ${[0,max/2,max].map(v=>`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" class="pl-g"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${v}%</text>`).join("")}
   ${S.map((s,i)=>i%3===0?`<text x="${x(i)}" y="${H-8}" text-anchor="middle">${E(md(s.from))}</text>`:"").join("")}
   <path d="${d}" class="pl-l"/>${S.map((s,i)=>s.v==null?"":`<circle cx="${x(i)}" cy="${y(s.v)}" r="4" class="pl-p"/>`).join("")}
   <text x="${x(last[1])-4}" y="${y(last[0].v)-10}" text-anchor="end" class="pl-e">${Math.round(last[0].v)}%</text>
   ${S.map((s,i)=>`<rect x="${x(i)-(W-L-R)/24}" y="${T}" width="${(W-L-R)/12}" height="${H-T-B}" fill="transparent"><title>${E("Four weeks from "+md(s.from)+": "+(s.v==null?"only "+s.n+" first calls":Math.round(s.v)+"% of "+s.n+" people"))}</title></rect>`).join("")}</svg></div>`}
function draw(){const v=$("#view");if(!v||!D)return;const L=lines(),big=L.filter(l=>l.all.n>=30),bad=L.filter(l=>l.bad),cur=L.find(l=>l.line===sel)||bad[0]||big[0];
  if(!cur){v.innerHTML=ph("Marketing","Phone numbers","")+'<div class="card mut">There are too few calls to compare yet.</div>';return}sel=cur.line;
  const R=(D.reps||[]).filter(r=>r.line===cur.line&&(r.n>=10||r.n0>=10));
  v.innerHTML=ph("Marketing","Phone numbers","")
  +bad.map(l=>`<div class="card pl-m pl-w" role="status"><b>${E(tel(l.line))}${l.name?" ("+E(l.name)+")":""} reaches fewer new people than before.</b>
    <p>In the last ${RECENT} weeks ${pc(l.now.ok,l.now.n)}% of ${l.now.n} people talked with us on the first call. In the half year before it was ${pc(l.was.ok,l.was.n)}%.</p>
    <p>One common cause is that phones show the number as "Spam likely". This page cannot see that. To find out, call a few cell phones on AT&amp;T, T-Mobile and Verizon that do not have the number saved. If one shows a warning, the number can be registered for free at <a href="https://www.freecallerregistry.com" target="_blank" rel="noopener">freecallerregistry.com</a>, which passes it on to the companies that make these labels.</p></div>`).join("")
  +`<div class="card pl-m"><p class="mut sml" style="margin:0 0 12px">Only the first call to each person counts. "Reached" means the call lasted a minute or longer, so short talks and voicemails are left out, and a long voicemail can count.</p>
   <div class="tw"><table><thead><tr><th>Number</th><th class="pl-n">Last ${RECENT} weeks</th><th class="pl-n">Half year before</th><th></th></tr></thead><tbody>${big.map(l=>`<tr${l.line===sel?' class="pl-on"':""}><td><button class="pl-k" data-act="phlpick" data-l="${l.line}"${l.line===sel?' aria-current="true"':""}>${E(tel(l.line))}</button><br><span class="mut sml">${E(l.name)}</span></td><td class="pl-n">${l.now.n<10?'<span class="mut">too few</span>':`${pc(l.now.ok,l.now.n)}% <span class="mut sml">of ${l.now.n}</span>`}</td><td class="pl-n">${l.was.n<10?'<span class="mut">too few</span>':`${pc(l.was.ok,l.was.n)}% <span class="mut sml">of ${l.was.n}</span>`}</td><td>${l.bad?'<span class="bdg pl-b">Fell</span>':""}</td></tr>`).join("")}</tbody></table></div></div>
   <div class="card"><h3 style="margin:0 0 8px">${E(tel(cur.line))}: new people reached by the first call</h3>${chart(cur)}
   ${R.length?`<div class="tw" style="margin-top:12px"><table><thead><tr><th>Who called</th><th class="pl-n">Last ${RECENT} weeks</th><th class="pl-n">Half year before</th></tr></thead><tbody>${R.map(r=>`<tr><td>${E(r.rep)}</td><td class="pl-n">${show(pc(r.ok,r.n))} <span class="mut sml">of ${r.n}</span></td><td class="pl-n">${show(pc(r.ok0,r.n0))} <span class="mut sml">of ${r.n0}</span></td></tr>`).join("")}</tbody></table></div><p class="mut sml">When everybody reaches fewer people from the same number, the cause is more likely the number or the leads than one person.</p>`:""}</div>`}
async function load(){const v=$("#view");if(!v)return;v.innerHTML=ph("Marketing","Phone numbers","")+'<p class="mut">Loading…</p>';
  try{const r=await restCall("crm_line_reach",{},true);if((location.hash||"").slice(1).split("/")[0]!=="phonelines")return;D={names:{},weeks:[],reps:[],...r};draw()}
  catch(e){v.innerHTML=ph("Marketing","Phone numbers","")+`<p role="alert">${E(e.message||"The page could not load.")}</p>`}}
VIEWS.phonelines=load;
ACT.phlpick=el=>{sel=el.dataset.l;draw()};
const st=document.createElement("style");st.textContent=".pl-k{border:0;background:none;padding:0;font:inherit;color:var(--accent,#2a78d6);cursor:pointer;white-space:nowrap}.pl-k:hover,.pl-k:focus-visible{text-decoration:underline}#view .card.pl-m{margin-bottom:14px}.pl-n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.pl-w{border-left:4px solid var(--bad,#c0392b)}.pl-w p{margin:6px 0 0;max-width:75ch}.pl-b{background:var(--bad,#c0392b);color:#fff}.pl-on td{background:rgba(42,120,214,.09)}.pl-c svg{width:100%;max-width:820px;height:auto;display:block}.pl-c text{font-size:12px;fill:currentColor;opacity:.75}.pl-c .pl-e{font-weight:600;opacity:1}.pl-g{stroke:currentColor;opacity:.15}.pl-l{fill:none;stroke:#2a78d6;stroke-width:2}.pl-p{fill:#2a78d6}@media(max-width:600px){.pl-c{overflow-x:auto}.pl-c svg{min-width:520px}}";
document.head.appendChild(st);
if((location.hash||"").replace("#","").split("/")[0]==="phonelines"&&$("#view")&&typeof BOOT!=="undefined"&&BOOT)setTimeout(()=>{try{route()}catch(_){}},50);
})();
