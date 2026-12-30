/* Custom information fields on the job (Dec 26, 2026). Settings, Estimates, Custom Information Fields holds three labels; Smart Moving
   shows them on every opportunity. Here they are a card on the Sales tab. Fields 1 and 2 (items to take apart, glass items) are the
   numbers printed on the customer's estimate and contract (docContext in index.html, @CustomField01 and @CustomField02), field 3 is
   for the office only. While a number is empty, the inventory is counted and offered with a button; nothing is filled in by itself. Saved with CHG.sxextra (sales.js) in extra.items_to_assemble, extra.glass_items, extra.custom_field_3. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof SET==="undefined")return;
const E=s=>esc(s==null?"":String(s)),R="custom-information-fields",KEYS=["items_to_assemble","glass_items","custom_field_3"];
let SM=null,asked=false;
/* the CRM's own labels first, then the copy of Smart Moving's page */
const labels=()=>SET["smx:"+R]||SM;
function ask(){if(asked)return;asked=true;restCall("crm_sm_settings",{keys:["page:"+R]},true).then(d=>{const pg=(d||{})["page:"+R];SM=(pg&&pg.data&&pg.data["/settings/"+R])||{};fill()}).catch(()=>{asked=false})}
/* the search at the top offers the same fields (leads.js) */
window.crmCustomLabels=()=>{const L=labels();if(!L){ask();return []}return [1,2,3].filter(n=>L["customField"+n+"Enabled"]&&L["customField"+n+"Label"]).map(n=>[KEYS[n-1],String(L["customField"+n+"Label"])])};
function rows(o){const L=labels();if(!L)return "";const ex=o.extra||{},smc=(((typeof P!=="undefined"&&P&&P.smx)||{}).info||{}).custom||[];
  return [1,2,3].filter(n=>L["customField"+n+"Enabled"]&&L["customField"+n+"Label"]).map(n=>{const k=KEYS[n-1],l=String(L["customField"+n+"Label"]).replace(/\s*\(0 if none\)\s*/i,""),sm=(smc[n-1]||{}).value,cnt=n<3&&/\bitems?\b|\bhow many\b|number/i.test(l);
    return `<label>${E(l)}<input data-chg="sxextra" data-k="${k}" ${cnt?'type="number" min="0" step="1" inputmode="numeric"':'type="text" maxlength="200"'} value="${E(ex[k])}" placeholder="${E(sm!=null&&sm!==""?sm+" in Smart Moving":cnt?"0":"")}"></label>`}).join("")}
/* What the inventory says. The customer's terms charge for taking apart armoires, china cabinets and beds with drawers; a regular bed is
   included. Boxes and packing material are never counted. */
const APART=/\barmoire|china (cabinet|hutch)|captain'?s? bed|bed with drawers|storage bed|murphy bed/i,MAYBE=/\bbunk bed|\bloft bed/i,GLASS=/\bglass|\bmarble|\bgranite|\bmirror/i,NOT=/\bbox(es)?\b|\bcarton|dish ?pack|\bPBO\b|\bCP\b/i;
function count(o){const L=((o.estimate||{}).rooms||[]).flatMap(r=>(r&&r.items)||[]).map(i=>({n:String(i.n||i.name||""),q:Number(i.q)||0})).filter(i=>i.n&&i.q>0&&!NOT.test(i.n)),sum=R=>L.filter(i=>R.test(i.n));
  const add=X=>X.reduce((t,i)=>t+i.q,0),txt=X=>X.map(i=>i.n.replace(/\s*\(approx[^)]*\)/i,"")+(i.q>1?" x"+i.q:"")).join(", "),a=sum(APART),g=sum(GLASS),m=sum(MAYBE);
  return {any:L.length>0,a:add(a),at:txt(a),g:add(g),gt:txt(g),mt:txt(m)}}
function hint(o){const ex=o.extra||{},c=count(o),L=labels()||{};if(!c.any)return "";
  const need=[["items_to_assemble",c.a,c.at,"to take apart",1],["glass_items",c.g,c.gt,"glass, marble or mirror",2]].filter(x=>L["customField"+x[4]+"Enabled"]&&(ex[x[0]]==null||ex[x[0]]===""));if(!need.length)return "";
  const seen=o.sent_at||o.signed_at;
  return `<div style="border-top:1px solid var(--line);margin-top:12px;padding-top:10px"><b>From the inventory</b>${need.map(x=>`<div class="sml">${x[1]} ${x[3]}${x[2]?`: ${E(x[2])}`:""}</div>`).join("")}${c.mt&&need[0][0]==="items_to_assemble"?`<div class="sml">Not counted, check with the customer: ${E(c.mt)}</div>`:""}
   ${seen?`<div class="sml" style="color:var(--bad)">The customer already has this estimate. Changing these numbers changes what they see.</div>`:""}<button class="btn" style="margin-top:8px" data-act="cfuse" data-v="${E(JSON.stringify(need.map(x=>[x[0],String(x[1])])))}">Use these numbers</button></div>`}
ACT.cfuse=async el=>{el.disabled=true;const id=P.opp.id;try{for(const [key,value] of JSON.parse(el.dataset.v)){const b=await restCall("crm_sales",{action:"extra_save",p:{id,key,value}},true);if(P&&P.opp&&P.opp.id===id)setBundle(b)}toast("Saved")}catch(e){fail(e)}fill()};
const inner=o=>{const h=rows(o);return h?`<div class="st-card"><h3>Custom Fields</h3><div style="display:grid;gap:10px">${h}</div><p class="mut sml" style="margin:10px 0 0">The first two are printed on the customer's estimate and contract. Add any charge for them on the Estimate tab. Regular beds are included and are not counted.</p>${hint(o)}</div>`:""};
function fill(){const b=$("#cf_box");if(b&&typeof P!=="undefined"&&P&&P.opp)b.innerHTML=inner(P.opp)}
window.crmCustomFields=o=>{if(!labels())ask();return `<div id="cf_box">${inner(o)}</div>`};
})();
