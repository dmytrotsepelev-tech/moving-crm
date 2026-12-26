/* Custom information fields on the job (Dec 26, 2026). Settings, Estimates, Custom Information Fields holds three labels; Smart Moving
   shows them on every opportunity. Here they are a card on the Sales tab. Fields 1 and 2 (items to take apart, glass items) are the
   numbers printed on the customer's estimate and contract (docContext in index.html, @CustomField01 and @CustomField02), field 3 is
   for the office only. Saved with CHG.sxextra (sales.js) in extra.items_to_assemble, extra.glass_items, extra.custom_field_3. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof SET==="undefined")return;
const E=s=>esc(s==null?"":String(s)),R="custom-information-fields",KEYS=["items_to_assemble","glass_items","custom_field_3"];
let SM=null,asked=false;
/* the CRM's own labels first, then the copy of Smart Moving's page */
const labels=()=>SET["smx:"+R]||SM;
function ask(){if(asked)return;asked=true;restCall("crm_sm_settings",{keys:["page:"+R]},true).then(d=>{const pg=(d||{})["page:"+R];SM=(pg&&pg.data&&pg.data["/settings/"+R])||{};fill()}).catch(()=>{asked=false})}
function rows(o){const L=labels();if(!L)return "";const ex=o.extra||{},smc=(((typeof P!=="undefined"&&P&&P.smx)||{}).info||{}).custom||[];
  return [1,2,3].filter(n=>L["customField"+n+"Enabled"]&&L["customField"+n+"Label"]).map(n=>{const k=KEYS[n-1],l=String(L["customField"+n+"Label"]).replace(/\s*\(0 if none\)\s*/i,""),sm=(smc[n-1]||{}).value,cnt=n<3&&/\bitems?\b|\bhow many\b|number/i.test(l);
    return `<label>${E(l)}<input data-chg="sxextra" data-k="${k}" ${cnt?'type="number" min="0" step="1" inputmode="numeric"':'type="text" maxlength="200"'} value="${E(ex[k])}" placeholder="${E(sm!=null&&sm!==""?sm+" in Smart Moving":cnt?"0":"")}"></label>`}).join("")}
const inner=o=>{const h=rows(o);return h?`<div class="st-card"><h3>Custom Fields</h3><div style="display:grid;gap:10px">${h}</div><p class="mut sml" style="margin:10px 0 0">The first two are printed on the customer's estimate and contract. Add any charge for them on the Estimate tab.</p></div>`:""};
function fill(){const b=$("#cf_box");if(b&&typeof P!=="undefined"&&P&&P.opp)b.innerHTML=inner(P.opp)}
window.crmCustomFields=o=>{if(!labels())ask();return `<div id="cf_box">${inner(o)}</div>`};
})();
