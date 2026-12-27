/* ============ Crew App (office side): private links for each mover, and what the crews did from their phones.
   The crew's own page is crew.html. Owned by the "Insights" chat. ============ */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const CA={d:null};
async function capi(action,p={}){
  setBusy(1);
  try{
    if(MODE==="mcp"){
      const u=new TextEncoder().encode(JSON.stringify(p));let bin="";for(let i=0;i<u.length;i+=0x8000)bin+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
      if(!/^[a-z_]+$/.test(action))throw new Error("bad action");
      const query="select public.crm_crew_admin('"+action+"', convert_from(decode('"+btoa(bin)+"','base64'),'UTF8')::jsonb) as r";
      const res=await mcp.callTool("Supabase","execute_sql",{project_id:CFG.project,query},{cache:false});
      const rows=extractRows(res);if(!rows||!rows.length)throw new Error("Unexpected reply from the database.");return rows[0].r;
    }
    return await restCall("crm_crew_admin",{action,p},true);
  }finally{setBusy(-1)}
}
const base=()=>MODE==="rest"?new URL("crew.html",location.href.split("#")[0]).href:"https://dmytrotsepelev-tech.github.io/moving-crm/crew.html";
const link=t=>base()+"?k="+t;
const KIND={on_the_way:"On the way",arrive:"Arrived",start:"Started the job",break_start:"Started a break",break_end:"Ended the break",finish:"Finished the job",note:"Note",materials:"Materials",signoff:"Customer signed off",need_office:"Asked the office",payment:"Collected payment",clock_in:"Clocked in",clock_out:"Clocked out",inventory_done:"Checked the inventory",text_customer:"Texted the customer",load_start:"Started loading",load_finish:"Finished loading",drive_start:"Driving to the drop-off",unload_start:"Started unloading",unload_finish:"Finished unloading",yard_arrive:"Back at the yard",photo:"Picture",video:"Video",truck_inv:"Truck equipment sheet",release:"Release of liability signed",change_order:"Change order signed",card_link:"Card payment link",confirm:"Confirmed the job",crew_add:"Added to the crew",crew_remove:"Removed from the crew",complete:"Completed with the customer",valuation:"Coverage chosen",inv_load:"Items checked at loading",inv_unload:"Items checked at drop-off"};
const when=t=>{if(!t)return"";const d=new Date(t);return d.toLocaleDateString("en-US",{month:"numeric",day:"numeric"})+" "+d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})};
function draw(){
  const d=CA.d||{crew:[],log:[]};
  $("#view").innerHTML=ph("Dispatch","Crew App",`<button class="btn" data-act="carefresh">Refresh</button>`)+
  `<p class="mut" style="max-width:820px">Each mover gets a private link. On their phone it shows only the jobs they are assigned to in Dispatch (yesterday through the next 7 days): addresses with directions, customer call and text buttons, inventory, charges and the balance to collect. They tap On the way, Arrived, Start, Break and Finish, record cash or check payments, materials and notes, and the customer signs off on the phone. Everything they do shows below and on the lead's activity.</p>
  ${(()=>{const t=new Date();t.setDate(t.getDate()-7);const wk=t.toISOString();const L=d.crew.filter(c=>c.token&&c.active).length,O=d.crew.filter(c=>c.last_seen&&c.last_seen>=wk).length,J=d.crew.filter(c=>c.next_job).length,A=(d.log||[]).length;
   const T=(c,l,v)=>`<div class="smt smt-${c}"><div><div class="smt-l">${l}</div><div class="smt-v">${v}</div></div></div>`;
   return `<div class="smtiles" style="margin:6px 0 18px">${T("b","Crew with a working link",L+" of "+d.crew.length)}${T("g","Opened the app this week",O)}${T("t","Have a job in the next 7 days",J)}${T("p","Crew updates, last 14 days",A)}</div>`})()}
  <h3>Crew links</h3><div class="tw"><table><thead><tr><th>Crew member</th><th>Link</th><th>Last opened</th><th>Next job</th><th></th></tr></thead><tbody>`+
  (d.crew.length?d.crew.map(c=>`<tr><td><b>${esc(c.name)}</b></td>
     <td>${c.token?(c.active?`<span class="sml mut">${esc(link(c.token).replace(/^https?:\/\//,"").slice(0,46))}…</span>`:`<span class="sml" style="color:var(--warn)">Turned off</span>`):`<span class="sml mut">No link yet</span>`}</td>
     <td class="sml mut">${c.last_seen?when(c.last_seen):"Never"}</td><td class="sml">${c.next_job?fmtD(c.next_job):"--"}</td>
     <td class="r">${c.token&&c.active?`<button class="btn sm" data-act="cacopy" data-t="${esc(c.token)}">Copy link</button> <button class="btn sm" data-act="catext" data-t="${esc(c.token)}" data-n="${esc(c.name)}">Text it</button> <button class="btn sm" data-act="caset" data-a="renew" data-n="${esc(c.name)}" title="Makes a new link; the old one stops working">New link</button> <button class="btn sm" data-act="caset" data-a="off" data-n="${esc(c.name)}">Turn off</button>`
        :c.token?`<button class="btn sm" data-act="caset" data-a="on" data-n="${esc(c.name)}">Turn on</button>`:`<button class="btn sm primary" data-act="caset" data-a="make" data-n="${esc(c.name)}">Make link</button>`}</td></tr>`).join("")
   :`<tr><td colspan="5" class="mut">No crew members found. Add movers in Dispatch or Settings first.</td></tr>`)+`</tbody></table></div>
  <div style="display:flex;gap:8px;margin:10px 0 22px;max-width:520px"><input id="ca_new" placeholder="Add a crew member by name (must match the name used in Dispatch)"><button class="btn" data-act="caadd">Add</button></div>
  <h3>What crews did (last 14 days)</h3><div class="tw"><table><thead><tr><th>When</th><th>Crew member</th><th>Job</th><th>What</th></tr></thead><tbody>`+
  (d.log.length?d.log.map(l=>`<tr class="clk" data-act="caopp" data-id="${esc(l.opp_id)}" style="cursor:pointer"><td class="sml">${when(l.at)}</td><td>${esc(l.name)}</td><td>#${esc(l.quote)} ${esc(l.customer||"")}</td><td>${esc(KIND[l.kind]||l.kind)}${l.data&&l.data.text?": "+esc(l.data.text):""}${l.kind==="payment"?": "+money(l.data.amount)+" ("+esc(l.data.method||"")+")":""}${l.kind==="signoff"?": "+esc(l.data.signed_name||""):""}</td></tr>`).join("")
   :`<tr><td colspan="4" class="mut">Nothing yet. It fills in as soon as a mover uses the app on a job.</td></tr>`)+`</tbody></table></div>`;
}
const fmtD=v=>{const[y,m,d]=String(v).slice(0,10).split("-").map(Number);return m+"/"+d+"/"+y};
VIEWS.crewapp=async()=>{try{if(typeof reboot==="function")await reboot()}catch(_){ } if(!CA.d){$("#view").innerHTML=ph("Dispatch","Crew App")+`<p class="mut">Loading…</p>`;try{CA.d=await capi("list")}catch(e){fail(e);CA.d={crew:[],log:[]}}}draw()};
ACT.carefresh=async()=>{try{CA.d=await capi("list");draw()}catch(e){fail(e)}};
ACT.caset=async el=>{try{CA.d=await capi(el.dataset.a,{name:el.dataset.n});draw();toast(el.dataset.a==="off"?"Link turned off":"Link ready")}catch(e){fail(e)}};
ACT.caadd=async()=>{const n=($("#ca_new").value||"").trim();if(!n){toast("Type the name first");return}try{CA.d=await capi("make",{name:n});draw();toast("Link ready")}catch(e){fail(e)}};
ACT.cacopy=async el=>{const u=link(el.dataset.t);try{await navigator.clipboard.writeText(u);toast("Link copied")}catch(_){window.prompt("Copy this link",u)}};
ACT.catext=el=>{const u=link(el.dataset.t);location.href="sms:?&body="+encodeURIComponent("Hi "+el.dataset.n.split(" ")[0]+", this is your Elite Furniture Moving crew link. Open it on your phone to see your jobs: "+u)};
ACT.caopp=el=>{if(el.dataset.id&&typeof openOpp==="function")openOpp(el.dataset.id)};
if((location.hash||"").slice(1)==="crewapp"&&typeof route==="function")route();
})();
