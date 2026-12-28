/* Estimate page, side panels like Smart Moving's (Dec 28, 2026): Activity (800 wide) and Previous Estimate Versions (400 wide), "+ Add Task" with this
   job filled in, and the look of the Payments card (rows, "Taken by", three-dot menu, Cards tab). Measured in sm_reference look3:estimate:*.
   Read only: nothing here saves, sends or charges. The task panel is tasknew.js, the payment actions are smx.js, payments.js and payplus.js. */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
const TZ="America/Los_Angeles",E=s=>esc(s==null?"":String(s)),here=()=>typeof P!=="undefined"&&P&&P.opp;
const css=document.createElement("style"),D=':root[data-ui="dark"]';
const mask=d=>`url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='${d}'/%3E%3C/svg%3E")`;
const L=":root:not([data-ui=\"dark\"])",XX=mask("M6 6l12 12M18 6L6 18");
const DEL=mask("M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"),REF=mask("M5 3h14v18H5zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"),MOV=mask("M4 12h15M13 6l6 6-6 6"),ADJ=mask("M12 3v18M16 7H10a2.500 2.500 0 0 0 0 5h4a2.500 2.500 0 0 1 0 5H8");
css.textContent=`
@media(min-width:901px){#modal .mbox.nl-side.ep-a{width:800px}#modal .mbox.nl-side.ep-v{width:400px}}
#modal .nl-h .ep-go{margin-left:auto;margin-right:24px;font-size:14px;text-decoration:underline}
.ep-r{display:grid;grid-template-columns:150px 16px minmax(0,1fr);column-gap:16px;min-height:63px;font-size:14px;line-height:21px;color:#5c5c5c}
.ep-w{text-align:right;color:rgba(0,0,0,.64)}.ep-w small{display:block;font-size:11.2px;line-height:17px;color:#5c5c5c;overflow-wrap:anywhere}
.ep-l{position:relative}.ep-l:before{content:"";position:absolute;left:7px;top:0;bottom:0;width:2px;background:rgba(0,0,0,.05)}.ep-l:after{content:"";position:absolute;left:3px;top:6px;width:6px;height:6px;border:2px solid #b8bec6;border-radius:50%;background:var(--panel)}
.ep-r:first-child .ep-l:before{top:8px}.ep-r:last-child .ep-l:before{bottom:auto;height:8px}
.ep-tx{padding-bottom:21px;overflow-wrap:anywhere;white-space:pre-line}
${D} :is(.ep-r,.ep-w,.ep-w small){color:var(--muted)}${D} .ep-l:before{background:rgba(255,255,255,.12)}
@media(max-width:600px){.ep-r{grid-template-columns:92px 16px minmax(0,1fr);column-gap:10px}}
.ep-nv{font-size:20px;line-height:30px;margin:0 0 16px}.ep-p{font-size:16px;line-height:24px;margin:0 0 16px;color:var(--muted)}
.ep-x{border-top:1px solid var(--line);padding:16px 0;font-size:14px;line-height:21px;color:var(--muted)}.nl-h+.ep-x{border-top:0;padding-top:0}.ep-x>div{display:flex;justify-content:space-between;gap:12px;font-size:16px;font-weight:500;line-height:24px;color:var(--text)}
.pc-n{background:var(--accent);color:#fff;font-size:10px;font-weight:500;line-height:15px;min-width:15px;padding:0 4px;border-radius:4px;text-align:center;display:inline-block;box-sizing:border-box}
#pc_badge:empty,#pc_dot:empty{display:none}#pc_dot{display:inline-flex}.pc-dot{width:16px;height:16px;border-radius:50%;background:#e37f46;color:#fff;font:600 11px/16px Georgia,serif;text-align:center;cursor:help}
.pc-add{display:inline-flex;align-items:center;gap:4px;font-size:14px;line-height:21px;color:var(--link)}.pc-add svg{width:16px;height:16px}
.pc-none{background:var(--panel2);border-radius:4px;padding:24px 16px;text-align:center;font-size:14px;line-height:21px;color:var(--muted);margin-top:16px}:root:not([data-ui="dark"]) .pc-none{background:rgba(0,0,0,.05)}
.pc-none>svg{width:32px;height:32px}.pc-none>b{display:block;font-size:16px;font-weight:600;line-height:24px;color:var(--text)}.pc-none>p{margin:4px 0 16px}.pc-none .btn{height:45px;font-size:16px;font-weight:500}
#view .card.pc2:has(.kmenu){overflow:visible}@media(max-width:800px){#modal .mbox.nl-side>.iw{flex:1 0 auto}}#view .pc2 .kb>button{color:var(--muted)}#view .pc2 .kmenu{width:224px;min-width:0;padding:0;border:0;border-radius:4.8px;background:var(--panel);box-shadow:0 2px 8px rgba(0,0,0,.28)}
#view .pc2 .kmenu a{display:flex;align-items:center;gap:8px;height:42px;box-sizing:border-box;padding:9px 10px;font-size:14px;line-height:21px;font-weight:400;color:var(--link)}#view .pc2 .kmenu a:hover{background:var(--soft)}#view .pc2 .kmenu a.off{color:var(--muted)}
#view .pc2 .kmenu a:before{content:"";width:18px;height:18px;flex:none;background:currentColor;-webkit-mask:var(--i) center/contain no-repeat;mask:var(--i) center/contain no-repeat}
.pc2 .kmenu :is([data-act=pyvoid],[data-act=smpaydel]){--i:${DEL}}.pc2 .kmenu :is([data-act=pyrefund],.off){--i:${REF}}.pc2 .kmenu [data-act=pxmove]{--i:${MOV}}.pc2 .kmenu [data-act=pxadj]{--i:${ADJ}}
#view .pc2 .kmenu.cd [data-act=pxadj]:after{content:"NEW";font-size:10px;font-weight:500;line-height:15px;padding:0 5px;border-radius:4px;background:var(--accent);color:#fff}
#view .pc2 .ptabs a.on{color:var(--text)}#view .pc2 .ptabs a.on svg{color:inherit}
#sxpanel>div:nth-child(2)>div:first-child>.sp{flex:1}#sxpanel>div:nth-child(2) .dp-pbody{padding-left:25px;padding-right:25px}#sxpanel .dp-opt{min-height:87px;box-sizing:border-box}
#sxpanel .dp-opt .i{background:var(--soft)}#sxpanel .dp-opt .i svg{fill:var(--text)}
/* every side panel: the X 30 px, the footer and the boxes as measured. The dark look stays with smlook.js */
@media(min-width:901px){#modal .mbox.nl-side>.nl-h>a[aria-label=Close]{width:30px;height:30px;font-size:0;line-height:0;margin-right:-4px;background:currentColor;-webkit-mask:${XX} center/contain no-repeat;mask:${XX} center/contain no-repeat}}
#modal .mbox.nl-side>.nl-foot{border-top:1px solid #ccd7e3;box-sizing:border-box}${D} #modal .mbox.nl-side>.nl-foot{border-top-color:var(--line)}${L} #modal .mbox.nl-side>.nl-foot{background:#f6f8fa}
${L} #modal .mbox.nl-side :is(input:not([type=checkbox],[type=radio]),select,textarea):not(:focus){border-color:#999}
#modal .mbox.nl-side .tn-l{line-height:20px;margin-bottom:4px;color:var(--muted)}
#modal .iwb input{min-height:0!important}#modal .nl-side #ie_no{height:103px}#modal .nl-side:has(>.iw) .nl-foot .pri,#modal .iwf .btn{padding:0 8px}#modal .iwf .btn:not(.pri){padding:0 16px}
${L} :is(#modal .iwb,#modal .iw textarea,#modal .iwr select):not(:focus,:focus-within),${L} #view .ivx .ivbar input[type=search],${L} #view .svc-card>input[type=date],${L} #modal .svc-w2 :is(input:not([type=radio]),select):not(:focus){border-color:#999}
@media(min-width:1300px){#view .ivx{margin-right:5px}}
#dp_paymenu button{height:42px;box-sizing:border-box}#dp_paymenu.up i{top:auto;bottom:-16px;border-bottom-color:transparent;border-top-color:var(--panel)}
#sxpanel .dp-form :is(input,select){font-weight:400!important}#sxpanel .dp-amt{height:47px;box-sizing:border-box}#sxpanel .dp-foot,#smxdoc .dp-ft{min-height:79px;box-sizing:border-box;align-items:center;border-top:1px solid #ccd7e3!important}${D} #sxpanel .dp-foot,${D} #smxdoc .dp-ft{border-top-color:var(--line)!important}#sxpanel .dp-foot .btn,:is(#sxpanel,#smxdoc) :is(.dp-btn,.dp-lnk){height:45px;box-sizing:border-box}
.dp-opt b small{display:block;font-size:14px;font-weight:400;line-height:21px;color:var(--muted)}#smxdoc .dp-hd{padding:16px 25px}#smxdoc .dp-hd a svg{width:30px;height:30px}
#dp_paymenu,#dp_menu{background:var(--panel)}:root[data-ui="dark"] :is(#dp_paymenu,#dp_menu){box-shadow:0 0 0 1px rgba(255,255,255,.2),0 4px 14px rgba(0,0,0,.5)}#dp_paymenu button,#dp_menu button{color:var(--link)}#dp_paymenu i{border-bottom-color:var(--panel)}#dp_menu i{border-left-color:var(--panel)}
`;
document.head.appendChild(css);

const side=(cls,title,body,extra)=>{const m=modal(`<div class="nl-h"><b>${title}</b>${extra||""}<a href="#" data-act="closemodal" aria-label="Close">✕</a></div>${body}`),b=$(".mbox",m);b.classList.add("nl-side",cls);return b};

/* ---------- Activity ---------- */
const when=t=>{const d=new Date(t);return isNaN(d)?"":d.toLocaleDateString("en-US",{timeZone:TZ,month:"numeric",day:"numeric",year:"2-digit"})+", "+d.toLocaleTimeString("en-US",{timeZone:TZ,hour:"numeric",minute:"2-digit"})};
const plain=s=>{let t=String(s==null?"":s);if(/<\/?[a-z][^>]*>/i.test(t))t=new DOMParser().parseFromString(t.replace(/<br\s*\/?>|<\/(p|div|li)>/gi,"\n"),"text/html").body.textContent;t=t.replace(/\n{3,}/g,"\n\n").trim();return t.length>500?t.slice(0,500).trim()+"…":t};
const n1=v=>(Math.round(num(v)*10)/10).toLocaleString("en-US"),WHO=b=>!b||/^system$/i.test(b)?"System User":b;
function crmRows(){return (P.activities||[]).filter(a=>!a.deleted).map(a=>{const b=plain(a.body);
  if(a.kind==="task"){const n=plain(a.title||a.body);return {at:a.created_at,by:a.auto_rule?"System User":WHO(a.created_by),t:a.auto_rule?`Follow-up automation rule ${a.auto_rule} added the task: ${n}`:`Task added: ${n}`}}
  return {at:a.created_at,by:WHO(a.created_by),t:({note:"Note added",call:"Call logged",text:"Text sent",email:"Email sent"}[a.kind]?({note:"Note added",call:"Call logged",text:"Text sent",email:"Email sent"}[a.kind])+(b?": "+b:"."):b)}}).filter(x=>x.t)}
/* the inventory history knows the volume and the price before and after each change */
const invRows=L=>(Array.isArray(L)?L:[]).map(v=>{const T=[];
  if(v.source==="crew_check")T.push(`Movers checked the items: ${n1(v.items_after)} of ${n1(v.items_before)}.`);
  else{T.push(({customer:"Customer changed the inventory.",crew:"Mover changed the inventory."})[v.source]||"Inventory changed.");
    if(num(v.cuft_before)!==num(v.cuft_after))T.push(`Volume changed from ${n1(v.cuft_before)}cuft to ${n1(v.cuft_after)}cuft.`);
    if(v.total_after!=null&&v.total_before!=null&&Math.abs(num(v.total_after)-num(v.total_before))>=0.005)T.push(`Total estimated cost changed from ${money(v.total_before)} to ${money(v.total_after)}.`)}
  if(v.note)T.push(plain(v.note));return {at:v.at,by:WHO(v.by_name),t:T.join(" ")}});
/* the copied Smart Moving list of a job that came from there: only its own change lines, as its Activity shows */
const smRows=S=>((S&&S.act)||[]).filter(a=>/^(created|edited|deleted)$/.test(a.k)&&a.body).map(a=>({at:a.at,by:(S.users&&S.users[a.byid])||a.by||"System User",t:plain(a.body)}));
function draw(L,wait){const b=$("#ep_act");if(!b)return;L=L.slice().sort((x,y)=>new Date(y.at)-new Date(x.at));
  b.innerHTML=L.map(x=>`<div class="ep-r"><div class="ep-w">${E(when(x.at))}<small>${E(x.by)}</small></div><div class="ep-l"></div><div class="ep-tx">${E(x.t)}</div></div>`).join("")||`<p class="ep-p">${wait?"Loading…":"No activity yet."}</p>`}
ACT.epact=async()=>{if(!here())return;const id=P.opp.id,A=crmRows();
  side("ep-a","Activity",'<div id="ep_act"></div><p class="mut sml" id="ep_err"></p>','<a href="#" class="ep-go" data-act="epsales">Open the Sales tab</a>');draw(A,true);
  const box=$("#ep_act"),bad=[];
  const [inv,sm]=await Promise.all([["crm_inventory_history",{opp_id:id},"inventory changes"],["crm_sm_sales",{id},"changes copied from Smart Moving"]].map(([f,p,n])=>restCall(f,{p},true).catch(()=>{bad.push(n);return null})));
  if(!box.isConnected)return;draw([...A,...invRows(inv),...smRows(sm)]);if(bad.length)$("#ep_err").textContent="Could not load the "+bad.join(" and the ")+"."};
ACT.epsales=()=>{closeModal();const b=document.createElement("a");b.dataset.t="sales";ACT.otab(b)};

/* ---------- Previous Estimate Versions: what the old window listed, plus an estimate signed in the CRM ---------- */
ACT.smxversions=()=>{if(!here())return;const o=P.opp,se=(o.extra||{}).sm_est||{},I=(P.smx&&P.smx.info)||{},vn=parseInt(String(I.version||"").replace(/\D/g,""))||1;
  const row=(n,total,d,note,x)=>`<div class="ep-x"><div><span>${E(n)}</span><span>${total==null?"":money(total)}</span></div>${[d,note].filter(Boolean).map(E).join("<br>")}${x||""}</div>`,prev=[],cur=[];
  if(o.signed_at){const s=typeof window.estSignInfo==="function"?window.estSignInfo():null;prev.push(row("Signed version",null,when(o.signed_at),s&&s[0]==="y"?"The estimate changed after this signature":"Signed",'<br><a href="#" data-act="signedview">Open the signed copy</a>'))}
  if(I.signedAt)prev.push(row("Signed version",I.accepted,when(I.signedAt),I.mode||"Signed"));
  cur.push(row(`Current (version ${vn})`,EST.src==="sm"?CALC.total:(I.total??CALC.total),se.synced_at?"Smart Moving copy "+fts(se.synced_at):"CRM",EST.src==="sm"?"Same as Smart Moving":"CRM estimate"));
  if(EST.src!=="sm"&&se.total!=null&&Math.abs(num(se.total)-CALC.total)>0.01)cur.push(row("CRM estimate",CALC.total,"edited in the CRM","differs from Smart Moving"));
  side("ep-v","Previous Estimate Versions",`${prev.join("")||'<p class="ep-nv">There are no previous versions yet.</p><p class="ep-p">When the customer signs the estimate, the signed version is listed here.</p>'}${cur.join("")}`)};

/* ---------- + Add Task ---------- */
ACT.eptask=()=>{if(here())window.crmTaskNew(P.opp)};

/* ---------- payment rows ---------- */
/* the clock is shown only when the payment was entered on the day it was made */
window.payWhen=p=>{const d=new Date(p.created_at),day=String(p.paid_at||"").slice(0,10);if(isNaN(d)||d.toLocaleDateString("en-CA",{timeZone:TZ})!==day)return sdate(p.paid_at);
  return d.toLocaleDateString("en-US",{timeZone:TZ,month:"2-digit",day:"2-digit",year:"numeric"})+" @ "+d.toLocaleTimeString("en-US",{timeZone:TZ,hour:"2-digit",minute:"2-digit"})};
/* who took a payment is in the job's activity, written in the same moment with the same amount. Not found = not shown */
window.payTakenBy=p=>{if(num(p.amount)<=0)return "";const t=+new Date(p.created_at),amt=num(p.amount).toFixed(2),has=b=>(String(b||"").replace(/,/g,"").match(/\$\d+(\.\d+)?/g)||[]).some(x=>Number(x.slice(1)).toFixed(2)===amt);
  const a=((here()&&P.activities)||[]).filter(a=>a.kind==="payment"&&!a.deleted&&Math.abs(new Date(a.created_at)-t)<60000&&has(a.body)&&!/^(refund|receipt)/i.test(a.body)).sort((x,y)=>Math.abs(new Date(x.created_at)-t)-Math.abs(new Date(y.created_at)-t))[0];
  if(!a)return "";if(!a.created_by||/^(stripe|system)$/i.test(a.created_by))return /paid by card|reserved the spot/i.test(a.body)?"Customer":"";return a.created_by};
/* A press that starts inside a window and ends on the dark cover (selecting text with the mouse), and the second half of a double click on Save, do not close the window behind */
let DOWN=null;document.addEventListener("pointerdown",e=>{DOWN=e.target},true);
document.addEventListener("click",e=>{const t=e.target;if(!t||!t.matches||!t.matches("#modal,.ep-layer"))return;if(DOWN&&DOWN!==t&&t.contains(DOWN)||e.detail>1){e.stopPropagation();e.preventDefault()}},true);
/* Escape closes the Customer Payments panel too, unless a window is open over it */
document.addEventListener("click",e=>{const a=e.target.closest(".pc2 .kmenu a:not(.off)");if(!a)return;const m=a.closest(".kmenu");setTimeout(()=>{if(window.payMenuClose)window.payMenuClose();if(m.isConnected)m.remove()},0)});
document.addEventListener("keydown",e=>{if(e.key!=="Escape"||$("#modal.open"))return;if($(".pc2 .kmenu")&&window.payMenuClose){window.payMenuClose();return renderOpp()}const dm=$("#dp_menu");if(dm){dm.remove();return e.stopImmediatePropagation()}const m=$("#dp_paymenu");if(m)return m.remove();if($("#sxpanel"))ACT.sxpanelclose()},true);
/* an answer that comes back after the person has left the job (a payment, a survey, a refund) must not draw the job over the page now open */
const draw0=window.renderOpp;window.renderOpp=function(){return ["opp","surveycal","accjob"].includes((location.hash||"").slice(1).split("/")[0])?draw0.apply(this,arguments):undefined};
})();
