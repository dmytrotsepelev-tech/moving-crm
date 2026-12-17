/* Marketing > Direct mail (thread "Direct mail section", direct-mail channel, Dec 16 2026).
   Two lists, both from RPC crm_dm (supabase/migrations/20261216200000_crm_direct_mail.sql), open to every CRM user:
   - Call list: skip-traced homeowners (PropStream daily for pending homes, older DataZapp new-listing owners) with phones
     and emails; salespeople set a call status (Called, No answer, Booked ...) with a note when they have a minute.
   - Mailers sent: one row per print file the Make mail pipeline made (6x11 postcards, A4, handwritten, pending A4).
   Make sends both in with crm_dm_ingest; this page only reads them and saves call statuses. No automation screens here. */
(()=>{
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const STATUSES=["New","Called","No answer","Not interested","Booked","Wrong number","Do not call"];
const TONE={"New":"","Called":"#7fb0ff","No answer":"#c9b26b","Not interested":"#9aa0a6","Booked":"#5fd08a","Wrong number":"#e07a6a","Do not call":"#e07a6a"};
const S={tab:localStorage.getItem("dm_tab")||"leads",stage:localStorage.getItem("dm_stage2")||"all",days:+(localStorage.getItem("dm_days")||7),only:localStorage.getItem("dm_only")!=="0",
  st:localStorage.getItem("dm_st")||"open",q:"",d:null,busy:false};
const E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fphone=n=>{const d=String(n||"").replace(/\D/g,"").slice(-10);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(n||"")};
const fd=s=>{if(!s)return"";const[y,m,d]=String(s).slice(0,10).split("-").map(Number);return new Date(y,m-1,d).toLocaleDateString("en-US",{month:"short",day:"numeric"})};
const fdt=s=>s?new Date(s).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"";
const money=n=>n==null||n===""?"":"$"+Math.round(+n).toLocaleString("en-US");
const call=p=>restCall("crm_dm",{p},true);

function css(){if(document.getElementById("dm-css"))return;const s=document.createElement("style");s.id="dm-css";s.textContent=`
.dm-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 12px}
.dm-bar select,.dm-bar input[type=search]{background:var(--panel2);color:inherit;border:1px solid var(--line);border-radius:6px;padding:6px 8px;font-size:13px}
.dm-tabs{display:flex;gap:4px;margin:0 0 12px;border-bottom:1px solid var(--line)}
.dm-tabs a{padding:8px 14px;text-decoration:none;color:var(--muted);border-bottom:2px solid transparent;font-weight:600;font-size:13.5px}
.dm-tabs a.on{color:inherit;border-bottom-color:var(--acc,#5fd08a)}
.dm-t{width:100%;border-collapse:collapse}.dm-wrap{overflow:auto;border:1px solid var(--line);border-radius:8px}
.dm-t td,.dm-t th{padding:8px 10px;font-size:12.5px;border-bottom:1px solid var(--line);vertical-align:top;text-align:left}
.dm-t th{background:var(--panel2);position:sticky;top:0;font-weight:600;white-space:nowrap}
.dm-t td a{color:inherit}.dm-t .dm-sub{color:var(--muted);font-size:11.5px;margin-top:2px}
.dm-t select{background:var(--panel2);color:inherit;border:1px solid var(--line);border-radius:6px;padding:4px 6px;font-size:12.5px}
.dm-pill{display:inline-block;padding:1px 7px;border-radius:10px;font-size:11px;border:1px solid var(--line);color:var(--muted)}
.dm-note{color:var(--muted);font-size:13px;margin:0 0 12px;line-height:1.45}
.dm-sum{display:flex;gap:10px;flex-wrap:wrap;margin:0 0 12px}.dm-sum div{background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:8px 12px;font-size:12px;color:var(--muted)}
.dm-sum b{display:block;font-size:18px;color:var(--text,inherit)}`;document.head.appendChild(s)}

async function load(){S.busy=true;try{S.d=await call({action:"list",days:S.days,mdays:120})}finally{S.busy=false}}

VIEWS.directmail=async()=>{const v=$("#view");if(!v)return;css();
  v.innerHTML=ph("Marketing","Direct mail",`<button class="btn sm" data-act="dmreload">Refresh</button>`)+`<div class="sml">Loading…</div>`;
  try{await load()}catch(x){v.innerHTML=ph("Marketing","Direct mail","")+`<p class="dm-note">${E(x.message||"The lists could not load")}</p>`;return}
  render()};

function render(){const v=$("#view");if(!v||!S.d)return;
  const tabs=`<div class="dm-tabs"><a href="#" data-act="dmtab" data-t="leads" class="${S.tab==="leads"?"on":""}">Call list</a><a href="#" data-act="dmtab" data-t="mailers" class="${S.tab==="mailers"?"on":""}">Mailers sent</a></div>`;
  v.innerHTML=ph("Marketing","Direct mail",`<button class="btn sm" data-act="dmreload">Refresh</button>`)+tabs+(S.tab==="leads"?leadsHtml():mailersHtml())}

function leadsHtml(){const all=S.d.leads||[],q=S.q.trim().toLowerCase();
  const rows=all.filter(l=>(S.stage==="all"||l.stage===S.stage)
    &&(!S.only||(l.phones||[]).length||(l.emails||[]).length)
    &&(S.st==="all"||(S.st==="open"?!["Not interested","Booked","Wrong number","Do not call"].includes(l.status):l.status===S.st))
    &&(!q||[l.owner_name,l.address,l.city,l.zip].join(" ").toLowerCase().includes(q)));
  const withPh=all.filter(l=>(l.phones||[]).length).length,fresh=all.filter(l=>l.status==="New"&&(l.phones||[]).length).length,booked=all.filter(l=>l.status==="Booked").length;
  const bar=`<div class="dm-bar">
    <select data-chg="dmstage" aria-label="Which homes"><option value="pending"${S.stage==="pending"?" selected":""}>Pending (under contract)</option><option value="new listing"${S.stage==="new listing"?" selected":""}>New listings</option><option value="all"${S.stage==="all"?" selected":""}>New listings and pending</option></select>
    <select data-chg="dmdays" aria-label="How far back">${[7,30,90].map(d=>`<option value="${d}"${S.days===d?" selected":""}>Last ${d} days</option>`).join("")}</select>
    <select data-chg="dmst" aria-label="Call status"><option value="open"${S.st==="open"?" selected":""}>Still to call</option><option value="all"${S.st==="all"?" selected":""}>Any status</option>${STATUSES.map(s=>`<option${S.st===s?" selected":""}>${E(s)}</option>`).join("")}</select>
    <label class="sml" style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-chg="dmonly"${S.only?" checked":""}> Has a phone or email</label>
    <input type="search" placeholder="Search name or address" value="${E(S.q)}" data-chg="dmq" style="min-width:200px"></div>`;
  const sum=`<div class="dm-sum"><div><b>${withPh}</b>with a phone</div><div><b>${fresh}</b>not called yet</div><div><b>${booked}</b>booked</div>${S.d.waiting?`<div><b>${S.d.waiting}</b>pending homes waiting for skip trace</div>`:""}</div>`;
  const intro=`<p class="dm-note">Homeowners whose home went on the market or under contract in the last ${S.days} days and has a phone or email from the skip trace. When you have a minute, give them a ring: are they looking for movers? Mention the special, 50 free boxes. Set the status after each call so nobody calls twice.</p>`;
  if(!rows.length)return intro+sum+bar+`<p class="dm-note">${all.length?"No homes match these filters.":`No skip-traced homes in the last ${S.days} days yet. They show here as soon as the skip trace sends them in.`}</p>`;
  return intro+sum+bar+`<div class="dm-wrap"><table class="dm-t"><thead><tr><th>Owner</th><th>Home</th><th>Phones</th><th>Emails</th><th>${S.stage==="new listing"?"Listed":S.stage==="pending"?"Pending":"Date"}</th><th>Status</th><th>Last update</th></tr></thead><tbody>${rows.map(rowHtml).join("")}</tbody></table></div>`}

function rowHtml(l){const ph=(l.phones||[]).map(p=>`<div><a href="tel:+1${E(p.n)}">${E(fphone(p.n))}</a>${p.t?` <span class="dm-pill">${E(p.t)}</span>`:""}</div>`).join("")||`<span class="dm-sub">none</span>`;
  const em=(l.emails||[]).map(m=>`<div><a href="mailto:${E(m)}">${E(m)}</a></div>`).join("")||`<span class="dm-sub">none</span>`;
  const when=l.stage==="pending"?(l.pending_date||l.list_date):(l.list_date||l.pending_date);
  const tone=TONE[l.status]||"";
  return `<tr><td><b>${E(l.owner_name||"Unknown owner")}</b><div class="dm-sub">${E(l.skip_source?l.skip_source+(l.skipped_on?" · "+fd(l.skipped_on):""):"Not skip-traced yet")}</div></td>
    <td>${E(l.address||"")}<div class="dm-sub">${E([l.city,l.zip].filter(Boolean).join(" "))}${l.price?" · "+money(l.price):""}</div></td>
    <td>${ph}</td><td>${em}</td><td>${E(fd(when))}<div class="dm-sub">${l.stage==="new listing"?"new listing":"pending"}</div></td>
    <td><select data-chg="dmstatus" data-id="${l.id}" aria-label="Call status"${tone?` style="border-color:${tone};color:${tone}"`:""}>${STATUSES.map(s=>`<option${l.status===s?" selected":""}>${E(s)}</option>`).join("")}</select>
      ${l.status_note?`<div class="dm-sub">${E(l.status_note)}</div>`:""}</td>
    <td>${l.status_by?`${E(l.status_by)}<div class="dm-sub">${E(fdt(l.status_at))}</div>`:`<span class="dm-sub">—</span>`}</td></tr>`}

function mailersHtml(){const ms=S.d.mailers||[];
  const tot={};ms.forEach(m=>{tot[m.piece]=(tot[m.piece]||0)+(+m.pieces||0)});
  const sum=Object.keys(tot).length?`<div class="dm-sum">${Object.entries(tot).map(([k,n])=>`<div><b>${n?n.toLocaleString("en-US"):"–"}</b>${E(k)}</div>`).join("")}</div>`:"";
  const intro=`<p class="dm-note">Every print file the mail automation made in the last 4 months: 6x11 postcards, A4 letters, handwritten letters and pending A4 letters, by list date and source.</p>`;
  if(!ms.length)return intro+`<p class="dm-note">No mailers recorded yet.</p>`;
  return intro+sum+`<div class="dm-wrap"><table class="dm-t"><thead><tr><th>Made</th><th>List date</th><th>Piece</th><th>Who</th><th>Source</th><th>Count</th><th>File</th></tr></thead><tbody>${ms.map(m=>`<tr>
    <td>${E(fd(m.made_on))}</td><td>${E(fd(m.list_date))}</td><td>${E(m.piece)}</td><td>${E(m.audience)}</td><td>${E(m.source||"")}</td>
    <td>${m.pieces!=null?(+m.pieces).toLocaleString("en-US"):`<span class="dm-sub">—</span>`}</td>
    <td>${m.file_id?`<a href="https://drive.google.com/file/d/${encodeURIComponent(m.file_id)}/view" target="_blank" rel="noopener">${E(m.file_name||"Open file")}</a>`:E(m.file_name||"")}</td></tr>`).join("")}</tbody></table></div>`}

ACT.dmtab=el=>{S.tab=el.dataset.t;localStorage.setItem("dm_tab",S.tab);render()};
ACT.dmreload=async el=>{if(el)el.disabled=true;try{await load();render()}catch(x){toast(x.message||"Could not refresh",true)}finally{if(el)el.disabled=false}};
CHG.dmstage=el=>{S.stage=el.value;localStorage.setItem("dm_stage2",S.stage);render()};
CHG.dmdays=async el=>{S.days=+el.value;localStorage.setItem("dm_days",String(S.days));try{await load()}catch(_){}render()};
CHG.dmst=el=>{S.st=el.value;localStorage.setItem("dm_st",S.st);render()};
CHG.dmonly=el=>{S.only=el.checked;localStorage.setItem("dm_only",S.only?"1":"0");render()};
CHG.dmq=el=>{S.q=el.value;render();const n=document.querySelector('[data-chg="dmq"]');if(n){n.focus();n.setSelectionRange(n.value.length,n.value.length)}};
CHG.dmstatus=async el=>{const id=+el.dataset.id,l=(S.d.leads||[]).find(x=>x.id===id);if(!l)return;const st=el.value;
  let note=null;if(st!=="New"){note=prompt(`${st}. Add a short note? (optional)`,l.status===st?(l.status_note||""):"");if(note===null){el.value=l.status;return}}
  el.disabled=true;try{const r=await call({action:"status",id,status:st,note:note||""});Object.assign(l,r);toast("Saved: "+st);render()}
  catch(x){el.value=l.status;toast(x.message||"Could not save",true)}finally{el.disabled=false}};

if((location.hash||"").replace("#","").split("/")[0]==="directmail"&&document.getElementById("view")&&typeof BOOT!=="undefined"&&BOOT)setTimeout(()=>{try{route()}catch(_){}},50);
})();
