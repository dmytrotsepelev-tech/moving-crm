/* Settings module: same menu as Smart Moving's Settings. Loaded after index.html's main script.
   Existing editors (company, users, tariff, documents...) are reused; every other page is stored in crm_settings as x_<key>.
   Each page can show what Smart Moving had on the same page (copied Dec 8, 2026) so nothing is lost. */
(function(){
const OLD=VIEWS.settings;
// [key, label, kind, smart moving page, help]
const MENU=[
 ["Company Settings",[
  ["company","Company Details","old:company","company"],
  ["hours","Business Hours","hours","company","Office hours. Used for follow-up times and (later) automatic messages."],
  ["audit","Company Audit Activity","audit","company-audit-activity"],
  ["branches","Branches","lines","branches","One per line: Name | phone | SMS number | dispatch address | sales tax %"],
  ["branding","Branding","branding","branding"],
  ["distribution","Distribution Lists","kv","distribution-lists","Email addresses that get each notice. Separate several with commas.",[["booked","Booked & cancelled job notices"],["accepted","Estimate accepted / signed notices"],["inventory","Inventory submitted notices"],["document","Document signed notices"],["review","Low review notices"]]],
  ["payments","Payment Gateways","old:payments","payment-gateways"],
  ["roles","Roles & Permissions","roles","roles-permissions"],
  ["users","User Management","old:users","user-management"],
  ["licenses","User Application Licenses","lines","user-application-licenses","For the crew app (not built yet). One per line: Person | app | access level"],
  ["social","Social Media","kv","social-media","Links to your pages. They go in email footers and the customer portal.",[["website","Website"],["google","Google Business Profile"],["yelp","Yelp"],["facebook","Facebook"],["instagram","Instagram"],["youtube","YouTube"],["tiktok","TikTok"],["linkedin","LinkedIn"],["x","X (Twitter)"],["nextdoor","Nextdoor"],["thumbtack","Thumbtack"],["bbb","BBB"],["trustpilot","Trustpilot"],["pinterest","Pinterest"],["reddit","Reddit"]]],
  ["smsusage","Text Message Usage","smsusage","text-message-usage"],
  ["smscampaign","SMS Campaigns","lines","sms-campaign","One per line: Campaign name | who gets it | message. Campaigns are saved here; sending them is not switched on yet."],
  ["emailtpl","Email / SMS Templates","emailtpl","email-and-sms-templates"],
  ["email","Email (info@ mailbox)","old:email",""],
  ["labs","Labs","labs","smartmoving-labs"]]],
 ["Estimates",[
  ["estcommon","Common","ref","estimate-common"],
  ["customfields","Custom Information Fields","lines","custom-information-fields","One per line: Field name | type (text, number, yes/no, list) | choices"],
  ["sizes","Move & Room Sizes","old:sizes","move-room-size"],
  ["priceranges","Price Ranges","lines","range-tables","One per line: From | To | low % | high %"],
  ["hourlyranges","Hourly Ranges","lines","hourly-ranges","One per line: From hours | To hours | shown as"],
  ["cancelreasons","Cancellation Reasons","lines","job-cancellation","One per line"],
  ["inventory","Inventory","old:inventory","inventory"],
  ["parking","Parking Options","lines","parking-options","One per line"],
  ["property","Property Types","old:property","property-types"],
  ["regions","Regions","lines","regions","One per line: Name | description"],
  ["servicetypes","Service Types","ref","service-types"],
  ["tags","Tags","lines","job-attributes","One per line"]]],
 ["Tariffs",[
  ["tariff","Tariff Library","tariffs","tariffs"],
  ["opptypes","Opportunity Types","ref","tariff-opportunity-type-settings"],
  ["valuation","Valuation Templates","old:valuation","tariff-valuation-templates"],
  ["handicaps","Handicaps","ref","tariff-handicaps"],
  ["services","Additional Services","old:services","additional-services"],
  ["deposits","Deposits","old:deposits","deposits"]]],
 ["Sales",[
  ["salescommon","Common","ref","sales-common"],
  ["badreasons","Bad Lead Reasons","lines","bad-lead-reasons","One per line"],
  ["lostreasons","Lead Lost Reasons","lines","lead-lost-reasons","One per line"],
  ["providers","Lead Providers","ref","lead-providers"],
  ["statuses","Lead Statuses","old:statuses","lead-statuses"],
  ["sources","Referral Sources","old:sources","referral-source"],
  ["scripts","Sales Scripts","scripts","sales-scripts"],
  ["templates","Sales Templates","old:templates","sales-templates"]]],
 ["Customer Portal",[
  ["portal","Common","old:portal","customer-portal-common"],
  ["online","Online Estimates","ref","customer-portal-types"]]],
 ["Smart Reputation",[
  ["reviews","Review Settings","ref","smart-reputation/review-settings"],
  ["mktspend","Marketing Spend","ref","smart-reputation/marketing-spend"],
  ["crewbonus","Crew Review Bonuses","ref","smart-reputation-settings/crew-review-bonuses"],
  ["afftags","Affiliate Tags","ref","smart-reputation/affiliate-tags"]]],
 ["Forms & Documents",[
  ["docs","Document Library","old:docs","document-library"],
  ["embedform","Embedded Form","embed","quote-form"],
  ["jsform","JavaScript Form","embed","javascript-form"]]],
 ["Dispatch",[
  ["dispcommon","Common","ref","dispatch-common"],
  ["windows","Arrival Windows","old:windows","arrival-windows"],
  ["fleet","Fleet","old:fleet","trucks"],
  ["crew","Crew Members","old:crew","crew-members"],["teams","Crews (rows on the Schedule)","lines","","One crew per line. These are the rows on Dispatch → Scheduling, like A Team, B Team in Smart Moving."],
  ["crewtags","Truck and Crew Tags","lines","tags","One per line"],
  ["capacity","Capacity","ref","capacity"],
  ["crewevents","Crew Event Templates","ref","crew-event-templates"]]],
 ["Claims",[
  ["claimsgen","General Settings","ref","claims/general-settings"],
  ["claimstat","Statuses","lines","claims/statuses","One per line"],
  ["commodities","Commodities","lines","claims/commodities","One per line"],
  ["complaints","Complaint Types","lines","claims/complaint-types","One per line"],
  ["settlements","Settlement Types","lines","claims/settlement-types","One per line"],
  ["claimsaudit","Claims Audit Log","audit","claims/audit-log"]]],
 ["Storage",[["storage","Storage settings","ref","storage-common"]]],
 ["Accounting & Profitability",[
  ["acccommon","Common","ref","accounting-common"],
  ["cardfees","Credit Card Fees","ref","credit-card-fees"],
  ["discounts","Job Discounts","lines","job-discounts","One per line: Name | amount or %"],
  ["gptargets","Gross Profit Targets","ref","gross-profit-targets"],
  ["expenses","Automatic Expense Rules","ref","automatic-expense-rules"]]],
 ["Integrations",[["integrations","Integration Library","integrations","integrations"]]],
 ["Workflow Automation",[
  ["automation","Automation Rules","automation","automation-rules"],
  ["tasktpl","Task Templates","lines","task-templates","One per line: Name | type (call, text, email) | due after (days)"]]]];
const CUSTOM=()=>(Array.isArray(SET.x_custom)?SET.x_custom:[]).map(n=>["c_"+String(n).toLowerCase().replace(/[^a-z0-9]+/g,"_"),n,"lines","","Your own page. Write anything you want here, one item per line or free text."]);
const ALLMENU=()=>[...MENU,["My own settings",CUSTOM()]];
const EXTRA=k=>`<div style="margin-top:18px;border-top:1px dashed var(--line);padding-top:12px"><label><b>Add anything you want on this page</b><span class="mut sml" style="display:block">Extra options, rules, notes, numbers. Saved with this page for the whole team.</span><textarea id="x_extra" style="min-height:110px">${esc(SET["x_extra_"+k]||"")}</textarea></label><div style="margin-top:8px"><button class="btn" data-act="xextra" data-k="${k}">Save my additions</button></div></div>`;
const FIND=k=>{for(const g of ALLMENU())for(const i of g[1])if(i[0]===k)return i;return null};
const X=k=>SET["x_"+k];
const REFC={};const smRef=async pg=>{if(REFC[pg])return REFC[pg];try{const c=JSON.parse(localStorage.getItem("smref3:"+pg)||"null");if(c&&Date.now()-c.t<6*3600e3){REFC[pg]=c.d;api("sm_ref",{page:pg}).then(d=>{REFC[pg]=d;try{localStorage.setItem("smref3:"+pg,JSON.stringify({t:Date.now(),d}))}catch(_){}}).catch(()=>{});return c.d}}catch(_){}
  const d=REFC[pg]=await api("sm_ref",{page:pg});try{localStorage.setItem("smref3:"+pg,JSON.stringify({t:Date.now(),d}))}catch(_){}return d};
const LIST=(v,title)=>{const rows=String(v||"").split("\n").map(x=>x.trim()).filter(Boolean);return `<textarea id="x_val" hidden>${esc(v||"")}</textarea><div class="xl" id="x_list"><div class="xl-top"><span class="mut sml">${rows.length} item${rows.length===1?"":"s"}</span><button class="btn link" data-act="xladd">⊕ Add</button></div><div class="xl-h"><span></span><span>NAME</span><span></span></div><div id="x_rows">${rows.map(r=>LROW(r)).join("")}</div></div>`};
const LROW=r=>`<div class="xl-row"><span class="xl-g">☰</span><input value="${esc(r)}"><button class="xl-x" data-act="xldel" title="Remove">⋮ ×</button></div>`;
const recsFrom=deep=>(deep||[]).filter(x=>x.key[0]==="R"&&!x.key.includes("#tab:")&&(x.inputs||[]).length).map(x=>{const f=[];(x.inputs||[]).forEach((v,n)=>{const i=v.lastIndexOf(" = ");let l=(i>0?v.slice(0,i):"").trim()||("Option "+(n+1)),val=i>=0?v.slice(i+3):v;if(f.some(y=>y[0]===l))l=l+" "+(n+1);f.push([l,val])});(x.rich||[]).filter(Boolean).forEach((r,n)=>f.push(["Text"+(n?" "+(n+1):""),r]));return {f}});
const recsFull=d=>{const recs=recsFrom(d.deep);if(recs.length&&recs.every(r=>r.f.length===1)&&d.text){const have=new Set(recs.map(r=>String(r.f[0][1]).trim())),lines=String(d.text).split("\n").map(x=>x.trim()),st=lines.indexOf(String(recs[0].f[0][1]).trim());if(st>=0)for(const l of lines.slice(st)){if(/^chevron_right/.test(l))break;if(l&&l.length>1&&!/\t/.test(l)&&!have.has(l)&&!/^[\u200c\s]*$/.test(l)){have.add(l);recs.push({f:[[recs[0].f[0][0],l]]})}}}return recs};
const TBLC={};
const TBL=(k,recs)=>{TBLC[k]=recs;const cols=[];recs.forEach(r=>r.f.forEach(x=>{if(!cols.includes(x[0])&&cols.length<5&&String(x[1]).length<60)cols.push(x[0])}));const cell=v=>v==="ON"?'<span class="xck">✓</span>':v==="off"?"":esc(String(v).slice(0,60));
  return `<div class="xt"><div class="xl-top"><span class="mut sml">${recs.length} item${recs.length===1?"":"s"}</span><button class="btn link" data-act="xtadd" data-k="${k}">⊕ Add New</button></div><div class="tw" style="box-shadow:none;border:0"><table class="xtt"><thead><tr><th style="width:28px"></th>${cols.map(c=>`<th>${esc(c.toUpperCase())}</th>`).join("")}<th style="width:40px"></th></tr></thead><tbody>${recs.map((r,i)=>`<tr class="row" data-act="xtedit" data-k="${k}" data-i="${i}"><td class="xl-g">☰</td>${cols.map(c=>{const x=r.f.find(y=>y[0]===c);return `<td>${x?cell(x[1]):""}</td>`}).join("")}<td class="r">⋮</td></tr>`).join("")||`<tr><td colspan="${cols.length+2}" class="mut">Nothing here yet.</td></tr>`}</tbody></table></div></div>`};
const PANEL=(k,i)=>{const recs=TBLC[k]||[],r=recs[i]||{f:(recs[0]?recs[0].f.map(x=>[x[0],x[1]==="ON"||x[1]==="off"?"off":""]):[["Name",""]])},it=FIND(k);
  const fld=(x,n)=>x[1]==="ON"||x[1]==="off"?`<label class="chk" style="display:flex;gap:8px;align-items:center;margin:10px 0"><input type="checkbox" data-n="${n}" ${x[1]==="ON"?"checked":""}> ${esc(x[0])}</label>`:String(x[1]).length>90||/^Text/.test(x[0])?`<label style="display:block;margin:10px 0">${esc(x[0])}<textarea data-n="${n}" style="min-height:${String(x[1]).length>400?260:90}px">${esc(x[1])}</textarea></label>`:`<label style="display:block;margin:10px 0">${esc(x[0])}<input data-n="${n}" value="${esc(x[1])}"></label>`;
  document.getElementById("x_panel")?.remove();const d=document.createElement("div");d.id="x_panel";d.innerHTML=`<div class="xp-bg" data-act="xtclose"></div><div class="xp"><div class="xp-h"><b>${esc(it?it[1]:"")} Settings</b><button data-act="xtclose" title="Close">✕</button></div><div class="xp-b" data-k="${k}" data-i="${i}">${r.f.map(fld).join("")}</div><div class="xp-f">${i>=0&&i<recs.length?`<button class="btn bad" data-act="xtdel" data-k="${k}" data-i="${i}">Delete</button>`:""}<span style="flex:1"></span><button class="btn" data-act="xtclose">Cancel</button><button class="btn pri" data-act="xtsave" data-k="${k}" data-i="${i}">${i>=0&&i<recs.length?"Update":"Add"}</button></div></div>`;document.body.appendChild(d)};
const tblStore=async(k,recs)=>{const it=FIND(k);await api("setting_save",{key:"x_tbl_"+k,value:recs});if(it&&it[2]==="lines")await api("setting_save",{key:"x_"+k,value:recs.map(r=>(r.f[0]||["",""])[1]).filter(Boolean).join("\n")});BOOT_AT=0;toast("Saved");document.getElementById("x_panel")?.remove();route()};
const deepBlock=list=>{if(!list||!list.length)return "";const ttl=x=>{const t=String(x.text||"").split("\n").map(y=>y.trim()).filter(y=>y&&!/^(chevron_right|arrow_back|close|Back|Save|Cancel|Settings)$/i.test(y));const tab=(x.key.split("#tab:")[1]||""),row=(x.key.split("#")[1]||"");const seg=x.key.split("#")[0].split("/").pop(),sg=/^[0-9a-f-]{30,}$|^edit$/.test(seg)?"":seg.replace(/-/g," ");return (x.key[0]==="R"?row:(t[0]||x.key.slice(2))+(sg&&!(t[0]||"").toLowerCase().includes(sg)?" — "+sg:"")+(tab?" · "+tab:"")).slice(0,110)};
  return `<h3 style="margin:18px 0 6px">Inside this page in Smart Moving (${list.length})</h3><p class="mut sml">Each line is a sub-page, tab or item I opened in Smart Moving. Click one to see everything that was in it.</p>`+list.map(x=>{const f=(x.inputs||[]).filter(v=>v&&v.replace(/[=\s]/g,"").length>1&&!/ = (off)?$/.test(v)),rich=(x.rich||[]).filter(Boolean);
   return `<details class="xdeep"><summary>${esc(ttl(x))}</summary>${f.length?`<div class="tw" style="margin:8px 0"><table><tbody>${f.map(v=>{const i=v.lastIndexOf(" = ");return `<tr><td>${esc(v.slice(0,i))}</td><td><b>${esc(v.slice(i+3))}</b></td></tr>`}).join("")}</tbody></table></div>`:""}${rich.map(r=>`<pre class="xpre">${esc(r)}</pre>`).join("")}<pre class="xpre">${esc(String(x.text||"").replace(/\n{3,}/g,"\n\n"))}</pre></details>`}).join("")};
const smBlock=async pg=>{if(!pg)return "";let d={};try{d=await smRef(pg)}catch(_){}
  if(!d||!d.text)return `<p class="mut sml" style="margin-top:14px">Nothing was copied from Smart Moving for this page yet.</p>`;
  const f=[...(d.inputs||[]),...(d.sels||[])].filter(x=>x&&x.replace(/[=\s]/g,"").length>1);
  return `<details style="margin-top:16px"${f.length?"":""}><summary style="cursor:pointer;font-weight:600;color:var(--link)">What Smart Moving had on this page (copied Dec 8, 2026)</summary>
   ${f.length?`<div class="tw" style="margin:8px 0"><table><tbody>${f.map(x=>{const i=x.lastIndexOf(" = ");return `<tr><td>${esc(x.slice(0,i))}</td><td><b>${esc(x.slice(i+3))}</b></td></tr>`}).join("")}</tbody></table></div>`:""}
   <pre style="white-space:pre-wrap;font:inherit;font-size:12.5px;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:10px;max-height:420px;overflow:auto">${esc(String(d.text).replace(/chevron_right[\s‌]*$/,"").replace(/\n{3,}/g,"\n\n"))}</pre></details>${deepBlock(d.deep)}`};
const smLines=async(pg,after)=>{try{const d=await smRef(pg);const t=String(d.text||"");const i=after?t.search(after):-1;if(after&&i<0)return "";return (after?t.slice(i).split("\n").slice(1):t.split("\n")).map(x=>x.trim()).filter(x=>x&&!/^(chevron_right|add_circle_outline|Add Row|[‌\s]*)$/.test(x)).join("\n")}catch(_){return ""}};
const TA=(id,v,h=220)=>`<textarea id="${id}" style="min-height:${h}px">${esc(v||"")}</textarea>`;
const F=(l,id,v,t="text",c="",x="")=>`<label class="${c}">${l}<input id="${id}" type="${t}" value="${esc(v??"")}" ${x}></label>`;
const SAVE=k=>`<div style="margin-top:12px"><button class="btn pri" data-act="xsave" data-k="${k}">Save changes</button></div>`;
const HOURS_DEF={Mon:"8:00 AM - 6:00 PM",Tue:"8:00 AM - 6:00 PM",Wed:"8:00 AM - 6:00 PM",Thu:"8:00 AM - 6:00 PM",Fri:"8:00 AM - 6:00 PM",Sat:"8:00 AM - 6:00 PM",Sun:"Closed"};
const ROLES=["Admin","Sales","Dispatch","Customer Service","Accounting"],PERMS=["See all leads","Edit estimates","Send estimates & contracts","Take payments","Dispatch board","Customer service & claims","Accounting","Reports & insights","Settings","Delete records"];
const ROLE_DEF={Admin:PERMS.slice(),Sales:PERMS.slice(0,4),Dispatch:[PERMS[0],PERMS[4]],"Customer Service":[PERMS[0],PERMS[5]],Accounting:[PERMS[0],PERMS[3],PERMS[6],PERMS[7]]};
const AUTO_DEF=[{name:"Lead Automation Rule",on:false,trigger:"New lead received",steps:"Route the lead to: Eugene & Emmanuel"},{name:"2+1+1 Follow Up Lead Assigned",on:false,trigger:"Lead assigned to a salesperson",steps:"Call + text + email right away\nDay 2: call\nDay 3: call\nDay 4: call"},{name:"5x (leads you spoke to)",on:false,trigger:"Estimate sent to customer",steps:"Day 1: tentative reservation call\nDay 2: follow-up call\nDay 4: text\nDay 7: email\nDay 10: last call"}];

async function page(it,adm){
  const k=it[0],kind=it[2],sm=it[3],help=it[4]||"";let b=`<h2>${esc(it[1])}</h2>${help?`<p class="mut sml">${esc(help)}</p>`:""}`;
  let recs=SET["x_tbl_"+k]||null;if(!recs&&sm&&(kind==="lines"||kind==="ref")){try{recs=recsFull(await smRef(sm))}catch(_){recs=[]}}
  if(recs&&recs.length&&(kind==="lines"||kind==="ref")){b+=`<p class="mut sml">Click a row to open it. ${SET["x_tbl_"+k]?"":"Copied from Smart Moving; it becomes your own list the first time you save a change."}</p>`+TBL(k,recs)+await smBlock(sm)}
  else if(kind==="lines"){let v=X(k);if(k==="teams"&&v==null)v="A Team\nB Team\nC Team\nCrew Name 1\nCrew Name 2\nCrew Name 3";if(v==null&&sm){const guess={cancelreasons:/CANCELLATION REASONS/,badreasons:/BAD LEAD REASONS/,lostreasons:/\nNAME\n/,parking:/DESCRIPTIONS/}[k];if(guess)v=await smLines(sm,guess);if(!v){v=await smLines(sm);if(v)b+=`<p class="mut sml">Filled in from your Smart Moving page. Change anything, then press Save.</p>`}}
    b+=LIST(v)+SAVE(k)+await smBlock(sm)}
  else if(kind==="ref"){b+=`<p class="mut sml">This page keeps what you had in Smart Moving, plus your own notes. It does not change how the CRM works yet.</p><label>Values for the CRM (starts as a copy of Smart Moving; change anything)${TA("x_val",X(k)??await smLines(sm),260)}</label>${SAVE(k)}`+(await smBlock(sm)).replace("<details","<details open")}
  else if(kind==="kv"){const o=X(k)||{};if(k==="social"&&!o.website)o.website=SET.company.website||"https://elitefurnituremoving.com";b+=`<div class="grid" style="margin-top:10px">${it[5].map(f=>F(f[1],"x_f_"+f[0],o[f[0]],"text","w2")).join("")}</div>${SAVE(k)}`+await smBlock(sm)}
  else if(kind==="hours"){const o={...HOURS_DEF,...(X(k)||{})};b+=`<div class="grid" style="margin-top:10px">${Object.keys(HOURS_DEF).map(d=>F(d,"x_f_"+d,o[d])).join("")}${F("Time zone","x_f_tz",o.tz||"Pacific (Los Angeles)")}${F("Main phone number","x_f_phone",o.phone||SET.company.phone)}${F("System SMS number (texts go out from this number)","x_f_sms",o.sms||SET.company.phone,"text","w2")}</div><p class="mut sml">Write “Closed” for a day off. The system SMS number is the same as the main company number.</p>${SAVE(k)}`}
  else if(kind==="audit"){const rows=adm?await api("audit_list",{limit:200,q:ST.auditq||""}):[];
    b+=`<p class="mut sml">Every change made in the CRM: who, when and what. Nobody can edit or delete these lines, including admins.</p><div class="filters"><input id="x_aq" placeholder="Search a name, action or quote #" value="${esc(ST.auditq||"")}" data-enter="xaudit"><button class="btn" data-act="xaudit">Search</button></div>
     <div class="tw"><table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Quote</th><th>Details</th></tr></thead><tbody>${rows.map(r=>`<tr><td class="nw">${fts(r.at)}</td><td>${esc(r.who||"")}<div class="mut sml">${esc(r.role||"")}</div></td><td>${esc(String(r.action).replace(/_/g," "))}</td><td>${r.quote_number?"#"+r.quote_number:""}</td><td class="sml" style="overflow-wrap:anywhere">${esc(r.detail||"")}</td></tr>`).join("")||'<tr><td colspan="5" class="mut">Nothing logged yet. Logging started Dec 8, 2026.</td></tr>'}</tbody></table></div>`+await smBlock(sm)}
  else if(kind==="branding"){const o=X(k)||{};b+=`<div style="display:flex;gap:18px;align-items:center;margin:10px 0"><img src="${LOGO}" alt="" style="height:90px;background:#fff;border-radius:8px;padding:8px"><div class="mut sml">Logo used on the sign-in page, estimates, emails and the customer portal.</div></div><div class="grid">${F("Brand color (buttons, headers)","x_f_color",o.color||"#15803d")}${F("Email header color","x_f_email_color",o.email_color||"#14532d")}${F("Name shown on emails","x_f_from_name",o.from_name||"Elite Furniture Moving","text","w2")}${F("Email footer line","x_f_footer",o.footer||"(619) 731-0745 · 1720 Cleveland Avenue, National City, CA 91950 · elitefurnituremoving.com","text","w2")}</div>${SAVE(k)}`+await smBlock(sm)}
  else if(kind==="roles"){const o=X(k)||ROLE_DEF;b+=`<p class="mut sml">What each role may do. <b>For now every user is an Admin</b>, so these boxes describe the plan and are not enforced yet, except that only Admins can change Settings and users.</p><div class="tw"><table><thead><tr><th>Permission</th>${ROLES.map(r=>`<th>${r}</th>`).join("")}</tr></thead><tbody>${PERMS.map((p,pi)=>`<tr><td>${p}</td>${ROLES.map((r,ri)=>`<td><input type="checkbox" class="x_perm" data-r="${r}" data-p="${esc(p)}" ${(o[r]||[]).includes(p)?"checked":""} ${r==="Admin"?"disabled":""}></td>`).join("")}</tr>`).join("")}</tbody></table></div>${SAVE(k)}`+await smBlock(sm)}
  else if(kind==="smsusage"){const u=await api("sms_usage");b+=`<p class="mut sml">Texts on your RingCentral numbers, by month.</p><div class="tw"><table><thead><tr><th>Month</th><th class="r">Sent</th><th class="r">Received</th><th class="r">People texted</th></tr></thead><tbody>${u.map(x=>`<tr><td>${esc(x.m)}</td><td class="r">${x.sent}</td><td class="r">${x.received}</td><td class="r">${x.people}</td></tr>`).join("")||'<tr><td colspan="4" class="mut">No texts found.</td></tr>'}</tbody></table></div>`+await smBlock(sm)}
  else if(kind==="emailtpl"){const t=await api("sm_templates",{key:ST.tplkey||""}),cur=t.find(x=>x.key===ST.tplkey),live={"New Estimate Request Response":"Built in the CRM, switched off","Estimate Signed / Accepted Customer Notification":"Sent by the CRM","Opportunity Booked":"Sent by the CRM when the deposit is paid","Send Quote":"Sent by the CRM (“Email it to the customer”)"};
    b+=`<p class="mut sml">All ${t.length} email and text templates copied from Smart Moving, word for word. Click one to read it. “In the CRM” shows which ones the CRM already sends.</p>
     ${cur?`<div class="card" style="margin:10px 0"><div class="ch"><h3>${esc(cur.title)}</h3><span class="sp"></span><button class="btn sm" data-act="xtpl" data-k="">Close</button></div><p class="mut sml">${esc(cur.meta||"")}</p><p><b>Subject:</b> ${esc(cur.subject||"")}</p>${cur.sms?`<p><b>Text message:</b></p><pre style="white-space:pre-wrap;font:inherit;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:10px">${esc(cur.sms)}</pre>`:""}<p><b>Email:</b></p><iframe sandbox="" style="width:100%;height:420px;border:1px solid var(--line);border-radius:8px;background:#fff" srcdoc="${esc(cur.email_html||"")}"></iframe></div>`:""}
     <div class="tw"><table><thead><tr><th>Template</th><th>Subject</th><th>Text</th><th>In the CRM</th></tr></thead><tbody>${t.map(x=>`<tr><td><a href="#" data-act="xtpl" data-k="${esc(x.key)}">${esc(x.title)}</a><div class="mut sml">${esc(String(x.meta||"").slice(0,110))}</div></td><td>${esc(x.subject||"")}</td><td>${x.sms?"Yes":""}</td><td class="sml">${esc(live[x.title]||"Saved, not sending yet")}</td></tr>`).join("")}</tbody></table></div>`}
  else if(kind==="labs"){b+=`<p>Dark mode is the <b>Dark / Light</b> button at the top right of the CRM. Nothing else from Smart Moving Labs is needed here.</p>`+await smBlock(sm)}
  else if(kind==="scripts"){b+=`<p class="mut sml">Scripts and rebuttals for the sales team. They open from the <b>Sales scripts</b> button at the top of every page. Start a script with a line like “# Incoming - Large Sale”.</p>${TA("x_val",X(k)??await smLines(sm),420)}${SAVE(k)}`+(await smBlock(sm)).replace("<details","<details open")}
  else if(kind==="tariffs"){b+=`<p class="mut sml">Your Smart Moving tariff library. “Guaranteed Local (per cu ft)” is the one the CRM prices with today.</p>
     <div class="card" style="margin:10px 0"><div class="ch"><h3>${esc(SET.tariff.name||"Guaranteed Local (per cu ft)")}</h3><span class="chip">Active in the CRM</span><span class="sp"></span><button class="btn pri sm" data-act="setgo" data-k="tariff_edit">Open: rates, access fees, fuel & travel, crew rules</button></div><div class="mut sml">Core setup · labor rates · materials & packing (Additional Services) · transportation rules · valuation · deposits</div></div>
     <label>Other tariffs (notes until they are built)${TA("x_val",X(k),100)}</label>${SAVE(k)}`+(await smBlock(sm)).replace("<details","<details open")}
  else if(kind==="embed"){const u="https://bkymlwbzrfsqdgpiyeed.supabase.co/functions/v1/crm-lead-intake";b+=`<p>A quote form on your website can send leads straight into the CRM. Your web person points the form at this address:</p><pre style="white-space:pre-wrap;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:10px">${u}</pre><p class="mut sml">Fields it accepts: name, phone, email, move_date, move_size, origin, origin_zip, destination, dest_zip, notes, source. It also needs the private intake key, which I will give to whoever sets up the form. The website form is not connected yet; website leads still arrive through the Smart Moving copy.</p>`+await smBlock(sm)}
  else if(kind==="integrations"){let st={},ml={};try{st=await api("stripe_status")}catch(_){}try{ml=await api("mail_status")}catch(_){}const o=X(k)||{};
    const card=(n,s,ok,d)=>`<div class="card" style="margin:0"><div class="ch"><h3>${n}</h3><span class="sp"></span><span class="chip ${ok===true?"":ok===false?"warn":"gray"}">${s}</span></div><div class="mut sml">${d}</div></div>`;
    b+=`<div class="cols" style="margin-top:10px">
     ${card("Stripe (card payments)",st.connected?"Connected · "+(st.mode||""):"Not connected",!!st.connected,"Deposits from the estimate page. Set up under Payment Gateways.")}
     ${card("Email · info@elitefurnituremoving.com",ml.connected?"Connected":"Not connected",!!ml.connected,"Estimates, signed copies and booking emails.")}
     ${card("RingCentral · calls & texts","Calls connected · texting blocked",false,"Calls and texts copy in every 20 minutes. Sending texts from the CRM is refused by RingCentral: not enough texting credits.")}
     ${card("Smart Moving","Copying",true,"Leads, customers and jobs copy in every hour. Last copy: "+fts(BOOT.sync&&BOOT.sync.sm_last)+".")}
     ${card("Mailchimp","Contact status copied",null,"Shows each customer's Mailchimp status. Sending campaigns stays in Mailchimp.")}
     ${card("Facebook lead ads","Connected",true,"New Facebook leads arrive in the CRM and in Smart Moving at the same time.")}
     ${card("Thumbtack","Connected",true,"New Thumbtack leads arrive in the CRM and in Smart Moving at the same time.")}
     ${card("Website form · Quote Runner","Through Smart Moving",null,"These still come in through the hourly Smart Moving copy, not directly.")}
     ${card("Google Maps",o.gmaps?"Key saved":"No key yet",o.gmaps?true:false,"Needed for a map on the page and automatic round-trip miles. Map links work without it.")}
     ${card("CRM API (for other tools)","Available",null,"Lead intake address is on the Embedded Form page.")}
    </div><h3 style="margin-top:16px">Google Maps key</h3><div class="grid">${F("Maps key (starts with AIza)","x_f_gmaps",o.gmaps||"","text","w2",'autocomplete="off"')}</div>${SAVE(k)}`+await smBlock(sm)}
  else if(kind==="automation"){const rules=X(k)||AUTO_DEF;b+=`<div class="banner warn" style="margin:10px 0">These rules are saved but <b>do not run yet</b>. Follow-ups are still created by hand or by Smart Moving. The three below are copied from the rule names in your Smart Moving history; edit the steps to match.</div>
     <div id="x_rules">${rules.map((r,i)=>ruleRow(r,i)).join("")}</div><div style="margin-top:12px;display:flex;gap:8px"><button class="btn" data-act="xaddrule">${ic("plus")}Add rule</button><button class="btn pri" data-act="xsave" data-k="automation">Save changes</button></div>`+await smBlock(sm)}
  return b;
}
const ruleRow=(r,i)=>`<div class="card" data-rule style="margin:0 0 10px"><div class="grid">${F("Rule name","",r.name,"text","w2",'class="r_name"')}<label>When<select class="r_trig">${["New lead received","Lead assigned to a salesperson","Estimate sent to customer","Estimate signed","Deposit paid","Job booked","Day before the move","Job completed","Lead lost"].map(t=>`<option ${r.trigger===t?"selected":""}>${t}</option>`).join("")}</select></label></div><label style="margin-top:8px">Steps, one per line<textarea class="r_steps" style="min-height:90px">${esc(r.steps||"")}</textarea></label><div style="display:flex;gap:12px;align-items:center;margin-top:6px"><label class="chk"><input type="checkbox" class="r_on" ${r.on?"checked":""}> Turned on</label><span class="sp" style="flex:1"></span><a href="#" data-act="xdelrule" class="sml">Remove</a></div></div>`;

VIEWS.settings=async()=>{
  await reboot();const adm=BOOT.me.role==="admin";let cur=ST.set||"company";
  const curG=(ALLMENU().find(g=>g[1].some(i=>i[0]===cur||(cur==="tariff_edit"&&i[0]==="tariff")))||[""])[0];if(ST.setg==null||ST.setgFor!==cur){ST.setg=curG;ST.setgFor=cur}
  const menu=`<div class="card vlist xacc">${ALLMENU().filter(g=>g[1].length).map(g=>`<button class="xg ${g[0]===ST.setg?"open":""}" data-act="xgroup" data-g="${esc(g[0])}"><span>${esc(g[0])}</span><i>${g[0]===ST.setg?"▾":"▸"}</i></button>`+(g[0]===ST.setg?`<div class="xsub">${g[1].map(i=>`<button class="${i[0]===cur||(cur==="tariff_edit"&&i[0]==="tariff")?"on":""}" data-act="setgo" data-k="${i[0]}">${i[1]}</button>`).join("")}</div>`:"")).join("")}${adm?`<button class="btn sm" style="margin-top:8px" data-act="xaddpage">＋ Add my own page</button>`:""}</div>`;
  const it=FIND(cur),oldKey=cur==="tariff_edit"?"tariff":it&&it[2].startsWith("old:")?it[2].slice(4):(!it?cur:null);
  if(oldKey){ST.set=oldKey;await OLD();ST.set=cur;const m=document.querySelector("#view .setm .vlist");if(m)m.outerHTML=menu;
    if(it&&it[3]){const host=document.querySelector("#view .setm > .card:last-child");if(host){const extra=cur==="inventory"?`<p class="mut sml" style="margin-top:10px">All 412 Smart Moving items are loaded with the same short codes, cubic feet and pounds. You can add, change or remove any line.</p>`:"";host.insertAdjacentHTML("beforeend",extra+await smBlock(it[3]))}}
    if(it&&it[3]){try{const host=document.querySelector("#view .setm > .card:last-child");let recs=SET["x_tbl_"+cur]||recsFull(await smRef(it[3]));if(host&&recs.length&&ST.set===cur&&!host.querySelector(".xt")){const h2=host.querySelector("h2");const html=`<p class="mut sml">Click a row to open its settings, the same way as in Smart Moving.</p>`+TBL(cur,recs)+`<h3 style="margin:22px 0 4px">List the CRM uses on leads and estimates</h3>`;h2?h2.insertAdjacentHTML("afterend",html):host.insertAdjacentHTML("afterbegin",html)}}catch(_){}}
    {const host=document.querySelector("#view .setm > .card:last-child");if(host&&!host.querySelector("#x_extra"))host.insertAdjacentHTML("beforeend",EXTRA(cur))}
    return}
  $("#view").innerHTML=ph("Settings","Settings",adm?"":'<span class="mut">Only an admin can save changes.</span>')+`<div class="setm">${menu}<div class="card"><p class="mut">Loading…</p></div></div>`;
  const body=await page(it,adm);const host=document.querySelector("#view .setm > .card:last-child");if(host&&ST.set===cur)host.innerHTML=body+(it&&it[2]!=="audit"?EXTRA(cur):"")+(cur.startsWith("c_")&&adm?`<div style="margin-top:10px"><button class="btn link" data-act="xdelpage" data-n="${esc(it[1])}">Remove this page</button></div>`:"");
};
Object.assign(ACT,{
 xsave:async el=>{const k=el.dataset.k,it=FIND(k),kind=it[2];let v;
   if(kind==="lines"&&$("#x_list"))$("#x_val").value=$$("#x_rows .xl-row input").map(i=>i.value.trim()).filter(Boolean).join("\n");
   if(kind==="kv")v=Object.fromEntries(it[5].map(f=>[f[0],$("#x_f_"+f[0]).value.trim()]));
   else if(kind==="hours"||kind==="branding"||kind==="integrations")v=Object.fromEntries($$("[id^=x_f_]").map(i=>[i.id.slice(4),i.value.trim()]));
   else if(kind==="roles"){v={Admin:PERMS.slice()};$$(".x_perm:checked").forEach(c=>{(v[c.dataset.r]=v[c.dataset.r]||[]).includes(c.dataset.p)||v[c.dataset.r].push(c.dataset.p)})}
   else if(kind==="automation")v=$$("[data-rule]").map(c=>({name:$(".r_name",c).value.trim(),trigger:$(".r_trig",c).value,steps:$(".r_steps",c).value,on:$(".r_on",c).checked})).filter(r=>r.name);
   else v=$("#x_val").value;
   try{await api("setting_save",{key:"x_"+k,value:v});BOOT_AT=0;toast("Saved");route()}catch(e){fail(e)}},
 xextra:async el=>{try{await api("setting_save",{key:"x_extra_"+el.dataset.k,value:$("#x_extra").value});BOOT_AT=0;toast("Saved")}catch(e){fail(e)}},
 xaddpage:async()=>{modal(`<h2>Add my own settings page</h2><label>Page name<input id="x_pn" placeholder="For example: Truck rules"></label><div style="margin-top:12px;display:flex;gap:8px"><button class="btn pri" data-act="xaddpagego">Add page</button><button class="btn" data-act="closemodal">Cancel</button></div>`)},
 xaddpagego:async()=>{const n=$("#x_pn").value.trim();if(!n)return;const l=(Array.isArray(SET.x_custom)?SET.x_custom:[]).filter(x=>x!==n).concat(n);try{await api("setting_save",{key:"x_custom",value:l});BOOT_AT=0;closeModal&&closeModal();ST.set="c_"+n.toLowerCase().replace(/[^a-z0-9]+/g,"_");route()}catch(e){fail(e)}},
 xdelpage:async el=>{const l=(SET.x_custom||[]).filter(x=>x!==el.dataset.n);try{await api("setting_save",{key:"x_custom",value:l});BOOT_AT=0;ST.set="company";route()}catch(e){fail(e)}},
 xgroup:el=>{const g=el.dataset.g;ST.setg=ST.setg===g?"":g;ST.setgFor=ST.set||"company";const m=document.querySelector("#view .setm .vlist");route()},
 xtedit:el=>PANEL(el.dataset.k,+el.dataset.i), xtadd:el=>PANEL(el.dataset.k,-1), xtclose:()=>document.getElementById("x_panel")?.remove(),
 xtsave:async el=>{const k=el.dataset.k,i=+el.dataset.i,recs=(TBLC[k]||[]).map(r=>({f:r.f.map(x=>x.slice())})),base=i>=0&&i<recs.length?recs[i]:{f:(recs[0]?recs[0].f.map(x=>[x[0],""]):[["Name",""]])};
   $$("#x_panel .xp-b [data-n]").forEach(e=>{const n=+e.dataset.n;if(base.f[n])base.f[n][1]=e.type==="checkbox"?(e.checked?"ON":"off"):e.value});if(!(i>=0&&i<recs.length))recs.push(base);try{await tblStore(k,recs)}catch(e){fail(e)}},
 xtdel:async el=>{const k=el.dataset.k,recs=(TBLC[k]||[]).filter((_,n)=>n!==+el.dataset.i);try{await tblStore(k,recs)}catch(e){fail(e)}},
 xladd:()=>{$("#x_rows").insertAdjacentHTML("beforeend",LROW(""));const i=$$("#x_rows .xl-row input").pop();i&&i.focus()}, xldel:el=>el.closest(".xl-row").remove(),
 xaudit:()=>{ST.auditq=$("#x_aq").value.trim();route()},
 xtpl:el=>{ST.tplkey=el.dataset.k;route()},
 xaddrule:()=>{$("#x_rules").insertAdjacentHTML("beforeend",ruleRow({name:"",trigger:"New lead received",steps:"",on:false},Date.now()))},
 xdelrule:el=>el.closest("[data-rule]").remove(),
 xscripts:async()=>{let t=SET.x_scripts;if(!t){try{t=(await api("sm_ref",{page:"sales-scripts"})).text}catch(_){}}
   modal(`<div class="ph" style="margin-bottom:8px"><h2 style="margin:0">Sales scripts & rebuttals</h2><span class="sp"></span><button class="btn" data-act="closemodal">Close</button></div><pre style="white-space:pre-wrap;font:inherit;max-height:70vh;overflow:auto">${esc(t||"No scripts saved yet. Add them in Settings → Sales → Sales Scripts.")}</pre>`,true)},
 xlookup:()=>{const t=document.getElementById("top");t.classList.toggle("xsearch");const s=$("#gsearch");if(s&&t.classList.contains("xsearch")){s.focus();s.select()}},
 xnew:el=>{const m=$("#x_newmenu");if(m)m.hidden=!m.hidden},
 xnewgo:el=>{$("#x_newmenu").hidden=true;const w=el.dataset.w;if(w==="task"||w==="follow"){const k=w==="follow"&&ACT.tnfollow?"tnfollow":"tkadd";if(ACT[k])ACT[k]();else location.hash="#tasks"}else{const b=document.querySelector('[data-act="newlead"]');if(b)b.click()}},
 xacct:()=>{const m=$("#x_acctmenu");if(m)m.hidden=!m.hidden}
});
/* the plus and the avatar menu close on a click elsewhere, on Escape and when the page changes */
const tbMenus=[["x_acctmenu","xacct"],["x_newmenu","xnew"]],tbShut=()=>tbMenus.forEach(([i])=>{const m=document.getElementById(i);if(m)m.hidden=true});
document.addEventListener("click",e=>{for(const [i,b] of tbMenus){const m=document.getElementById(i);if(!m||m.hidden)continue;if(e.target.closest("#"+i)){if(e.target.closest("[data-act=pwmodal],a"))setTimeout(()=>{m.hidden=true})}else if(!e.target.closest(`[data-act="${b}"]`))m.hidden=true}},true);
document.addEventListener("keydown",e=>{if(e.key==="Escape")tbShut()});addEventListener("hashchange",tbShut);
/* top bar: Lookup, New leads, Inbox, Sales scripts, + menu, account menu */
function topBar(){const top=document.getElementById("top");if(!top||top.querySelector("#x_topbar"))return;const nl=document.querySelector('#top [data-act="newlead"]');if(!nl)return;
  const cnt=(BOOT&&BOOT.counts&&BOOT.counts.lead)||0;
  const w=document.createElement("span");w.id="x_topbar";w.style.cssText="display:inline-flex;gap:2px;align-items:center;position:relative";
  w.innerHTML=`<button class="xib" data-act="xlookup" title="Lookup: customer, phone, email or quote #"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 21l-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14z"/></svg></button><a class="xib" href="#sales" title="New leads"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>${cnt?`<b>${cnt}</b>`:""}</a><a class="xib" href="#tasks" title="Inbox: follow-ups and messages to answer"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13h5l1.5 3h5L16 13h5M5 5h14l2 8v6H3v-6z"/></svg></a><button class="xib" data-act="xscripts" title="Sales scripts"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h8l4 4v14H7zM14 3v5h5M10 13h6M10 17h6"/></svg></button>
   <button class="xib xplus" data-act="xnew" title="Create new"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg></button><div id="x_newmenu" hidden style="position:absolute;top:34px;right:0;z-index:50;background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:var(--shadow);min-width:190px;padding:6px">${[["opp","New Opportunity",'<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>'],["lead","New Lead",'<circle cx="10" cy="8" r="4"/><path d="M3 20c0-4 3-6 7-6s7 2 7 6M19 7v6M16 10h6"/>'],["task","New Task",'<path d="M9 6h12M9 12h12M9 18h12M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2"/>'],["follow","New Follow-up",'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>']].map(x=>`<button class="btn link" data-act="xnewgo" data-w="${x[0]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${x[2]}</svg>${x[1]}</button>`).join("")}</div>`;
  const sp=top.querySelector(".sp")||nl;sp.insertAdjacentElement("afterend",w);nl.style.display="none";top.classList.add("xtop");
  const nm=(BOOT&&BOOT.me&&BOOT.me.name)||"";const ini=nm.split(/\s+/).map(x=>x[0]||"").join("").slice(0,2).toUpperCase()||"ME";
  const av=document.createElement("span");av.id="x_av";av.style.cssText="position:relative;display:inline-flex";av.innerHTML=`<button class="xavb" data-act="xacct" title="${esc(nm)}">${esc(ini)}</button><div id="x_acctmenu" hidden><div class="am-h"><i>${esc(ini)}</i><span><b>${esc(nm)}</b><small>${esc((BOOT&&BOOT.me&&BOOT.me.email)||"")}</small></span></div><a class="btn link" href="#briefing" style="display:block;text-align:left">Morning Briefing</a><a class="btn link" href="#forecast" style="display:block;text-align:left">Revenue Forecast</a><a class="btn link" href="#settings" style="display:block;text-align:left">Settings</a><button class="btn link" style="display:block;width:100%;text-align:left" data-act="signout">Sign out</button></div>`;top.appendChild(av)}
setInterval(topBar,1500);window.crmTopBar=topBar;
const st=document.createElement("style");st.textContent=".setm{grid-template-columns:230px minmax(0,1fr)!important}.setm .vlist{max-height:calc(100vh - 150px);overflow:auto;position:sticky;top:70px}#x_newmenu[hidden]{display:none!important}.xt{border:1px solid var(--line);border-radius:4px;margin-top:10px}.xtt th{font-size:10.5px;letter-spacing:.03em;background:var(--panel2);border-top:1px solid var(--line)}.xtt td{padding:11px 10px;font-size:13px;border-top:1px solid var(--line)}.xtt tr.row{cursor:pointer}.xtt tr.row:hover{background:var(--panel2)}.xck{color:#3fba6c;font-weight:700}.xp-bg{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:90}.xp{position:fixed;top:0;right:0;bottom:0;width:min(460px,96vw);background:var(--panel);z-index:91;display:flex;flex-direction:column;box-shadow:-6px 0 24px rgba(0,0,0,.25)}.xp-h{background:#2d6cc0;color:#fff;padding:14px 18px;display:flex;justify-content:space-between;align-items:center}.xp-h button{border:0;background:none;color:#fff;font-size:16px;cursor:pointer}.xp-b{flex:1;overflow:auto;padding:14px 18px;font-size:13px}.xp-f{display:flex;gap:8px;padding:12px 18px;border-top:1px solid var(--line)}.xl{border:1px solid var(--line);border-radius:4px;margin-top:10px;max-width:760px}.xl-top{display:flex;justify-content:space-between;align-items:center;padding:6px 12px}.xl-h,.xl-row{display:grid;grid-template-columns:34px 1fr 60px;align-items:center;border-top:1px solid var(--line)}.xl-h{font-size:10.5px;font-weight:700;letter-spacing:.03em;padding:8px 0;background:var(--panel2)}.xl-row input{border:0;background:none;padding:10px 4px;font-size:13px;width:100%;border-radius:0;box-shadow:none}.xl-row input:focus{outline:1px solid #2d6cc0;background:var(--bg)}.xl-row:hover{background:var(--panel2)}.xl-g{text-align:center;color:var(--muted);font-size:12px}.xl-x{border:0;background:none;color:var(--muted);cursor:pointer;font-size:12px}.xl-x:hover{color:var(--bad)}.setm>.card:last-child h2{font-weight:600;font-size:19px;margin-bottom:2px}.xdeep{border:1px solid var(--line);border-radius:6px;margin:4px 0;padding:0 10px}.xdeep summary{cursor:pointer;padding:8px 0;font-weight:600;font-size:13px}.xpre{white-space:pre-wrap;font:inherit;font-size:12.5px;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:10px;max-height:420px;overflow:auto;margin:6px 0 10px}#top.xtop{gap:6px}#top.xtop .search{display:none}#top.xtop.xsearch .search{display:block;order:0;max-width:300px}#top.xtop #mode{border:0;padding:0;font-size:11px}#top.xtop #themebtn{font-size:0;border:0;background:none;width:30px;height:30px;padding:0;display:inline-flex;align-items:center;justify-content:center;border-radius:6px;gap:0}#top.xtop #themebtn:hover{background:rgba(127,127,127,.18)}#top.xtop #themebtn svg{width:17px;height:17px;margin:0}.xavb{width:30px;height:30px;border-radius:50%;border:0;background:#f08a24;color:#fff;font-weight:700;font-size:11.5px;cursor:pointer;margin-left:4px}#x_acctmenu{position:absolute;top:36px;right:0;z-index:50;background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:var(--shadow);min-width:170px;padding:6px}#x_acctmenu[hidden]{display:none!important}.xib{position:relative;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border:0;background:none;border-radius:6px;color:inherit;cursor:pointer;padding:0}.xib:hover{background:rgba(127,127,127,.18)}.xib b{position:absolute;top:-2px;right:-4px;background:#2d6cc0;color:#fff;font-size:9.5px;font-weight:700;border-radius:8px;padding:0 4px;line-height:14px}.xib.xplus{border:1.5px solid currentColor;width:24px;height:24px;margin-left:4px}.xacc .xg{display:flex;justify-content:space-between;align-items:center;width:100%;font-weight:600;font-size:13px;padding:8px 8px;border:0;border-bottom:1px solid var(--line);background:none;color:var(--text);cursor:pointer;text-align:left}.xacc .xg.open{color:var(--link)}.xacc .xg i{font-style:normal;opacity:.6}.xacc .xsub{padding:4px 0 6px 10px;border-bottom:1px solid var(--line)}.xacc .xsub button{font-size:12.5px}#x_newmenu .btn{display:block;width:100%}";document.head.appendChild(st);
})();
