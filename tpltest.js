/* Moving CRM — Text message tests (#text-tests). Admin only.
   Lists the 15 Smart Moving text templates that have texting turned on, shows each one filled with a test job's data
   (RPC crm_tpl 'list'), and sends ONE test copy to the owner's own phone (crm_tpl 'test_send').
   The test number is crm_settings '__tpl_test_phone'. Nothing here texts customers, crew or staff, and nothing here
   turns a template on (that switch is crm_settings tpl_on in Settings > Email/SMS templates). */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const T={d:null,opp:"",sent:{}};
const call=(action,p)=>restCall("crm_tpl",{action,p:p||{}},true);
const isAdmin=()=>((typeof BOOT!=="undefined"&&BOOT&&BOOT.me)||{}).role==="admin";
const fmt10=d=>d.length===10?"("+d.slice(0,3)+") "+d.slice(3,6)+"-"+d.slice(6):d;
async function load(){T.d=await call("list",T.opp?{opp_id:T.opp}:{})}
VIEWS["text-tests"]=async function(){
  const v=$("#view");
  if(!isAdmin()){v.innerHTML=`<div class="card" style="max-width:520px;margin:40px auto"><h2>No access</h2><p class="mut">Only an admin can test text messages.</p></div>`;return}
  if(!T.d)await load();
  const d=T.d,rows=d.rows||[];
  v.innerHTML=`${ph("Settings","Text message tests")}
  <div class="card" style="margin-bottom:12px"><p style="margin:0 0 6px">These are the ${rows.length} Smart Moving text templates that have texting. Each is filled with the test job's details. <b>Send test</b> texts only the test number below, with "TEST:" in front. Customers, crew and staff get nothing from this page.</p>
   <p class="mut sml" style="margin:0">Test job: <a href="#" data-act="ttopen">${esc(String(d.opp_id||""))}</a>. The CRM's own send switch for each template is in Settings, Email/SMS templates (all are off while Smart Moving sends these).</p>
   <div style="display:flex;gap:8px;align-items:end;margin-top:10px;flex-wrap:wrap"><label>Test phone (your own)<input id="tt_ph" type="tel" placeholder="(619) 555-0123" style="width:180px"></label><button class="btn sm" data-act="ttphone">Save test phone</button><span class="mut sml">${d.test_phone_set?"A test phone is saved.":"No test phone saved yet, so Send test is off."}</span></div></div>
  <div class="tw"><table><thead><tr><th>Template</th><th>When it goes out</th><th>To</th><th>Smart Moving</th><th>CRM sends</th><th style="min-width:340px">Text (test job)</th><th></th></tr></thead><tbody>
  ${rows.map(r=>{const x=r.render||{},miss=(x.missing||[]);const s=T.sent[r.id];return `<tr><td><b>${esc(r.name)}</b><div class="mut sml">${esc(r.category||"")}</div></td><td>${esc(r.when||"")}</td><td>${esc(r.to||"")}</td><td>${r.sm_on?"On":"Off"}</td><td>${r.crm_on?"On":"Off"}</td>
   <td><div style="white-space:pre-wrap;font-size:13px">${esc(x.body||"")}</div><div class="mut sml">${x.chars||0} characters${miss.length?` · <span style="color:var(--bad)">not filled: ${miss.map(m=>"@"+esc(m)).join(", ")}</span>`:""}</div></td>
   <td>${s?`<div class="sml" style="color:${s.ok?"var(--ok)":"var(--bad)"}">${esc(s.msg)}</div>`:""}<button class="btn sm" data-act="ttsend" data-id="${esc(r.id)}" ${d.test_phone_set?"":"disabled"}>Send test</button></td></tr>`}).join("")}
  </tbody></table></div>`;
};
Object.assign(ACT,{
 ttopen:()=>{const id=T.d&&T.d.opp_id;if(id&&typeof openOpp==="function")openOpp(id);else if(id){ST.oppId=id;location.hash="#opp"}},
 ttphone:async()=>{const dg=String($("#tt_ph").value||"").replace(/\D/g,"").slice(-10);if(dg.length!==10)return toast("Type a 10-digit phone number",true);
  if(!confirm("Save "+fmt10(dg)+" as the only number that gets test texts?"))return;
  try{await api("setting_save",{key:"__tpl_test_phone",value:dg});T.d=null;toast("Test phone saved");route()}catch(e){fail(e)}},
 ttsend:async el=>{const id=el.dataset.id;el.disabled=true;el.textContent="Sending…";
  try{const r=await call("test_send",{id,opp_id:T.d&&T.d.opp_id});T.sent[id]={ok:!!r.sent,msg:r.sent?"Sent to the number ending "+r.to_last4:("Not sent: "+(r.error||("RingCentral answered "+r.http)))}}
  catch(e){T.sent[id]={ok:false,msg:"Not sent: "+friendly(e)}}
  route()}
});
})();
