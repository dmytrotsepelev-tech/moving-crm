/* Similar moves (Dec 26, 2026): what past customers with the same kind of move paid, beside the estimate (crm_similar). Pricing tools of Salesforce and HubSpot show the salesperson the same thing.
   Same type of move, close in cubic feet, for long moves the same part of the country, last 24 months. It never changes a price. */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),C={};let off=false,open=false;
const price=()=>typeof CALC!=="undefined"&&CALC?+CALC.total||0:0,volume=()=>typeof CALC!=="undefined"&&CALC?+CALC.vol||0:0;
const place=(o,d)=>{const P0=d.paids||[],p=price(),n=P0.length;
  if(n<5)return `<p class="mut sml" style="margin:0">Only ${n===0?"no":n} finished move${n===1?"":"s"} like this one, too few to compare.</p>`.replace("Only no finished moves","No finished moves");
  const lo=+d.lo,hi=+d.hi,mn=P0[0],mx=P0[n-1],a=Math.min(mn,p||mn),b=Math.max(mx,p||mx),x=v=>b>a?Math.max(0,Math.min(100,(v-a)/(b-a)*100)):50,under=P0.filter(v=>v<p).length;
  const say=!p?"This estimate has no price yet.":p<lo?`<b>${money0(p)} is below what most of them paid.</b> Check that nothing is missing: items, stairs, miles, packing.`:p>hi?`<b>${money0(p)} is above what most of them paid.</b> Be ready to explain what is included.`:`<b>${money0(p)} is in the usual range.</b>`;
  return `<div class="sm-r">${money0(lo)} to ${money0(hi)}</div><p class="mut sml" style="margin:2px 0 0">paid by the middle half of ${n} similar booked moves. Half paid under ${money0(d.mid)}.</p>
  <div class="sm-b" role="img" aria-label="Paid prices from ${money0(mn)} to ${money0(mx)}${p?", this estimate "+money0(p):""}"><i style="left:${x(lo)}%;width:${Math.max(1,x(hi)-x(lo))}%"></i>${P0.map(v=>`<s style="left:${x(v)}%"></s>`).join("")}${p?`<b style="left:${x(p)}%"></b>`:""}</div><div class="sm-e mut sml"><span>${money0(a)}</span><span>${money0(b)}</span></div>
  <p style="margin:8px 0 0">${say}${p?` <span class="mut">${under} of ${n} paid less.</span>`:""}</p>
  <details${open?" open":""} data-sm="1"><summary>The closest ones</summary><table class="sm-t"><tbody>${(d.rows||[]).map(r=>`<tr><td><a href="#opp" data-act="open" data-id="${E(r.id)}">#${E(r.q)}</a><div class="mut sml">${r.sd?sdate(r.sd):""}</div></td><td>${E(r.a||"?")} to ${E(r.b||"?")}<div class="mut sml">${+r.vol?Math.round(r.vol)+" cu ft":E(r.ms||"")}</div></td><td class="n">${money0(r.paid)}</td></tr>`).join("")}</tbody></table></details>
  <p class="mut sml" style="margin:8px 0 0">${d.won} of the ${d.n} closest finished leads booked. Prices are the final totals.</p>`};
const html=o=>{const c=C[o.id];return `<h3 style="margin:0 0 8px;font-size:16px">Similar Moves</h3>${c&&c.d?place(o,c.d):'<p class="mut sml" style="margin:0">Looking…</p>'}`};
window.crmSimilarCard=o=>{if(off||!o||!/^(lead|opportunity|booked)$/.test(o.status||""))return "";const v=volume(),c=C[o.id];
  if(!c||Date.now()-c.at>6e5||Math.abs(v-c.v)>Math.max(20,c.v*.05)){const m=C[o.id]={at:Date.now(),v,d:c&&c.d};
    restCall("crm_similar",{p:{id:o.id,vol:v||null}},true).then(d=>{if(C[o.id]!==m)return;m.d=d;const b=$("#sm_c");if(b&&b.dataset.id===o.id)b.innerHTML=html(o)}).catch(e=>{if(/could not find|does not exist/i.test(String(e.message||e)))off=true;delete C[o.id];const b=$("#sm_c");if(b)b.remove()})}
  return `<div class="card smcard" id="sm_c" data-id="${E(o.id)}">${html(o)}</div>`};
document.addEventListener("toggle",e=>{if(e.target.dataset&&e.target.dataset.sm)open=e.target.open},true);
const st=document.createElement("style");
st.textContent=`.sm-r{font-size:20px;font-weight:600}.sm-b{position:relative;height:16px;margin:12px 0 3px;border-radius:4px;background:var(--panel2,#eef1f5)}.sm-b i{position:absolute;top:0;bottom:0;background:var(--accent);opacity:.28;border-radius:3px}.sm-b s{position:absolute;top:5px;width:2px;height:6px;margin-left:-1px;background:var(--muted);opacity:.55}.sm-b b{position:absolute;top:-4px;width:4px;height:24px;margin-left:-2px;background:var(--text);border-radius:2px}.sm-e{display:flex;justify-content:space-between}
.smcard details{margin-top:10px}.smcard summary{cursor:pointer;color:var(--link)}.sm-t{width:100%;border-collapse:collapse;margin-top:6px;font-size:13px}.sm-t td{padding:6px 6px 6px 0;border-top:1px solid var(--line);vertical-align:top}.sm-t .n{text-align:right;font-variant-numeric:tabular-nums;padding-right:0}`;
document.head.appendChild(st);
})();
