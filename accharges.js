/* ============ Accounting: the final charges of a job, changed like in Smart Moving (Dec 29, 2026).
   Add Charge / Edit Charge open the Estimate tab's own panel (estimate.js: 12 categories, the fees of this job's tariff, one price math) with the
   final numbers of the job: billable time, crew, trucks, volume and weight. Remove Charge, Add Discount and Not-to-Exceed are here too.
   Every saved line keeps name, qty, rate and amount (what the bill, invoice and Finalize read). New ones also keep `ch` (the filled-in form) and
   `cx` (the numbers it was priced with), so Edit Charge opens it as it was. Older lines without them open in the closest form. ============ */
(function(){
"use strict";
const K=window.crmChargeKit,A=window.accJobApi;
if(typeof ACT==="undefined"||!K||!A){console.warn("accharges.js: estimate.js and accounting.js are needed");return}
const R=v=>Math.round((num(v)+Number.EPSILON*Math.sign(num(v)))*100)/100,R4=v=>Math.round(num(v)*1e4)/1e4,set=v=>v!=null&&v!=="",J=x=>JSON.parse(JSON.stringify(x));
const D=()=>A.get(),fin=()=>(((D()||{}).acct||{}).final)||{},locked=()=>D().job.stage==="closed";
const subOf=l=>num(l.sub??l.amount);

/* ---------- the numbers a final charge is priced from ---------- */
const CX=["vol","weight","cwt","rt","od","flights","elev","walks","xstops","up","men","trucks","hours","rate","min_cuft","upDefault"];
let EC={id:null};
/* the job's estimate, priced once for each opened panel */
function est(){const d=D(),o=d.opp||{};let e={},c={};try{e=normEstimate(J(d.estimate||{}),o);c=calcEstimate(e,o)||{}}catch(x){console.warn("accharges.js",x)}return EC={id:d.job.id,o,e,c}}
function rated(){try{return K.ctx(EC.e,EC.o,EC.c)}catch(_){return {vol:num(EC.o.volume),cwt:0,men:num(EC.o.crew)||2,trucks:num(EC.o.trucks)||1,hours:0,rate:0}}}
/* the rate of an hourly charge: the one on this job for the same trucks and crew (bill, then estimate), else the tariff's (finalize.js) */
function hourRate(){const F=fin(),known=(F.lines||[]).filter(l=>l&&num(l.rate)&&/labor/i.test(l.name||"")&&set(l.qty)).map(l=>({r:num(l.rate),t:num(l.trucks)||num(F.trucks),c:num(l.crew)||num(F.crew)})).concat((window.crmFinal?crmFinal.estHourly(D()):[]).filter(l=>num(l.r)&&/labor/i.test(l.name||"")).map(l=>({r:num(l.r),t:num(l.t),c:num(l.c)})));
  return (c,t)=>{const k=known.find(x=>x.c===c&&(!t||!x.t||x.t===t));return k?k.r:(window.crmFinal&&num(crmFinal.rateFor(D(),t,c)))||0}}
function context(){const j=D().job,F=fin(),c=rated(),vol=num(F.volume)||num(c.vol),w=num(F.net)||num(((D().acct||{}).weights||{}).net)||(vol===num(c.vol)?num(c.weight):Math.round(vol*num((SET.tariff||{}).lb_per_cuft||7)));
  const hrs=set(F.billable_hours)?num(F.billable_hours):set(F.labor_hours)?num(F.labor_hours):num(j.hours)||num(c.hours);
  return {...c,vol,weight:w,cwt:w/100,men:num(F.crew)||num(j.crew_n)||num(c.men)||2,trucks:num(F.trucks)||num(j.trucks_n)||num(c.trucks)||1,hours:hrs,exact:1,hr:hourRate()}}
const keepCx=c=>{const x={};CX.forEach(k=>{if(c[k]!=null)x[k]=c[k]});if(Array.isArray(c.legs))x.legs=c.legs.map(l=>({mi:num(l.mi)}));return x};

/* ---------- a saved line back in its form ---------- */
const GUESS=[[/labor|hourly/i,"MovingLabor"],[/fuel/i,"FuelSurcharges"],[/shuttle/i,"ShuttleFees"],[/storage/i,"Storage"],[/valuation|insurance|protection/i,"Valuation"],[/packing/i,"Packing"],[/material|\bbox(es)?\b/i,"Materials"],[/travel|trip/i,"TripAndTravelFees"],[/truck|transport/i,"Transportation"],[/heavy|bulky/i,"BulkyItem"],[/stairs|elevator|walk|carry|service/i,"AdditionalServices"]];
const cat0=n=>(GUESS.find(g=>g[0].test(n||""))||[0,"Custom"])[1];
function formOf(l){const sub=R(subOf(l)),cat=l.cat||cat0(l.name),done=(ch,c)=>{ch.name=l.name;if(!num(ch.disc)&&!num(ch.disc_amt)&&num(l.disc))ch.disc_amt=num(l.disc);return {ch,c}},fits=(ch,c)=>{try{return Math.abs(K.price(ch,c).sub-sub)<0.015}catch(_){return false}};
  const base=context(),hourly=(o={trucks:l.trucks??null,crew:l.crew??null})=>({cat:"MovingLabor",name:l.name,type:"Hourly",s:{},q:{...o,hours:num(l.qty),rate:num(l.rate)}});
  if(l.ch){const c={...base,...(l.cx||{}),legs:(l.cx||{}).legs||base.legs},ch=J(l.ch);ch.q=ch.q||{};ch.s=ch.s||{};
    if(fits(ch,c))return done(ch,c);
    if(ch.type==="Hourly"&&set(l.qty)&&set(l.rate)){ch.q.hours=num(l.qty);ch.q.rate=num(l.rate);if(fits(ch,c))return done(ch,c)}}
  else{const src=(Array.isArray(EC.e.charges)?EC.e.charges:[]).find(c=>c&&c.name===l.name);
    if(src){let ch=J(src);["id","job","disc","disc_amt"].forEach(k=>delete ch[k]);ch.q=ch.q||{};ch.s=ch.s||{};const c=rated();c.hr=base.hr;
      let x=null;try{x=ch.type==="Fixed"?K.read(ch.q):null}catch(_){}
      if(x&&x.k==="hour"&&set(l.qty)&&set(l.rate))ch=hourly({trucks:x.v[2],crew:x.v[3]});
      if(ch.type==="Hourly"){delete ch.q.minh;delete ch.q.tm;if(set(l.qty)&&set(l.rate)){ch.q.hours=num(l.qty);ch.q.rate=num(l.rate)}if(fits(ch,base))return done(ch,base)}
      else if(fits(ch,c))return done(ch,c)}}
  if(set(l.qty)&&set(l.rate)){const ch=cat==="MovingLabor"?hourly():{cat,name:l.name,type:"Custom",s:{},q:{qty:num(l.qty),price:num(l.rate)}};if(fits(ch,base))return done(ch,base)}
  return done({cat,name:l.name,type:"Fixed",s:{},q:{price:sub,detail:""}},base)}

/* ---------- saving ----------
   Only this charge changes: the bill moves by the difference, everything else on it stays. A percent discount follows the charges.
   before = the bill before the Not-to-Exceed; the database keeps the smaller of the two as the bill */
const sums=L=>L.reduce((a,l)=>a+num(l.amount),0),upSub=L=>R(L.reduce((a,l)=>a+Math.max(0,subOf(l)),0));
async function store(L,msg,btn){const F=fin(),bill=R(D().job.bill),old=A.lines(),was=F.before_nte!=null?R(F.before_nte):bill;
  const S=upSub(L);L=L.map(l=>num(l.pct)&&num(l.amount)<0?{...l,amount:-R(S*num(l.pct)/100)}:l);
  const before=R(was+sums(L)-sums(old));if(before<0)return toast("The bill cannot go below $0.00",true);
  if(btn)btn.disabled=true;
  try{await A.save("job_charges",{lines:L,final_total:before,before,was:bill});K.close();toast(msg);return true}catch(e){if(btn)btn.disabled=false;fail(e)}}

/* one line of the bill from a filled-in form */
function lineOf(ch,r,ctx){const q=ch.q||{},s=ch.s||{},sub=R(r.sub),disc=R(r.disc);let qty=null,rate=null;
  if(ch.type==="Hourly"){qty=R4(set(q.hours)?q.hours:ctx.hours);rate=qty>0?R4(sub/qty):num(q.rate)}
  else if(ch.type==="FlatFee"||ch.type==="Custom"){qty=set(q.qty)?num(q.qty):1;rate=num(set(q.price)?q.price:s.amount)}
  const keep={cat:K.catK(ch.cat),name:String(ch.name).trim(),type:ch.type,s,q};["disc","disc_amt","vopts"].forEach(k=>{if(set(ch[k]))keep[k]=ch[k]});
  return {name:keep.name,qty,rate,amount:R(sub-disc),...(disc?{sub,disc}:{}),cat:keep.cat,...(r.detail?{detail:r.detail}:{}),...(ch.type==="Hourly"?{trucks:num(set(q.trucks)?q.trucks:ctx.trucks),crew:num(set(q.crew)?q.crew:ctx.men)}:{}),ch:keep,cx:keepCx(ctx)}}

async function panel(i){const d=D(),nw=i==="new";if(d.job.stage==="pending"||d.job.stage==="upcoming")return toast("Finalize the job first",true);
  if(window.crmFinal&&crmFinal.load){await crmFinal.load();if(D()!==d)return}const L=A.lines(),l=nw?null:L[+i];if(!nw&&!l)return;const lock=locked();if(nw&&lock)return;
  if(l&&num(l.amount)<0)return discount(+i);est();
  const f=nw?{ch:null,c:context()}:formOf(l),acc={opp:EC.o,est:EC.e,ctx:f.c,lock,
    save:(ch,r,edit)=>{if(lock)return;if(r.sub<0)return toast("The amount cannot be below $0.00",true);if(!edit&&!r.sub&&K.catK(ch.cat)!=="Valuation")return toast("This charge is $0.00. Type its amount",true);
      const ln=lineOf(ch,r,f.c),N=A.lines();edit?N[+i]=ln:N.push(ln);return store(N,edit?"Charge saved":"Charge added",$('#smxd [data-act="smxsave"]'))},
    remove:()=>{if(!lock)remove(+i)}};
  K.open(nw?{mode:"cats",acc}:{mode:"edit",ch:f.ch,idx:+i,acc})}

function remove(i){const l=A.lines()[i];if(!l||locked())return;K.close();const dc=num(l.amount)<0;
  modal(`<h2>Remove ${dc?"Discount":"Charge"}</h2><p>Remove <b>${esc(l.name)}</b> (${money(l.amount)}) from the bill?</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ajchgrmgo" data-i="${i}">Remove</button></div>`)}

/* ---------- discounts: the ones from Settings, or an amount / a percent of your own ---------- */
const box=(id,l,v,o={})=>`<label class="w2">${l} <i>*</i><input id="${id}" type="number" step="0.01" min="0" ${o.max?`max="${o.max}"`:""} value="${v??""}"></label>`,foot=(l,a,x="")=>`<button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" data-act="${a}" ${x}>${l}</button>`;
let DO=[];
function discount(i){const l=i==null?null:A.lines()[i],lock=locked(),g=(SET["smx:discounts"]||{}).global||{};
  if(l){const p=num(l.pct);A.side("Edit Discount",`<div class="acf"><label class="w2">Name <i>*</i><input id="ch_name" value="${esc(l.name)}"></label>${p?box("ch_pct","Discount %",p,{max:100}):box("ch_sub","Discount Amount $",R(-num(l.amount)))}</div>${lock?'<p class="mut sml">This job is closed. Reopen it to change its charges.</p>':""}`,lock?'<button class="btn link" data-act="closemodal">Close</button>':foot("Save Changes","ajdiscsave",`data-i="${i}"`));
    if(lock)$$("#modal .acf input").forEach(x=>x.disabled=true);return}
  if(lock)return;
  DO=(window.crmDiscounts?window.crmDiscounts():[]).map(x=>{const pc=x.discountType==="Percentage",n=String(x.name||"Discount").trim();return {n,pct:pc?R4(num(x.amount)*100):0,a:pc?0:R(x.amount),t:`${n} (${pc?R4(num(x.amount)*100)+"%":money(x.amount)})`}});
  if(g.allowAmountDiscount!==false)DO.push({n:"Amount Discount",t:"Amount Discount",ask:"$"});if(g.allowPercentageDiscount)DO.push({n:"Percent Discount",t:"Percent Discount",ask:"%"});
  A.side("Add Discount",`<div class="acf"><label class="w2">Discount <i>*</i><select id="ch_dsel"><option value="" hidden>Discount</option>${DO.map((x,k)=>`<option value="${k}">${esc(x.t)}</option>`).join("")}</select></label><div class="w2" id="ch_down"></div></div>`,foot("Add Discount","ajdiscsave"));
  $("#ch_dsel").onchange=e=>{const x=DO[e.target.value];$("#ch_down").innerHTML=x&&x.ask?(x.ask==="$"?box("ch_sub","Amount $"):box("ch_pct","Percent of the subtotal",null,{max:100})):"";const f=$("#ch_down input");if(f)f.focus()}}
/* Not-to-Exceed: the most the customer pays. The Grand Total never goes above it */
/* only on an open job, and only when the bundle says that the database keeps the Not-to-Exceed (migration crm_acct_charges_nte) */
const nteOn=()=>typeof P!=="undefined"&&!!P&&!!P.opp&&P.opp.id===D().job.id&&"acct_final" in P;
window.accNteOn=()=>{try{return nteOn()}catch(_){return false}};
function nte(){if(locked()||!nteOn())return;const v=A.charges(D()).nte;A.side((v?"Edit":"Add")+" Not-to-Exceed",`<div class="acf">${box("ch_nte","Not-to-Exceed $",v||"")}</div><p class="mut sml">The most the customer pays for this move. When the charges come to more, the Grand Total stops at this amount.${v?" Save 0 to remove it.":""}</p>`,foot(v?"Save Changes":"Add Not-to-Exceed","ajntesave"))}

Object.assign(ACT,{
 ajchg:el=>el.dataset.i==="disc"?discount(null):panel(el.dataset.i),
 ajchgrm:el=>remove(+el.dataset.i),
 ajchgrmgo:el=>{const L=A.lines(),l=L.splice(+el.dataset.i,1)[0];if(l)return store(L,num(l.amount)<0?"Discount removed":"Charge removed",el)},
 ajdiscsave:el=>{const L=A.lines(),i=el.dataset.i,edit=i!=null&&i!=="",v=k=>{const e=$("#"+k);return e?e.value.trim():null};let n,pct=0,a=0;
   if(edit){n=v("ch_name");if(!n)return toast("Type the name",true);pct=num(v("ch_pct"));a=R(v("ch_sub"))}
   else{const s=v("ch_dsel"),x=DO[s];if(s===""||!x)return toast("Pick a discount",true);n=x.n;pct=x.ask==="%"?num(v("ch_pct")):x.pct;a=x.ask==="$"?R(v("ch_sub")):x.a}
   if(!(pct>0)&&!(a>0))return toast("Type the discount",true);if(pct>100)return toast("A discount cannot be over 100%",true);
   const S=upSub(L);if(pct)a=R(S*pct/100);const rest=R(L.reduce((t,l,k)=>t+(edit&&k===+i?0:num(l.amount)),0));
   if(a>rest+0.004)return toast("The discounts would be more than the charges, "+money(rest),true);
   const ln={name:n,qty:null,rate:null,amount:-a,...(pct?{pct}:{})};edit?L[+i]=ln:L.push(ln);return store(L,edit?"Discount saved":"Discount added: "+money(a),el)},
 ajnte:nte,
 ajntesave:async el=>{const t=$("#ch_nte").value.trim(),v=R(t);if(t===""||v<0)return toast("Type an amount",true);el.disabled=true;
   try{await A.save("job_charges",{nte:v,was:R(D().job.bill)});toast(v?"Not-to-Exceed: "+money(v):"Not-to-Exceed removed")}catch(e){el.disabled=false;fail(e)}}
});

/* Final Charges (accounting.js readLines): when the hours or the rate of a line were changed there, its form and its description follow */
window.accFresh=l=>{const o=l&&l.ch;if(!o||!["Hourly","FlatFee","Custom"].includes(o.type)||!set(l.qty)||!set(l.rate))return l;const ch=J(o),q=ch.q=ch.q||{};
  if(o.type==="Hourly"){if(num(q.hours)===num(l.qty)&&num(q.rate)===num(l.rate))return l;q.hours=l.qty;q.rate=l.rate;delete q.tm}else{q.qty=l.qty;q.price=l.rate}
  try{return {...l,ch,detail:K.price(ch,{...(l.cx||{}),exact:1}).detail}}catch(_){return l}};
})();
