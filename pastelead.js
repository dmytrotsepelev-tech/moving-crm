/* Paste a lead (Dec 26, 2026), like the email parsers of HubSpot, Pipedrive and Streak. In Create New Lead and New Opportunity: paste an email, a text or
   a lead notice, and the name, phone, email, move date, size, from, to and source go into the form. Only empty fields are filled, the salesperson checks
   them and presses Save as always. Everything is read on this computer. What is not clear is left out and named, never guessed. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof SET==="undefined")return;
const E=s=>esc(s==null?"":String(s)),MON="jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
const pad=n=>String(n).padStart(2,"0"),today=()=>(BOOT&&BOOT.today)||new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});
/* a date without a year is the next one to come */
function dates(t){const T=today(),out=[],add=(y,m,d,i)=>{m=+m;d=+d;if(!(m>=1&&m<=12&&d>=1&&d<=31))return;const named=y!=null&&y!=="";y=named?+y:+T.slice(0,4);if(y<100)y+=2000;let s=`${y}-${pad(m)}-${pad(d)}`;if(!named&&s<T)s=`${++y}-${pad(m)}-${pad(d)}`;
    const c=new Date(s+"T12:00:00Z");if(isNaN(c)||c.toISOString().slice(0,10)!==s||s<T||y>+T.slice(0,4)+2)return;out.push([i,s])};let m;
  const a=/\b(20\d\d)-(\d\d?)-(\d\d?)\b/g;while(m=a.exec(t))add(m[1],m[2],m[3],m.index);
  const b=/(?<![\d/.-])(\d\d?)[/.-](\d\d?)(?:[/.-](20\d\d|\d\d))?(?![\d/-])/g;while(m=b.exec(t))if(m[3]||/\//.test(m[0]))add(m[3],m[1],m[2],m.index);
  const c=new RegExp("\\b("+MON+")[a-z]*\\.?\\s+(\\d\\d?)(?:st|nd|rd|th)?(?:,?\\s+(20\\d\\d))?\\b","gi");while(m=c.exec(t))add(m[3],MON.split("|").indexOf(m[1].toLowerCase())+1,m[2],m.index);
  const d=new RegExp("\\b(\\d\\d?)(?:st|nd|rd|th)?\\s+(?:of\\s+)?("+MON+")[a-z]*\\.?(?:,?\\s+(20\\d\\d))?\\b","gi");while(m=d.exec(t))add(m[3],MON.split("|").indexOf(m[2].toLowerCase())+1,m[1],m.index);
  return out.sort((x,y)=>x[0]-y[0]).map(x=>x[1])}
const clean=s=>String(s||"").replace(/[*_`<>|]+/g," ").replace(/\s+/g," ").trim().replace(/^[\s:,;.\-–]+|[\s:,;\-–]+$/g,"").replace(/\.$/,"");
const PH=/(?<!\d)(?:\+?1[\s.-]?)?\(?([2-9]\d{2})\)?[\s.-]{0,3}([2-9]\d{2})[\s.-]?(\d{4})(?!\d)/;
const nice=s=>s===s.toLowerCase()||s===s.toUpperCase()?s.toLowerCase().replace(/(^|[\s'-])([a-z])/g,(m,a,b)=>a+b.toUpperCase()):s;
const names=s=>s.split(" ").map(w=>w.length>1&&(w===w.toLowerCase()||w===w.toUpperCase())?nice(w):w).join(" ");
const town=s=>nice(s).replace(/(,\s*)([a-z]{2})(?=\s*(?:\d{5}|$))/gi,(m,a,b)=>a+b.toUpperCase());
const isName=s=>/^[\p{L}][\p{L}.'’ -]{1,59}$/u.test(s)&&s.split(" ").length<=5&&!/\b(quote|lead|moving|furniture|request|bedroom|house|apartment|email|phone|customer|new|movers?|date|from)\b/i.test(s);
function size(t){const L=plist(SET.sizes).map(x=>x[0]),low=t.toLowerCase();
  const hit=L.filter(x=>x.length>6&&low.includes(x.toLowerCase())).sort((a,b)=>b.length-a.length)[0];if(hit)return {v:hit};
  const n=(/\b([1-5]|one|two|three|four|five)[\s-]*(?:\+\s*)?(?:bed(?:room)?s?|br|bdrm?s?|bd)\b/i.exec(t)||[])[1];
  if(n){const k={one:1,two:2,three:3,four:4,five:5}[n.toLowerCase()]||+n,kind=/\b(apartment|apt|condo|flat)\b/i.test(t)?"Apartment":/\b(house|home|townhouse|townhome|single family)\b/i.test(t)?"House":"";
    const f=kind&&L.find(x=>x.toLowerCase()===`${k} bedroom ${kind}`.toLowerCase());return f?{v:f}:{ask:`${k} bedroom${k>1?"s":""}`}}
  if(/\bstudio\b/i.test(t)){const f=L.find(x=>/^studio/i.test(x));if(f)return {v:f}}return {}}
/* read the pasted text: first the "Name: value" lines, then the usual shapes in running text */
function read(raw){
  const t=String(raw||"").replace(/\r/g,"").replace(/\u00a0/g," ").slice(0,8000),K={},r={},LB=/^\s*[*•-]?\s*([A-Za-z][A-Za-z /_'’-]{0,34}?)\s*(?:\*+)?\s*[:=\t]\s*(.+)$/;
  const lines=t.split("\n");lines.forEach((l,i)=>{let m=LB.exec(l);if(!m){const h=/^\s*([A-Za-z][A-Za-z /_-]{1,34}?)\s*:\s*$/.exec(l);if(h&&lines[i+1]&&!/:\s*$/.test(lines[i+1])&&!LB.test(lines[i+1]))m=[0,h[1],lines[i+1]]}if(m){const k=m[1].toLowerCase().replace(/[^a-z]+/g," ").trim();const v=clean(m[2]);if(!(k in K)&&!(/^(from|to|cc|reply to)$/.test(k)&&/@/.test(v)))K[k]=v}});
  const lab=re=>{const k=Object.keys(K).find(x=>re.test(x)&&K[x]);return k?K[k]:""};
  const em=/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig,own=String((SET.company||{}).email||"").toLowerCase().split("@")[1]||"\n",ems=[...(lab(/^(customer |contact |your )?e ?mail( address)?$/)+"\n"+t).matchAll(em)].map(x=>x[0]).filter(x=>x.toLowerCase().split("@")[1]!==own&&!/^(no-?reply|notifications?|leads?|donotreply)@/i.test(x));
  if(ems[0])r.email=ems[0].toLowerCase();
  const mine=String((SET.company||{}).phone||"").replace(/\D/g,"").slice(-10),ph=[...(lab(/phone|mobile|^cell|^tel/)+"\n"+t).matchAll(new RegExp(PH.source,"g"))].map(x=>x[1]+x[2]+x[3]).find(x=>x!==mine);
  if(ph)r.phone=`(${ph.slice(0,3)}) ${ph.slice(3,6)}-${ph.slice(6)}`;
  let n=lab(/^(full |customer |client |contact |your |lead )?name$|^customer$|^client$/);const fn=lab(/^first( name)?$/),ln=lab(/^last( name)?$/);if(!n&&fn)n=clean(fn+" "+ln);
  if(!n||!isName(n)){n="";for(const re of [/\bnew (?:lead|customer|request)\s*[:\-–]\s*([^,(\n\d]{2,60})/i,/\b(?:my name is|name'?s|this is|i am|i'm)\s+(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+){0,2})/u]){const m=re.exec(t);if(m&&isName(clean(m[1]))){n=clean(m[1]);break}}}
  if(n)r.name=names(n);
  const dl=lab(/^(preferred |requested |desired |estimated |target )?(mov(e|ing) ?(date|day|on)|date of (the )?move|service date|when)$/)||lab(/^date$/);
  let D=dl?dates(dl):[];if(!D.length&&!dl){const m=/\b(?:mov(?:e|ing)|relocat\w+)\b[^\n]{0,60}/i.exec(t);D=m?dates(m[0]):[];if(!D.length){const all=dates(lines.filter(l=>!/\b(sent|received|submitted|created|on .* wrote)\b/i.test(l)).join("\n"));if(new Set(all).size===1)D=all}}
  if(D[0])r.date=D[0];else if(dl)r.askDate=dl;
  const stop=s=>clean(String(s).split(/(?:\.\s|\n|;| on | for | around | in (?:january|february|march|april|may|june|july|august|september|october|november|december))/i)[0]).slice(0,120);
  const place=(a,z)=>{let v=lab(new RegExp("^("+a+")( (address|location|city|zip|zip code))?$"));const c=lab(new RegExp("^("+a+") city$")),zp=lab(new RegExp("^("+a+") zip( code)?$")),st=lab(new RegExp("^("+a+") state$"));if(c)v=[c,[st,zp].filter(Boolean).join(" ")].filter(Boolean).join(", ");else if(v&&zp&&!v.includes(zp))v+=", "+zp;return v};
  let o=place("moving from|move from|from|origin|pick ?up|current|starting"),d=place("moving to|move to|to|destination|delivery|drop ?off|new|ending");
  if(!o||!d){const m=/\bfrom\s+([^\n]{2,80}?)\s+to\s+([^\n]{2,90})/i.exec(t.replace(/\bfrom\s+\S+@\S+/gi,""));if(m){const a=stop(m[1]),b=stop(m[2]);if(!o&&a&&!/^\d{1,4}$/.test(a)&&!/@|bedroom/i.test(a))o=a;if(!d&&b&&!/@|bedroom/i.test(b))d=b}}
  if(o)r.o_addr=town(o);if(d)r.d_addr=town(d);
  const s=size(lab(/size|bedrooms?|type of (home|move)|home type/)?lab(/size|bedrooms?/).replace(/^(\d)\+?$/,"$1 bedroom")+" "+lab(/type of (home|move)|home type|dwelling|property type/)+" "+t:t);if(s.v)r.size=s.v;else if(s.ask)r.askSize=s.ask;
  const src=lab(/^(lead |referral )?source$|^via$/),low=t.toLowerCase(),S=(BOOT.sources||[]);
  r.source=S.find(x=>x.toLowerCase()===src.toLowerCase())||S.filter(x=>x.length>4&&!/^(test|truck|website|flyers|other source|storages)$/i.test(x)&&low.includes(x.toLowerCase())).sort((a,b)=>b.length-a.length)[0]||"";
  if(!r.source)delete r.source;return r}
window.crmReadLead=read;

const NAME={name:"name",phone:"phone",email:"email",date:"move date",size:"size",o_addr:"from",d_addr:"to",source:"source"};
let later=null;                                                   /* New Opportunity: from and to are on steps 2 and 3 */
const box=()=>document.querySelector("#modal [data-wz=name]");
const put=(k,v)=>{const el=document.querySelector(`#modal [data-wz="${k}"]`);if(!el)return null;if(el.value&&el.value!==v)return false;
  if(el.tagName==="SELECT"&&![...el.options].some(o=>o.value===v||o.text===v))return null;el.value=v;el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));return true};
ACT.plopen=()=>{const p=document.getElementById("pl_p");if(p){p.hidden=!p.hidden;if(!p.hidden)p.querySelector("textarea").focus()}};
function fill(){const ta=document.getElementById("pl_t"),msg=document.getElementById("pl_m");if(!ta)return;const raw=ta.value;if(!raw.trim()){ta.focus();return}
  const r=read(raw),done=[],kept=[];later=null;
  const note=document.querySelector('#modal [data-wz="note"]');
  for(const k of ["name","phone","email","date","size","source","o_addr","d_addr"]){if(!r[k])continue;const x=put(k,r[k]);if(x)done.push(NAME[k]);else if(x===false)kept.push(NAME[k]);else if(/_addr$/.test(k)){(later=later||{})[k]=r[k];done.push(NAME[k])}}
  if(note&&!note.value.trim())put("note",raw.trim().slice(0,2000));
  const ask=[r.askSize?`the size (it says ${r.askSize}, apartment or house?)`:"",r.askDate?`the move date (it says “${r.askDate}”)`:"",!r.name?"the name":"",!r.phone&&!r.email?"the phone":""].filter(Boolean);
  msg.innerHTML=done.length?`Filled in: ${E(done.join(", "))}.${kept.length?` Kept what you typed: ${E(kept.join(", "))}.`:""}${ask.length?` Please check ${E(ask.join(", "))}.`:""} Check it, then save.`:kept.length?`Nothing new. Kept what you typed: ${E(kept.join(", "))}.`:"No name, phone or move details found in this text."}
ACT.plfill=fill;
function add(){const f=box();
  if(later){for(const k of ["o_addr","d_addr"])if(later[k]&&put(k,later[k])!==null)delete later[k];if(!Object.keys(later).length)later=null}
  if(!f){if(!document.querySelector("#modal .wz"))later=null;return}
  if(document.getElementById("pl"))return;const g=f.closest(".grid");if(!g)return;
  const d=document.createElement("div");d.id="pl";d.innerHTML=`<button type="button" class="btn sm" data-act="plopen">Paste a lead</button><div id="pl_p" hidden><label>Paste an email, a text or a lead notice<textarea id="pl_t" rows="5" maxlength="8000"></textarea></label><button type="button" class="btn sm pri" data-act="plfill">Fill in the form</button></div><div id="pl_m" class="sml" role="status"></div>`;g.before(d);
  d.querySelector("textarea").addEventListener("paste",()=>setTimeout(fill,0))}
let raf=0;new MutationObserver(()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;add()})}).observe(document.body,{childList:true,subtree:true});
const st=document.createElement("style");st.textContent="#pl{margin:0 0 12px}#pl_p{margin-top:8px;display:grid;gap:8px;justify-items:start}#pl_p[hidden]{display:none}#pl_p label{width:100%}#pl_p textarea{width:100%;resize:vertical}#pl_m:not(:empty){margin-top:8px}";
document.head.appendChild(st);
})();
