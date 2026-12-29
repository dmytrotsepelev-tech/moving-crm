/* ============ Documents panel, like Smart Moving's "Docs" on a job.
   Lists every document for the job with its status (Completed / Not Started / Needs new signature),
   opens it as a PDF, and has the ⋮ menu: Enable / Disable Signatures, Send Signature Request (or Send Document),
   Sign on this device. Sending goes by text from (619) 731-0745 and/or email from info@elitefurnituremoving.com.
   Owned by the "CRM customer service" chat. Uses the lead page's helpers from index.html and sales.js. ============ */
(function(){
if(typeof ACT==="undefined"||typeof VIEWS==="undefined")return;

const css=document.createElement("style");
css.textContent=`
#dcpanel{position:fixed;inset:0;z-index:72;display:none}#dcpanel.open{display:block}
#dcpanel .sh{position:absolute;inset:0;background:rgba(0,0,0,.45)}
#dcpanel .pn{position:absolute;top:0;right:0;bottom:0;width:min(420px,100vw);background:var(--panel);display:flex;flex-direction:column;box-shadow:-6px 0 24px rgba(0,0,0,.3)}
#dcpanel .hd{background:var(--accent);color:var(--accent-ink,#fff);padding:12px 16px;display:flex;align-items:center;font-weight:600;font-size:15px}
#dcpanel .hd button{margin-left:auto;background:none;border:0;color:inherit;font-size:22px;cursor:pointer;line-height:1}
#dcpanel .bd{flex:1;overflow:auto;padding:12px 16px}#dcpanel .ft{border-top:1px solid var(--line);padding:10px 16px;display:flex;gap:8px;justify-content:flex-end}
#dcpanel .grp{font-weight:600;font-size:13px;margin:10px 0 6px}
#dcpanel .dc{display:flex;gap:10px;align-items:flex-start;padding:9px 4px;border-radius:6px;position:relative}
#dcpanel .dc:hover{background:var(--accent-soft,rgba(0,0,0,.04))}
#dcpanel .dc .ic{width:30px;height:36px;border:1px solid var(--line);border-radius:4px;flex:none;display:flex;align-items:center;justify-content:center;color:var(--muted)}
#dcpanel .dc a.t{font-weight:600;color:inherit;text-decoration:none}#dcpanel .dc a.t:hover{text-decoration:underline}
#dcpanel .st{display:inline-block;font-size:11px;font-weight:700;padding:1px 6px;border-radius:4px;margin-top:3px}
#dcpanel .st.g{background:#1e9e55;color:#fff}#dcpanel .st.n{background:var(--line);color:inherit}#dcpanel .st.y{background:#e0a100;color:#111}#dcpanel .st.o{background:transparent;border:1px solid var(--line);color:var(--muted)}
#dcpanel .km{margin-left:auto;background:none;border:0;font-size:20px;cursor:pointer;color:var(--accent);padding:0 6px;line-height:1}
#dcpanel .menu{position:absolute;right:8px;top:30px;background:var(--panel);border:1px solid var(--line);border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.2);z-index:2;min-width:210px;padding:4px 0}
#dcpanel .menu button{display:block;width:100%;text-align:left;background:none;border:0;padding:8px 14px;cursor:pointer;color:var(--link,var(--accent));font:inherit}
#dcpanel .menu button:hover{background:var(--accent-soft,rgba(0,0,0,.05))}
#dcpanel .to{display:flex;align-items:center;border:1px solid var(--line);border-radius:6px;padding:10px 12px;margin:6px 0;background:var(--bg,transparent)}
#dcpanel label.to{display:flex!important;flex-direction:row!important;align-items:center;justify-content:space-between;text-align:left;font-weight:400;gap:10px}
#dcpanel label.to input{margin:0 0 0 auto;width:18px!important;height:18px;flex:none}`;
document.head.appendChild(css);

const DOCSET=()=>Array.isArray(SET.docs)?SET.docs.filter(x=>x&&x.active!==false&&x.body):[];
const sigOn=id=>{const m=((P.opp.extra||{}).doc_signing)||{};return m[id]!==undefined?!!m[id]:true};
const hasPortal=()=>{try{return !!portalLink()}catch(_){return false}};
let MENU=null, SEND=null;

/* status of each document, the same way the job's documents card works it out */
function docList(){
  const o=P.opp, sigs=P.signatures||[], tot=(typeof CALC!=="undefined"&&CALC)?CALC.total:Number(o.est_total||0);
  const opp=[], job=[];
  DOCSET().forEach(d=>{
    if(d.stage==="estimate"){
      const ok=!!o.signed_at, st=ok?(typeof signState==="function"&&signState()==="changed"?["y","Needs new signature"]:["g","Completed"]):["n","Not Started"];
      opp.push({id:d.id,title:d.title,kind:"estimate",st,when:o.signed_at||o.sent_at,signer:o.signed_name,sig:ok?"estimate":null});
    }else{
      const s=sigs.filter(g=>g.doc_id===d.id), cur=s[0]&&(!d.multi||Math.abs(Number(s[0].total)-tot)<0.005);
      job.push({id:d.id,title:d.title,kind:"job",st:cur?["g","Completed"]:s[0]?["y","Needs new signature"]:["n","Not Started"],when:s[0]&&s[0].signed_at,signer:s[0]&&s[0].signed_name,sig:s[0]&&s[0].id});
    }});
  job.push({id:"work-order",title:"Work Order",kind:"pdf",pdf:"premove",st:null},{id:"invoice",title:"Invoice",kind:"pdf",pdf:"invoice",st:null},{id:"inventory",title:"Descriptive Inventory",kind:"pdf",pdf:"inventory",st:null});
  return {opp,job};
}
/* a signature request that is out for this document (payplus.js) */
const reqd=d=>d.kind!=="pdf"&&d.st&&d.st[0]!=="g"&&sigOn(d.id)&&typeof window.sigReqOf==="function"?window.sigReqOf(d.id,d.kind==="estimate"):null;
function row(d){const on=d.kind!=="pdf"&&sigOn(d.id),q=reqd(d);if(q)d={...d,st:["y","Signature Requested"]};
  return `<div class="dc"><div class="ic">${ic("doc")}</div><div style="min-width:0;flex:1"><a href="#" class="t" data-act="dcopen" data-id="${esc(d.id)}">${esc(d.title)}</a>
    ${d.when?`<div class="mut sml">Last updated ${sdate(String(d.when).slice(0,10))}${d.signer?" · "+esc(d.signer):""}</div>`:""}
    ${q?`<div class="mut sml">Signature request sent ${sdate(String(q.at).slice(0,10))}</div>`:""}
    ${d.st?`<span class="st ${d.st[0]}">${d.st[1]}</span>`:""}${d.kind!=="pdf"&&!on&&d.st&&d.st[0]!=="g"?` <span class="st o">Signatures off</span>`:""}</div>
    <button class="km" data-act="dcmenu" data-id="${esc(d.id)}" aria-label="Options for ${esc(d.title)}">⋮</button>
    ${MENU===d.id?`<div class="menu">${menuHtml(d,on)}</div>`:""}</div>`}
function menuHtml(d,on){const b=(a,l)=>`<button data-act="${a}" data-id="${esc(d.id)}">${l}</button>`;
  if(d.kind==="pdf")return b("dcopen","Open PDF")+b("dcsend","Send Document");
  return (on?b("dcsign","Disable Signatures"):b("dcsign","Enable Signatures"))
    +(d.st&&(d.st[0]==="g"||d.sig==="estimate")?b("dcsigned","View signed copy"):"")
    +(on?b("dcsend",reqd(d)?"Resend Signature Request":"Send Signature Request")+b("dchere","Sign on this device"):b("dcsend","Send Document"))+b("dcpdf","Open PDF")}
function draw(){const p=$("#dcpanel");if(!p)return;
  if(SEND)return drawSend();
  const L=docList(),o=P.opp;
  p.innerHTML=`<div class="sh" data-act="dcclose"></div><div class="pn" role="dialog" aria-label="Documents"><div class="hd">Documents<button data-act="dcclose" aria-label="Close">×</button></div>
   <div class="bd">${L.opp.length?`<div class="grp">Opportunity</div>${L.opp.map(row).join("")}`:""}<div class="grp">Job ${esc(o.quote_number)}-1</div>${L.job.map(row).join("")}
   ${hasPortal()?"":'<div class="banner warn" style="margin-top:12px">Customer links need the CRM web address (Settings → Company). Until then, sign on this device.</div>'}</div>
   <div class="ft"><span class="mut sml" style="margin-right:auto;align-self:center">Click a document to open it as a PDF.</span><button class="btn" data-act="dcclose">Close</button></div></div>`}
const find=id=>{const L=docList();return [...L.opp,...L.job].find(x=>x.id===id)};

ACT.dcpanel=()=>{if(typeof P==="undefined"||!P||!P.opp)return toast("Open a job first",true);let p=$("#dcpanel");if(!p){p=document.createElement("div");p.id="dcpanel";document.body.appendChild(p)}
  MENU=null;SEND=null;p.classList.add("open");draw()};
ACT.dcclose=(el,e)=>{if(e&&el&&el.classList.contains("sh")&&e.target!==el)return;const p=$("#dcpanel");if(p)p.classList.remove("open");MENU=null;SEND=null};
ACT.dcmenu=el=>{MENU=MENU===el.dataset.id?null:el.dataset.id;draw()};
ACT.dcopen=(el,e)=>{if(e)e.preventDefault();MENU=null;const d=find(el.dataset.id);if(!d)return;
  if(d.st&&(d.st[0]==="g"||d.sig==="estimate"))return ACT.dcsigned(el);ACT.dcpdf(el)};
ACT.dcpdf=el=>{MENU=null;draw();const d=find(el.dataset.id);if(!d)return;
  if(typeof ACT.sxdoc!=="function")return toast("Documents are still loading. Try again.",true);
  const fake=document.createElement("button");fake.dataset.k=d.kind==="pdf"?d.pdf:(d.kind==="estimate"&&!DOCSET().some(x=>x.id===d.id)?"estimate":d.id);fake.dataset.now="1";ACT.sxdoc(fake)};
ACT.dcsigned=el=>{const d=find(el.dataset.id);MENU=null;draw();if(!d)return;
  if(d.sig==="estimate")return ACT.signedview&&ACT.signedview();const b=document.createElement("button");b.dataset.sig=d.sig;ACT.docview&&ACT.docview(b)};
ACT.dchere=el=>{const d=find(el.dataset.id);ACT.dcclose();if(!d)return;
  if(d.kind==="estimate")return ACT.preview&&ACT.preview();const b=document.createElement("button");b.dataset.doc=d.id;ACT.docsign&&ACT.docsign(b)};
ACT.dcsign=async el=>{const id=el.dataset.id,d=find(id),m={...(((P.opp.extra||{}).doc_signing)||{})};m[id]=!sigOn(id);MENU=null;
  try{const b=await restCall("crm_doc_signing_save",{p:{id:P.opp.id,value:m,log:(m[id]?"Signatures enabled: ":"Signatures disabled: ")+(d?d.title:id)}},true);
    if(typeof setBundle==="function")setBundle(b);toast(m[id]?"Signatures enabled":"Signatures disabled");draw()}catch(e){fail(e)}};

/* ---------- Send Signature Request / Send Document ---------- */
function linkFor(d){if(!hasPortal())return "";const on=d.kind!=="pdf"&&sigOn(d.id);
  if(d.kind==="estimate")return portalLink()+(on?"":"&v=1");
  if(d.kind==="pdf")return portalLink();
  return portalLink()+"&d="+encodeURIComponent(d.id)+(on?"":"&v=1")}
ACT.dcsend=el=>{const d=find(el.dataset.id);if(!d)return;MENU=null;
  if(!hasPortal())return toast("Set the CRM web address in Settings → Company first",true);
  const on=d.kind!=="pdf"&&sigOn(d.id),o=P.opp,fn=(String(o.customer_name||"").trim().split(/\s+/)[0])||"there",link=linkFor(d);
  const edk=on?"doc_sign_msg":"doc_view_msg",edt=typeof SET!=="undefined"&&SET.mail_tpl&&SET.mail_tpl[edk]&&String(SET.mail_tpl[edk].text||"").trim();
  SEND={d,on,link,msg:edt&&window.crmMailText?window.crmMailText(edk,{first_name:fn,company:"Elite Furniture Moving",document:d.title,move_no:o.quote_number,link})
    :on?`Hi ${fn}, this is Elite Furniture Moving. Please review and sign your ${d.title} for job #${o.quote_number}: ${link}`
    :`Hi ${fn}, this is Elite Furniture Moving. Here is your ${d.title} for job #${o.quote_number}: ${link}`};draw()};
function drawSend(){const p=$("#dcpanel"),S=SEND,o=P.opp;
  p.innerHTML=`<div class="sh" data-act="dcclose"></div><div class="pn" role="dialog" aria-label="Send Document"><div class="hd">${S.on?(reqd(S.d)?"Resend Signature Request":"Send Signature Request"):"Send Document"}<button data-act="dcclose" aria-label="Close">×</button></div>
   <div class="bd"><div style="font-weight:600;margin-bottom:4px">${esc(S.d.title)}</div><div class="mut sml" style="margin-bottom:10px">${S.on?"The customer opens the link, reads the document and signs it.":"Signatures are off for this document: the customer can read it but not sign."}</div>
    <div style="font-weight:600">Send the document to:</div><div class="mut sml" style="margin:6px 0 2px">Opportunity Contacts</div><div style="font-weight:600">${esc(o.customer_name||"")}</div>
    ${o.phone?`<label class="to"><span>${esc(String(o.phone).replace(/^\D*1?(\d{3})\D*(\d{3})\D*(\d{4}).*$/,"($1) $2-$3"))} (Text)</span><input type="checkbox" id="dc_ph" checked></label>`:'<p class="mut sml">No phone number on this job.</p>'}
    ${o.email?`<label class="to"><span>${esc(o.email)} (Email)</span><input type="checkbox" id="dc_em" ${o.phone?"":"checked"}></label>`:'<p class="mut sml">No email on this job.</p>'}
    <label style="margin-top:10px;display:block">Message<textarea id="dc_msg" style="min-height:120px;width:100%">${esc(S.msg)}</textarea></label>
    <p class="sml" style="margin-top:6px"><a href="${esc(S.link)}" target="_blank" rel="noopener">Open the customer link</a> · <a href="#" data-act="dccopy">Copy link</a></p></div>
   <div class="ft"><button class="btn" data-act="dcback">Cancel</button><button class="btn pri" data-act="dcsendgo">Send</button></div></div>`}
ACT.dcback=()=>{SEND=null;draw()};
ACT.dccopy=async(el,e)=>{if(e)e.preventDefault();try{await navigator.clipboard.writeText(SEND.link);toast("Link copied")}catch(_){toast("Copy failed",true)}};
ACT.dcsendgo=async el=>{const S=SEND,o=P.opp,ph=$("#dc_ph"),em=$("#dc_em"),msg=$("#dc_msg").value.trim();
  if(!(ph&&ph.checked)&&!(em&&em.checked))return toast("Pick the phone or the email",true);if(!msg)return toast("Type a message",true);
  if(!msg.includes(S.link)&&!confirmLink())return;
  el.disabled=true;el.textContent="Sending…";const done=[];
  try{if(ph&&ph.checked){const b=await api("sms_send",{opp_id:o.id,body:msg});if(typeof setBundle==="function")setBundle(b);done.push("text")}
    if(em&&em.checked){await restCall("crm_doc_send",{p:{opp_id:o.id,title:S.d.title,link:S.link,message:msg,sign:S.on}},true);done.push("email")}
    await saveReq(S,done);
    toast((S.on?"Signature request":"Document")+" sent by "+done.join(" and "));SEND=null;draw();if(typeof renderOpp==="function")renderOpp()}
  catch(e){await saveReq(S,done);el.disabled=false;el.textContent="Send";if(done.length&&ph)ph.checked=false;fail(done.length?new Error("The text was sent, but the email was not: "+e.message):e)}};
/* remember that a signature request went out, so the document shows "Signature Requested" */
async function saveReq(S,done){if(!S.on||!done.length||typeof window.sigReqSave!=="function")return;try{await window.sigReqSave(S.d,done.join(" and "))}catch(e){console.warn("signature request status",e)}}
function confirmLink(){toast("Keep the link in the message so the customer can open the document",true);return false}

/* ---------- put a "Docs" button on the job page (Accounting tab next to Send Invoice, and on the documents card) ---------- */
function inject(){
  const inv=document.querySelector('[data-act="sxinvoice"]');
  if(inv&&inv.parentElement&&!inv.parentElement.querySelector('[data-act="dcpanel"]')&&inv.closest(".stack"))inv.insertAdjacentHTML("afterend",`<button class="btn sm" data-act="dcpanel">${ic("doc")}Docs</button>`);
  const h=document.querySelector(".smdocs .ch");
  if(h&&!h.querySelector('[data-act="dcpanel"]'))h.insertAdjacentHTML("beforeend",`<button class="btn sm" data-act="dcpanel" style="margin-left:8px">${ic("doc")}Docs</button>`);
}
new MutationObserver(()=>{if((location.hash||"").startsWith("#opp"))inject()}).observe(document.body,{childList:true,subtree:true});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("#dcpanel.open"))ACT.dcclose()});
})();
