/* ============ The Estimate page itself, second pass against Smart Moving (measured Dec 2026 at 2880 wide, light: look3:estimate
   page_layout, job_card, right_column, booked_page). Sizes and colors only: no data, no prices, no actions.
   Loads after estimate.js, esttotal.js and estpanels.js; the :root in front of every rule keeps it over smlook.js. ============ */
(function(){
"use strict";
const E=":root #view .smx:has(>.col>.kpis)",H=":root #view",L=':root:not([data-ui="dark"])',D=':root[data-ui="dark"]',s=document.createElement("style");s.id="estlook";
s.textContent=`
/* header and tabs */
${H} .sh-nfl{color:var(--muted);opacity:1}${H} .sh-nfw b{font-weight:700}${H} .sh-dot{width:12px;height:12px}
${H} .sh-name>.sr-b{order:2}${H} .sh-ct>.btn{order:2}
${L} #view .sh-tabs button.on,${L} #view .smx .notes .subtabs button.on{border-bottom-color:#306eba}
/* main button: Send Estimate 144, Confirm 99, Book 80 wide */
${H} .smx .sf-sa .sf-m{padding:9px 8px}${H} .smx .sf-sa .sf-m[data-act=book][data-s=booked]{padding:9px 10px}
/* one color set for this page */
${E}{--sm40:rgba(0,0,0,.4)}${D} #view .smx:has(>.col>.kpis){--sm40:rgba(255,255,255,.5);--pfg:#c8f5d3}
/* job card */
${E} .job .row .chipb,${E} .stops2 .acts .chipb,${E} .chg .hd .chipb{padding-left:4px;padding-right:4px}
${E} .ovd{font-size:0;width:6px;height:6px;border-radius:50%;background:#e37f46;display:inline-block;vertical-align:2px}
${E} .stops2 .sh .shut{margin-left:auto;align-self:center}
${E} table.ch td.rt{white-space:normal;padding-top:4px;padding-bottom:4px}
${E} .notes .nvis span{background:var(--sm05)}${E} .notes .nvis svg{width:16px;height:16px;margin-right:4px;vertical-align:-3px}
${L} #view .smx:has(>.col>.kpis) .notes .nvis span{color:#5c5c5c}
${E} .notes textarea:not(.fb){background:transparent}
@media(min-width:1101px){
${E} .kpi.pr .ft{height:44px}
${E} .jobtabs .add{width:127px;box-sizing:border-box;justify-content:center;padding:12px 0}
${E} .job.card{padding-top:20px;padding-bottom:24px}${E} .job .meta{min-height:24px;margin:16px 0}
${E} .stops2 .sh h3{line-height:30px}${E} .stops2 .acts{margin:24px 0}${E} .stops2 .acts+.stop{margin-top:0}
${E} table.ch td{padding-left:4px;padding-right:4px}
${E} .notes textarea{width:calc(100% + 8px);max-width:none;margin-left:-4px;margin-right:-4px}
}
@media(min-width:1101px) and (max-width:1420px){
${E} .kpi .in{padding-left:10px;padding-right:10px}${E} .kpi .in .lbl,${E} .kpi .in .lnk{letter-spacing:0}${E} .kpi .in .lnk{gap:2px}
${E} .kpi .ft a{white-space:normal;line-height:12px}
}
@media(max-width:1100px){
${E} .kpi .in :is(.lbl,.lnk){letter-spacing:.8px;white-space:nowrap}${E} .kpi .ft{min-height:46px;box-sizing:border-box}
}
@media(max-width:800px){
${E} .kpi .in :is(.lbl,.lnk){letter-spacing:0;font-size:9.5px}${E} .kpi .in .lnk{gap:2px}${E} .kpi .in .lnk svg{width:11px;height:11px}
${E} table.ch{min-width:720px}
}
/* right column */
${E} .sgb{border-color:var(--line)}${L} #view .smx:has(>.col>.kpis) .sgb{color:#e37f46}${E} .sgb .i{font-size:24px}
${E} .info .kv2{column-gap:15px}
${E} .infolinks a{padding:0 14px;gap:8px;min-height:42px;box-sizing:border-box}${E} .infolinks.ivf a{padding:0 16px;min-height:45px}
${E} .info .infolinks{gap:0}
${E} .pc2>p.sml+p.sml:last-child,${E} .card>.ch+p.mut{font-size:14px;line-height:21px;color:var(--sm40)}
${E}>.col>.card>h3:only-of-type{font-weight:500}
`;
document.head.appendChild(s);
})();
