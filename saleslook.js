/* Sales pages, styles only: the sizes and colors measured on SmartMoving's Sales pages (light theme, 2026-12-28; sm_reference look3:sales_*). */
(()=>{const s=document.createElement("style");s.id="sl_css";const L=':root:not([data-ui="dark"])';s.textContent=`
#view .sd .smt .hm-q{width:16px;height:16px;font-size:11px}
#view .sd .smt-i{background:rgba(0,0,0,.05)}:root[data-ui="dark"] #view .sd .smt-i{background:rgba(255,255,255,.05)}
${L} #view .sd .smt-g :is(.smt-v,.smt-i){color:#65c87a}${L} #view .sd .smt-t :is(.smt-v,.smt-i){color:#74d5c8}
${L} #view .sd :is(.smh,.smo-l,.smact td:first-child){color:#5c5c5c}
#view .sd .smact td:not(:first-child),#view .sd .smo b{color:var(--text);opacity:.74}
@media(min-width:801px){#view .sd .smrow:not(.smrow2){grid-template-columns:1382fr 1361fr}#view .sd .smrow>.smcard{min-height:345px;height:345px;box-sizing:border-box}#view .sd .smh{height:50px;box-sizing:border-box;padding-top:0;padding-bottom:0;align-items:center}#view .sd .smrow2>.smcard{height:366px}}
@media(min-width:1300px){#view .sd .smog .smo-i{width:48px;height:48px}#view .sd .smog .smo-i svg{width:28px;height:28px}}
@media(min-width:801px) and (max-width:1500px){#view .sd-rep>span{display:none}}
@media(max-width:700px){#view .sd .smt .hm-q{display:none}}
`;document.head.appendChild(s)})();
/* Lists: New Leads, My Leads, Follow-ups, Sales Goals. Column widths and places from SmartMoving's own lists (sm_reference leads, followups, diff2:*), light colors from look3:home_customers and look3:shared:status_labels. */
(()=>{const s=document.createElement("style");s.id="sl_lists";const L=':root:not([data-ui="dark"])',
 W=(t,a)=>a.map((w,i)=>w?`#view .ll-wrap table.${t} thead tr:not(.ll-bulk)>th:nth-child(${i+1}){min-width:${w}px;box-sizing:border-box}`:"").join("");
s.textContent=W("ll-my",[58,89,148,162,163,74,165,115,115,102,310,85,111,121,170,93,149,128])+W("ll-new",[58])+W("ll-fu",[58,89,118,158,258,362,127,126,115,121,157])+`
#view .ll-wrap .ll-t th.ck{min-width:58px;box-sizing:border-box}#view .ll-wrap .ll-t .ck input{display:block}
#view .ll-wrap .ll-t.ll-fu td.fu-m,#view .ll-wrap .ll-t.ll-fu thead tr:not(.ll-bulk)>th:last-child{min-width:58px;box-sizing:border-box}
#view .fu-k{border:0;background:none;color:var(--link);font-size:18px;line-height:24px;width:30px;height:32px;padding:0;cursor:pointer}
#view .ll-wrap .ll-bar .ll-sb{order:3;margin-left:auto}#view .ll-wrap .ll-bar .lc-b{order:2;margin-left:0}
#view .ll-wrap .ll-bulk th{height:48px!important}
#view .ll-tw.ll-old tbody{opacity:.5}#view .ll-wrap .ll-un svg{vertical-align:middle}
.ll-menu button{padding:8px 12px}.ll-menu button:focus{background:var(--panel2);outline:none}
${L} #view .ll-wrap .ll-side button.on{border-left-color:#306eba}${L} #view .ll-wrap .ll-pg button.on{background:#306eba;border-color:#306eba;color:#fff}
${L} #view .ll-wrap .ll-b.lt{background:rgba(0,0,0,.05);color:rgba(0,0,0,.64)}
${L} #view .subtabs [data-t=goals]::after{background:#b3d5ff}
#view .cards~.cols .bars>div>span{min-height:14px}
@media(min-width:801px){#view .ll-wrap .ll-tw{max-height:max(320px,calc(100vh - 358px))}#view .ll-wrap .ll-pg{padding:16px 0 0}#view .ll-wrap.ll-nw .ll-bar{padding-bottom:5px}#view .ll-wrap.ll-nw .ll-tw{max-height:max(320px,calc(100vh - 335px))}}
@media(max-width:800px){#view .filters:has(>[data-act=sxmonth]){display:flex;flex-wrap:wrap;align-items:center;gap:8px}#view .filters>[data-act=sxmonth]{width:40px;flex:none;justify-content:center}#view .ll-wrap .ll-bar .ll-sb{margin-left:0;width:100%}#view .ll-wrap .ll-bar .ll-sb input{width:100%}#view .ll-wrap .ll-side button{border-left:0}#view .ll-wrap .ll-t thead th:nth-child(n){min-width:0}}
`;document.head.appendChild(s)})();
