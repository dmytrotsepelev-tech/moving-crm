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
/* The tabs of a job except Estimate and Accounting (sm_reference opportunity_sales, _files, _storage, _profitability, _claims). Our own extras sit on free places of SmartMoving's rows. */
(()=>{const s=document.createElement("style");s.id="sl_job_css";const D=':root[data-ui="dark"]';s.textContent=`
#view .st-card h3 svg{width:14px;height:14px;flex:none}#view .st-card h3 .st-lnk svg{width:16px;height:16px}
#view .st-kv .st-crew{display:flex;gap:14px}#view .st-crew>span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}#view .st-crew svg{width:14px;height:14px;margin:0;position:static}
#view .st-cb .st-row{border:0}
#view .st-cb .cr-r{padding:0;font-size:12px;row-gap:6px}#view .st-cb .cr-u{margin-left:0}
@media(min-width:801px){#view .st-cb:has(>#st_body:first-child){padding:19px 20px 0}#view .st-cb:has(>#st_body:first-child)>textarea{display:block;padding:0;height:60px;resize:none}#view .st-cb:has(>#st_body:first-child)>.st-row:last-of-type{min-height:53px;margin:19px 0 0;padding:6px 0;box-sizing:border-box}}
#view .st-filt .af-b{margin:0;flex-wrap:nowrap}#view .st-filt .af-b input{width:200px;min-width:120px;height:34px;min-height:0;padding:4px 10px;font-size:14px;margin:0;box-sizing:border-box}#view .st-filt>b{margin-right:16px!important}#view .st-filt>.st-chip:first-of-type{margin-left:auto}
@media(max-width:700px){#view .st-filt .af-b{flex:none}#view .st-filt .af-b input{width:150px}}
#view .jt .jt-in em:last-child{padding:4px 8px}
#view .pj .kp .card{padding:20px 24px 8px;min-height:107px;height:107px;box-sizing:border-box}#view .pj .ks{margin-top:-3px;line-height:16px;font-size:11.500px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#view .pj .kp .kv{margin-top:4px}
#view .pj .tw table{border:0;box-shadow:none;outline:0}#view .pj .tw{border:0;box-shadow:none}#view .pj .tw thead th,#view .pj .tw tbody td{padding:7px 8px!important}#view .pj .tw tbody tr:first-child td{height:45px;vertical-align:middle}
#view .pj .chipb{height:29px;padding:5px 8px;box-sizing:border-box}
#view .pj .chipb[disabled],#view .pj .rb[disabled]{opacity:.6;cursor:default}
@media(min-width:1101px){#view .pj .tw table{table-layout:fixed}#view .pj .tw :is(th,td){overflow-wrap:anywhere}#view .pj .tw th:nth-child(1),#view .pj .tw th:nth-child(2){width:14.3%}#view .pj .tw th:nth-child(3),#view .pj .tw th:nth-child(4),#view .pj .tw th:nth-child(7){width:9.5%}#view .pj .tw th:nth-child(6){width:11.8%}#view .pj .tw th:nth-child(8){width:33px}}
.st-dr .st-2{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}.st-dr .st-2 #fd_tw>button{margin-top:36px}@media(max-width:480px){.st-dr .st-2{grid-template-columns:minmax(0,1fr)}.st-dr .st-2 #fd_tw>button{margin-top:0}}
.pjp{width:min(525px,100vw)!important}.pjbg{background:rgba(0,0,0,.4)}.pjp .ph{min-height:62px;box-sizing:border-box;padding:16px 25px;font-size:20px;line-height:30px}.pjp .ph button{font-size:30px;font-weight:300;line-height:30px}.pjp .pb{padding:20px 25px}.pjp .pb label{font-size:14px;font-weight:600;line-height:20px;letter-spacing:.32px}.pjp .pb :is(select,input,textarea){font-size:16px;font-weight:400;min-height:47px;padding:8px 16px;border-radius:3px;box-sizing:border-box}.pjp .pb .dl{border-radius:3px}.pjp .pf{min-height:79px;box-sizing:border-box;padding:16px;align-items:center;background:var(--panel2)}.pjp .pf button{font-size:16px;font-weight:500;line-height:24px;min-height:45px;padding:9px 16px;border-radius:3px}.pjp .pf button:not(.go){background:none;border-color:transparent;color:var(--link)}
${D} #view .jt .jt-tile.doc{background:#2a2a2a;border-color:#505050}${D} #view .jt .jt-tile.doc :is(.nm,svg){color:rgba(255,255,255,.8)}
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
