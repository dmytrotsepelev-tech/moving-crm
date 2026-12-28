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
