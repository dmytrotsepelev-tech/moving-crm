/* Smart Moving's look on every main page (Dec 26, 2026). Sizes are the ones measured on Smart Moving's own pages for leads.js:
   light 32 px page titles without a small line above them, and quiet table headers. Phones get Smart Moving's one-row top bar;
   Password, Sign out and Dark Mode are in the round account menu, as on a computer. The top bar and menu are put in place as soon as the
   page is drawn instead of up to 1.5 seconds later. Fleet & GPS and Time Tracker keep their own look. Loads last. */
(function(){
"use strict";
const own=["fleet","tracker","motivesetup"].map(r=>`:not([data-cur="${r}"])`).join(""),V="#view"+own;
const s=document.createElement("style");s.textContent=`
${V} .ph .kick,${V}>.ins-head .kick,${V} .ins-head .kick{display:none}
${V} .ph h1,${V} .ins-head h1{font-size:32px;font-weight:300;line-height:42px;letter-spacing:0}
${V}>.ph{align-items:center}
${V} table.tight th{font-size:12px;font-weight:500;line-height:18px;letter-spacing:0;color:var(--text);background:var(--panel2)}
${V} table.tight td{font-size:14px;line-height:21px}
@media(max-width:900px){
#top.hm-top>#mode,#top.hm-top>#themebtn,#top.hm-top>.mut.sml{display:none!important}
#top.hm-top{flex-wrap:nowrap}#top.hm-top.xsearch{flex-wrap:wrap}#top.hm-top>.sp{flex:1}
#top.hm-top #brand{font-size:0;gap:0!important}#top.hm-top #x_topbar .xib{min-width:34px;min-height:36px}
${V} .ph h1,${V} .ins-head h1,.ll-ttl{font-size:26px;line-height:34px}
.ins-list td:nth-child(4){min-width:300px}
.ll-side{padding-top:0}.ll-wrap{min-height:0;align-content:start}
}`;document.head.appendChild(s);
const now=()=>{for(const f of [window.crmTopBar,window.crmTopPatch])try{f&&f()}catch(_){}};
now();const r=document.getElementById("root");if(r)new MutationObserver(now).observe(r,{childList:true});
})();
