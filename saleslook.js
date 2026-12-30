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
/* Sales tab (look3:sales:job_sales, log_call): content 1452 = 1083 + 24 + 345; the follow-up line, Log a Call, the follow-up card */
@media(min-width:1101px){#view #st-root>.st-wrap{grid-template-columns:minmax(0,1fr) 345px;gap:24px}}
#view .st-fl,#view .st-lgt{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:14px}#view .st-lgt{gap:12px}#view .st-lgt>.st-i{margin-right:-8px;color:var(--link)}#view .st-fl .chk{margin-right:0}
#view .st-cb .st-sel{width:auto;max-width:190px;field-sizing:content;height:29px;min-height:0;padding:0 20px 0 4px;border:0;box-shadow:none;border-radius:3px;appearance:none;-webkit-appearance:none;color:var(--link);font-size:14px;line-height:20px;cursor:pointer;background:transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%235096eb'%3E%3Cpath d='M7 10l5 5 5-5z'/%3E%3C/svg%3E") right center/20px no-repeat}#view .st-sel option{color:var(--text);background:var(--panel)}
#view .st-cb .st-in{width:auto;height:29px;min-height:0;padding:2px 6px;font-size:14px;box-sizing:border-box}
#view .st-cb .st-pale:disabled{background:var(--accent-soft);border-color:transparent;color:var(--link);opacity:.7;cursor:default}#view .st-cb .st-pale[data-k=call]:not(:disabled){background:var(--accent-soft);border-color:transparent;color:var(--link)}
#view .st-cb #st_seg{font-size:14px}#view .st-cb>.st-xt{min-height:0!important;margin-top:8px!important}
#view .st-to .st-pill:has(button){background:var(--accent-soft);border-color:transparent;color:var(--link)}#view .st-to .st-pill button{color:var(--link)}#view .st-to input{min-width:120px}
#view .st-tool .st-menu{right:auto;left:0;min-width:0;width:196px;padding:6px}#view .st-tool .st-menu button{display:inline-block;width:44px;text-align:center;font-size:18px;padding:6px 0}
#view .st-comp.st-full{position:fixed;inset:0;z-index:85;margin:0;border-radius:0;overflow:auto;display:flex;flex-direction:column}#view .st-full .st-cb{flex:1;display:flex;flex-direction:column}#view .st-full .st-ed{flex:1}
#view .st-fu .st-r .st-sub{text-align:right}#view .st-fu .st-r .st-act{order:0}#view .st-bd .st-fut{font-weight:600}#view .st-fu .st-circ{padding:4px 0 0;font-size:14px;color:var(--text)}#view .st-fu .st-pinb svg{width:14px;height:14px}
#view .jt .jt-in em:last-child{padding:4px 8px}
#view .pj .kp .card{padding:20px 24px 8px;min-height:107px;height:107px;box-sizing:border-box}#view .pj .ks{margin-top:-3px;line-height:16px;font-size:11.500px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#view .pj .kp .kv{margin-top:4px}
#view .pj .tw table{border:0;box-shadow:none;outline:0}#view .pj .tw{border:0;box-shadow:none}#view .pj .tw thead th,#view .pj .tw tbody td{padding:7px 8px!important}#view .pj .tw tbody tr:first-child td{height:45px;vertical-align:middle}
#view .pj .kp .kv{height:36px}.pjm>div button[disabled]{opacity:.45;cursor:default}
@media(max-width:800px){#view .jt-ch:has(.jt-man-bar){flex-wrap:wrap;row-gap:12px}#view .jt-man-bar{order:9;width:100%;flex-wrap:wrap;gap:10px 16px}#view .jt-man-bar .jt-lnk{margin:0}}
${D} .pjm>div{border:1px solid #505050}
#view .pf .pjm .kb{cursor:pointer;font-size:18px;line-height:1;color:var(--muted);padding:0 6px}#view .pf-x .tw:has(.pjm[open]){overflow:visible}#view .pf-fold{border:0;background:none;color:var(--muted);font-size:16px;padding:2px 6px;cursor:pointer}
#view .jt-tile.sel .ck{background:#306eba url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='4'%3E%3Cpath d='M5 13l5 5 9-11'/%3E%3C/svg%3E") center/10px no-repeat}#view .jt-tile .ck{width:16px;height:16px;box-sizing:border-box;padding:0}
#view .pj .chipb{height:29px;padding:5px 8px;box-sizing:border-box}
#view .pj .chipb[disabled],#view .pj .rb[disabled]{opacity:.6;cursor:default}
@media(min-width:1101px){#view :is(.pj,.pf-x) .tw table{table-layout:fixed}#view :is(.pj,.pf-x) .tw :is(th,td){overflow-wrap:anywhere}#view :is(.pj,.pf-x) .tw th:nth-child(1),#view :is(.pj,.pf-x) .tw th:nth-child(2){width:14.3%}#view :is(.pj,.pf-x) .tw th:nth-child(3),#view :is(.pj,.pf-x) .tw th:nth-child(4),#view :is(.pj,.pf-x) .tw th:nth-child(7){width:9.5%}#view :is(.pj,.pf-x) .tw th:nth-child(6){width:11.8%}#view :is(.pj,.pf-x) .tw th:nth-child(8){width:33px}}
.st-dr .st-2{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}.st-dr .st-2 #fd_tw>button{margin-top:36px}@media(max-width:480px){.st-dr .st-2{grid-template-columns:minmax(0,1fr)}.st-dr .st-2 #fd_tw>button{margin-top:0}}
.pjp{width:min(525px,100vw)!important}.pjbg{background:rgba(0,0,0,.4)}.pjp .ph{min-height:62px;box-sizing:border-box;padding:16px 25px;font-size:20px;line-height:30px}.pjp .ph button{font-size:30px;font-weight:300;line-height:30px}.pjp .pb{padding:20px 25px}.pjp .pb label{font-size:14px;font-weight:600;line-height:20px;letter-spacing:.32px}.pjp .pb :is(select,input,textarea){font-size:16px;font-weight:400;min-height:47px;padding:8px 16px;border-radius:3px;box-sizing:border-box}.pjp .pb .dl{border-radius:3px}.pjp .pf{min-height:79px;box-sizing:border-box;padding:16px;align-items:center;background:var(--panel2)}.pjp .pf button{font-size:16px;font-weight:500;line-height:24px;min-height:45px;padding:9px 16px;border-radius:3px}.pjp .pf button:not(.go){background:none;border-color:transparent;color:var(--link)}
${D} #view .jt .jt-tile.doc{background:#2a2a2a;border-color:#505050}${D} #view .jt .jt-tile.doc :is(.nm,svg){color:rgba(255,255,255,.8)}
`;document.head.appendChild(s)})();
/* Lists: New Leads, My Leads, Follow-ups, Sales Goals. Column widths and places from SmartMoving's own lists (sm_reference leads, followups, diff2:*), light colors from look3:home_customers and look3:shared:status_labels. */
(()=>{const s=document.createElement("style");s.id="sl_lists";const L=':root:not([data-ui="dark"])',
 /* a = narrowest widths, b = SmartMoving's widths on a wide screen (look3:sales:*), used as shares of the table. Also on the first row, which holds the columns while the bar of ticked rows covers the headings */
 W=(t,a,b)=>{const T=b.reduce((x,y)=>x+y,0),l=b.length;return b.map((w,i)=>{const n=t==="ll-fu"&&i===l-1?"last-child":`nth-child(${i+1})`;return `#view .ll-wrap table.${t} :is(thead tr:not(.ll-bulk)>th,tbody tr:first-child:has(>td:nth-child(2))>td):${n}{width:${(w/T*100).toFixed(3)}%;${a[i]?`min-width:${a[i]}px;`:""}box-sizing:border-box}`}).join("")};
s.textContent=W("ll-my",[58,89,148,162,163,74,165,115,115,102,310,85,111,121,170,93,149,128],[63,97,160,176,177,80,179,125,124,110,337,92,120,131,184,101,162,139])+W("ll-new",[58],[154,256,177,316,190,232,410,213,233,228,166])+W("ll-fu",[58,89,118,158,258,362,127,126,115,121,157,58],[85,130,173,232,378,530,186,185,168,177,229,85])+`
#view .ll-wrap .ll-t th.ck{min-width:58px;box-sizing:border-box}#view .ll-wrap .ll-t .ck input{display:block}
#view .ll-wrap .ll-t.ll-fu td.fu-m,#view .ll-wrap .ll-t.ll-fu thead tr:not(.ll-bulk)>th:last-child{min-width:58px;box-sizing:border-box}
#view .fu-k{border:0;background:none;color:var(--link);font-size:18px;line-height:24px;width:30px;height:32px;padding:0;cursor:pointer}
#view .ll-wrap .ll-bar .ll-sb{order:3;margin-left:auto}#view .ll-wrap .ll-bar .lc-b{order:2;margin-left:0}
#view .ll-wrap .ll-bulk th{height:48px!important}#view .ll-wrap .ll-bulk .bb{position:sticky;left:72px;width:max-content}
${L} #view .ll-wrap .ll-t thead th:is(.on,.up,.dn){background:#e8f0fa}#view .ll-wrap .ll-bulk .fu-dl svg{color:#e94b35}
#view .ph:has(+.subtabs) [data-act=sxgoaledit]{min-height:42px;align-self:center}
#view .ll-tw.ll-old tbody{opacity:.5}#view .ll-wrap .ll-un svg{vertical-align:middle}
.ll-menu button{padding:8px 12px}.ll-menu button:focus{background:var(--panel2);outline:none}
${L} #view .ll-wrap .ll-side button.on{border-left-color:#306eba}${L} #view .ll-wrap .ll-pg button.on{background:#306eba;border-color:#306eba;color:#fff}
${L} #view .ll-wrap .ll-b.lt{background:rgba(0,0,0,.05);color:rgba(0,0,0,.64)}
${L} #view .subtabs [data-t=goals]::after{background:#b3d5ff}
#view .cards~.cols .bars>div>span{min-height:14px}
@media(min-width:801px){#view .ll-wrap .ll-tw{max-height:max(320px,calc(100vh - 358px))}#view .ll-wrap .ll-pg{padding:16px 0 0}#view .ll-wrap.ll-nw .ll-bar{padding-bottom:5px}#view .ll-wrap.ll-nw .ll-tw{max-height:max(320px,calc(100vh - 335px))}}
@media(max-width:800px){#view .filters:has(>[data-act=sxmonth]){display:flex;flex-wrap:wrap;align-items:center;gap:8px}#view .filters>[data-act=sxmonth]{width:40px;flex:none;justify-content:center}#view .ll-wrap .ll-bar .ll-sb{margin-left:0;width:100%}#view .ll-wrap .ll-bar .ll-sb input{width:100%}#view .ll-wrap .ll-side button{border-left:0}#view .ll-wrap .ll-t thead th:nth-child(n){min-width:0}}
`;document.head.appendChild(s)})();
/* Windows of Sales: New Opportunity, New Lead, follow-ups, Mark Lost, Bad Lead, Cancel Job, the customer window. Sizes of SmartMoving's windows (sm_reference look3:estimate:change_service_type, edit_stop, custom_field_edit; panel_new_lead, panel_new_followup). */
(()=>{const s=document.createElement("style");s.id="sl_win";const L=':root:not([data-ui="dark"])',M='#modal.open .mbox',W=M+':has(>.li-l,>label>#st_bad,>label>#cj_r)',C=M+':has(#e_ptype)',B=':is(input:not([type=checkbox],[type=radio]),select,textarea)';s.textContent=`
@media(min-width:801px){${W}{width:500px}${C}{width:560px}}
:is(${W},${C}) label:not(.li-c),${M} .wz label:not(.chk){font-size:14px;font-weight:600;line-height:20px;color:var(--muted)}
:is(${W},${C},${M} .wz-b) :is(input:not([type=checkbox],[type=radio]),select){height:47px;box-sizing:border-box;font-size:16px;border-radius:3px}
:is(${W},${C},${M} .wz-b) textarea{font-size:16px;line-height:24px;border-radius:3px}
${L} :is(${W},${C},${M} .wz-b,${M}.nl-side) ${B}:not(:focus){border-color:#999}
:is(${W},${C},${M} .wz-b,${M}.nl-side) ${B}:focus{outline:0;border-color:#306eba;box-shadow:0 0 0 .5px #306eba}
:is(${W},${C})>div:last-child .btn{min-height:45px;font-size:16px;font-weight:500;padding:0 16px;border-radius:3px}
#modal.open #li_again .li-c input[type=date]{width:auto;height:37px}
${C} .grid{grid-template-columns:1fr 1fr;gap:16px}${C} .grid>.w2{grid-column:1/-1}
${M}.nl-side:has([data-wz=source] option[value=""]:checked) .nl-foot .pri{opacity:.5}
/* New Opportunity (look3:sales:new_opportunity): 880 wide, blue side 288, rings 24, orange for what is missing */
@media(min-width:801px){${M}:has(>.wz){width:880px;max-width:100%;overflow:hidden}${M} .wz{min-height:766px}${M} .wz-s{width:288px;padding:32px;border-radius:0;position:relative}${M} .wz-b{padding:32px}}
${L} ${M} .wz-s{background:#306eba}${M} .wz-s>.sml{font-size:10px;font-weight:500;line-height:15px;letter-spacing:1.6px}${M} .wz-s>h2{font-size:24px!important;font-weight:400!important;line-height:36px;color:#fff;margin:0 0 24px}
${M} .wz-st{display:flex;gap:12px;align-items:center;padding:8px 0;cursor:pointer;font-size:14px;line-height:21px;color:#fff;opacity:.5}${M} .wz-st.on{opacity:1}${M} .wz-st:is(:hover,:focus-visible){opacity:1}${M} .wz-st i{flex:none;box-sizing:border-box;width:24px;height:24px;border-radius:50%;border:2px solid #fff;display:inline-grid;place-items:center;font-style:normal;font-size:12px;line-height:1}${M} .wz-st b{font-weight:600;margin-right:6px}
${M} .wz-tr{position:absolute;left:32px;bottom:32px;width:120px;height:120px;color:#fff;opacity:.35}@media(max-width:800px){${M} .wz-tr{display:none}}
${M} .wz-b .wz-br{margin-bottom:12px}${M} .wz-b .wz-br select{width:auto;field-sizing:content;height:24px;min-height:24px;padding:0 22px 0 0;border:0!important;box-shadow:none!important;appearance:none;-webkit-appearance:none;font-size:16px;line-height:24px;color:var(--link);cursor:pointer;background:transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23306eba'%3E%3Cpath d='M7 10l5 5 5-5z'/%3E%3C/svg%3E") right center/21px no-repeat}
${M} [data-wz]{scroll-margin:100px 0 90px}
${L} ${M} [data-wz].wz-m.wz-m.wz-m{background-color:#fff0e8}${M} [data-wz].wz-m.wz-m.wz-m{border-color:#e37f46!important}
${M} .wz-b button[data-act=wzphone]{width:47px;height:47px;border-radius:50%;padding:0;justify-content:center;font-size:20px;color:var(--link)}
#modal.open #tn_q{width:100%;height:47px;font-size:16px;box-sizing:border-box}
${M} .wz-b .kn{margin:0 0 14px}${M} .wz-f .btn:not(.pri){background:none;border-color:transparent;color:var(--link)}
`;document.head.appendChild(s)})();
