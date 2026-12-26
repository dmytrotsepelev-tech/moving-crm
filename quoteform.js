/* Quote form (Dec 26, 2026), like the lead forms of HubSpot, GoHighLevel and Supermove.
   Customer page ?quote=1 (&src=<our source> &ref=<partner>): name, phone, move date, size, from, to. It becomes a lead like every other one
   (crm_intake_lead), and the customer can go on to add the item list. Closed until an admin turns it on.
   Office page Marketing, Quote form: the switch, a link and a QR code for each source or partner, the code for the website, and what each link brought. */
(function(){
"use strict";
const E=s=>esc(s==null?"":String(s)),day=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});

/* ---------- customer page ---------- */
const CSS=`.qf{--b:#306eba;--ln:#d5dce4;--mu:#5d6875;color:#1d2733;font-size:16px;line-height:1.45;max-width:620px;margin:0 auto;padding:0 16px 48px}.qf *{box-sizing:border-box}
.qf header{display:flex;align-items:center;gap:12px;padding:14px 0;border-bottom:1px solid var(--ln)}.qf header img{height:40px;width:auto;max-width:180px;object-fit:contain}.qf header a{margin-left:auto;color:var(--b);font-weight:600;text-decoration:none;white-space:nowrap}
.qf h1{font-size:26px;font-weight:600;margin:22px 0 4px}.qf p{margin:0 0 12px}.qf .mu{color:var(--mu);font-size:14px}
.qf form{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:18px}.qf label{display:block;font-size:14px;font-weight:600;color:inherit;min-width:0}.qf .w{grid-column:1/-1}
.qf input:not([type=checkbox]),.qf select,.qf textarea{display:block;width:100%;margin-top:5px;font:inherit;font-weight:400;font-size:16px;color:#1d2733;background:#fff;border:1px solid #b8c3cf;border-radius:8px;padding:11px 12px;min-height:46px}.qf textarea{min-height:76px;resize:vertical}
.qf .ck{display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:8px;font-weight:400;margin-top:8px}.qf .ck input{width:18px;height:18px;margin:0}
.qf button,.qf .go{display:flex;align-items:center;justify-content:center;width:100%;min-height:50px;border:0;border-radius:8px;background:var(--b);color:#fff;font:inherit;font-weight:600;cursor:pointer;text-decoration:none}.qf button[disabled]{opacity:.55}
.qf :focus-visible{outline:2px solid var(--b);outline-offset:2px}.qf .er{color:#b3261e;font-weight:600;margin:0}.qf .er:empty{display:none}.qf .hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
@media(max-width:520px){.qf form{grid-template-columns:1fr}.qf h1{font-size:23px}}`;
async function page(){
  const st=document.createElement("style");st.textContent=CSS;document.head.appendChild(st);
  const root=$("#root"),q=new URLSearchParams(location.search),get=k=>String(q.get(k)||"").slice(0,80);let d={},busy=false;
  document.title="Get a moving quote";
  try{d=await restCall("crm_quote_form",{action:"get",p:{by:get("by")}},false)||{}}catch(_){}
  const C=DEF.company,name=d.name||C.name,tel=d.phone||C.phone,call=`<a href="tel:${E(String(tel).replace(/[^\d+]/g,""))}">${E(tel)}</a>`;
  const top=`<header><img src="logo.png" alt="${E(name)}">${call}</header>`;
  if(!d.on){root.innerHTML=`<div class="qf">${top}<h1>Please call us for a quote</h1><p>The online form is closed right now. Call us at ${call}.</p></div>`;return}
  const sizes=plist(DEF.sizes).map(x=>x[0]).filter(x=>!/\(Large\)/.test(x)),link=(u,t)=>/^https:\/\//.test(u||"")?`<a href="${E(u)}" target="_blank" rel="noopener">${t}</a>`:"";
  const rules=[link(d.terms,"Terms"),link(d.privacy,"Privacy policy")].filter(Boolean).join(" · ");
  root.innerHTML=`<div class="qf">${top}<main><h1>Get a moving quote</h1>${d.friend?`<p><b>${E(d.friend)} moved with us and thought of you.</b></p>`:""}<p>It takes about a minute. We will contact you with your price.</p>
   <form novalidate><label>Your name<input name="name" autocomplete="name" maxlength="80" required></label><label>Phone number<input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" required></label>
   <label class="w">Email (optional)<input name="email" type="email" autocomplete="email" maxlength="120"></label>
   <label>Moving from<input name="from" autocomplete="off" maxlength="160" placeholder="City or ZIP code"></label><label>Moving to<input name="to" autocomplete="off" maxlength="160" placeholder="City or ZIP code"></label>
   <div><label>Move date<input name="date" type="date" min="${day()}"></label><label class="ck"><input type="checkbox" name="nodate">I do not know yet</label></div>
   <label>Size of the move<select name="size"><option value="">Choose a size</option>${sizes.map(x=>`<option>${E(x)}</option>`).join("")}</select></label>
   <label class="w">Anything we should know? (optional)<textarea name="notes" maxlength="1000" placeholder="Stairs, a piano, storage"></textarea></label>
   <div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
   <p class="er w" role="alert"></p><div class="w"><button type="submit">Get my quote</button><p class="mu" style="margin-top:10px">By sending this form you agree that ${E(name)} may call, text or email you about your move. Message and data rates may apply. Reply STOP to stop texts.${rules?"<br>"+rules:""}</p></div></form></main></div>`;
  const f=root.querySelector("form"),er=f.querySelector(".er"),bad=(m,k)=>{er.textContent=m;if(k)f.elements[k].focus()};
  f.elements.nodate.onchange=()=>{f.elements.date.disabled=f.elements.nodate.checked;if(f.elements.nodate.checked)f.elements.date.value=""};
  f.onsubmit=async ev=>{ev.preventDefault();if(busy)return;er.textContent="";const v=k=>f.elements[k].value.trim();
    if(v("name").length<2)return bad("Please type your name.","name");
    if(v("phone").replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"").length!==10)return bad("Please type a phone number with 10 digits.","phone");
    if(!v("date")&&!f.elements.nodate.checked)return bad("Please pick a move date, or tick “I do not know yet”.","date");
    const b=f.querySelector("button");busy=true;b.disabled=true;b.textContent="Sending…";
    try{const r=await restCall("crm_quote_form",{action:"send",p:{name:v("name"),phone:v("phone"),email:v("email"),from:v("from"),to:v("to"),date:v("date"),size:v("size"),notes:v("notes"),website:v("website"),source:get("src"),ref:get("ref"),by:get("by")}},false)||{};
      root.querySelector("main").innerHTML=`<h1 tabindex="-1">Thank you, ${E(v("name").split(/\s+/)[0])}</h1><p>We have your request${r.quote?` (number ${E(r.quote)})`:""} and will contact you soon. You can also call us at ${call}.</p>${/^[0-9a-f-]{36}$/i.test(r.list||"")?`<p>Want an exact price sooner? Add your furniture and boxes now. It takes a few minutes.</p><a class="go" href="?i=${E(r.list)}">Add my items</a>`:""}`;
      root.querySelector("h1").focus();scrollTo(0,0)}
    catch(e){busy=false;b.disabled=false;b.textContent="Get my quote";bad(String(e&&e.message||"The form could not be sent. Please try again or call us."))}}}
if(window.__quoteForm){page();return}

/* ---------- office page ---------- */
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
let D=null,src="",ref="";
const base=()=>String((SET.company||{}).portal_base||location.origin+location.pathname).replace(/[?#].*$/,"");
const url=()=>base()+"?quote=1"+(src?"&src="+encodeURIComponent(src):"")+(ref?"&ref="+encodeURIComponent(ref):"");
const lib=()=>window.qrcode?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement("script");s.src="qrlib.js?v=1";s.onload=ok;s.onerror=()=>no(new Error("The QR code could not load. Check the connection."));document.head.appendChild(s)});
async function code(){await lib();const q=window.qrcode(0,"M");q.addData(url());q.make();return q}
async function paint(){const u=$("#qf_u"),h=$("#qf_e"),b=$("#qf_q");if(!u)return;u.value=url();h.value=`<iframe src="${url().replace(/&/g,"&amp;")}" title="Get a moving quote" style="width:100%;height:900px;border:0"></iframe>`;
  try{const q=await code();if($("#qf_q")===b)b.innerHTML=q.createSvgTag({cellSize:4,margin:16,scalable:true})}catch(e){b.textContent=e.message}}
function draw(){const v=$("#view");if(!v||!D)return;const L=D.rows||[],a=D.admin;
  v.innerHTML=ph("Marketing","Quote form",`<a class="btn" href="${E(base())}?quote=1" target="_blank" rel="noopener">Open the form</a>`)+`<div class="qfo"><div class="card"><h3>The form is ${D.on?"on":"off"}</h3>
    <p class="mut">${D.on?"Each filled form becomes a new lead right away, the same as a lead from the website. Your automatic messages for new leads also go to these customers.":"Customers who open the link are asked to call. When it is on, each filled form becomes a new lead, and your automatic messages for new leads also go to these customers."}</p>
    ${a?`<button class="btn${D.on?"":" pri"}" data-act="qfon">${D.on?"Turn off":"Turn on"}</button>
    <details style="margin-top:16px"><summary>Links to your terms and privacy policy</summary><p class="mut sml">Phone companies ask for both on a form that collects cell numbers. They show under the button.</p><label>Terms<input id="qf_t" type="url" placeholder="https://" value="${E(D.terms)}"></label><label style="margin-top:8px">Privacy policy<input id="qf_p" type="url" placeholder="https://" value="${E(D.privacy)}"></label><button class="btn" data-act="qfsave" style="margin-top:10px">Save links</button></details>`:'<p class="mut sml">Only an admin can turn it on.</p>'}</div>
   <div class="card"><h3>Link and QR code</h3><p class="mut">Pick where you will use it. The lead gets that source, so your reports show what it brought.</p><div class="qf-g"><div>
    <label>Source<select data-chg="qfsrc"><option value="">Your Website</option>${(BOOT.sources||[]).filter(x=>x!=="Your Website").map(x=>`<option${x===src?" selected":""}>${E(x)}</option>`).join("")}</select></label>
    <label style="margin-top:10px">Partner (optional)<input data-chg="qfref" maxlength="80" value="${E(ref)}" placeholder="Who sends you the customer"></label>
    <label style="margin-top:10px">Link<input id="qf_u" readonly></label><div class="qf-b"><button class="btn pri" data-act="qfcopy" data-k="u">Copy link</button><button class="btn" data-act="qfpng">Save QR code</button></div>
    <details style="margin-top:14px"><summary>Put the form on your website</summary><textarea id="qf_e" readonly rows="4" style="width:100%;margin-top:8px" aria-label="Website code"></textarea><button class="btn" data-act="qfcopy" data-k="e" style="margin-top:8px">Copy code</button></details></div><div id="qf_q" class="qf-q" role="img" aria-label="QR code of the link"></div></div></div>
   <div class="card qf-w"><h3>What each link brought, last 12 months</h3>${L.length?`<div class="tw"><table><thead><tr><th>Source</th><th>Partner</th><th style="text-align:right">Leads</th><th style="text-align:right">Booked</th><th>Last one</th></tr></thead><tbody>${L.map(r=>`<tr><td>${E(r.src||"")}</td><td>${E(r.ref||"")}</td><td style="text-align:right">${+r.n}</td><td style="text-align:right">${+r.won}</td><td>${sdate(new Date(r.last).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}))}</td></tr>`).join("")}</tbody></table></div>`:'<p class="mut">Nobody has filled in the form yet.</p>'}</div></div>`;
  paint()}
VIEWS.quoteform=async()=>{const v=$("#view");if(!v)return;v.innerHTML=ph("Marketing","Quote form","")+'<p class="mut">Loading…</p>';
  try{D=await restCall("crm_quote_form_office",{p:{}},true)}catch(e){v.innerHTML=ph("Marketing","Quote form","")+`<p role="alert">${E(e.message||"The page could not load.")}</p>`;return}
  if((location.hash||"").slice(1).split("/")[0]==="quoteform")draw()};
const save=async(el,p,msg)=>{el.disabled=true;try{D=await restCall("crm_quote_form_office",{p:{action:"save",...p}},true);draw();toast(msg)}catch(e){el.disabled=false;fail(e)}};
ACT.qfon=el=>save(el,{on:!D.on},D.on?"The form is off.":"The form is on.");
ACT.qfsave=el=>save(el,{terms:$("#qf_t").value.trim(),privacy:$("#qf_p").value.trim()},"Saved");
ACT.qfcopy=async el=>{const f=$("#qf_"+el.dataset.k);try{await navigator.clipboard.writeText(f.value);toast("Copied")}catch(_){f.focus();f.select();toast("Press Ctrl+C to copy")}};
ACT.qfpng=async()=>{try{const q=await code(),n=q.getModuleCount(),m=4,s=Math.max(8,Math.floor(1200/(n+2*m))),c=document.createElement("canvas"),x=c.getContext("2d");c.width=c.height=(n+2*m)*s;x.fillStyle="#fff";x.fillRect(0,0,c.width,c.width);x.fillStyle="#000";
  for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(q.isDark(r,k))x.fillRect((k+m)*s,(r+m)*s,s,s);
  const a=document.createElement("a");a.href=c.toDataURL("image/png");a.download="quote-form-"+((ref||src||"website").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"link")+".png";a.click()}catch(e){fail(e)}};
CHG.qfsrc=el=>{src=el.value;paint()};CHG.qfref=el=>{ref=el.value.trim();paint()};
/* Sales tab of a booked or finished job: the customer's own link for friends, and who came through it */
{const C={},prev=window.crmMissingCard,ok=o=>/^(booked|completed|closed)$/.test(o.status||"");
 const lk=o=>base()+"?quote=1&by="+C[o.id].code;
 const card=o=>{const c=C[o.id];if(!c||!c.on)return "";return `<div class="card" style="margin-bottom:16px"><h3 style="margin:0 0 8px;font-size:16px">Link for Friends</h3><p class="mut sml" style="margin:0 0 10px">When a friend asks for a quote with this link, you see who sent them.</p><div class="qf-b" style="margin:0"><button class="btn sm" data-act="qffr">Copy link</button></div>${c.came.length?`<div style="margin-top:12px"><b>Came through it</b>${c.came.map(x=>`<div><a href="#opp" data-act="qfopen" data-id="${E(x.id)}">#${E(x.q)} ${E(x.name||"")}</a> <span class="mut sml">${E(String(x.st||"").replace(/_/g," "))}</span></div>`).join("")}</div>`:""}</div>`};
 window.crmMissingCard=o=>{let h="";if(o&&o.id&&ok(o)){const c=C[o.id];if(!c||Date.now()-c.t>6e5){C[o.id]={...(c||{on:false,came:[]}),t:Date.now()};restCall("crm_quote_form_office",{p:{action:"friend",id:o.id}},true).then(r=>{C[o.id]={...r,came:r.came||[],t:Date.now()};const b=document.getElementById("qf_fr");if(b&&P.opp&&P.opp.id===o.id)b.innerHTML=card(o)}).catch(()=>{})}h=`<div id="qf_fr">${card(o)}</div>`}
  return h+(typeof prev==="function"?prev(o):"")};
 ACT.qffr=async()=>{const u=lk(P.opp);try{await navigator.clipboard.writeText(u);toast("Copied. Send it to the customer.")}catch(_){modal(`<h2>Link for Friends</h2><input readonly value="${E(u)}" style="width:100%" onfocus="this.select()">`)}};
 ACT.qfopen=el=>openOpp(el.dataset.id,"sales")}
const st=document.createElement("style");st.textContent=".qfo{display:grid;grid-template-columns:minmax(260px,1fr) 2fr;gap:16px;align-items:start}.qfo h3{margin:0 0 8px}.qf-w{grid-column:1/-1}.qf-g{display:grid;grid-template-columns:1fr 220px;gap:20px}.qf-g input,.qf-g select{width:100%}.qf-b{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.qf-q{background:#fff;border:1px solid var(--line);border-radius:8px;width:220px;height:220px;overflow:hidden;color:#444}.qf-q svg{width:100%;height:100%;display:block}@media(max-width:900px){.qfo,.qf-g{grid-template-columns:minmax(0,1fr)}}";
document.head.appendChild(st);
if((location.hash||"").replace("#","").split("/")[0]==="quoteform"&&$("#view")&&typeof BOOT!=="undefined"&&BOOT)setTimeout(()=>{try{route()}catch(_){}},50);
})();
