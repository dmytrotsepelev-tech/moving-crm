/* Customer estimate page (?e=<portal token>), phone first.
   Smart Moving's Online Estimate layout: price and key terms first, then what's included, charges, valuation,
   inventory, the full terms, and signing. The header/footer notes come from Settings > Customer Portal >
   Online Estimates (RPC crm_portal_type: CRM edits first, else the Smart Moving copy).
   Signing, deposit and document links work exactly like the old page (same RPC crm_portal, same payload).
   The office "What the customer sees" / sign-in-person pop-ups keep the old renderer (opt.inPerson). */
(function(){
"use strict";
const OLD=renderPortal;
/* Dec 29, 2026 (Daniel): a document has one agreement box, at the top; the second one at the bottom is gone */
/* a document page kept open, or saved by the phone, moves to the newest version when it is opened or looked at again (not while a signature window is open;
   what was filled in is kept by the "started, not finished" save of finish.js) */
const MYV=((document.querySelector('script[src*="portal.js?v="]')||{}).src||"").split("v=")[1]||"";let nwOn=false,nwAt=0;
const newest=()=>{const look=async()=>{if(!MYV||document.hidden||Date.now()-nwAt<60000||document.querySelector(".cp-sw,#mb_s"))return;nwAt=Date.now();
   try{const t=await(await fetch(location.pathname+location.search,{cache:"no-store"})).text(),v=(t.match(/portal\.js\?v=(\d+)/)||[])[1];if(!v||+v<=+MYV||document.querySelector(".cp-sw,#mb_s"))return;
    if(sessionStorage.getItem("cpv")===v)return;sessionStorage.setItem("cpv",v);await fetch(location.pathname+location.search,{cache:"reload"});location.reload()}catch(_){}};
  if(!nwOn){nwOn=true;document.addEventListener("visibilitychange",()=>setTimeout(look,1500));window.addEventListener("pageshow",e=>{if(e.persisted)look()})}look()};
const disclosure=t=>{const w=document.createElement("div");w.className="noprint cp-sw";w.style.cssText="position:fixed;inset:0;z-index:2147483200;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px;color:#111;font:14px/1.5 Figtree,Arial,sans-serif";
  w.innerHTML=`<div role="dialog" aria-modal="true" style="background:#fff;border-radius:10px;padding:18px;width:640px;max-width:100%;max-height:85vh;display:flex;flex-direction:column"><h2 style="margin:0 0 10px;font-size:18px">Electronic Records and Signatures Disclosure</h2><div style="overflow:auto;white-space:pre-wrap">${escH(t)}</div><button type="button" style="margin-top:12px;align-self:flex-end;padding:10px 20px;border:0;border-radius:4px;background:#1d6b3a;color:#fff;font:600 15px Figtree,Arial,sans-serif;cursor:pointer">Close</button></div>`;
  document.body.appendChild(w);w.onclick=e=>{if(e.target===w||e.target.tagName==="BUTTON")w.remove()}};
const escH=t=>String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;");
const DOC_AGREE="I agree to the terms and conditions, and to electronic records and signatures.";
const CSS=`
.cp{--g:#15803d;--g2:#0f5f2e;--gs:#e8f5ed;--ink:#15201a;--mut:#5d6a63;--ln:#e2e8e4;--bg:#f3f6f4;color:var(--ink);font:15px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-text-size-adjust:100%}
html.cp-on,html.cp-on body{background:#f3f6f4!important;color:#15201a}
.cp *{box-sizing:border-box}
.cp-bar{position:sticky;top:0;z-index:20;background:#fff;border-bottom:1px solid var(--ln);display:flex;align-items:center;gap:10px;padding:8px 14px;padding-top:max(8px,env(safe-area-inset-top))}
.cp-bar img{height:38px;width:auto;display:block}
.cp-bar .cp-co{font-weight:700;font-size:14px;line-height:1.2;flex:1;min-width:0}
.cp-bar .cp-co small{display:block;font-weight:400;color:var(--mut);font-size:12px}
.cp-call{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--g);color:var(--g);border-radius:999px;padding:7px 13px;font-weight:600;font-size:14px;text-decoration:none;white-space:nowrap;background:#fff}
.cp-wrap{max-width:760px;margin:0 auto;padding:12px 12px 120px}
.cp-card{background:#fff;border:1px solid var(--ln);border-radius:14px;padding:16px;margin:0 0 12px;box-shadow:0 1px 2px rgba(16,40,24,.04)}
.cp-card h2{font-size:17px;margin:0 0 10px;line-height:1.3}
.cp-card h3{font-size:15px;margin:14px 0 6px}
.cp-hero{background:linear-gradient(160deg,#16823f 0%,#0f5f2e 100%);color:#fff;border:0;padding:18px 16px 16px}
.cp-opts{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}.cp-opt{display:flex;flex-direction:column;border:1px solid var(--line,#d9dee3);border-radius:10px;padding:14px}.cp-opt.on{border:2px solid var(--g);padding:13px}.cp-on{font-size:16px}.cp-op{font-size:24px;font-weight:700;margin:2px 0 6px;font-variant-numeric:tabular-nums}.cp-opt p{margin:0 0 8px}.cp-opt ul{margin:0 0 10px;padding-left:18px;font-size:14px}.cp-opt .cp-btn,.cp-oc{margin-top:auto}.cp-oc{color:var(--g);font-weight:700;font-size:14px;padding-top:6px}
.cp-hi{font-size:14px;opacity:.9}
.cp-lbl{font-size:12px;letter-spacing:.07em;text-transform:uppercase;opacity:.85;margin-top:8px}
.cp-price{font-size:40px;font-weight:800;line-height:1.1;letter-spacing:-.01em;margin:2px 0 2px}
.cp-sub{font-size:13px;opacity:.9}
.cp-pill{display:inline-block;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700;background:rgba(255,255,255,.18);color:#fff;vertical-align:middle;margin-left:6px}
.cp-pill.ok{background:#fff;color:var(--g2)}
.cp-facts{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;margin-top:14px;background:rgba(255,255,255,.1);border-radius:12px;padding:12px}
.cp-facts div small{display:block;font-size:11px;letter-spacing:.06em;text-transform:uppercase;opacity:.8}
.cp-facts div b{font-size:15px;font-weight:700}
.cp-route{grid-column:1/-1;display:grid;grid-template-columns:14px 1fr;gap:2px 8px;font-size:14px}
.cp-route i{width:10px;height:10px;border-radius:50%;border:2px solid #fff;margin-top:5px}
.cp-route i.e{background:#fff}
.cp-route span{opacity:.95}
.cp-dep{margin-top:10px;font-size:13px;opacity:.95}
.cp-act{display:flex;gap:8px;margin-top:14px}
.cp-btn{appearance:none;border:0;border-radius:12px;padding:14px 16px;font-size:16px;font-weight:700;cursor:pointer;text-align:center;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:8px;font-family:inherit;min-height:48px}
.cp-btn.pri{background:var(--g);color:#fff}
.cp-btn.pri:disabled{opacity:.6}
.cp-hero .cp-btn.pri{background:#fff;color:var(--g2);flex:1}
.cp-btn.ghost{background:transparent;color:var(--g);border:1px solid var(--ln)}
.cp-hero .cp-btn.ghost{color:#fff;border-color:rgba(255,255,255,.5)}
.cp-btn.full{width:100%}
.cp-steps{display:flex;gap:6px;margin:0 0 12px;font-size:12px;color:var(--mut)}
.cp-steps span{flex:1;text-align:center;padding:7px 4px;border-radius:10px;background:#fff;border:1px solid var(--ln);font-weight:600}
.cp-steps span.on{background:var(--gs);border-color:#b9dfc8;color:var(--g2)}
.cp-steps span.done{background:var(--g);border-color:var(--g);color:#fff}
.cp-notes{font-size:14px;color:#26332b}
.cp-notes ul{padding-left:20px;margin:6px 0}.cp-notes li{margin:3px 0}
.cp-notes p{margin:6px 0}
.cp-notes h1,.cp-notes h2,.cp-notes h3,.cp-notes h4{font-size:15px;margin:12px 0 6px}
.cp-notes>:is(h1,h2,h3,h4):first-child{font-size:17px;margin-top:0}
.cp-notes img{max-width:100%;height:auto}
.cp-clamp{position:relative;max-height:300px;overflow:hidden}
.cp-clamp:after{content:"";position:absolute;left:0;right:0;bottom:0;height:70px;background:linear-gradient(rgba(255,255,255,0),#fff)}
.cp-more{background:none;border:0;color:var(--g);font-weight:700;font-size:14px;padding:8px 0 0;cursor:pointer;font-family:inherit}
.cp-ch{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid var(--ln)}
.cp-ch:first-child{border-top:0;padding-top:0}
.cp-ch div{min-width:0}.cp-ch small{display:block;color:var(--mut);font-size:13px}
.cp-ch b{white-space:nowrap}
.cp-tot{display:flex;justify-content:space-between;align-items:baseline;border-top:2px solid var(--ink);margin-top:6px;padding-top:10px;font-size:17px;font-weight:800}
.cp-sm{font-size:13px;color:var(--mut)}
.cp details.cp-sec{background:#fff;border:1px solid var(--ln);border-radius:14px;margin:0 0 12px;overflow:hidden}
.cp details.cp-sec>summary{list-style:none;cursor:pointer;padding:15px 16px;display:flex;align-items:center;gap:10px;font-weight:700;font-size:16px}
.cp details.cp-sec>summary::-webkit-details-marker{display:none}
.cp details.cp-sec>summary:after{content:"";width:9px;height:9px;border-right:2px solid var(--mut);border-bottom:2px solid var(--mut);transform:rotate(45deg);margin-left:auto;flex:0 0 auto;transition:transform .15s}
.cp details.cp-sec[open]>summary:after{transform:rotate(-135deg)}
.cp details.cp-sec>summary small{font-weight:500;color:var(--mut);font-size:13px}
.cp details.cp-sec>.cp-in{padding:0 16px 16px}
.cp-need{display:inline-block;font-size:11px;font-weight:700;border-radius:999px;padding:2px 8px;background:#fff4e0;color:#8a5300;white-space:nowrap}
.cp-need.ok{background:var(--gs);color:var(--g2)}
.cp-inv-room{font-weight:700;margin:12px 0 4px;font-size:14px}
.cp-inv-row{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid var(--ln);font-size:14px}
.cp .doc{background:transparent;border:0;box-shadow:none;padding:0;margin:0}
.cp .doc h2,.cp-docbody h2{font-size:15px;margin:16px 0 6px}
.cp-docbody p{margin:6px 0;font-size:14px}
.cp-docbody ul{padding-left:20px;font-size:14px}
.cp label.chk.need{flex-direction:row;color:var(--ink);font-weight:400}
.cp .chk.need span{flex:1}
.cp .chk.need{display:flex;gap:10px;align-items:flex-start;background:#fff8e8;border:1px solid #f1d9a8;border-radius:10px;padding:10px 12px;margin:8px 0;font-size:14px;cursor:pointer}
.cp .chk.need.opt{background:#f6f8f7;border-color:var(--ln)}
.cp .chk.need input[type=checkbox],.cp .chk.need input[type=radio]{width:22px;height:22px;flex:0 0 22px;margin:0;accent-color:var(--g)}
.cp .chk.need input.inisame,.cp .chk.need input.initbox{width:90px!important;flex:0 0 90px;font-size:16px;padding:8px;border:1px solid #c9d3cd;border-radius:8px;text-transform:uppercase}
.cp .chk.need.cp-miss{border-color:#d33;box-shadow:0 0 0 3px rgba(221,51,51,.15)}
.cp label.cp-lab{display:block;color:var(--ink);font-weight:600;font-size:14px;margin:14px 0 6px}
.cp input.cp-inp{width:100%;font-size:17px;padding:12px;border:1px solid #c9d3cd;border-radius:10px;font-family:inherit;background:#fff;color:var(--ink)}
.cp-pad{position:relative;border:2px dashed #b9c6bf;border-radius:12px;background:#fff;overflow:hidden}
.cp-pad canvas{display:block;width:100%;height:170px;touch-action:none;cursor:crosshair}
.cp-pad .cp-x{position:absolute;left:14px;right:14px;bottom:38px;border-bottom:1px solid #c9d3cd;pointer-events:none}
.cp-pad .cp-hint{position:absolute;left:0;right:0;top:44%;text-align:center;color:#9aa8a0;font-size:15px;pointer-events:none}
.cp-pad.inked .cp-hint{display:none}
.cp-row{display:flex;justify-content:space-between;align-items:center;margin-top:6px}
.cp-link{background:none;border:0;color:var(--g);font-weight:600;font-size:14px;cursor:pointer;padding:6px 0;font-family:inherit}
.cp-err{background:#fdecec;border:1px solid #f3c1c1;color:#8c1d1d;border-radius:10px;padding:10px 12px;margin-top:10px;font-size:14px}
.cp-hub{padding-bottom:6px}.cp-hub h2{margin:4px 0 2px}.cp-hub .cp-cd{font-size:13px;color:var(--mut);margin:0 0 6px}
.cp-row2{display:flex;align-items:center;gap:12px;padding:13px 2px;border-top:1px solid var(--ln);color:inherit;text-decoration:none;min-height:48px}
.cp-row2:first-of-type{border-top:0}.cp-row2 .ic{width:34px;height:34px;border-radius:10px;background:var(--gs);color:var(--g);display:flex;align-items:center;justify-content:center;font-weight:800;flex:none}
.cp-row2 .tx{flex:1;min-width:0}.cp-row2 .tx b{display:block;font-size:15px}.cp-row2 .tx small{display:block;color:var(--mut);font-size:12.5px;margin-top:1px}
.cp-row2 .go{color:var(--mut);font-size:20px;flex:none}.cp-row2 .st{font-size:11.5px;font-weight:700;border-radius:999px;padding:3px 9px;background:#f1f4f2;color:#46544b;flex:none}.cp-row2 .st.ok{background:var(--gs);color:var(--g)}.cp-row2 .st.due{background:#fff3df;color:#8a5a00}
.cp-ok{background:var(--gs);border:1px solid #b9dfc8;color:#0f4a25;border-radius:12px;padding:14px;margin:0 0 12px}
.cp-gi{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:-2px 0 14px 32px;font-size:14px;font-weight:600}.cp-gi input{width:92px;height:44px;font-size:18px;text-align:center;text-transform:uppercase;border:1.5px solid var(--g);border-radius:8px}.cp-gi .cp-btn{padding:8px 14px;min-height:44px;font-size:14px}
.cp-prog{font-size:13px;color:var(--mut);margin:0 0 8px}
.cp label.cp-agree{display:flex;flex-direction:row;gap:10px;align-items:flex-start;font-size:14px;margin:12px 0;cursor:pointer;color:var(--ink);font-weight:400}
.cp label.cp-agree span{flex:1}
.cp-agree input{width:22px;height:22px;flex:0 0 22px;margin:1px 0 0;accent-color:var(--g)}
.cp-rep{display:flex;align-items:center;gap:12px}
.cp-av{width:44px;height:44px;border-radius:50%;background:var(--gs);color:var(--g2);display:flex;align-items:center;justify-content:center;font-weight:800;flex:0 0 44px}
.cp-rep .cp-btn{padding:10px 14px;min-height:40px;font-size:14px}
.cp-foot{text-align:center;color:var(--mut);font-size:12px;margin:18px 0 0;line-height:1.7}
.cp-foot a{color:var(--g)}
.cp-sticky{position:fixed;left:0;right:0;bottom:0;z-index:30;background:#fff;border-top:1px solid var(--ln);box-shadow:0 -4px 16px rgba(0,0,0,.06);padding:10px 14px;padding-bottom:max(10px,env(safe-area-inset-bottom));display:flex;align-items:center;gap:12px;transition:transform .2s}
.cp-sticky.hide{transform:translateY(120%)}
.cp-sticky div{flex:1;min-width:0;line-height:1.2}.cp-sticky small{display:block;color:var(--mut);font-size:12px}.cp-sticky b{font-size:20px}
.cp-sticky .cp-btn{padding:12px 20px}
.cp-skel{height:14px;border-radius:7px;background:linear-gradient(90deg,#e8eeea,#f5f8f6,#e8eeea);background-size:200% 100%;animation:cpsk 1.2s infinite;margin:10px 0}
html.cp-txt .noprint{display:none!important}
@keyframes cpsk{to{background-position:-200% 0}}
@media(min-width:700px){.cp-wrap{padding-top:20px}.cp-price{font-size:46px}.cp-facts{grid-template-columns:repeat(4,1fr)}.cp-sticky{display:none}}
@media print{.cp-bar,.cp-sticky,.cp-act,.cp-more,.cp-steps,.noprint{display:none!important}.cp-clamp{max-height:none}.cp-clamp:after{display:none}.cp-hero{background:#fff!important;color:#000!important;border:1px solid #999}.cp-facts{background:#fff}.cp-route i{border-color:#000}.cp-card,.cp details.cp-sec{break-inside:auto;box-shadow:none}.cp-wrap{padding:0}}
/* ===== documents laid out like Smart Moving's signing page (Dec 23, 2026): paper sheet, header table, bordered tables ===== */
html.cp-on.smd-on,html.cp-on.smd-on body{background:#fff!important}
.cp-smd{font-family:Arial,Helvetica,sans-serif;color:#111;min-height:100vh;background:#fff}
.smd-in{max-width:1090px;margin:0 auto}
.smd-top{display:flex;align-items:center;justify-content:space-between;gap:12px;max-width:1090px;margin:0 auto;padding:6px 31px 6px 24px;min-height:60px;box-sizing:border-box}
.smd-call{display:flex;align-items:center;gap:14px;color:#111;text-decoration:none}
.smd-call svg{width:24px;height:24px;fill:#111}
.smd-call small{display:block;font-size:11px;color:#444}
.smd-call b{font-size:17px}
.smd-view{background:#7EDD7E;color:#0b2e13;text-decoration:none;padding:12px 11px;border-radius:3px;font-size:15px;line-height:22px;letter-spacing:.01em;text-transform:uppercase;white-space:nowrap}
.smd-hero{background:#7EDD7E;color:#062a09;padding:44px 0;min-height:300px;box-sizing:border-box;display:flex;align-items:center}
.smd-hero .smd-in{width:100%}
.smd-hero img{display:block;height:74px;width:auto;margin:0 0 12px}
.smd-est{font-size:15px}
.smd-pill{display:inline-block;background:#58b95c;color:#fff;border-radius:10px;font-size:11px;padding:2px 7px;margin-left:6px;vertical-align:middle}
.smd-hero h1{font-size:36px;font-weight:500;margin:2px 0 4px;line-height:1.2;color:#062a09;letter-spacing:.1px}
.smd-hero p{margin:0;font-size:16px;line-height:24px;font-weight:600}
.smd-bar{position:sticky;top:0;z-index:20;background:#212121;color:#fff}
.smd-bar .smd-in{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:9px 0;min-height:54px;box-sizing:border-box}
.cp .smd-bar label.cp-agree{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;text-decoration:underline;color:#fff;margin:0;cursor:pointer}
.cp .smd-bar label.cp-agree span{flex:0 1 auto}
.smd-bar input{width:20px;height:20px;flex:0 0 20px;margin:0;accent-color:#7EDD7E}
.smd-sp{flex:1}
.smd-done{font-size:15px;white-space:nowrap}
.smd-btn{appearance:none;border:1px solid #7EDD7E;background:#7EDD7E;color:#0b2e13;border-radius:4px;font-size:15px;line-height:1.2;padding:7px 0;width:115px;cursor:pointer;text-align:center;text-decoration:none;font-family:inherit}
.smd-btn.o{background:transparent;border-color:#fff;color:#fff;width:163px;margin-left:-4px}
.smd-wrap{max-width:1140px;margin:0 auto;padding:0 0 30px}
.smd-wrap .cp-ok{margin:14px 0}
.smd-paper{background:#fff;box-shadow:0 0 8px rgba(0,0,0,.14);padding:48px 48px 56px}
.smd-title{font-size:33px;font-weight:500;text-align:center;color:#062a09;margin:0 0 16px;line-height:42px;letter-spacing:.2px}
.cp-smd details.cp-sec{border:0;border-radius:0;box-shadow:none;margin:0;background:none}
.cp-smd details.cp-sec>summary{display:none}
.cp .smd-doc{font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.45;color:#000}
.cp details.cp-sec .cp-in.smd-doc{padding:0}
.cp .smd-doc h2{font-size:14px;font-weight:700;color:#0A3D0F;margin:10px 0 4px;line-height:1.3}
.cp .smd-doc p{margin:0 0 6px;font-size:12px;letter-spacing:.16px}
.cp .smd-doc ul{margin:4px 0 8px;padding-left:20px;font-size:12px}
.cp .smd-doc li{margin:3px 0}
.smd-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-top:1px solid #000;border-bottom:1px solid #777;padding:6px 8px}
.smd-head img{width:180px;height:auto}
.smd-co{text-align:right;line-height:1.45;padding-top:3px}
.cp .smd-doc .smd-co p{margin:0}
.cp .smd-doc .smd-co p:first-child{font-weight:700}
.smd-trow{display:flex;justify-content:space-between;align-items:center;gap:10px 24px;flex-wrap:wrap;padding:6px 8px;border-bottom:1px solid #777}
.cp .smd-doc .smd-trow h2{font-size:18px;margin:0}
.smd-meta{display:flex;gap:10px 44px;flex-wrap:wrap}
.smd-meta div{text-align:right;font-size:12px}
.smd-meta small{display:block;font-size:12px;color:#111}
.smd-parties{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;text-align:center;padding:14px 8px 8px;margin:8px 0 14px;border-top:2px solid #c2cfc3;border-bottom:1px solid #777;position:relative}
.smd-parties:after{content:"";position:absolute;left:0;right:0;bottom:-11px;border-top:2px solid #c2cfc3}
.smd-parties b{display:block;color:#0A3D0F;font-size:12px}
.smd-parties svg{width:17px;height:17px;vertical-align:-3px;margin-right:4px;stroke:#1e73be;fill:none;stroke-width:1.8}
.smd-parties span{display:block;font-size:12px}
/* the estimate page in the same look as the document pages */
/* ---- Smart Moving's page, measured on its signing page: 1140 px sheet, 48 px margins, Arial 12, #777 rules, light green double rules ---- */
@font-face{font-family:Figtree;src:url(figtree.woff2) format("woff2");font-weight:300 900;font-display:swap}
.cp-smd{font-family:Figtree,Arial,sans-serif}
.cp .smt{display:block;padding:0;border-right:0;font:10px/1.5 Figtree,Arial,sans-serif;color:#000;border-top:1px solid #000;text-align:left;overflow-wrap:break-word}
.cp details.cp-sec .cp-in.smt-in{padding:0!important}
.cp .smt header{padding:0;margin:0;background:none;display:block}
.cp .smt th{background:none;color:#000}
.smt table{border-collapse:collapse;width:100%;max-width:100%;margin:0;background:none;font-size:inherit}
.smt td,.smt th{text-transform:none;letter-spacing:normal;vertical-align:top;background-clip:padding-box}
.smt table.table>tbody>tr>td{border-bottom:1px solid #777}
.smt header{border-bottom:1px solid #b5b5b5}
.smt hr{opacity:.25;margin:8px 0!important}
.cp .smt p{font-size:12px;letter-spacing:.16px}
.cp .smt h1,.cp .smt h2,.cp .smt h3{letter-spacing:normal;text-transform:none}
.cp .smt li{margin:0}
.smt a{color:inherit}
.smt img{max-width:100%}
.smt header img{max-width:180px!important;max-height:96px!important;display:block}
.smt .fr-deletable:empty{display:none}
.smt .smpb{display:block;height:17px!important}
.cp .smt ul:not([style]){font-size:12px;margin:0 0 6px;padding-left:18px}
.smt-e .smt-2 p,.smt-e .smt-2 ul,.smt-e .smt-2 li{font-size:12px!important;line-height:1.45!important}
/* unsigned estimates on phones: the terms (with the not to exceed line) are never smaller than 12px; signed copies stay as signed */
@media(max-width:700px){.smt-u .smt-st>tbody>tr>td{font-size:12px}}
.smt .signature-wrapper,.smt .initials-wrapper{position:relative;max-width:300px}
.smt .signature-label,.smt .initial-label{color:#000!important;font-size:11px!important;line-height:1.5}
.smt .initial-label{font-size:12px!important}
.cp-con .cp-lab,.cp-con #g_name,.cp-con #g_name+p,.cp-con .cp-pad,.cp-con .cp-row{display:none!important}
#cp-finbar{position:fixed;left:0;right:0;bottom:0;z-index:60;display:flex;gap:14px;align-items:center;justify-content:center;background:#fff;border-top:3px solid #1d6b3a;box-shadow:0 -4px 18px rgba(0,0,0,.18);padding:10px 14px calc(10px + env(safe-area-inset-bottom));font-family:Figtree,Arial,sans-serif}#cp-finbar b{display:block;font-size:16px;color:#b54708}#cp-finbar small{display:block;font-size:13px;color:#333;line-height:1.3}#cp-finbar button{flex:none}
.smt-b{display:block;position:relative;height:70px;background:#f9f6f6;border-bottom:1px solid #b5b5b5;box-sizing:border-box;overflow:hidden}
.smt-b.req,.smt-b.cp-miss{border-bottom-color:#f16313}
.smt-b.cp-miss,.smt-f.cp-miss input{background:#fdeee6!important;border-color:#f16313!important}
.smt img[src="logo-black.svg"]{width:190px;height:auto}
.cp{text-rendering:geometricPrecision}
.smt-f input[type=checkbox]{width:15px;height:15px;margin:0 3px 0 0;vertical-align:-3px;accent-color:#0A3D0F}
.smt-b.on,.smt-b.req.on{border-bottom-color:#11b90b}
label.smt-b,.smt-b.main{cursor:pointer}
.smt-b.main:focus-visible,.smt-b:focus-within{outline:2px solid #7edd7e;outline-offset:1px}
.smt-b>input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
.smt-b .say{position:absolute;left:-9999px}
.smt-b em,.smt-b.main>span:not(.say){position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:4px;font:600 12px/1.25 Figtree,Arial,sans-serif;color:#8b8580}
.smt-b.main>span:not(.say){color:#c94f0a;font-size:13px}
.smt-b.on em,.smt-b.on>span:not(.say){display:none}
.smt-c em{color:#1d6b3a;font-weight:700}
/* on contracts the customer's boxes are light blue and the movers' boxes stay grey (Daniel, Dec 29, 2026) */
.smt-cc .smt-b.main,.smt-cc .smt-c,.smt-cc .smt-p,.smt-cc .smt-b[data-mbox="4"]{background:#e3eefc}.smt-cc .smt-b.main>span:not(.say){color:#1d4f91}.smt-2b{position:absolute;inset:0}.smt-p.on .was{position:absolute;inset:0}
.smt-o.on em{display:flex;align-items:flex-end;font-size:10px}
.smt-o.on:has(img) em{display:none}
.smt-b img{position:absolute;left:4px;bottom:3px;max-height:60px;max-width:calc(100% - 8px);mix-blend-mode:multiply}
.smt-b .tm{position:absolute;right:4px;bottom:1px;font:normal 9.5px Arial,sans-serif;color:#444}
/* index.html has its own .smt / .smt-i (the small stat tiles): undo those here */
.cp .smt-i{display:block;position:absolute;inset:0;width:auto;height:auto;background:none;border-radius:0;padding:0;margin:0}
.smt-b .smt-f input::placeholder{color:#8b8580;-webkit-text-fill-color:#8b8580}
.smt-i input{position:absolute;inset:0;width:100%;height:100%;border:0;background:none;text-align:center;text-transform:uppercase;font:italic 28px "Segoe Script","Brush Script MT","Lucida Handwriting",cursive;color:#111;padding:0;-webkit-text-fill-color:#111;opacity:1}
.smt-i input::placeholder{font:600 12px Figtree,Arial,sans-serif;text-transform:none;color:#8b8580;-webkit-text-fill-color:#8b8580}
.smt-f{font-weight:400}
.smt-f input[type=text]{border:1px solid #999;border-radius:2px;background:#fff;font:12px Arial,sans-serif;height:24px;width:90px;padding:2px 5px;color:#111;box-sizing:border-box;vertical-align:middle;-webkit-text-fill-color:#111;opacity:1}
.smt-f.w,.smt-f.w input[type=text]{display:block;width:100%}
.smt-f.w input[type=text]{height:34px}
.smt-b .smt-f input[type=text]{position:absolute;inset:0;width:100%;height:100%;border:0;background:none;font-size:14px;padding:0 10px}
.smt-f input[type=radio]{width:15px;height:15px;margin:0 2px 0 0;vertical-align:-3px;accent-color:#0A3D0F}
.smt-k{display:block;cursor:pointer}
.smt-k input{width:16px;height:16px;margin:0 4px 0 0;vertical-align:-3px;accent-color:#0A3D0F}
.smt-k.cp-miss{background:#fdeee6}
.smi{font-family:Figtree,Arial,sans-serif;color:#1c1c1c}
.smi-r{border:2px solid #c5c7c5}
.smi-r td{padding:12px;width:20%}
.smi-r td:first-child{width:40%}
.smi-r small{display:block;font-size:11px;font-weight:700;line-height:18px}
.smi-r b{display:block;font-size:14px;line-height:20px}
.smi .r{text-align:right}
.smi-t td.r{white-space:nowrap;padding-left:2px}
.smi-t{margin:0 0 32px!important;table-layout:fixed}
.cp .smi-t td,.cp .smi-t th{border:1px solid #b5b5b5!important;padding:8px;font-size:11px;line-height:16.5px;width:5%}
.smi-t th{font-size:10px;line-height:15px;font-weight:700;vertical-align:bottom;text-align:left}
.smi-t td:nth-child(5n+1),.smi-t th:nth-child(5n+1){width:30%}
@media screen and (max-width:700px){
.smd-paper{padding:18px 14px 30px!important}
.smt .smt-st,.smt .smt-st>tbody,.smt .smt-st>tbody>tr,.smt .smt-st>tbody>tr>td{display:block;width:100%!important;box-sizing:border-box;border-left-width:0}
.smt .smt-st.smt-2>tbody>tr>td{padding-left:0!important;padding-right:0!important;border-left:0!important}
.smt .smt-par>tbody>tr{display:grid;grid-template-columns:1fr 1fr}
.smt .smt-par>tbody>tr>td{width:auto!important;border-bottom:0!important}
.smt .smt-ch>tbody>tr>td:first-child{width:104px!important;padding-left:0!important}
.smt .smt-ch .smt-c{width:96px}
.smt .smt-w,.smt .smt-w>tbody,.smt .smt-w>tbody>tr{display:block}
.smt .smt-w>tbody>tr{display:flex;flex-wrap:wrap}
.smt .smt-w>tbody>tr>td{flex:1 1 40%}
.cp .smi-t,.cp .smi-t thead,.cp .smi-t tbody{display:block}
.cp .smi-t tr{display:grid;grid-template-columns:1fr 42px 42px 52px 58px}
.cp .smi-t td,.cp .smi-t th{width:auto!important;padding:6px 5px;border-top:0!important;border-left:0!important}
.cp .smi-t td:nth-child(5n+1),.cp .smi-t th:nth-child(5n+1){border-left:1px solid #b5b5b5!important}
.cp .smi-t th{display:flex;align-items:flex-end}
.cp .smi-t th:nth-child(n+6),.cp .smi-t td:nth-child(n+6):empty{display:none}
.smt .smt-hd>tbody>tr{display:flex;flex-wrap:wrap;border-bottom:1px solid #777}
.smt .smt-hd>tbody>tr>td{border-bottom:0!important;width:auto!important;flex:1 1 28%;text-align:left!important}
.smt .smt-hd>tbody>tr>td:first-child{flex:1 1 100%;padding-bottom:0!important}
.smt header img{max-width:140px!important}
.smi-r td{padding:8px 6px}.smi-r b{font-size:11.5px}.smi-r small{font-size:9px}
}
@media print{@page{margin:.35in}.cp .smi-t td,.cp .smi-t th{padding:5px 3px;font-size:9px;line-height:12px}.smd-paper{padding:0!important}.smd-title{font-size:26px;line-height:32px;margin:0 0 10px}.cp-smd:has(.smt) .smd-title,.cp-smd:has(.smt) .cp-ok{display:none}.smt{border-top-color:#000}.smt-b em,.smt-b.main>span:not(.say){display:none!important}.smt .smpb{height:0!important}.smt .signature-wrapper,.smt .initials-wrapper,.smt tr{break-inside:avoid}.smt-b,.smt td{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
html.smd-est,html.smd-est body{background:#f4f4f4!important}
html.smd-est .cp{font-family:Figtree,Arial,sans-serif;--ln:#d9d9d9;--bg:#f4f4f4}
html.smd-est .cp-bar{padding:12px 20px;border-bottom:1px solid #d9d9d9}
html.smd-est .cp-bar img{height:46px}
html.smd-est .cp-call{border-radius:3px;background:#7EDD7E;border-color:#7EDD7E;color:#0b2e13;text-transform:uppercase;font-size:13px;letter-spacing:.03em;padding:10px 16px}
html.smd-est .cp-wrap{max-width:960px;padding-top:14px}
html.smd-est .cp{overflow-x:clip}
html.smd-est .cp-card,html.smd-est .cp details.cp-sec{border-radius:2px;border:1px solid #d9d9d9;box-shadow:0 1px 3px rgba(0,0,0,.08)}
html.smd-est .cp-card h2,html.smd-est .cp details.cp-sec>summary{color:#0A3D0F}
html.smd-est .cp-hero{background:#7EDD7E;color:#0b2e13;border:0;border-radius:0;box-shadow:none;margin:0 calc(50% - 50vw) 14px;padding:30px max(16px,calc(50vw - 468px)) 26px}
html.smd-est .cp-hero .cp-price{font-weight:400;font-size:44px}
html.smd-est .cp-hero .cp-pill{background:#3fa34d;color:#fff}
html.smd-est .cp-hero .cp-pill.ok{background:#0b2e13;color:#fff}
html.smd-est .cp-facts{background:rgba(255,255,255,.45);border-radius:2px}
html.smd-est .cp-route i{border-color:#0b2e13}html.smd-est .cp-route i.e{background:#0b2e13}
html.smd-est .cp-hero .cp-btn.pri{background:#212121;color:#fff}
html.smd-est .cp-hero .cp-btn.ghost{color:#0b2e13;border-color:#0b2e13}
html.smd-est .cp-btn{border-radius:3px}
html.smd-est .cp-steps span{border-radius:2px}
/* the full estimate on the estimate page is the same white sheet as a document page */
html.smd-est #pterms .cp-sec:has(.smt){width:min(1140px,100vw - 24px);margin:0 0 14px;position:relative;left:50%;transform:translateX(-50%);border:0;box-shadow:0 0 10px rgba(0,0,0,.1);padding:0;box-sizing:border-box}
html.smd-est #pterms .cp-sec:has(.smt)>summary{font-size:33px;font-weight:500;line-height:42px;color:#062a09;justify-content:center;text-align:center;padding:48px 48px 16px;position:relative}
html.smd-est #pterms .cp-sec:has(.smt)>summary:after{position:absolute;right:52px;top:60px}
html.smd-est #pterms .cp-sec:has(.smt)>summary small,html.smd-est #pterms .cp-sec:has(.smt)>summary .cp-need{display:none}
html.smd-est #pterms .cp-sec .smt-in{padding:0 48px 48px!important}
@media(max-width:700px){html.smd-est #pterms .cp-sec:has(.smt)>summary{font-size:21px;line-height:28px;padding:16px 34px 16px 14px;justify-content:flex-start;text-align:left}html.smd-est #pterms .cp-sec:has(.smt)>summary:after{right:18px;top:22px}html.smd-est #pterms .cp-sec .smt-in{padding:0 14px 24px!important}}
html.smd-est .cp-steps span.done{background:#212121;border-color:#212121}
@media print{html.smd-est .cp-hero{margin:0 0 12px;padding:16px}}
.smd-hero p.smd-rt{font-size:13.5px;margin-top:8px;font-weight:400;line-height:1.4}
.cp .smd-doc h2.smd-tc{text-align:center;font-size:18px;border-bottom:2px solid #c4c4c4;padding-bottom:10px;margin:28px 0 10px}
.cp .smd-doc p.smd-tcp{font-size:11px;line-height:1.4;text-align:justify}
.cp .smd-doc table{width:100%;border-collapse:collapse;margin:8px 0;font-size:12px;background:#fff}
.cp .smd-doc th,.cp .smd-doc td{border:1px solid #b9b9b9;padding:9px 8px;text-align:left;vertical-align:top;font-size:12px;color:#111;background:#fff;text-transform:none;letter-spacing:0;font-family:inherit}
.cp .smd-doc th{text-align:center;font-weight:700}
.cp .smd-doc td.r{text-align:right}
.cp .smd-doc .mut{color:#111}
.cp .smd-doc label.chk.need,.cp .smd-doc label.chk.fill{background:none;border:0;border-bottom:1px solid #666;border-radius:0;padding:12px 8px;margin:0;font-size:13px;align-items:flex-start;box-shadow:none}
.cp .smd-doc label.chk.need.cp-miss{background:#fdecec}
.cp .smd-doc .chk.need input.initbox{width:150px!important;flex:0 0 150px;height:52px;background:#f6f5f3;border:0;border-bottom:1px solid #666;border-radius:0;font-size:18px;text-align:center}
.cp .smd-doc .cp-gi{margin:0;padding:8px 8px 12px 40px;border-bottom:1px solid #666;font-size:13px}
.cp .smd-doc .cp-gi input{background:#f6f5f3;border:0;border-bottom:1px solid #666;border-radius:0;width:150px;height:46px}
.cp .smd-doc .cp-gi .cp-btn{border-radius:3px}
.smd-paper #cp-sign{border:1px solid #d5d5d5;border-radius:0;box-shadow:none;margin:26px 0 0;padding:14px 16px 20px;font-size:13px}
.smd-paper #cp-sign h2{font-size:15px;font-weight:700;color:#0A3D0F;margin:0 0 8px}
.cp .smd-paper label.cp-lab{font-size:13px;margin:12px 0 4px}
.cp .smd-paper input.cp-inp{max-width:520px;border-radius:0;border:0;border-bottom:1px solid #666;background:#f6f5f3;font-size:16px;padding:10px}
.smd-paper .cp-pad{max-width:520px;background:#f6f5f3;border:0;border-bottom:1px solid #666;border-radius:0}
.smd-paper .cp-pad .cp-x{display:none}
.smd-paper .cp-row{max-width:520px}
.smd-paper #g_sign{display:block;width:auto;min-width:210px;margin:24px auto 0;background:#7EDD7E;color:#0b2e13;border-radius:3px;font-weight:500}
.cp-smd .cp-foot{margin-top:26px}
@media screen and (max-width:700px){.smd-hero{padding:26px 16px 30px}.smd-hero h1{font-size:25px}.smd-hero p{font-size:14px}.smd-hero img{height:46px}.smd-paper{padding:16px 12px 34px;box-shadow:none}.smd-title{font-size:22px;line-height:28px;margin:8px 0 12px}
 .smd-top{padding:6px 12px}.smd-view{font-size:12px;padding:10px 8px}.smd-call b{font-size:15px}.smd-bar .smd-in{padding:8px 12px;gap:8px}.smd-btn{width:84px;font-size:14px}.smd-btn.o{width:104px}.smd-done{font-size:13px}
 .smd-head img{height:44px}.cp .smd-doc .smd-trow h2{font-size:16px}.smd-meta{gap:8px 22px}.smd-meta div{text-align:left}.smd-parties{grid-template-columns:1fr 1fr}
 .cp .smd-doc th,.cp .smd-doc td{padding:7px 5px;font-size:11.5px}.cp .smd-doc .chk.need input.initbox{width:96px!important;flex-basis:96px}.cp .smd-doc .cp-gi{padding-left:8px}}
@media print{.smd-top,.smd-bar,.smd-hero{display:none!important}.smd-paper{box-shadow:none;padding:0}.smd-wrap{max-width:none}}
`;
function css(){if(document.getElementById("cp-css"))return;const s=document.createElement("style");s.id="cp-css";s.textContent=CSS;document.head.appendChild(s);document.documentElement.classList.add("cp-on");
 let m=document.querySelector('meta[name=viewport]');if(m)m.setAttribute("content","width=device-width, initial-scale=1, viewport-fit=cover");
 let t=document.querySelector('meta[name=theme-color]');if(!t){t=document.createElement("meta");t.name="theme-color";document.head.appendChild(t)}t.content="#ffffff";
 document.documentElement.setAttribute("data-ui","light")}

/* Settings notes are rich text from Smart Moving's editor: keep structure, drop styles and anything active */
const OKT=new Set(["P","DIV","BR","UL","OL","LI","STRONG","B","EM","I","U","H1","H2","H3","H4","A","IMG","TABLE","TBODY","THEAD","TR","TD","TH","HR","SPAN","FONT","SMALL"]);
function clean(html){
 if(!html||!String(html).trim())return "";
 let doc;try{doc=new DOMParser().parseFromString("<div>"+html+"</div>","text/html")}catch(_){return esc(String(html).replace(/<[^>]+>/g," "))}
 const walk=n=>{[...n.childNodes].forEach(c=>{
  if(c.nodeType===3)return; if(c.nodeType!==1){c.remove();return}
  if(!OKT.has(c.tagName)){if(/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|FORM|INPUT|BUTTON|SELECT|TEXTAREA|SVG|MATH|LINK|META)$/.test(c.tagName)){c.remove();return}walk(c);c.replaceWith(...c.childNodes);return}
  const href=c.getAttribute("href"),src=c.getAttribute("src");[...c.attributes].forEach(a=>c.removeAttribute(a.name));
  if(c.tagName==="A"){if(href&&/^(https:|tel:|mailto:)/i.test(href)){c.setAttribute("href",href);c.setAttribute("target","_blank");c.setAttribute("rel","noopener")}}
  if(c.tagName==="IMG"){if(src&&/^https:/i.test(src)){c.setAttribute("src",src);c.setAttribute("alt","");c.setAttribute("loading","lazy")}else{c.remove();return}}
  if(c.tagName==="SPAN"||c.tagName==="FONT"){walk(c);c.replaceWith(...c.childNodes);return}
  walk(c)})};
 const root=doc.body.firstElementChild;walk(root);
 /* drop empty paragraphs left by the editor */
 [...root.querySelectorAll("p,div")].forEach(p=>{if(!p.textContent.replace(/ /g," ").trim()&&!p.querySelector("img"))p.remove()});
 return root.innerHTML}

const first=n=>String(n||"").trim().split(/\s+/)[0]||"";
const telOf=p=>String(p||"").replace(/[^0-9+]/g,"");
const shortAddr=(d,p)=>{const a=d[p+"_address"]||"",c=d[p+"_city"]||"",z=d[p+"_zip"]||"";return [a,c&&a.indexOf(c)<0?c:"",z&&a.indexOf(z)<0?z:""].filter(Boolean).join(", ")||"To be confirmed"};

/* Daniel, Dec 14: the price intro, what is included / not included and the extra services always show in full, nothing behind "Read more" */
function clampify(box){return;$$(".cp-clampme",box).forEach(el=>{if(el.scrollHeight<=380)return;el.classList.add("cp-clamp");const b=document.createElement("button");b.type="button";b.className="cp-more noprint";b.textContent="Read more";
 b.onclick=()=>{const on=el.classList.toggle("cp-clamp");b.textContent=on?"Read more":"Show less";if(on)el.scrollIntoView({block:"nearest"})};el.after(b)})}

function invHtml(d){const rooms=((d.estimate||{}).rooms||[]).map(r=>({name:r.name,items:(r.items||[]).filter(i=>num(i.q)>0)})).filter(r=>r.items.length);
 if(!rooms.length)return {n:0,html:""};let n=0;
 const html=rooms.map(r=>`<div class="cp-inv-room">${esc(r.name)}</div>${r.items.map(i=>{n+=num(i.q);return `<div class="cp-inv-row"><span>${esc(i.n)}${i.up?' <span class="cp-sm">(stairs)</span>':""}</span><b>${esc(i.q)}</b></div>`}).join("")}`).join("");
 return {n,html}}

/* Smart Moving document layout: the company lines become the header, "Date | Type | Number" the title row,
   "Shipper / Origin / Stops / Destination" the row of parties. Nodes are moved, never dropped, so the signed copy keeps every word. */
const SMD_ICO={p:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>',h:'<svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></svg>'};
const SMD_META=/^(date|type|number|move date|job|estimate|created)$/i, SMD_PARTY=["shipper","customer","origin","pickup","stops","destination","delivery"];
function smdDoc(el,gen){
 el.classList.add("smd-doc");
 const mk=(t,c,h)=>{const n=document.createElement(t);if(c)n.className=c;if(h!=null)n.innerHTML=h;return n};
 const kids=[...el.children],hi=kids.findIndex(k=>k.tagName==="H2");
 const lead=hi>0&&kids.slice(0,hi).every(k=>k.tagName==="P")?kids.slice(0,hi):[];
 const head=mk("div","smd-head",`<img src="logo-black.svg" alt=""><div class="smd-co"></div>`),co=head.lastChild;
 if(lead.length){el.insertBefore(head,kids[0]);
  const f=lead[0],fp=f.innerHTML.split(/\s*\|\s*/);if(fp.length>1){co.appendChild(mk("p","",fp[0]));f.innerHTML=fp.slice(1).join(" | ")}
  lead.forEach(p=>co.appendChild(p))}
 else if(gen&&gen.co&&gen.co.length){el.insertBefore(head,el.firstChild);gen.co.forEach(t=>co.appendChild(mk("p","",esc(t))))}
 const trow=mk("div","smd-trow"),meta=mk("div","smd-meta"),parties=[];
 const addMeta=(l,v)=>meta.appendChild(mk("div","",`<small>${l}</small><b>${v}</b>`)), addParty=(l,v)=>parties.push([l,v]);
 if(lead.length&&hi>=0){const h2=kids[hi];el.insertBefore(trow,h2);trow.appendChild(h2);trow.appendChild(meta);
  let n=trow.nextElementSibling,c=0;
  while(n&&n.tagName==="P"&&c++<6){const parts=n.innerHTML.split(/\s*\|\s*/).map(x=>{const m=/^([A-Za-z][A-Za-z ]{1,16}):\s*(.+)$/.exec(x),j=/^Job #\s*(.+)$/.exec(x);return j?["Number",j[1]]:m?[m[1],m[2]]:null});
   if(parts.some(x=>!x||!(SMD_META.test(x[0])||SMD_PARTY.includes(x[0].toLowerCase()))))break;
   parts.forEach(x=>SMD_META.test(x[0])?addMeta(x[0],x[1]):addParty(x[0],x[1]));const nx=n.nextElementSibling;n.remove();n=nx}}
 else if(gen){el.insertBefore(trow,head.parentNode===el?head.nextSibling:el.firstChild);trow.appendChild(mk("h2","",esc(gen.title||"")));trow.appendChild(meta);
  (gen.meta||[]).forEach(x=>x[1]&&addMeta(esc(x[0]),esc(x[1])));(gen.parties||[]).forEach(x=>x[1]&&addParty(x[0],esc(x[1])))}
 if(parties.length&&trow.parentNode===el){parties.sort((a,b)=>SMD_PARTY.indexOf(a[0].toLowerCase())-SMD_PARTY.indexOf(b[0].toLowerCase()));
  const g=mk("div","smd-parties",parties.map(x=>`<div><b>${/shipper|customer/i.test(x[0])?SMD_ICO.p:SMD_ICO.h}${x[0]}</b><span>${x[1]}</span></div>`).join(""));trow.after(g)}
 /* "a | b | c" lines in a row become a table, the first line is its header */
 {let run=[];const flush=()=>{if(run.length>=3){const rows=run.map(p=>p.innerHTML.split(/\s*\|\s*/)),n=Math.max(...rows.map(r=>r.length));
    if(rows[0].length===n){const t=mk("table","",`<thead><tr>${rows[0].map(c=>`<th style="text-align:left;background:#eef3ee">${c}</th>`).join("")}</tr></thead><tbody>${rows.slice(1).map(r=>`<tr>${r.map((c,i)=>`<td${i===r.length-1&&r.length<n?` colspan="${n-r.length+1}"`:""}>${c}</td>`).join("")}</tr>`).join("")}</tbody>`);run[0].before(t);run.forEach(p=>p.remove())}}run=[]};
  [...el.children].forEach(k=>{if(k.tagName==="P"&&/\S\s*\|\s*\S/.test(k.textContent)&&!k.querySelector("input,table"))run.push(k);else flush()});flush()}
 /* the key terms read as a list, and the legal terms as fine print under a centered heading */
 [...el.querySelectorAll("h2")].forEach(h=>{const t=h.textContent.trim();
  if(/^Important Terms/i.test(t)){const ps=[];let n=h.nextElementSibling;while(n&&n.tagName==="P"){ps.push(n);n=n.nextElementSibling}
   if(ps.length>1){const ul=mk("ul");ps[0].before(ul);ps.forEach(p=>{const li=mk("li");while(p.firstChild)li.appendChild(p.firstChild);ul.appendChild(li);p.remove()})}}
  if(/^Terms and Conditions$/i.test(t)){h.classList.add("smd-tc");let n=h.nextElementSibling;while(n&&n.tagName!=="H2"){if(n.tagName==="P")n.classList.add("smd-tcp");n=n.nextElementSibling}}});
}

/* ============ Smart Moving's own page as the document (Dec 24, 2026) ============
   window.__cpTpl[doc id] = {id, body, used} from crm_portal_tpl: the same template the office PDF is drawn from. smdoc.js fills it with the job's
   data; here its signature boxes, initials boxes and blanks become the fields the signing code already knows (.optbox, .choicebox, .ginit, .initbox,
   .fillbox, .needbox), in the same order as in the CRM's text of the document, so a signed copy reads the same everywhere. The change order has 26 blanks, the crew lead's name
   is number 25 (just before the date).
   Returns null when a page can't be built: then the CRM's own text is shown (smdDoc). */
const TPL_OK=/^(binding|nonbinding)-(contract|change-order|estimate)$|^change-order$|^release-of-liability(-form)?$|^(local|ld)-(estimate|contract)$|^(shared|storage)-contract$|^(change-order-form|full-final-compensation|box-delivery|phone-estimate-waiver|inventory-sheet|delivery-acceptance)$/;
/* the smaller forms: how many signature boxes, initials, blanks, check boxes and required check boxes Smart Moving's page has */
const TPL_FORM={"storage-contract":[6,4,12,0,0],"change-order-form":[1,0,4,7,1],"box-delivery":[1,0,11,5,0],"inventory-sheet":[1,0,3,0,0],"full-final-compensation":[1,0,0,0,0],"phone-estimate-waiver":[0,1,0,0,0],"delivery-acceptance":[1,0,0,0,0]};
const tplHas=id=>TPL_OK.test(id||"")&&(window.__cpTpl||{})[id]&&window.smDocSheet;
function tplDoc(x,d,o,S,ctx,st){
 const T=tplHas(x.id)&&window.__cpTpl[x.id];if(!T||!T.body)return null;
 const key=x.id,sto=key==="storage-contract",con=/contract$/.test(key)&&!sto,co=/change-order$/.test(key),rel=/^release-of-liability/.test(key),est=/estimate$/.test(key),form=TPL_FORM[key],shr=key==="shared-contract"?1:0,
  /* since Dec 29, 2026 a contract has four signature boxes: pickup customer and mover, delivery customer and mover. They keep their numbers 0, 1, 4 and 5; contracts signed before have 2 and 3 too (customer will not be present) */
  c4=con&&(T.body.match(/class="signature fr/g)||[]).length===4;
 if(key==="local-estimate"&&!ctx.__hourly)return null;
 const {live,done,ans={},sig,at}=st,arr=v=>Array.isArray(v)?v:[],n={boxes:0,groups:0,opts:0,inits:0,fills:0,sig:0,ini:0};
 const mark=`<img src="${esc(sig||"")}" alt="Signature">`,time=done&&at&&window.smDocStamp?`<i class="tm" data-skip="1">${esc(window.smDocStamp(at,true))}</i>`:"";
 const main=()=>done?`<div class="smt-b on">${String(sig||"").length>300?mark:""}${time}</div>`:live?`<div class="smt-b req main" role="button" tabindex="0" data-tplsign><span class="say" data-tplsaid></span><span data-skip="1">Customer signature: tap to sign</span></div>`:`<div class="smt-b"></div>`;
 const optb=(k,say,hint)=>{const on=done&&arr(ans.opts)[k]===true;n.opts++;return `<label class="smt-b smt-o${on?" on":""}"><input type="checkbox" class="optbox" ${done?(on?"checked ":"")+"disabled":live?"":"disabled"}><span class="say">${say}</span>${live?`<em data-skip="1">${hint}</em>`:""}${on&&String(sig||"").length>300?mark+time:""}</label>`};
 const boxf=(kind,i,label)=>{
  if(kind==="signature"){n.sig++;if(c4&&i>1)i+=2;
   if(rel)return optb(i,"Section "+(i+1)+" applies to my move and I agree to it.","Click to sign this section");
   /* "will not be present": the customer's own signature in this box (box 2), which also ticks the choice kept in the answers. Copies signed before this keep the main signature here. */
   if(con&&i===2){const on=done&&arr(ans.opts)[0]===true;n.opts++;return `<div class="smt-b smt-p${on?" on":""}"><input type="checkbox" class="optbox" hidden ${done?(on?"checked ":"")+"disabled":live?"":"disabled"}><span class="say">I will not be at the destination. I pre-authorize and accept the delivery.</span>${on&&String(sig||"").length>300?`<div class="was">${mark+time}</div>`:""}<div class="smt-2b" data-mbox="2"></div></div>`}
   if(i===0||sto&&(i===1||i===3||i===4))return main();
   if(co&&i===1){n.fills++;const k=24;return `<div class="smt-b"><b class="smt-f"><input type="text" class="fillbox" maxlength="80" placeholder="${done?"":"Crew lead name"}" value="${esc(done?arr(ans.fills)[k]||"":"")}" ${live?"":"disabled"}></b></div>`}
   return con&&(i===1||i>=3)?`<div class="smt-b" data-mbox="${i}"></div>`:`<div class="smt-b"></div>`}
  n.ini++;
  if(sto||con&&i>=shr){const c=i-shr,g=sto||c<2?0:1,v=sto||c<2?c:c-2,on=done&&arr(ans.groups)[g]===v;
   return `<label class="smt-b smt-c${on?" on":""}"><input type="radio" class="choicebox" name="t_g${g}" value="${v}" ${done?(on?"checked ":"")+"disabled":live?"":"disabled"}><span class="say"></span>${on?`<b class="smt-i"><input type="text" class="ginit" value="${esc(arr(ans.ginits)[g]||"✓")}" disabled></b>${time}`:live?`<em data-skip="1">Tap here to initial</em>`:""}</label>`}
  const k=n.inits++;if(est&&/valuation/i.test(label||""))n.vi=1;return `<div class="smt-b req"><b class="smt-i"><input type="text" class="initbox" maxlength="5" placeholder="${live?"Initials":""}" value="${esc(done?arr(ans.inits)[k]||"✓":"")}" ${live?"":"disabled"}></b></div>`};
 const field=(kind,i,k,req)=>{
  if(kind==="must"){n.boxes++;return `<b class="smt-f"><input type="checkbox" class="needbox" ${done?"checked disabled":live?"":"disabled"}></b>`}
  if(kind==="check"){n.opts++;return `<b class="smt-f"><input type="checkbox" class="optbox" ${done?(arr(ans.opts)[i]===true?"checked ":"")+"disabled":live?"":"disabled"}></b>`}
  if(kind==="choice"){const on=done&&arr(ans.groups)[i]===k;return `<b class="smt-f"><input type="radio" class="choicebox" name="t_g${i}" value="${k}" ${done?(on?"checked ":"")+"disabled":live?"":"disabled"}></b>`}
  n.fills++;const q=i;return `<b class="smt-f${kind==="area"?" w":""}"><input type="text" class="fillbox"${req&&live?' data-req="1"':""} maxlength="${kind==="area"?200:80}" value="${esc(done?arr(ans.fills)[q]||"":"")}" ${live?"":"disabled"}></b>`};
 const E=d.estimate||{},over={};
 ["CustomField01","CustomField02"].forEach(k=>{if(ctx[k]!=null&&typeof ctx[k]!=="object")over[k]=esc(ctx[k])});
 over.CompanyLogo='<img src="logo-black.svg" alt="">';
 if(!ctx.__hourly&&ctx.ExtraServicesList)over.ExtraServicesList=ctx.ExtraServicesList.html;
 let R=null;try{R=window.smDocSheet({key,body:T.body,text:x.body,saved:T.edited===true,opp:{...o,signed_total:o.last_signed_total},set:S,est:E,calc:E.calc||{lines:[],total:d.total},valuation:d.valuation,paid:T.paid,over,tf:key==="ld-estimate"&&!!ctx.__tf,hourly:key==="local-estimate",nb:/^nonbinding-/.test(key)||(est&&!/^(ld|local)-/.test(key)&&ctx.__nb),box:boxf,field:co||form?field:null})}catch(e){console.warn("template page",e)}
 if(!R||!R.html)return null;
 /* ☑ lines are boxes the customer ticks: already ticked on the estimate, to be ticked on the change order */
 let h=R.html.replace(/<p style="([^"]*)"><span[^>]*>☑<\/span>([\s\S]*?)<\/p>/g,(m,s,t)=>{n.boxes++;return `<label class="smt-k" style="${s}"><input type="checkbox" class="needbox" ${done?"checked disabled":(co?"":"checked ")+(live?"":"disabled")}> <span>${t}</span></label>`});
 if(form&&(n.sig!==form[0]||n.ini!==form[1]||n.fills!==form[2]||n.opts!==form[3]||n.boxes!==form[4])||con&&(n.sig!==(c4?4:6)||n.ini!==5+shr)||rel&&n.sig!==3||co&&(n.sig!==2||n.ini!==1||n.fills!==26)||est&&n.sig!==1)return null; /* the template was changed in a way these fields don't fit */
 n.groups=con||co?2:sto?1:0;
 return {html:`<div class="smt${con?" smt-cc":""}${est?" smt-e"+(st.done?"":" smt-u"):""}">${h}</div>`,boxes:n.boxes,groups:n.groups,opts:n.opts,inits:n.inits,vi:n.vi===1,tpl:1,free:!!form,title:shr||key==="delivery-acceptance"?x.title:key==="local-estimate"?"":/^nonbinding-/.test(key)||est&&!/^ld-/.test(key)&&ctx.__nb?nbText(T.title):T.title}}
/* after it is on the page: tables that only place text side by side stack on a phone; the drawn signature shows in the box; one click initials a choice */
function tplInit(box,ini){
 $$(".smt table",box).forEach(t=>{if(t.classList.contains("smi-r")||t.classList.contains("smi-t")||t.closest(".smi"))return;const c=$$("td",t).filter(x=>x.closest("table")===t);if(!c.length)return;
  if(c.length===2&&c.every(x=>x.querySelector("p,ul")))t.classList.add("smt-2");
  if(c.length>3&&/font-size: ?18px/.test(c[0].outerHTML)&&!t.closest("header"))t.classList.add("smt-hd");
  if(c.length===4&&c.every(x=>x.querySelector("img")))t.classList.add("smt-par");
  else if($(".smt-b.main,.smt-o",t)||c.some(x=>x.querySelector("table,ul"))&&!c.some(x=>x.querySelector(".smt-c")))t.classList.add("smt-st");
  else if($(".smt-c",t))t.classList.add("smt-ch");else if($(".fillbox",t))t.classList.add("smt-w")});
 $$(".smt .smt-c .choicebox:not([disabled])",box).forEach(r=>r.addEventListener("change",()=>{
  $$(".smt .choicebox",box).filter(b=>b.name===r.name).forEach(b=>{const l=b.closest(".smt-b"),o=$(".smt-i",l);l.classList.toggle("on",b.checked);if(o&&!b.checked)o.remove();
   if(b.checked&&!o){const w=document.createElement("b");w.className="smt-i";w.innerHTML=`<input type="text" class="ginit" maxlength="5" autocapitalize="characters" autocomplete="off" aria-label="Your initials">`;const i=w.firstChild;i.value=ini;i.dataset.at=new Date().toISOString();i.addEventListener("input",()=>{i.dataset.at=new Date().toISOString()});l.appendChild(w)}})}));
 $$(".smt .optbox:not([disabled])",box).forEach(b=>b.addEventListener("change",()=>{const l=b.closest(".smt-b");if(l)l.classList.toggle("on",b.checked);tplMirror(box)}))}
function tplMirror(box,url){if(url!==undefined)box.__sig=url;const u=box.__sig;
 $$(".smt .smt-b.main,.smt .smt-o",box).forEach(b=>{const x=$(".smt-m",b);if(x)x.remove();const o=$(".optbox",b),on=!!u&&(!o||o.checked);if(!o){b.classList.toggle("on",on);const s=$("[data-tplsaid]",b);if(s)s.textContent=on?"[Signed by the customer with the signature drawn below]":""}
  if(on)b.insertAdjacentHTML("beforeend",`<img class="smt-m" data-skip="1" alt="" src="${u}">`)})}

function render(box,d,opt,T){
 opt=opt||{};T=T||{};
 const S=applySettings({company:d.company,portal:d.portal,tariff:d.tariff,docs:d.docs,services:d.services,valuation:d.valuation},JSON.parse(JSON.stringify(DEF)));
 const jd=opt.doc||null, sg=jd?docSig(d,jd):null, C=S.company, PT=S.portal, o=jd?{...d,est_total:d.est_total??d.total}:{...d,est_total:d.total}, ctx=Object.assign(docContext(o,S,""),{OriginFormatted:fmtStop(o,"origin",true),DestinationFormatted:fmtStop(o,"dest",true)}), signed=jd?!!sg:!!d.signed_at;
 /* Dec 26, 2026 (Daniel): truck fee jobs show the truck fee and the hourly rate, never one total (truckFee in index.html). Signed copies stay as signed */
 const TF=jd?null:truckFeeShown(o,(d.estimate||{}).calc,d);if(TF){ctx.__tf=TF;ctx.EstimatedChargesTableNarrow=ctx.EstimatedChargesTableWide=ctx.AllChargesTableNarrow=ctx.AllChargesTableWide=TF.table}
 const tfRate=TF?(TF.rate?money(TF.rate)+"/hr":"By the hour"):"",tfLines=()=>TF.trucks.concat(TF.rest).map((l,i)=>`<div class="cp-ch"><div>${esc(l.label)}${l.detail?`<small>${esc(l.detail)}</small>`:""}</div><b>${money(num(l.amount)-num(l.disc))}</b></div>${i===TF.trucks.length-1?`<div class="cp-ch"><div>Loading and unloading<small>${esc([TF.men?TF.men+" movers":"",TF.incT].filter(Boolean).join(". "))}</small></div><b>${tfRate}</b></div>`:""}`).join("")+(TF.disc?`<div class="cp-ch"><div>Discount</div><b>-${money(TF.disc)}</b></div>`:"");
 /* contracts: every protection option is a choice the customer makes and initials. The printed "Initial / Customer Initial" lines of the
    hourly contract become choices, and no initials are pre-printed. Older signed copies stay as they were signed. */
 const isCon=!!jd&&/contract$/.test(jd.id||"")&&jd.id!=="storage-contract";
 const docs=jd?[sg&&sg.doc&&sg.doc.body?{...jd,title:sg.doc_title||jd.title,body:isCon&&Array.isArray((sg.answers||{}).ginits)?conBody(sg.doc.body):sg.doc.body}:isCon&&!sg?{...jd,body:conBody(jd.body)}:jd]:(S.docs||[]).filter(x=>x&&x.active!==false&&x.body&&x.stage!=="job").map(x=>ctx.__hourly&&typeof DOC_HOURLY!=="undefined"&&(x.id==="binding-estimate"||/binding estimate/i.test(x.title||""))?{...x,id:"hourly-estimate",title:"Hourly Estimate",body:DOC_HOURLY}:ctx.__nb&&x.id==="binding-estimate"?{...x,title:"Non-Binding Estimate",body:nbText(x.body)}:x), note=jd?"":((d.estimate||{}).notes||{}).customer;
 const who=jd?(sg||{}):{signed_name:d.signed_name,signed_at:d.signed_at,signature:d.signature};
 const secs=x=>String(x.body||"").split(/\n(?=# )/), isVal=t=>/^# Valuation/.test(t);
 const htmlDoc=jd&&/^\s*<(h\d|p|div)\b/i.test(jd.body||"");
 const tplFor=(x,i)=>{if(htmlDoc||opt.inPerson)return null;const t=(window.__cpTpl||{})[x.id==="hourly-estimate"?"local-estimate":x.id]||{};
  /* signed copies: the page as it was signed, never a different layout */
  const was=jd?signed&&String((sg.answers||{}).tpl||"")==="1":signed&&t.used===true;if(signed&&!was)return null;
  const src=jd?{...x,body:signed?(sg.doc||{}).body:jd.body}:x.id==="hourly-estimate"?{...x,id:"local-estimate"}:ctx.__nb&&x.id==="binding-estimate"?{...x,id:"nonbinding-estimate"}:x;
  return tplDoc(src,d,o,S,ctx,{live:!signed&&!opt.viewOnly,done:signed,ans:jd?(sg||{}).answers||{}:{},sig:who.signature,at:who.signed_at})};
 const parts=docs.map((x,i)=>tplFor(x,i)||(htmlDoc?{html:String(x.body).replace(/<script[\s\S]*?<\/script>/gi,"").replace(/ on\w+="[^"]*"/gi,""),boxes:0,groups:0,inits:0}:renderDoc(jd?x.body:secs(x).filter(t=>!isVal(t)).join("\n"),ctx,"d"+i,signed?(jd?{...(sg.answers||{})}:true):false)));
 const isTpl=parts.some(x=>x&&x.tpl);
 const topParts=jd?[]:docs.map((x,i)=>renderDoc(secs(x).filter(isVal).join("\n"),ctx,"v"+i,signed?true:false)).filter(t=>t.html);
 const onlyOpt=jd&&parts[0].opts>0&&!parts[0].boxes&&!parts[0].groups&&!parts[0].free;
 const c=(d.estimate||{}).calc||{lines:[],total:d.total}, hourly=!!T.hourly||((d.estimate||{}).method==="hourly");
 const booked=d.status==="booked", hideDates=T.hide_dates&&!booked&&!signed;
 /* Settings, Customer Portal: what a customer sees. Only a type saved with the switches (T.show) hides something; a signed estimate stays as it was signed. */
 const shows=k=>!(T.show&&T.show[k]===false),shw=k=>signed||shows(k),noDep=T.deposits===false&&!d.paid;
 const dep=noDep?0:num(c.deposit)||num(d.deposit), total=d.total, fn=first(d.customer_name);
 const reserved=!jd&&signed&&d.paid, canReserve=!jd&&signed&&!noDep&&d.can_reserve&&!d.paid&&((opt.reserveEmbed&&d.stripe_pk)||opt.reserve);
 const phone=C.phone||"", tel=telOf(phone), inv=invHtml(d);
 const needCount=parts.reduce((a,p)=>a+p.boxes+p.groups+(p.inits||0),0)+topParts.reduce((a,p)=>a+p.boxes+p.groups,0);
 const status=jd?(signed?'<span class="cp-pill ok">Signed</span>':""):reserved?'<span class="cp-pill ok">Reserved</span>':signed?'<span class="cp-pill ok">Signed</span>':'<span class="cp-pill">Ready to sign</span>';
 const isLDp=/inter|intra|long/i.test(d.move_type||"");const showRange=!jd&&!signed&&((d.estimate||{}).pricing_display||T.pricing_display)==="PriceRange"&&Array.isArray(c.range)&&num(c.range[1])>0;const HL=!!ctx.__hourly,NB=!!ctx.__nb;const priceLabel=HL?"Hourly rate":TF?"Truck fee":NB?"Estimated price (non-binding)":hourly?"Estimated total (non-binding)":isLDp?"Your long-distance moving price":"Your guaranteed price";

 const bar=`<div class="cp-bar noprint"><img src="logo-black.svg" alt="${esc(C.name)}"><div class="cp-co">${esc(C.name)}<small>${jd?esc(jd.title):"Estimate #"+esc(d.quote_number)}</small></div>${tel?`<a class="cp-call" href="tel:${esc(tel)}">Call us</a>`:""}</div>`;

 /* access details the price is based on, shown under each address: stairs, elevator, walk to the truck */
 const hcP=k=>{const x=(((d.extra||{}).stops||{})[k])||{},n=v=>Number(v)||0,w=n(x.walk);
  return `<small style="display:block;font-weight:400;opacity:.8;margin-top:2px">Stairs: ${["none","1 flight","2 flights","3 flights","4 flights","5 flights","6 flights"][Math.min(6,n(x.flights))]} · Elevator: ${x.elevator?"yes":"no"} · Walk to the truck: ${w<=0?"under 100 ft":w>=10?"over 1000 ft":(w*100)+" to "+((w+1)*100-1)+" ft"}</small>`};
 const facts=`<div class="cp-facts">
   ${hideDates?"":`<div><small>Move date</small><b>${esc(ctx.JobDate)}</b></div><div><small>Arrival</small><b>${esc(ctx.ArrivalWindow)}</b></div>`}
   ${T.show_crew===false||jd?"":`<div><small>Crew</small><b>${esc(ctx.NumberOfCrew||"—")} movers · ${esc(ctx.NumberOfTrucks||"—")} truck${num(ctx.NumberOfTrucks)===1?"":"s"}</b></div>`}
   ${jd?"":`<div><small>${HL?"Est. volume":"Volume"}</small><b>${esc(ctx.Volume)}</b></div>`}
   ${HL&&!jd?`<div><small>Est. weight</small><b>${esc(ctx.Weight)}</b></div><div><small>Double drive time</small><b>${esc(ctx.DoubleDriveTimeFormatted||"To be confirmed")}</b></div>${d.move_size?`<div><small>Move size</small><b>${esc(d.move_size)}</b></div>`:""}`:""}
   <div class="cp-route"><i></i><span>${esc(shortAddr(d,"origin"))}${hcP("origin")}</span><i class="e"></i><span>${esc(shortAddr(d,"dest"))}${hcP("dest")}</span></div></div>`;

 /* price good until (goodtil.js): the last day the office gave this price for; after it the page asks to call and cannot be signed */
 const gu=!jd&&!signed&&!booked&&/^20\d\d-\d\d-\d\d$/.test((d.extra||{}).good_until||"")?d.extra.good_until:"",guT=new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}),guOver=gu&&gu<guT,guL=gu?new Date(gu+"T12:00:00").toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"}):"";
 /* Settings, Customer Portal: online signing is off, or the move is closer than the minimum notice */
 const callUs=!jd&&!signed&&!booked&&!guOver&&T.call_us?String(T.call_us):"";
 if(guOver||callUs)opt={...opt,viewOnly:true};
 const hero=jd?`<div class="cp-card cp-hero"><div class="cp-hi">${fn?"Hi "+esc(fn)+",":"Hello,"} please review and sign</div><div class="cp-price" style="font-size:26px;margin-top:6px">${esc(jd.title)} ${status}</div><div class="cp-sub">Estimate #${esc(d.quote_number)}</div>${facts}</div>`
  :`<div class="cp-card cp-hero"><div class="cp-hi">${fn?"Hi "+esc(fn)+", your":"Your"} moving estimate is ready ${guOver||callUs?"":status}</div>
   <div class="cp-lbl">${showRange&&!TF?"Estimated price range":priceLabel}</div><div class="cp-price">${HL?esc(ctx.HourlyRate):TF?money(TF.fee):showRange?money(c.range[0])+" – "+money(c.range[1]):money(total)}</div>${HL?`<div class="cp-sub">3-hour minimum${shw("min")?` (minimum labor ${esc(ctx.CostForMinHours)}, not a total cost)`:""} plus a one-time fuel fee of ${esc(ctx.FuelSurchargeFee)}</div>`:""}${TF?`<div class="cp-sub" style="font-size:17px;font-weight:700;opacity:1">plus ${TF.rate?money(TF.rate)+" per hour":"an hourly rate"} for loading and unloading${TF.men?" ("+TF.men+" movers)":""}</div><div class="cp-sub">${esc((TF.incT+" "+TF.note).trim())}</div>`:!HL&&showRange?`<div class="cp-sub">Estimated total ${money(total)}</div>`:""}
   <div class="cp-sub">Estimate #${esc(d.quote_number)} · ${esc(ctx.EstimateCreatedDate)}${HL?" · Hourly":hourly||NB||TF?" · Non-binding":" · Binding"}</div>
   ${facts}
   ${gu?`<div class="cp-dep" id="cp-gu"><b>${guOver?`This price was good until ${esc(guL)}.`:gu===guT?"Today is the last day for this price.":`This price is good until ${esc(guL)}.`}</b>${guOver?" Please call us and we will confirm your price.":""}</div>`:""}
   ${!signed&&dep&&!guOver&&!callUs?`<div class="cp-dep">Reserve your date with a ${money(dep)} deposit after you sign. It goes toward your ${HL||TF?"final bill":"total"}.</div>`:""}</div>`;
 /* price options (estoptions.js): the versions the office offers, side by side; a tap puts that one on the estimate */
 const oL=jd||signed||HL||TF||guOver||!Array.isArray(d.options)||d.options.length<2?[]:d.options,oAll=oL.length?oL.map(x=>x.has||[]).reduce((a,b)=>a.filter(l=>b.includes(l))):[];
 const oPrice=x=>showRange&&Array.isArray(x.range)&&num(x.range[1])>0?money(x.range[0])+" – "+money(x.range[1]):money(x.cur?total:x.total);
 const optC=!oL.length?"":`<div class="cp-card" id="cp-opt"><h2 style="margin-top:0">Your options</h2><div class="cp-opts">${oL.map(x=>{const more=(x.has||[]).filter(l=>!oAll.includes(l)).slice(0,5);return `<div class="cp-opt${x.cur?" on":""}"><b class="cp-on">${esc(x.name)}</b><div class="cp-op">${oPrice(x)}</div>${x.note?`<p>${esc(x.note)}</p>`:""}${more.length?`<ul>${more.map(l=>`<li>${esc(l)}</li>`).join("")}</ul>`:""}${x.cur?'<span class="cp-oc">✓ This is the estimate below</span>':`<button type="button" class="cp-btn full noprint" data-cpopt="${esc(x.id)}">Choose this one</button>`}</div>`}).join("")}</div></div>`;
 const heroAct=signed?"":`<div class="cp-act noprint" style="margin:-4px 0 12px"><button class="cp-btn pri full" type="button" data-cp="go">Review and sign</button></div>`;

 const steps=jd?"":`<div class="cp-steps noprint"><span class="${signed?"done":"on"}">1. Review</span><span class="${signed?"done":""}">2. Sign</span>${noDep?"":`<span class="${reserved?"done":signed?"on":""}">3. Reserve</span>`}</div>`;

 const wd=t=>NB?nbText(t):t,footN=wd(clean(T.footer)), headN=wd(clean(T.header));
 const terms=jd||!footN?"":`<div class="cp-card">${/^\s*<h[1-4]/i.test(footN)?"":"<h2>Important terms</h2>"}<div class="cp-notes cp-clampme">${footN}</div></div>`;
 const incl=jd||!headN?"":`<div class="cp-card"><div class="cp-notes cp-clampme">${headN}</div></div>`;
 const charges=jd?"":HL?`<div class="cp-card"><h2>Charges</h2><div class="cp-ch"><div>${shw("min")?"Minimum Labor Cost (Not a Total Cost)":"Moving Labor"}<small>${shw("rate")?esc(ctx.HourlyRate)+" · ":""}${esc(ctx.CrewCount)} movers, ${esc(ctx.TruckCount)} truck${num(ctx.TruckCount)===1?"":"s"} · 3 hour minimum</small></div><b>${shw("min")?esc(ctx.CostForMinHours):"By the hour"}</b></div><div class="cp-ch"><div>Estimated fuel surcharge<small>one-time fee</small></div><b>${esc(ctx.FuelSurchargeFee)}</b></div>${(ctx.__more||[]).map(l=>`<div class="cp-ch"><div>${esc(l.label)}${l.detail?`<small>${esc(l.detail)}</small>`:""}</div><b>${money(num(l.amount)-num(l.disc))}</b></div>`).join("")}${dep?`<div class="cp-sm" style="margin-top:6px">Deposit to reserve: ${money(dep)}</div>`:""}</div>`:TF?`<div class="cp-card"><h2>Charges</h2>${tfLines()}<p style="margin:10px 0 0;padding-top:10px;border-top:2px solid var(--ink)"><b>${TF.note}</b></p>${dep?`<div class="cp-sm" style="margin-top:6px">Deposit to reserve: ${money(dep)} (goes toward your final bill)</div>`:""}</div>`:`<div class="cp-card"><h2>Charges</h2>${(c.lines||[]).map(l=>`<div class="cp-ch"><div>${esc(wd(l.label))}${l.detail&&(shw("rate")||!(l.k==="move"||/^Moving (Service|Labor)/i.test(l.label)))?`<small>${esc(l.detail)}</small>`:""}</div>${shw("sub")?`<b>${money(l.amount)}</b>`:""}</div>`).join("")}
   ${num(c.discount)?`<div class="cp-ch"><div>Discount</div><b>-${money(c.discount)}</b></div>`:""}
   <div class="cp-tot"><span>${hourly?"Estimated total":"Total"}</span><span>${money(total)}</span></div>
   ${dep&&!jd?`<div class="cp-sm" style="margin-top:6px">Deposit to reserve: ${money(dep)} (goes toward your total)</div>`:""}</div>`;
 /* valuation: the option on the estimate (60 cents per pound per article unless the office set another) is already chosen, initialed and dated; the others sit folded underneath */
 const valH=jd?"":(()=>{const vals=(typeof plist==="function"?plist(S.valuation):[]).filter(a=>a&&a[0]);if(!vals.length)return topParts.map(t=>`<div class="cp-card cp-docbody">${t.html}</div>`).join("");
  const cur=vals.find(a=>a[0]===c.valuation)||vals[0],rest=vals.filter(a=>a!==cur),pr=a=>num(a[1])>0?money(a[1]):"Free";
  const dt=new Date(signed&&d.signed_at?d.signed_at:Date.now()).toLocaleDateString("en-US",{timeZone:"America/Los_Angeles",month:"long",day:"numeric",year:"numeric"});
  return `<div class="cp-card cp-docbody" id="cp-val"><h2 style="margin-top:0">Valuation (protection for your goods)</h2>
   <label class="chk need"><input type="checkbox" class="needbox" checked ${signed?"disabled":""}> <span><b>${esc(cur[0])}</b> · ${pr(cur)}<br>${esc(cur[2]||"")}</span></label>
   <label class="chk need"><input type="text" class="${parts.some(p=>p&&p.vi)?"inisame":"initbox"}" maxlength="5" placeholder="Initials" style="width:80px" value="${signed?"✓":""}" ${signed?"disabled":""}> <span><b>Customer initials</b> · Date: ${esc(dt)}<br><small>I choose the valuation option above. My signature at the end of this estimate confirms it.</small></span></label>
   <p>If you need additional valuation protection, you can purchase it at <a href="https://www.movinginsurance.com/" target="_blank" rel="noopener">movinginsurance.com</a>. The coverage can be purchased no later than 48 hours before the job start.</p>
   ${rest.length?`<details style="margin-top:8px"><summary class="cp-link" style="cursor:pointer">Other valuation options (not chosen)</summary>${rest.map(a=>`<div style="border:1px solid var(--ln);border-radius:10px;padding:10px 12px;margin:8px 0;font-size:14px"><b>${esc(a[0])}</b> · ${pr(a)}<br>${esc(a[2]||"")}${!signed&&shows("val")&&!(opt&&opt.viewOnly)&&window.__estPortal?`<div style="margin-top:6px"><button type="button" class="cp-link" data-cpval="${esc(a[0])}">Choose this option${num(a[1])>0?" (adds "+money(a[1])+" to the estimate)":""}</button></div>`:""}</div>`).join("")}<p class="cp-sm">${!signed&&shows("val")&&window.__estPortal?"You can choose another option before you sign. Questions? Call us"+(phone?" at "+esc(phone):"")+".":"To choose one of these instead, call us"+(phone?" at "+esc(phone):"")+" before you sign."}</p></details>`:""}</div>`})();
 /* packing materials with quantity, rate and total, like Smart Moving; the rest of the price list folds underneath */
 const mt=HL&&!jd?ctx.__mats:null,mRow=m=>`<tr><td>${esc(m.n)}</td><td class="r">${m.q||"--"}</td><td class="r">${m.p==null?"--":money(m.p)}</td><td class="r">${m.t?money(m.t):"--"}</td></tr>`,mTab=L=>`<table style="width:100%"><thead><tr><th>Description</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Total</th></tr></thead><tbody>${L.map(mRow).join("")}</tbody></table>`;
 const matC=!mt?"":`<div class="cp-card cp-docbody"><h2 style="margin-top:0">Materials</h2>${mt.used.length?mTab(mt.used)+`<div class="cp-tot"><span>Materials on this estimate</span><span>${money(mt.used.reduce((a,m)=>a+m.t,0))}</span></div>`:`<p class="cp-sm" style="margin:0 0 8px">No materials are on this estimate yet. If you use any on move day, these are the prices.</p>`}${mt.rest.length?mt.used.length?`<details style="margin-top:8px"><summary class="cp-link" style="cursor:pointer">Prices for other materials</summary>${mTab(mt.rest)}</details>`:mTab(mt.rest):""}</div>`;
 const invC=jd||T.show_inventory===false?"":`<details class="cp-sec"><summary>Inventory <small>${inv.n?inv.n+" items · ":""}${esc(ctx.Volume)}</small></summary><div class="cp-in">${inv.html||(HL?`<p class="cp-sm">${esc(noItems(o,num(String(ctx.Volume).split(" ")[0]),num(String(ctx.Weight).split(" ")[0].replace(/,/g,""))))}</p>`:"")||`<p class="cp-sm">Volume included: ${esc(c.vol??"")} cubic feet.</p>`}</div></details>`;
 const noteC=note?`<div class="cp-card"><h2>Notes from your moving consultant</h2><p style="white-space:pre-wrap;margin:0">${esc(note)}</p></div>`:"";

 const docsH=docs.map((x,i)=>{const p=parts[i],n=p.boxes+p.groups+(p.inits||0);const open=jd||(!signed&&n>0&&false);
   return `<details class="cp-sec" data-doc="${i}" ${jd||!signed||(p.tpl&&innerWidth>700)?"open":""}><summary>${esc(p.tpl&&p.title||x.title)} ${n&&!signed?`<span class="cp-need" data-need="${i}">Needs you</span>`:""}<small style="margin-left:auto"></small></summary><div class="cp-in cp-docbody${p.tpl?" smt-in":""}">${p.html}</div></details>`}).join("")
   ||(jd?"":"");

 const consent=PT.require_consent&&PT.consent_text?`<details style="margin:4px 0 0"><summary class="cp-link" style="list-style:none">Read the electronic records and signatures disclosure</summary><div style="white-space:pre-wrap;font-size:13px;margin-top:8px;color:#33413a">${esc(PT.consent_text)}</div></details>`:"";
 const signC=signed?`<div class="cp-card" id="cp-sign"><h2>${String(who.signature||"").length<300?"Accepted":"Signature"}</h2>${String(who.signature||"").length<300?`<p style="margin:0 0 6px">Accepted online by ticking the acceptance box before the card form opened.</p>`:`<img alt="Signature" src="${esc(who.signature||"")}" style="background:#fff;border:1px solid var(--ln);border-radius:10px;max-width:340px;width:100%">`}<p style="margin:8px 0 0"><b>Signed by:</b> ${esc(who.signed_name||"")}</p><p style="margin:2px 0 0"><b>Date and time:</b> ${who.signed_at?new Date(who.signed_at).toLocaleString("en-US",{timeZone:"America/Los_Angeles",weekday:"short",month:"long",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",second:"2-digit",timeZoneName:"short"}):""}</p>${jd?"":HL?`<p class="cp-sm" style="margin:2px 0 0">Hourly rate when signed: ${esc(ctx.HourlyRate)}</p>`:TF?`<p class="cp-sm" style="margin:2px 0 0">When signed: ${esc(TF.short)}</p>`:`<p class="cp-sm" style="margin:2px 0 0">Estimate total when signed: ${money(total)}</p>`}</div>`
  :guOver?`<div class="cp-card noprint"><h2>Still moving?</h2><p style="margin:0 0 12px">This price was good until ${esc(guL)}. Call us at ${esc(phone)} and we will confirm your price and open this page for signing again.</p>${tel?`<a class="cp-btn pri full" style="display:block;text-align:center;text-decoration:none" href="tel:${esc(tel)}">Call us</a>`:""}</div>`
  :callUs?`<div class="cp-card noprint" id="cp-call"><h2>Ready to book?</h2><p style="margin:0 0 12px">${esc(callUs)}</p>${tel?`<a class="cp-btn pri full" style="display:block;text-align:center;text-decoration:none" href="tel:${esc(tel)}">Call us</a>`:""}</div>`
  :opt.viewOnly?"":`<div class="cp-card noprint${isCon?" cp-con":""}" id="cp-sign"><h2>${isCon?"Finish":jd?"Sign this document":"Accept and sign"}</h2>${isCon?`<p style="margin:0 0 10px">Sign and initial in the white boxes of the contract above. When you are done, press Finish.</p>`:""}
   ${needCount?`<div class="cp-prog" id="cp-prog"></div>`:""}
   ${jd&&PT.require_consent?"":`<label class="cp-agree"><input type="checkbox" id="g_agree" checked><span>${jd?"I have read this document and I agree to it.":HL?`I agree to this hourly estimate: ${esc(ctx.HourlyRate)} with a 3-hour minimum plus the fuel fee, the inventory and the terms and conditions above. I understand the final charges depend on the actual time. I agree to sign electronically.`:TF?`I agree to this non-binding estimate: ${esc(TF.text)}, the inventory and the terms and conditions above. I understand the final price depends on the hours it takes to load and unload. I agree to sign electronically.`:`I agree to this ${NB?"non-binding estimate: the estimated":"estimate: the"} price of ${money(total)}, the inventory and the terms and conditions above. I agree to sign electronically.`}</span></label>`}
   ${PT.require_consent?`<label class="cp-agree"><input type="checkbox" id="g_econsent"><span>I agree to use electronic records and signatures.</span></label>`:""}
   ${isCon?"":consent}
   <label class="cp-lab" for="g_name">Full name</label><input class="cp-inp" id="g_name" name="signer" autocomplete="off" autocapitalize="words" value="${esc(String(d.customer_name||"").replace(/\s*\([^)]*\)/g,"").trim())}">${jd?`<p class="cp-sm" style="margin:4px 0 0">Name of the person who signs. Change it if someone else signs for the customer.</p>`:""}
   <label class="cp-lab">Signature</label><div class="cp-pad" id="cp-pad"><canvas id="sig"></canvas><div class="cp-x"></div><div class="cp-hint">Sign here with your finger</div></div>
   <div class="cp-row"><button class="cp-link" id="g_clear" type="button">Clear</button><span class="cp-sm">${esc(new Date().toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}))}</span></div>
   <button class="cp-btn pri full" id="g_sign" type="button" style="margin-top:12px">${isCon?"Finish":jd?"Sign document":HL||TF?"Sign and accept":`Sign and accept ${money(total)}`}</button><div id="g_err"></div>
   <p class="cp-sm" style="margin:10px 0 0">${dep&&!jd?`Next: reserve your date with a ${money(dep)} deposit.`:""} Questions? Call ${esc(phone)}.</p></div>`;

 const okC=signed&&!jd?(reserved?`<div class="cp-ok"><b>Thank you! Your spot is reserved.</b><br>We received your deposit. Your moving consultant will contact you about booking details and packing.</div>`
   :canReserve?`<div class="cp-card" id="cp-res" style="border:2px solid var(--g)"><div style="font-size:12px;font-weight:800;letter-spacing:.07em;color:var(--g);text-transform:uppercase">Reserve your spot</div><h2 style="margin-top:4px">Thank you${fn?", "+esc(fn):""}! Your estimate is signed.</h2><p style="margin:0 0 12px">Place your ${money(dep)} deposit to lock in your date. It goes toward your ${TF?"final bill":"total"}. Today you pay exactly ${money(dep)}. A ${feePct()}% card fee applies to card payments and is added to your bill.</p><div style="border:1px solid var(--ln);border-radius:10px;padding:4px 14px 10px;margin:0 0 14px;background:#fff"><div style="font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--mut);padding:10px 0 2px">${priceLabel}</div>${HL?`<div class="cp-ch"><div>Hourly rate<small>3 hour minimum, ${esc(ctx.CrewCount)} movers</small></div><b>${esc(ctx.HourlyRate)}</b></div><div class="cp-ch"><div>Estimated fuel surcharge<small>one-time fee</small></div><b>${esc(ctx.FuelSurchargeFee)}</b></div><div class="cp-ch"><div>Deposit due today<small>goes toward your final bill</small></div><b>${money(dep)}</b></div><p class="cp-sm" style="margin:6px 0 0">The balance is due on move day, based on the actual time.</p>`:TF?`${tfLines()}<div class="cp-ch"><div>Deposit due today<small>goes toward your final bill</small></div><b>${money(dep)}</b></div><p class="cp-sm" style="margin:6px 0 0">${TF.note}</p>`:`${(c.lines||[]).map(l=>`<div class="cp-ch"><div>${esc(l.label)}${l.detail?`<small>${esc(l.detail)}</small>`:""}</div><b>${money(l.amount)}</b></div>`).join("")}<div class="cp-ch" style="border-top:2px solid #1c2b22;margin-top:4px"><div><b>Total</b></div><b>${money(total)}</b></div><div class="cp-ch"><div>Deposit due today<small>goes toward your total</small></div><b>${money(dep)}</b></div><div class="cp-ch"><div>Balance due on move day</div><b>${money(Math.max(0,total-dep))}</b></div>`}</div><div id="g_checkout"></div><div id="g_rerr"></div></div>`
   :`<div class="cp-ok"><b>Signed. ${esc(PT.thanks||"")}</b></div>`):(jd&&signed?`<div class="cp-ok"><b>Signed by ${esc(who.signed_name||"")}</b> on ${new Date(who.signed_at).toLocaleString("en-US")}.</div>`:"");

 const rep=jd||T.hide_rep||!d.sales_rep?"":`<div class="cp-card noprint"><div class="cp-rep"><div class="cp-av">${esc(String(d.sales_rep).split(/\s+/).map(w=>w[0]||"").join("").slice(0,2).toUpperCase())}</div><div style="flex:1;min-width:0"><b>${esc(d.sales_rep)}</b><div class="cp-sm">Your moving consultant</div></div>${tel?`<a class="cp-btn ghost" href="tel:${esc(tel)}">Call</a><a class="cp-btn ghost" href="sms:${esc(tel)}">Text</a>`:""}</div></div>`;
 const fin=jd?"":`<p class="noprint" style="margin:6px 0 0">Prefer to pay over time? <a href="${esc((C&&C.financing_link)||(SET.company&&SET.company.financing_link)||"https://wisetack.us/#/5yzromv/prequalify")}" target="_blank" rel="noopener">See monthly payment options</a> (financing by Wisetack; checking won't affect your credit score)</p>`;
 const foot=isCon&&!signed?"":`<div class="cp-foot">${esc(C.name)} · ${esc(C.address||"")}<br>${esc(phone)}${C.license?" · License "+esc(C.license):""}${fin}<p class="noprint" style="margin:8px 0 0"><button class="cp-link" type="button" data-cp="print">Download or print a copy</button></p></div>`;
 /* the booklets Smart Moving attached to every online estimate. A move to another state: the two federal booklets (49 CFR 375.213), a move inside California: the state's booklet.
    A list saved in Settings, Online Estimates wins once crm_portal_type returns it */
 const attC=(()=>{if(jd)return "";const own=Array.isArray(T.attachments)?T.attachments.filter(x=>x&&x.name&&/^https:\/\//i.test(x.url||"")).map(x=>[x.name,"",x.url]):null;
  const inter=/^inter/i.test(d.move_type||T.name||""),L=own||[...(inter?[["Your Rights and Responsibilities When You Move","Federal booklet for moves to another state","https://www.fmcsa.dot.gov/sites/fmcsa.dot.gov/files/RightsandResponsibilitiesBooklet_2022Update.pdf"],["Ready to Move","Federal brochure with tips for a safe move","https://www.fmcsa.dot.gov/sites/fmcsa.dot.gov/files/ReadytoMoveBrochure_2022Update.pdf"]]
   :[["Important Information for Persons Moving Household Goods (within California)","State booklet about your rights","https://docs.cpuc.ca.gov/word_pdf/REPORT/23025.pdf"]]),["Understanding Valuation and Insurance","How your items are protected","https://smfilestore.blob.core.windows.net/docs/understanding-valuation-and-insurance.pdf"]];
  return L.length?`<div class="cp-card cp-hub noprint" id="cp-att"><h2>Important documents</h2>${L.map(x=>`<a class="cp-row2" href="${esc(x[2])}" target="_blank" rel="noopener"><span class="ic">▤</span><span class="tx"><b>${esc(x[0])}</b>${x[1]?`<small>${esc(x[1])}</small>`:""}</span><span class="go">›</span></a>`).join("")}</div>`:""})();
 /* after signing, the same link works as the customer's portal: what's next, move-day documents, inventory, deposit */
 const tokE=window.__estPortal||"", base=location.pathname+"?e="+encodeURIComponent(tokE);
 const daysTo=(()=>{if(!d.service_date)return null;const t=new Date(String(d.service_date).slice(0,10)+"T12:00:00"),n=new Date();n.setHours(12,0,0,0);return Math.round((t-n)/864e5)})();
 const sigOf=id=>(d.signatures||[]).find(g=>g.doc_id===id);
 const row=(ic,title,sub,href,st,stc)=>`<a class="cp-row2" ${href?`href="${esc(href)}"`:""}><span class="ic">${ic}</span><span class="tx"><b>${esc(title)}</b>${sub?`<small>${esc(sub)}</small>`:""}</span>${st?`<span class="st ${stc||""}">${esc(st)}</span>`:""}${href?'<span class="go">›</span>':""}</a>`;
 const hubRows=[];
 if(!jd&&signed){
   if(canReserve)hubRows.push(row("$","Deposit","Place "+money(dep)+" to lock in your date","#cp-res","Due","due"));
   else if(reserved&&shows("pay"))hubRows.push(row("$","Deposit","Received, it goes toward your "+(TF?"final bill":"total"),"", "Paid","ok"));
   hubRows.push(row("✓","Your signed estimate",(HL?ctx.HourlyRate:TF?TF.short:money(total))+(d.signed_at?" · signed "+new Date(d.signed_at).toLocaleDateString("en-US",{month:"short",day:"numeric"}):""),"#cp-est","Signed","ok"));
   (shows("docs")?d.job_docs||[]:[]).forEach(x=>{const g=sigOf(x.id);hubRows.push(row("✎",g?(g.doc_title||x.title):x.title,g?"Signed "+new Date(g.signed_at).toLocaleDateString("en-US",{month:"short",day:"numeric"}):(x.multi||x.id==="change-order")?"Only needed if something is different from what you listed":"Your foreman goes over this with you on move day",tokE?base+"&d="+encodeURIComponent(x.id)+(daysTo!=null&&daysTo<=0?"":"&v=1"):"",g?"Signed":"Move day",g?"ok":""))});
   if(T.show_inventory!==false&&tokE)hubRows.push(row("▦","Your inventory",(inv.n?inv.n+" items · ":"")+"add or change items before move day","?i="+encodeURIComponent(tokE),"",""));
 }
 const hub=hubRows.length?`<div class="cp-card cp-hub noprint"><h2>${booked?"Your move is booked":reserved?"Your date is reserved":"Your estimate is signed"}</h2>
   <p class="cp-cd">${daysTo==null||hideDates?"":daysTo>1?esc(daysTo+" days until your move · "+ctx.JobDate):daysTo===1?"Your move is tomorrow · "+esc(ctx.ArrivalWindow):daysTo===0?"Your move is today · "+esc(ctx.ArrivalWindow):""}</p>${hubRows.join("")}</div>`:"";
 /* calendar and checklist for a booked move (moveready.js) */
 const ready=!jd&&booked&&typeof window.crmReady==="function"?window.crmReady({quote:d.quote_number,date:String(d.service_date||"").slice(0,10),days:daysTo,window:ctx.ArrivalWindow,from:shortAddr(d,"origin"),phone,company:C.name}):"";
 /* pictures of the rooms from the customer (custphotos.js), until the move day */
 const pics=!jd&&/^(lead|opportunity|booked)$/.test(d.status||"")&&!(d.service_date&&String(d.service_date).slice(0,10)<guT)&&typeof window.crmPhotos==="function"?window.crmPhotos({phone}):"";
 /* a question or a change from the customer (askus.js) */
 const ask=!jd&&/^(lead|opportunity|booked)$/.test(d.status||"")&&typeof window.crmAsk==="function"?window.crmAsk({booked,phone}):"";
 const sticky=signed||opt.viewOnly?"":`<div class="cp-sticky noprint" id="cp-sticky"><div><small>${jd?esc(jd.title):priceLabel}</small><b>${jd?"Ready to sign":HL?esc(ctx.HourlyRate):TF?money(TF.fee)+(TF.rate?`<small style="display:inline;font-size:13px"> + ${money(TF.rate)}/hr</small>`:""):money(total)}</b></div><button class="cp-btn pri" type="button" data-cp="go">Sign now</button></div>`;

 const homeUrl=location.pathname+"?e="+encodeURIComponent(window.__estPortal||"");
 document.documentElement.classList.toggle("smd-on",!!jd);document.documentElement.classList.toggle("smd-est",!jd);
 if(jd){const need=!signed&&!opt.viewOnly;
  box.innerHTML=`<div class="cp cp-smd"><div class="smd-top noprint">${tel?`<a class="smd-call" href="tel:${esc(tel)}"><svg viewBox="0 0 24 24"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg><span><small>Call us anytime</small><b>${esc(phone)}</b></span></a>`:"<span></span>"}${window.__estPortal?`<a class="smd-view" href="${esc(homeUrl)}">View estimate</a>`:""}</div>
   <div id="pdocs"><div class="smd-hero"><div class="smd-in"><img src="logo-black.svg" alt="${esc(C.name)}"><div class="smd-est">Estimate #${esc(d.quote_number)}${booked?' <span class="smd-pill">Booked</span>':""}</div><h1>${signed?"Your Signed Document":opt.viewOnly?"Your Document":"Please Review and Sign Your Document"}</h1>${hideDates?"":`<p>Starting on: ${esc(String(ctx.JobDate||"").replace(/^[A-Za-z]{3,9}, (?=[A-Z])/,""))}</p><p>Arrival window: ${esc(ctx.ArrivalWindow)}</p>`}${isTpl?"":`<p class="smd-rt">Pickup: ${esc(shortAddr(d,"origin"))}${hcP("origin")}</p><p class="smd-rt">Delivery: ${esc(shortAddr(d,"dest"))}${hcP("dest")}</p>`}</div></div></div>
   <div class="smd-bar noprint"><div class="smd-in"><span id="smd-consent"></span><span class="smd-sp"></span><span class="smd-done" id="smd-done">${signed?"Signed":""}</span>${need?`<button type="button" class="smd-btn" id="smd-next">Sign</button>`:""}${crewMode()?`<a class="smd-btn o" href="crew.html">Back to the job</a>`:window.__estPortal?`<a class="smd-btn o" href="${esc(homeUrl)}">Back Home</a>`:""}</div></div>
   <div class="smd-wrap">${okC}<div class="smd-paper"><h1 class="smd-title">${esc(isTpl&&parts[0].title||docs[0].title)}</h1><div id="pterms">${docsH}</div>${signC}</div>${foot}</div></div>`;
  $$("#pterms .cp-docbody",box).forEach(b=>$(".smt",b)?0:smdDoc(b,null));
  const ec=$("#g_econsent",box),slot=$("#smd-consent",box);if(ec&&slot){const lab=ec.closest("label");slot.appendChild(lab);const sp=$("span",lab);if(sp){sp.textContent=DOC_AGREE;if(PT.consent_text){sp.innerHTML=esc(DOC_AGREE).replace("electronic records and signatures",`<a href="#" id="smd-disc" style="color:inherit">$&</a>`);$("#smd-disc",sp).onclick=e=>{e.preventDefault();e.stopPropagation();disclosure(PT.consent_text)}}}}
  /* contracts: Next goes to the next empty customer box, then to the green Finish at the end, as on Smart Moving; there is one Finish button */
  const nx=$("#smd-next",box);if(nx){if(isCon){nx.textContent="Next";nx.onclick=()=>{const L=box.__cpLeft?box.__cpLeft():[],at=box.__cpAt,el=L.find(x=>!at||!at.isConnected||(x!==at&&at.compareDocumentPosition(x)&4));
     box.__cpAt=el||null;(el||$("#g_sign",box)).scrollIntoView({behavior:"smooth",block:"center"})}}
   else nx.onclick=()=>{if(box.__signNow)box.__signNow()}};
 }else{
 box.innerHTML=`<div class="cp">${bar}<div class="cp-wrap">
   ${okC}
   <div id="pdocs">${hero}${steps}${hub}${optC}${ready}<div id="cp-est">${signed&&!jd?`<div class="cp-lbl" style="color:var(--mut);margin:16px 2px 8px">Your signed estimate</div>`:""}</div>${jd?"":terms+incl+charges+matC+valH+invC+noteC}</div>
   <div id="pterms">${jd||docs.length?`${jd?"":`<div class="cp-lbl" style="color:var(--mut);margin:16px 2px 8px">Full estimate and terms</div>`}${docsH}`:""}</div>
   ${attC}${signC}${jd||T.hide_reviews||!window.crmCustReviews?"":window.crmCustReviews(d.portal)}${jd||!window.crmCustFaq?"":window.crmCustFaq(d.portal)}${pics}${ask}${rep}${foot}</div>${sticky}</div>`;
  /* the full estimate reads like a document: header, parties and bordered tables, as on Smart Moving */
  $$("#pterms .cp-docbody",box).forEach((b,i)=>$(".smt",b)?0:smdDoc(b,{co:[C.name,[phone,C.license].filter(Boolean).join(" | "),C.address||""].filter(Boolean),title:(docs[i]||{}).title||"Estimate",meta:[["Date",hideDates?"":ctx.JobDate],["Type",HL?"Hourly":NB||TF?"Non-Binding":"Binding"],["Number",String(d.quote_number||"")]],parties:[["Shipper",[d.customer_name,d.phone].filter(Boolean).join(" ")],["Origin",ctx.OriginFormatted],["Destination",ctx.DestinationFormatted]]}));
 }
 /* the hero button sits right under the hero on phones */
 if(!signed&&!opt.viewOnly){const h=$(".cp-hero",box);if(h)h.insertAdjacentHTML("afterend",heroAct)}
 if(ask){const h=$(".cp-hero",box);if(h)h.insertAdjacentHTML("beforeend",'<button class="cp-link noprint" type="button" id="cp-askgo" style="margin-top:12px">Question or change? Write to us</button>');const g=$("#cp-askgo",box);if(g)g.onclick=()=>{const a=$("#cp-ask",box);if(a)a.scrollIntoView({behavior:"smooth",block:"center"})}}
 if(jd)newest();window.scrollTo(0,0);clampify(box);
 const go=()=>{const s=$("#cp-sign",box);if(s)s.scrollIntoView({behavior:"smooth",block:"start"})};
 $$('[data-cp="go"]',box).forEach(b=>b.onclick=b.closest(".cp-sticky")?()=>box.__signNow?box.__signNow():go():go); /* "Sign now" opens the sign window, "Review and sign" goes to the end of the page */
 const pr=$('[data-cp="print"]',box);if(pr)pr.onclick=()=>window.print();
 /* sticky sign bar hides while the sign card is on screen */
 const st=$("#cp-sticky",box),sc=$("#cp-sign",box);if(st&&sc&&"IntersectionObserver" in window){new IntersectionObserver(es=>es.forEach(e=>st.classList.toggle("hide",e.isIntersecting))).observe(sc)}

 if(canReserve)reserveUI(box,d,opt,dep);
 /* a signed estimate shows the customer's real initials, not a tick */
 {const nm=String(d.signed_name||d.customer_name||"").replace(/\([^)]*\)/g," ").split(/\s+/).map(w=>(w.match(/\p{L}/u)||[""])[0]).join("").toUpperCase().slice(0,4),si=Array.isArray(d.signed_inits)?d.signed_inits:[];
  $$(".initbox",box).forEach((b,i)=>{if(b.disabled&&(b.value==="✓"||!b.value))b.value=si[i]||nm||"✓"});const v=$(".inisame",box),t=v&&viBox(box);if(t&&v.disabled)v.value=t.value}
 if(isCon&&signed&&!isTpl){const gi=(sg.answers||{}).ginits||[];[...new Set($$(".choicebox",box).map(b=>b.name))].forEach((n,k)=>{const c=$$(".choicebox",box).find(b=>b.name===n&&b.checked);if(c&&gi[k])c.closest(".chk").insertAdjacentHTML("afterend",`<div class="cp-gi"><span>Initialed: <b>${esc(gi[k])}</b></span></div>`)})}
 const ini=String(d.customer_name||"").replace(/\([^)]*\)/g," ").split(/\s+/).map(w=>(w.match(/\p{L}/u)||[""])[0]).join("").toUpperCase().slice(0,4);
 if(isTpl){box.__sig="";tplInit(box,ini)}
 if(isCon&&jd&&window.__estPortal&&!opt.viewOnly)moverBoxes(box,jd.id,String(d.customer_name||"").replace(/\s*\([^)]*\)/g,"").trim(),!signed);
 if(signed)return;
 if(opt.viewOnly)return;

 /* initials prefilled, progress on boxes that must be ticked */
 if(jd)$$(".initbox",box).forEach(i=>{if(!i.disabled&&!i.value&&!i.closest(".smt"))i.value=ini});
 /* Dec 30, 2026 (Daniel): on the estimate nothing is initialed in advance; a tap on a box puts the customer's initials in it */
 else{tapInitials(box,ini);const v=$(".inisame",box),t=v&&viBox(box);if(t){const put=(a,b)=>{if(a.value!==b.value){b.value=a.value;b.readOnly=a.readOnly;b.dataset.at=a.dataset.at||""}};
   v.addEventListener("input",()=>put(v,t));t.addEventListener("input",()=>put(t,v))}}
 /* one initials box per group of choices, right under the option picked: one tap, or type them */
 if(isCon&&!isTpl)askInitials(box,ini,"cp-btn ghost");
 $$("[data-tplsign]",box).forEach(b=>{b.onclick=()=>{if(box.__signNow)box.__signNow()};b.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();b.onclick()}}});
 /* the customer's own boxes on a contract: signature, each insurance choice, signature at delivery */
 const custBoxes=()=>[...$$("[data-tplsign]",box).map(b=>[b,!!b.querySelector(".smt-m")]),...[...new Set($$(".choicebox",box).map(b=>b.name))].map(n=>{const g=$$(".choicebox",box).filter(b=>b.name===n);return [g[0].closest("label")||g[0].parentElement,g.some(b=>{const i=b.checked&&$(".ginit",b.closest("label")||box);return b.checked&&(!i||!!i.value.trim())})]}),...$$('[data-mbox="4"]',box).map(b=>[b,b.classList.contains("on")])].sort((a,b)=>a[0].compareDocumentPosition(b[0])&4?-1:1);
 box.__cpLeft=()=>custBoxes().filter(x=>!x[1]).map(x=>x[0]);if(isCon){box.addEventListener("cp:edit",()=>prog());const mb=$('[data-mbox="4"]',box);if(mb)new MutationObserver(()=>prog()).observe(mb,{attributes:true,attributeFilter:["class"]})}
 const prog=()=>{const p=$("#cp-prog",box);const un=$$(".needbox",box).filter(b=>!b.checked).length,gn=[...new Set($$(".choicebox",box).map(b=>b.name))].filter(n=>!$$(".choicebox",box).some(b=>b.name===n&&b.checked)).length,ni=$$(".initbox",box).filter(b=>!b.value.trim()).length,nf=$$(".fillbox[data-req]",box),left=un+ni+nf.filter(b=>!b.value.trim()).length;
   {const dn=$("#smd-done",box),tot=$$(".needbox",box).length+$$(".initbox",box).length+nf.length;if(dn&&isCon){const a=custBoxes().length;dn.textContent=a?(a-box.__cpLeft().length)+" of "+a+" completed":""}else if(dn)dn.textContent=tot?(tot-left)+" of "+tot+" completed":""}
   if(p)p.innerHTML=left?`<span class="cp-need">${left} item${left>1?"s":""} left</span> to tick or initial in the terms above`:"";
   $$("details[data-doc]",box).forEach(dt=>{const t=$("[data-need]",dt);if(!t)return;const l=$$(".needbox",dt).filter(b=>!b.checked).length+$$(".initbox",dt).filter(b=>!b.value.trim()).length+[...new Set($$(".choicebox",dt).map(b=>b.name))].filter(n=>!$$(".choicebox",dt).some(b=>b.name===n&&b.checked)).length+$$(".ginit",dt).filter(b=>!b.value.trim()).length;t.className="cp-need"+(l?"":" ok");t.textContent=l?"Needs you":"Done"})};
 box.addEventListener("change",prog);box.addEventListener("input",prog);prog();

 /* signature pad, sharp on phones */
 const pad=$("#cp-pad",box),cv=$("#sig",box);let cx,on=false,ink=false,W=0,H=170;
 const size=()=>{if(ink)return;const dpr=Math.min(window.devicePixelRatio||1,2.5);W=cv.clientWidth||320;cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);cx=cv.getContext("2d");cx.setTransform(dpr,0,0,dpr,0,0);cx.lineWidth=2.6;cx.lineCap="round";cx.lineJoin="round";cx.strokeStyle="#111"};
 size();window.addEventListener("resize",size);
 const pos=e=>{const r=cv.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
 let last=null;
 cv.addEventListener("pointerdown",e=>{e.preventDefault();on=true;try{cv.setPointerCapture(e.pointerId)}catch(_){}last=pos(e);cx.beginPath();cx.arc(last[0],last[1],1.2,0,7);cx.fillStyle="#111";cx.fill()});
 cv.addEventListener("pointermove",e=>{if(!on)return;e.preventDefault();const p=pos(e);cx.beginPath();cx.moveTo(last[0],last[1]);const mx=(last[0]+p[0])/2,my=(last[1]+p[1])/2;cx.quadraticCurveTo(last[0],last[1],mx,my);cx.lineTo(p[0],p[1]);cx.stroke();last=p;if(!ink){ink=true;pad.classList.add("inked")}});
 const up=()=>{on=false};cv.addEventListener("pointerup",up);cv.addEventListener("pointercancel",up);cv.addEventListener("pointerleave",up);
 $("#g_clear",box).onclick=()=>{ink=false;pad.classList.remove("inked");size();cx.clearRect(0,0,cv.width,cv.height);if(isTpl)tplMirror(box,"")};

 const openTo=el=>{const dt=el.closest("details");if(dt)dt.open=true;const l=el.closest(".chk,.smt-b,.smt-k,.smt-f");$$(".cp-miss",box).forEach(x=>x.classList.remove("cp-miss"));if(l)l.classList.add("cp-miss");el.scrollIntoView({block:"center",behavior:"smooth"})};
 const fixed=()=>{const e=$("#g_err",box);if(e&&e.firstChild)e.innerHTML=`<div class="cp-err"><b>${isCon?"Almost done.":"Not signed yet."}</b> Press ${isCon?"Finish":jd?"Sign document":"the green button"} to finish.</div>`};
 box.addEventListener("input",fixed);box.addEventListener("change",fixed);cv.addEventListener("pointerup",fixed);
 /* Dec 29, 2026: one window to sign in: draw, press Sign, saved. Before, "Click to sign" went to a pad at the bottom, the drawing showed on the contract
    as if it was signed, and crews left before the last button was pressed. */
 const warn=m=>{const o=$(".cp-say");if(o)o.remove();const t=document.createElement("div");t.className="cp-say noprint";t.setAttribute("role","alert");t.style.cssText="position:fixed;left:12px;right:12px;bottom:92px;z-index:2147483100;max-width:520px;margin:0 auto;background:#b3261e;color:#fff;border-radius:10px;padding:14px 16px;font:600 16px Figtree,Arial,sans-serif;text-align:center";t.textContent=m;document.body.appendChild(t);setTimeout(()=>t.remove(),7000)};
 const sigPng=()=>{const out=document.createElement("canvas");out.width=760;out.height=Math.round(760*cv.height/cv.width);const ox=out.getContext("2d");ox.fillStyle="#fff";ox.fillRect(0,0,out.width,out.height);ox.drawImage(cv,0,0,out.width,out.height);return out.toDataURL("image/png")};
 const doSign=async()=>{{const o=$(".cp-say");if(o)o.remove()}
  /* Dec 29, 2026: a crew left with a contract that was never sent. Say plainly that it is not signed, and take the message away once the box is fixed. */
  const err=m=>{$("#g_err",box).innerHTML=`<div class="cp-err" role="alert"><b style="display:block;font-size:16px">${isCon?"One more thing":"Not signed yet"}</b>${esc(m)} Then press ${isCon?"Finish":jd?"Sign document":"the green button"} again.</div>`};
  const un=$$(".needbox",box).filter(b=>!b.checked);if(un.length){openTo(un[0]);return err("Please tick the highlighted box"+(un.length>1?"es":"")+" in the terms first.")}
  const gn=[...new Set($$(".choicebox",box).map(b=>b.name))],miss=gn.filter(n=>!$$(".choicebox",box).some(b=>b.name===n&&b.checked));
  /* Dec 29, 2026: an option group left without a pick (valuation, home protection) no longer stops the signature; it is saved as "no choice" (-1) */
  /* contracts ask for the insurance and protection initials once; a second press signs without them */
  if(isCon&&miss.length&&!box.__askedIns){box.__askedIns=true;openTo($$(".choicebox",box).find(b=>b.name===miss[0]));return warn("Tap the box beside your choice to initial it. To go on without a choice, press Finish again.")}
  if(onlyOpt&&!$$(".optbox",box).some(b=>b.checked))return err("Please tick at least one section that applies.");
  const nof=$$(".fillbox[data-req]",box).filter(b=>!b.value.trim());if(nof.length){openTo(nof[0]);nof[0].focus();return err("Please fill in the highlighted box.")}
  const noi=$$(".initbox",box).filter(b=>!b.value.trim());if(noi.length){openTo(noi[0]);return err(jd?"Please type your initials in the highlighted box.":"Please tap the highlighted box to add your initials"+(noi.length>1?" ("+noi.length+" boxes left)":"")+".")}
  /* initials beside a picked option are asked for but no longer stop the signature (Dec 29, 2026) */
  const answers={inits:$$(".initbox",box).map(b=>b.value.trim()),...(jd?{}:{itimes:$$(".initbox",box).map(b=>b.dataset.at||"")}),fills:$$(".fillbox",box).map(b=>b.value.trim()),groups:gn.map(n=>{const c=$$(".choicebox",box).find(b=>b.name===n&&b.checked);return c?+c.value:-1}),opts:$$(".optbox",box).map(b=>b.checked),...($$(".ginit",box).length?{ginits:$$(".ginit",box).map(b=>b.value.trim().toUpperCase()),gtimes:$$(".ginit",box).map(b=>b.dataset.at||"")}:{}),...(isTpl?{tpl:"1"}:{}),...(TF?{tf:"1"}:{})};
  {const ec=$("#g_econsent",box);if(ec&&!ec.checked){if(jd)ec.scrollIntoView({block:"center",behavior:"smooth"});return err(jd?"Please tick the box at the top: I agree to the terms and conditions, and to electronic records and signatures.":"Please tick the box to agree to electronic records and signatures.")}}
  if($("#g_agree",box)&&!$("#g_agree",box).checked)return err(jd?"Please tick the box to agree to this document.":"Please tick the box to accept the estimate.");
  if($("#g_name",box).value.trim().length<3){$("#g_name",box).focus();return err("Please type your full name.")}
  if(!ink){if(isCon){openTo($("[data-tplsign]",box)||pad);box.__signNow();return}pad.scrollIntoView({block:"center",behavior:"smooth"});return err("Please draw your signature in the box.")}
  /* signature on white, 760 px wide like before */
  const png=sigPng();
  /* the text copy kept with the signature: everything on the page, folded sections included */
  const ds=$$("details",box),was=ds.map(x=>x.open);ds.forEach(x=>x.open=true);$$(".cp-clamp",box).forEach(x=>x.classList.add("cp-wasclamp"));$$(".cp-clamp",box).forEach(x=>x.classList.remove("cp-clamp"));
  if(isTpl)tplMirror(box,png);
  let rendered="";document.documentElement.classList.add("cp-txt");try{rendered=(docText($("#pdocs",box))+"\n"+docText($("#pterms",box))).slice(0,290000)}finally{document.documentElement.classList.remove("cp-txt");ds.forEach((x,i)=>x.open=was[i]);$$(".cp-wasclamp",box).forEach(x=>{x.classList.add("cp-clamp");x.classList.remove("cp-wasclamp")})}
   const btn=$("#g_sign",box);btn.disabled=true;btn.textContent=isCon?"Saving…":"Signing…";
  try{await opt.sign({name:$("#g_name",box).value.trim(),agree:true,consent:true,signature:png,rendered,ua:navigator.userAgent,answers,...(jd?{doc:jd.id}:{})})}
  catch(e){if(isTpl&&!isCon)tplMirror(box,"");err(friendly(e));btn.disabled=false;btn.textContent=isCon?"Finish":jd?"Sign document":HL||TF?"Sign and accept":`Sign and accept ${money(total)}`}
 };
 $("#g_sign",box).onclick=doSign;
 /* contracts (Daniel, Dec 29, 2026): the boxes in the document are the signatures; nothing is sent until Finish. The bar stays on the screen so nobody leaves before it. */
 const finBar=()=>{}; /* Dec 29, 2026 (Daniel): nothing extra on the page, so no bar at the bottom; what is filled in saves by itself (finish.js) */
 box.__cpSubmit=doSign;
 box.__cpState=()=>{const q=k=>$$(k,box),gn=[...new Set(q(".choicebox").map(b=>b.name))],ec=$("#g_econsent",box);return {name:$("#g_name",box).value.trim(),econsent:ec?ec.checked:true,...(jd&&ec&&ec.checked?{agree:"terms"}:{}),signature:ink?sigPng():"",inits:q(".initbox").map(b=>b.value.trim()),fills:q(".fillbox").map(b=>b.value.trim()),groups:gn.map(n=>{const c=q(".choicebox").find(b=>b.name===n&&b.checked);return c?+c.value:-1}),opts:q(".optbox").map(b=>b.checked),ginits:q(".ginit").map(b=>b.value.trim().toUpperCase()),gtimes:q(".ginit").map(b=>b.dataset.at||"")}};
 box.__cpRestore=s=>{if(!s||typeof s!=="object")return Promise.resolve();const q=k=>$$(k,box),A=v=>Array.isArray(v)?v:[],fire=e=>e.dispatchEvent(new Event("change",{bubbles:true}));
  if(s.name)$("#g_name",box).value=s.name;{const ec=$("#g_econsent",box);if(ec&&s.econsent!=null)ec.checked=!!s.econsent&&(!jd||s.agree==="terms")}
  A(s.inits).forEach((v,i)=>{const e=q(".initbox")[i];if(e&&v)e.value=v});A(s.fills).forEach((v,i)=>{const e=q(".fillbox")[i];if(e)e.value=v});
  [...new Set(q(".choicebox").map(b=>b.name))].forEach((n,i)=>{const e=q(".choicebox").find(b=>b.name===n&&+b.value===A(s.groups)[i]);if(e){e.checked=true;fire(e)}});
  A(s.opts).forEach((v,i)=>{const e=q(".optbox")[i];if(e&&e.checked!==!!v){e.checked=!!v;fire(e)}});
  A(s.ginits).forEach((v,i)=>{const e=q(".ginit")[i];if(e){e.value=v;e.dataset.at=A(s.gtimes)[i]||""}});prog();
  if(!/^data:image\/png;base64,/.test(s.signature||""))return Promise.resolve();
  return new Promise(ok=>{const im=new Image();im.onerror=()=>ok();im.onload=()=>{ink=false;size();cx.clearRect(0,0,W,H);const z=Math.min(W/im.width,H/im.height);cx.drawImage(im,(W-im.width*z)/2,(H-im.height*z)/2,im.width*z,im.height*z);ink=true;pad.classList.add("inked");if(isTpl)tplMirror(box,sigPng());finBar();ok()};im.src=s.signature})};
 box.__signNow=()=>{
  /* boxes that must be filled in first (change order): show the first one */
  const say=m=>{const o=$(".cp-say");if(o)o.remove();const t=document.createElement("div");t.className="cp-say noprint";t.setAttribute("role","alert");t.style.cssText="position:fixed;left:12px;right:12px;bottom:16px;z-index:2147483100;max-width:520px;margin:0 auto;background:#b3261e;color:#fff;border-radius:10px;padding:14px 16px;font:600 16px Figtree,Arial,sans-serif;text-align:center";t.textContent=m;document.body.appendChild(t);setTimeout(()=>t.remove(),5000)};
  /* required boxes are ticked right in this window, with their own words */
  const un=$$(".needbox",box).filter(b=>!b.checked),unT=b=>{const l=b.closest("label"),cl=t=>String(t||"").replace(/\s+/g," ").trim().slice(0,260);if(l)return cl(l.textContent)||"I agree";
   /* a form's check box: the words right after it, up to the end of the line */
   let at=b.closest(".smt-f")||b,t="";for(let up=0;up<4&&!cl(t);up++){for(let n=at.nextSibling;n&&t.length<260;n=n.nextSibling){if(n.nodeType===1&&/^(P|DIV|TABLE|UL|OL|H\d|BR|HR)$/.test(n.tagName)&&(cl(t)||n.querySelector("input")))break;t+=n.textContent}at=at.parentElement;if(!at||/^(TD|SECTION)$/.test(at.tagName))break}
   return cl(t)||"I agree"};
  if(onlyOpt&&!$$(".optbox",box).some(b=>b.checked)){openTo($(".optbox",box));return say((isCon?"":"Not signed yet. ")+"Tick at least one section that applies.")}
  const nof=$$(".fillbox[data-req]",box).filter(b=>!b.value.trim());if(nof.length){openTo(nof[0]);nof[0].focus();return say((isCon?"":"Not signed yet. ")+"Fill in the highlighted box first.")}
  /* the estimate: every box is initialed where it stands, never from this window */
  if(!jd){const m=$$(".initbox",box).filter(b=>!b.value.trim());if(m.length){openTo(m[0]);return say("Not signed yet. Tap the highlighted box to add your initials"+(m.length>1?" ("+m.length+" boxes left)":"")+".")}}
  const noi=$$(".initbox",box).filter(b=>!b.value.trim()),B="padding:13px 18px;border-radius:8px;font:700 16px Figtree,Arial,sans-serif;cursor:pointer",I="width:100%;box-sizing:border-box;padding:10px;font-size:16px;margin-top:4px;border:1px solid #999;border-radius:6px;background:#fff;color:#111";
  const w=document.createElement("div");w.className="noprint cp-sw";w.style.cssText="position:fixed;inset:0;z-index:2147483200;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px;font:14px Figtree,Arial,sans-serif;color:#111;overflow:auto";
  w.innerHTML=`<div role="dialog" aria-modal="true" style="background:#fff;border-radius:12px;padding:18px;width:520px;max-width:100%;margin:auto"><h2 style="margin:0 0 10px;font-size:20px">${jd?"Customer signature":HL||TF?"Accept and sign":"Accept and sign "+esc(money(total))}</h2>
   <label style="display:block;margin-bottom:10px">Customer's full name<input id="sw_n" autocomplete="off" autocapitalize="words" style="${I}"></label>
   ${noi.length?`<label style="display:block;margin-bottom:10px">Initials (go on the initials line of this document)<input id="sw_i" maxlength="5" autocapitalize="characters" autocomplete="off" style="${I}"></label>`:""}
   ${un.map((b,i)=>`<div style="display:flex;gap:10px;align-items:flex-start;margin-bottom:10px;font-size:15px;line-height:1.4"><input type="checkbox" data-nb="${i}" aria-label="${esc(unT(b))}" style="width:22px;height:22px;flex:none;margin:0"><span style="cursor:pointer" onclick="this.previousElementSibling.click()">${esc(unT(b))}</span></div>`).join("")}
   <canvas id="sw_c" aria-label="Sign here" style="width:100%;height:190px;border:2px solid #1d6b3a;border-radius:8px;touch-action:none;background:#fff;display:block"></canvas>
   <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;color:#555;font-size:13px"><span>Sign above with your finger</span><button type="button" id="sw_k" style="border:0;background:none;color:#1d6b3a;font:600 15px Figtree,Arial,sans-serif;padding:8px;cursor:pointer">Clear</button></div>
   <p style="margin:8px 0 12px;font-size:13px;color:#333;line-height:1.45">${isCon?"Your signature goes in the box of the contract. Press Finish at the end to save it. I agree to the terms and conditions, and to electronic records and signatures.":`By pressing Sign I agree to this ${jd?"document":"estimate, the inventory and the terms"}, and I agree to use electronic records and signatures.`}</p>
   <div id="sw_e" role="alert" style="color:#b3261e;font-weight:600;margin-bottom:8px"></div>
   <div style="display:flex;gap:10px"><button type="button" id="sw_x" style="${B};border:1px solid #999;background:#fff;color:#111">Cancel</button><button type="button" id="sw_s" style="${B};flex:1;border:0;background:#1d6b3a;color:#fff">${isCon?"Save signature":"Sign"}</button></div></div>`;
  document.body.appendChild(w);$("#sw_n",w).value=$("#g_name",box).value;if(noi.length)$("#sw_i",w).value=ini;
  const c=$("#sw_c",w),k=2;c.width=c.clientWidth*k;c.height=c.clientHeight*k;const x=c.getContext("2d");x.lineWidth=2.6*k;x.lineCap=x.lineJoin="round";x.strokeStyle="#111";let dn=false,len=0,l=null;
  const pt=e=>{const q=c.getBoundingClientRect();return [(e.clientX-q.left)*k,(e.clientY-q.top)*k]};
  c.onpointerdown=e=>{e.preventDefault();try{c.setPointerCapture(e.pointerId)}catch(_){}dn=true;l=pt(e)};c.onpointermove=e=>{if(!dn)return;const q=pt(e);x.beginPath();x.moveTo(...l);x.lineTo(...q);x.stroke();len+=Math.hypot(q[0]-l[0],q[1]-l[1]);l=q};c.onpointerup=c.onpointercancel=()=>{dn=false};
  const shut=()=>w.remove();$("#sw_x",w).onclick=shut;$("#sw_k",w).onclick=()=>{x.clearRect(0,0,c.width,c.height);len=0};
  $("#sw_s",w).onclick=async()=>{const er=$("#sw_e",w),b=$("#sw_s",w),n=$("#sw_n",w).value.trim();er.textContent="";
   if(n.length<3)return er.textContent="Type the full name.";if(noi.length&&!$("#sw_i",w).value.trim())return er.textContent="Type the initials.";if($$("[data-nb]",w).some(b=>!b.checked))return er.textContent="Tick the box above first.";if(len<60*k)return er.textContent="Draw the signature in the box.";
   un.forEach(b=>{b.checked=true;b.dispatchEvent(new Event("change",{bubbles:true}))});
   $("#g_name",box).value=n;noi.forEach(i=>{i.value=$("#sw_i",w).value.trim().toUpperCase()});{const ga=$("#g_agree",box);if(ga)ga.checked=true}{const ec=$("#g_econsent",box);if(ec)ec.checked=true}
   ink=false;size();cx.clearRect(0,0,W,H);const z=Math.min(W/c.width,H/c.height);cx.drawImage(c,(W-c.width*z)/2,(H-c.height*z)/2,c.width*z,c.height*z);ink=true;pad.classList.add("inked");$("#g_err",box).innerHTML="";
   if(isCon){if(isTpl)tplMirror(box,sigPng());shut();finBar();box.dispatchEvent(new Event("cp:edit"));return}
   b.disabled=true;b.textContent="Saving…";await doSign();
   const g=box.isConnected&&$("#g_err",box);if(g&&g.textContent.trim()){er.textContent=g.textContent.replace(/Then press .*$/,"").replace(/^Not signed yet/,"Not signed yet. ").trim();b.disabled=false;b.textContent="Sign"}else{shut();window.scrollTo(0,0)}}};
}

function reserveUI(box,d,opt,dep){
 const card=$("#cp-res",box),slot=$("#g_checkout",box),rerr=m=>{$("#g_rerr",box).innerHTML=`<div class="cp-err">${esc(m)}</div>`};
 /* like Smart Moving: the customer accepts the Payment Authorization and Card-on-File Terms before the card form opens;
    the server files the accepted terms on the job (crm_pay_auth) when the payment form is requested */
 const pt=d.pay_terms;
 if((d.signatures||[]).some(g=>g.doc_id==="payment-authorization"))window.__cpAuth=true;
 if(pt&&pt.body&&!window.__cpAuth){
  const safe=String(pt.body).replace(/<script[\s\S]*?<\/script>/gi,"").replace(/ on\w+="[^"]*"/gi,"");
  slot.innerHTML=`<details class="cp-sec" style="margin:0 0 10px"><summary>${esc(pt.title)}<small style="margin-left:auto">Tap to read</small></summary><div class="cp-in cp-docbody" style="font-size:13px">${safe}</div></details>
   <label class="cp-agree"><input type="checkbox" id="g_payauth"><span>I have read and accept the ${esc(pt.title)}, and I authorize ${esc((d.company||{}).name||"the company")} to charge my card for the ${money(dep)} deposit.</span></label>
   <button class="cp-btn pri full" id="g_paygo" type="button" style="margin-top:12px" disabled>Continue to payment</button>`;
  const cb=$("#g_payauth",box),gb=$("#g_paygo",box);cb.onchange=()=>{gb.disabled=!cb.checked};
  gb.onclick=()=>{if(!cb.checked)return;window.__cpAuth=true;reserveUI(box,d,opt,dep)};return}
 if(!(opt.reserveEmbed&&d.stripe_pk)){slot.innerHTML=`<button class="cp-btn pri full" id="g_reserve" type="button">Pay the ${money(dep)} deposit</button><p class="cp-sm" style="margin:8px 0 0">Secure card payment by Stripe.</p>`;
  const rb=$("#g_reserve",box);rb.onclick=async()=>{const w=window.open("","stripe_reserve","width=520,height=760");rb.disabled=true;
   try{const u=await opt.reserve();if(w&&!w.closed)w.location.href=u;else location.href=u;setTimeout(()=>{rb.disabled=false},5000)/* closed the card window or came back: can try again */}catch(e){if(w&&!w.closed)w.close();rerr(friendly(e));rb.disabled=false}};return}
 slot.innerHTML='<div class="cp-skel"></div><div class="cp-skel" style="width:70%"></div>';
 (async()=>{try{if(!window.Stripe)await new Promise((ok,no)=>{const sc=document.createElement("script");sc.src="https://js.stripe.com/v3/";sc.onload=ok;sc.onerror=()=>no(new Error("The payment form could not load. Please try again."));document.head.appendChild(sc)});
  slot.innerHTML="";
  const co=await window.Stripe(d.stripe_pk).initEmbeddedCheckout({fetchClientSecret:opt.reserveEmbed,onComplete:()=>{try{co.destroy()}catch(_){}card.outerHTML='<div class="cp-ok"><b>Thank you! Your spot is reserved.</b><br>We received your deposit. Your moving consultant will contact you shortly about booking details and packing. A copy of your signed agreement is on its way to your email.</div>'}});
  co.mount("#g_checkout")}catch(e){slot.innerHTML="";rerr(friendly(e))}})();
}

/* Dec 29, 2026 (Daniel): the mover signs his own boxes of a signed contract on the customer's page, on the phone the customer just signed on.
   Boxes 1 (pickup), 3 (pre-authorized delivery) and 5 (delivery) are the mover's, box 4 is the customer's own signature at delivery. They work before the
   contract is signed too (early): then they wait with the document, can be drawn again, and join the contract when the customer signs it. Saved by crm_portal_mover_sign in crm_box_signs, the same place as the office's "sign in person". */
const crewMode=()=>{try{return new URLSearchParams(location.search).get("c")==="1"}catch(_){return false}};
const crewMe=()=>{try{return (JSON.parse(localStorage.getItem("crew_cache")||"{}")||{}).me||""}catch(_){return ""}};
async function moverBoxes(box,docId,cust,early){
 let slots=$$("[data-mbox]",box);const tok=window.__estPortal;
 if(!slots.length){ /* the text copy of a contract has no boxes of its own: the mover gets a small card under the document */
  const host=$("#pdocs",box)||box,card=document.createElement("div");card.style.cssText="margin:16px auto;max-width:1140px;box-sizing:border-box;padding:14px;border:1px solid #d9d4cf;border-radius:10px;background:#fff";
  const bx=(i,t)=>`<div style="margin-top:10px"><div style="font:600 13px Figtree,Arial,sans-serif;margin-bottom:4px">${t}</div><div data-mbox="${i}" style="display:flex;align-items:center;justify-content:center;position:relative;height:74px;background:#f9f6f6;border-bottom:1px solid #b5b5b5;font:600 13px Figtree,Arial,sans-serif"></div></div>`;
  card.innerHTML=`<div style="font:700 16px Figtree,Arial,sans-serif">Mover and delivery signatures</div>${bx(1,"Movers signature, at pickup")}${bx(4,"Customer signature, at delivery")}${bx(5,"Movers signature, at delivery")}`;host.after(card);slots=$$("[data-mbox]",card);
  if(!document.getElementById("mbox-css"))document.head.insertAdjacentHTML("beforeend",'<style id="mbox-css">[data-mbox] img{position:absolute;left:4px;bottom:3px;max-height:64px;max-width:calc(100% - 8px);mix-blend-mode:multiply}[data-mbox] .tm{position:absolute;right:4px;bottom:1px;font:normal 10px Arial,sans-serif;color:#444}[data-mbox] em{font-style:normal}</style>')}
 const SAY={1:"Movers signature: tap to sign",2:"Customer will not be present at the delivery: tap to sign",3:"Movers signature: tap to sign",4:"Customer signature at delivery: tap to sign",5:"Movers signature at delivery: tap to sign"},CU=b=>b===2||b===4;
 let HAVE={};const fill=r=>{const by={};(r.boxes||[]).forEach(x=>by[x.box]=x);HAVE=by;slots.forEach(s=>{const b=+s.dataset.mbox,x=by[b];
   if(b===2){const p=s.closest(".smt-p"),o=p&&$(".optbox",p);if(early&&o)o.checked=!!x;if(p&&(x||early))p.classList.toggle("on",!!x);if(p&&!x&&$(".was",p))return;const w=p&&x&&$(".was",p);if(w)w.remove()}
   if(x){s.classList.add("on");if(early&&r.open){s.setAttribute("role","button");s.tabIndex=0;s.style.cursor="pointer";s.title="Tap to sign again";s.onclick=()=>pad(b)}else{s.removeAttribute("role");s.style.cursor="";s.title="";s.onclick=null}s.innerHTML=`<img src="${esc(x.img)}" alt="${CU(b)?"Customer":"Mover"} signature">${window.smDocStamp?`<i class="tm" data-skip="1">${esc(window.smDocStamp(x.at,true))}</i>`:""}`}
   else if(r.open){s.classList.remove("on");s.setAttribute("role","button");s.tabIndex=0;s.style.cursor="pointer";s.innerHTML=`<span data-skip="1" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:0 6px;line-height:1.2;font:700 13px Figtree,Arial,sans-serif;color:${CU(b)?"#1d4f91":"#1d6b3a"}">${SAY[b]}</span>`;s.onclick=()=>pad(b)}
   s.onkeydown=e=>{if(s.onclick&&(e.key==="Enter"||e.key===" ")){e.preventDefault();s.onclick()}}})};
 const pad=b=>{const w=document.createElement("div");w.className="noprint";w.style.cssText="position:fixed;inset:0;z-index:2147483200;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px;font:14px Figtree,Arial,sans-serif;color:#111";
  w.innerHTML=`<div style="background:#fff;border-radius:10px;padding:18px;width:460px;max-width:100%"><h2 style="margin:0 0 4px;font-size:18px">${b===2?"Customer will not be present at the delivery":b===4?"Customer signature (delivery)":"Movers signature"+(b===1?"":" (delivery)")}</h2><p style="margin:0 0 10px;color:#555;font-size:13px">${b===2?"The customer signs here to accept the delivery without being there.":b===4?"The customer signs here to accept the delivery of the shipment.":"The mover signs here."} Today's date and time are saved with it.</p>
   <label style="display:block;margin-bottom:8px">${CU(b)?"Customer's":"Mover's"} full name<input id="mb_n" autocomplete="off" value="${esc(CU(b)?cust||"":crewMode()?crewMe():"")}" style="width:100%;box-sizing:border-box;padding:9px;font-size:16px;margin-top:4px"></label>
   <canvas id="mb_c" style="width:100%;height:170px;border:1px solid #999;border-radius:6px;touch-action:none;background:#fff;display:block"></canvas><div id="mb_e" style="color:#b3261e;min-height:18px;margin-top:6px;font-size:13px"></div>
   <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">${early&&HAVE[b]?`<button type="button" id="mb_d" style="padding:11px 16px;border-radius:8px;border:1px solid #b3261e;background:#fff;color:#b3261e;font:600 15px Figtree,Arial,sans-serif;cursor:pointer;margin-right:auto">Remove signature</button>`:""}<button type="button" id="mb_x" style="padding:11px 16px;border-radius:8px;border:1px solid #999;background:#fff;color:#111;font:600 15px Figtree,Arial,sans-serif;cursor:pointer">Cancel</button><button type="button" id="mb_k" style="padding:11px 16px;border-radius:8px;border:1px solid #999;background:#fff;color:#111;font:600 15px Figtree,Arial,sans-serif;cursor:pointer">Clear</button><button type="button" id="mb_s" style="padding:11px 16px;border-radius:8px;border:1px solid #1d6b3a;background:#1d6b3a;color:#fff;font:700 15px Figtree,Arial,sans-serif;cursor:pointer">Save signature</button></div></div>`;
  document.body.appendChild(w);const c=$("#mb_c",w),k=2;c.width=c.clientWidth*k;c.height=170*k;const x=c.getContext("2d");x.lineWidth=2.4*k;x.lineCap=x.lineJoin="round";x.strokeStyle="#111";let dn=false,len=0,l=null;
  const pt=e=>{const q=c.getBoundingClientRect();return [(e.clientX-q.left)*k,(e.clientY-q.top)*k]};
  c.onpointerdown=e=>{e.preventDefault();try{c.setPointerCapture(e.pointerId)}catch(_){}dn=true;l=pt(e)};c.onpointermove=e=>{if(!dn)return;const q=pt(e);x.beginPath();x.moveTo(...l);x.lineTo(...q);x.stroke();len+=Math.hypot(q[0]-l[0],q[1]-l[1]);l=q};c.onpointerup=c.onpointercancel=()=>{dn=false};
  const dl=$("#mb_d",w);if(dl)dl.onclick=async()=>{dl.disabled=true;try{fill(await restCall("crm_portal_mover_sign",{token:tok,p:{action:"clear",doc:docId,box:b}},false));w.remove()}catch(ex){dl.disabled=false;$("#mb_e",w).textContent=friendly(ex)}};
  $("#mb_x",w).onclick=()=>w.remove();$("#mb_k",w).onclick=()=>{x.clearRect(0,0,c.width,c.height);len=0};
  $("#mb_s",w).onclick=async e=>{const er=$("#mb_e",w),n=$("#mb_n",w).value.trim();if(n.length<3)return er.textContent="Type the full name.";if(len<60*k)return er.textContent="Please draw the signature.";
   const o=document.createElement("canvas");o.width=c.width;o.height=c.height;const ox=o.getContext("2d");ox.fillStyle="#fff";ox.fillRect(0,0,o.width,o.height);ox.drawImage(c,0,0);
   const bt=e.currentTarget;bt.disabled=true;bt.textContent="Saving…";try{const rr=await restCall("crm_portal_mover_sign",{token:tok,p:{action:"sign",doc:docId,box:b,name:n,signature:o.toDataURL("image/png"),ua:navigator.userAgent}},false);fill(rr);w.remove();if(crewMode()&&b===4&&!(rr.boxes||[]).some(x=>x.box===5))pad(5)}catch(ex){bt.disabled=false;bt.textContent="Save signature";er.textContent=friendly(ex)}}};
 try{const r0=await restCall("crm_portal_mover_sign",{token:tok,p:{doc:docId}},false);fill(r0);
  /* opened from the movers' phone app: the next signature is asked for right away */
  if(crewMode()&&r0&&r0.open){const has=n=>(r0.boxes||[]).some(x=>x.box===n),dl=new URLSearchParams(location.search).get("dl")==="1",nx=dl?(has(4)?(has(5)?0:5):4):has(1)||!r0.signed?0:1;if(nx)pad(nx)}}catch(_){}
}
/* office pop-ups keep the old renderer; the customer page gets the phone layout */
const conBody=b=>String(b||"").replace(/Initials: @CustomerInitials \| Date: @ValuationDate \| /g,"").replace(/(^|\n)Initial[ \t]*\n\s*Customer Initial[ \t]*\n\s*/g,"$1( ) ").replace(/(\n\( \) [^\n]+)\n+(?=\( \) )/g,"$1\n");
const viBox=box=>$$(".smt .initbox",box).find(b=>{const w=b.closest(".initials-wrapper");return w&&/valuation/i.test(w.textContent)});
/* one tap fills the empty box with the customer's initials and notes the time; a second tap lets them type others */
function tapInitials(box,ini){$$(".initbox:not([disabled]),.inisame:not([disabled])",box).forEach(b=>{b.placeholder="Tap to initial";b.readOnly=!!ini;b.style.cursor="pointer";b.autocapitalize="characters";b.autocomplete="off";
  const lab=(b.closest(".initials-wrapper")||b.closest("label")||b).textContent.replace(/\s+/g," ").trim();b.setAttribute("aria-label","Tap to initial. "+lab.slice(0,120));
  const tap=()=>{if(b.value.trim()){b.readOnly=false;return}if(!ini){b.readOnly=false;return}b.value=ini;b.dispatchEvent(new Event("input",{bubbles:true}));b.readOnly=true;b.blur()};
  b.addEventListener("input",()=>{b.dataset.at=b.value.trim()?new Date().toISOString():"";const m=b.closest(".cp-miss");if(m&&b.value.trim())m.classList.remove("cp-miss")});
  b.addEventListener("click",tap);b.addEventListener("keydown",e=>{if(b.readOnly&&(e.key==="Enter"||e.key===" ")){e.preventDefault();tap()}})})}
window.crmTapInitials=tapInitials;
function askInitials(box,ini,btnCls){[...new Set($$(".choicebox",box).map(b=>b.name))].forEach((n,k)=>{const L=$$(".choicebox",box).filter(b=>b.name===n),w=document.createElement("div");w.className="cp-gi";
  w.innerHTML=`<span>Your initials for this choice</span><input type="text" class="ginit" maxlength="5" autocapitalize="characters" autocomplete="off" aria-label="Your initials for this choice" placeholder="Initials">${ini?`<button type="button" data-skip="1" class="${btnCls}">Tap to initial: ${esc(ini)}</button>`:""}`;
  const at=()=>{const c=L.find(b=>b.checked)||L[L.length-1];c.closest(".chk").after(w)};at();const inp=$("input",w),bt=$("button",w);
  L.forEach(b=>b.addEventListener("change",()=>{inp.value="";delete inp.dataset.at;at()}));inp.addEventListener("input",()=>{inp.dataset.at=new Date().toISOString()});
  if(bt)bt.onclick=()=>{inp.value=ini;inp.dataset.at=new Date().toISOString();inp.dispatchEvent(new Event("change",{bubbles:true}))}});
}
/* a contract signed in person on the office device asks for the same initials as the customer's own page */
function inPersonContract(box,d,opt){
 if(!document.getElementById("cp-gi-css"))document.head.insertAdjacentHTML("beforeend",'<style id="cp-gi-css">.cp-gi{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:2px 0 14px 30px;font-size:14px;font-weight:600}.cp-gi input{width:92px;height:38px;font-size:16px;text-align:center;text-transform:uppercase}</style>');
 OLD(box,d,{...opt,doc:{...opt.doc,body:conBody(opt.doc.body)},sign:async p=>{const g=$$(".ginit",box),gnm=[...new Set($$(".choicebox",box).map(b=>b.name))],no=g.find((b,k)=>!b.value.trim()&&$$(".choicebox",box).some(c=>c.name===gnm[k]&&c.checked));
  if(g.length)p.answers={...(p.answers||{}),ginits:g.map(b=>b.value.trim().toUpperCase()),gtimes:g.map(b=>b.dataset.at||"")};
  return opt.sign(p)}});
 askInitials(box,String(d.customer_name||"").replace(/\([^)]*\)/g," ").split(/\s+/).map(w=>(w.match(/\p{L}/u)||[""])[0]).join("").toUpperCase().slice(0,4),"btn sm")}
renderPortal=function(box,d,opt){if(opt&&opt.inPerson&&opt.doc&&/contract$/.test(opt.doc.id||"")&&opt.doc.id!=="storage-contract"&&!docSig(d,opt.doc))return inPersonContract(box,d,opt);if((opt&&opt.inPerson)||!window.__estPortal)return OLD(box,d,opt);css();return render(box,d,opt,window.__cpType||{})};
/* Dec 29, 2026: the Finish step of contracts (finish.js): saved as started until the customer presses Finish, for the total on the screen */
if(typeof window.cpFinishWrap==="function")renderPortal=window.cpFinishWrap(renderPortal);

function skeleton(){css();$("#root").innerHTML=`<div class="cp"><div class="cp-bar"><img src="logo-black.svg" alt=""><div class="cp-co">${esc((SET.company||{}).name||"")}<small>Loading your estimate…</small></div></div><div class="cp-wrap"><div class="cp-card cp-hero" style="min-height:220px"><div class="cp-skel" style="width:40%;opacity:.5"></div><div class="cp-skel" style="height:40px;width:55%;opacity:.5"></div><div class="cp-skel" style="width:70%;opacity:.5"></div></div><div class="cp-card"><div class="cp-skel"></div><div class="cp-skel" style="width:80%"></div><div class="cp-skel" style="width:60%"></div></div></div></div>`}

async function start(token){
 if(window.__cpStarted)return;window.__cpStarted=true;skeleton();
 const call=async(action,p)=>{const go=()=>restCall("crm_portal",{token,action,p:p||{}},false);
  /* a busy moment on the server can cancel the request (3 s limit for visitors); a cancelled sign rolled back, so try once more */
  const busy=e=>/statement timeout|connection dropped|Failed to fetch|NetworkError|timed? ?out|schema cache/i.test(String(e&&e.message||e));
  for(let i=0;;i++){try{return await go()}catch(e){
   if(/sign/.test(action)&&/already signed/i.test(String(e&&e.message||e)))return await restCall("crm_portal",{token,action:"get",p:{}},false);
   if(i>=3||!busy(e))throw e;await new Promise(r=>setTimeout(r,700*(i+1)))}}};let d,did=null,vo=false;try{const q=new URLSearchParams(location.search);did=q.get("d");vo=q.get("v")==="1"}catch(_){}
 const tp=(window.__estType||restCall("crm_portal_type",{token},false)).catch(()=>({}));
 let OPTS=[];const op=did?Promise.resolve([]):restCall("crm_portal_options",{token},false).catch(()=>[]);
 try{try{d=await (window.__estGet||call("get"))}catch(e0){d=await call("get")}}catch(e){$("#root").innerHTML=`<div class="cp"><div class="cp-wrap"><div class="cp-card"><h2>Estimate</h2><div class="cp-err">${esc(friendly(e))}</div><p class="cp-sm">Call ${esc((SET.company||{}).phone||"")} and we will help.</p></div></div></div>`;return}
 try{window.__cpType=await Promise.race([tp,new Promise(r=>setTimeout(()=>r({}),2500))])||{}}catch(_){window.__cpType={}}
 /* Smart Moving's page for the document on screen. smdoc.js draws it and loads later on this same page. If either is missing the CRM's own text is shown. */
 {const hr=(d.estimate||{}).method==="hourly",main=x=>/^(binding|nonbinding|local)-estimate$/.test(x),
   ids=did?[did]:[...new Set((d.docs||[]).filter(x=>x&&x.active!==false&&x.stage!=="job").map(x=>hr&&main(x.id||"")?"local-estimate":x.id||""))].filter(x=>TPL_OK.test(x));
  if(!did&&hr&&!ids.length)ids.push("local-estimate");window.__cpTpl={};
  const ready=(async()=>{for(let i=0;i<60&&!window.smDocSheet;i++)await new Promise(r=>setTimeout(r,100))})(),wait=new Promise(r=>setTimeout(()=>r(null),6000));
  await Promise.all(ids.filter(x=>TPL_OK.test(x)).map(async id=>{try{const t=await Promise.race([Promise.all([restCall("crm_portal_tpl",{token,doc:id},false),ready]).then(x=>x[0]),wait]);
   if(t&&t.body){window.__cpTpl[id]=t;if(!did&&main(id))window.__cpTpl["binding-estimate"]=window.__cpTpl["nonbinding-estimate"]=window.__cpTpl["local-estimate"]=t}}catch(_){}}))}
 const okOpt=x=>{OPTS=Array.isArray(x)?x:[]};let late=false;await Promise.race([op.then(okOpt),new Promise(r=>setTimeout(()=>{late=true;r()},2500))]);
 const draw=()=>{if(!d.options)d.options=OPTS;
  if(did){const jd=(d.job_docs||[]).find(x=>x.id===did)||((d.signatures||[]).find(g=>g.doc_id===did)||{}).doc;
   if(!jd){$("#root").innerHTML=`<div class="cp"><div class="cp-wrap"><div class="cp-card"><h2>Document</h2><div class="cp-err">This document is not available. Please contact us.</div></div></div></div>`;return}
   document.title=jd.title+" #"+d.quote_number;renderPortal($("#root"),d,{doc:jd,viewOnly:vo,sign:async payload=>{d=await call("doc_sign",payload);draw()}});return}
  document.title="Estimate #"+d.quote_number+" · "+((d.company||{}).name||"");
  renderPortal($("#root"),d,{reserveEmbed:async()=>{const x=await call("reserve",{embedded:"true",auth:window.__cpAuth?"true":"",ua:navigator.userAgent});return x.client_secret},reserve:async()=>{const x=await call("reserve",{auth:window.__cpAuth?"true":"",ua:navigator.userAgent});return x.reserve_url},sign:async payload=>{d=await call("sign",payload);draw()}})};
 draw();if(late)op.then(x=>{if(Array.isArray(x)&&x.length>1&&!d.signed_at&&window.scrollY<200){d.options=OPTS=x;draw()}});
 /* customer picks another price option before signing */
 document.addEventListener("click",async ev=>{const b=ev.target.closest&&ev.target.closest("[data-cpopt]");if(!b||did)return;ev.preventDefault();
  $$("[data-cpopt]").forEach(x=>x.disabled=true);const was=b.textContent;b.textContent="Updating your estimate…";
  try{d=await restCall("crm_portal_option_pick",{token,p_id:b.dataset.cpopt},false);OPTS=d.options||[];draw();try{const c=document.getElementById("cp-opt");if(c)c.scrollIntoView({block:"start",behavior:"smooth"})}catch(_){}}
  catch(e){$$("[data-cpopt]").forEach(x=>x.disabled=false);b.textContent=was;const o=b.parentNode.querySelector(".cp-err");if(o)o.remove();b.insertAdjacentHTML("afterend",`<div class="cp-err">${esc(friendly(e))}</div>`)}});
 /* customer picks another valuation option before signing (Customer Service thread): its price goes on the estimate */
 document.addEventListener("click",async ev=>{const b=ev.target.closest&&ev.target.closest("[data-cpval]");if(!b||did)return;ev.preventDefault();
  b.disabled=true;const was=b.textContent;b.textContent="Updating your estimate…";
  try{d=await restCall("crm_portal_valuation",{token,p:{name:b.dataset.cpval}},false);draw();try{window.scrollTo({top:(document.getElementById("cp-val")||{}).offsetTop||0,behavior:"smooth"})}catch(_){}}
  catch(e){b.disabled=false;b.textContent=was;b.insertAdjacentHTML("afterend",`<div class="cp-err">${esc(friendly(e))}</div>`)}});
 /* print the whole thing: open folded sections first */
 window.addEventListener("beforeprint",()=>$$(".cp details").forEach(x=>{x.dataset.wasOpen=x.open?"1":"";x.open=true}));
 window.addEventListener("afterprint",()=>$$(".cp details").forEach(x=>{x.open=x.dataset.wasOpen==="1"}));
}
window.crmPortalStart=start;
if(window.__estPortal)start(window.__estPortal);
})();
