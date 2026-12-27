/* Reviews on the Estimate (#estreviews, Dec 27, 2026), like the testimonials of Proposify and PandaDoc: real customer reviews on the
   customer's estimate page. An admin picks them here; until then customers see nothing. The words are never changed: a long review ends
   with "..." and the name is shortened to the first name and one letter. Kept in the settings entry "portal" as portal.reviews
   (crm_portal_payload sends that entry to the customer page, portal.js draws it with crmCustReviews).
   Yelp reviews are left out on purpose: Yelp does not allow copying its reviews to other pages. */
(function(){
"use strict";
const SITE={google:"Google",facebook:"Facebook",bbb:"BBB",trustpilot:"Trustpilot"},MAX=6,LEN=420;
const ENT={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"},E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>ENT[c]);
const when=d=>{const m=/^(\d{4})-(\d{2})/.exec(d||"");return m?new Date(Date.UTC(+m[1],m[2]-1,1)).toLocaleDateString("en-US",{timeZone:"UTC",month:"long",year:"numeric"}):""};
const stars=n=>{const k=Math.max(0,Math.min(5,Math.round(+n||0)));return `<span role="img" aria-label="${k} of 5 stars" style="color:#b7791f;letter-spacing:1px">${"★".repeat(k)}${"☆".repeat(5-k)}</span>`};
const safe=u=>/^https:\/\//.test(u||"")?u:"";
/* the block on the customer's page; "" when nothing was picked */
window.crmCustReviews=function(p){
  const R=(p||{}).reviews,L=(Array.isArray(R)?R:[]).filter(r=>r&&r.text&&SITE[r.site]).slice(0,MAX);if(!L.length)return "";
  return `<div class="cp-card noprint" data-custrev><h2>What customers wrote</h2>${L.map((r,i)=>`<div style="padding:${i?"12px":"4px"} 0 12px;${i?"border-top:1px solid var(--ln)":""}">${stars(r.stars)}<div style="margin:4px 0;white-space:pre-line;overflow-wrap:anywhere">${E(r.text)}</div><div class="cp-sm"><b>${E(r.name)}</b> · ${safe(r.url)?`<a href="${E(r.url)}" target="_blank" rel="noopener">${SITE[r.site]}</a>`:SITE[r.site]}${when(r.date)?", "+when(r.date):""}</div></div>`).join("")}<div class="cp-sm">A few reviews picked by our office.</div></div>`};

if(typeof VIEWS==="undefined"||typeof ACT==="undefined"||typeof restCall==="undefined")return;
const here=()=>(location.hash||"").slice(1)==="estreviews",admin=()=>((BOOT||{}).me||{}).role==="admin";
const S={d:null,q:"",sel:[],n:30,run:0,busy:false};
const nm=s=>{const w=String(s||"").trim().split(/\s+/).filter(Boolean);return !w.length?"Customer":w.length>1?w[0]+" "+w[w.length-1][0].toUpperCase()+".":w[0]};
const cut=t=>{t=String(t||"").trim();if(t.length<=LEN)return t;const x=t.slice(0,LEN);return x.slice(0,Math.max(200,x.lastIndexOf(" ")))+"..."};
const pack=r=>({id:String(r.id),site:r.platform,name:nm(r.reviewer),stars:+r.rating,text:cut(r.comment),url:safe(r.url),date:String(r.date||"").slice(0,10)});
const live=()=>{const r=(SET.portal||{}).reviews;return Array.isArray(r)?r:[]};
const same=()=>JSON.stringify(live().map(r=>r.id))===JSON.stringify(S.sel.map(r=>r.id));
const head=()=>ph("Marketing","Reviews on the Estimate","");
function rows(){const q=S.q.toLowerCase();return (S.d.reviews||[]).filter(r=>r.id&&SITE[r.platform]&&+r.rating>=4&&String(r.comment||"").trim().length>=40&&(!q||(r.reviewer+" "+r.comment).toLowerCase().includes(q))).sort((a,b)=>String(b.date).localeCompare(String(a.date)))}
function draw(){
  const v=$("#view");if(!v||!here()||!S.d)return;const L=rows(),on=new Set(S.sel.map(r=>r.id)),A=admin(),n=live().length;
  v.innerHTML=head()+`<div class="card" style="margin-bottom:14px"><p style="margin:0 0 10px;max-width:80ch">${n?`Customers see ${n} review${n===1?"":"s"} on their estimate page now.`:"Customers see no reviews on their estimate page now."} Pick up to ${MAX}. They are shown in the customer's own words, with the first name and one letter.</p>
   <h3>What the customer sees</h3>${S.sel.length?`<div class="cp cr-p">${window.crmCustReviews({reviews:S.sel})}</div>`:`<p class="mut">Nothing picked yet.</p>`}
   ${A?`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn pri" data-act="crvsave" ${same()||S.busy?"disabled":""}>${S.sel.length?"Show These to Customers":"Show No Reviews"}</button>${S.sel.length?`<button class="btn" data-act="crvnone">Clear</button>`:""}</div>`:`<p class="mut sml">Only an admin can change this.</p>`}</div>
   <div class="card"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between"><h3 style="margin:0">Reviews with 4 or 5 stars</h3><input type="search" id="crvq" data-chg="crvq" aria-label="Search the reviews" placeholder="Search name or words" value="${E(S.q)}"></div>
   <p class="mut sml">Yelp reviews are not listed, because Yelp does not allow copying them to other pages.</p>
   ${L.length?L.slice(0,S.n).map(r=>`<label class="cr-r"><input type="checkbox" data-chg="crvpick" data-id="${E(r.id)}" ${on.has(String(r.id))?"checked":""} ${A?"":"disabled"}><span><b>${E(r.reviewer||"Customer")}</b> ${stars(r.rating)} <span class="mut sml">${SITE[r.platform]}, ${E(sdate(String(r.date).slice(0,10)))}</span><br>${E(cut(r.comment))}</span></label>`).join(""):`<p class="mut">No review matches.</p>`}
   ${L.length>S.n?`<button class="btn" data-act="crvmore">Show More</button>`:""}</div>`}
VIEWS.estreviews=async()=>{
  $$("#rail a,#nav a").forEach(a=>a.classList.remove("on"));const run=++S.run;S.sel=live().slice();S.q="";S.n=30;
  $("#view").innerHTML=head()+`<div class="card"><p class="mut">Loading the reviews...</p></div>`;
  try{const d=await restCall("crm_reputation",{action:"get",p:{}},true);if(run===S.run){S.d=d;draw()}}
  catch(e){if(run===S.run&&here())$("#view").innerHTML=head()+`<div class="card"><p>${E(friendly(e))}</p><button class="btn" data-act="crvagain">Try Again</button></div>`}};
Object.assign(CHG,{
  crvq:el=>{S.q=el.value.trim();S.n=30;draw()},
  crvpick:el=>{const id=el.dataset.id;
    if(!el.checked)S.sel=S.sel.filter(r=>r.id!==id);
    else if(S.sel.length>=MAX){el.checked=false;return toast("You can pick up to "+MAX+" reviews.",true)}
    else{const r=S.d.reviews.find(x=>String(x.id)===id);if(r)S.sel.push(pack(r))}
    draw();const f=$$('[data-chg="crvpick"]').find(x=>x.dataset.id===id);if(f){f.focus({preventScroll:true});f.scrollIntoView({block:"nearest"})}}});
Object.assign(ACT,{
  crvagain:()=>VIEWS.estreviews(),crvmore:()=>{S.n+=30;draw()},crvnone:()=>{S.sel=[];draw()},
  crvsave:async()=>{if(!admin()||S.busy)return;S.busy=true;draw();
    try{const v=Object.assign({},SET.portal||{},{reviews:S.sel});await api("setting_save",{key:"portal",value:v});SET.portal=v;toast(S.sel.length?"Customers see these reviews now":"Customers see no reviews now")}
    catch(e){fail(e)}finally{S.busy=false;draw()}}});
const st=document.createElement("style");st.textContent="#view #crvq{width:260px;max-width:100%}#view label.cr-r{display:flex;flex-direction:row;font-size:14px;color:inherit;gap:12px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--line);cursor:pointer}.cr-r input{margin-top:4px;flex:none;width:auto}.cr-r>span{min-width:0;overflow-wrap:anywhere}.cr-p{max-width:560px;background:transparent}.cr-p .cp-card{margin:0;color:#15201a}.cr-p h2{color:#15201a}";document.head.appendChild(st);
if(here()&&typeof BOOT!=="undefined"&&BOOT&&$("#view"))setTimeout(()=>{try{route()}catch(_){}},50);
})();
