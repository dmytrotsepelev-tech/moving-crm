/* Quick command search (Dec 26, 2026), the Ctrl+K window of HubSpot, Attio and Close: press Ctrl+K (Command+K on a Mac), type a few letters, press Enter.
   Jumps to any page, report or part of the open job, starts the usual actions, and passes a name, phone or quote number on to the customer search.
   It only opens things. The last picks are kept in this browser. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),role=()=>((BOOT||{}).me||{}).role||"",admin=()=>role()==="admin",office=()=>/^(admin|dispatcher|dispatch|office)$/.test(role());
/* [page, name, other words people type, who] */
const PAGES=[["home","Home","dashboard start"],["callnext","Who to call next","leads chance score priority"],["cold","Going cold","quiet leads quotes no contact never called rotting"],["winback","Win back","past customers lost leads repeat"],["demand","Busy and slow days","price demand season"],["filltruck","Fill the truck","return load backhaul long distance empty miles"],["territory","Territory map","zip area",office],["coach","Call coach","script calls",admin],["meet","Customer picks a time","schedule call link meeting online booking",admin],["tv","Office screen","tv wallboard monitor dashboard"],
 ["calendars","Job Calendar","schedule"],["officecal","Office Calendar","appointments"],["rates","Rate Overrides","prices"],["tasks","Tasks","follow up todo"],["noanswer","Not answered","texts voicemail waiting reply inbox"],["drafts","Unsent messages","drafts saved text email note"],["nextstep","No next step","follow up reminder leads"],["missing","Missing details","incomplete jobs"],["pastdate","Past move date","old"],["doubles","Double leads","duplicate same customer twice"],["customers","Customers","clients profiles"],["accounts","Commercial Accounts","business"],
 ["dispatch","Dispatch","crew trucks board"],["fleet","Fleet & GPS","trucks motive map"],["crewapp","Crew App","movers"],["crewpay","Crew payroll","movers pay"],["accounting","Accounting","jobs payments payroll"],["storage","Storage","containers invoices"],["service","Customer Service","claims tickets"],["reputation","Reputation","reviews google yelp"],
 ["quoteform","Quote form","qr code link website partner",office],["talksearch","Search conversations","calls texts emails notes words said transcript",office],["textresults","Text results","which texts get answers templates",office],["emailresults","Email results","subject open opened template",office],["phonelines","Phone numbers","spam likely caller id reach answer",office],["insights","Insights","reports"],["charts","Charts","dashboard graphs reports",office],["estreviews","Reviews on the Estimate","customer testimonials google portal",office],["estquestions","Common Questions on the Estimate","faq answers customer page portal",office],["starred","Starred jobs","favorites star my list",office],["ownreports","Own reports","custom builder group",office],["salesreport","Sales report","speed to lead"],["marketing","Marketing report","ads cost"],["affmap","Affiliates map",""],["directmail","Direct mail","postcards"],["audience","Email Lists","mailchimp"],["briefing","Morning Briefing","today"],["forecast","Revenue Forecast","money ahead"],["weekly","Weekly Review","week report summary last week",office],["tracker","Time Tracker","hours"],["training","Training",""],["whatsnew","What's New","help new features updates"],["settings","Settings","setup",admin]];
const SALES=[["dashboard","Sales dashboard"],["new","New Leads"],["my","My Leads"],["followups","Follow-ups"],["goals","Sales Goals"]];
const TABS=[["sales","Sales tab"],["estimate","Estimate"],["inventory","Inventory"],["documents","Documents"],["payments","Payments"],["accounting","Accounting"],["profile","Customer profile"]];
const mem=()=>{try{return JSON.parse(localStorage.getItem("crm_qk")||"[]")}catch(_){return[]}},keep=id=>{try{localStorage.setItem("crm_qk",JSON.stringify([id,...mem().filter(x=>x!==id)].slice(0,6)))}catch(_){}};
/* id, group, name, words, run */
function list(){const L=[],add=(id,g,n,w,run)=>L.push({id,g,n,w:(n+" "+(w||"")).toLowerCase(),run});
  const o=(location.hash||"").slice(1)==="opp"&&typeof P!=="undefined"&&P&&P.opp;
  if(o){const nm=o.customer_name||"#"+o.quote_number;if(o.phone&&ACT.sxcall)add("j:call","This job","Call "+nm,"phone dial",()=>ACT.sxcall());
    const on=[...document.querySelectorAll('#view [data-act="otab"][data-t]')].map(b=>b.dataset.t);TABS.filter(t=>on.includes(t[0])).forEach(t=>add("j:"+t[0],"This job",t[1],"open "+nm,()=>ACT.otab({dataset:{t:t[0]}})))}
  if(window.crmStars)window.crmStars().slice(0,8).forEach(x=>add("f:"+x.id,"Starred",(x.name||"(no name)")+" #"+x.q+(x.note?", "+x.note:""),"star favorite",()=>openOpp(x.id)));
  if(o&&ACT.cgopen)add("j:guide","This job","Open the call guide","script playbook rebuttal",()=>ACT.cgopen());
  if(ACT.newlead)add("a:new","Do","New lead or opportunity","create add customer",()=>ACT.newlead());
  if(ACT.qpopen)add("a:price","Do","Quick Price","how much quote calculator estimate cost",()=>ACT.qpopen());
  if(ACT.keyhelp)add("a:keys","Do","Keyboard shortcuts","keys help hotkeys",()=>ACT.keyhelp());
  add("a:dark","Do","Switch between light and dark","theme color night",()=>ACT.theme&&ACT.theme());
  PAGES.forEach(p=>{if(VIEWS[p[0]]&&(!p[3]||p[3]()))add("p:"+p[0],"Pages",p[1],p[2],()=>go(p[0]))});
  SALES.forEach(t=>add("s:"+t[0],"Pages",t[1],"sales",()=>{ST.sales.tab=t[0];go("sales")}));
  if(window.crmReports&&window.openInsight&&VIEWS.insights)window.crmReports().forEach(r=>add("r:"+r[0],"Reports",r[1],"report "+(r[2]||""),()=>window.openInsight(r[0])));
  return L}
let box=null,rows=[],cur=0,ALL=[];
const close=()=>{if(box){box.remove();box=null}};
function find(q){const w=q.toLowerCase().split(/\s+/).filter(Boolean);
  if(!w.length){const m=mem().map(id=>ALL.find(x=>x.id===id)).filter(Boolean),job=ALL.filter(x=>x.g==="This job");return [...job,...m.filter(x=>!job.includes(x)).map(x=>({...x,g:"Used lately"})),...ALL.filter(x=>x.g!=="This job"&&!m.includes(x)&&x.g!=="Reports")].slice(0,24)}
  const sc=x=>{const n=x.n.toLowerCase();if(!w.every(t=>x.w.includes(t)))return 0;return (n.startsWith(q.toLowerCase())?8:0)+(w.every(t=>(" "+n).includes(" "+t))?4:0)+(w.every(t=>n.includes(t))?2:1)+(x.g==="Reports"?0:.5)};
  const L=ALL.map(x=>[sc(x),x]).filter(x=>x[0]).sort((a,b)=>b[0]-a[0]).slice(0,14).map(x=>x[1]);
  const s={id:"",g:"Customers",n:`Find customers and jobs: ${q}`,run:()=>ACT.gsearch({value:q})};
  const t=window.crmTalk&&office()&&q.length>2?[{id:"",g:"Calls, texts, emails and notes",n:`Find what was said: ${q}`,run:()=>window.crmTalk(q)}]:[];
  return /\d{3}|@/.test(q)?[s,...L,...t]:[...L,s,...t]}
function draw(){let g="";$("#qk_l").innerHTML=rows.map((r,i)=>{const h=r.g!==g?`<div class="qk-g">${E(g=r.g)}</div>`:"";return h+`<div class="qk-r${i===cur?" on":""}" role="option" aria-selected="${i===cur}" data-i="${i}">${E(r.n)}</div>`}).join("");
  const on=$("#qk_l .on");if(on)on.scrollIntoView({block:"nearest"})}
function pick(i){const r=rows[i];if(!r)return;close();if(r.id)keep(r.id);Promise.resolve().then(r.run).catch(e=>fail(e))}
function open(){if(!BOOT||!$("#view"))return;if(box)return close();if(typeof closeSearch==="function")closeSearch();ALL=list();cur=0;
  box=document.createElement("div");box.id="qk";box.innerHTML='<div class="qk-b" role="dialog" aria-label="Quick search"><input id="qk_i" placeholder="Go to a page, report or customer" autocomplete="off" aria-label="Go to"><div id="qk_l" role="listbox"></div><div class="qk-h">Up and down to move, Enter to open, Esc to close</div></div>';
  document.body.appendChild(box);rows=find("");draw();const i=$("#qk_i");i.focus();
  i.addEventListener("input",()=>{rows=find(i.value.trim());cur=0;draw()});
  box.addEventListener("mousedown",e=>{if(e.target===box)return close();const r=e.target.closest(".qk-r");if(r){e.preventDefault();pick(+r.dataset.i)}});
  box.addEventListener("keydown",e=>{if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();cur=(cur+(e.key==="ArrowDown"?1:-1)+rows.length)%rows.length;draw()}else if(e.key==="Enter"){e.preventDefault();e.stopPropagation();pick(cur)}else if(e.key==="Escape"){e.stopPropagation();close()}})}
document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==="k"){e.preventDefault();open()}});
window.addEventListener("hashchange",close);
const st=document.createElement("style");
st.textContent=`#qk{position:fixed;inset:0;background:rgba(0,0,0,.3);z-index:120;display:flex;justify-content:center;align-items:flex-start;padding:10vh 12px 0}.qk-b{width:min(600px,100%);max-height:70vh;display:flex;flex-direction:column;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:10px;box-shadow:0 18px 50px rgba(0,0,0,.35);overflow:hidden}
#qk_i{border:0;border-bottom:1px solid var(--line);border-radius:0;background:transparent;color:inherit;font-size:17px;padding:15px 18px;width:100%;outline:none;box-shadow:none}#qk_l{overflow:auto;padding:6px 0}.qk-g{font-size:11.5px;color:var(--muted);padding:8px 18px 3px}.qk-r{padding:8px 18px;cursor:pointer;font-size:14px}.qk-r:hover,.qk-r.on{background:var(--accent-soft)}.qk-h{font-size:11.5px;color:var(--muted);border-top:1px solid var(--line);padding:7px 18px}`;
document.head.appendChild(st);
})();
