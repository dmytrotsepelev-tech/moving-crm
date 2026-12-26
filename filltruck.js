/* Fill the truck (Dec 26, 2026): Sales, "Fill the truck" (#filltruck), and a card on a long move's Sales tab. Like the load matching of long distance dispatch systems.
   A truck that comes home empty drives half its miles for nothing. This finds open jobs that go the other way (or the same way) within a few days of a long move.
   Places are the middle of the pickup's ZIP area (first three digits) or of the city, so miles are rough: enough to see a match, never used for a price.
   Reads crm_sales 'leads2' and the ZIP list. Nothing is sent, changed or priced here. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined"||!window.crmSalesHead)return;
const E=s=>esc(s==null?"":String(s)),here=()=>(location.hash||"").slice(1)==="filltruck";
const LEG=100,LOADED=.7,DETOUR=.2;
/* first three digits of a California ZIP: latitude, longitude */
const Z3={};"900 34.05 -118.27,901 34.05 -118.27,902 33.95 -118.35,903 33.96 -118.35,904 34.02 -118.48,905 33.83 -118.32,906 33.95 -118.06,907 33.85 -118.2,908 33.8 -118.16,910 34.18 -118.1,911 34.15 -118.13,912 34.16 -118.25,913 34.25 -118.6,914 34.19 -118.45,915 34.18 -118.32,916 34.17 -118.38,917 34.07 -117.75,918 34.08 -118.13,919 32.75 -116.97,920 33.1 -117.18,921 32.82 -117.14,922 33.8 -116.4,923 34.25 -117.3,924 34.12 -117.3,925 33.75 -117.2,926 33.62 -117.85,927 33.74 -117.85,928 33.87 -117.85,930 34.25 -119.1,931 34.43 -119.72,932 36.1 -119.3,933 35.37 -119.02,934 35.1 -120.5,935 34.75 -118.2,936 36.75 -119.7,937 36.75 -119.78,938 36.75 -119.78,939 36.6 -121.7,940 37.42 -122.2,941 37.77 -122.43,942 38.58 -121.49,943 37.43 -122.15,944 37.56 -122.31,945 37.85 -122.05,946 37.8 -122.24,947 37.87 -122.28,948 37.95 -122.34,949 38.08 -122.6,950 37.1 -121.85,951 37.32 -121.88,952 37.97 -121.3,953 37.55 -120.9,954 38.5 -122.75,955 40.7 -124.1,956 38.68 -121.3,957 38.55 -121.3,958 38.57 -121.47,959 39.3 -121.4,960 40.7 -122.3,961 39.3 -120.3".split(",").forEach(x=>{const a=x.split(" ");Z3[a[0]]=[+a[1],+a[2]]});
/* cities that the ZIP list does not have, or that lie far from the middle of their ZIP area */
const CITY={};"las vegas 36.17 -115.14,north las vegas 36.2 -115.12,henderson 36.04 -114.98,pahrump 36.21 -115.98,boulder city 35.98 -114.83,reno 39.53 -119.81,sparks 39.53 -119.75,carson city 39.16 -119.77,fernley 39.61 -119.25,phoenix 33.45 -112.07,mesa 33.42 -111.83,tempe 33.43 -111.94,gilbert 33.35 -111.79,chandler 33.31 -111.84,scottsdale 33.49 -111.93,buckeye 33.37 -112.58,goodyear 33.44 -112.36,surprise 33.63 -112.37,peoria 33.58 -112.24,tucson 32.22 -110.97,lake havasu city 34.48 -114.32,bullhead city 35.15 -114.57,kingman 35.19 -114.05,prescott valley 34.61 -112.32,prescott 34.54 -112.47,portland 45.52 -122.68,seattle 47.61 -122.33,salt lake city 40.76 -111.89,denver 39.74 -104.99,boise 43.62 -116.2,las cruces 32.32 -106.76,dallas 32.78 -96.8,discovery bay 37.91 -121.6,laguna woods 33.61 -117.73,mountain house 37.78 -121.54,hidden valley lake 38.81 -122.56,cameron park 38.67 -120.99,oak hills 34.38 -117.43,el centro 32.79 -115.56,calexico 32.68 -115.5,brawley 32.98 -115.53,holtville 32.81 -115.38,imperial 32.85 -115.57,palmdale 34.58 -118.12,barstow 34.9 -117.02,san luis obispo 35.28 -120.66,santa barbara 34.42 -119.7,napa 38.3 -122.29,tahoe city 39.17 -120.14,south lake tahoe 38.94 -119.98,truckee 39.33 -120.18,sonora 37.98 -120.38".split(",").forEach(x=>{const m=x.match(/^(.*) (\S+) (\S+)$/);CITY[m[1]]=[+m[2],+m[3]]});
let C3=null;
async function cities(){if(C3)return;const r=await fetch("zips-ca.json?v=1");if(!r.ok)throw new Error("The ZIP code list could not load");const z=await r.json(),n={};
  Object.keys(z).forEach(k=>{const c=String(z[k][2]).toLowerCase(),p=k.slice(0,3);(n[c]=n[c]||{})[p]=(n[c][p]||0)+1});
  C3={};Object.keys(n).forEach(c=>{C3[c]=Object.keys(n[c]).sort((a,b)=>n[c][b]-n[c][a])[0]})}
const place=(city,addr)=>{const c=String(city||"").trim().toLowerCase().replace(/,.*$/,"").replace(/\s+/g," ");if(CITY[c])return CITY[c];
  const m=String(addr||"").match(/\b(9[0-6]\d)\d\d(?:-\d{4})?\W*(?:usa|united states)?\W*$/i);return m&&Z3[m[1]]||Z3[C3[c]]||null};
/* road miles, roughly: a straight line and a tenth */
const mi=(a,b)=>{const r=Math.PI/180,h=Math.sin((b[0]-a[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((b[1]-a[1])*r/2)**2;return 3959*2*Math.asin(Math.sqrt(h))*1.1};
const gap=(a,b)=>Math.round((Date.parse(b.service_date)-Date.parse(a.service_date))/864e5);
const num10=v=>String(v||"").replace(/\D/g,"").slice(-10);
/* back: loaded there and back. way: both loads on one truck, with a small detour */
function match(a,b){if(a.id===b.id||num10(a.phone).length===10&&num10(a.phone)===num10(b.phone))return null;
  const e1=mi(a.q,b.p),e2=mi(b.q,a.p),load=(a.L+b.L)/(a.L+b.L+e1+e2);if(load>=LOADED)return{k:"back",load,empty:Math.round(e1+e2)};
  const max=Math.max(a.L,b.L),lo=Math.min(mi(a.p,b.p),1e9),en=mi(a.q,b.q),ab=mi(a.p,b.p)+mi(b.p,a.q)+en,ba=mi(b.p,a.p)+mi(a.p,b.q)+en,ab2=lo+b.L+en,ba2=lo+a.L+en,x=Math.min(ab,ba,ab2,ba2)-max;
  return x<=max*DETOUR?{k:"way",x:Math.max(0,Math.round(x))}:null}
const D={rows:null,at:0,p:null,miss:0};
async function bucket(b){const out=new Map();for(let off=0;off<2000;){const d=await restCall("crm_sales",{action:"leads2",p:{bucket:b,sort:"service",limit:200,offset:off,rep:"",status:"",lead_status:"",source:"",q:""}},true),L=(d&&d.rows)||[];L.forEach(r=>out.set(r.id,r));off+=L.length;if(!L.length||off>=num(d.total))break}return [...out.values()]}
function load(force){if(D.p)return D.p;if(!force&&D.rows&&Date.now()-D.at<6e5)return Promise.resolve();
  return D.p=(async()=>{const [,a,b]=await Promise.all([cities(),bucket("booked"),bucket("active")]);let miss=0;
    D.rows=[...a,...b].filter(r=>r.service_date&&r.service_date>=BOOT.today&&/^(booked|opportunity|lead)$/.test(r.status)&&isLDMove(r)).map(r=>({...r,p:place(r.origin_city,r.origin_address),q:place(r.dest_city,"")})).filter(r=>{if(!r.p||!r.q){miss++;return false}r.L=mi(r.p,r.q);return r.L>=LEG});
    D.miss=miss;D.at=Date.now()})().finally(()=>{D.p=null})}
const near=(a,L,days)=>L.map(b=>{const g=gap(a,b);if(Math.abs(g)>days)return null;const m=match(a,b);return m?{...m,g,b}:null}).filter(Boolean).sort((x,y)=>(y.b.status==="booked")-(x.b.status==="booked")||(x.k>y.k?1:x.k<y.k?-1:0)||(x.k==="back"?y.load-x.load:x.x-y.x));
const cap=s=>String(s||"").toLowerCase().replace(/(^|[\s-])[a-z]/g,m=>m.toUpperCase());
const route2=r=>E(cap(r.origin_city)||"?")+" to "+E(cap(r.dest_city)||"?"),job=r=>`<a href="#" data-act="open" data-id="${E(r.id)}">#${E(r.quote_number)} ${E(r.customer_name)}</a>`;
const when=g=>g===0?"same day":Math.abs(g)+(Math.abs(g)===1?" day ":" days ")+(g>0?"later":"earlier");
const fit=m=>m.k==="back"?`<b>${Math.round(m.load*100)}%</b> of the miles loaded<small>goes back, about ${m.empty} miles empty</small>`:`<b>Same way</b><small>${m.x<15?"on the route":"about "+m.x+" extra miles"}</small>`;
const vol=r=>num(r.volume)>0?Math.round(r.volume)+" cu ft":"size not known";
const S={days:3,all:false};
const jobRow=(m,a)=>`<tr><td class="nw">${sdate(m.b.service_date)}<small>${when(m.g)}</small></td><td><b>${job(m.b)}</b> ${bdg(m.b.status)}<small>${route2(m.b)}</small></td><td>${fit(m)}</td><td>${vol(m.b)}${m.k==="way"&&num(a.volume)>0&&num(m.b.volume)>0?`<small>${Math.round(num(a.volume)+num(m.b.volume))} together</small>`:""}</td><td>${E(m.b.sales_rep||"Not assigned")}</td><td class="r">${num(m.b.est_total)?money(m.b.est_total):"no price yet"}</td></tr>`;
function draw(){if(!here())return;const v=$("#view");let h=window.crmSalesHead("filltruck",'<button class="btn" data-act="ftre">Check again</button>');
  if(!D.rows){v.innerHTML=h+'<p class="mut">Loading…</p>';return}
  const bk=D.rows.filter(r=>r.status==="booked"),op=D.rows.filter(r=>r.status!=="booked"),byDate=(a,b)=>a.service_date<b.service_date?-1:a.service_date>b.service_date?1:0;
  h+=`<p class="mut ft-p">A truck that comes home empty drives half its miles for nothing. These open jobs go the other way, or the same way, close to the date of another long move. When the customer's date is flexible, offer the day that fits. Miles are rough, from the middle of the ZIP area.</p>
   <div class="ft-f"><label>Days between the two moves<select data-chg="ftd">${[[0,"Same day"],[1,"Up to 1"],[2,"Up to 2"],[3,"Up to 3"],[5,"Up to 5"],[7,"Up to 7"]].map(x=>`<option value="${x[0]}" ${x[0]===S.days?"selected":""}>${x[1]}</option>`).join("")}</select></label></div>
   <h3 class="ft-h">Booked long moves <span>${bk.length}</span></h3>`;
  h+=bk.sort(byDate).map(a=>{const L=near(a,op,S.days);return `<div class="ft-b"><p><b>${job(a)}</b> ${sdate(a.service_date)}, ${route2(a)}, about ${Math.round(a.L)} miles, ${vol(a)}</p>${L.length?`<div class="tw"><table class="ft-t"><thead><tr><th>Move date</th><th>Open job that fits</th><th>Fit</th><th>Size</th><th>Salesperson</th><th class="r">Estimate</th></tr></thead><tbody>${L.slice(0,8).map(m=>jobRow(m,a)).join("")}</tbody></table></div>`:'<p class="mut">No open job fits yet.</p>'}</div>`}).join("")||"<p>No booked long moves ahead.</p>";
  const P=[];op.forEach((a,i)=>op.slice(i+1).forEach(b=>{const g=gap(a,b);if(Math.abs(g)>S.days)return;const m=match(a,b);if(m&&m.k==="back"){const f=g>=0;P.push({a:f?a:b,b:f?b:a,g:Math.abs(g),m})}}));
  P.sort((x,y)=>byDate(x.a,y.a)||y.m.load-x.m.load);const sh=S.all?P:P.slice(0,30);
  h+=`<h3 class="ft-h">Open jobs that make a round trip together <span>${P.length}</span></h3><p class="mut ft-p">Neither is booked yet. Worth a call to both.</p>${P.length?`<div class="tw"><table class="ft-t"><thead><tr><th>Dates</th><th>One way</th><th>Back</th><th>Fit</th><th class="r">Both estimates</th></tr></thead><tbody>${sh.map(x=>`<tr><td class="nw">${sdate(x.a.service_date)}<small>${x.g?"and "+sdate(x.b.service_date):"same day"}</small></td>${[x.a,x.b].map(r=>`<td><b>${job(r)}</b> ${bdg(r.status)}<small>${route2(r)}, ${vol(r)}</small></td>`).join("")}<td>${fit(x.m)}</td><td class="r">${num(x.a.est_total)&&num(x.b.est_total)?money(num(x.a.est_total)+num(x.b.est_total)):"price missing"}</td></tr>`).join("")}</tbody></table></div>${P.length>sh.length?`<button class="btn" data-act="ftall" style="margin-top:10px">Show all ${P.length}</button>`:""}`:"<p>None within these days.</p>"}
   ${D.miss?`<p class="mut sml" style="margin-top:16px">${D.miss} long move${D.miss===1?" is":"s are"} not compared, because a city is missing or not on our map.</p>`:""}`;v.innerHTML=h}
/* for the Morning Briefing: matches within 3 days, by the booked move's date */
window.crmFillTruck=async()=>{await load();const op=D.rows.filter(r=>r.status!=="booked");return D.rows.filter(r=>r.status==="booked").sort((a,b)=>a.service_date<b.service_date?-1:1).flatMap(a=>near(a,op,3).slice(0,5).map(m=>({...m,a})))};
VIEWS.filltruck=async()=>{await reboot();if(!here())return;draw();if(!D.rows||Date.now()-D.at>12e4){try{await load(true)}catch(e){return fail(e)}draw()}};
CHG.ftd=el=>{S.days=+el.value;S.all=false;draw()};
ACT.ftall=()=>{S.all=true;draw()};
ACT.ftre=async el=>{el.disabled=true;try{await load(true)}catch(e){fail(e)}draw()};
/* the card on a long move */
function cardHtml(o){if(!D.rows)return "";const me=D.rows.find(r=>r.id===o.id);if(!me)return "";const L=near(me,me.status==="booked"?D.rows.filter(r=>r.status!=="booked"):D.rows,3);if(!L.length)return "";
  return `<h3>Fill the Truck <span class="mut" style="font-weight:400;font-size:12px">${L.length}</span></h3><ul class="ft-u">${L.slice(0,3).map(m=>`<li>${job(m.b)} ${m.b.status==="booked"?"<b>(booked)</b>":""}<small>${route2(m.b)}, ${sdate(m.b.service_date)}, ${m.k==="back"?Math.round(m.load*100)+"% of the miles loaded":"goes the same way"}</small></li>`).join("")}</ul><p class="mut sml" style="margin:8px 0 0">Within 3 days of this move. <a href="#filltruck">See all</a></p>`}
const prev=window.crmMissingCard;
window.crmMissingCard=o=>{const base=typeof prev==="function"?prev(o):"";if(!/^(lead|opportunity|booked)$/.test(o.status||"")||!isLDMove(o)||!o.service_date||o.service_date<BOOT.today)return base;
  if(!D.rows||Date.now()-D.at>6e5)load().then(()=>{const b=$("#ft_card");if(b&&b.dataset.id===o.id){b.innerHTML=cardHtml(o);b.hidden=!b.innerHTML}}).catch(()=>{});
  const c=cardHtml(o);return base+`<div class="st-card" id="ft_card" data-id="${E(o.id)}" ${c?"":"hidden"}>${c}</div>`};
const st=document.createElement("style");
st.textContent=`.ft-p{max-width:820px;margin:0 0 12px}.ft-f{margin:0 0 8px}.ft-f label{font-size:12px;color:var(--muted)}.ft-f label{display:inline-block}.ft-f select{display:block;width:170px;margin-top:3px}.ft-h{margin:22px 0 8px;font-size:16px}.ft-h span{font-weight:400;color:var(--muted)}.ft-b{margin:0 0 18px}.ft-b>p{margin:0 0 6px}.ft-t td{vertical-align:top}.ft-t small,.ft-u small{display:block;color:var(--muted)}.ft-u{margin:0;padding-left:18px;font-size:13px;line-height:1.5}.ft-u li+li{margin-top:6px}#ft_card[hidden]{display:none}
@media(max-width:700px){.ft-t thead{display:none}.ft-t tr{display:block;padding:10px 0;border-bottom:1px solid var(--line)}.ft-t td{display:block;border:0!important;padding:3px 10px!important;text-align:left!important}}`;
document.head.appendChild(st);
if($("#view")&&here()&&typeof route==="function"&&BOOT)route();
})();
