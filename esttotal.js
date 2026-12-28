/* Estimate page: the windows of the Opportunity Total card and the Summary breakdown (Dec 28, 2026), laid out like Smart Moving's.
   Side panels: Edit Tax Rate, Edit Price Range, Add Discount, Not-to-Exceed, Add Expense. Center windows: Tax Breakdown, Estimated Profitability.
   The price is never worked out here: a discount is still EST.discount (EST.discounts only keeps the names), a range is only what is shown, tax is not charged.
   Expenses live in the opportunity's extra.job_expenses, the list of the Profitability tab, because the customer's page receives the whole estimate but never that list. */
(function(){
"use strict";
const X=window.esProfit;
if(typeof ACT==="undefined"||!X)return;
const E=v=>esc(v==null?"":String(v)),R=v=>Math.round(num(v)*100)/100;
const svg=(d,w)=>`<svg viewBox="0 0 24 24" width="${w||20}" height="${w||20}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const I={edit:svg("M4 20h4L19 9l-4-4L4 16zM13 7l4 4"),cash:svg("M12 3v18M16.5 7.5C16 6 14.3 5.5 12 5.5c-2.5 0-4.5 1-4.5 3.200S9.500 11.700 12 12s4.5 1 4.5 3.200-2 3.300-4.5 3.300c-2.5 0-4.2-.8-4.700-2.500"),del:svg("M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"),re:svg("M20 11a8 8 0 1 0-2 6M20 5v6h-6"),add:svg("M12 8v8M8 12h8M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",18),dots:'<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>'};
const D=':root[data-ui="dark"]',css=document.createElement("style");
css.textContent=`.ep-dots{border:0;background:none;padding:0;width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;color:var(--muted);cursor:pointer;vertical-align:middle;margin-right:-8px}
.ot .ep-v{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
#ep_menu{position:fixed;z-index:95;background:var(--panel);border-radius:4.8px;box-shadow:0 2px 8px rgba(0,0,0,.3);overflow:hidden}#ep_menu button{display:flex;align-items:center;gap:8px;width:100%;height:42px;box-sizing:border-box;padding:9px 10px;border:0;background:none;color:var(--link);font:inherit;font-size:14px;font-weight:400;line-height:21px;text-align:left;white-space:nowrap;cursor:pointer}#ep_menu button:is(:hover,:focus-visible){background:var(--panel2)}
.ep-layer{position:fixed;inset:0;z-index:3;background:rgba(10,16,13,.5)}
#modal .ep-f{display:block;margin:0 0 18px;color:var(--muted);font-size:14px;font-weight:600;line-height:20px}#modal .ep-f>span:first-child{display:block;margin-bottom:4px}
#modal .ep-f :is(input,select,textarea){width:100%;height:47px;box-sizing:border-box;margin:0;padding:8px 12px;border:1.5px solid #999;border-radius:3px;background-color:var(--panel);color:var(--text);font-size:16px;font-weight:400}#modal .ep-f textarea{height:100px;resize:vertical}#modal .ep-f :is(input,select,textarea):focus{border-color:var(--accent);outline:0;box-shadow:0 0 0 3px rgba(48,110,186,.25)}
#modal .ep-m{display:flex;position:relative}#modal .ep-m i{flex:0 0 41px;height:47px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:#e6e6e6;color:rgba(0,0,0,.64);border:1.5px solid #999;font-style:normal;font-size:16px;font-weight:400}#modal .ep-m i:first-child{border-right:0;border-radius:3px 0 0 3px}#modal .ep-m i:last-child{border-left:0;border-radius:0 3px 3px 0}#modal .ep-m i:first-child+input{border-radius:0 3px 3px 0}#modal .ep-m input:not(:last-child){border-radius:3px 0 0 3px}${D} #modal .ep-m i{background:#3a404c;color:rgba(255,255,255,.8);border-color:#b0b0b0}
#modal .ep-body{flex:1 0 auto}#modal .ep-n{margin:-6px 0 20px;font-size:14px;line-height:21px;color:var(--muted)}#modal .nl-side:has(>.ep-body) .nl-foot .btn{padding:0 8px}#modal .nl-side:has(>.ep-body) .nl-foot .btn.link{padding:0 16px}#ep_menu.s button{padding-right:8px;gap:6px}#ep_menu.s svg{width:18px;height:18px}#modal .ep-row{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--line);font-size:14px}#modal .ep-row a{margin-left:12px}
#modal .ep-dd{position:absolute;left:0;right:0;top:47px;z-index:4;max-height:294px;overflow:auto;background:var(--panel);color:var(--text);border-radius:4.8px;box-shadow:0 2px 8px rgba(0,0,0,.35)}#modal .ep-dd div{padding:10px 12px;font-size:14px;font-weight:400;line-height:21px;cursor:pointer}#modal .ep-dd div:is(.on,:hover){background:var(--panel2)}
#modal .mbox.ep-c{box-sizing:border-box;padding:32px;flex:none;color:var(--text)}#modal .ep-c .ep-h{display:flex;justify-content:space-between;align-items:center;gap:12px}#modal .ep-c .ep-h h2{margin:0}#modal .ep-c .ep-h a{color:var(--muted);font-size:22px;line-height:30px;text-decoration:none}
#modal .ep-c .tw{overflow-x:auto;border:0}#modal .ep-c table{width:100%;border-collapse:collapse;border:1.5px solid var(--line)}#modal .ep-c th{background:var(--panel2);font-size:12px;font-weight:500;letter-spacing:0;text-transform:uppercase;text-align:left;color:var(--text);white-space:nowrap}#modal .ep-c td{font-size:14px;font-weight:400;vertical-align:middle}#modal .ep-c :is(th,td).r{text-align:right}
#modal .ep-t th{height:35px;box-sizing:border-box;padding:0 12px}#modal .ep-t td{height:37px;box-sizing:border-box;padding:0 12px;border-top:1px solid var(--line);white-space:nowrap}#modal .ep-t td:first-child{max-width:340px;overflow:hidden;text-overflow:ellipsis}#modal .ep-t tr.g td{font-size:20px;font-weight:500;height:46px}
#modal .ep-b h3{margin:0;font-size:16px;font-weight:600;line-height:24px}#modal .ep-b .ep-s{display:flex;justify-content:space-between;align-items:center;margin:20px 0 10px}#modal .ep-b .ep-s a{display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:400;line-height:21px;color:var(--link);text-decoration:none}#modal .ep-b th{height:45px;box-sizing:border-box;padding:0 14.4px}#modal .ep-b td{height:51px;box-sizing:border-box;padding:0 14.4px;border-top:1.5px solid rgba(0,0,0,.1)}${D} #modal .ep-b td{border-color:var(--line)}#modal .ep-b :is(th,td).m{width:52px;text-align:center}#modal .ep-b td.no{text-align:center;color:var(--muted)}#modal .ep-b td svg.ok{color:#65c87a;display:block}#modal .ep-b .ep-dots{margin:0}
#modal .ep-k{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:24px;padding-top:20px;border-top:1.5px solid var(--line)}#modal .ep-k small{display:block;font-size:10px;font-weight:500;line-height:15px;letter-spacing:1px;text-transform:uppercase;color:var(--muted)}#modal .ep-k b{font-size:20px;font-weight:500;line-height:30px}
@media(min-width:801px){#modal .mbox.ep-t{width:min(1000px,94vw);min-height:393px}#modal .mbox.ep-b{width:clamp(760px,70vw,2016px);max-width:94vw}#modal .ep-t .ep-h{margin:-6px -32px 0;padding:0 32px 24px;border-bottom:1px solid var(--line)}#modal .ep-t .tw{margin-top:32px}#modal .ep-t table{table-layout:fixed}#modal .ep-t th:nth-child(2){width:128px}#modal .ep-t th:nth-child(3){width:160px}#modal .ep-t th:nth-child(4){width:180px}#modal .ep-t th:nth-child(5){width:140px}#modal .ep-t th:nth-child(6){width:100px}#modal .ep-b table{table-layout:fixed}}
@media(max-width:800px){#modal .mbox.ep-c{padding:20px}#modal .ep-c .ep-h{margin-bottom:16px}#modal .ep-c .tw table{min-width:720px}#modal .ep-k{grid-template-columns:1fr 1fr}}`;
document.head.appendChild(css);

/* ---------- the menu behind three dots ---------- */
let MB=null,BUSY=false;
const shut=()=>{const m=$("#ep_menu");if(m)m.remove();MB=null};
function menu(el,items,w){if(MB===el){shut();return}shut();MB=el;const m=document.createElement("div");m.id="ep_menu";m.style.width=w+"px";if(w<100)m.className="s";
  m.innerHTML=items.map(([act,ic,t,d])=>`<button data-act="${act}" ${d||""}>${ic}${E(t)}</button>`).join("");document.body.appendChild(m);
  const b=el.getBoundingClientRect(),h=m.offsetHeight;m.style.left=Math.max(8,Math.min(b.right-w,innerWidth-w-8))+"px";m.style.top=(b.bottom+4+h>innerHeight?b.top-h-4:b.bottom+4)+"px";
  m.addEventListener("click",()=>setTimeout(shut,0))}
document.addEventListener("pointerdown",e=>{if(MB&&!e.target.closest("#ep_menu")&&!(MB.contains(e.target)))shut()},true);
["hashchange","resize"].forEach(n=>addEventListener(n,shut));addEventListener("scroll",shut,true);

/* ---------- side panel: over the page, or over the Summary breakdown when that is open ---------- */
let OK=null;
const layer=()=>$("#modal .ep-layer");
function side(title,body,go,fn,off){OK=fn;
  const html=`<div class="nl-h"><b>${title}</b><a href="#" data-act="epclose" aria-label="Close">✕</a></div><div class="ep-body">${body}</div><div class="nl-foot"><button class="btn link" data-act="epclose">Cancel</button><button class="btn pri" id="ep_go" data-act="epgo" ${off?"disabled":""}>${go}</button></div>`;
  if($("#modal.open .ep-b")){const o=layer();if(o)o.remove();$("#modal").insertAdjacentHTML("beforeend",`<div class="ep-layer"><div class="mbox nl-side" role="dialog" aria-modal="true">${html}</div></div>`)}
  else $(".mbox",modal(html)).classList.add("nl-side");
  const f=$("#modal .nl-side :is(input,select,textarea)");if(f){f.focus();if(f.select)f.select()}}
const close=()=>{const o=layer();if(o)o.remove();else closeModal()};
/* a minus, a plus or an "e" is a letter in a money box: the browser would take it and read the box as empty */
document.addEventListener("keydown",e=>{if(e.target.matches&&e.target.matches("#modal .ep-m input[type=number]")&&!e.ctrlKey&&!e.metaKey&&/^[eE+-]$/.test(e.key))e.preventDefault()});
/* after a save: the page is already redrawn, the breakdown behind the panel follows */
const done=()=>{if($("#modal.open .ep-b"))ACT.smxbreak();else closeModal()};
ACT.epclose=close;
ACT.epgo=()=>{const b=$("#ep_go");if(OK&&b&&!b.disabled&&!BUSY)return OK(b)};
document.addEventListener("click",e=>{if(e.target.classList&&e.target.classList.contains("ep-layer"))close()});
document.addEventListener("keydown",e=>{if(e.key!=="Escape")return;const dd=$("#modal .ep-dd");if(dd){dd.remove();e.stopPropagation()}else if(MB){shut();e.stopPropagation()}else if(layer()){close();e.stopPropagation()}},true);
const fld=(label,h)=>`<label class="ep-f"><span>${label}</span>${h}</label>`;
const box=(id,v,pre,post,ph)=>`<span class="ep-m">${pre?`<i>${pre}</i>`:""}<input id="${id}" type="number" step="any" min="0" value="${E(v)}" placeholder="${ph||""}" data-enter="epgo">${post?`<i>${post}</i>`:""}</span>`;
const val=id=>{const i=$("#"+id);return i?num(i.value):0};

/* ---------- Opportunity Total ---------- */
ACT.eptaxm=el=>menu(el,[["eptax",I.edit,"Edit"],["eptaxb",I.cash,"View Tax Breakdown"]],243);
ACT.eprngm=el=>menu(el,[["eprng",I.edit,"Edit"]],69);
/* the total is worked out in the browser and in the database, neither knows a tax: a rate above 0 would show a tax nobody charges */
ACT.eptax=()=>side("Edit Tax Rate",fld("Tax Rate *",box("ep_tax",0,"","%"))+`<p class="ep-n">Sales tax is not charged in this CRM and is not part of any total. Only 0 can be saved.</p>`,"Save Changes",()=>{
  const i=$("#ep_tax");if(i.value.trim()===""||num(i.value)!==0)return toast("Sales tax is not charged in this CRM. Only 0 can be saved.",true);close();toast("Tax rate: 0%")});
ACT.eptaxb=()=>{const c=CALC,jobs=["j1",...(EST.jobs||[]).map(j=>j.id)],L=(c.lines||[]).map(l=>({n:l.label,j:jobs.includes(l.job)?l.job:"j1",a:R(l.amount),d:R(l.disc)}));
  /* the discount of the whole opportunity is shared by the size of the charges, the last one takes the cents */
  const all=L.reduce((a,l)=>a+l.a-l.d,0),bot=R(num(c.discount)-L.reduce((a,l)=>a+l.d,0)),last=L.filter(l=>l.a-l.d>0).pop();let left=bot;
  L.forEach(l=>{l.b=l===last?0:all>0?R(bot*(l.a-l.d)/all):0;left=R(left-l.b)});if(last)last.b=left;
  const m=v=>v>0?"-"+money(v):"--",rows=jobs.map((id,i)=>{const G=L.filter(l=>l.j===id);return G.length?`<tr class="g"><td colspan="6">Job ${E(P.opp.quote_number)}-${i+1}</td></tr>`+G.map(l=>`<tr><td title="${E(l.n)}">${E(l.n)}</td><td class="r">${money(l.a)}</td><td class="r">${m(l.d)}</td><td class="r">${m(l.b)}</td><td class="r">${money(R(l.a-l.d-l.b))}</td><td class="r">${money(0)}</td></tr>`).join(""):""}).join("");
  $(".mbox",modal(`<div class="ep-h"><h2>Tax Breakdown --</h2><a href="#" data-act="closemodal" aria-label="Close">✕</a></div><div class="tw"><table><thead><tr><th></th><th class="r">Base Amount</th><th class="r">Line-Item Discount</th><th class="r">Bottom-Line Discount</th><th class="r">Taxable Amount</th><th class="r">Total Tax</th></tr></thead><tbody>${rows||'<tr><td colspan="6">No charges</td></tr>'}</tbody></table></div>`)).classList.add("ep-c","ep-t")};
ACT.eprng=()=>{const [lo,hi]=crmRangeOf(EST,CALC.total),own=Array.isArray(EST.price_range);
  side("Edit Price Range",fld("Price Range Low *",box("ep_lo",lo,"$"))+fld("Price Range High *",box("ep_hi",hi,"$"))+(own?`<p class="ep-n">This range was typed by hand and stays when the total changes. <a href="#" data-act="eprngauto">Use the automatic range</a></p>`:""),"Save",()=>{
    if(!X.mayEdit())return;const a=R(val("ep_lo")),b=R(val("ep_hi"));if(!(a>0)||!(b>0))return toast("Type both amounts",true);if(a>b)return toast("The low price is above the high price",true);
    if(a!==num(lo)||b!==num(hi)){EST.price_range=[a,b];X.save()}close()})};
ACT.eprngauto=()=>{if(!X.mayEdit())return;delete EST.price_range;X.save();close();toast("Price range: automatic")};
ACT.smxnte=()=>side((num(EST.nte)?"Edit":"Add")+" Not-to-Exceed",fld("Not-to-Exceed *",box("ep_nte",num(EST.nte)||0,"$"))+`<p class="ep-n">The most the customer will pay for this move. For the office, it is not printed on the estimate.${num(EST.nte)?" Save 0 to remove it.":""}</p>`,"Save",()=>{
  if(!X.mayEdit())return;const v=R(val("ep_nte"));if($("#ep_nte").value.trim()===""||v<0)return toast("Type an amount",true);if(v!==num(EST.nte)){EST.nte=v||"";X.save()}close()});

/* ---------- discounts ----------
   EST.discount stays the one number the price is worked out from. EST.discounts keeps the names behind it; when the two do not agree (changed somewhere else) the number wins. */
const discs=()=>{const L=Array.isArray(EST.discounts)?EST.discounts:[],n=num(EST.discount);return Math.abs(L.reduce((a,x)=>a+num(x.amount),0)-n)<0.005?L:n>0?[{name:"Amount Discount",amount:n}]:[]};
/* the amount of a percent discount is kept as it was when it was added; after the charges change the breakdown shows the percent it really is now */
const pctNow=x=>{const s=num(CALC.subtotal);return x.pct==null||!(s>0)||Math.abs(R(s*x.pct/100)-num(x.amount))<0.011?x.pct:num(x.amount)/s*100};
function setDiscs(L){if(L.length)EST.discounts=L;else delete EST.discounts;EST.discount=R(L.reduce((a,x)=>a+num(x.amount),0))||"";X.save()}
ACT.smxdisc=()=>{const g=(SET["smx:discounts"]||{}).global||{},O=(window.crmDiscounts?window.crmDiscounts():[]).map(x=>{const pc=x.discountType==="Percentage",n=String(x.name||"Discount").trim();return {n,pc:pc?num(x.amount)*100:0,a:num(x.amount),t:`${n} (${pc?R(num(x.amount)*100)+"%":money(x.amount)})`}});
  if(g.allowAmountDiscount!==false)O.push({n:"Amount Discount",t:"Amount Discount",ask:"$"});if(g.allowPercentageDiscount)O.push({n:"Percent Discount",t:"Percent Discount",ask:"%"});
  const have=discs();
  side("Add Discount",fld("Discount",`<select id="ep_d"><option value="" hidden>Discount</option>${O.map((x,i)=>`<option value="${i}">${E(x.t)}</option>`).join("")}</select>`)+`<div id="ep_da"></div>${g.allowAmountDiscount===false?'<p class="ep-n">Your own amounts are switched off in Settings, Job Discounts.</p>':""}${have.length?`<p class="ep-n" style="margin:0">On this estimate</p>${have.map((x,i)=>`<div class="ep-row"><span>${E(x.name)}</span><span>-${money(x.amount)}<a href="#" data-act="epdrm" data-i="${i}">Remove</a></span></div>`).join("")}`:""}`,"Add Discount",()=>{
    if(!X.mayEdit())return;const x=O[$("#ep_d").value];if(!x||$("#ep_d").value==="")return toast("Pick a discount",true);const v=x.ask?val("ep_dv"):0;if(x.ask&&!(v>0))return toast("Type the discount",true);if(x.ask==="%"&&v>100)return toast("A discount cannot be over 100%",true);
    const pct=x.ask==="%"?v:x.pc,a=pct?R(num(CALC.subtotal)*pct/100):x.ask?R(v):x.a;if(!(a>0))return toast(num(CALC.subtotal)>0?"This discount is too small":"The estimate has no charges yet",true);
    if(R(num(CALC.discount)+a)>R(CALC.subtotal))return toast("The discounts would be more than the charges, "+money(CALC.subtotal),true);
    setDiscs([...discs(),{name:x.n,amount:a,...(pct?{pct}:{})}]);done();toast("Discount added: "+money(a))});
  $("#ep_d").onchange=e=>{const x=O[e.target.value];$("#ep_da").innerHTML=x&&x.ask?fld(x.ask==="$"?"Amount *":"Percent of the subtotal *",x.ask==="$"?box("ep_dv","","$","","Amount"):box("ep_dv","","","%","Percent")):"";if(x&&x.ask)$("#ep_dv").focus()}};
ACT.epdrm=el=>{if(!X.mayEdit())return;const L=discs().slice(),x=L.splice(+el.dataset.i,1)[0];if(!x)return;setDiscs(L);done();toast("Discount removed")};

/* ---------- expenses added by hand: cost and net only, never the customer's price ---------- */
const CATS=()=>[...new Set([...(window.crmList?window.crmList("profitability/manual-expense-categories"):[]),"Additional Service","Credit Card Processing Fees","Fuel Cost","Lead Cost","Materials","Payroll","Payroll Taxes","Sales Commission","Truck Expenses","Workers' Comp"])];
const exps=()=>((P.opp.extra||{}).job_expenses||[]).slice();
/* the list is read again just before it is saved, so an expense a colleague added meanwhile stays. change(list) works on that fresh copy */
const sameExp=(L,x)=>{const k=v=>JSON.stringify([v.name,num(v.amount),v.note||"",v.at||""]),i=L.findIndex(v=>k(v)===k(x));if(i<0)throw new Error("This expense was changed by somebody else. Open the list again.");return i};
async function saveExps(change,log){const id=P.opp.id,f=await api("opp",{id}),L=((f.opp.extra||{}).job_expenses||[]).slice();change(L);const b=await restCall("crm_sales",{action:"extra_save",p:{id,key:"job_expenses",value:L,log}},true);if(!P||P.opp.id!==id)return;if(b&&b.opp)setBundle(b);if((location.hash||"").slice(1)!=="opp")return;refreshEst();return true}
function expense(i){const x=i==null?null:exps()[i];if(i!=null&&!x)return;const C=CATS();if(x&&!C.includes(x.name))C.unshift(x.name);
  side((x?"Edit":"Add")+" Expense",fld("Category *",`<span class="ep-m"><input id="ep_c" autocomplete="off" placeholder="Category" role="combobox" aria-expanded="false" value="${E(x&&x.name)}"></span>`)+fld("Description",`<textarea id="ep_n" maxlength="500">${E(x&&x.note)}</textarea>`)+fld("Total *",box("ep_a",x?x.amount:"","$","","Total")),x?"Save Changes":"+ Add Expense",async el=>{
    if(!X.mayEdit())return;const name=$("#ep_c").value.trim(),amount=R(val("ep_a"));if(!C.includes(name)||!(amount>0))return;const n={name,amount,note:$("#ep_n").value.trim(),at:new Date().toISOString(),by:(BOOT.me&&BOOT.me.name)||""};
    const pn=el.closest(".mbox");el.disabled=BUSY=true;
    try{if(await saveExps(L=>{if(x)L[sameExp(L,x)]={...x,...n,at:x.at||n.at,by:x.by||n.by};else L.push(n)},`Expense ${x?"changed":"added"}: ${name} ${money(amount)}`)&&pn.isConnected)done();toast(x?"Expense saved":"Expense added")}catch(e){el.disabled=false;fail(e)}finally{BUSY=false}},!x);
  const c=$("#ep_c"),ready=()=>{$("#ep_go").disabled=!(C.includes(c.value.trim())&&val("ep_a")>0)},hide=()=>{const d=$("#modal .ep-dd");if(d)d.remove();c.setAttribute("aria-expanded","false")};
  const show=all=>{hide();const k=all?"":c.value.trim().toLowerCase(),F=C.filter(v=>v.toLowerCase().includes(k)),d=document.createElement("div");d.className="ep-dd";d.innerHTML=F.map((v,n)=>`<div data-v="${E(v)}" class="${n===0&&k?"on":""}">${E(v)}</div>`).join("")||"<div>No match</div>";
    d.addEventListener("mousedown",e=>{e.preventDefault();const o=e.target.closest("[data-v]");if(o)pick(o.dataset.v)});c.parentElement.appendChild(d);c.setAttribute("aria-expanded","true")};
  const pick=v=>{c.value=v;hide();ready()};
  c.addEventListener("click",e=>{e.preventDefault();show(true)});c.addEventListener("input",()=>{show();ready()});c.addEventListener("blur",()=>{hide();const v=C.find(k=>k.toLowerCase()===c.value.trim().toLowerCase());if(v)c.value=v;ready()});
  c.addEventListener("keydown",e=>{const d=$("#modal .ep-dd");if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();if(!d)return show(true);const L=[...d.querySelectorAll("[data-v]")],n=L.findIndex(o=>o.classList.contains("on")),t=L[(n+(e.key==="ArrowDown"?1:n<0?0:-1)+L.length)%L.length];if(t){L.forEach(o=>o.classList.toggle("on",o===t));t.scrollIntoView({block:"nearest"})}}
    else if(e.key==="Enter"&&d){const o=d.querySelector(".on[data-v]");if(o){e.preventDefault();pick(o.dataset.v)}}});
  $("#ep_a").addEventListener("input",ready)}
ACT.epexp=()=>expense(null);
ACT.epexpe=el=>expense(+el.dataset.i);
ACT.epexpx=async el=>{if(!X.mayEdit())return;const x=exps()[+el.dataset.i];if(!x||BUSY)return;el.disabled=BUSY=true;try{if(await saveExps(L=>{L.splice(sameExp(L,x),1)},`Expense removed: ${x.name} ${money(x.amount)}`)&&$("#modal.open .ep-b"))done();toast("Expense removed")}catch(e){el.disabled=false;fail(e)}finally{BUSY=false}};

/* ---------- Estimated Profitability (Summary breakdown) ---------- */
ACT.epbm=el=>{const d=`data-i="${el.dataset.i}"`,k=el.dataset.k;menu(el,k==="exp"?[["epexpe",I.edit,"Edit",d],["epexpx",I.del,"Remove",d]]:k==="disc"?[["epdrm",I.del,"Remove",d]]:[["epre",I.re,"Recalculate"]],k==="auto"?140:112)};
ACT.epre=()=>{refreshEst();ACT.smxbreak();toast("Profit recalculated")};
ACT.smxbreak=()=>{const p=X.smProfit(),old=$("#modal"),top=old?old.scrollTop:0,dots=(k,i)=>`<td class="m"><button class="ep-dots" data-act="epbm" data-k="${k}" data-i="${i}" aria-label="Options">${I.dots}</button></td>`;
  const T=(h,rows,no)=>`<div class="tw"><table><thead><tr>${h.map(x=>`<th class="${x?"":"m"}">${x}</th>`).join("")}</tr></thead><tbody>${rows.join("")||`<tr><td class="no" colspan="${h.length}">${no}</td></tr>`}</tbody></table></div>`;
  const ok='<svg class="ok" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" role="img" aria-label="Yes"><path d="M5 13l5 5 9-11"/></svg>';
  /* what lowers the price: the discounts of the whole opportunity, then those typed into a charge */
  const D=p.src==="sm"?p.disc.map(x=>[x.type,x.desc,x.pct,x.total,null]):[...discs().map((x,i)=>[x.name,"",pctNow(x),x.amount,i]),...(CALC.lines||[]).filter(l=>num(l.disc)>0).map(l=>["Charge discount",l.label,null,l.disc,null])];
  $(".mbox",modal(`<div class="ep-h"><h2>Estimated Profitability</h2><a href="#" data-act="closemodal" aria-label="Close">✕</a></div>
   <div class="ep-s"><h3>Employee Compensation</h3></div>${T(["Role","Job","Estimated Total",""],p.comp.map(x=>`<tr><td>${E(x.role)}</td><td>${E(x.job)}</td><td>${money(x.total)}</td>${dots("auto","")}</tr>`),"No compensation")}
   <div class="ep-s"><h3>Other Expenses</h3><a href="#" data-act="epexp">${I.add}Add Expense</a></div>${T(["Expense Name","Description","Job","Auto-generated","Estimated Total",""],p.other.map(x=>`<tr><td>${E(x.name)}</td><td>${E(x.desc)||"--"}</td><td>${E(x.job)||"--"}</td><td>${x.auto||p.src==="sm"&&x.man==null?ok:""}</td><td>${money(x.total)}</td>${x.man!=null?dots("exp",x.man):dots("auto","")}</tr>`),"No other expenses")}
   <div class="ep-s"><h3>Discounts</h3><a href="#" data-act="smxdisc">${I.add}Add Discounts</a></div>${T(["Discount Type","Description","Discount %","Estimated Total",""],D.map(([t,d,pc,a,i])=>`<tr><td>${E(t)}</td><td>${E(d)||"--"}</td><td>${pc!=null?R(pc)+"%":"--"}</td><td>${money(a)}</td>${i==null?'<td class="m"></td>':dots("disc",i)}</tr>`),"No discounts added")}
   <div class="ep-k"><div><small>Total Revenue</small><b>${money(p.revenue)}</b></div><div><small>Total Cost</small><b>${money(p.cost)}</b></div><div><small>Net Profit</small><b>${money(p.net)}</b></div><div><small>Profit %</small><b style="color:${X.pfColor(p.pct)}">${num(p.pct).toFixed(2)}%</b></div></div>
   ${p.revenue>0?`<p style="margin:12px 0 0">Target for ${E(P.opp.move_type||"Local")} jobs: <b>${Math.round(X.pfTarget())}%</b>. ${p.pct>=X.pfTarget()?"This estimate meets it.":(n=>n?`A total of about <b>${money0(n)}</b> would reach it, with the same crew, hours and miles.`:"This estimate is under it.")(X.pfNeed(p))}</p>`:""}
   <p class="sml mut" style="margin:4px 0 0">${p.src==="sm"?"Smart Moving's own numbers for this estimate"+(p.other.some(x=>x.man!=null)?", plus the expenses added by hand.":"."):`Estimated with standard rates: crew $${num(p.R.crew_rate)}/hr per mover, sales ${num(p.R.sales_pct)}% of the total, truck $${num(p.R.truck_mile)}/mile and fuel $${num(p.R.fuel_mile)}/mile (round-trip miles).`}</p>`)).classList.add("ep-c","ep-b");
  $("#modal").scrollTop=top};
})();
