/* Moving CRM — Estimate module: Smart Moving-style estimate tab, charges table, "Add Charge" side panel,
   per-tariff pricing (copied from the Smart Moving tariffs in Settings → tariffs) and a fast inventory editor.
   Loads last, so it replaces the built-in estimate tab and inventory page. */
(function(){
"use strict";

/* =====================================================================
   LOOK: white cards, blue accents, soft rounded font (close to Smart Moving)
   ===================================================================== */
const fl=document.createElement("link");fl.rel="stylesheet";fl.href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;500;600;700&display=swap";document.head.appendChild(fl);
const css=document.createElement("style");
css.textContent=`
:root:not([data-ui="dark"]){--bg:#f6f8fa;--panel:#fff;--panel2:#f6f8fa;--line:#e3e7ec;--text:rgba(0,0,0,.87);--muted:rgba(0,0,0,.6);
 --accent:#306eba;--accent-ink:#fff;--accent-soft:#e8f0fa;--link:#306eba;--rail:#2f6db5;--rail-ink:#d6e4f5;--rail-on:#fff;--info:#306eba;
 --shadow:0 1px 2px rgba(0,0,0,.12),0 1px 1px rgba(0,0,0,.06);--body:"Nunito","Segoe UI",system-ui,-apple-system,sans-serif}
:root:not([data-ui="dark"]) #brand{color:#306eba}
.smx{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px;align-items:start}
@media(max-width:1100px){.smx{grid-template-columns:1fr}}
.smx .col{display:flex;flex-direction:column;gap:14px;min-width:0}
.smx .card{border:0;border-radius:4px;box-shadow:0 1px 3px rgba(0,0,0,.16);padding:14px 16px}
.smx h2.t{font-size:22px;font-weight:600;margin:0}
.smx .hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.smx .hd .sp{flex:1}
.smx .ct{font-size:16px;font-weight:600;display:flex;align-items:center;gap:8px;margin:0}
.smx .lbl{font-size:10px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.smx .kpi .ood{color:#e8590c;cursor:help;font-size:13px}.smx .ovd{color:#e03131;font-size:8px;margin-left:5px;vertical-align:middle;cursor:help}
.smx .kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
@media(max-width:900px){.smx .kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
.smx .kpi{padding:0;display:flex;flex-direction:column;min-height:104px}
.smx .kpi .in{padding:12px 14px 8px;flex:1}
.smx .kpi .v{font-size:19px;margin-top:6px;color:var(--text);display:flex;align-items:baseline;gap:6px;flex-wrap:wrap}
.smx .kpi .v a,.smx .kpi .v select{color:var(--link)}
.smx .kpi .v select{border:0;padding:0;font-size:17px;background:transparent;width:auto;max-width:100%;cursor:pointer}
.smx .kpi .ft{border-top:1px solid var(--line);padding:7px 14px;font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--link);display:flex;gap:6px;align-items:center}
.smx .kpi .ft a{color:inherit}
.smx .kpi.tot.out{background:#fff0e8}.smx .kpi.tot.out .ft{background:#ffdcc8;color:#b4501e;border-top:0}
.smx .kpi.pr .v{color:#1e8e3e}.smx .kpi.pr .v.bad{color:#c9392f}
.smx .lnk{color:var(--link);font-weight:600;font-size:12px;display:inline-flex;align-items:center;gap:4px;cursor:pointer;background:none;border:0;padding:0}
.smx .lnk svg{width:14px;height:14px}
.smx .chipb{background:var(--accent-soft);color:var(--link);border:0;border-radius:3px;padding:3px 8px;font-size:12px;font-weight:600;display:inline-flex;gap:5px;align-items:center;cursor:pointer;white-space:nowrap}
.smx .chipb svg{width:13px;height:13px}
.smx .chipg{background:#eef1f4;color:rgba(0,0,0,.7);border-radius:3px;padding:3px 8px;font-size:12px;font-weight:600;white-space:nowrap}
.smx .st-ok{background:#d9f2df;color:#1e7a37}.smx .st-no{background:#eef1f4;color:rgba(0,0,0,.6)}
.smx .jobtabs{display:flex;background:var(--panel);box-shadow:0 1px 3px rgba(0,0,0,.16);border-radius:4px 4px 0 0}
.smx .jobtabs .jt{padding:10px 16px;border-bottom:2px solid var(--accent);min-width:150px}
.smx .jobtabs .jt b{display:block;font-size:13px}.smx .jobtabs .jt span{font-size:11px;color:var(--muted);display:flex;justify-content:space-between;gap:14px}
.smx .jobtabs .add{padding:10px 16px;color:var(--link);font-weight:600;font-size:12px;display:flex;align-items:center;gap:4px;border-left:1px solid var(--line)}
.smx .job{border-radius:0 0 4px 4px}
.smx .job .jh{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.smx .job .jh .nm{color:var(--link);font-size:16px;font-weight:600}
.smx .job .meta{display:flex;gap:16px;align-items:center;margin:8px 0;font-size:13px;color:var(--muted)}
.smx .job .meta span{display:inline-flex;gap:5px;align-items:center}.smx .job .meta svg{width:15px;height:15px}
.smx .job .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.smx .job .grid{margin-top:12px}
.smx table.ch{width:100%;border-collapse:collapse;font-size:13px}
.smx table.ch th{font-size:11.5px;font-weight:600;text-transform:uppercase;letter-spacing:.03em;color:var(--text);text-align:left;padding:8px 8px;border-bottom:1px solid var(--line);background:var(--panel2)}
.smx table.ch td{padding:11px 8px;border-bottom:1px solid var(--line);vertical-align:middle}
.smx table.ch td.nm{color:var(--link);font-weight:600;cursor:pointer;max-width:260px}
.smx table.ch td.nm:hover{text-decoration:underline}
.smx table.ch td.rt{color:rgba(0,0,0,.75);max-width:300px}
.smx table.ch .r{text-align:right;white-space:nowrap}
.smx table.ch tr.tot td{font-weight:700;background:var(--panel2);border-bottom:0}
.smx table.ch .dr{color:#c5ccd4;width:18px;cursor:grab;font-size:15px}
.smx table.ch .mn{width:26px;text-align:center;position:relative}
.smx .kb{background:none;border:0;cursor:pointer;color:var(--muted);font-size:17px;line-height:1;padding:2px 6px;border-radius:3px}.smx .kb:hover{background:var(--panel2)}
.smx .menu{position:absolute;right:0;top:100%;z-index:40;background:var(--panel);box-shadow:0 4px 16px rgba(0,0,0,.2);border-radius:4px;min-width:160px;text-align:left;padding:4px 0}
.smx .menu div{padding:8px 14px;cursor:pointer;font-size:13px}.smx .menu div:hover{background:var(--panel2)}
.smx .info .kv2{display:grid;grid-template-columns:auto 1fr;gap:7px 10px;font-size:13px;align-items:center}
.smx .info .kv2>span:nth-child(odd){color:var(--muted)}
.smx .info .kv2 select,.smx .info .kv2 input{border:0;padding:0;background:transparent;color:var(--link);font-size:13px;width:100%;cursor:pointer}
.smx .ot .l{display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--line);font-size:16px;line-height:24px}
.smx .ot .l.big{font-weight:600}.smx .ot .rng{background:#e8f0fa;margin:0 -16px;padding:10px 16px;display:flex;justify-content:space-between;font-size:15px}
.smx .notes .subtabs{margin-bottom:8px}
.smx .notes textarea{min-height:310px;border:0;background:var(--panel2)}
.smx .warn{background:#fff6e5;border-left:3px solid #e0a000;padding:8px 12px;font-size:13px;border-radius:2px}
.smx .sgb{background:#fff0e8;color:#e0763b;text-align:center;font-size:13px;padding:9px 10px;border-radius:4px;box-shadow:0 2px 2px rgba(0,0,0,.2)}
.smx .jip{background:#fff0e8;color:#e0763b;text-align:center;font-size:13px;padding:7px 10px;border-top:1px solid #f6d7c4}
.smx .sgb.ok,#view .smx .sgb.ok{background:#e6f4ea!important;color:#1e7a37!important;border-color:#b7dfc2!important}.smx .sgb .i,.smx .jip .i{font-size:11px;opacity:.8}
.smx .kpi .ved{color:var(--link);border-bottom:1px dotted currentColor;cursor:text;line-height:1.25}.smx .kpi .vedi{width:5.2em;font-size:inherit;padding:0 4px;height:28px;border-radius:3px}
#es_cardb:empty{display:none}.smx .notes .nvis{text-align:right;margin-top:8px}.smx .notes .nvis span{display:inline-block;background:var(--panel2);border-radius:4px;padding:8px;font-size:14px;line-height:21px;color:var(--muted)}.smx .notes .nvis svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6;vertical-align:-4px;margin-right:6px}.smx .notes .nvis b{font-weight:700;margin-right:4px}.smx .notes .nq{display:inline-flex;width:14px;height:14px;border:1px solid currentColor;border-radius:50%;font-size:10px;align-items:center;justify-content:center;opacity:.7;vertical-align:1px}
#view .smx .tgs>.lnk{min-height:21px;align-items:center}#view .smx .tgs>.lnk svg{width:16px;height:16px;margin:0}#view .smx .kpi .v select{margin-left:-4px}:root[data-ui="dark"] #view .smx table.ch tr.tot td{background:#2a2a2a}
@media(max-width:800px){#view .smx .kpi .v :is(small,.ved){font-size:15px}}
.smx .tgs{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.smx .tgs .chipb button{background:none;border:0;color:inherit;padding:0 0 0 2px;font-size:14px;line-height:1;cursor:pointer}.smx .info .kv2 .cfv{display:flex;align-items:center;gap:6px}.smx .info .kv2 .cfv button{background:none;border:0;padding:4px;margin:-4px 0;cursor:pointer;display:inline-flex}.smx .info .kv2 .cfv svg{width:14px;height:14px;color:var(--link);flex:none}
#es_pop{position:fixed;z-index:90;background:var(--panel);color:var(--text);border-radius:4.8px;box-shadow:0 4px 16px rgba(0,0,0,.25);max-height:410px;overflow:auto;font-size:14px}#es_pop button{display:flex;align-items:center;gap:8px;width:100%;min-height:37px;padding:8px 12px;border:0;background:none;color:var(--text);font:inherit;text-align:left;cursor:pointer}#es_pop button:hover:not(:disabled){background:var(--panel2)}#es_pop button:disabled{opacity:.45;cursor:default}#es_pop i{font-style:normal;width:14px;color:var(--link)}#es_pop em{font-style:normal;margin-left:auto;color:var(--muted)}#es_pop .q{padding:8px;background:var(--panel2)}#es_pop .q input{width:100%;height:47px;box-sizing:border-box;font-size:16px;padding:8px 16px}#es_pop label{display:flex;align-items:center;gap:10px;height:38px;padding:0 12px;font-weight:600;color:var(--muted);cursor:pointer}#es_pop label input{width:20px;height:20px;margin:0}
#view .smx .kpi .in .lbl{align-items:center;min-height:15px}#view .smx .kpi .in .lnk{font-size:10px;font-weight:500;letter-spacing:1.6px;white-space:nowrap}#view .smx .kpi .in .lnk svg{width:14px;height:14px}
@media(min-width:1101px){#view .smx .jobbox>div>.card,#view .smx .jobbox>.card{padding:16px 24px}#view .smx .stops2{padding:24px}#view .smx .trip2{padding:18px 24px}#view .smx .kpi .in{padding:18px 24px 8px}#view .smx .kpi .ft{padding:8px 24px}#view .smx .hnd{margin-left:8px}}
@media(min-width:1500px){#view .smx table.cw{table-layout:fixed}#view .smx .cw .c1{width:56px}#view .smx .cw .c3{width:112px}#view .smx .cw .c4{width:152px}#view .smx .cw .c5{width:77px}#view .smx table.cw td.nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#view .smx table.cw td.dr{text-align:center}}
@media(min-width:1101px) and (max-width:1420px){#view .smx .kpi .lbl{letter-spacing:.2px;white-space:nowrap}#view .smx .kpi .in .lnk{letter-spacing:.2px;gap:3px}#view .smx .kpi .in{padding-left:12px;padding-right:12px}#view .smx .kpi .ft{padding:8px 10px;letter-spacing:0}#view .smx .kpi .ft a{letter-spacing:0;font-size:9.5px}#view .smx .kpi .v,#view .smx .kpi .v :is(small,.ved){font-size:17px}}
#view .smx .kpi.pr .ft .kb{flex:none;margin-left:auto}#view .smx .kpi.pr .ft .sp{display:none}#view .smx .kpi .ft a{min-width:0;overflow:hidden;text-overflow:ellipsis}
#view .smx .notes{border-top:1px solid var(--line)}#view .smx .jobbox .hd .ct{font-size:16px;font-weight:400;line-height:24px}#view .smx .notes textarea{font-size:16px;line-height:28px;padding:8px 16px}#view .smx .notes .subtabs button{height:36px;padding:10px 10px 4px 8px}
#view .smx .wsel{position:relative;color:#306eba;cursor:pointer;padding-right:14px;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='5'%3E%3Cpath d='M0 0l4 5 4-5z' fill='%23306eba'/%3E%3C/svg%3E") no-repeat right 9px;justify-self:start}#view .smx .wsel select{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}#view .smx .wsel:focus-within{outline:2px solid var(--link);outline-offset:1px;border-radius:2px}
#view .smx .col>.card .btn.link,#view .smx .inv .hd .lnk{font-size:16px;font-weight:400;line-height:24px}#view .smx .infolinks a,#view .smx .infolinks .lnk{font-size:14px;font-weight:400;line-height:21px;min-height:42px}#view .smx .info .infolinks,#view .smx .inv .ivf{padding-top:6px;margin-bottom:-6px}#view .smx .infolinks svg{width:16px;height:16px}
#view .smx .inv .nums b{font-size:20px;font-weight:500;line-height:30px}#view .smx .ot .rng{min-height:56px;box-sizing:border-box;align-items:center}#view .smx .stop .z{font-weight:400}#view .smx .trip2{min-height:72px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center}#view .smx .trip2 .ct{font-weight:600}
#view .smx .sgb{min-height:47px;box-sizing:border-box;font-size:14px;line-height:21px;display:flex;align-items:center;justify-content:center;gap:8px;border:1px solid rgba(224,118,59,.35);box-shadow:none}#view .smx .sgb .i{font-size:20px;line-height:1}
@media(min-width:801px){#view .smx .stop{min-height:70px;box-sizing:border-box}#view .smx .stop.o{min-height:96px}#view .smx table.ch tbody tr[data-i] td{height:72px;box-sizing:border-box}}
#view .smx table.ch tr.tot td{font-size:16px;font-weight:700;padding:8px;height:41px;box-sizing:border-box}#view .smx .job .jh .nm{font-weight:600}
.smx,#modal,.mbox{--pfg:#22913a}:root[data-ui="dark"] :is(.smx,#modal,.mbox){--pfg:#7edc92}.smx .pfl{color:#b26a00}:root[data-ui="dark"] .smx .pfl{color:#ff9c64}.smx .shut{background:none;border:0;padding:0;color:var(--text);cursor:pointer;display:inline-flex}.smx .shut svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.6;transition:transform .15s}.smx .cl .shut svg{transform:rotate(180deg)}#view .smx .cl>:not(.sh,.hd){display:none}
@media(max-width:800px){#view .smx .job .jh{flex-wrap:nowrap}#view .smx .job .jh .chipg{white-space:nowrap;padding:4px 5px;font-size:11px}#view .smx .job .jh .mut{white-space:nowrap}#view .smx .kpi .lbl{letter-spacing:.4px}#view .smx .kpi .in .lnk{letter-spacing:.2px}#view .smx .kpi .in{padding:12px 10px 8px}#view .smx .kpi .ft{padding:10px;letter-spacing:.3px}#view .smx .kpi .ft a{letter-spacing:.3px}#view .smx .notes textarea{min-height:200px}#view .smx .chg .hd{flex-wrap:nowrap;gap:6px}#view .smx .chg .hd .chipb{white-space:nowrap}}
.smx .inv .ivf{justify-content:space-between}.smx .inv .ivf .lnk{font-size:14px;font-weight:400}
.smx .inv .nums{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;font-size:13px}.smx .inv .nums b{font-size:17px;font-weight:600;display:block}
/* jobs, trip info and the tariff warning, sizes from Smart Moving (look3:estimate) */
#view .smx .kpi.tot.tna{background:#fff0e8}#view .smx .kpi.tot.tna .ft{background:#ffd7c0;border-top:0}#view .smx .kpi.tot.tna .ood{color:#e37f46;font-size:16px;line-height:16px}
:root[data-ui="dark"] #view .smx .kpi.tot.tna{background:#3a2a20}:root[data-ui="dark"] #view .smx .kpi.tot.tna .ft{background:#4d3424}
#view .smx .job .jh a.nm{text-decoration:none}#view .smx .job .jedit .hrn{font-size:12px;color:var(--muted);margin:8px 0 0}
#view .smx .trip2 .hd{min-height:24px;margin:0}#view .smx .trip2.cl{display:flex}#view .smx .trip2 .sph{margin:12px 0 0;min-height:37px;font-size:14px;line-height:21px;color:var(--text)}#view .smx .trip2 .sph svg{width:16px;height:16px;stroke:#e37f46}
#view .smx .trip2 .spk{font-size:14px;font-weight:400}#view .smx .trip2 small{font-size:12px;font-weight:400;line-height:18px;color:var(--muted);margin-bottom:0}#view .smx .trip2 :is(.spd,.spsel){font-size:14px;line-height:21px;color:var(--link)}#view .smx .trip2 .spdw.ns::before{font-size:14px;line-height:21px;color:var(--link);top:2px}
#view .smx .trip2 .spsel{width:auto;max-width:176px;margin-left:-4px}@media(max-width:800px){#view .smx .jobbox .jobtabs{overflow-x:auto}#view .smx .jobbox .jobtabs .add{flex:none;white-space:nowrap}}
@media(min-width:1101px){#view .smx .trip2 .sprow{grid-template-columns:112px repeat(4,188px);gap:0;height:63px;padding:0;box-sizing:border-box;align-items:center;border-top:0}#view .smx .trip2:not(.cl){min-height:247px;justify-content:flex-start}}
#view .smx .notes textarea.fb{background:var(--panel2)}:root:not([data-ui="dark"]) #view .smx .notes textarea.fb{background:#f2f2f2}#view .smx .notes .nvis .lnk{margin-right:12px;font-size:12px}
#es_pop #smx_tags{padding:2px 0}#es_pop .q{position:relative}#es_pop .q input{padding-right:44px;border:1.5px solid #999;border-radius:3px}#es_pop .q svg{position:absolute;right:20px;top:21px;width:20px;height:20px;color:var(--link);pointer-events:none}#es_pop:has([data-chg=smxroom]) label{flex-direction:row;justify-content:flex-start;height:37px;font-size:14px;line-height:20px;letter-spacing:0;margin:0}#es_pop label input{flex:none;accent-color:#306eba}#es_pop button:focus-visible{outline-offset:-2px}
#es_pop.jmn{overflow:hidden}#es_pop.jmn button{min-height:42px;padding:9px 10px;color:var(--link);line-height:21px}#es_pop.jmn button svg{width:18px;height:18px;flex:none}#es_pop.jmn button[aria-disabled]{color:var(--muted);opacity:.6;cursor:default}
@media(min-width:801px){#modal .mbox.jb-dlg{width:500px;min-height:345px;box-sizing:border-box;display:flex;flex-direction:column}}#modal .jb-dlg h2{margin:0 0 20px}#modal .jb-dlg .chk{font-size:14px;font-weight:600;line-height:21px;margin-top:16px}#modal .jb-dlg .jb-f{display:flex;gap:8px;justify-content:flex-end;margin-top:auto;padding-top:24px}#modal .mbox.jb-dlg .jb-f .btn.btn{height:45px;min-height:45px;font-size:16px;font-weight:500;border-radius:3px;padding:0 10.4px;border-width:1.5px;letter-spacing:0}
#modal .mbox.jb-dlg :is(select,input:not([type=checkbox])){border:1.5px solid #999;border-radius:3px;appearance:revert}#modal .mbox.cfd{min-height:0}#modal .mbox.cfd h2{overflow-wrap:anywhere}#modal .cfd input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}#modal .cfd input{appearance:textfield!important}
#modal .mbox:is(.jb-dlg,.st-w,.sf-dlg) :is(input:not([type=checkbox]),select,textarea):not(.stmpop):focus{outline:0;border-color:#306eba!important;box-shadow:0 0 0 .5px #306eba}#modal .mbox.sf-dlg .sf-dt input:focus{box-shadow:none}
#modal .jb-l{margin:-20px -25px 0}@media(max-width:640px){#modal .mbox:has(>.jb-l){overflow-x:hidden}}#es_pop .fi input:focus,#es_pop input[type=text]:focus,#es_pop input:not([type]):focus{outline:0;box-shadow:none;border-color:var(--link,#306eba)}#modal .jb-l button{display:block;width:100%;min-height:74px;box-sizing:border-box;padding:24px 48px;border:0;border-bottom:1px solid var(--line);background:none;color:var(--text);font-family:inherit;font-size:16px;font-weight:400;line-height:24px;text-align:left;cursor:pointer}#modal .jb-l button:focus-visible{outline-offset:-3px}#modal .nl-h a:has(>svg){display:flex;padding:3px}#modal .nl-h a>svg{width:24px;height:24px;fill:currentColor}#modal .jb-l button:hover{background:var(--panel2)}#modal .jb-n{font-size:12px;line-height:18px;color:var(--muted);margin:16px 23px 24px}
/* side panel */
#smxd{position:fixed;inset:0;z-index:90;display:none}#smxd.open{display:block}
#smxd .sh{position:absolute;inset:0;background:rgba(0,0,0,.35)}
#smxd .pn{position:absolute;top:0;right:0;bottom:0;width:min(440px,100vw);background:var(--panel);display:flex;flex-direction:column;box-shadow:-4px 0 18px rgba(0,0,0,.25)}
#smxd .ph2{background:var(--accent);color:#fff;padding:12px 16px;display:flex;align-items:center;gap:10px;font-size:16px;font-weight:600}
#smxd .ph2 button{background:none;border:0;color:#fff;cursor:pointer;font-size:20px;line-height:1;padding:0 4px}
#smxd .bd{flex:1;overflow:auto}
#smxd .it{display:flex;align-items:center;gap:14px;padding:15px 18px;border-bottom:1px solid var(--line);cursor:pointer;font-size:14px}
#smxd .it:hover{background:var(--panel2)}#smxd .it .ico{width:30px;height:30px;border-radius:50%;background:var(--accent-soft);color:var(--link);display:flex;align-items:center;justify-content:center}
#smxd .it .ico svg{width:16px;height:16px}#smxd .it small{display:block;color:var(--muted);font-size:12px}
#smxd .it .pr{margin-left:auto;color:var(--muted);font-size:12.5px;white-space:nowrap}
#smxd .frm{padding:16px 18px;display:flex;flex-direction:column;gap:12px}
#smxd .frm .g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}#smxd .frm .g3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}
#smxd .frm label{font-size:12px;font-weight:600;color:rgba(0,0,0,.7)}
#smxd .frm .sum{border-top:1px solid var(--line);padding-top:10px;display:flex;flex-direction:column;gap:6px;font-size:14px}
#smxd .frm .sum div{display:flex;justify-content:space-between}#smxd .frm .sum .t{font-weight:700;font-size:15px}
#smxd .frm .hint{font-size:12px;color:var(--muted)}
#smxd .ftr{border-top:1px solid var(--line);padding:12px 16px;display:flex;justify-content:flex-end;gap:10px;align-items:center}
#smxd .srch{padding:10px 18px;border-bottom:1px solid var(--line)}
/* inventory */
.smi .itop{display:flex;align-items:flex-end;gap:20px;flex-wrap:wrap;margin-bottom:12px}
.smi .itop .st{display:flex;gap:22px;margin-left:auto}.smi .itop .st div{display:flex;flex-direction:column}
.smi .itop .st span{font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);font-weight:600}.smi .itop .st b{font-size:20px;font-weight:600}
.smi .itb{display:flex;gap:12px;align-items:center;background:var(--panel);padding:10px 14px;border-radius:4px 4px 0 0;box-shadow:0 1px 3px rgba(0,0,0,.16);flex-wrap:wrap}
.smi .itb input[type=search]{max-width:320px;border:1px solid var(--accent);border-radius:3px}
.smi .itb select{width:auto;border:0;color:var(--link);font-weight:600;font-size:15px;background:transparent}
.smi .ibd{display:grid;grid-template-columns:200px minmax(0,1fr);gap:14px;background:var(--panel);padding:14px;border-radius:0 0 4px 4px;box-shadow:0 1px 3px rgba(0,0,0,.16)}
@media(max-width:800px){.smi .ibd{grid-template-columns:1fr}}
.smi .isd .rm{display:flex;justify-content:space-between;padding:7px 10px;border-left:2px solid transparent;cursor:pointer;font-size:13.5px;border-radius:0 3px 3px 0}
.smi .isd .rm.on{border-left-color:var(--accent);background:var(--panel2);font-weight:600}.smi .isd .rm span{color:var(--muted);font-size:12px}
.smi .isd h4{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin:14px 0 6px 10px}
.smi .cats{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}
.smi .cats button{border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:3px 11px;font-size:12.5px;cursor:pointer}
.smi .cats button.on{background:var(--accent);border-color:var(--accent);color:#fff}
.smi .grid2{display:grid;grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:10px}
.smi .ic{border:1px solid var(--line);border-radius:3px;display:flex;flex-direction:column;min-height:112px;background:var(--panel)}
.smi .ic.has{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent) inset}
.smi .ic .h{display:flex;justify-content:space-between;gap:6px;padding:9px 10px 2px}.smi .ic .h b{color:var(--link);font-weight:600;font-size:14px}
.smi .ic .h i{font-style:normal;font-size:11px;color:var(--muted)}
.smi .ic .d{padding:0 10px;font-size:12px;color:rgba(0,0,0,.7);flex:1}.smi .ic .rmn{padding:0 10px;font-size:11px;color:var(--muted)}
.smi .ic .f{display:flex;justify-content:space-between;align-items:center;padding:7px 8px 7px 10px;border-top:1px solid var(--line);font-size:11.5px;color:var(--muted)}
.smi .q{display:flex;align-items:center;gap:6px}.smi .q button{width:24px;height:24px;border-radius:50%;border:0;background:var(--accent-soft);color:var(--link);cursor:pointer;font-size:15px;line-height:1}
.smi .q button:disabled{opacity:.4}.smi .q b{min-width:20px;text-align:center;color:var(--link);font-size:14px}
.smi .q input{width:46px;text-align:center;padding:2px;font-size:13px}
.smi .sum h3{font-size:15px;margin:12px 0 8px;display:flex;gap:10px;align-items:baseline}.smi .sum h3 small{font-weight:400;color:var(--muted);font-size:12px}
.smi mark{background:#fff3b0;color:inherit;padding:0}
/* ---- v2 polish: sizes and colors measured from Smart Moving's estimate page ---- */
.smx{font-size:14px;color:rgba(0,0,0,.87)}
.smx .card{box-shadow:0 2px 2px rgba(0,0,0,.2);border-radius:4px}
.smx h2.t{font-size:24px;font-weight:400;letter-spacing:0}
.smx .lbl{font-size:10px;font-weight:500;letter-spacing:1.6px;color:rgba(0,0,0,.64)}
.smx .kpi{min-height:96px}.smx .kpi .in{padding:12px 14px 4px}
.smx .kpi .v{font-size:19.2px;font-weight:400;margin-top:8px}.smx .kpi .v small{font-size:19.2px;color:rgba(0,0,0,.87)}
.smx .kpi .v select{font-size:19.2px;color:#306eba;font-weight:400}
.smx .kpi .ft{border-top:0;padding:10px 14px;font-size:10px;font-weight:500;letter-spacing:1.6px;background:transparent}
.smx .kpi.tot.out .ft{background:#ffdcc8;color:#b4501e}
.smx .kpi .sub{font-size:12px;color:rgba(0,0,0,.6);margin-top:2px}
.smx .chipb{background:#e1efff;color:#306eba;border-radius:3px;padding:4px 7px;font-size:12px;font-weight:500}
.smx .chipg{background:rgba(0,0,0,.05);color:rgba(0,0,0,.64);border-radius:3px;padding:4px 7px;font-size:12px;font-weight:500}
.smx .chipg b{color:rgba(0,0,0,.87);font-weight:600}
.smx .synced{font-size:11px;color:#1e7a37;background:#e3f4e8;border-radius:10px;padding:2px 9px;font-weight:600;cursor:default}
.smx .sec-link{font-size:10px;font-weight:500;letter-spacing:1.6px;text-transform:uppercase;color:#306eba;display:inline-flex;gap:5px;align-items:center;cursor:pointer;background:none;border:0;padding:0}
.smx .sec-link svg{width:12px;height:12px}
/* one card per job: tabs, job header, stops and charges together, like Smart Moving */
.smx .jobbox{background:#fff;border-radius:4px;box-shadow:0 2px 2px rgba(0,0,0,.2);overflow:visible}
.smx .jobbox .card{box-shadow:none;border-radius:0;margin:0}
.smx .jobbox .jobtabs{box-shadow:none;border-bottom:1px solid #e3e7ec;border-radius:4px 4px 0 0}
.smx .jobbox .jobtabs .jt{background:#f6f8fa;padding:12px 16px;min-width:150px}
.smx .jobbox .jobtabs .jt b{font-size:14px;font-weight:500;color:#111}
.smx .jobbox .jobtabs .jt span{font-size:12px;font-weight:500;color:rgba(0,0,0,.64)}
.smx .jobbox .jobtabs .add{font-size:14px;font-weight:400;border-left:0;padding:12px 18px}
.smx .job .jh .nm{font-size:16px;font-weight:500;color:#306eba}.smx .job .jh .mut{font-size:12px;font-weight:600;color:rgba(0,0,0,.6)}
.smx .job .meta{color:rgba(0,0,0,.87);font-size:13px;gap:18px;margin:10px 0 10px}.smx .job .meta span{cursor:pointer}
.smx .job .meta svg{color:rgba(0,0,0,.6)}
.smx .job .jedit{margin-top:12px;background:#f6f8fa;border-radius:4px;padding:12px}
.smx .trip2{padding:18px 16px}.smx .trip2 .hd h3{font-weight:600}
.smx .trip2 .sph{display:flex;align-items:center;justify-content:space-between;margin:12px 0 4px;font-size:13px;color:rgba(0,0,0,.87)}
.smx .trip2 .sprow{display:grid;grid-template-columns:90px repeat(4,1fr);gap:8px 14px;align-items:end;padding:8px 0;border-top:1px solid #f0f2f5}
.smx .trip2 .spk{font-size:13px;font-weight:500;align-self:center}.smx .trip2 small{display:block;font-size:10.5px;font-weight:500;color:rgba(0,0,0,.5);margin-bottom:2px}
.smx .trip2 .spd,.smx .trip2 .spsel{border:0;background:transparent;color:#306eba;font-size:13px;padding:2px 0;max-width:100%;cursor:pointer;font-family:inherit}
.smx .trip2 .spdw{position:relative;display:inline-block}.smx .trip2 .spdw.ns::before{content:"Not Set";position:absolute;left:0;top:3px;color:#306eba;font-size:13px;pointer-events:none}.smx .trip2 .spdw.ns .spd::-webkit-datetime-edit{color:transparent}
@media(max-width:800px){.smx .trip2 .sprow{grid-template-columns:1fr 1fr}.smx .trip2 .spk{grid-column:1/-1}}
.smx .stops2{background:#f6f8fa;padding:16px}
.smx .stops2 .sh{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 20px}.smx .stops2 .sh h3{margin:0;font-size:16px;font-weight:400}
.smx .stops2 .leg{font-size:12px;color:rgba(0,0,0,.87);white-space:nowrap}.smx .stops2 .leg b{font-weight:800;margin-right:4px}
.smx .stops2 .acts{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 12px}
.smx .stops2 .acts .chipb{text-decoration:none}
.smx .stop{display:flex;align-items:center;gap:14px;background:#fff;border-radius:4px;padding:12px 14px;margin-top:8px}
.smx .stop .hnd{width:14px;color:#9aa3ad;font-size:15px;text-align:center}
.smx .stop .pin{width:16px;height:16px;flex:none;color:#9aa3ad}.smx .stop.o .pin{color:#306eba}
.smx .stop .k{font-size:10px;font-weight:500;letter-spacing:1.6px;text-transform:uppercase;color:rgba(0,0,0,.5)}.smx .stop .k i{font-style:normal;color:#306eba}
.smx .stop .a{font-size:14px;margin-top:2px}.smx .stop .d{font-size:12px;color:rgba(0,0,0,.55);margin-top:3px}
.smx .stop .z{color:#306eba;font-size:13px;font-weight:600;text-decoration:none;white-space:nowrap}
.smx .acc2{background:#fff;border-radius:4px;padding:12px 14px;margin-top:10px;display:flex;flex-direction:column;gap:8px}
.smx .jobbox .chg{padding:16px}
.smx .jobbox .chg .hd h3{font-size:16px;font-weight:400}
.smx table.ch{border:1px solid #e3e7ec;font-size:14px}
.smx table.ch th{font-size:12px;font-weight:500;letter-spacing:0;color:rgba(0,0,0,.87);background:#fff;padding:10px 8px}
.smx table.ch td{padding:12px 8px;border-bottom:1px solid #eef1f4}
.smx table.ch td.nm{font-weight:400;color:#306eba}
.smx table.ch td.rt{color:rgba(0,0,0,.87);max-width:240px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.smx table.ch tr.tot td{background:#f6f8fa;font-weight:600;font-size:14px;padding:14px 8px}
.smx .notes .subtabs button{font-size:13px}
.smx .info .kv2{font-size:12.5px;line-height:1.35;gap:5px 10px;grid-template-columns:minmax(0,38%) minmax(0,1fr);align-items:start}
.kv2>*{min-width:0}.kv2 select{text-overflow:ellipsis;font-size:12.5px!important}.kv2>b{font-weight:600}
.smx .info .infolinks{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:14px;padding-top:12px;border-top:1px solid var(--line)}
.smx .info .infolinks a{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600}.smx .info .kv2>span:nth-child(odd){color:rgba(0,0,0,.64)}
.smx .info .kv2 select,.smx .info .kv2 input{justify-self:start;font-size:14px;color:#306eba;appearance:none;-webkit-appearance:none;width:auto;max-width:100%;padding-right:14px;
 background:transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='5'%3E%3Cpath d='M0 0l4 5 4-5z' fill='%23306eba'/%3E%3C/svg%3E") no-repeat right center}
.smx .ct{font-size:16px;font-weight:500}.smx .ct svg{width:15px;height:15px;color:rgba(0,0,0,.6)}
.smx .ot .l{font-size:14px;padding:11px 0}.smx .ot .rng{background:#e1efff;font-size:16px;padding:14px 16px}
.smx .infolinks{display:flex;gap:18px;align-items:center;border-top:1px solid #eef1f4;margin-top:12px;padding-top:12px}.smx .infolinks a{color:#306eba;font-size:13px;display:inline-flex;gap:5px;align-items:center;cursor:pointer}.smx .infolinks svg{width:14px;height:14px}
.smx .cardwarn{background:#fff0e8;color:#e37f46;border-radius:4px;padding:8px 10px;text-align:center;font-size:13px;box-shadow:0 2px 2px rgba(0,0,0,.12)}
/* documents card: compact, links instead of a wall of buttons */
.smx .smdocs .line{padding:8px 0;font-size:13px}.smx .smdocs .line b{font-weight:500}
.smx .smdocs .dbtn .btn{background:none;border:0;box-shadow:none;color:#306eba;padding:0 4px;font-size:12px;font-weight:500;min-height:0}
.smx .smdocs .dbtn .btn.pri{font-weight:700}.smx .smdocs .dbtn .btn.bad{color:var(--bad)}
.smx .smdocs .pill{font-size:10.5px}
.smx .smdocs .line>.btn{background:none;border:0;box-shadow:none;color:#306eba;padding:0 4px;font-size:12px;font-weight:500;min-height:0}
.smx .doccol{display:flex;justify-content:space-between;align-items:center;cursor:pointer}
`;
document.head.appendChild(css);

/* =====================================================================
   TARIFF DATA (Settings → crm_settings "tariffs", copied from Smart Moving)
   ===================================================================== */
const CATS=[["MovingLabor","Moving Labor","users"],["Transportation","Transportation","truck"],["Packing","Packing","box"],["Materials","Materials","box"],
 ["AdditionalServices","Additional Services","plus"],["TripAndTravelFees","Trip and Travel","pin"],["FuelSurcharges","Fuel Surcharge","truck"],["Valuation","Valuation","doc"],
 ["BulkyItem","Bulky Item","box"],["Storage","Storage","box"],["StorageInTransitFees","Storage in Transit","box"],["ShuttleFees","Shuttle Fees","truck"],["Custom","Custom Charge","edit"]];
const catName=k=>(CATS.find(c=>c[0]===k)||[k,k])[1];
const TARIFFS=()=>Array.isArray(SET.tariffs)?SET.tariffs:[];
/* the Add Charge panel that is open. DR.acc = it was opened from Accounting (accharges.js) for a job's final charges: that job, its estimate and its numbers are used instead of the open estimate */
let DR=null;
const XO=()=>DR&&DR.acc?DR.acc.opp:P.opp;
function tariffOf(o){o=o||(P&&P.opp)||{};const E=DR&&DR.acc?DR.acc.est:EST,mt=o.move_type||"Local",forced=E&&E.tariff_id;
  return TARIFFS().find(t=>t.id===forced)||TARIFFS().find(t=>(t.types||[]).includes(mt))||TARIFFS()[0]||null}
/* the tariff in use is not made for this type of move. A tariff without types says nothing, so there is no warning then */
const tariffOff=o=>{const t=tariffOf(o),L=(t&&t.types)||[];return L.length>0&&!L.includes((o||{}).move_type||"Local")};
const isLD=o=>/inter|intra|long/i.test((o||{}).move_type||"");
const uid=()=>"c"+Math.random().toString(36).slice(2,9);
const N=v=>v===""||v==null?null:num(v);
const fx=(n,d=2)=>Number(num(n)).toFixed(d);

/* hourly rate for N movers when the tariff has none (matches what the team quotes) */
function hourlyFor(crew){const T=SET.tariff||{},b=num(T.hourly_rate)||150;return crew<=2?b:b+(crew-2)*50}

/* the facts a charge can be priced from */
function ctxOf(est,opp,base){
  const o=opp||{},st=(o.extra&&o.extra.stops)||{},so=st.origin||{},sd=st.dest||{},T=SET.tariff||{};
  const MID=Array.isArray(st.mid)?st.mid:[];
  const L=(o.extra&&o.extra.legs&&o.extra.legs.legs)||null;
  const vol=num(base&&base.vol), weight=Math.round(vol*num(T.lb_per_cuft||7));
  return {vol,weight,legs:L,cwt:weight/100,rt:num(est.rt_miles)||(L?r2(L.reduce((a,l)=>a+num(l.mi),0)):0),od:num(est.od_miles)||(L&&L[1]?num(L[1].mi):0),
   flights:num(so.flights)+num(sd.flights)+MID.reduce((a,x)=>a+num(x.flights),0),elev:(so.elevator?1:0)+(sd.elevator?1:0)+MID.filter(x=>x.elevator).length,walks:num(so.walk)+num(sd.walk)+MID.reduce((a,x)=>a+num(x.walk),0),xstops:MID.length,
   up:base&&base.inv?num(base.inv.up):0,men:num(base&&base.men)||2,trucks:num(base&&base.trucks)||1,hours:num(base&&base.hours),
   rate:(est.method||"guaranteed")==="guaranteed"&&num(base&&base.rate)?num(base.rate):tariffRate(est,SET)||(vol>=num(T.large_threshold||750)?num(T.rate_large||1.5):num(T.rate_small||1.25)),min_cuft:num(T.min_cuft)||0,
   upDefault:num(T.stairs_default_cuft)||250}
}

/* the miles of a fee: Smart Moving's fee says which parts of the drive count (office to origin, origin to destination, back to the office).
   A fee that counts them all, or has no such setting, uses the whole round trip, or origin to destination by its name. */
function milesOf(ch,c,od){const m=(ch.s||{}).mileageMethodSettings,L=c.legs;
  if(m&&m.method!=="MaxRadiusFromOffice"&&L&&L.length>1&&!(m.includeOfficeToOrigin&&m.includeOriginToDestination&&m.includeDestinationToOffice)&&(m.includeOfficeToOrigin||m.includeOriginToDestination||m.includeDestinationToOffice))
    return r2((m.includeOfficeToOrigin?num(L[0].mi):0)+(m.includeOriginToDestination?L.slice(1,-1).reduce((a,l)=>a+num(l.mi),0):0)+(m.includeDestinationToOffice?num(L[L.length-1].mi):0));
  return od.test(ch.name)?c.od:c.rt}
/* final charges (Accounting) use the billable time as it is and the rate of the job's own estimate for that crew */
const hrAuto=c=>c.exact?num(c.hours):Math.max(c.hours||0,num((SET.tariff||{}).min_hours)||3),hrRate=(c,crew,trucks)=>(c.hr&&c.hr(num(crew),num(trucks)))||hourlyFor(crew);
/* price one charge line: returns {sub, detail} */
function priceCharge(ch,c){
  const q=ch.q||{},s=ch.s||{},t=ch.type;let sub=0,detail="";
  const unitName=u=>({PerFlightOfStairs:"flight of stairs",PerElevator:"elevator",PerLongCarrySegment:"long walk segment",PerAdditionalStop:"stop"})[u]||"item";
  if(t==="Guaranteed"){const rate=N(q.rate)??c.rate??1.25,min=N(q.min)??c.min_cuft,vol=N(q.vol)??c.vol,bill=Math.max(vol,min);sub=bill*rate;detail=`${r1(bill)} cuft @ $${fx(rate)} / cuft`+(min&&vol<min?` (${min} cuft minimum)`:"")}
  else if(t==="FlatFee"){const p=N(q.price)??num(s.amount),n=N(q.qty)??1;sub=p*n;detail=`${n} @ $${fx(p)}`}
  else if(t==="FlatFeeTwoFactor"){const cf=N(q.cost)??num(s.costFactor),mf=N(q.mult)??(/upstairs/i.test(ch.name)?(c.up||c.upDefault):num(s.multiplierFactor));sub=cf*mf;detail=`${r1(mf)} ${s.multiplierLabel||""} @ $${fx(cf,cf<1?3:2)} ${s.costLabel||""}`.replace(/\s+/g," ").trim()}
  else if(t==="PerItemCwt"){const auto=s.unit==="PerFlightOfStairs"?c.flights:s.unit==="PerElevator"?c.elev:s.unit==="PerLongCarrySegment"?c.walks:s.unit==="PerAdditionalStop"?num(c.xstops):1;
    const n=N(q.units)??(auto||(ch.manual?1:0)),cost=N(q.cost)??num(s.cost),cwt=N(q.cwt)??c.cwt,mn=N(q.min)??num(s.minimumPrice);sub=n>0?Math.max(mn,n*cost*cwt):0;
    detail=`${n} ${n===1?unitName(s.unit):s.unit==="PerFlightOfStairs"?"flights of stairs":unitName(s.unit)+"s"} @ $${fx(cost)} per cwt and per ${unitName(s.unit)} (${r1(cwt)} cwt${mn?", $"+fx(mn)+" min":""})`}
  else if(t==="PerItem"){const n=N(q.units)??(s.unit==="PerAdditionalStop"?num(c.xstops)||1:1),cost=N(q.cost)??num(s.cost),mn=N(q.min)??num(s.minimumPrice);sub=n>0?Math.max(mn,n*cost):0;detail=`${n} @ $${fx(cost)}${mn?" ($"+fx(mn)+" min)":""}`}
  else if(t==="PerMile"){const mi=N(q.miles)??(milesOf(ch,c,/origin|destination|truck fee 500/i)),per=N(q.cost)??num(s.costPerMile),mn=N(q.min)??num(s.minimumCost),inc=num(s.includedMiles);
    sub=Math.max(mn,Math.max(0,mi-inc)*per);detail=`${r2(mi)} miles @ $${fx(per)} per mile ($${fx(mn)} min)`}
  else if(t==="MileageTable"){const mi=N(q.miles)??(milesOf(ch,c,/truck fee/i)),rows=(s.distanceRangeStartValues||[]).slice().sort((a,b)=>a.rangeStart-b.rangeStart);
    let v=0;rows.forEach(r=>{if(mi>=num(r.rangeStart))v=num(r.value)});const per=v>0&&v<=10;const amt=N(q.price)??(per?v*mi:v);sub=amt;detail=per?`${r2(mi)} miles @ $${fx(v)} per mile`:`${r2(mi)} miles (table)`}
  else if(t==="Hourly"){const crew=N(q.crew)??c.men,trucks=N(q.trucks)??c.trucks,rate=N(q.rate)??hrRate(c,crew,trucks),hrs=N(q.hours)??hrAuto(c),mh=N(q.minh)??0;
    const h=Math.max(hrs,mh);sub=rate*h;detail=`${trucks} truck${trucks===1?"":"s"}, ${crew} movers @ $${fx(rate)} / hr × ${r2(h)} hrs`}
  else if(t==="Fixed"){sub=N(q.price)??0;detail=q.detail||""}
  else if(t==="DistanceRate"||t==="Flat"){const p=N(q.price)??num(s.amount);sub=p;detail=q.note||""}
  else if(t==="PackingCwt"){const rate=N(q.rate)??0,cwt=N(q.cwt)??c.cwt;sub=rate*cwt;detail=`${r1(cwt)} cwt @ $${fx(rate)} per cwt`}
  else if(t==="Materials"){const L=(q.items||[]).filter(x=>num(x.n)>0);sub=L.reduce((a,x)=>a+num(x.n)*num(x.p),0);detail=L.map(x=>`${x.n} ${x.name}`).join(", ")}
  else if(t==="Valuation"){const p=N(q.price)??0;sub=p;detail=q.declared?`Declared value $${num(q.declared).toLocaleString()}${q.ded?", $"+q.ded+" deductible":""}`:(q.note||"")}
  else if(t==="Storage"){const m=N(q.months)??1,p=N(q.price)??0;sub=m*p;detail=`${m} month${m===1?"":"s"} @ $${fx(p)}`}
  else {const p=N(q.price)??0,n=N(q.qty)??1;sub=p*n;detail=n!==1?`${n} @ $${fx(p)}`:""}
  sub=r2(sub);const dp=num(ch.disc),disc=r2(Math.min(sub,ch.disc_amt!=null&&ch.disc_amt!==""?num(ch.disc_amt):sub*dp/100));
  return {sub,disc,detail}
}

/* turn the automatic price into editable charge lines (first time someone edits the charges) */
function seedCharges(base){
  const T=SET.tariff||{};
  return (base.lines||[]).map(l=>{const id=uid();
    if(l.k==="move"&&EST.method==="guaranteed")return {id,cat:"AdditionalServices",name:"Moving Service - Guaranteed Price (per cu ft)",type:"Guaranteed",q:{}};
    if(l.k==="move"&&EST.method==="hourly")return {id,cat:"MovingLabor",name:"Moving Labor - Hourly",type:"Hourly",q:{rate:num(EST.hourly_rate)||null,hours:num(EST.hourly_hours)||null}};
    if(l.k==="move")return {id,cat:"AdditionalServices",name:l.label,type:"Flat",q:{price:l.amount}};
    if(l.k==="stairs")return {id,cat:"AdditionalServices",name:l.label,type:"FlatFeeTwoFactor",s:{costFactor:num(T.stairs_per_cuft),multiplierLabel:"Upstairs cu ft",costLabel:"/ cuft",multiplierFactor:num(T.stairs_default_cuft)},q:{mult:num(EST.up_cuft)||null}};
    if(l.k==="elev")return {id,cat:"AdditionalServices",name:"Elevator",type:"PerItemCwt",s:{cost:num(T.elevator_per_cwt),unit:"PerElevator",minimumPrice:num(T.elevator_min)},q:{}};
    if(l.k==="walk")return {id,cat:"AdditionalServices",name:"Long Walk to Truck (per segment)",type:"PerItemCwt",s:{cost:num(T.walk_per_cwt),unit:"PerLongCarrySegment",minimumPrice:num(T.walk_min)},q:{}};
    if(l.k==="fuel"){const m=l.label.match(/\$(\d+(?:\.\d+)?) per mile, \$(\d+(?:\.\d+)?) min/);return {id,cat:"AdditionalServices",name:l.label,type:"PerMile",s:{costPerMile:m?num(m[1]):num(T.mile_rate),minimumCost:m?num(m[2]):num(T.mile_min),includedMiles:0},q:{}}}
    if(l.k==="svc"){const m=l.detail.match(/^(\d+(?:\.\d+)?) @ \$(\d+(?:\.\d+)?)/);return {id,cat:"AdditionalServices",name:l.label,type:"FlatFee",s:{amount:m?num(m[2]):l.amount},q:{qty:m?num(m[1]):1}}}
    if(l.k==="val")return {id,cat:"Valuation",name:l.label.replace(/^Valuation:\s*/,""),type:"Valuation",q:{price:l.amount}};
    return {id,cat:"Custom",name:l.label,type:"Custom",q:{price:l.amount,qty:1}};
  });
}

/* ---------- the price: charge lines when the estimate has them, otherwise the automatic price ---------- */
/* Booked jobs keep the values their charges were rated with (EST.rated: volume, miles, access, crew, hours), so opening an old job never changes its
   price. Since Dec 29, 2026 (Daniel: "you gotta connect everything to the inventory ... walking distance and handicap, and addresses for the type of the
   move, and the tariff") a change made in the CRM is followed at once, without "Re-rate shipment": see follow(). Completed and closed jobs still wait
   for the button. The Estimated total card is orange while the price does not match the job. Numbers typed into a charge (red dot) always stay.
   Leads and opportunities price live. */
const RATED_KEYS=["vol","rt","od","flights","elev","walks","xstops","up","men","trucks","hours","rate"];
const isBookedOpp=o=>["booked","completed","closed"].includes((o||{}).status);
const rateSnap=c=>{const r={};RATED_KEYS.forEach(k=>r[k]=num(c[k]));return r};
const rateDiff=(a,b)=>RATED_KEYS.some(k=>Math.abs(num(a[k])-num(b[k]))>0.01);
const OVR=["vol","rate","min","crew","trucks","hours","minh","units","cost","cwt","miles","mult"];
const isOverridden=ch=>{const q=ch.q||{};return OVR.some(k=>q[k]!=null&&q[k]!=="")};
const _calc=window.calcEstimate;
/* what the open booked estimate looked like the last time it was priced; another estimate object = another job or a fresh copy */
const FOL={est:null,snap:null};
const followNow=()=>{if(FOL.snap)FOL.snap={...FOL.snap,vol:-1}};
function follow(est,opp,c){
  if(FOL.est!==est){FOL.est=est;FOL.snap=rateSnap(c);return}
  if(!rateDiff(FOL.snap,c))return;
  const was=FOL.snap,r=est.rated||{};FOL.snap=rateSnap(c);
  est.charges.forEach(ch=>{if(ch.type==="Fixed")countFixed(ch,was,c)});
  hcEnsure(c,was);if(c.rt>0)fuelTier(est,c.vol,c.rt);
  /* a new address clears the miles until the route is worked out: the old miles count until then, never the bare minimum */
  est.rated={...rateSnap(c),...(c.rt>0?{}:{rt:num(r.rt),od:num(r.od)})}}
/* the three "Fuel & Travel" fees of the local tariffs: which one counts follows the miles and the volume. Same rule in SQL crm_inv_rerate */
function fuelTier(est,vol,rt){const T=SET.tariff||{},L=est&&est.charges;if(!Array.isArray(L)||isLD(P.opp))return;
  const long=rt>=num(T.long_miles),big=!long&&(est.method||"guaranteed")==="guaranteed"&&vol>=num(T.large_threshold),k=long?"long":big?"big_mile":"mile",per=num(long?T.long_rate:T[k+"_rate"]),mn=num(T[k+"_min"]);
  const name="Fuel & Travel ("+(long?`round trip ${T.long_miles}+ mi`:big?`over ${T.large_threshold} cu ft, round trip`:"round trip")+`, $${per} per mile, $${mn} min)`;
  L.forEach(ch=>{const q=ch.q||{};if(ch.type!=="PerMile"||!/^Fuel & Travel \((round trip|over )/.test(ch.name||"")||ch.name===name||["cost","min","miles"].some(x=>q[x]!=null&&q[x]!==""))return;
    ch.name=name;ch.s={...(ch.s||{}),costPerMile:per,minimumCost:mn}})}
/* lines copied from Smart Moving hold the number of flights, elevators, walk segments or miles in their text */
function countFixed(ch,was,c){const q=ch.q=ch.q||{},d=String(q.detail||""),n=s=>num(String(s||"").replace(/,/g,"")),T=SET.tariff||{};
  let m=d.match(/^([\d.,]+) (elevators?|flights? of stairs|long carry segments?) @ \$([\d.,]+) per cwt[^(]*(?:\(min: \$([\d.,]+)\))?/);
  if(m){const k=/^e/.test(m[2])?"elev":/^f/.test(m[2])?"flights":"walks",u=[["elevator","elevators"],["flight of stairs","flights of stairs"],["long carry segment","long carry segments"]][k==="elev"?0:k==="flights"?1:2];
    if(c[k]===was[k]||n(m[1])!==num(was[k]))return;const mn=m[4]?n(m[4]):k==="elev"?num(T.elevator_min):k==="walks"?num(T.walk_min):0,p=c[k]*n(m[3])*c.cwt;q.price=c[k]>0?r2(Math.max(mn,p)):0;
    q.detail=d.replace(/^[\d.,]+ (elevators?|flights? of stairs|long carry segments?)/,c[k]+" "+u[c[k]===1?0:1]).replace(/\s*\(min: [^)]*\)/,"").trim()+(mn>p&&c[k]>0?` (min: $${fx(mn)})`:"");return}
  m=d.match(/^((?:1 Truck x )?)([\d.,]+) miles @ \$([\d.,]+) per mile(?: \(\$([\d.,]+) min)?/i);
  if(m){const v=n(m[2]),k=["rt","od"].find(x=>num(was[x])>0&&Math.abs(v-num(was[x]))<=1);if(!k||!(c[k]>0)||c[k]===was[k])return;q.price=r2(Math.max(n(m[4]),c[k]*n(m[3])));q.detail=d.replace(/^((?:1 Truck x )?)[\d.,]+/i,(_,a)=>a+c[k])}}
window.calcEstimate=function(est,opp,S){
  const base=_calc.apply(this,arguments);
  const own=!!est&&typeof EST!=="undefined"&&est===EST&&typeof P!=="undefined"&&P&&opp===P.opp&&isBookedOpp(opp);
  if(own&&!Array.isArray(est.charges))est.charges=seedCharges(base); /* booked: charge lines like SM, same price */
  if(!est||!Array.isArray(est.charges)) return base;
  const c=ctxOf(est,opp,base);let pc=c,outdated=false;
  if(own){if(!est.rated||typeof est.rated!=="object")est.rated=rateSnap(c);
    if(opp.status==="booked")follow(est,opp,c);
    if(rateDiff(est.rated,c)){outdated=true;const w=Math.round(num(est.rated.vol)*num((SET.tariff||{}).lb_per_cuft||7));pc={...c,...est.rated,weight:w,cwt:w/100}}}
  const L=est.charges.map(ch=>{const r=priceCharge(ch,pc);return {k:"ch",id:ch.id,cat:ch.cat,job:ch.job||"j1",label:ch.name,detail:r.detail,...(ch.type==="Materials"?{items:(ch.q&&ch.q.items||[]).filter(x=>num(x.n)>0).map(x=>({name:x.name,n:num(x.n),p:num(x.p)}))}:{}),amount:r.sub,disc:r.disc,ov:isOverridden(ch)}});
  const subtotal=r2(L.reduce((a,l)=>a+l.amount,0)),lineDisc=r2(L.reduce((a,l)=>a+l.disc,0));
  const discount=Math.min(subtotal,lineDisc+Math.max(0,num(est.discount))),total=r2(subtotal-discount);
  const dep=(S||SET).deposits||{},deposit=Math.min(total,num((window.crmDeposit&&crmDeposit((opp||{}).move_type,total))??dep[(opp||{}).move_type||"Local"]??dep.Local));
  const moving=L.filter(l=>/Moving Service|Labor|Stairs|Elevator|Walk|Truck|Shared|Transport/i.test(l.label)).reduce((a,l)=>a+l.amount,0);
  const profit=r2(total-base.cost);
  return {...base,lines:L,subtotal,discount,total,deposit,profit,outdated,profitPct:total?profit/total*100:0,laborPct:moving?base.labor/moving*100:base.laborPct,
   warnings:(base.warnings||[]).filter(w=>/Special rate/.test(w))};
};
if(typeof EST!=="undefined"&&EST&&typeof P!=="undefined"&&P)CALC=calcEstimate(EST,P.opp);

/* The inventory changed: bring every charge that follows cubic feet to the new volume, on booked jobs too (Daniel, Dec 22 2026).
   Same rules as SQL crm_inv_rerate, which does this for the customer's and the movers' page: change both together.
   Never touched: flat prices, truck fees, miles, services, valuation, and typed numbers that do not match the old volume.
   Finished jobs (completed, closed) keep their price until "Re-rate shipment" is pressed. v0/up0 = volume before the change. */
function relineFixed(ch,x){
  const q=ch.q=ch.q||{},d=String(q.detail||""),T=SET.tariff||{},n=s=>num(String(s||"").replace(/,/g,"")),near=v=>Math.abs(v-x.v0)<=Math.max(1,x.v0*0.35);
  const tier=v=>v>=(num(T.large_threshold)||750)?(num(T.rate_large)||1.5):(x.src||num(T.rate_small)||1.25),min=num(T.min_cuft),cwt=Math.round(x.v1*num(T.lb_per_cuft||7))/100;
  let m=d.match(/^([\d.,]+) cuft( minimum)? @ \$([\d.,]+) \/ cuft/);
  if(m){const was=n(m[1]);let rate=n(m[3]);if(!near(was)&&!(m[2]&&was<=min))return;
    if(x.local&&!x.ovr&&x.guaranteed&&(Math.abs(rate-tier(was))<0.005||Math.abs(rate-x.own)<0.005))rate=x.own||tier(x.v1);
    const bill=x.local||m[2]?Math.max(x.v1,min):x.v1;q.price=r2(bill*rate);q.detail=`${bill} cuft${bill>x.v1?" minimum":""} @ $${fx(rate)} / cuft`;
    ch.name=String(ch.name||"").replace(/(Guaranteed Price )\((\d+ cu ft minimum|per cu ft)\)/,(_,a)=>a+(bill>x.v1?`(${min} cu ft minimum)`:"(per cu ft)"));return}
  m=d.match(/^([\d.,]+) cuft @ \$([\d.,]+) \/ ([\d.,]+) cuft$/);
  if(m){if(n(m[3])>0&&near(n(m[1]))){q.price=r2(x.v1*n(m[2])/n(m[3]));q.detail=d.replace(/^[\d.,]+/,x.v1)}return}
  m=d.match(/^([\d.,]+) Upstairs cu ft @ \$([\d.,]+)/);
  if(m){const was=n(m[1]),up=x.v0>0&&Math.abs(was-x.v0)<=1?x.v1:x.up0>0&&x.up1>0&&Math.abs(was-x.up0)<=1?x.up1:null;if(up!=null){q.price=r2(up*n(m[2]));q.detail=d.replace(/^[\d.,]+/,up)}return}
  m=d.match(/^([\d.,]+) (elevators?|flights? of stairs|long carry segments?) @ \$([\d.,]+) per cwt[^(]*(?:\(min: \$([\d.,]+)\))?/);
  if(m&&x.v1!==x.v0){const mn=m[4]?n(m[4]):/^elev/.test(m[2])?num(T.elevator_min):/^long/.test(m[2])?num(T.walk_min):0,p=n(m[1])*n(m[3])*cwt;q.price=r2(Math.max(mn,p));
    q.detail=d.replace(/\s*\(min: [^)]*\)/,"").trim()+(mn>p?` (min: $${fx(mn)})`:"")}
}
window.crmInvRerate=function(v0,up0){
  const o=P.opp,T=SET.tariff||{};if(["completed","closed"].includes(o.status))return false;
  const inv=invTotals({...EST,manual_vol:""}),src=SET.sources&&SET.sources[o.source];
  const v1=num(EST.manual_vol)>0?num(EST.manual_vol):inv.vol,typed=(k,was,to)=>q=>{if(q[k]!=null&&q[k]!==""&&Math.abs(num(q[k])-was)<=(k==="cwt"?0.15:1))q[k]=to};
  const x={v0,v1,up0,up1:inv.up,local:!isLD(o),guaranteed:(EST.method||"guaranteed")==="guaranteed",ovr:num(EST.rate_override),own:tariffRate(EST,SET),src:src&&num(src.rate)>0?num(src.rate):0};
  if(v0>0&&num(EST.up_cuft)>0&&Math.abs(num(EST.up_cuft)-v0)<=1)EST.up_cuft=v1;
  (Array.isArray(EST.charges)?EST.charges:[]).forEach(ch=>{const q=ch.q=ch.q||{};
    if(ch.type==="Fixed")relineFixed(ch,x);
    else if(ch.type==="Guaranteed")typed("vol",v0,null)(q);
    else if(ch.type==="PerItemCwt"||ch.type==="PackingCwt")typed("cwt",v0*num(T.lb_per_cuft||7)/100,null)(q);
    else if(ch.type==="FlatFeeTwoFactor"&&/upstairs/i.test(ch.name)&&num(q.mult)>0){if(v0>0&&Math.abs(num(q.mult)-v0)<=1)q.mult=v1;else if(up0>0&&x.up1>0&&Math.abs(num(q.mult)-up0)<=1)q.mult=x.up1}});
  {const c=ctxOf(EST,o,_calc(EST,o));if(Math.abs(v1-v0)>0.01)fuelTier(EST,v1,c.rt)}
  if(EST.rated&&Array.isArray(EST.charges)){const c=rateSnap(ctxOf(EST,o,_calc(EST,o)));["vol","up","men","trucks","hours","rate"].forEach(k=>EST.rated[k]=c[k])}
  return true};

/* =====================================================================
   ESTIMATE TAB
   ===================================================================== */
const SX=()=>window.SX||{};
const ROOMS=[["Additional Room",75],["Basement",100],["Dining Room",110],["Kitchen",100],["Garage",100],["Living Room",100],["Office",75],["Patio",100]];
const sizeVol=()=>{const v=Math.round(typicalVol(P.opp.move_size,SET)||0);return v?v+ROOMS.reduce((a,x)=>a+((EST.add_rooms||[]).includes(x[0])?x[1]:0),0):0};
const mayEdit=()=>{if(!window.can||window.can("EstimateEditor"))return true;toast("Your role cannot edit estimates",true);return false};
document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.classList&&e.target.classList.contains("ved")){e.preventDefault();e.target.click()}});
if(typeof IC==="object"){IC.info=IC.info||"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 7.500v.5";IC.clip=IC.clip||"M9 5H6v16h12V5h-3M9 3h6v4H9zM9 11h6M9 15h4";IC.lock=IC.lock||"M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3";IC.reload=IC.reload||"M20 12a8 8 0 1 1-2.500-5.800M20 4v4.500h-4.500"}
let MENU=null;
/* Estimated profitability, Smart Moving's way: crew pay, sales commission, truck expense and fuel cost.
   A copied Smart Moving estimate uses Smart Moving's own numbers; a CRM estimate uses the same rates. */
const truckJobs=()=>isLD(P.opp)?Math.min(4,Math.max(1,Math.round(num(EST.truck_jobs))||(!EST.ld||EST.ld==="shared"?2:1))):1;
function smProfit(){const c=CALC,X=(P.smx||{}).exp,R=Object.assign({crew_rate:26,sales_pct:4,truck_mile:0.5,fuel_mile:1},SET.sm_profit||{});{const cr=window.crmProfit&&window.crmProfit.crewRate();if(cr)R.crew_rate=cr}
  /* expenses added by hand (extra.job_expenses, the Profitability tab's list): a cost only, the customer's price never sees them */
  const man=((P.opp.extra||{}).job_expenses||[]).map((x,i)=>({name:x.name||"Expense",desc:x.note||"",job:"",total:num(x.amount),man:i})),manT=r2(man.reduce((a,x)=>a+x.total,0));
  if(X&&X.totals&&EST.src==="sm"){const v=num(X.totals.revenue),n=r2(num(X.totals.net)-manT);return {comp:X.comp||[],other:[...(X.other||[]),...man],disc:X.disc||[],revenue:v,cost:r2(num(X.totals.cost)+manT),net:n,pct:manT?(v?n/v*100:0):num(X.totals.pct)*100,src:"sm"}}
  const job=(P.opp.quote_number||"")+"-1",mi=num(EST.rt_miles),T=Math.max(1,num(c.trucks)||1),men=num(c.men),hrs=Math.max(num(c.hours),num((SET.tariff||{}).min_hours));
  /* long-distance crew pay, Daniel's rule: $24 an hour for loading and unloading, and $24 an hour for the round-trip drive (map time + 10% for traffic), the drive split between the jobs on the truck */
  const LD=isLD(P.opp),lg=((P.opp.extra||{}).legs||{}).legs||[],driveH=LD?r2((lg.length?lg.reduce((a,l)=>a+num(l.min),0)/60:mi/50)*1.1):0,ldRate=num(R.ld_crew_rate)||24;
  const comp=LD?[{role:"Crew, loading and unloading",job,total:r2(men*hrs*ldRate),auto:true},{role:`Crew, driving ${fx(driveH,1)} h round trip incl. 10% traffic${truckJobs()>1?", split across "+truckJobs()+" jobs":""}`,job,total:r2(men*driveH*ldRate/truckJobs()),auto:true},{role:"Salesperson",job,total:r2(num(c.total)*num(R.sales_pct)/100),auto:true}]:[{role:"Crew",job,total:r2(men*hrs*num(R.crew_rate)),auto:true},{role:"Salesperson",job,total:r2(num(c.total)*num(R.sales_pct)/100),auto:true}];
  /* long-distance trips carry more than one job on the truck: the truck and fuel cost of the trip is split between them (shared truck: 2 unless changed) */
  const nj=truckJobs(),sh=nj>1?`, split across ${nj} jobs on the truck`:"";
  const other=[{name:"Truck Expenses",desc:`Average truck expense x ${T} truck${T>1?"s":""}${sh}`,job,total:r2(mi*num(R.truck_mile)*T/nj),auto:true},{name:"Fuel Cost",desc:`Average fuel cost x ${T} truck${T>1?"s":""}${sh}`,job,total:r2(mi*num(R.fuel_mile)*T/nj),auto:true},...man];
  const cost=r2([...comp,...other].reduce((a,x)=>a+num(x.total),0)),rev=num(c.total),net=r2(rev-cost);
  return {comp,other,disc:[],revenue:rev,cost,net,pct:rev?net/rev*100:0,src:"crm",R}}
/* profit against the target in Settings: green at the target, amber under it, red under 30% */
const pfTarget=()=>window.crmProfit?window.crmProfit.target(P.opp.move_type):30;
const pfColor=v=>v>=0?"var(--pfg)":"#e37f46";
/* the eye on Est. profit: hides the numbers on this computer and leaves only a thumb up or down */
const pfHid=()=>{try{return localStorage.getItem("es_pf")==="0"}catch(_){return false}};
ACT.smxpfeye=()=>{try{localStorage.setItem("es_pf",pfHid()?"1":"0")}catch(_){}refreshEst()};
/* price that would reach the target (CRM estimates only: a copied Smart Moving estimate keeps Smart Moving's numbers) */
function pfNeed(p){if(p.src!=="crm"||!window.crmProfit||!(p.revenue>0)||p.pct>=pfTarget())return null;const sales=p.comp.filter(x=>x.role==="Salesperson").reduce((a,x)=>a+num(x.total),0);return window.crmProfit.price(p.cost-sales,p.R.sales_pct,pfTarget())}
function kpis(){const c=CALC,o=P.opp,inv=c.inv||{},pf=smProfit(),hid=pfHid(),pok=pf.pct>=pfTarget();
  /* Dec 22, 2026: like Smart Moving, show the typical volume for the move size until an inventory or a typed volume exists (display only, the price is not changed) */
  let tv=0;try{if(!(num(c.vol)>0)&&!(num(EST.manual_vol)>0))tv=sizeVol()}catch(_){tv=0}
  const tna=tariffOff(o);
  return `<div class="kpis">
   <div class="card kpi"><div class="in"><div class="lbl">Move size</div><div class="v"><select data-chg="oppf" data-f="move_size" aria-label="Move size">${opts(plist(SET.sizes).map(a=>a[0]),o.move_size)}</select></div></div>
    <div class="ft"><a href="#" data-act="smxrooms" title="Rooms on top of the move size">${ic("plus")} Add rooms${(EST.add_rooms||[]).length?" ("+EST.add_rooms.length+")":""}</a></div></div>
   <div class="card kpi"><div class="in"><div class="lbl" style="display:flex;justify-content:space-between">Volume &amp; Weight <a href="#" data-act="inventory" class="lnk">${ic("clip")}INVENTORY</a></div><div class="v" data-act="smxvol" title="Change the volume" style="cursor:pointer;${tv?"flex-wrap:nowrap;font-size:17px;gap:4px;white-space:nowrap":""}"><span class="ved" role="button" tabindex="0" data-act="smxved" data-k="v" title="Type the cubic feet">${tv?"≈"+tv.toLocaleString():r1(c.vol)}</span><small>cuft</small> | <span class="ved" role="button" tabindex="0" data-act="smxved" data-k="w" title="Type the pounds">${tv?"≈"+Math.round(tv*7).toLocaleString():c.weight}</span><small>lbs</small></div></div>
    <div class="ft"><a href="#" data-act="smxvmenu" title="Choose where the volume comes from">${ic("gear")} ${tv||c.volAuto||(num(EST.manual_vol)>0&&EST.vol_mode==="size")?"Calculated from move size":num(EST.manual_vol)>0?"Manually calculated":"Calculated from inventory"}</a></div></div>
   <div class="card kpi tot${c.outdated?" out":""}${tna?" tna":""}"><div class="in"><div class="lbl" style="display:flex;justify-content:space-between">Estimated total${c.outdated?`<span class="ood" title="Your shipment rating is out of date.">ⓘ</span>`:""}${tna?`<span class="ood" role="img" title="Your selected tariff does not apply to this opportunity." aria-label="Your selected tariff does not apply to this opportunity.">ⓘ</span>`:""}</div><div class="v" title="Deposit to book ${money0(c.deposit)}">${money(c.total)}</div></div>
    <div class="ft"><a href="#" data-act="smxrerate">${ic("reload")} Re-rate shipment</a></div></div>
   <div class="card kpi pr"><div class="in"><div class="lbl" style="display:flex;justify-content:space-between"><span>Est. profit</span> <a href="#" data-act="smxrecalc" class="lnk">${ic("reload")}RECALCULATE</a></div><div class="v" style="color:${pfColor(pf.pct)}" title="Crew pay ${fx(pf.revenue?(pf.comp||[]).filter(x=>/^crew/i.test(x.role||'')).reduce((a,x)=>a+num(x.total),0)/pf.revenue*100:0,0)}% of the job total">${hid?`<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" role="img" aria-label="${pok?"At or over the target":"Under the target"}" style="${pok?"":"transform:rotate(180deg)"}"><path d="M7 11v9H3v-9zM7 11l4-8a2 2 0 0 1 3 2l-1 4h6a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7"/></svg>`:`${fx(pf.pct,2)}% (${money(pf.net)})`}</div>${pf.revenue>0&&!hid?`<div class="sml ${pok?"mut":"pfl"}" style="margin-top:2px" title="Gross Profit Targets in Settings">Target ${fx(pfTarget(),0)}%</div>`:""}${isLD(o)&&pf.src!=="sm"?`<div class="sml mut" style="margin-top:2px">Truck and fuel split across <select data-chg="smxtruckjobs" aria-label="Jobs sharing the truck" style="width:auto;padding:0 2px;height:auto">${[1,2,3,4].map(n=>`<option ${n===truckJobs()?"selected":""}>${n}</option>`).join("")}</select> job${truckJobs()>1?"s":""} on the truck</div>`:""}</div>
    <div class="ft"><a href="#" data-act="smxbreak">${ic("info")} Summary breakdown</a><span class="sp" style="flex:1"></span><button class="kb" data-act="smxpfeye" title="${hid?"Show":"Hide"} the profit" aria-label="${hid?"Show":"Hide"} the profit"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>${hid?"":'<path d="M4 4l16 16"/>'}</svg></button></div></div></div>`}

/* Trip Info like Smart Moving: Pick-up / Delivery Spread with First Available, Last Available, Preferred Time and Window
   (extra.spread {pu_from,pu_to,pu_time,pu_win,de_from,de_to,de_time,de_win,on}) */
const SP_TIMES=(()=>{const a=[];for(let m=6*60;m<=20*60;m+=30){const h=Math.floor(m/60),mm=m%60;a.push([`${String(h).padStart(2,"0")}:${String(mm).padStart(2,"0")}`,`${h%12||12}:${String(mm).padStart(2,"0")} ${h<12?"AM":"PM"}`])}return a})();
const SP_WINS=[[60,"1 hour"],[120,"2 hours"],[180,"3 hours"],[240,"4 hours"],[300,"5 hours"],[360,"6 hours"]];
function tripCard(){const o=P.opp,ex=o.extra||{},ld=isLD(o),sp=ex.spread||{},has=Object.keys(sp).some(k=>k!=="on"&&sp[k]),open=TRIPOPEN||has||sp.on||ld;
  const sel=(f,list,v)=>`<select class="spsel ${v?"":"ns"}" data-chg="smxsp" data-f="${f}"><option value="">Not Set</option>${list.map(([k,n])=>`<option value="${k}" ${String(v)===String(k)?"selected":""}>${n}</option>`).join("")}</select>`;
  const day=(f,v)=>`<span class="spdw ${v?"":"ns"}"><input type="date" class="spd" data-chg="smxsp" data-f="${f}" value="${esc(v||"")}" aria-label="${v?"":"Not Set"}"></span>`;
  const row=(t,k)=>`<div class="sprow"><div class="spk">${t}</div><div><small>First Available</small>${day(k+"_from",sp[k+"_from"])}</div><div><small>Last Available</small>${day(k+"_to",sp[k+"_to"])}</div><div><small>Preferred Time</small>${sel(k+"_time",SP_TIMES,sp[k+"_time"])}</div><div><small>Window</small>${sel(k+"_win",SP_WINS,sp[k+"_win"])}</div></div>`;
  return `<div class="card trip2${open&&SHUT.tr?" cl":""}" data-fold><div class="hd"><h3 class="ct">Trip Info</h3><span class="sp"></span>${open?(ld?`<span class="sml mut">${esc(o.move_type)}</span>`:"")+foldBtn("tr","the trip info"):`<button class="sec-link" data-act="smxtrip">${ic("plus")}Add pick-up / delivery spread</button>`}</div>
   ${open?`<div class="sph"><span>Pick-up / Delivery Spread</span>${sp.on||has?`<button class="kb" data-act="smxspdel" title="Remove the spread" aria-label="Remove the spread"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#e37f46" stroke-width="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button>`:""}</div>${row("Pick-up","pu")}${row("Delivery","de")}`:""}</div>`}

/* Documents: one compact line until opened (Smart Moving keeps them behind a Docs button) */
function docsCompact(){if(typeof window.smxDocsCard==="function")return window.smxDocsCard();if(typeof docsCard!=="function")return "";const h=docsCard();
  const tot=(h.match(/class="pill /g)||[]).length,sg=(h.match(/class="pill g"/g)||[]).length,n=(h.match(/data-act="sxdoc"/g)||[]).length;
  if(DOCSOPEN)return h.replace('<span class="sp"></span>','<span class="sp"></span><a href="#" class="lnk" data-act="smxdocs" style="margin-right:8px">Hide</a>');
  return `<div class="card"><div class="doccol" data-act="smxdocs"><h3 class="ct" style="margin:0">${ic("doc")} Documents</h3><span class="lnk">Show ▾</span></div>
   <div class="sml mut" style="margin-top:6px">${n} documents${tot?` · <b style="color:${sg===tot?"#1e7a37":"rgba(0,0,0,.75)"}">${sg} of ${tot} signed</b>`:""}</div></div>`}

const svcTypes=()=>{const S=window.crmServices&&crmServices();if(S)return S;const L=((SET.sm_est||{}).service_types||[]).filter(x=>x.active!==false&&!/^Custom/i.test(x.name)).map(x=>x.name);return L.length?L:lines(SET.service_types)};
const jobsOf=()=>{const o=P.opp,j1={id:"j1",type:o.service_type||"Moving",date:o.service_date||"",window:(o.extra||{}).arrival_window||"",main:1};return [j1,...(Array.isArray(EST.jobs)?EST.jobs:[])]};
let JOB="j1";
const jobId=l=>(EST.jobs||[]).some(j=>j.id===l.job)?l.job:"j1"; /* a charge of a job that is gone counts with the first one */
/* the money of one job. The discount of the whole opportunity belongs to the first job, so the jobs always add up to the opportunity total */
const jobSum=id=>{const c=CALC,L=c.lines.filter(l=>jobId(l)===id),sub=r2(L.reduce((a,l)=>a+l.amount,0)),own=c.lines.reduce((a,l)=>a+num(l.disc),0),disc=r2(L.reduce((a,l)=>a+num(l.disc),0)+(id==="j1"?Math.max(0,num(c.discount)-own):0));return {sub,disc,total:r2(sub-disc)}};
/* crew, hours and rate as the labor line of a job prices them (typed here or copied from Smart Moving) */
function jobLabor(id){const l=CALC.lines.find(l=>jobId(l)===id&&/\/\s*(hr|hour)/i.test(l.detail||"")&&/labor|hourly|pack/i.test(l.label+" "+(l.cat||"")));if(!l)return null;const d=l.detail,m=re=>{const x=d.match(re);return x?num(x[1].replace(/,/g,"")):null},hm2=d.match(/(\d+)h(?:\s*(\d+)m)?/);
  return {rate:m(/\$([\d.,]+)\s*\/\s*h/i),trucks:m(/(\d+)\s*trucks?/i),men:m(/(\d+)\s*(?:crew|movers?)/i),hours:hm2?num(hm2[1])+num(hm2[2])/60:m(/×\s*([\d.]+)/)}}
const jobDay=d=>new Date(d+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});
const jobHrs=h=>hfmt(h).replace(/ 0m$/,"");
const curJob=()=>{const J=jobsOf();return J.find(j=>j.id===JOB)||J[0]};
/* job 1 is the opportunity itself (its columns and extra), every other job keeps all of its own values in EST.jobs[]:
   {id,type,date,window,end_date,trucks,men,hours,confirmed,notes}. window.estJob lets the date window write to the right one */
function jobPut(id,patch){const j=(Array.isArray(EST.jobs)?EST.jobs:[]).find(x=>x.id===id);if(!j||!mayEdit())return false;Object.entries(patch).forEach(([k,v])=>{if(v===""||v==null){if(["type","date","window"].includes(k))j[k]="";else delete j[k]}else j[k]=v});save();return true}
window.estJob={cur:()=>{const j=curJob();return j.main?null:{...j}},put:jobPut};
function jobCard(){const o=P.opp,c=CALC,ex=o.extra||{},J=jobsOf();if(!J.some(j=>j.id===JOB))JOB="j1";const cur=curJob(),main=!!cur.main,no=o.quote_number+"-"+(J.findIndex(j=>j.id===cur.id)+1),I=SMI(),sj=(I.jobs||[])[0]||{},aj=(((P.smx||{}).acc||{}).jobs||[])[0]||{};
  const win=main?ex.arrival_window||sj.arrival||"":cur.window||"",d=cur.date?jobDay(cur.date):main?"No move date":"No date",end=(main?ex.end_date:cur.end_date)||"",endD=end?jobDay(end):"";
  const inprog=main&&(I.inProgress||aj.inProgress)&&!aj.finalized&&o.status!=="completed"&&o.status!=="closed",conf=main?ex.confirmed==="yes":cur.confirmed===true||cur.confirmed==="yes";
  const booked=["booked","completed","closed"].includes(o.status),done=["completed","closed"].includes(o.status);
  /* another job is its own card on the dispatch board: scheduled once it has a truck slot there */
  const badge=!main?window.sfJobBadgeX?window.sfJobBadgeX(o,cur):`<span class="chipg ${done?"st-ok sf-sch":""}">${done?"Scheduled":"Unscheduled"}</span>`:window.sfJobBadge?window.sfJobBadge(o):`<span class="chipg ${booked?"st-ok":""}">${booked?"Scheduled":STAT[o.status]||o.status}</span>`;
  const lab=jobLabor(cur.id)||{},cr=main?{trucks:c.trucks,men:c.men,hours:c.hours}:{trucks:N(cur.trucks)??lab.trucks??0,men:N(cur.men)??lab.men??0,hours:N(cur.hours)??lab.hours??0},rate=EST.method==="hourly"&&lab.rate?lab.rate:0,mh=num((SET.tariff||{}).min_hours);
  const F=(l,a,v,x)=>`<label>${l}<input ${a} value="${esc(v??"")}" ${x||""}></label>`,jf=f=>`data-chg="smxjobf" data-j="${esc(cur.id)}" data-f="${f}"`;
  const off=!main&&(cur.men&&lab.men&&num(cur.men)!==lab.men||cur.hours&&lab.hours&&Math.abs(num(cur.hours)-lab.hours)>0.01);
  return `<div><div class="jobtabs">${J.map((j,i)=>`<div class="jt" data-act="smxjob" data-j="${esc(j.id)}" style="cursor:pointer;${j.id===JOB?"":"border-bottom-color:transparent"}"><b>${esc(j.type)}</b><span><span>${j.date?sdate(j.date):"no date"}</span><span>${o.quote_number}-${i+1}</span></span></div>`).join("")}<div class="add" data-act="smxaddjob" style="cursor:pointer">${ic("plus")}Add Job</div></div>
  ${inprog?`<div class="jip">This job is in progress. <span class="i">ⓘ</span></div>`:""}
  <div class="card job"><div class="jh"><a href="#" class="nm" data-act="smxjobtypeq" title="Change the service type">${esc(cur.type)}</a><span class="mut">${no}</span><span style="flex:1"></span>
    ${badge}<span class="chipg ${conf?"st-ok":"st-no"}">${conf?"Confirmed":"Unconfirmed"}</span>${inprog?`<span class="chipg st-ok">In Progress</span>`:""}<button class="kb" data-act="smxjobmenu" aria-label="Job options" aria-haspopup="menu">⋮</button></div>
   <div class="meta"><span title="Trucks · click to change" data-act="smxjobedit">${ic("truck")} ${cr.trucks}</span><span title="Movers · click to change" data-act="smxjobedit">${ic("users")} ${cr.men}</span>${rate?`<span title="Hourly rate" style="cursor:default">${ic("dollar")} $${fx(rate)}/hr</span>`:""}<span title="Estimated hours · click to change" data-act="smxjobedit">${ic("clock")} ${cr.hours?jobHrs(cr.hours):"--"} (Min. Hrs. ${mh?jobHrs(mh):"--"})</span></div>
   <div class="row"><button class="chipb" data-act="smxdate" title="Pick the date and arrival window">${ic("cal")}${esc(d)}${win?" @ "+esc(win):""}${endD?" → "+esc(endD):""}</button>${win?"":`<button class="chipb" data-act="smxdate" title="Pick the arrival window for this date">${ic("plus")}Add arrival window</button>`}${endD?"":`<button class="chipb" data-act="smxenddate">${ic("plus")}Add End Date</button>`}<span class="chipg">Est. Moving Charges <b style="margin-left:6px">${money(jobSum(cur.id).total)}</b></span><button class="chipb" data-act="smxjobedit">${ic("edit")}Edit job details</button></div>
   ${JOBEDIT?`<div class="jedit"><div class="grid" style="margin:0">${main?`<label>Move date<input type="date" data-chg="oppf" data-f="service_date" value="${esc(o.service_date||"")}"></label>
    <label>Arrival window<select data-chg="estx" data-f="arrival_window">${opts(lines(SET.windows),win)}</select></label>
    <label>End date (multi-day)<input type="date" data-chg="estx" data-f="end_date" value="${esc(ex.end_date||"")}"></label>
    <label>Movers (blank = auto)<input type="number" min="1" data-chg="estf" data-f="men" value="${esc(EST.men??"")}" placeholder="${c.men}"></label>
    <label>Hours (blank = auto)<input type="number" step="0.25" min="0" data-chg="estf" data-f="hours" value="${esc(EST.hours??"")}" placeholder="${c.hours||""}"></label>
    <label>Round-trip miles<input type="number" step="any" data-chg="estf" data-f="rt_miles" value="${esc(EST.rt_miles??"")}"></label>
    <label>Binding type<select data-chg="smxbind">${bindOpts(o)}</select></label>
    <label class="chk" style="align-self:end"><input type="checkbox" data-chg="estx" data-f="confirmed" ${conf?"checked":""}> Customer confirmed</label></div>`:`${F("Job date",`type="date" ${jf("date")}`,cur.date)}
    <label>Arrival window<select ${jf("window")}>${opts(lines(SET.windows),win)}</select></label>
    ${F("End date (multi-day)",`type="date" ${jf("end_date")}`,end)}${F("Trucks",`type="number" min="0" ${jf("trucks")}`,cur.trucks,`placeholder="${lab.trucks??""}"`)}${F("Movers",`type="number" min="0" ${jf("men")}`,cur.men,`placeholder="${lab.men??""}"`)}${F("Hours",`type="number" step="0.25" min="0" ${jf("hours")}`,cur.hours,`placeholder="${lab.hours??""}"`)}
    <label class="chk" style="align-self:end"><input type="checkbox" ${jf("confirmed")} ${conf?"checked":""}> Customer confirmed</label></div>${off?`<p class="hrn">The labor charge of this job is priced for ${lab.men} movers and ${jobHrs(lab.hours)}. Open the charge to change the price.</p>`:""}`}
    <div style="text-align:right;margin-top:8px"><button class="btn sm" data-act="smxjobedit">Done</button></div></div>`:""}</div></div>`}
const hfmt=h=>{h=num(h);const m=Math.round(h*60);return Math.floor(m/60)+"h "+(m%60)+"m"};
let JOBEDIT=false,ACCOPEN=false,DOCSOPEN=false,TRIPOPEN=false;

/* Stops, laid out like Smart Moving: grey band inside the job, white stop rows, legs on one line */
const addrOf=(o,p)=>{let a=String(o[p+"_address"]||"").trim();const c=o[p+"_city"],z=o[p+"_zip"];if(c&&!a.toLowerCase().includes(String(c).toLowerCase()))a+=(a?", ":"")+c;if(z&&!a.includes(String(z)))a+=(a?" ":"")+z;return a};
const OFFICE=()=>(SET.company||{}).address||"1720 Cleveland Ave, National City, CA 91950";
const zurl=a=>"https://www.zillow.com/homes/"+encodeURIComponent(String(a||"").trim())+"_rb/";
const hm=m=>{m=Math.round(num(m));return m<60?m+"m":Math.floor(m/60)+"h "+(m%60)+"m"};
/* ---------- Stops like Smart Moving: Dispatch start/end, every stop (origin, extra stops, destination),
   Add Stop / Edit Stop pop-up (type, address or Custom Address, property name, unit, property type, parking,
   stairs, walk distance, elevator, handicaps), Notes, Remove Stop, Clear Stops, drag to reorder, Change Distance.
   Storage: first stop = origin_* columns + extra.stops.origin, last stop = dest_* + extra.stops.dest,
   stops in between = extra.stops.mid[] (same fields plus address/city/state/zip/ptype). ---------- */
const ST_PT=[["House","House"],["Apartment","Apartment"],["Commercial","Commercial"],["Storage","Storage"],["Warehouse","Warehouse"],["AssistedLiving","Assisted Living"],["HighRise","High Rise"],["TownHouse","Town House"],["Other","Other"]];
const ST_PK=["Private Driveway","Garage","Street","Other","Parking Lot"];
const ST_FL=["No Stairs","One Flight","Two Flights","Three Flights","Four Flights","Five Flights","Six Flights"];
const walkLabel=i=>{i=Math.round(num(i));return i<=0?"Less than 100 feet":i>=10?"More than 1000 feet":`${i*100} to ${(i+1)*100-1} feet`};
/* the property types from Settings; Smart Moving's ids for its own ones */
const ptList=()=>{const L=lines(SET.property_types);return L.length?L.map(n=>ST_PT.find(x=>x[1]===n)||[n,n]):ST_PT.slice()};
const ptName=v=>{const f=ST_PT.find(x=>x[0]===v||x[1]===v);return f?f[1]:(v||"")};
const hasAddr=(o,p)=>!!(o[p+"_address"]||o[p+"_city"]||o[p+"_zip"]);
const inStr=(hay,needle)=>new RegExp("(^|[^a-z0-9])"+String(needle).replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"([^a-z0-9]|$)","i").test(hay);
const caZip=z=>/^9[0-6]\d{3}/.test(String(z||"").trim());
const fullAddr=s=>{const a=String(s.address||"").trim(),parts=[a],st=s.state||(caZip(s.zip)?"California":"");if(s.city&&!inStr(a,s.city))parts.push(s.city);const sz=[st&&!inStr(a,st)&&!(st==="California"&&inStr(a,"CA"))?st:"",s.zip&&!inStr(a,s.zip)?s.zip:""].filter(Boolean).join(" ");if(sz)parts.push(sz);return parts.filter(Boolean).join(", ")};
function stopList(o){const x=((o.extra||{}).stops)||{};
  const end=(k,p)=>{const e=x[k]||{};return {k,type:e.type||(k==="origin"?"PickUp":"DropOff"),address:o[p+"_address"]||"",city:o[p+"_city"]||"",state:e.state||"",zip:o[p+"_zip"]||"",ptype:o[p+"_type"]||"",unit:e.unit||"",name:e.name!=null?e.name:e.property_name||"",parking:e.parking||"",flights:num(e.flights),walk:num(e.walk),elevator:!!e.elevator,notes:e.notes||""}};
  const L=[];if(hasAddr(o,"origin"))L.push(end("origin","origin"));
  (Array.isArray(x.mid)?x.mid:[]).forEach(s=>{if(s&&(s.address||s.city||s.zip))L.push({...s,k:"mid",flights:num(s.flights),walk:num(s.walk),elevator:!!s.elevator})});
  if(hasAddr(o,"dest"))L.push(end("dest","dest"));return L}
window.crmStopList=stopList;window.crmStopAddress=fullAddr;window.crmWalkLabel=walkLabel;
const routeKey=o=>stopList(o).map(fullAddr).join(" | ");
/* Smart Moving's words: Apartment | Property name | Unit #205 | Parking: Street | Stairs: 1 */
const stopDetail=s=>[ptName(s.ptype),s.name,s.unit?"Unit #"+String(s.unit).replace(/^\s*#\s*/,""):"",s.parking?"Parking: "+s.parking:"",num(s.flights)>0?"Stairs: "+num(s.flights):"",s.elevator?"Elevator: Yes":"",num(s.walk)>0?"Walk: "+walkLabel(num(s.walk)):""].filter(Boolean).join(" | ");
/* Zillow only helps for one house: a number, a street, and a city or ZIP */
const streetAddr=s=>/^\d+[a-z]?(-\d+)?\s+\S*[a-z]/i.test(String(s.address||"").trim())&&!!(s.city||s.zip||/,/.test(s.address||""));
const ZLOGO='<svg viewBox="0 0 66 18" width="66" height="18" role="img" aria-label="Zillow"><path fill="currentColor" d="M8 0 0 6.400v3.100c3.300-1.700 7.300-2.900 11-3.400.3 0 .4.200.2.400C8.500 8.400 5.700 11.300 4 14.200c-.1.200 0 .3.200.2 3.500-1.500 7.700-2.500 11.800-2.800V6.400zM0 13.400V18h16v-4.300c-4.600.2-9.500 1.300-13.600 3.300-.2.100-.4-.1-.3-.3.700-1.700 1.900-3.700 3.300-5.500-2 .6-3.900 1.400-5.400 2.200z"/><text x="20" y="14.500" font-family="Figtree,Arial,sans-serif" font-size="15.500" font-weight="700" letter-spacing="-.4" fill="currentColor">Zillow</text></svg>';
const LEGTIP={rt:"Total round trip mileage (port to port), from office back to the office.",oo:"From the office to the origin.",od:"From the origin to the destination, including stops.",do:"From the destination to the office.",tr:"From office to origin plus destination back to office."};
const stIc=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
let STMENU=null,STDRAG=null,STF=null,ST_PEND=null;
/* the arrow on the Stops, Charges and Job Notes lines folds that part, like Smart Moving */
const SHUT={};ACT.stshut=el=>{const k=el.dataset.k;SHUT[k]=!SHUT[k];el.closest("[data-fold]").classList.toggle("cl",SHUT[k])};
const foldBtn=(k,what)=>`<button class="shut" data-act="stshut" data-k="${k}" aria-label="Show or hide ${what}" title="Show or hide ${what}"><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button>`;
function stopsBox(){
  const o=P.opp,L=(o.extra||{}).legs||null,g=L&&L.legs,S=stopList(o);
  const sum=(...x)=>({min:x.reduce((s,l)=>s+num(l&&l.min),0),mi:r2(x.reduce((s,l)=>s+num(l&&l.mi),0))});
  const leg=(t,l,tip)=>`<span class="leg st-tip" tabindex="0" data-tip="${esc(tip)}"><b>${t}</b>${l?hm(l.min)+" / "+l.mi+"mi":"—"}</span>`;
  const pin=`<svg class="pin" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>`;
  const disp=(t)=>`<div class="stop"><span class="hnd"></span>${pin}<div style="flex:1;min-width:0"><div class="k">Dispatch - <i>${t}</i></div><div class="a">${esc(OFFICE())}</div></div></div>`;
  const row=(s,i)=>{const lab=s.k==="origin"?"Origin":s.k==="dest"?"Destination":"Stop #"+i,a=String(fullAddr(s)||"").replace(/(^|[\s,])([a-z])(?=[a-z])/g,(m,p,ch)=>p+ch.toUpperCase()),d=stopDetail(s);
    return `<div class="stop o" draggable="${S.length>1}" data-si="${i}"><span class="hnd" title="Drag to reorder">=</span>${pin}<div style="flex:1;min-width:0"><div class="k">${s.type==="DropOff"?"Drop-off":"Pick-up"} - <i>${lab}</i></div><div class="a" data-act="stedit" data-i="${i}" title="Click to change this address" style="cursor:pointer">${esc(a)} <span class="sml" style="color:var(--link,#2d6cc0);margin-left:6px">Change</span></div>${d?`<div class="d">${esc(d)}</div>`:""}</div>
     ${s.notes?`<button class="chipb" data-act="stnotes" data-i="${i}">Notes</button>`:""}${streetAddr(s)?`<a class="z" href="${esc(zurl(a))}" target="_blank" rel="noopener" title="Open on Zillow">${ZLOGO}</a>`:""}
     <div class="stmn" style="position:relative"><button class="kb" data-act="stopmenu" data-i="${i}" aria-label="Stop options">⋮</button>${STMENU===i?`<div class="menu stm3"><button data-act="stedit" data-i="${i}">${ic("edit")}Edit Stop</button><button data-act="stnotes" data-i="${i}">${ic("note")}Add Notes</button><button data-act="stdel" data-i="${i}">${stIc("M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13")}Remove Stop</button></div>`:""}</div></div>`};
  return `<div class="stops2${SHUT.st?" cl":""}" data-fold><div class="sh"><h3>Stops</h3>${g?leg("RT",sum(g[0],g[1],g[2]),LEGTIP.rt)+leg("O → O",g[0],LEGTIP.oo)+leg("O → D",g[1],LEGTIP.od)+leg("D → O",g[2],LEGTIP.do)+leg("Travel",sum(g[0],g[2]),LEGTIP.tr):`<span class="sml mut">Miles not calculated yet</span>`}${foldBtn("st","the stops")}</div>
   <div class="acts"><button class="chipb" data-act="stadd">${ic("plus")}Add Stop</button>${S.length?`<button class="chipb" data-act="stmap">${ic("pin")}Map</button><button class="chipb" data-act="sxcopystops">${ic("doc")}Copy Stops</button><button class="chipb" data-act="stclear"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 9l6 6M15 9l-6 6"/></svg>Clear Stops</button>`:""}${S.length>1?`<button class="chipb" data-act="sxlegs">${ic("clock")}${g?"Recalculate miles":"Calculate miles"}</button>`:""}${S.length?`<button class="chipb" data-act="stdist">${ic("edit")}Change Distance</button>`:""}</div>
   ${S.length?disp("Start")+S.map(row).join("")+disp("End"):`<div class="stempty">Add stops to this opportunity to calculate costs.</div>`}</div>`}
window.mapsUrl=function(){const C=(SET.company||{}).address||"",S=stopList(P.opp);return "https://www.google.com/maps/dir/"+[C,...S.map(fullAddr),C].filter(Boolean).map(encodeURIComponent).join("/")};
function stAsk(title,html,ok,fn){ST_PEND=fn;modal(`<div class="stm"><h2>${esc(title)}</h2><p style="margin:0">${html}</p><div class="stmf"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="staskgo">${esc(ok)}</button></div></div>`)}
async function saveStops(S,msg,extra){{const id=P.opp.id;for(const s of S){if(!s.address||s.city||s.zip||!/^\d/.test(s.address)||/,/.test(s.address))continue;const c=await cityFor(s.address,s.state);if(c&&c.city){s.city=c.city;s.zip=c.zip;s.state=s.state||"California";msg=msg.replace(" No ZIP code yet: add it when you have it.","")+" City added: "+c.city+" "+c.zip+". Please check it."}else msg+=noCity}if(P.opp.id!==id)return toast("Another job was opened, so the stop was not saved. Please save it again.",true)}
  const o=P.opp,ex=JSON.parse(JSON.stringify(o.extra||{})),x={...(ex.stops||{})},before=routeKey(o);
  let first=null,last=null,mid=[];
  if(S.length===1){if(S[0].k==="dest"||(S[0].k!=="origin"&&S[0].type==="DropOff"))last=S[0];else first=S[0]}
  else if(S.length>1){first=S[0];last=S[S.length-1];mid=S.slice(1,-1)}
  const det=s=>({type:s.type||"PickUp",unit:s.unit||"",name:s.name||"",state:s.state||"",parking:s.parking||"",flights:num(s.flights)||"",walk:num(s.walk)||"",elevator:!!s.elevator,notes:s.notes||""});
  const patch={},put=(p,s)=>{patch[p+"_address"]=(s&&s.address)||null;patch[p+"_city"]=(s&&s.city)||null;patch[p+"_zip"]=(s&&s.zip)||null;patch[p+"_type"]=(s&&s.ptype)||null};
  put("origin",first);put("dest",last);
  x.origin=first?{...(x.origin||{}),...det(first)}:{};x.dest=last?{...(x.dest||{}),...det(last)}:{};
  x.mid=mid.map(s=>({address:s.address||"",city:s.city||"",zip:s.zip||"",ptype:s.ptype||"",...det(s)}));if(!x.mid.length)delete x.mid;
  ex.stops=x;const after=routeKey({...o,...patch,extra:ex}),moved=after!==before;
  if(moved){delete ex.legs;EST.rt_miles="";EST.od_miles=""}
  patch.extra=ex;STMENU=null;
  try{setBundle(await api("save_opp",{id:o.id,patch}));if(P.opp.id!==o.id){await estOther(o.id,()=>{if(moved){EST.rt_miles="";EST.od_miles=""}if(extra)extra();hcEnsure();followNow()});return toast(msg)}if(extra)extra();hcEnsure();CALC=calcEstimate(EST,P.opp);await saveEstimate(true);refreshEst();toast(msg);
    if(moved&&stopList(P.opp).length>1&&typeof window.crmCalcLegs==="function")window.crmCalcLegs(true).then(()=>{if(ST.otab==="estimate")refreshEst()})}catch(e){fail(e)}}
/* an hourly job has none of these: stairs, elevator and walk make it longer. */
/* stairs, elevator or a long walk on a stop: when the charges were edited by hand (or it is a long-distance job), add the matching handicap charge on its own; automatic local pricing already has them */
function hcEnsure(c0,was){if(!Array.isArray(EST.charges)||(EST.method==="hourly"&&!isLD(P.opp))||["completed","closed"].includes((P.opp||{}).status))return;const c=c0||ctxOf(EST,P.opp,CALC),T=SET.tariff||{},G=TARIFFS().find(x=>/guaranteed local/i.test(x.name||""))||{},cat="AdditionalServices",UP=/stairs.*upstairs items only/i;
  /* the last flight was removed: an untouched "upstairs items only" line goes too (the per-flight ones fall to $0 on their own) */
  if(!(c.flights>0)&&!(num(c.up)>0))EST.charges=EST.charges.filter(ch=>!(UP.test(ch.name||"")&&!ch.manual&&!Object.values(ch.q||{}).some(v=>v!==""&&v!=null)));
  [[c.flights,"PerFlightOfStairs",/stair/i,{name:"Stairs - upstairs items only (per cu ft)",type:"FlatFeeTwoFactor",cat,s:{costFactor:num(T.stairs_per_cuft),costLabel:"/ cuft",multiplierLabel:"upstairs cuft",multiplierFactor:num(T.stairs_default_cuft)}},UP],
   [c.elev,"PerElevator",/elevator/i,{name:"Elevator",type:"PerItemCwt",cat,s:{cost:num(T.elevator_per_cwt)||3.8,unit:"PerElevator",minimumPrice:num(T.elevator_min)||50}}],
   [c.walks,"PerLongCarrySegment",/long walk|long carry/i,{name:"Long Walk to Truck (per segment)",type:"PerItemCwt",cat,s:{cost:num(T.walk_per_cwt)||1.9,unit:"PerLongCarrySegment",minimumPrice:num(T.walk_min)||34}}]]
  .forEach(([n,unit,re,std,pick],i)=>{if(!(n>0)||(was&&num(was[["flights","elev","walks"][i]])>0))return;if(EST.charges.some(ch=>(ch.s&&ch.s.unit===unit)||re.test(ch.name||"")))return;
    const g=((G.fees)||[]).find(f=>f.cat===cat&&(pick||re).test(f.name)),f=g?{...g,s:g.s||{}}:std;EST.charges.push({id:uid(),cat:f.cat,name:f.name,type:f.type,s:f.s,q:{}})})}
/* Dec 29, 2026 (Daniel, #17366 "270 Madrona St"): a street saved without a city gets its city and ZIP by itself when California has only one such address;
   when there are several, nothing is guessed and the person saving is told. Returns {city,zip}, "many" or null. */
const stNorm=t=>String(t||"").toLowerCase().replace(/[.,]/g," ").replace(/\bstreet\b/g,"st").replace(/\bavenue\b/g,"ave").replace(/\broad\b/g,"rd").replace(/\bdrive\b/g,"dr").replace(/\bboulevard\b/g,"blvd").replace(/\blane\b/g,"ln").replace(/\bcourt\b/g,"ct").replace(/\bplace\b/g,"pl").replace(/\bnorth\b/g,"n").replace(/\bsouth\b/g,"s").replace(/\beast\b/g,"e").replace(/\bwest\b/g,"w").replace(/\s+/g," ").trim();
async function cityFor(street,state){const q=String(street||"").trim();if(!/^\d+[A-Za-z]?\s+\S/.test(q)||/,/.test(q)||(state&&!/^(ca|california)$/i.test(state)))return null;
  try{const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),4000);const r=await fetch("https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/suggest?f=json&countryCode=USA&maxSuggestions=15&location=-117.16,32.72&category=Address&text="+encodeURIComponent(q+", CA"),{signal:ac.signal});clearTimeout(tm);if(!r.ok)return null;
    const hit=new Map();((await r.json()).suggestions||[]).forEach(x=>{const m=String(x.text||"").match(/^(.*), ([^,]+), CA, (\d{5})(?:-\d{4})?, USA$/);if(m&&stNorm(m[1])===stNorm(q))hit.set(m[2]+m[3],{city:m[2],zip:m[3]})});
    return hit.size===1?[...hit.values()][0]:hit.size?"many":null}catch(_){return null}}
const noCity=" No city on the street yet: add the city.";
async function geoParts(q){const hn=(q.match(/^\s*(\d+[A-Za-z]?)\s/)||[])[1]||"";
  const r=await fetch("https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&countrycodes=us&q="+encodeURIComponent(q),{headers:{"Accept-Language":"en"}});
  const j=await r.json(),h=j&&j[0];if(!h||!h.address)return null;const a=h.address,road=a.road||a.pedestrian||a.footway||"";
  if(!road&&!a.postcode)return null;const street=[a.house_number||hn,road].filter(Boolean).join(" ")||q.split(",")[0].trim();
  return {address:street,city:a.city||a.town||a.village||a.hamlet||a.suburb||"",state:a.state||(a["ISO3166-2-lvl4"]||"").replace(/^US-/,"")||"",zip:String(a.postcode||"").slice(0,5)}}
function stCustom(on){STF.custom=on;$("#stm_custom").style.display=on?"":"none";$("#stm_search").style.display=on?"none":"";$("#stm_cl").textContent=on?"Search Address":"Custom Address";
  if(on&&STF.verified){const v=STF.verified;$("#stm_st").value=v.address||"";$("#stm_city").value=v.city||"";$("#stm_state").value=v.state||"California";$("#stm_zip").value=v.zip||""}stCheck()}
/* Save opens when something was changed; on a new stop the other fields open when there is an address (like Smart Moving) */
const stSnap=()=>JSON.stringify([...document.querySelectorAll("#modal .stme :is(input,select)[id]")].filter(x=>x.id!=="stm_hcs").map(x=>x.value))+JSON.stringify(STF&&STF.hc);
function stCheck(){if(!STF||!$("#modal .stme"))return;const v=k=>$(k).value.trim(),has=STF.custom?!!(v("#stm_st")||v("#stm_city")||v("#stm_zip")):!!v("#stm_q");
  if(STF.i==null)document.querySelectorAll("#modal .stme [data-lock]").forEach(x=>x.disabled=!has);
  $("#stm_save").disabled=!has||stSnap()===STF.snap}
document.addEventListener("input",e=>{if(e.target.closest&&e.target.closest("#modal .stme"))stCheck();else if(e.target.id==="stn")$("#stn_save").disabled=e.target.value.trim()===e.target.defaultValue.trim()});
document.addEventListener("change",e=>{if(e.target.closest&&e.target.closest("#modal .stme"))stCheck()});
/* Additional handicaps: the hard things of this job's own tariff (heavy item, glass, taking furniture apart, second TV), with the tariff's price.
   What was picked is added to Charges when the stop is saved, the same line that Add Charge makes. Stairs, walk and elevator have their own fields. */
const hcFees=()=>feesFor("AdditionalServices").filter(f=>f.type==="FlatFee"&&num((f.s||{}).amount)>0&&!/moving service|fuel|travel|stair|elevator|long walk|long carry|administrative|packing|storage$|protection plan|\btips?\b/i.test(f.name));
function hcDraw(){const h=$("#stm_hc");if(!h||!STF)return;const F=hcFees(),on=chargesNow().filter(c=>F.some(f=>f.name===c.name));
  h.innerHTML=STF.hc.map((x,k)=>`<div class="hcr"><span>${esc(x.f.name)}</span><span class="mut">${money(x.f.s.amount)} ×</span><input type="number" min="1" step="1" value="${x.n}" data-chg="sthcn" data-k="${k}" aria-label="How many" style="height:36px"><button class="hcx" data-act="sthcx" data-k="${k}" aria-label="Remove">×</button></div>`).join("")+
   (STF.hco?(F.length?`<select id="stm_hcs" data-chg="sthcadd" aria-label="Additional handicap"><option value="">Choose a handicap</option>${F.map((f,k)=>`<option value="${k}">${esc(f.name)} · ${esc(money(f.s.amount))}</option>`).join("")}</select>`:`<div class="sml mut">This tariff has no other handicaps. Use Add Charge for anything else.</div>`)+
    `<div class="sml mut">${on.length?"Already on this job: "+on.map(c=>esc(c.name)+" × "+(N((c.q||{}).qty)??1)).join(", ")+". ":""}What you choose is added to Charges when you press Save.</div>`:"");stCheck()}
CHG.sthcadd=el=>{const f=hcFees()[+el.value];if(!STF||el.value===""||!f)return;const w=STF.hc.find(x=>x.f.name===f.name);if(w)w.n++;else STF.hc.push({f,n:1});hcDraw()};
CHG.sthcn=el=>{const x=STF&&STF.hc[+el.dataset.k];if(x){x.n=Math.max(1,Math.round(num(el.value))||1);el.value=x.n;stCheck()}};
function hcSave(L){ensureCharges();L.forEach(({f,n})=>{const was=EST.charges.find(c=>c.name===f.name&&c.type==="FlatFee"&&(c.job||"j1")===JOB);
  if(was){was.q=was.q||{};was.q.qty=(N(was.q.qty)??1)+n}else{const ch=newCharge(f);ch.q.qty=n;ch.job=JOB;EST.charges.push(ch)}})}
function openStop(i){const S=stopList(P.opp),s=i==null?null:S[i];if(i!=null&&!s)return;
  const d=s||{type:S.some(x=>x.k==="origin")?"DropOff":"PickUp",flights:0,walk:0,elevator:false};
  STF={i,hc:[],hco:false,custom:false,verified:s?{address:s.address,city:s.city,state:s.state,zip:s.zip}:null,q:s?fullAddr(s):""};
  const op=(arr,v,blank)=>(blank!=null?`<option value="">${blank}</option>`:"")+arr.map(a=>{const [id,nm]=Array.isArray(a)?a:[a,a];return `<option value="${esc(id)}" ${String(v)===String(id)?"selected":""}>${esc(nm)}</option>`}).join("");
  const pts=ptList();if(d.ptype&&!pts.some(x=>x[0]===d.ptype||x[1]===d.ptype))pts.push([d.ptype,d.ptype]);const ptv=(pts.find(x=>x[1]===d.ptype)||[d.ptype])[0];
  const pks=(window.crmList?window.crmList("parking-options"):ST_PK).slice(); /* the list in Settings, setlists.js */if(d.parking&&!pks.includes(d.parking))pks.push(d.parking);
  const std=(n,tip)=>`<span class="hcl${s?"":" off"} st-tip" tabindex="-1" data-tip="${esc(tip)}"${n.length>17?" data-w":""}><i>${n}</i></span>`,hourly=EST.method==="hourly"&&!isLD(P.opp),TP=w=>hourly?`An hourly job has no ${w} charge: it only makes the job longer.`:`The ${w} charge of the tariff is added to Charges.`,lk=s?"data-lock":"data-lock disabled";
  modal(`<div class="stm stme${s?"":" add"}"><div class="stmh"><h2>${s?"Edit":"Add"} Stop</h2><select id="stm_type" class="stmpop" aria-label="Stop type">${op([["PickUp","Pick-up"],["DropOff","Drop-off"]],d.type)}</select></div>
   <div class="stf stad"><div class="stl"><label for="stm_q">Address *</label><a href="#" class="lnk" data-act="stcustom" id="stm_cl">Custom Address</a></div>
   <div id="stm_search"><div class="stq"><div class="stqi"><input id="stm_q" data-chg="stq" placeholder="Enter a location" autocomplete="off" value="${esc(STF.q)}"></div><button data-act="stlook" title="${s?"See this address on Google Maps":"Find this address"}" aria-label="${s?"See this address on Google Maps":"Find this address"}">${s?stIc("M9 4 3 6.500v13.500l6-2.500 6 2.500 6-2.500V4l-6 2.500zM9 4v13.500M15 6.500V20"):ic("search")}</button></div><div id="stm_hint" class="sml mut"></div></div>
   <div id="stm_custom" style="display:none"><div class="stg"><div class="w2"><label>Street Address</label><input id="stm_st" value="${esc(d.address||"")}"></div><div class="w2"><label>City</label><input id="stm_city" value="${esc(d.city||"")}"></div><div><label>State</label><input id="stm_state" value="${esc(d.state||"California")}"></div><div><label>Postal Code</label><input id="stm_zip" value="${esc(d.zip||"")}"></div></div></div></div>
   <div class="stg"><div><label for="stm_name">Property Name</label><input id="stm_name" ${lk} value="${esc(d.name||"")}"></div><div><label for="stm_unit">Unit Number</label><input id="stm_unit" ${lk} value="${esc(d.unit||"")}"></div>
    <div><label for="stm_pt">Property Type</label><select id="stm_pt" ${lk}>${op(pts,s?ptv:(pts.find(x=>x[1]==="House")||[""])[0],"Choose one")}</select></div><div><label for="stm_pk">Parking Type</label><select id="stm_pk" ${lk}>${op(pks,s?d.parking:pks.includes("Private Driveway")?"Private Driveway":"","Not set")}</select></div>
    <div class="w2"><div class="stl"><label for="stm_fl">Stairs</label>${std("Standard Stairs",TP("stairs"))}</div><select id="stm_fl" ${lk}>${op(ST_FL.map((n,k)=>[k,n]),Math.min(6,num(d.flights)))}</select></div>
    <div><div class="stl"><label for="stm_wk">Walk Distance</label>${std("Standard Long Carry",TP("long walk"))}</div><select id="stm_wk" ${lk}>${op([...Array(11).keys()].map(k=>[k,walkLabel(k)]),Math.min(10,num(d.walk)))}</select></div><div><div class="stl"><label for="stm_el">Elevator(s)</label>${std("Standard Elevator",TP("elevator"))}</div><select id="stm_el" ${lk}>${op([["1","Yes"],["0","No"]],d.elevator?"1":"0")}</select></div></div>
   <button class="sthc" data-act="sthc" ${lk}>${stIc("M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v8M8 12h8")}Add Additional Handicaps</button><div id="stm_hc"></div>
   <div class="stmf"><button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" id="stm_save" data-act="stopsave" disabled>Save</button></div></div>`);
  $("#modal .mbox").classList.add("st-w","st-e");STF.snap=stSnap();stCheck();
  setTimeout(()=>{const q=$("#stm_q");if(q){q.focus();if(s)q.setSelectionRange(q.value.length,q.value.length)}},50)}
CHG.stq=el=>{const q=el.value.trim();if(!STF)return Promise.resolve();if(STF.pend&&STF.q===q)return STF.pend;if(STF.verified&&STF.q===q)return Promise.resolve();STF.q=q;STF.verified=null;
  const run=async()=>{const h=$("#stm_hint");if(!q){if(h)h.textContent="";return}
  if(h){h.className="sml mut";h.textContent="Checking the address…"}
  let p=null;try{p=await geoParts(q)}catch(_){}
  if(!STF||STF.q!==q)return;
  if(p&&(p.zip||p.city)){STF.verified=p;if(h){h.className="sml";h.innerHTML=`<span style="color:#1e8e3e">✓</span> ${esc(fullAddr(p))}`}}
  else{if(h){h.className="sml";h.innerHTML=`<span style="color:#c5221f">Pick the address from the list, add the ZIP code, or use Custom Address.</span>`}}};
  STF.pend=run().finally(()=>{if(STF&&STF.q===q)STF.pend=null});return STF.pend};
/* The address list below lives outside this block and can't see STF, so it sets the picked address through these two */
window.crmStopTyped=q=>{if(!STF||STF.q===q)return;STF.verified=null;const h=$("#stm_hint");if(h){h.className="sml mut";h.textContent="Pick the address from the list."}};
window.crmStopPick=(v,exact)=>{const inp=$("#stm_q");if(!STF||!inp)return;const q=fullAddr(v);inp.value=q;STF.q=q;STF.verified=v;STF.pend=null;
  const hint=()=>{const h=$("#stm_hint");if(h){h.className="sml";h.innerHTML=`<span style="color:#1e8e3e">✓</span> ${esc(fullAddr(STF.verified))}`+(STF.verified.zip?"":` <span style="color:#c5221f">· no ZIP code found, use Custom Address to add it</span>`)}};hint();
  stCheck();if(exact)return;
  /* the list knew the street but not this house: long streets cross ZIP codes, so check the ZIP for the house itself (Save waits for it) */
  const mine=STF,run=(async()=>{let p=null;try{p=await Promise.race([geoParts(q),new Promise(ok=>setTimeout(()=>ok(null),4000))])}catch(_){}
    if(STF!==mine||STF.q!==q||STF.verified!==v||!p||!p.zip||p.zip===v.zip)return;
    if(String(p.address).toLowerCase()!==String(v.address).toLowerCase()||(v.city&&p.city!==v.city))return;
    STF.verified={...v,city:v.city||p.city,zip:p.zip};const n=fullAddr(STF.verified);STF.q=n;if($("#stm_q"))$("#stm_q").value=n;hint()})();
  STF.pend=run.finally(()=>{if(STF===mine)STF.pend=null})};
Object.assign(ACT,{
 stopmenu:el=>{const i=+el.dataset.i,k=byKey();STMENU=STMENU===i?null:i;refreshEst();menuKey(k)},
 stadd:()=>{STMENU=null;openStop(null)},
 stedit:el=>{STMENU=null;if($("#obody .smx"))refreshEst();openStop(+el.dataset.i)},
 stcustom:(el,e)=>{if(e&&e.preventDefault)e.preventDefault();if(STF)stCustom(!STF.custom)},
 sthc:(el,e)=>{if(e&&e.preventDefault)e.preventDefault();if(!STF)return;STF.hco=!STF.hco;hcDraw()},
 sthcx:el=>{if(STF){STF.hc.splice(+el.dataset.k,1);hcDraw()}},
 stlook:()=>{const q=$("#stm_q");if(!STF||!q)return;if(!q.value.trim())return q.focus();if(STF.i==null)CHG.stq(q);else window.open("https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(q.value.trim()),"_blank","noopener")},
 stopsave:async el=>{if(!STF)return;let A;
   let noZip=false;
   if(STF.custom){A={address:$("#stm_st").value.trim(),city:$("#stm_city").value.trim(),state:$("#stm_state").value.trim(),zip:$("#stm_zip").value.trim()};if(!A.address&&!A.city&&!A.zip)return toast("Enter the address",true);noZip=!/^\d{5}/.test(A.zip||"")}
   else{if(STF.pend&&STF.verified){el.disabled=true;await STF.pend;el.disabled=false;if(!STF)return}
     const q=$("#stm_q").value.trim();if(!q)return toast("Enter the address",true);if(!STF.verified||STF.q!==q||STF.pend){el.disabled=true;await CHG.stq($("#stm_q"));el.disabled=false;if(!STF)return;
     /* Dec 16, 2026 (Eugene: "it doesn't change address"): when the map lookup can't confirm the address, save it as typed instead of stopping */
     /* Dec 27, 2026 (Daniel, on a live sales call: "I couldn't change it"): Save never stops for a missing ZIP. Whatever was typed is saved;
        the ZIP can be added later. */
     if(!STF.verified){const P0=STF.i==null?null:stopList(P.opp)[STF.i],zm=(q.match(/\b(\d{5})(?:-\d{4})?\s*$/)||q.match(/,\s*(\d{5})\b/)||[])[1]||"";
       const t=q.replace(/\b\d{5}(?:-\d{4})?\b/,"").split(",").map(x=>x.trim().replace(/\s+[A-Z]{2}$/,"")).filter(x=>x&&!/^[A-Z]{2}$/.test(x)),sm=(q.match(/\b([A-Z]{2})\s+\d{5}/)||[])[1]||"";
       STF.verified={address:t.length>1?t[0]:(t.length===1&&/\d/.test(t[0])?t[0]:""),city:t.length>1?t[t.length-1]:(t.length===1&&!/\d/.test(t[0])?t[0]:""),state:sm||(P0&&P0.state)||"California",zip:zm};STF.custom=false}}A=STF.verified;noZip=!A.zip}
   const S=stopList(P.opp),prev=STF.i==null?null:S[STF.i],ptv=$("#stm_pt").value;
   const s={...(prev||{}),type:$("#stm_type").value,address:A.address,city:A.city,state:A.state,zip:A.zip,name:$("#stm_name").value.trim(),unit:$("#stm_unit").value.trim(),ptype:ptv,parking:$("#stm_pk").value,flights:+$("#stm_fl").value,walk:+$("#stm_wk").value,elevator:$("#stm_el").value==="1",notes:prev?prev.notes||"":""};
   if(prev)S[STF.i]=s;
   else if(!S.length)S.push(s);
   else if(S.length===1){if(S[0].k==="dest")S.unshift(s);else S.push(s)}
   else if(s.type==="PickUp"){let at=1;for(let k=0;k<S.length-1;k++)if(S[k].type!=="DropOff")at=k+1;S.splice(at,0,s)}
   else S.splice(S.length-1,0,s);
   const isNew=!prev,hc=STF.hc;STF=null;closeModal();await saveStops(S,(isNew?"Stop successfully created.":"Stop successfully updated.")+(noZip?" No ZIP code yet: add it when you have it.":""),hc.length?()=>hcSave(hc):null)},
 stnotes:el=>{STMENU=null;const i=+el.dataset.i,s=stopList(P.opp)[i];if(!s)return;refreshEst();
   modal(`<div class="stm"><h2>Stop Notes</h2><textarea id="stn" placeholder="Add a comment" aria-label="Stop notes">${esc(s.notes||"")}</textarea><div class="stmf"><button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" id="stn_save" data-act="stnotesgo" data-i="${i}" disabled>Save</button></div></div>`);$("#modal .mbox").classList.add("st-w","st-n")},
 stnotesgo:el=>{const S=stopList(P.opp),i=+el.dataset.i;if(!S[i])return;S[i].notes=$("#stn").value.trim();closeModal();saveStops(S,"Changes saved!")},
 stdel:el=>{STMENU=null;const i=+el.dataset.i;refreshEst();stAsk("Delete Stop?","Are you sure you want to permanently delete this stop?  You cannot undo this action.","Delete",()=>{const S=stopList(P.opp);if(!S[i])return;S.splice(i,1);saveStops(S,"Stop deleted.")})},
 stclear:()=>{STMENU=null;stAsk("Clear stops?","Are you sure you wish to remove all stops from this job?","Clear Stops",()=>saveStops([],"Stops cleared."))},
 staskgo:()=>{const f=ST_PEND;ST_PEND=null;closeModal();if(f)f()},
 sxcopystops:async()=>{const t=["Dispatch: "+OFFICE(),...stopList(P.opp).map(s=>`${s.type==="DropOff"?"Drop-off":"Pick-up"}: ${fullAddr(s)}`)].join("\n");try{await navigator.clipboard.writeText(t);toast("Stops copied")}catch(_){toast("Couldn't copy",true)}},
 stdist:()=>{STMENU=null;const L=(((P.opp.extra||{}).legs)||{}).legs||[],v=k=>L[k]?r2(num(L[k].mi)):"";
   window.__stdsum=()=>{const a=num($("#sd0").value),b=num($("#sd1").value),c=num($("#sd2").value),el=$("#sdsum");if(el)el.textContent=`Travel ${r2(a+c)} mi · Round-Trip ${r2(a+b+c)} mi`};
   modal(`<div class="stm"><h2>Change Distance</h2><div class="stmg g3"><div><label>Office to Origin</label><input id="sd0" type="number" min="0" step="0.1" value="${v(0)}" oninput="__stdsum()"></div><div><label>Origin to Destination</label><input id="sd1" type="number" min="0" step="0.1" value="${v(1)}" oninput="__stdsum()"></div><div><label>Destination to Office</label><input id="sd2" type="number" min="0" step="0.1" value="${v(2)}" oninput="__stdsum()"></div></div><div class="sml mut" id="sdsum" style="margin-top:8px"></div><div class="sml mut" style="margin-top:4px">Miles; the drive times stay as calculated.</div>
    <div class="stmf"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stdistgo">Save Changes</button></div></div>`);window.__stdsum()},
 stdistgo:async()=>{const a=num($("#sd0").value),b=num($("#sd1").value),c=num($("#sd2").value),o=P.opp,ex=JSON.parse(JSON.stringify(o.extra||{})),old=((ex.legs||{}).legs)||[];
   ex.legs={legs:[{min:num((old[0]||{}).min),mi:r2(a)},{min:num((old[1]||{}).min),mi:r2(b)},{min:num((old[2]||{}).min),mi:r2(c)}],at:new Date().toISOString(),src:"manual",a1:addrOf(o,"origin"),a2:addrOf(o,"dest"),m:routeKey(o)};
   EST.rt_miles=String(r2(a+b+c));EST.od_miles=String(r2(b));closeModal();
   try{setBundle(await api("save_opp",{id:o.id,patch:{extra:ex}}));CALC=calcEstimate(EST,P.opp);await saveEstimate(true);refreshEst();toast("The distance has been updated.")}catch(e){fail(e)}},
 /* the old two-stop editor (Sales tab) now keeps the stop fields it doesn't show (name, state, notes, type) */
 savestops:async()=>{const g=id=>{const v=$("#"+id).value.trim();return v===""?null:v},o=P.opp,ex=JSON.parse(JSON.stringify(o.extra||{}));ex.stops=ex.stops||{};
   const before=routeKey(o);
   const patch={};[["origin","origin"],["dest","dest"]].forEach(([p,k])=>{["address","city","zip","type"].forEach(f=>patch[p+"_"+f]=g("st_"+p+"_"+f));
     /* "123 Main St, Santee, CA 92071" typed in one box: the city and ZIP boxes follow what was typed */
     const full=patch[p+"_address"]||"",was=o[p+"_address"]||"";
     if(full!==was&&/,/.test(full)){const zm=(full.match(/\b(\d{5})(?:-\d{4})?\s*$/)||[])[1]||"",t=full.replace(/\b\d{5}(?:-\d{4})?\s*$/,"").split(",").map(x=>x.trim()).filter(Boolean).filter(x=>!/^(usa|united states|ca|california)$/i.test(x)).map(x=>x.replace(/\s+(CA|California)$/i,""));
       if(t.length>1&&/\d/.test(t[0])){patch[p+"_address"]=t[0];patch[p+"_city"]=t[1];if(zm)patch[p+"_zip"]=zm;else if((g("st_"+p+"_zip")||"")===(o[p+"_zip"]||""))patch[p+"_zip"]=null}}
     else if(full!==was&&full&&/\d/.test(full)&&(g("st_"+p+"_city")||"")===(o[p+"_city"]||"")&&inStr(was,o[p+"_city"]||"\u0000")&&!/\d/.test(was)){/* the old line was only a city and a street replaced it: the city box still holds it, keep it */}
     ex.stops[k]={...(ex.stops[k]||{}),unit:g("st_"+p+"_unit"),parking:g("st_"+p+"_parking"),flights:num(g("st_"+p+"_flights")),walk:num(g("st_"+p+"_walk")),elevator:$("#st_"+p+"_elevator").checked}});
   let cm="";for(const [p,k] of [["origin","origin"],["dest","dest"]]){const ad=patch[p+"_address"];if(!ad||patch[p+"_city"]||patch[p+"_zip"]||!/^\d/.test(ad)||/,/.test(ad))continue;const c=await cityFor(ad,(ex.stops[k]||{}).state);if(c&&c.city){patch[p+"_city"]=c.city;patch[p+"_zip"]=c.zip;ex.stops[k].state="California";cm+=" City added: "+c.city+" "+c.zip+". Please check it."}else cm+=noCity}
   if(!$("#st_rt")||P.opp.id!==o.id)return toast("The window was closed, so the stops were not saved.",true);
   const rtBox=num(g("st_rt")),odBox=num(g("st_od"));EST.rt_miles=rtBox||"";EST.od_miles=odBox||"";patch.extra=ex;closeModal();
   /* the addresses changed and the miles boxes were left alone: the old miles no longer fit, work them out again */
   const moved=routeKey({...o,...patch,extra:ex})!==before;if(moved){delete ex.legs;if(!rtBox||String(rtBox)===String(num(o.rt_miles))){EST.rt_miles="";EST.od_miles=""}}
   try{setBundle(await api("save_opp",{id:o.id,patch}));hcEnsure();CALC=calcEstimate(EST,P.opp);await saveEstimate(true);renderOpp();toast("Stops saved."+cm);
     if(moved&&stopList(P.opp).length>1&&typeof window.crmCalcLegs==="function")window.crmCalcLegs(true).then(()=>{try{renderOpp()}catch(_){}}).catch(()=>{})}catch(e){fail(e)}}
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&STMENU!=null){STMENU=null;if($("#obody .smx"))refreshEst()}});
document.addEventListener("click",e=>{if(STMENU!=null&&!e.target.closest(".smx .stmn")){STMENU=null;if($("#obody .smx"))refreshEst()}});
/* Dec 20, 2026 (Daniel): estimates are sent from the CRM now. The "Email it to the customer" button uses index.html's
   ACT.emailest (crm_api mail_estimate: emails the portal link from info@elitefurnituremoving.com). The old override here
   that only said "Send the estimate from Smart Moving for now" was removed. */
document.addEventListener("dragstart",e=>{const r=e.target.closest&&e.target.closest(".smx .stop[data-si]");if(!r||r.getAttribute("draggable")!=="true")return;STDRAG=+r.dataset.si;e.dataTransfer.effectAllowed="move";try{e.dataTransfer.setData("text/plain",String(STDRAG))}catch(_){}});
document.addEventListener("dragover",e=>{const r=e.target.closest&&e.target.closest(".smx .stop[data-si]");if(r&&STDRAG!=null){e.preventDefault();document.querySelectorAll(".smx .stop.dov").forEach(x=>x!==r&&x.classList.remove("dov"));r.classList.add("dov")}});
document.addEventListener("dragend",()=>{STDRAG=null;document.querySelectorAll(".smx .stop.dov").forEach(x=>x.classList.remove("dov"))});
document.addEventListener("drop",e=>{const r=e.target.closest&&e.target.closest(".smx .stop[data-si]");if(!r||STDRAG==null)return;e.preventDefault();const from=STDRAG,to=+r.dataset.si;STDRAG=null;document.querySelectorAll(".smx .stop.dov").forEach(x=>x.classList.remove("dov"));if(from===to)return;
  stAsk("Reorder Stops?","Are you sure you wish to proceed?","Reorder",()=>{const S=stopList(P.opp);const [m]=S.splice(from,1);S.splice(to,0,m);saveStops(S,"Stops reordered.")})});
const stcss=document.createElement("style");stcss.textContent=`
.smx .stops2 .sh .lnk{background:none;border:0;color:#306eba;cursor:pointer;font-size:12px;font-weight:600;padding:0}
.smx .stop .stmn .menu{min-width:150px}.smx .stop.dov{outline:2px dashed #306eba;outline-offset:-2px}.smx .stop[draggable=true] .hnd{cursor:grab}
.smx .stempty{background:#fff;border-radius:4px;padding:18px;margin-top:8px;text-align:center;color:rgba(0,0,0,.55);font-size:13px}
.stm{max-width:35rem}.stm h2{margin:0;font-size:20px;font-weight:500}.stm label{display:block;font-size:12px;color:rgba(0,0,0,.6);margin:0 0 4px}
.stm input,.stm select,.stm textarea{width:100%;box-sizing:border-box;border:1px solid #d5dbe2;border-radius:4px;padding:8px 10px;font-size:14px;background:#fff;color:inherit}
.stm .stmh{display:flex;align-items:center;gap:12px;margin-bottom:16px}.stm .stmpop{width:auto;border:0;color:#306eba;font-weight:600;padding:2px 4px;cursor:pointer;background:transparent;box-shadow:none}.stm .stmpop:focus{outline:none;box-shadow:none;background:#e1efff;border-radius:4px}
.stm .stmrow{display:flex;align-items:baseline;justify-content:space-between;margin-top:4px}.stm .stmrow label{margin:0 0 4px}.stm .lnk{color:#306eba;font-weight:600;text-decoration:none;cursor:pointer}
.stm .stmg{display:grid;grid-template-columns:1fr 1fr;gap:12px 14px;margin-top:14px}.stm .stmg.g3{grid-template-columns:1fr 1fr 1fr}.stm .stmg .w2{grid-column:1/-1}.stm .stmg2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.stm #stm_hint{margin-top:5px;min-height:16px}.stm .stmhc{margin-top:16px;border-top:1px solid #eef1f4;padding-top:12px}
.stm .stmf{display:flex;gap:8px;justify-content:flex-end;margin-top:18px}
@media(max-width:600px){.stm .stmg,.stm .stmg.g3{grid-template-columns:1fr}}
.st-tip{position:relative;cursor:pointer;outline:none}.st-tip:is(:hover,:focus)::after{content:attr(data-tip);position:absolute;bottom:calc(100% + 6px);left:50%;transform:translateX(-50%);width:max-content;max-width:220px;box-sizing:border-box;background:#222;color:#fff;font-size:12px;font-weight:400;line-height:17px;padding:6px 9px;border-radius:4px;white-space:normal;text-align:center;z-index:50;pointer-events:none}
.smx .stops2 .sh .leg.st-tip:first-of-type::after{left:0;transform:none}
#view .smx .stop .z{color:#006aff;display:inline-flex;align-items:center}:root[data-ui=dark] #view .smx .stop .z{color:#6ba6ff}
.smx .stop .stmn .menu.stm3{width:112px;min-width:0;box-sizing:border-box;border-radius:4.8px;padding:0;overflow:hidden}.smx .menu.stm3 button{display:flex;align-items:center;gap:3px;width:100%;height:42px;padding:9px 5px;border:0;background:none;color:var(--link);font:inherit;font-size:14px;font-weight:400;line-height:21px;white-space:nowrap;cursor:pointer}.smx .menu.stm3 button:hover{background:var(--panel2)}.smx .menu.stm3 button{letter-spacing:-.168px}.smx .menu.stm3 svg{width:15px;height:15px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8}
:root[data-ui=dark] .smx .menu.stm3{box-shadow:0 0 0 1px var(--line),0 4px 16px rgba(0,0,0,.6)}
#modal .mbox.st-w{width:min(560px,100%);box-sizing:border-box;display:flex;flex-direction:column}#modal .st-w>.stm{flex:1;max-width:none;display:flex;flex-direction:column}#modal .st-w .stmf{margin-top:auto;padding-top:20px;gap:10px;align-items:center}#modal .mbox.st-w .stm .stmf .btn{height:45px;min-height:45px;font-size:16px;font-weight:500;padding:0 10.4px;border-width:1.5px;letter-spacing:0;border-radius:3px}#modal .st-w .stmf .btn.link{color:var(--link)}#modal .st-w .stmf .btn:disabled{opacity:.5;cursor:default}
@media(min-width:801px){#modal .mbox.st-w{padding:31px}#modal .mbox.st-e{min-height:712px}#modal .mbox.st-n{min-height:672px}}
#modal .mbox.st-n h2{margin:0 0 16px}#modal .mbox.st-n textarea{flex:none;height:439px;padding:12px 16px;border:1.5px solid #999;border-radius:3px;background:var(--panel);resize:none}@media(max-width:800px){#modal .mbox.st-n textarea{min-height:260px}}
#modal .mbox.st-e .stmh{margin:0 0 22px;gap:14px}#modal .mbox.st-e .stmh h2{margin:0}#modal .mbox.st-e .stmh select.stmpop{width:auto;min-height:0;height:28px;padding:0 2px;border:0;color:var(--link);font-size:16px;font-weight:400;background:transparent}#modal .st-e .stmpop option{color:var(--text);background:var(--panel)}
#modal .st-e label{margin:0 0 4px;color:var(--sm64,var(--muted));display:block}#modal .st-e .stl{display:flex;justify-content:space-between;gap:8px;line-height:20px}#modal .st-e .stl>label{white-space:nowrap}#modal .st-e .stl .lnk{font-size:14px;font-weight:600;color:var(--link)}
#modal .st-e .stg{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:19px 16px}#modal .st-e .w2{grid-column:1/-1}#modal .st-e .stad{margin-bottom:19px;position:relative}
#modal .mbox.st-e .stme :is(input,select):not(.stmpop){height:47px;border:1.5px solid #999;border-radius:3px;background-color:var(--panel);color:var(--text);font-size:16px;font-weight:400;padding:8px 16px}#modal .mbox.st-e .stme :is(input,select):not(.stmpop):disabled{background-color:#f2f2f2;border-color:#ccc;opacity:1;color:rgba(0,0,0,.4)}:root[data-ui=dark] #modal .mbox.st-e .stme :is(input,select):not(.stmpop):disabled{background-color:var(--panel2);border-color:var(--line);color:rgba(255,255,255,.4)}
#modal .st-e .stq{display:flex;gap:4px;position:relative}#modal .st-e .stqi{flex:1;min-width:0;position:relative}#modal .st-e .stq>button{width:56px;height:47px;flex:none;border:1.5px solid #999;border-radius:3px;background:var(--panel);color:var(--link);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}#modal .st-e .stq svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.7;margin:0}#modal .st-e .add .stq>button{position:absolute;right:8px;top:7.5px;width:32px;height:32px;border:0}#modal .mbox.st-e .add #stm_q{padding-right:46px}
#modal .st-e #stm_hint{margin:0;min-height:0;font-size:12px;line-height:17px}@media(min-width:601px){#modal .st-e #stm_hint{position:absolute;left:0;right:0;top:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}
#modal .st-e .hcl{font-size:14px;font-weight:500;color:var(--link);min-width:0;display:block}#modal .st-e .hcl[data-w] i{max-width:103px}#modal .st-e .hcl i{display:block;margin-left:auto;font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#modal .st-e .hcl.off{color:var(--text);opacity:.45}#modal .st-e .hcl.st-tip::after{left:auto;right:0;transform:none}
#modal .st-e .sthc{align-self:flex-start;display:inline-flex;align-items:center;gap:6px;margin:19px 0 0;padding:0;border:0;background:none;color:var(--link);font:inherit;font-size:14px;font-weight:600;line-height:21px;cursor:pointer}#modal .st-e .sthc:disabled{color:var(--text);opacity:.25;cursor:default}#modal .st-e .sthc svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8}
#modal .st-e #stm_hc:not(:empty){margin-top:10px;display:flex;flex-direction:column;gap:8px}#modal .st-e .hcr{display:flex;align-items:center;gap:8px;font-size:14px}#modal .st-e .hcr>span:first-child{flex:1;min-width:0}#modal .mbox.st-e .stme .hcr input{width:64px;height:36px;min-height:0;padding:4px 8px}#modal .st-e .hcx{border:0;background:none;color:var(--muted);font-size:20px;line-height:1;cursor:pointer;padding:4px}
@media(max-width:600px){#modal .st-e .stg{grid-template-columns:minmax(0,1fr)}}`;document.head.appendChild(stcss);

function accessMini(){const x=((P.opp.extra||{}).stops)||{};
  const r=(k,t)=>{const e=x[k]||{};return `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b style="min-width:70px;font-size:12px">${t}</b><label class="chk">Stairs (flights) <input type="number" min="0" style="width:60px" data-chg="acc" data-k="${k}" data-f="flights" value="${esc(e.flights||"")}"></label><label class="chk"><input type="checkbox" data-chg="acc" data-k="${k}" data-f="elevator" ${e.elevator?"checked":""}> Elevator</label><label class="chk">Long walk <input type="number" min="0" style="width:60px" data-chg="acc" data-k="${k}" data-f="walk" value="${esc(e.walk||"")}"></label></div>`};
  return `<div class="acc2">${r("origin","Pick-up")}${r("dest","Drop-off")}<div class="sml mut">Stairs, elevator and long walk change the price right away.</div></div>`}

/* TVs (Daniel, Dec 26 2026): the first TV is free, each additional TV over 50 inches is $50. The office adds the charge, because the
   inventory sizes ("46 To 55 Inch") do not always say if a TV is over 50. The free one is the largest. */
const TVRE=/additional tv over 50/i;
function tvCount(est){let all=0,big=0,maybe=0;(est.rooms||[]).forEach(r=>(r.items||[]).forEach(i=>{const n=String(i.n||""),q=num(i.q);
  if(!(q>0)||!/\b(tvs?|televisions?)\b/i.test(n)||/stand|dinner|table|tray|mount|box|console|cabinet|cart/i.test(n))return;all+=q;
  const z=(n.match(/\d+(?:\.\d+)?/g)||[]).map(Number),a=z[0],b=z[z.length-1];
  if(!z.length)maybe+=q;else if(/over/i.test(n)?a>=50:/under/i.test(n)?false:a>50)big+=q;else if(/over/i.test(n)||(/under/i.test(n)?b>51:b>50))maybe+=q}));
  return {all,big,maybe}}
function tvNote(){const o=P.opp;if(["completed","closed"].includes(o.status))return "";const t=tvCount(EST);if(t.all<2||t.big+t.maybe<2)return "";
  const f=plist(SET.services).find(a=>TVRE.test(a[0]));if(!f)return "";
  const have=(EST.charges||[]).filter(c=>TVRE.test(c.name)).reduce((a,c)=>a+(N((c.q||{}).qty)??1),0)+(Array.isArray(EST.charges)?0:num((EST.services||{})[f[0]])),due=Math.max(0,t.big-1);
  if(have>0&&have>=due)return "";const add=due>have?due-have:1;
  return `<div class="warn" style="margin-top:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span style="flex:1;min-width:220px">This job has ${t.all} TVs. The first is free, each additional TV over 50 inches is ${money(num(f[1]))}.${t.maybe?` Check the size of ${t.maybe}: the inventory does not say if ${t.maybe===1?"it is":"they are"} over 50 inches.`:""}</span><button class="btn sm" data-act="smxtv" data-n="${add}">Add ${add} × ${money(num(f[1]))}</button></div>`}
/* the Rate column in Smart Moving's words */
const rateTxt=d=>String(d||"").replace(/^([\d.]+) cuft @/,(m,n)=>num(n).toFixed(2)+" cuft @").replace(/ min\)$/," minimum)");
function chargesCard(){const c=CALC,manual=Array.isArray(EST.charges);
  /* only the lines of the job that is open. data-i stays the place in the whole list, so edit, menu and drag reach the right charge */
  const m1=JOB==="j1",js=jobSum(JOB);
  const rows=c.lines.map((l,i)=>jobId(l)!==JOB?"":`<tr data-i="${i}"><td class="dr" ${manual?`draggable="true" data-drag="${i}" title="Drag to change the order" style="cursor:grab"`:""}>${manual?"⠿":""}</td><td class="nm" data-act="smxedit" data-i="${i}" title="${esc(l.label)}">${esc(l.label)}</td><td class="rt" title="${esc(l.detail||"")}">${esc(rateTxt(l.detail))}</td><td class="r">${money(l.amount)}</td><td class="r">${l.disc?"-"+money(l.disc):"--"}</td><td class="r">${money(r2(l.amount-(l.disc||0)))}${l.ov?`<span class="ovd" title="This charge has overridden values.">●</span>`:""}</td>
   <td class="mn"><button class="kb" data-act="smxmenu" data-i="${i}" aria-label="Charge options">⋮</button>${MENU===i?`<div class="menu" role="menu"><div role="menuitem" tabindex="0" data-act="smxedit" data-i="${i}">${msi("edit")}Edit Charge</div><div role="menuitem" tabindex="0" data-act="smxdel" data-i="${i}">${msi("delete")}Remove Charge</div><div role="menuitem" tabindex="0" data-act="smxmove" data-i="${i}" data-d="-1">${msi("arrow_upward")}Move up</div><div role="menuitem" tabindex="0" data-act="smxmove" data-i="${i}" data-d="1">${msi("arrow_downward")}Move down</div></div>`:""}</td></tr>`).join("");
  const extraDisc=m1&&num(EST.discount)>0?`<tr><td></td><td>Discount</td><td></td><td></td><td class="r">-${money(EST.discount)}</td><td class="r">-${money(EST.discount)}</td><td></td></tr>`:"";
  return `<div class="card chg${SHUT.ch?" cl":""}" data-fold><div class="hd"><h3 class="ct">Charges</h3><button class="chipb" data-act="smxadd">${ic("plus")}Add Charge</button><span class="sp"></span>
    ${!m1?"":manual?`<button class="lnk" data-act="smxauto" title="Throw away the edited charges and price automatically from the tariff">Use automatic pricing</button>`:`<span class="sml mut">Automatic pricing from the tariff. Add or edit a charge to change it.</span>`}${foldBtn("ch","the charges")}</div>
   ${m1&&isLD(P.opp)?ldStart():""}
   <div style="overflow-x:auto;margin-top:10px"><table class="ch cw"><colgroup><col class="c1"><col class="c2"><col class="c2"><col class="c3"><col class="c3"><col class="c4"><col class="c5"></colgroup><thead><tr><th></th><th>Name</th><th>Rate</th><th class="r">Subtotal</th><th class="r">Discount</th><th class="r">Total cost</th><th></th></tr></thead>
    <tbody>${rows||`<tr><td colspan="7" class="mut" style="text-align:center;padding:18px">Add a charge to this job to calculate costs.</td></tr>`}${extraDisc}
    <tr class="tot"><td></td><td>Estimated Total</td><td></td><td class="r">${money(js.sub)}</td><td class="r">${js.disc?"-"+money(js.disc):"--"}</td><td class="r">${money(js.total)}</td><td></td></tr></tbody></table></div>
   ${(c.warnings||[]).filter(w=>!(isLD(P.opp)&&/local service area|tariff is for local|No inventory yet/.test(w))).map(w=>`<div class="warn" style="margin-top:10px">${esc(w)}</div>`).join("")}${tvNote()}</div>`}

/* drag a charge by its dots to another place in the list */
let DRAG=null;const dragRow=e=>e.target.closest&&e.target.closest("#obody table.ch tbody tr[data-i]");
document.addEventListener("dragstart",e=>{const h=e.target.closest&&e.target.closest("#obody [data-drag]");if(!h)return;DRAG=+h.dataset.drag;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain","charge");const r=h.closest("tr");if(r)e.dataTransfer.setDragImage(r,10,10)});
document.addEventListener("dragover",e=>{if(DRAG==null)return;const r=dragRow(e);if(r){e.preventDefault();e.dataTransfer.dropEffect="move"}});
document.addEventListener("dragend",()=>{DRAG=null});
document.addEventListener("drop",e=>{if(DRAG==null)return;const from=DRAG,r=dragRow(e);DRAG=null;if(!r||!Array.isArray(EST.charges))return;e.preventDefault();const to=+r.dataset.i;if(to===from||!EST.charges[from]||!EST.charges[to])return;EST.charges.splice(to,0,EST.charges.splice(from,1)[0]);save()});

/* Long-distance jobs (over 250 miles, or another state): no local price. The tariff picks the start on its own:
   over 550 miles origin to destination (or interstate) = $5 per mile; 750 cu ft or more = expedited (dedicated) truck; under 750 = shared truck. The three buttons stay to switch by hand. */
const LDAUTO={};
function ldPick(){const o=P.opp,c=ctxOf(EST,o,CALC);return /^inter/i.test(o.move_type||"")||c.od>550?"mile":c.vol>=750?"dedicated":"shared"}
function ldStart(){const o=P.opp,od=ctxOf(EST,o,CALC).od,inter=/^inter/i.test(o.move_type||""),cur=EST.ld||"",on=t=>cur===t?"pri":"";
  if(!Array.isArray(EST.charges)&&od>0&&["lead","opportunity"].includes(o.status)&&!LDAUTO[o.id]){LDAUTO[o.id]=1;setTimeout(()=>{if(P.opp&&P.opp.id===o.id&&!Array.isArray(EST.charges))ACT.smxld({dataset:{t:ldPick(),auto:"1"}})},0)}
  return `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px"><span class="sml mut">${inter?"Interstate":"Long distance"}${od?" · "+r1(od)+" mi":""}:</span>${inter?"":`<button class="btn sm ${on("shared")}" data-act="smxld" data-t="shared">Shared truck · $1,750</button><button class="btn sm ${on("dedicated")}" data-act="smxld" data-t="dedicated">Expedited truck · $2,750</button>`}
   <button class="btn sm ${on("mile")}" data-act="smxld" data-t="mile">$5 per mile${od?" × "+r1(od)+" mi = "+money0(Math.max(2750,od*5)):" (calculate miles first)"}</button></div>`}
ACT.smxld=el=>{const t=el.dataset.t,o=P.opp,c=ctxOf(EST,o,CALC);EST.charges=[];EST.ld=t;delete EST.truck_jobs;
  if(t==="mile"){EST.charges.push({id:uid(),cat:"TripAndTravelFees",name:"Truck Fee 500+ ($5 per mile, origin to destination)",type:"PerMile",s:{costPerMile:5,minimumCost:2750,includedMiles:0},q:{}})}
  else if(t==="shared"){EST.charges.push({id:uid(),cat:"TripAndTravelFees",name:"Shared Truck (1 hour loading 1 hour unloading included after $199 per hour for 2 movers)",type:"FlatFee",s:{amount:1750},q:{}})}
  else{EST.charges.push({id:uid(),cat:"TripAndTravelFees",name:"Truck Fee (covers driving between origin and destination)",type:"Flat",s:{amount:2750},q:{}})}
  if(t!=="shared")EST.charges.push({id:uid(),cat:"MovingLabor",name:"Moving Labor - Hourly (loading and unloading)",type:"Hourly",q:{crew:2,rate:149,hours:Math.max(2,Math.ceil(num(c.hours)||3))}});
  save();toast(el.dataset.auto?"Long-distance price set from the tariff":"Charges started from the long-distance tariff")};
/* a second job shows the notes of the opportunity (EST.notes) until something is typed there; that tab then belongs to the job (EST.jobs[].notes) */
const noteJob=id=>(Array.isArray(EST.jobs)?EST.jobs:[]).find(j=>j.id===id);
const noteOwn=(j,k)=>!!(j&&j.notes&&Object.prototype.hasOwnProperty.call(j.notes,k));
function noteSet(t){const f=t.dataset.f,id=t.dataset.j||"j1";if(id==="j1"){EST.notes=EST.notes||{};EST.notes[f]=t.value;return}const j=noteJob(id);if(j){j.notes=j.notes||{};j.notes[f]=t.value}}
CHG.estnote=el=>{noteSet(el);queueSave()};
ACT.smxnoteshare=el=>{if(!mayEdit())return;const j=noteJob(JOB),k=el.dataset.f;if(!j||!j.notes)return;delete j.notes[k];if(!Object.keys(j.notes).length)delete j.notes;save()};
function notesCard(){const jb=noteJob(JOB),nt={...(EST.notes||{}),...((jb&&jb.notes)||{})},k=COMP.ntab||(window.crmNoteTab?window.crmNoteTab():"internal");
  return `<div class="card notes${SHUT.nt?" cl":""}" data-fold><div class="hd"><h3 class="ct">Job Notes</h3><span class="sp"></span>${foldBtn("nt","the job notes")}</div><div class="subtabs">${[["internal","Internal"],["customer","Customer"],["crew","Crew Notes","The crew sees this note in the Crew App"],["crew_feedback","Crew Feedback"],["dispatcher","Dispatcher Notes"]].map(t=>`<button class="${k===t[0]?"on":""}" data-act="ntab" data-t="${t[0]}"${t[2]?` title="${t[2]}"`:""}>${t[1]}${t[2]?' <span class="nq">?</span>':""}${String(nt[t[0]]||"").trim()?' <span title="Has a note" style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#306eba;vertical-align:middle"></span>':""}</button>`).join("")}</div>
   <textarea data-chg="estnote" data-j="${esc(JOB)}" data-f="${k}" ${k==="crew_feedback"?'class="fb" placeholder="None"':'placeholder="Please click to edit"'}>${esc(nt[k]||"")}</textarea>
   <div class="nvis">${noteOwn(jb,k)?`<button class="lnk" data-act="smxnoteshare" data-f="${k}" title="Throw away the note of this job and show the note of the first job again">Use the note of job 1</button>`:""}<span><svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg><b>Visibility</b> ${noteOwn(jb,k)&&k!=="internal"?({customer:"Only in the office. The quote shows the note of job 1.",crew:"Only in the office. The crew sees the note of job 1."})[k]||"Only on this job, in the office.":({customer:"Customers will see these notes on their quote.",crew:"Visible to crew.",crew_feedback:"Entered by crew.",dispatcher:"Visible to dispatcher."})[k]||"Visible to office only."}</span></div></div>`}

/* notes save a moment after the typing stops, without drawing the page again under the cursor */
let NOTE_T=null;
document.addEventListener("input",e=>{const t=e.target;if(!t.dataset||t.dataset.chg!=="estnote"||!EST||!P||!P.opp)return;noteSet(t);const id=P.opp.id;clearTimeout(NOTE_T);
  NOTE_T=setTimeout(()=>{if(!P||!P.opp||P.opp.id!==id)return;if(EST.src==="sm"){EST.src="crm";EST.crm_edited_at=new Date().toISOString()}saveEstimate(true)},1200)});
const SMI=()=>((typeof P!=="undefined"&&P&&P.smx&&P.smx.info)||{});
const smTs=v=>{if(!v)return "";const d=new Date(v);return isNaN(d)?"":d.toLocaleDateString("en-US",{month:"2-digit",day:"2-digit",year:"numeric",timeZone:"America/Los_Angeles"})+" "+d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/Los_Angeles"})};
/* The line above the estimate when the charges changed after the signature. Uses the newest signature: the CRM's own (o.signed_at, change orders
   counted through signState) or Smart Moving's copy. After a CRM edit (inventory, charges, discount on a booked job) the CRM total counts. */
/* signed or not, in one word: the CRM's own signature or the one copied from Smart Moving, whichever is newer */
window.estSignInfo=()=>{const o=P.opp,I=SMI()||{},d=v=>{const x=new Date(v);return isNaN(x)?"":" "+x.toLocaleDateString("en-US",{timeZone:"America/Los_Angeles",month:"numeric",day:"numeric",year:"2-digit"})},sm=I.signedAt&&I.accepted!=null;
  if(o.signed_at&&(!sm||new Date(o.signed_at)>=new Date(I.signedAt)))return ["g","Signed"+d(o.signed_at)]; /* stays signed when the charges change (Daniel, Dec 29, 2026); window.estAdjust says what they are now */
  if(sm)return ["g","Signed"+d(I.signedAt)];return ["n",o.sent_at?"Not signed (sent"+d(o.sent_at)+")":"Not signed"]};
/* the newest signed contract / bill of lading of this job; same = signed for the total the estimate has now */
window.contractSigned=()=>{const g=(P.signatures||[]).filter(z=>!z.voided&&/contract$/.test(z.doc_id||"")).sort((a,b)=>String(b.signed_at).localeCompare(String(a.signed_at)))[0];
  return g?{...g,same:g.total!=null&&Math.abs(num(g.total)-num(CALC.total))<0.01}:null};
const signChip=()=>{let x=window.estSignInfo();const k=x[0]==="n"?window.contractSigned():null;if(k)x=[k.same?"g":"y","Contract signed "+new Date(k.signed_at).toLocaleDateString("en-US",{timeZone:"America/Los_Angeles",month:"numeric",day:"numeric",year:"2-digit"})+(k.same?"":", price changed since")];return `<span class="es-sg ${x[0]}">${x[0]==="g"?"✓ ":""}${esc(x[1])}</span>`};
function signedBanner(){const I=SMI(),o=P.opp,sm=I.signedAt&&I.accepted!=null,crm=!!o.signed_at;
  const useCrm=crm&&(!sm||new Date(o.signed_at)>=new Date(I.signedAt));
  if(useCrm){if(typeof signState!=="function"||signState()!=="changed")return "";
    return signedNote(window.estAdjust(),fts(o.signed_at))}
  if(!sm)return "";const cur=EST.src==="sm"||EST.crm_edited_at?CALC.total:num(I.total);
  if(Math.abs(num(I.accepted)-num(cur))<0.01)return "";
  return signedNote(`Signed for ${money(I.accepted)}. The estimate is now: ${money(cur)}`,smTs(I.signedAt))}
/* Dec 29, 2026 (Daniel): a signed estimate needs no new signature when the charges change, so no orange warning here: the same plain line as in Documents */
function signedNote(t,at){return t?`<div class="sgb ok" title="Signed ${esc(at)}">✓ ${esc(t)}</div>`:""}
const CK0=[{label:"Items to take apart / assemble (0 if none)"},{label:"Glass / marble items to wrap (0 if none)"}];
/* tags of the opportunity: the list kept with the estimate, Smart Moving's copy until somebody changes it */
const estTags=()=>Array.isArray(EST.tags)?EST.tags:(SMI().tags||[]);
/* a small list that opens under the word that was clicked and closes with Escape or a click elsewhere */
const popClose=()=>{const d=$("#es_pop");if(d)d.remove()};
/* a second press on the same word closes its list, a press on another word opens that one */
const popSame=el=>{const d=$("#es_pop"),same=!!d&&d.dataset.o===el.dataset.act;popClose();return same};
/* the page is drawn again after each change, so the word is looked up by its name */
const popFrom=d=>d._o&&d._o.isConnected?d._o:document.querySelector(`#obody [data-act="${d.dataset.o||"-"}"]`);
function popPut(d,el){const b=el.getBoundingClientRect(),w=d.offsetWidth,h=d.offsetHeight;d.style.left=Math.max(8,Math.min(d.classList.contains("jmn")?b.right-w:b.left,innerWidth-w-8))+"px";
  d.style.top=(b.bottom+4+h>innerHeight&&b.top-h-4>0?b.top-h-4:Math.max(8,Math.min(b.bottom+4,innerHeight-h-8)))+"px"}
["scroll","resize"].forEach(k=>addEventListener(k,e=>{const d=$("#es_pop");if(!d||(e.target.nodeType===1&&d.contains(e.target)))return;const el=popFrom(d);if(!el)return;const b=el.getBoundingClientRect();if((b.bottom<0||b.top>innerHeight)&&!d.contains(document.activeElement))return popClose();popPut(d,el)},true));
/* opened with the keyboard (a click without a mouse): the first line gets the focus */
const byKey=()=>{const e=window.event;return !!e&&e.type==="click"&&e.detail===0&&e.isTrusted};
function pop(el,html,w){popClose();const d=document.createElement("div");d.id="es_pop";d.style.width=w+"px";d.innerHTML=html;document.body.appendChild(d);d._o=el;d.dataset.o=el.dataset.act||"";popPut(d,el);if(byKey())setTimeout(()=>{const f=d.querySelector("button:not(:disabled),input");if(f)f.focus({preventScroll:true})},0);return d}
window.esPop=pop;window.esPopClose=popClose;
document.addEventListener("pointerdown",e=>{const d=$("#es_pop");if(d&&!d.contains(e.target)&&!e.target.closest('[data-act="smxvmenu"],[data-act="smxtag"],[data-act="smxrooms"],[data-act="smxjobmenu"]'))popClose()},true);
document.addEventListener("keydown",e=>{if(e.key!=="Escape")return;const d=$("#es_pop");if(!d)return;const el=d.contains(document.activeElement)&&popFrom(d);popClose();if(el)el.focus({preventScroll:true})});window.addEventListener("hashchange",popClose);
/* a tag is a label for the office: adding one is not a change of the estimate, so a copy from Smart Moving stays one */
const tagSave=L=>{if(!mayEdit())return;EST.tags=L;_qs()};
/* Settings, Tags */
const TAGS=()=>window.crmList?crmList("job-attributes"):["Piano Move","Repeat Customer","VIP"];
ACT.smxtagx=el=>tagSave(estTags().filter(x=>x!==el.dataset.v));
ACT.smxtagon=el=>{const v=el.dataset.v,L=estTags();popClose();tagSave(L.includes(v)?L.filter(x=>x!==v):[...L,v])};
const tagRows=q=>{const L=estTags(),A=[...new Set([...TAGS(),...L])],k=q.trim().toLowerCase(),F=A.filter(x=>x.toLowerCase().includes(k));
  return F.map(x=>`<button data-act="smxtagon" data-v="${esc(x)}"><i>${L.includes(x)?"✓":""}</i>${esc(x)}</button>`).join("")+(k&&!A.some(x=>x.toLowerCase()===k)?`<button data-act="smxtagon" data-v="${esc(q.trim())}"><i>+</i>Add "${esc(q.trim())}"</button>`:"")};
ACT.smxtag=el=>{if(popSame(el))return;const d=pop(el,`<div class="q"><input id="smx_tag" maxlength="40" autocomplete="off" placeholder="Search tags" aria-label="Search tags">${ic("search")}</div><div id="smx_tags">${tagRows("")}</div>`,250),i=$("#smx_tag");i.focus();i.addEventListener("input",()=>{$("#smx_tags").innerHTML=tagRows(i.value)});i.addEventListener("keydown",e=>{if(e.key==="Enter"){const b=d.querySelector("#smx_tags button");if(b)b.click()}})};
/* a custom field is changed in its own small window, like Smart Moving */
ACT.smxcf=el=>{const k=el.dataset.k,l=el.dataset.l,n=k!=="custom_field_3";const m=modal(`<h2>Edit ${esc(l)}</h2><label>${esc(l)}<input id="smx_cf" ${n?'type="number" min="0" step="1"':'maxlength="200"'} value="${esc(el.dataset.v)}" placeholder="${esc(l)}"></label><div class="jb-f"><button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" data-act="smxcfok" data-k="${k}">Save</button></div>`);m.querySelector(".mbox").classList.add("jb-dlg","cfd");setTimeout(()=>{const i=$("#smx_cf");if(i)i.focus()},50)};
ACT.smxcfok=async el=>{const i=$("#smx_cf"),key=el.dataset.k;if(!i)return;const value=i.value.trim();el.disabled=true;try{setBundle(await sapi("extra_save",{id:P.opp.id,key,value}));closeModal();refreshEst();toast("Changes saved!")}catch(e){el.disabled=false;fail(e)}};
function infoSide(){const o=P.opp,t=tariffOf(o),I=SMI();
  const s=(f,list,v)=>`<select data-chg="oppf" data-f="${f}" aria-label="${f}">${opts(list,v)}</select>`;
  /* branch, estimator, coordinator and the custom fields: the CRM's own value first (saved like on the Sales tab), Smart Moving's copy after it */
  const ex=o.extra||{},x=(k,L,v,must)=>`<select data-chg="sxextra" data-k="${k}" aria-label="${k}">${must?"":`<option value="">Unassigned</option>`}${(v&&!L.includes(v)?[v,...L]:L).map(n=>`<option value="${esc(n)}" ${n===v?"selected":""}>${esc(n)}</option>`).join("")}</select>`;
  const CK=["items_to_assemble","glass_items","custom_field_3"];
  return `<div class="card info"><div class="hd" style="margin-bottom:10px"><h3 class="ct">${ic("info")}Information</h3></div><div class="kv2">
   <span>Quote</span><b>${o.quote_number}</b>
   <span>Binding Type</span><select data-chg="smxbind" aria-label="Binding Type">${bindOpts(o)}</select>
   <span>Branch</span>${x("branch",["San Diego","San Jose"],String(ex.branch||(/san jose/i.test(I.branch||"")?"San Jose":"San Diego")).replace(/\s*\(National City\)/i,""),1)}
   <span>Tariff</span><span class="wsel"><span>${esc((TARIFFS().find(x=>x.id===EST.tariff_id)||t||{name:"Automatic"}).name)}</span><select data-chg="smxtariff" aria-label="Tariff"><option value="">${esc(t?t.name+" (auto)":"Automatic")}</option>${TARIFFS().map(x=>`<option value="${esc(x.id)}" ${EST.tariff_id===x.id?"selected":""}>${esc(x.name)}</option>`).join("")}</select></span>
   <span>Type</span>${s("move_type",["Local","Intrastate","Interstate"],o.move_type)}
   <span>Sales</span>${s("sales_rep",repNames(),o.sales_rep)}
   <span>Estimator</span>${x("estimator",repNames(),ex.estimator||I.estimator||"")}<span>Move Coordinator</span>${x("coordinator",repNames(),ex.coordinator||ex.move_coordinator||I.coordinator||"")}
   <span>Source</span>${s("source",crmSources(),o.source)}
   ${o.signed_at||I.signedAt?`<span>Signed at</span><span>${esc(smTs(o.signed_at&&(!I.signedAt||new Date(o.signed_at)>=new Date(I.signedAt))?o.signed_at:I.signedAt))}</span>`:""}
   <span>Lead Status</span>${s("lead_status",lines(SET.lead_statuses),o.lead_status)}
   <span>Tags</span><span class="tgs">${estTags().map(x=>`<span class="chipb">${esc(x)}<button data-act="smxtagx" data-v="${esc(x)}" aria-label="Remove ${esc(x)}">×</button></span>`).join("")}<button class="lnk" data-act="smxtag" aria-label="Add a tag" title="Add a tag">${ic("plus")}</button></span>
   ${(I.custom&&I.custom.length?I.custom:CK0).map((c,i)=>{const k=CK[i],own=k&&Object.prototype.hasOwnProperty.call(ex,k),v=own?ex[k]:c.value,t=v==null||v===""?"--":String(v);return `<span>${esc(c.label)}</span><span class="cfv">${esc(t)}${k?`<button data-act="smxcf" data-k="${k}" data-l="${esc(c.label)}" data-v="${t==="--"?"":esc(t)}" aria-label="Edit ${esc(c.label)}">${ic("edit")}</button>`:""}</span>`}).join("")}
   <span>Signature</span><span title="${o.signed_at?"Signed "+esc(fts(o.signed_at)):I.signedAt?"Signed "+esc(smTs(I.signedAt)):""}">${signChip()}</span>
   <span>Status</span><select data-chg="oppf" data-f="status" aria-label="Status">${Object.keys(STAT).map(k=>`<option value="${k}" ${k===o.status?"selected":""}>${STAT[k]}</option>`).join("")}</select>
   <span>Service</span>${s("service_type",svcTypes(),o.service_type||"Moving")}
   <span>Valuation</span><select data-chg="estf" data-f="valuation" aria-label="Valuation">${plist(SET.valuation).map(a=>`<option ${a[0]===CALC.valuation?"selected":""}>${esc(a[0])}</option>`).join("")}</select></div>
   <div class="infolinks"><a data-act="smxversions">${ic("clock")}Versions</a><a data-act="epact">${ic("clock")}Activity</a><a data-act="smxdocopen">${ic("doc")}Docs</a></div></div>`}

const dots=(act,t)=>`<button class="ep-dots" data-act="${act}" aria-label="${t}"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg></button>`;
function totalSide(){const c=CALC,[lo,hi]=crmRangeOf(EST,c.total),nte=num(EST.nte);
  return `<div class="card ot"><div class="hd" style="margin-bottom:4px"><h3 class="ct">${ic("info")}Opportunity Total</h3></div>
   <div class="l"><span>Subtotal</span><span>${money(c.subtotal)}</span></div>
   <div class="l"><span>Discounts<br><a href="#" class="lnk" data-act="smxdisc">Add Discount</a></span><span>${c.discount?"-"+money(c.discount):""}</span></div>
   <div class="l"><span>Sales Tax</span><span class="ep-v">-- ${dots("eptaxm","Sales tax options")}</span></div>
   <div class="l big"><span>Estimated Total</span><span>${money(c.total)}</span></div>
   <div class="rng"><span>Price Range</span><span class="ep-v">${money(lo)} - ${money(hi)} ${dots("eprngm","Price range options")}</span></div>${Array.isArray(EST.price_range)&&hi<c.total?`<div class="sml" style="padding-top:8px;color:#e37f46">The typed price range is below the total.</div>`:""}
   ${nte?`<div class="l"><span>Not-to-Exceed<br><a href="#" class="lnk" data-act="smxnte">Change</a></span><span>${money(nte)}</span></div>`:`<div class="l" style="border:0"><a href="#" class="lnk" data-act="smxnte">${ic("plus")}Add Not-to-Exceed</a></div>`}
   <div class="l" style="border:0"><span>Deposit to book</span><span>${money(c.deposit)}</span></div>
   <div class="l" style="border:0;padding-top:0"><span>Paid so far</span><span>${money(num(P.opp.payments_total))}</span></div>${depFee()?`<div class="l" style="border:0;padding-top:0"><span>${feePct()}% card fee on the deposit, added to the bill</span><span>${money(depFee())}</span></div>`:""}</div>`}

const invLock=()=>`<a href="#" class="lnk" data-act="invlock" title="Locked: the customer can look at the list but not change it">${ic("lock")}${(P.opp.extra||{}).inv_locked==="yes"?"Locked":"Unlocked"}</a>`;
function invSide(){const c=CALC,i=c.inv||{};
  return `<div class="card inv"><div class="hd" style="margin-bottom:10px"><h3 class="ct">${ic("clip")}Inventory</h3><span class="sp"></span><a href="#" class="lnk" data-act="inventory">${ic("edit")}Edit</a></div>
   <div class="nums"><div><b>${r1(c.vol)} cuft</b><span class="sml mut">Volume</span></div><div><b>${c.weight.toLocaleString()} lbs</b><span class="sml mut">Weight</span></div>
   <div><span class="mut">Rooms</span> ${i.rooms||0}</div><div><span class="mut">CP</span> ${packCount("cp")}</div><div><span class="mut">Items</span> ${i.items||0}</div><div><span class="mut">PBO</span> ${packCount("pbo")}</div></div>
   <div class="infolinks ivf"><span class="ivl">${window.crmSalesDbOn?invLock():""}</span>${ACT.msask&&(P.opp.phone||P.opp.email)?`<a href="#" class="lnk" data-act="invask" title="Write to the customer and ask for the item list">${ic("mail")}Request</a>`:""}</div></div>`}
const packCount=k=>(EST.rooms||[]).reduce((a,r)=>a+(r.items||[]).reduce((b,it)=>b+num(it[k])+((k==="cp"?/\(CP\)/:/\(PBO\)/).test(it.n||"")?num(it.q):0),0),0);

ACT.invlock=async()=>{const on=(P.opp.extra||{}).inv_locked==="yes";try{setBundle(await sapi("extra_save",{id:P.opp.id,key:"inv_locked",value:on?null:"yes"}));smxEstimate();toast(on?"The customer can change the inventory again":"The customer can no longer change the inventory")}catch(e){fail(e)}};
/* opens the message on the Sales tab with the template filled in: a person still presses Send */
ACT.invask=()=>{const o=P.opp,k=o.email?"email":"text";ACT.otab({dataset:{t:"sales"}});let n=0;const go=()=>{if($("#st-root"))ACT.msask({dataset:{k}});else if(n++<20)setTimeout(go,100)};go()};
let UI_ID=null;
function smxEstimate(){
  if(P&&P.opp&&UI_ID!==P.opp.id){UI_ID=P.opp.id;JOBEDIT=TRIPOPEN=false;JOB="j1"} /* what was open on the last customer stays there */
  if(window.crmSalesDbOn===undefined&&window.crmSalesDb){const id=P.opp.id;window.crmSalesDbOn=false;window.crmSalesDb().then(on=>{const h=$(".smx .inv .ivl");if(on&&h&&P.opp&&P.opp.id===id&&!$('[data-act="invlock"]'))h.innerHTML=invLock()})}
  const ob=$("#obody");if(!ob)return;const o=P.opp,c=CALC,sx=SX(),t=tariffOf(o);
  const se=(o.extra||{}).sm_est;
  const head=`<div class="hd"><h2 class="t">Estimate - #${o.quote_number}</h2><span id="es_ind" class="mut sml"></span><span class="sp"></span>
   ${window.sfSmartAction?"":`<button class="btn" data-act="sendest">${o.sent_at?"Send again":"Send Estimate"}</button>`}${sx.bookMenu?sx.bookMenu():""}</div>`;
  const syn=false&&EST.src!=="sm"&&se&&Math.abs(num(se.total)-c.total)>0.01?`<div class="warn">Smart Moving shows <b>${money(se.total)}</b> for this job (checked ${fts(se.synced_at)}); this CRM estimate was changed here and shows ${money(c.total)}.</div>`:"";
  const imp=!o.estimate&&o.est_total!=null&&Math.abs(num(o.est_total)-c.total)>0.005?`<div class="warn">Smart Moving priced this quote at <b>${money(o.est_total)}</b>. The CRM price below is a new calculation. Use <b>Re-rate shipment</b> after checking the charges, or copy the Smart Moving charges with Add Charge.</div>`:"";
  ob.innerHTML=`<div class="smx"><div class="col">${head}${syn}${imp}${kpis()}${tripCard()}<div class="jobbox">${jobCard()}${stopsBox()}${chargesCard()}${notesCard()}</div></div>
   <div class="col">${signedBanner()}${typeof window.crmCardBanner==="function"?window.crmCardBanner():""}${infoSide()}${totalSide()}${typeof window.crmOptionsCard==="function"?window.crmOptionsCard(P.opp):""}${typeof window.crmSimilarCard==="function"?window.crmSimilarCard(P.opp):""}${typeof window.payCard==="function"?window.payCard():""}${sx.surveyCard?sx.surveyCard():""}${sx.boxCard?sx.boxCard():""}${invSide()}${sx.tasksCard?sx.tasksCard():""}${typeof window.crmGoodCard==="function"?window.crmGoodCard(P.opp):""}<div id="es_cust" class="col">${typeof custCard==="function"?custCard():""}${docsCompact()}</div></div></div>`;
  ensureDrawer();menuFit();
}
/* the 3-dot menu of a charge or a stop opens upwards when there is no room under it */
function menuFit(){const m=$(".smx :is(.mn,.stmn) .menu");if(!m||(innerWidth<=800&&m.closest(".mn")))return;const r=m.getBoundingClientRect(),b=m.parentElement.getBoundingClientRect();if(r.bottom>innerHeight-8&&b.top-r.height>64){m.style.top="auto";m.style.bottom="100%"}}
const menuKey=k=>{if(k){const f=$(".smx :is(.mn,.stmn) .menu>*");if(f)f.focus()}};
/* the old code calls these after each change: point them at the new layout */
window.tabEstimate=smxEstimate;
/* leaving a text box saves and draws the page again. That may not happen between mouse down and mouse up, or the click on a tab or button is lost,
   and not while a number is typed on the tile. The drawing waits until then */
let DOWN=false,LATER=false;const redrawNow=()=>{if(LATER&&!DOWN&&!$(".vedi")){LATER=false;window.refreshEst()}};
document.addEventListener("pointerdown",()=>{DOWN=true},true);
["pointerup","pointercancel","dragend"].forEach(k=>document.addEventListener(k,()=>{DOWN=false;if(LATER)setTimeout(redrawNow,0)},true));
window.refreshEst=function(){if(DOWN||$("#obody .smx .vedi")){LATER=true;return}LATER=false;if(ST.otab==="estimate"&&$("#obody .smx")){const y=$("#view").scrollTop;smxEstimate();$("#view").scrollTop=y}else{const s=$("#inv_stats");if(s)s.innerHTML=invStatsHtml()}};
const _render=window.renderOpp;
window.renderOpp=function(){_render.apply(this,arguments);if(ST.otab==="estimate"){smxEstimate()}};

/* ---------- Binding Type: Binding, Non-Binding or Hourly ----------
   Hourly = estimate.method "hourly". Non-Binding keeps the per cu ft price and is marked by extra.sm_is_binding=false,
   the flag the database uses to choose the documents. */
const bindType=o=>EST.method==="hourly"?"hourly":((o.extra||{}).sm_is_binding===false||((o.extra||{}).sm_is_binding==null&&isLD(o))?"nonbinding":"binding");
const bindOpts=o=>{const v=bindType(o);return [["binding","Binding"],["nonbinding","Non-Binding"],["hourly","Hourly"]].map(([k,n])=>`<option value="${k}" ${k===v?"selected":""}>${n}</option>`).join("")};
/* the lines that make up the price of the move itself; everything else (materials, fuel, services, valuation) stays on a switch */
const isMainCharge=ch=>ch.type==="Hourly"&&ch.cat!=="Packing"||ch.type==="Guaranteed"||ch.cat==="MovingLabor"||/^(moving service|moving labor|flat price)|guaranteed price|stairs|elevator|long walk/i.test(ch.name||"");
function setBindType(to){const o=P.opp,was=bindType(o);if(to===was)return;
  const wasH=was==="hourly",isH=to==="hourly";
  if(wasH!==isH){
    if(isH)EST.alt_method=EST.method||"guaranteed";
    const fromList=Array.isArray(EST.charges);let main=[],rest=[];
    if(fromList){EST.charges.forEach(ch=>(isMainCharge(ch)?main:rest).push(ch));EST.alt_charges={...(EST.alt_charges||{}),[wasH?"hourly":"cuft"]:main}}
    EST.method=isH?"hourly":(EST.alt_method||"guaranteed");
    const L=TARIFFS().find(t=>/legacy/i.test(t.name||""));
    if(isH){if(L&&!isLD(o)){EST.alt_tariff=EST.tariff_id||"";EST.tariff_id=L.id}}
    else{if(EST.alt_tariff)EST.tariff_id=EST.alt_tariff;else if(!L||EST.tariff_id===L.id)delete EST.tariff_id;delete EST.alt_tariff}
    if(fromList){const saved=(EST.alt_charges||{})[isH?"hourly":"cuft"];delete EST.charges;
      const b=_calc(EST,o);EST.charges=[...(saved&&saved.length?saved:seedCharges({...b,lines:b.lines.filter(l=>["move","stairs","elev","walk"].includes(l.k))})),...rest]}
    delete EST.rated}
  P.opp.extra={...(o.extra||{}),sm_is_binding:to==="binding"};
  if(EST.src==="sm"){EST.src="crm";EST.crm_edited_at=new Date().toISOString()}
  CALC=calcEstimate(EST,P.opp);refreshEst();saveEstimate(true,{extra:P.opp.extra}).then(()=>{if(window.docFitReset)window.docFitReset();refreshEst()});
  const n={binding:"Binding",nonbinding:"Non-Binding",hourly:"Hourly"}[to];
  toast(o.signed_at?`Estimate is now ${n}. The customer's signature stays on the version they signed.`:`Estimate is now ${n}`)}
CHG.smxbind=el=>setBindType(el.value);
/* The charges decide the type of a local estimate (Daniel, Dec 29 and 30, 2026): hourly labor makes it Hourly on the Legacy (hourly) tariff, the per cu ft
   price makes it a per item estimate on its own tariff again. Per item is the standard. Before, the type could stay on the other one (tariff or labor line
   picked by hand, or a duplicated estimate) and the customer read "guaranteed price" on an hourly move (17366, 17368, 17370).
   A signed estimate, a long distance job and a finished or lost job stay as they are. */
const isHourLabor=c=>!!c&&c.type==="Hourly"&&c.cat==="MovingLabor";
const isItemPrice=c=>!!c&&!isHourLabor(c)&&(/^(Guaranteed|DistanceRate)$/.test(c.type||"")||/guaranteed price|moving service/i.test(c.name||""));
const onlyHourly=e=>{const L=Array.isArray(e.charges)?e.charges:[];return L.some(isHourLabor)&&!L.some(c=>isItemPrice(c)||/truck fee|flat price/i.test((c||{}).name||""))};
const onlyItem=e=>{const L=Array.isArray(e.charges)?e.charges:[];return L.some(isItemPrice)&&!L.some(isHourLabor)};
const typeOpen=()=>{const o=P&&P.opp;return !!o&&!!EST&&!o.signed_at&&!isLD(o)&&/^(lead|opportunity|booked)$/.test(o.status||"")};
const legacyT=()=>TARIFFS().find(t=>/legacy/i.test(t.name||""));
let TYPE_NEW=null; /* {id, bind}: a new type that still has to be written with the next save of that job */
const typeExtra=x=>{const b=TYPE_NEW.bind;TYPE_NEW=null;return {...(x||{}),extra:{...((x||{}).extra||P.opp.extra||{}),sm_is_binding:b}}};
function hourlyFix(){if(!typeOpen())return false;const o=P.opp,m=EST.method||"guaranteed",L=legacyT();let to="";
  if(m==="guaranteed"&&onlyHourly(EST)){to="hourly";EST.alt_method="guaranteed";EST.method="hourly";if(L&&EST.tariff_id!==L.id){EST.alt_tariff=EST.tariff_id||"";EST.tariff_id=L.id}}
  else if(m==="hourly"&&onlyItem(EST)){to="item";EST.method="guaranteed";if(EST.alt_tariff)EST.tariff_id=EST.alt_tariff;else if(!L||EST.tariff_id===L.id)delete EST.tariff_id;delete EST.alt_tariff}
  if(!to)return false;
  delete EST.rated;P.opp.extra={...(o.extra||{}),sm_is_binding:to==="item"};TYPE_NEW={id:o.id,bind:to==="item"};
  toast(to==="hourly"?"The charges are by the hour, so the estimate and the tariff are now Hourly":"The charges are per item, so the estimate and the tariff are now per item");return true}
/* a new price of the move takes the place of the other kind: a job is never charged by the hour and per cu ft at once. The old lines are kept for switching back */
function swapPrice(ch){if(!typeOpen()||!Array.isArray(EST.charges))return;const h=isHourLabor(ch),i=isItemPrice(ch),m=EST.method||"guaranteed";
  if(!(h&&m==="guaranteed"&&EST.charges.some(isItemPrice)||i&&m==="hourly"&&EST.charges.some(isHourLabor)))return;
  const main=EST.charges.filter(isMainCharge);EST.alt_charges={...(EST.alt_charges||{}),[h?"cuft":"hourly"]:main};EST.charges=EST.charges.filter(c=>!main.includes(c))}
/* every save checks the type, also the ones before the estimate is sent, previewed or booked */
{const _sv=window.saveEstimate;window.saveEstimate=async function(quiet,extra){
  if(P&&P.opp&&EST_ID===P.opp.id&&EST&&EST.src!=="sm")hourlyFix();
  if(!TYPE_NEW||!P||!P.opp||TYPE_NEW.id!==P.opp.id)return _sv.apply(this,arguments);
  const id=P.opp.id,r=await _sv.call(this,quiet,typeExtra(extra));
  if(P&&P.opp&&P.opp.id===id){if(window.docFitReset)window.docFitReset();refreshEst()}return r};
 const _fl=window.estFlush;window.estFlush=function(){if(TYPE_NEW&&(estTimer||saveAgain)&&P&&P.opp&&EST_ID===P.opp.id&&TYPE_NEW.id===EST_ID)saveExtra=typeExtra(saveExtra);return _fl.apply(this,arguments)}}
/* ---------- estimate actions ---------- */
const chargesNow=()=>Array.isArray(EST.charges)?EST.charges:seedCharges(_calc(EST,P.opp));
function ensureCharges(){EST.charges=chargesNow()}
/* the volume was typed or taken from the move size: the charges follow it like an inventory change. CALC still holds the volume before */
const volFollow=()=>window.crmInvRerate(num(CALC.vol),num((CALC.inv||{}).up));
/* another tariff: a charge that the new tariff has too takes the new tariff's price. Typed numbers stay */
function swapTariff(a,b){if(!a||!b||a.id===b.id||!Array.isArray(EST.charges))return false;let n=0;
  EST.charges.forEach(ch=>{const f=(b.fees||[]).find(x=>x.name===ch.name&&x.type===ch.type);if(!f||!f.s||!ch.s||JSON.stringify(ch.s)===JSON.stringify(f.s))return;ch.s=JSON.parse(JSON.stringify(f.s));n++});return n>0}
/* Local and long distance have different prices: the change of type asks once which price the job gets */
{const _of=CHG.oppf;CHG.oppf=async function(el){if(el.dataset.f!=="move_type")return _of.apply(this,arguments);
  const id=P.opp.id,t0=tariffOf(P.opp),ld0=isLD(P.opp);await _of.apply(this,arguments);if(!P||!P.opp||P.opp.id!==id||EST_ID!==id||["completed","closed"].includes(P.opp.status))return;
  if(swapTariff(t0,tariffOf(P.opp)))save();const ld=isLD(P.opp);if(ld===ld0||!Array.isArray(EST.charges)||!mayEdit())return;
  const pick=ld?ldPick():"",name={shared:"Shared truck, $1,750",dedicated:"Expedited truck, $2,750 plus loading and unloading",mile:"$5 per mile, $2,750 minimum, plus loading and unloading"}[pick];
  modal(`<h2>${ld?"Use the long-distance price?":"Use the local price?"}</h2><p>The job is now ${esc(P.opp.move_type)}. The charges below are still the ${ld?"local":"long-distance"} ones: <b>${money(CALC.total)}</b>.</p><p>${ld?`New price: <b>${name}</b>. The other charges are removed.`:"New price: per cubic foot from the inventory, with stairs, walk and miles. The other charges are removed."}</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Keep the charges</button><button class="btn pri" data-act="smxtypeprice" data-t="${pick}">Use the new price</button></div>`)}}
ACT.smxtypeprice=el=>{closeModal();if(!mayEdit())return;if(el.dataset.t)return ACT.smxld({dataset:{t:el.dataset.t}});
  delete EST.charges;delete EST.ld;delete EST.rated;if(EST.method==="flat")EST.method="guaranteed";save();toast("Local price: "+money(CALC.total))};
window.crmHcEnsure=()=>{hcEnsure();CALC=calcEstimate(EST,P.opp)};
const save=()=>{hourlyFix();CALC=calcEstimate(EST,P.opp);queueSave()};
window.esProfit={smProfit,pfNeed,pfTarget,pfColor,mayEdit,save}; /* for esttotal.js */
Object.assign(ACT,{
 smxtv:el=>{const f=plist(SET.services).find(a=>TVRE.test(a[0]));if(!f)return;ensureCharges();const was=EST.charges.find(c=>TVRE.test(c.name)),n=num(el.dataset.n)||1;
   if(was){was.q=was.q||{};was.q.qty=(N(was.q.qty)??1)+n}else{const ch=newCharge({cat:"AdditionalServices",name:f[0],type:"FlatFee",s:{amount:num(f[1])}});ch.q.qty=n;ch.job=JOB;EST.charges.push(ch)}save();toast("Charge added")},
 smxmenu:el=>{const i=+el.dataset.i,k=byKey();MENU=MENU===i?null:i;refreshEst();menuKey(k)},
 /* looking at a charge does not turn automatic pricing off, saving it does */
 smxedit:el=>{MENU=null;const ch=chargesNow()[+el.dataset.i];if(!ch)return;openDrawer({mode:"edit",ch:JSON.parse(JSON.stringify(ch)),idx:+el.dataset.i})},
 smxdel:el=>{MENU=null;ensureCharges();const i=+el.dataset.i,ch=EST.charges[i];if(!ch)return;EST.charges.splice(i,1);save();toast("Removed: "+ch.name)},
 smxmove:el=>{MENU=null;ensureCharges();const i=+el.dataset.i,d=+el.dataset.d,jb=k=>jobId({job:(EST.charges[k]||{}).job||"j1"});let j=i+d;while(j>=0&&j<EST.charges.length&&jb(j)!==jb(i))j+=d;if(j<0||j>=EST.charges.length)return refreshEst();const a=EST.charges;[a[i],a[j]]=[a[j],a[i]];save()},
 /* Volume and weight, Smart Moving's three ways: Move Size, Inventory or Manual */
 smxvol:()=>{const o=P.opp,inv=num((CALC.inv||{}).inv),tv=Math.round(typicalVol(o.move_size,SET)||0),m=num(EST.manual_vol),lb=num((SET.tariff||{}).lb_per_cuft)||7,on=m>0?(m===tv?"size":"man"):"inv";
   const r=(k,t,n,off)=>`<label class="chk" style="padding:8px 0"><input type="radio" name="smx_vw" value="${k}" ${on===k?"checked":""} ${off?"disabled":""}> ${t} <span class="mut" style="margin-left:6px">${n}</span></label>`;
   modal(`<h2>Volume &amp; Weight</h2><p class="mut sml" style="margin:0 0 6px">Calculation. The charges follow the volume you choose.</p>${r("size","Move Size",tv?`${esc(o.move_size)}, ${tv} cuft, ${Math.round(tv*lb).toLocaleString()} lbs`:"Pick a move size first",!tv)}${r("inv","Inventory",`${r1(inv)} cuft`)}${r("man","Manual","")}
    <label>Cubic feet<input id="smx_vc" type="number" min="1" step="any" value="${on==="man"?esc(m):""}" placeholder="${r1(CALC.vol)}" onfocus="document.querySelector('[name=smx_vw][value=man]').checked=true"></label>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="smxvolok">Save</button></div>`)},
 smxvolok:()=>{const k=($('input[name="smx_vw"]:checked')||{}).value,v=num($("#smx_vc").value);if(k==="man"&&!(v>0))return toast("Type the cubic feet",true);const was=CALC.total;
   EST.manual_vol=k==="man"?v:k==="size"?Math.round(typicalVol(P.opp.move_size,SET)||0):"";if(k==="size")EST.vol_mode="size";else delete EST.vol_mode;closeModal();volFollow();save();if(Math.abs(CALC.total-was)>0.005)toast(`Volume saved: ${money(was)} → ${money(CALC.total)}`);else toast("Volume saved")},
 /* the numbers on the Volume & Weight tile are typed in place: Enter or a click elsewhere saves, Esc leaves them */
 smxved:el=>{if(!mayEdit())return;const w=el.dataset.k==="w",lb=num((SET.tariff||{}).lb_per_cuft)||7,was=num(String(el.textContent).replace(/[^\d.]/g,"")),i=document.createElement("input");
   i.type="number";i.min="1";i.step="any";i.className="vedi";i.value=was||"";i.setAttribute("aria-label",w?"Weight in pounds":"Volume in cubic feet");el.replaceWith(i);i.focus();i.select();let done=false;
   const end=ok=>{if(done)return;done=true;const v=num(i.value),typical=!(num(CALC.vol)>0);i.remove();if(!ok||!(v>0)||(!typical&&Math.abs(v-was)<0.05))return refreshEst();const t=CALC.total;EST.manual_vol=w?r1(v/lb):v;delete EST.vol_mode;volFollow();save();
     toast(Math.abs(CALC.total-t)>0.005?`Volume saved: ${money(t)} → ${money(CALC.total)}`:"Volume saved")};
   i.addEventListener("click",e=>e.stopPropagation());i.addEventListener("blur",()=>end(true));i.addEventListener("keydown",e=>{if(e.key==="Enter")end(true);else if(e.key==="Escape"){e.stopPropagation();end(false)}})},
 /* rooms on top of the move size (Smart Moving's Room Sizes). They count while the volume comes from the move size */
 smxrooms:el=>{if(popSame(el))return;const L=EST.add_rooms||[];pop(el,ROOMS.map(x=>`<label><input type="checkbox" data-chg="smxroom" value="${x[0]}" ${L.includes(x[0])?"checked":""}>${x[0]}</label>`).join(""),200)},
 smxvmenu:el=>{if(popSame(el))return;const o=P.opp,inv=num((CALC.inv||{}).inv),tv=sizeVol(),m=num(EST.manual_vol),on=m>0?(EST.vol_mode==="size"?"size":"man"):"inv";
   pop(el,[["size","Move Size",tv?tv+" cuft":""],["inv","Inventory",r1(inv)+" cuft"],["man","Manual",""]].map(x=>`<button data-act="smxvmode" data-v="${x[0]}" ${x[0]==="size"&&!tv?"disabled":""}><i>${on===x[0]?"✓":""}</i>${x[1]}<em>${x[2]}</em></button>`).join(""),240)},
 smxvmode:el=>{popClose();if(!mayEdit())return;const k=el.dataset.v,was=CALC.total;if(k==="man")return ACT.smxved($(".smx .ved[data-k=v]"));
   EST.manual_vol=k==="size"?sizeVol():"";if(k==="size")EST.vol_mode="size";else delete EST.vol_mode;volFollow();save();if(Math.abs(CALC.total-was)>0.005)toast(`Volume saved: ${money(was)} → ${money(CALC.total)}`)},
 smxadd:()=>{MENU=null;openDrawer({mode:"cats"})},
 smxauto:()=>modal(`<h2>Use automatic pricing?</h2><p>The charges you edited will be replaced by the automatic price from the tariff (volume, stairs, elevator, miles and additional services).</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="smxautoyes">Use automatic pricing</button></div>`),
 smxautoyes:()=>{closeModal();delete EST.charges;save();toast("Automatic pricing")},
 /* like Smart Moving: the old and the new total first, nothing changes before "Yes, Proceed" */
 smxrerate:()=>{const was=CALC.total,old=EST.rated;if(Array.isArray(EST.charges))EST.rated=rateSnap(ctxOf(EST,P.opp,_calc(EST,P.opp)));const now=calcEstimate(EST,P.opp).total;
   if(Math.abs(now-was)<=0.005){save();return toast("Shipment re-rated, the price did not change")}
   if(old===undefined)delete EST.rated;else EST.rated=old;
   modal(`<h2>Re-rate this shipment?</h2><p>The charges will follow the inventory, the stops and the miles as they are now.</p><p>Total now: <b>${money(was)}</b><br>New total: <b>${money(now)}</b></p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="smxrerateyes">Yes, Proceed</button></div>`)},
 smxrerateyes:()=>{closeModal();const was=CALC.total;if(Array.isArray(EST.charges))EST.rated=rateSnap(ctxOf(EST,P.opp,_calc(EST,P.opp)));save();toast(`Shipment re-rated: ${money(was)} → ${money(CALC.total)}`)},
});
Object.assign(ACT,{
 smxjobedit:()=>{JOBEDIT=!JOBEDIT;refreshEst()},
 smxrecalc:(el,e)=>{if(e)e.preventDefault();refreshEst();toast("Profit recalculated")},
 smxversions:()=>{const I=SMI(),se=(P.opp.extra||{}).sm_est||{},vn=parseInt(String(I.version||"").replace(/\D/g,""))||1;
  const rows=[];if(I.signedAt)rows.push(`<tr><td>Signed version</td><td>${esc(smTs(I.signedAt))}</td><td class="r">${money(I.accepted)}</td><td>${esc(I.mode||"Signed")}</td></tr>`);
  rows.push(`<tr><td>Current (version ${vn})</td><td>${se.synced_at?"Smart Moving copy "+esc(fts(se.synced_at)):"CRM"}</td><td class="r">${money(EST.src==="sm"?CALC.total:(I.total??CALC.total))}</td><td>${EST.src==="sm"?"Same as Smart Moving":"CRM estimate"}</td></tr>`);
  if(EST.src!=="sm"&&se.total!=null&&Math.abs(num(se.total)-CALC.total)>0.01)rows.push(`<tr><td>CRM estimate</td><td>edited in the CRM</td><td class="r">${money(CALC.total)}</td><td>differs from Smart Moving</td></tr>`);
  modal(`<h2>Estimate versions</h2><table class="ch"><thead><tr><th>Version</th><th>Date</th><th class="r">Total</th><th>Notes</th></tr></thead><tbody>${rows.join("")}</tbody></table><div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`)},
 smxacc:()=>{ACCOPEN=!ACCOPEN;refreshEst()},
 smxdocs:()=>{DOCSOPEN=!DOCSOPEN;refreshEst()},
 /* like Smart Moving: the link adds the empty section at once and saves it, no window */
 smxtrip:()=>{if(!mayEdit())return;SHUT.tr=false;const ex=JSON.parse(JSON.stringify(P.opp.extra||{}));ex.spread={...(ex.spread||{}),on:true};patchOpp({extra:ex},"Changes saved!")},
 smxspdel:()=>{const ex=JSON.parse(JSON.stringify(P.opp.extra||{}));const had=ex.spread&&Object.keys(ex.spread).some(k=>k!=="on"&&ex.spread[k]);TRIPOPEN=false;
   const go=()=>{delete ex.spread;patchOpp({extra:ex},"Spread removed")};if(!had){if(ex.spread){go()}else refreshEst();return}
   modal(`<h2>Remove the spread?</h2><p style="margin:0">The pick-up and delivery dates, preferred times and windows will be cleared.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="smxspdelgo">Remove</button></div>`)},
 smxspdelgo:()=>{closeModal();const ex=JSON.parse(JSON.stringify(P.opp.extra||{}));delete ex.spread;TRIPOPEN=false;patchOpp({extra:ex},"Spread removed")},
 smxjob:el=>{JOB=el.dataset.j;refreshEst()},
 /* Smart Moving's side panel: one click on a row adds the job. It starts with the date of the move */
 smxaddjob:()=>{if(!mayEdit())return;const m=modal(`<div class="nl-h"><b>Add Job</b><a href="#" data-act="closemodal" aria-label="Close">${msi("close")}</a></div><div class="jb-l">${svcTypes().map(t=>`<button data-act="smxaddjobok" data-v="${esc(t)}">${esc(t)}</button>`).join("")}</div><p class="jb-n">For example a packing day before the move. The calendar and the dispatch board still show the first job only, so tell dispatch about this day.</p>`);const b=m.querySelector(".mbox");if(innerWidth>900)b.classList.add("nl-side");b.tabIndex=-1;b.style.outline="none";b.focus({preventScroll:true})},
 smxaddjobok:el=>{if(!mayEdit())return;ensureCharges();EST.jobs=Array.isArray(EST.jobs)?EST.jobs:[];const j={id:"j"+(Date.now()%1e6),type:el.dataset.v,date:P.opp.service_date||"",window:(P.opp.extra||{}).arrival_window||""};EST.jobs.push(j);JOB=j.id;JOBEDIT=false;closeModal();save();toast("Job added")},
 smxjobmenu:el=>{if(popSame(el))return;const main=curJob().main,why="The first job is the move itself and cannot be deleted. Mark the opportunity lost or cancel it instead.",X='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>';
   const d=pop(el,`<button data-act="smxjobtypeq">${ic("edit")}Change Service Type</button><button data-act="smxjobdup">${ic("doc")}Duplicate</button><button data-act="smxjobdel" ${main?`aria-disabled="true" title="${why}"`:""}>${X}Delete</button>`,192);d.classList.add("jmn");popPut(d,el)},
 smxjobtypeq:()=>{popClose();if(!mayEdit())return;const J=jobsOf(),cur=curJob(),no=P.opp.quote_number+"-"+(J.findIndex(j=>j.id===cur.id)+1);const m=modal(`<h2>Change service type of job ${no}?</h2><label>New service type<select id="smx_st" data-chg="smxjobtypef"><option value="">New service type</option>${svcTypes().map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join("")}</select></label><label class="chk"><input type="checkbox" id="smx_strr" checked> Re-rate job ${no}</label>
   <div class="jb-f"><button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" id="smx_stok" data-act="smxjobtype" data-j="${esc(cur.id)}" disabled>Yes, proceed</button></div>`);m.querySelector(".mbox").classList.add("jb-dlg")},
 smxjobtype:async el=>{const v=$("#smx_st").value,rr=$("#smx_strr").checked,id=el.dataset.j,opp=P.opp.id;if(!v||!mayEdit())return;closeModal();if(id==="j1")await patchOpp({service_type:v},"Service type: "+v);else if(jobPut(id,{type:v}))toast("Service type: "+v);
   /* a changed price is never saved in silence: the re-rate window shows the old and the new total first */
   if(rr&&P.opp.id===opp&&Array.isArray(EST.charges)){const t=EST.rated;EST.rated=rateSnap(ctxOf(EST,P.opp,_calc(EST,P.opp)));const n2=calcEstimate(EST,P.opp).total;if(t===undefined)delete EST.rated;else EST.rated=t;if(Math.abs(n2-CALC.total)>0.005)ACT.smxrerate()}},
 smxjobdup:()=>{popClose();if(!mayEdit())return;const cur=curJob(),c=CALC,ex=P.opp.extra||{};ensureCharges();EST.jobs=Array.isArray(EST.jobs)?EST.jobs:[];
   const n=cur.main?{type:cur.type,date:cur.date,window:cur.window,...(ex.end_date?{end_date:ex.end_date}:{}),trucks:c.trucks,men:c.men,...(c.hours?{hours:c.hours}:{})}:JSON.parse(JSON.stringify(cur));n.id="j"+(Date.now()%1e6);delete n.confirmed;
   EST.jobs.push(n);EST.charges.filter(ch=>jobId({job:ch.job||"j1"})===cur.id).forEach(ch=>EST.charges.push({...JSON.parse(JSON.stringify(ch)),id:uid(),job:n.id}));JOB=n.id;JOBEDIT=false;save();toast("Job duplicated")},
 smxjobdel:el=>{if(el&&el.getAttribute&&el.getAttribute("aria-disabled")||curJob().main)return toast("The first job is the move itself and cannot be deleted. Mark the opportunity lost or cancel it instead.",true);popClose();if(!mayEdit())return;modal(`<h2>Remove job?</h2><p>This job and its charges are removed from the estimate.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="smxjobdelyes">Yes, proceed</button></div>`)},
 smxjobdelyes:()=>{const id=JOB;if(id==="j1"||!mayEdit())return;EST.jobs=(EST.jobs||[]).filter(j=>j.id!==id);if(Array.isArray(EST.charges))EST.charges=EST.charges.filter(ch=>(ch.job||"j1")!==id);JOB="j1";closeModal();save();toast("Job removed")},
 smxdate:async()=>{const o=P.opp,base=o.service_date||BOOT.today,days=[-2,-1,0,1,2].map(d=>addDays(base,d));let jobs=[];try{jobs=await api("calendar",{from:days[0],to:days[4]})}catch(_){}
   const cap=Math.max(1,lines(SET.trucks).length||5),W=lines(SET.windows),win=(o.extra||{}).arrival_window||"";
   modal(`<h2>Service date</h2><div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:8px">${days.map(d=>{const n=jobs.filter(j=>j.service_date===d&&j.status==="booked").length,pct=Math.round(n/cap*100);
     return `<div class="card" style="padding:10px;${d===o.service_date?"outline:2px solid var(--accent)":""}"><b>${new Date(d+"T12:00:00").toLocaleDateString("en-US",{weekday:"short",day:"2-digit"})}</b>${W.map(w=>`<label class="chk" style="font-size:12px;margin-top:6px"><input type="radio" name="smx_dw" value="${esc(d+"|"+w)}" ${d===o.service_date&&w===win?"checked":""}> ${esc(w)}</label>`).join("")}<div class="sml" style="margin-top:8px;color:${pct>=80?"var(--bad)":"var(--muted)"}">${n} booked · ${pct}%</div></div>`}).join("")}</div>
     <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="smxdateok">Apply</button></div>`,true)},
 smxdateok:()=>{const r=$('input[name="smx_dw"]:checked');if(!r)return toast("Pick a day and an arrival window",true);const [d,w]=r.value.split("|");const ex={...(P.opp.extra||{}),arrival_window:w};closeModal();patchOpp({service_date:d,extra:ex},"Date set")}
});
Object.assign(CHG,{
 smxjobf:el=>{const f=el.dataset.f;jobPut(el.dataset.j||JOB,{[f]:el.type==="checkbox"?el.checked:el.type==="number"&&el.value!==""?num(el.value):el.value})},
 smxjobtypef:el=>{const b=$("#smx_stok");if(b)b.disabled=!el.value},
 smxroom:()=>{if(!mayEdit())return;const was=CALC.total,none=!(num(CALC.vol)>0)||CALC.volAuto;EST.add_rooms=[...document.querySelectorAll("#es_pop input:checked")].map(i=>i.value);if(!EST.add_rooms.length)delete EST.add_rooms;
   if(sizeVol()>0&&(EST.vol_mode==="size"&&num(EST.manual_vol)>0||none)){EST.manual_vol=sizeVol();EST.vol_mode="size";volFollow()}save();if(Math.abs(CALC.total-was)>0.005)toast(`Volume saved: ${money(was)} → ${money(CALC.total)}`)},
 smxtruckjobs:el=>{EST.truck_jobs=+el.value||1;save()},
 /* the Legacy tariff is the hourly one: on a local job it also makes the job hourly */
 smxtariff:el=>{const t=TARIFFS().find(x=>x.id===el.value);if(t&&/legacy/i.test(t.name||"")&&!isLD(P.opp)&&EST.method!=="hourly")return setBindType("hourly");
   if(t&&!/legacy/i.test(t.name||"")&&!isLD(P.opp)&&EST.method==="hourly"){EST.alt_tariff=t.id;return setBindType("binding")}
   const t0=tariffOf(),was=CALC.total;EST.tariff_id=el.value||undefined;if(!el.value)delete EST.tariff_id;swapTariff(t0,tariffOf());save();if(Math.abs(CALC.total-was)>0.005)toast(`Tariff changed: ${money(was)} → ${money(CALC.total)}`)},
 smxsp:el=>{const ex=JSON.parse(JSON.stringify(P.opp.extra||{}));ex.spread=ex.spread||{};ex.spread.on=true;ex.spread[el.dataset.f]=el.value;patchOpp({extra:ex},"Changes saved!")}
});
document.addEventListener("click",e=>{if(MENU!=null&&!e.target.closest(".smx .mn")){MENU=null;if($("#obody .smx"))refreshEst()}});

const _qs=window.queueSave;window.queueSave=function(){if(EST&&EST.src==="sm"){EST.src="crm";EST.crm_edited_at=new Date().toISOString()}return _qs.apply(this,arguments)};
/* =====================================================================
   ADD CHARGE side panel
   ===================================================================== */
function ensureDrawer(){if(!$("#smxd")){const d=document.createElement("div");d.id="smxd";document.body.appendChild(d)}}
function openDrawer(state){ensureDrawer();DR=state;drawDrawer();const d=$("#smxd");d.classList.add("open","in");setTimeout(()=>d.classList.remove("in"),300)}
function closeDrawer(){DR=null;const d=$("#smxd");if(d){d.classList.remove("open");d.innerHTML=""}}
ACT.smxclose=closeDrawer;
document.addEventListener("keydown",e=>{if(e.key!=="Escape")return;if(DR)return closeDrawer();if(MENU!=null){const i=MENU;MENU=null;if($("#obody .smx")){refreshEst();const b=$(`.smx [data-act="smxmenu"][data-i="${i}"]`);if(b)b.focus()}}});
/* ---------- keyboard and mouse in the windows of this page ----------
   Tab stays inside the open window, Enter in a box presses the blue button, the arrows walk through a list or a menu */
const winBox=()=>$("#smxd.open .pn")||[...document.querySelectorAll("#modal.open .mbox")].pop(),OWN=".st-w,.jb-dlg,.sf-dlg";
document.addEventListener("keydown",e=>{const t=e.target,a=document.activeElement;if(e.defaultPrevented)return;
  if(e.key==="Tab"){const w=winBox();if(!w||(a&&a!==document.body&&!w.contains(a)))return;
    const L=[...w.querySelectorAll("a[href],button,input,select,textarea,summary,[tabindex='0']")].filter(x=>!x.disabled&&x.getClientRects().length);if(!L.length)return;
    const i=L.indexOf(a);if(e.shiftKey?i<=0:i===L.length-1||!w.contains(a)){e.preventDefault();L[e.shiftKey?L.length-1:0].focus()}return}
  const m=t.closest&&t.closest("#es_pop,.smx .menu,#sxbm");
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){const d=m||$("#es_pop");if(!d)return;const L=[...d.querySelectorAll("button:not(:disabled),[role=menuitem],input[type=checkbox]")];if(!L.length)return;e.preventDefault();const i=L.indexOf(a);L[e.key==="ArrowDown"?(i+1)%L.length:i<=0?L.length-1:i-1].focus();return}
  if(e.key==="Enter"&&!e.repeat&&t.matches){
    if(t.matches("[role=menuitem]:not(button)")){e.preventDefault();return t.click()}
    if(t.id==="smx_fq"){e.preventDefault();const f=$("#smxd .it.fee");if(f&&t.value.trim())f.click();return}
    if(!t.matches("input:not([type=checkbox],[type=radio])"))return;const w=t.closest("#smxd .pn")||(t.closest("#modal")&&t.closest(OWN));if(!w)return;e.preventDefault();
    /* a half typed address is not saved with Enter: pick it from the list, or press Save */
    if(t.id==="stm_q"&&!(STF&&STF.verified&&STF.q===t.value.trim()))return;
    t.dispatchEvent(new Event("change",{bubbles:true}));const b=w.querySelector(".pri");if(b&&!b.disabled)b.click()}});
/* number boxes take digits only: no e, plus or minus (a price that is already below zero keeps its minus), and "$1,200" can be pasted */
const numBox=t=>t&&t.matches&&t.matches("input[type=number]")&&!!t.closest("#smxd,#modal :is(.st-w,.cfd),.smx .kpi");
document.addEventListener("beforeinput",e=>{const t=e.target;if(numBox(t)&&e.data&&/[^\d.]/.test(e.data)&&!(e.data==="-"&&num(t.defaultValue)<0))e.preventDefault()},true);
document.addEventListener("paste",e=>{const t=e.target;if(!numBox(t))return;const v=((e.clipboardData||{getData:()=>""}).getData("text")||"").replace(/[$,\s]|cuft|lbs|mi$/gi,"");e.preventDefault();if(/^\d*\.?\d+$/.test(v))document.execCommand("insertText",false,v)},true);
/* text marked with the mouse from a box to outside the window must not close it: only a press that starts outside does */
let PDOWN=null;document.addEventListener("pointerdown",e=>{PDOWN=e.target},true);
document.addEventListener("click",e=>{if(e.target.id==="modal"&&PDOWN&&PDOWN.id!=="modal"&&e.detail)e.stopPropagation()},true);

/* fees offered for a category on this job's tariff */
function feesFor(cat){const t=tariffOf(XO()),T=SET.tariff||{};
  if(cat==="MovingLabor") return [{name:"Moving Labor - Hourly",type:"Hourly",cat}];
  if(cat==="Transportation") return [{name:"Transportation - By Distance Rate",type:"Flat",cat,s:{amount:0}},{name:"Transportation - By Flat Rate",type:"Flat",cat,s:{amount:0}}];
  if(cat==="Packing") return [{name:"Packing - Hourly",type:"Hourly",cat},{name:"Packing - By Cwt",type:"PackingCwt",cat},{name:"Packing - By Container",type:"Materials",cat}];
  if(cat==="Materials") return [{name:"Materials",type:"Materials",cat}];
  if(cat==="Valuation") return (t&&t.valuations||[]).map(v=>({name:v.name,type:"Valuation",cat,v}));
  if(cat==="BulkyItem") return (t&&t.bulky&&t.bulky.length?t.bulky:(TARIFFS().find(x=>(x.bulky||[]).length)||{bulky:[]}).bulky).map(b=>({name:b.name,type:"FlatFee",cat,s:{amount:b.price}}));
  if(cat==="Storage") return [{name:"Prepaid Storage",type:"Storage",cat},{name:"Warehouse Handling",type:"PackingCwt",cat}];
  if(cat==="Custom") return [{name:"",type:"Custom",cat}];
  let list=((t&&t.fees)||[]).filter(f=>f.cat===cat).map(f=>({...f,s:f.s||{}}));
  if(cat==="AdditionalServices"&&!list.length) list=plist(SET.services).map(a=>({name:a[0],type:"FlatFee",cat,s:{amount:num(a[1])}}));
  /* Stairs, Elevator and Long Walk can always be added, like on Smart Moving's Guaranteed Local tariff:
     if this job's tariff has none, take them from the Guaranteed Local tariff, or from the CRM tariff numbers */
  if(cat==="AdditionalServices"){const G=TARIFFS().find(x=>/guaranteed local/i.test(x.name||""))||{};
    [[/stair/i,{name:"Stairs (per flight)",type:"PerItemCwt",cat,s:{cost:1.9,unit:"PerFlightOfStairs",minimumPrice:33.75}}],
     [/elevator/i,{name:"Elevator",type:"PerItemCwt",cat,s:{cost:num(T.elevator_per_cwt)||3.8,unit:"PerElevator",minimumPrice:num(T.elevator_min)||50}}],
     [/long walk|long carry/i,{name:"Long Walk to Truck (per segment)",type:"PerItemCwt",cat,s:{cost:num(T.walk_per_cwt)||1.9,unit:"PerLongCarrySegment",minimumPrice:num(T.walk_min)||34}}]]
    .forEach(([re,std])=>{if(list.some(f=>re.test(f.name)))return;const g=((G.fees)||[]).find(f=>f.cat===cat&&re.test(f.name));list.push(g?{...g,s:g.s||{}}:std)});
    /* the per item (per cu ft) price can be added on the hourly tariff too: saving it turns a local estimate back to per item */
    if(P&&P.opp&&!isLD(P.opp)&&!(DR&&DR.acc)&&!list.some(isItemPrice)){const L=TARIFFS().find(x=>(x.types||[]).includes("Local"))||G,g=(L.fees||[]).find(f=>f.cat===cat&&f.type==="DistanceRate"&&isItemPrice(f));if(g)list.unshift({...g,s:g.s||{}})}}
  /* the per-cu-ft guaranteed price is a distance-rate fee in Smart Moving: price it from the CRM tariff */
  return list.map(f=>/Guaranteed Price \(per cu ft\)/i.test(f.name)?{...f,type:"Guaranteed"}:f.type==="DistanceRate"?{...f,type:"Flat",s:{amount:/shared/i.test(f.name)?1750:/500|5\/mile/i.test(f.name)?2750:0}}:f);
}
function priceHint(f){const s=f.s||{};
  return f.type==="FlatFee"?money(s.amount):f.type==="FlatFeeTwoFactor"?"$"+fx(s.costFactor,s.costFactor<1?3:2)+" "+(s.costLabel||""):f.type==="PerItemCwt"?"$"+fx(s.cost)+" / cwt":f.type==="PerMile"?"$"+fx(s.costPerMile)+" / mile":f.type==="Guaranteed"?"per cu ft":f.type==="MileageTable"?"by miles":f.type==="Valuation"?"":""}
/* The look is Smart Moving's Add Charge and Edit Charge panel (sm_reference look3:estimate:*_charge, Dec 28 2026). The boxes show the value the
   price uses; nothing is stored until a box is changed, so opening and saving a charge leaves it exactly as it was. */
const MSI={close:"m249-207-42-42 231-231-231-231 42-42 231 231 231-231 42 42-231 231 231 231-42 42-231-231-231 231Z",arrow_back:"m274-450 248 248-42 42-320-320 320-320 42 42-248 248h526v60H274Z",arrow_downward:"M450-800v526L202-522l-42 42 320 320 320-320-42-42-248 248v-526h-60Z",arrow_upward:"M450-160v-526L202-438l-42-42 320-320 320 320-42 42-248-248v526h-60Z",box_add:"M640-674h140-140Zm-460 0h390-22 21-389Zm17-60h565l-36.41-46H233l-36 46Zm183 305 100-50 100 50v-245H380v245Zm232 309H180q-24.75 0-42.37-17.63Q120-155.25 120-180v-529q0-9.88 3-19.06 3-9.18 9-16.94l52-71q8-11 20.94-17.5Q217.88-840 232-840h495q14.12 0 27.06 6.5T775-816l53 71q6 7.76 9 16.94 3 9.18 3 19.06v235q-14-5-29-8.5t-31-5.5v-186H640v224q-23 16-40.5 37T570-367l-90-45-160 80v-342H180v494h389q8 17 18.5 32.09Q598-132.82 612-120Zm120-3v-120H612v-60h120v-120h60v120h120v60H792v120h-60Z",delete:"M261-120q-24.75 0-42.37-17.63Q201-155.25 201-180v-570h-41v-60h188v-30h264v30h188v60h-41v570q0 24-18 42t-42 18H261Zm438-630H261v570h438v-570ZM367-266h60v-399h-60v399Zm166 0h60v-399h-60v399ZM261-750v570-570Z",edit:"M180-180h44l472-471-44-44-472 471v44Zm-60 60v-128l575-574q8-8 19-12.5t23-4.5q11 0 22 4.5t20 12.5l44 44q9 9 13 20t4 22q0 11-4.5 22.5T823-694L248-120H120Zm659-617-41-41 41 41Zm-105 64-22-22 44 44-22-22Z",edit_note:"M160-410v-60h300v60H160Zm0-165v-60h470v60H160Zm0-165v-60h470v60H160Zm360 580v-123l221-220q9-9 20-13t22-4q12 0 23 4.5t20 13.5l37 37q9 9 13 20t4 22q0 11-4.5 22.5T862.09-380L643-160H520Zm300-263-37-37 37 37ZM580-220h38l121-122-18-19-19-18-122 121v38Zm141-141-19-18 37 37-18-19Z",exposure_plus_1:"M250-280v-130H120v-60h130v-130h60v130h130v60H310v130h-60Zm400 80v-467l-99 71-35-53 153-111h51v560h-70Z",grid_on:"M180-120q-24 0-42-18t-18-42v-600q0-24 18-42t42-18h600q24 0 42 18t18 42v600q0 24-18 42t-42 18H180Zm0-60h160v-160H180v160Zm220 0h160v-160H400v160Zm220 0h160v-160H620v160ZM180-400h160v-160H180v160Zm220 0h160v-160H400v160Zm220 0h160v-160H620v160ZM180-620h160v-160H180v160Zm220 0h160v-160H400v160Zm220 0h160v-160H620v160Z",group:"M38-160v-94q0-35 18-63.5t50-42.5q73-32 131.5-46T358-420q62 0 120 14t131 46q32 14 50.5 42.5T678-254v94H38Zm700 0v-94q0-63-32-103.5T622-423q69 8 130 23.5t99 35.5q33 19 52 47t19 63v94H738ZM358-481q-66 0-108-42t-42-108q0-66 42-108t108-42q66 0 108 42t42 108q0 66-42 108t-108 42Zm360-150q0 66-42 108t-108 42q-11 0-24.5-1.5T519-488q24-25 36.5-61.5T568-631q0-45-12.5-79.5T519-774q11-3 24.5-5t24.5-2q66 0 108 42t42 108ZM98-220h520v-34q0-16-9.5-31T585-306q-72-32-121-43t-106-11q-57 0-106.5 11T130-306q-14 6-23 21t-9 31v34Zm260-321q39 0 64.5-25.5T448-631q0-39-25.5-64.5T358-721q-39 0-64.5 25.5T268-631q0 39 25.5 64.5T358-541Zm0 321Zm0-411Z",local_gas_station:"M160-120v-660q0-24 18-42t42-18h269q24 0 42 18t18 42v288h65q20.63 0 35.31 14.69Q664-462.63 664-442v219q0 21.68 15.5 36.34Q695-172 717-172t37.5-14.66Q770-201.32 770-223v-295q-11 6-23 9t-24 3q-39.48 0-66.74-27.26Q629-560.52 629-600q0-31.61 18-56.81Q665-682 695-690l-95-95 36-35 153 153q14 14 22.5 30.5T820-600v377q0 43.26-29.82 73.13-29.81 29.87-73 29.87Q674-120 644-149.87q-30-29.87-30-73.13v-219h-65v322H160Zm60-432h269v-228H220v228Zm503-4q18 0 31-13t13-31q0-18-13-31t-31-13q-18 0-31 13t-13 31q0 18 13 31t31 13ZM220-180h269v-312H220v312Zm269 0H220h269Z",local_shipping:"M224.12-161q-49.12 0-83.62-34.42Q106-229.83 106-279H40v-461q0-24 18-42t42-18h579v167h105l136 181v173h-71q0 49.17-34.38 83.58Q780.24-161 731.12-161t-83.62-34.42Q613-229.83 613-279H342q0 49-34.38 83.5t-83.5 34.5Zm-.12-60q24 0 41-17t17-41q0-24-17-41t-41-17q-24 0-41 17t-17 41q0 24 17 41t41 17ZM100-339h22q17-27 43.04-43t58-16q31.96 0 58.46 16.5T325-339h294v-401H100v401Zm631 118q24 0 41-17t17-41q0-24-17-41t-41-17q-24 0-41 17t-17 41q0 24 17 41t41 17Zm-52-204h186L754-573h-75v148ZM360-529Z",location_on:"M480.09-490q28.91 0 49.41-20.59 20.5-20.59 20.5-49.5t-20.59-49.41q-20.59-20.5-49.5-20.5t-49.41 20.59q-20.5 20.59-20.5 49.5t20.59 49.41q20.59 20.5 49.5 20.5ZM480-159q133-121 196.5-219.5T740-552q0-117.79-75.29-192.9Q589.42-820 480-820t-184.71 75.1Q220-669.79 220-552q0 75 65 173.5T480-159Zm0 79Q319-217 239.5-334.5T160-552q0-150 96.5-239T480-880q127 0 223.5 89T800-552q0 100-79.5 217.5T480-80Zm0-480Z",open_in_full:"M120-120v-300h60v198l558-558H540v-60h300v300h-60v-198L222-180h198v60H120Z",paid:"M451-193h55v-52q61-7 95-37.5t34-81.5q0-51-29-83t-98-61q-58-24-84-43t-26-51q0-31 22.5-49t61.5-18q30 0 52 14t37 42l48-23q-17-35-45-55t-66-24v-51h-55v51q-51 7-80.5 37.5T343-602q0 49 30 78t90 54q67 28 92 50.5t25 55.5q0 32-26.5 51.5T487-293q-39 0-69.5-22T375-375l-51 17q21 46 51.5 72.5T451-247v54Zm29 113q-82 0-155-31.5t-127.5-86Q143-252 111.5-325T80-480q0-83 31.5-156t86-127Q252-817 325-848.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 82-31.5 155T763-197.5q-54 54.5-127 86T480-80Zm0-60q142 0 241-99.5T820-480q0-142-99-241t-241-99q-141 0-240.5 99T140-480q0 141 99.5 240.5T480-140Zm0-340Z",pallet:"M80-80v-80h800v80h-80v-40H520v40h-80v-40H160v40H80Zm150-240q-12.75 0-21.37-8.63Q200-337.25 200-350v-500q0-12.75 8.63-21.38Q217.25-880 230-880h500q12.75 0 21.38 8.62Q760-862.75 760-850v510q0 8.5-5.75 14.25T740-320H230Zm10-40h480v-480H240v480Zm120-300h240v-40H360v40ZM240-360v-480 480Z",schedule:"m627-287 45-45-159-160v-201h-60v225l174 181ZM480-80q-82 0-155-31.5t-127.5-86Q143-252 111.5-325T80-480q0-82 31.5-155t86-127.5Q252-817 325-848.5T480-880q82 0 155 31.5t127.5 86Q817-708 848.5-635T880-480q0 82-31.5 155t-86 127.5Q708-143 635-111.5T480-80Zm0-400Zm0 340q140 0 240-100t100-240q0-140-100-240T480-820q-140 0-240 100T140-480q0 140 100 240t240 100Z",undo:"M259-200v-60h310q70 0 120.5-46.5T740-422q0-69-50.5-115.5T569-584H274l114 114-42 42-186-186 186-186 42 42-114 114h294q95 0 163.5 64T800-422q0 94-68.5 158T568-200H259Z",warehouse:"M140-180h120v-320h440v320h120v-460L480-776 140-640v460Zm-60 60v-560l400-160 400 160v560H640v-320H320v320H80Zm290 0v-60h60v60h-60Zm80-120v-60h60v60h-60Zm80 120v-60h60v60h-60ZM260-500h440-440Z"};
const CHI={MovingLabor:"group",Transportation:"local_shipping",Packing:"grid_on",Materials:"box_add",AdditionalServices:"exposure_plus_1",TripAndTravelFees:"location_on",FuelSurcharges:"local_gas_station",Valuation:"paid",BulkyItem:"open_in_full",Storage:"pallet",StorageInTransitFees:"warehouse",ShuttleFees:"local_shipping",Custom:"edit_note"};
const msi=n=>`<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="${MSI[n]||""}"/></svg>`;
const chcss=document.createElement("style");chcss.textContent=`
#smxd{--cbox:#e6e6e6;--cdis:#f2f2f2;--cb:#c4cad2;--clab:rgba(0,0,0,.87);--cft:#f6f8fa;--cftl:#ccd7e3}:root[data-ui="dark"] #smxd{--cbox:#3a3f49;--cdis:rgba(255,255,255,.06);--cb:#b0b0b0;--clab:rgba(255,255,255,.8);--cft:#2a2f3a;--cftl:#3a4a5a}
#smxd.in .pn{animation:smxdin .25s ease-out}@keyframes smxdin{from{transform:translateX(100%)}}@media(prefers-reduced-motion:reduce){#smxd.in .pn{animation:none}}
#smxd .pn:focus{outline:0}#smxd .cx input:focus{outline:0}#smxd .it:focus-visible{outline-offset:-3px}#smxd .pn.w6{width:min(600px,100vw)!important}#smxd .ph2 span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#smxd .ph2 button svg{fill:currentColor;display:block}
#smxd .it{min-height:100px;box-sizing:border-box;padding:24px;gap:16px;font-size:16px;font-weight:400;line-height:24px;color:var(--text)}#smxd .it .ico{width:50px;height:50px;flex:none;background:#f6f8fa;color:#306eba}:root[data-ui="dark"] #smxd .it .ico{background:#2a2f3a;color:#5096eb}#smxd .it .ico svg{width:18px;height:18px;fill:currentColor}
#smxd .it.fee{min-height:72px}#smxd .it .pr{font-size:14px;color:var(--muted)}#smxd .srch{padding:16px 24px}#smxd .srch input{height:47px;font-size:16px;padding:8px 16px;border-radius:3px;border-color:var(--cb)}
#smxd .cfm{padding:25px;font-size:16px;line-height:24px;color:var(--text)}
#smxd .cr{display:grid;gap:0 15px;align-items:end}#smxd .cr.g2{grid-template-columns:repeat(2,minmax(0,1fr))}#smxd .cr.g3{grid-template-columns:repeat(3,minmax(0,1fr))}#smxd .cr.top{align-items:start}
#smxd .cf{margin-bottom:15px;min-width:0}#smxd .cf label{display:block;font-size:14px;font-weight:600;line-height:20px;letter-spacing:.32px;color:var(--clab);margin:0 0 7px}
#smxd .cx{display:flex;align-items:center;height:47px;box-sizing:border-box;border:1px solid var(--cb);border-radius:3px;background:var(--panel);overflow:hidden}#smxd .cx:focus-within{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
#smxd .cx input,#smxd .cx select{flex:1;min-width:0;width:100%;height:100%;border:0;outline:0;box-shadow:none;background:none;border-radius:0;padding:0 16px;font-size:16px;font-weight:400;color:var(--text);text-align:left;appearance:textfield;-moz-appearance:textfield}#smxd .cx select{appearance:auto;background:var(--panel)}
#smxd .cx input::-webkit-outer-spin-button,#smxd .cx input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}#smxd .cx input::placeholder{color:var(--muted);opacity:1}
#smxd .cx.dis{background:var(--cdis)}#smxd .cx.dis input{color:var(--muted);-webkit-text-fill-color:var(--muted);opacity:1;cursor:default}
#smxd .cx i{flex:none;align-self:stretch;display:flex;align-items:center;justify-content:center;min-width:44px;box-sizing:border-box;padding:0 12px;background:var(--cbox);font-style:normal;font-size:16px;color:var(--muted)}#smxd .cx i svg,#smxd .cx .ck svg{width:20px;height:20px;fill:currentColor}#smxd .cx .ck{flex:none;display:flex;padding-right:12px;color:var(--muted)}
#smxd .cx .rs{flex:none;border:0;background:none;padding:0 10px 0 2px;height:100%;color:var(--link);cursor:pointer;display:flex;align-items:center}#smxd .cx .rs svg{width:20px;height:20px;fill:currentColor}
#smxd .g3 .cx input{padding:0 10px}#smxd .ch-h{font-size:14px;line-height:21px;color:var(--muted);margin:-8px 0 15px}
#smxd .cl2{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:15px}#smxd .cl2 b{font-weight:500}#smxd .cl2.h b{font-size:24px;line-height:36px}#smxd .cl2.h span{font-size:24px;line-height:36px;color:var(--muted)}#smxd .cl2 .mny{white-space:nowrap}
#smxd .cl2.da{font-size:14px;line-height:21px}#smxd .cl2.ctt .mny{font-size:24px;line-height:36px}#smxd .cl2.ctt{align-items:center}
#smxd .cfm .lk{border:0;background:none;padding:0;color:var(--link);font-size:14px;font-weight:400;line-height:21px;cursor:pointer}#smxd .cl2 .lk{margin-left:10px}#smxd .cf .lh{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
#smxd .cfm details{border-top:1px solid var(--line);padding-top:15px}#smxd .cfm summary{color:var(--link);font-size:14px;line-height:21px;cursor:pointer;margin-bottom:15px}#smxd .cfm .lk.rm{color:var(--bad);display:block;margin-top:5px}
#smxd .mt{display:flex;align-items:center;gap:12px;border-bottom:1px solid var(--line);padding:10px 0;font-size:14px}#smxd .mt>span:first-child{flex:1}#smxd .mt button{width:28px;height:28px;border-radius:50%;border:0;background:var(--accent-soft);color:var(--link);font-size:17px;line-height:1;cursor:pointer}#smxd .mt b{display:inline-block;min-width:28px;text-align:center;font-weight:500}
#smxd .ftr{height:79px;box-sizing:border-box;padding:16px 25px;background:var(--cft);border-top:1px solid var(--cftl);justify-content:center;padding-bottom:max(16px,env(safe-area-inset-bottom))}#smxd .ftr .btn{height:45px;padding:0 10.4px;border-width:1.5px;letter-spacing:0;font-size:16px;font-weight:500;line-height:24px;border-radius:3px}#smxd .ftr .btn.link{background:none;border-color:transparent;color:var(--link)}
@media(max-width:800px){#smxd .cfm{padding:20px 16px}}@media(max-width:480px){#smxd .cr.g3{grid-template-columns:minmax(0,1fr)}}
.smx .mn .menu{width:192px;padding:0;border-radius:4.8px;background:var(--panel)}.smx .mn .menu div{display:flex;align-items:center;gap:8px;height:42px;box-sizing:border-box;padding:9px 10px;font-size:14px;font-weight:400;line-height:21px;color:var(--link)}@media(min-width:801px){.smx .chg div:has(>table.ch):has(.mn .menu){overflow:visible!important}}@media(max-width:800px){.smx .chg div:has(>table.ch):has(.mn .menu){padding-bottom:150px}}.smx .mn .menu svg{width:18px;height:18px;fill:currentColor;flex:none}
`;document.head.appendChild(chcss);
const CATSM={TripAndTravel:"TripAndTravelFees",FuelSurcharge:"FuelSurcharges",StorageInTransit:"StorageInTransitFees",ShuttleFee:"ShuttleFees"},catK=k=>CATSM[k]||k;
/* the facts a charge is priced from: on a booked job the ones it was rated with, the same as in calcEstimate */
function drCtx(){if(DR&&DR.acc)return DR.acc.ctx;const c=ctxOf(EST,P.opp,CALC),r=EST.rated;if(!isBookedOpp(P.opp)||!r||typeof r!=="object"||!rateDiff(r,c))return c;
  const w=Math.round(num(r.vol)*num((SET.tariff||{}).lb_per_cuft||7));return {...c,...r,weight:w,cwt:w/100}}
const nt=(v,d=2)=>{const n=num(v);return String(+n.toFixed(d))},mny=v=>{const n=num(v);return Math.abs(n*100-Math.round(n*100))<1e-6?n.toFixed(2):String(+n.toFixed(4))};
const fnum=t=>num(String(t||"").replace(/,/g,""));
const hmT=m=>{m=Math.max(0,Math.round(num(m)));const h=Math.floor(m/60),x=m%60;return h&&x?`${h}h ${x}m`:h?h+"h":x?x+"m":"0h"};
/* "7h 15m", "7:15", "45m" or "7.25" (hours) in minutes; null = empty or not a time */
function toMin(t){t=String(t||"").trim().toLowerCase();if(!t)return null;let m=t.match(/^(\d+):(\d{1,2})$/);if(m)return +m[1]*60+ +m[2];m=t.match(/^(?:(\d+(?:\.\d+)?)\s*h[a-z]*)?\s*(?:(\d+)\s*m[a-z]*)?$/);if(m&&(m[1]||m[2]))return Math.round(num(m[1])*60+num(m[2]));return /^\d+(\.\d+)?$/.test(t)?Math.round(num(t)*60):null}

/* A charge copied from Smart Moving (type Fixed) keeps its price and its rate as text. The text is read into the same boxes Smart Moving shows,
   and a changed box writes the number back in the text and prices it again. A subtotal that is not the text's own result counts as overridden. */
const FXK=[
 ["dist",/^([\d.,]+)( cuft(?: minimum)? @ \$)([\d.,]+)( \/ (?:[\d.,]+ )?cuft.*)$/,(v,p)=>v[0]*v[1]/(fnum((p[3].match(/[\d.,]+/)||["1"])[0])||1)],
 ["fuel",/^([\d.,]+)( Trucks? x )([\d.,]+)( miles @ \$)([\d.,]+)( per mile \(\$)([\d.,]+)( minimum\).*)$/,v=>v[0]===1?Math.max(v[3],v[1]*v[2]):null],
 ["mile",/^([\d.,]+)( miles @ \$)([\d.,]+)( per mile \(\$)([\d.,]+)( min(?:imum)?\).*)$/,v=>Math.max(v[2],v[0]*v[1])],
 ["mile",/^([\d.,]+)( miles @ \$)([\d.,]+)( per mile)$/,v=>v[0]*v[1]],
 ["form",/^([\d.,]+)( Upstairs cu ft @ \$)([\d.,]+)(.*)$/,v=>v[0]*v[1]],
 ["qty",/^([\d.,]+)( @ \$)([\d.,]+)()$/,v=>v[0]*v[1]]];
function fxRead(q){const d=String((q||{}).detail||""),price=num((q||{}).price);
  for(const [k,re,f] of FXK){const m=d.match(re);if(!m)continue;const p=m.slice(1),v=p.filter((_,i)=>i%2===0).map(fnum),c=f(v,p);if(c==null)return null;return {k,p,v,calc:r2(c),f}}
  let m=d.match(/^(?:(\d+)h)?\s?(?:(\d+)m)? @ (?:\$([\d.,]+)|--)\/hr \((\d+) trucks?, (\d+) crew\)$/);
  if(m)return {k:"hour",v:[num(m[1])*60+num(m[2]),fnum(m[3]),num(m[4]),num(m[5])],calc:r2((num(m[1])*60+num(m[2]))/60*fnum(m[3]))};
  m=d.match(/^([\d.,]+) (elevator|flight|long carry segment)s?( of stairs)? @ \$([\d.,]+)( per cwt[^(]*?)\s*(?:\(min: \$([\d.,]+)\))?$/);
  if(m){const T=SET.tariff||{},u=m[2],n=fnum(m[1]),r=fnum(m[4]),mn=m[6]?fnum(m[6]):u==="elevator"?num(T.elevator_min):u==="flight"?0:num(T.walk_min),each=n*r,live=drCtx().cwt;
    const cwt=each>0?(price>mn+0.005?price/each:Math.min(live,mn/each)):live;return {k:"cwt",u,v:[n,r,cwt],mn,tail:m[5],calc:price}}
  return d===""?{k:"flat",v:[],calc:price}:null}
function fxWrite(ch,i,val){const q=ch.q,x=fxRead(q);if(!x)return;x.v[i]=val;
  if(x.k==="hour"){q.detail=`${hmT(x.v[0])} @ $${mny(x.v[1])}/hr (${x.v[2]} truck${x.v[2]===1?"":"s"}, ${x.v[3]} crew)`;if(!DR.ovr)q.price=r2(x.v[0]/60*x.v[1]);return}
  if(x.k==="cwt"){const [n,r,c]=x.v,p=n*r*c,s=n===1?"":"s",u=x.u==="flight"?`flight${s} of stairs`:x.u+s;q.price=n>0?r2(Math.max(x.mn,p)):0;q.detail=`${nt(n)} ${u} @ $${mny(r)}${x.tail}`+(x.mn>p&&n>0?` (min: $${fx(x.mn)})`:"");return}
  x.p[i*2]=i===0||(x.k==="fuel"&&i===1)?nt(val):mny(val);q.detail=x.p.join("");if(!DR.ovr)q.price=r2(x.f(x.v,x.p))}

/* one box. o: pre / suf = gray box left / right, on = the value was typed over the automatic one (arrow puts it back), dis = shown only */
function box(id,label,attr,val,o={}){const lab=`<label for="cf_${id}">${label}${o.opt?"":" *"}</label>`;
  return `<div class="cf" data-f="${id}">${o.link?`<div class="lh">${lab}${o.link}</div>`:lab}<div class="cx${o.dis?" dis":""}">${o.pre?`<i>${o.pre}</i>`:""}<input id="cf_${id}" ${o.text?'type="text"':'type="number" step="any" min="0" inputmode="decimal"'} ${attr} value="${esc(val??"")}" placeholder="${esc(o.ph||"")}" autocomplete="off" ${o.dis?`disabled title="${esc(o.title||"")}"`:""}>${o.on?`<button type="button" class="rs" data-act="smxrst" data-k="${o.on}" title="Back to the automatic value" aria-label="Back to the automatic value">${msi("undo")}</button>`:""}${o.clock?`<span class="ck">${msi("schedule")}</span>`:""}${o.suf?`<i>${o.suf}</i>`:""}</div></div>`}
const g2=(...a)=>`<div class="cr g2">${a.join("")}</div>`,g3=(...a)=>`<div class="cr g3">${a.join("")}</div>`,TRK=msi("local_shipping"),CRW=msi("group");
/* the parts of an hourly charge's time, in minutes. Only the total (q.hours) prices the charge; labor is the total less the drive and the access time */
function hourTimes(ch,c){const q=ch.q||{},T=SET.tariff||{},tot=Math.round((N(q.hours)??Math.max(c.hours||0,num(T.min_hours)||3))*60),men=N(q.crew)??c.men,ex=((P.opp.extra||{}).stops)||{},mid=Array.isArray(ex.mid)?ex.mid:[];let t=q.hours!=null&&q.hours!==""?q.tm:null;
  if(!t){const base=c.vol/(num(T.cuft_per_man_hour)*Math.max(1,men)||1)*60,part=[["hc_stairs",x=>num(x.flights)>0],["hc_elevator",x=>!!x.elevator],["hc_walk",x=>num(x.walk)>0]],at=[[ex.origin||{}],mid,[ex.dest||{}]],r=[0,0,0];
    if(num(T.cuft_per_man_hour)>0)part.forEach(([k,has])=>{const n=at.map(a=>a.filter(has).length),all=n[0]+n[1]+n[2];if(all)n.forEach((x,i)=>r[i]+=base*num(T[k])/100*x/all)});
    t={d:Math.round(num(CALC.drive)),o:Math.round(r[0]),s:Math.round(r[1]),e:Math.round(r[2])}}
  const rest=num(t.d)+num(t.o)+num(t.s)+num(t.e);if(rest>tot)t={d:0,o:0,s:0,e:0};
  return {tot,d:num(t.d),o:num(t.o),s:num(t.s),e:num(t.e),l:tot-(rest>tot?0:rest)}}
const PUNIT={PerFlightOfStairs:["Flights of Stairs","Flight"],PerElevator:["Elevators","Elevator"],PerLongCarrySegment:["Long Carry Segments","Segment"],PerAdditionalStop:["Additional Stops","Stop"]};
const isSet=v=>v!=null&&v!=="";
/* the boxes of a charge, in Smart Moving's order. more = what only this CRM has, behind "More options" */
function formFor(ch){const c=drCtx(),q=ch.q||{},s=ch.s||{},t=ch.type,cat=catK(ch.cat),X=t==="Fixed"?fxRead(q):null;let h="",more="",nameOn=t==="Custom"||cat==="Custom"||cat==="FuelSurcharges"||(t==="Fixed"&&!X)||!ch.name;
  const Q=(id,label,k,auto,o={})=>box(id,label,`data-inp="smxq" data-k="${k}"${o.x?` data-x="${o.x}"`:""}`,isSet(q[k])?(o.x?nt(num(q[k])*o.x):o.m?mny(q[k]):q[k]):(o.m?mny(auto):nt(o.x?num(auto)*o.x:auto)),{...o,pre:o.m?"$":o.pre,on:o.rs!==0&&isSet(q[k])&&auto!=null?k:""});
  const F=(id,label,i,val,o={})=>box(id,label,`data-inp="smxfx" data-i="${i}"${o.x?` data-x="${o.x}"`:""}`,o.m?mny(val):nt(o.x?num(val)*o.x:val),{...o,pre:o.m?"$":o.pre});
  const ONE="This CRM's price does not use this number",dis=(id,label,v,o={})=>box(id,label,"",v,{...o,dis:1,title:o.title||ONE});
  const nm=on=>box("name","Name",'data-inp="smxname" maxlength="200"',ch.name,on?{text:1}:{text:1,dis:1,title:"Rename it under More options"});
  const line=(a,b)=>`<div class="cl2"><span>${a}</span><span>${b}</span></div>`,desc=()=>box("note","Description",'data-inp="smxnote"',q.note,{text:1,opt:1}),help=x=>`<div class="ch-h">${x}</div>`;
  const dst=()=>dis("dist","Distance",nt(c.od),{suf:"mi",title:"The miles between the stops. They do not change this price"});
  const miles=(a,b,c2,d)=>(cat==="FuelSurcharges"?desc()+dis("trk","Number of Trucks","1",{pre:TRK,title:"The price counts one truck"}):"")+a+help(cat==="FuelSurcharges"?"Includes office to origin":"Mileage is round-trip.")+g3(b,c2,d);
  const hours=(top,T)=>top+`<div class="cl2 h cf" data-f="hest"><b>Estimated Time</b><span>${hmT(T.l+T.d)}</span></div>`+g2(T.box("l","Labor Time"),T.box("d","Double Drive Time"))+`<div class="cl2 h cf" data-f="hhc"><b>Handicap Time</b><span>${hmT(T.o+T.s+T.e)}</span></div>`+g3(T.box("o","Origin"),T.box("s","Stops"),T.box("e","Destination"))+`<div class="cl2 cf" data-f="htot"><b>Total Time</b><span>${hmT(T.tot)}</span></div>`+T.min+`<div class="cl2 h cf" data-f="hbil"><b>Billable Time</b><span>${hmT(Math.max(T.tot,T.mn))}</span></div>`;
  if(X){const v=X.v,k=X.k;
    if(k==="dist"){const per=(X.p[3].match(/[\d.,]+/)||["1"])[0];h=line("Distance Rate","Per Cubic Foot")+nm(nameOn)+F("vol","Volume",0,v[0],{suf:"cuft"})+dst()+F("rate",`Cost per ${per} cuft`,1,v[1],{m:1})}
    else if(k==="fuel")h=nm(nameOn)+miles(F("mi","Mileage",1,v[1],{suf:"mi"}),F("per","Cost per Mile",2,v[2],{m:1}),F("min","Min Cost",3,v[3],{m:1}),dis("inc","Included Miles","0",{suf:"mi"}));
    else if(k==="mile")h=nm(nameOn)+miles(F("mi","Mileage",0,v[0],{suf:"mi"}),F("per","Cost per Mile",1,v[1],{m:1}),v.length>2?F("min","Min Cost",2,v[2],{m:1}):dis("min","Min Cost","0.00",{pre:"$"}),dis("inc","Included Miles","0",{suf:"mi"}));
    else if(k==="form")h=nm(nameOn)+g3(F("per","Price per upstairs cu ft",1,v[1],{m:1}),F("mult","Upstairs cu ft",0,v[0]),dis("qty","Quantity","1"));
    else if(k==="qty")h=nm(nameOn)+g2(F("amt","Amount",1,v[1],{m:1}),F("qty","Quantity",0,v[0]));
    else if(k==="cwt"){const u=X.u==="flight"?PUNIT.PerFlightOfStairs:X.u==="elevator"?PUNIT.PerElevator:PUNIT.PerLongCarrySegment;h=nm(nameOn)+F("units",u[0],0,v[0])+F("cwt","Weight",2,Math.round(v[2]*100)/100,{suf:"lbs",x:100})+F("cost","Per Cwt Per "+u[1],1,v[1],{m:1})}
    else if(k==="hour")h=hours(g3(F("trk","Number of Trucks",2,v[2],{pre:TRK}),F("crew","Number of Crew",3,v[3],{pre:CRW}),F("rate","Hourly Rate",1,v[1],{m:1})),{tot:v[0],l:v[0],d:0,o:0,s:0,e:0,mn:0,box:(p,l)=>p==="l"?box("t_l",l,'data-inp="smxfx" data-i="0" data-t="1"',hmT(v[0]),{text:1,clock:1}):box("t_"+p,l,"","0h",{text:1,clock:1,dis:1,title:"Smart Moving's copy has the total time only. Change it under Labor Time"}),min:""});
    else h=nm(nameOn)+g2(Q("amt","Amount","price",null,{m:1}),dis("qty","Quantity","1"));
    if(k!=="flat")more+=box("det","Rate (shown on the estimate)",'data-inp="smxdetail"',q.detail,{text:1,opt:1})}
  else if(t==="Fixed")h=nm(1)+box("det","Rate (shown on the estimate)",'data-inp="smxdetail"',q.detail,{text:1,opt:1})+Q("amt","Amount","price",null,{m:1});
  else if(t==="Guaranteed"){h=line("Distance Rate","Per Cubic Foot")+nm(nameOn)+Q("vol","Volume","vol",c.vol,{suf:"cuft"})+dst()+Q("rate","Cost per 1 cuft","rate",c.rate??1.25,{m:1});more+=Q("min","Minimum cu ft","min",c.min_cuft,{suf:"cuft"})}
  else if(t==="FlatFee")h=nm(nameOn)+g2(Q("amt","Amount","price",num(s.amount),{m:1}),Q("qty","Quantity","qty",1,{rs:0}));
  else if(t==="FlatFeeTwoFactor"){const up=/upstairs/i.test(ch.name);h=nm(nameOn)+(cat==="FuelSurcharges"?desc():"")+g3(Q("cost",up?"Price per upstairs cu ft":esc(s.costLabel||"Price"),"cost",num(s.costFactor),{m:1}),Q("mult",up?"Upstairs cu ft":esc(s.multiplierLabel||"Units"),"mult",up?(c.up||c.upDefault):num(s.multiplierFactor)),dis("qty","Quantity","1"))}
  else if(t==="PerItemCwt"){const u=PUNIT[s.unit]||["Quantity","Item"],auto=s.unit==="PerFlightOfStairs"?c.flights:s.unit==="PerElevator"?c.elev:s.unit==="PerLongCarrySegment"?c.walks:s.unit==="PerAdditionalStop"?num(c.xstops):1;
    h=nm(nameOn)+Q("units",u[0],"units",auto||(ch.manual?1:0))+Q("cwt","Weight","cwt",c.cwt,{suf:"lbs",x:100})+Q("cost","Per Cwt Per "+u[1],"cost",num(s.cost),{m:1});more+=Q("min","Min Cost","min",num(s.minimumPrice),{m:1})}
  else if(t==="PerItem"){const u=PUNIT[s.unit]||["Quantity"];h=nm(nameOn)+g3(Q("units",u[0],"units",s.unit==="PerAdditionalStop"?num(c.xstops)||1:1),Q("cost","Amount","cost",num(s.cost),{m:1}),Q("min","Min Cost","min",num(s.minimumPrice),{m:1}))}
  else if(t==="PerMile")h=nm(nameOn)+miles(Q("mi","Mileage","miles",milesOf(ch,c,/origin|destination|truck fee 500/i),{suf:"mi"}),Q("per","Cost per Mile","cost",num(s.costPerMile),{m:1}),Q("min","Min Cost","min",num(s.minimumCost),{m:1}),box("inc","Included Miles",'data-inp="smxinc"',nt(s.includedMiles),{suf:"mi"}));
  else if(t==="MileageTable")h=nm(nameOn)+Q("mi","Mileage","miles",milesOf(ch,c,/truck fee/i),{suf:"mi"})+help((s.distanceRangeStartValues||[]).map(r=>`from ${esc(r.rangeStart)} mi: $${esc(r.value)}`).join(" · "));
  else if(t==="Hourly"&&DR.acc)h=(nameOn?nm(1):"")+g2(Q("trk","Number of Trucks","trucks",c.trucks,{pre:TRK}),Q("crew","Number of Crew","crew",c.men,{pre:CRW}))+box("t_l","Billable Time",'data-inp="smxtm" data-k="bill"',hmT(num(N(q.hours)??hrAuto(c))*60),{text:1,clock:1,on:isSet(q.hours)&&Math.abs(num(q.hours)-hrAuto(c))>0.004?"hours":""})+Q("rate","Hourly Rate","rate",hrRate(c,N(q.crew)??c.men,N(q.trucks)??c.trucks),{m:1});
  else if(t==="Hourly"){const T=hourTimes(ch,c),mn=Math.round((N(q.minh)??0)*60);h=hours(g3(Q("trk","Number of Trucks","trucks",c.trucks,{pre:TRK}),Q("crew","Number of Crew","crew",c.men,{pre:CRW}),Q("rate","Hourly Rate","rate",hourlyFor(N(q.crew)??c.men),{m:1})),
    {...T,mn,box:(p,l)=>box("t_"+p,l,`data-inp="smxtm" data-k="${p}"`,hmT(T[p]),{text:1,clock:1,on:p==="l"&&isSet(q.hours)?"hours":""}),min:box("t_min","Minimum Time",'data-inp="smxtm" data-k="minh"',hmT(mn),{text:1,clock:1})})}
  else if(t==="Flat"||t==="DistanceRate")h=nm(nameOn)+g2(Q("amt","Amount","price",num(s.amount)||null,{m:1}),dis("qty","Quantity","1"));
  else if(t==="PackingCwt")h=nm(nameOn)+Q("cwt","Weight","cwt",c.cwt,{suf:"lbs",x:100})+Q("rate","Per Cwt","rate",null,{m:1});
  else if(t==="Materials"){const mats=matList();h=mats.length?"":help("No materials on this tariff.");h+=mats.map((m,i)=>{const it=(q.items||[]).find(x=>x.name===m.name),b=(d,l)=>`<button type="button" data-act="smxmat" data-n="${esc(m.name)}" data-p="${esc(m.price)}" data-d="${d}" aria-label="${l}">${d>0?"+":"−"}</button>`;return `<div class="cf mt" data-f="m${i}" style="margin:0"><span>${esc(m.name)} <span class="mut sml">${esc(m.desc||"")}</span></span><span class="mut">${money(m.price)}</span><span>${b(-1,"One less")}<b>${it?esc(it.n):0}</b>${b(1,"One more")}</span></div>`}).join("")+`<div style="height:20px"></div>`}
  else if(t==="Valuation"){const o=ch.vopts||[];h=nm(nameOn)+(o.length?`<div class="cf" data-f="val"><label for="cf_val">Declared Value *</label><div class="cx"><select id="cf_val" data-inp="smxval">${o.map((v,i)=>`<option value="${i}" ${num(q.declared)===num(v.declaredValue)?"selected":""}>$${num(v.declaredValue).toLocaleString()} · $${esc(v.value)} · $${esc(v.deductible)} deductible</option>`).join("")}</select></div></div>`:"")+Q("amt","Amount","price",null,{m:1})}
  else if(t==="Storage")h=nm(nameOn)+g2(Q("amt","Amount per Month","price",null,{m:1}),Q("mon","Months","months",1,{rs:0}));
  else h=nm(nameOn)+g2(Q("amt","Amount","price",null,{m:1}),Q("qty","Quantity","qty",1,{rs:0}));
  if(!h.includes('data-inp="smxname"')||!nameOn)more=box("ren","Charge name",'data-inp="smxname" maxlength="200"',ch.name,{text:1})+more;
  return {h:h.replace(/(id="cf_name"[^>]*?) data-inp="smxname"([^>]*disabled)/,"$1$2"),more}}
function matList(){const t=tariffOf(XO());let m=(t&&t.materials)||[];if(!m.length){const any=TARIFFS().find(x=>(x.materials||[]).length);m=any?any.materials:[]}return m}

/* Override: Smart Moving lets the subtotal be typed. It is kept in the numbers the charge already has (its rate, or its price), so every page and the
   customer's inventory page price it the same way. null = this kind has no Override (its amount is typed in a box) */
function ovrOf(ch){const q=ch.q||{},c=drCtx(),t=ch.type,s=ch.s||{};
  if(t==="Fixed"){const x=fxRead(q);return x&&x.k!=="flat"?{hid:["cwt","form","qty"].includes(x.k),on:!!DR.ovr,set:v=>{q.price=v;if(x.k!=="cwt")DR.ovr=1},off:()=>{DR.ovr=0;q.price=fxRead(q).calc}}:null}
  if(t==="MileageTable")return {on:isSet(q.price),set:v=>{q.price=v},off:()=>{q.price=null}};
  const w={Guaranteed:["rate",Math.max(N(q.vol)??c.vol,N(q.min)??c.min_cuft)],Hourly:["rate",Math.max(N(q.hours)??hrAuto(c),N(q.minh)??0)],
    PerMile:["cost",Math.max(0,(N(q.miles)??milesOf(ch,c,/origin|destination|truck fee 500/i))-num(s.includedMiles)),num(s.minimumCost)]}[t];
  if(!w)return null;const [k,n,m0]=w;if(!(n>0)&&m0==null)return null;
  return {on:!!DR.ovr,set:v=>{const x=num(v);if(m0!=null){if(!(n>0)||x<(N(q.min)??m0))q.min=x;if(!(n>0))return}q[k]=x/n},off:()=>{DR.ovr=0;q[k]=null;if(m0!=null)q.min=null}}}
const minNote=ch=>{const c=drCtx(),q=ch.q||{},s=ch.s||{};if(ch.type==="Guaranteed"){const m=N(q.min)??c.min_cuft;if(m&&(N(q.vol)??c.vol)<m)return `Priced at the ${nt(m)} cuft minimum.`}
  if(ch.type==="PerItemCwt"){const m=N(q.min)??num(s.minimumPrice),r=priceCharge(ch,c);if(m>0&&r.sub===r2(m))return `The ${money(m)} minimum applies.`}return ""};
/* Subtotal, Discount, Discount Amount and Total under the boxes */
function sumHtml(ch){const r=priceCharge(ch,drCtx()),o=ovrOf(ch),amt=DR.dm==="amt",ov=o&&(o.on||DR.ovt),n=minNote(ch);
  return (ov?box("sub","Subtotal",'data-inp="smxsub"',DR.ovt??mny(r.sub),{pre:"$",on:"sub"}):`<div class="cl2 cf" data-f="sub"><span><b>Subtotal</b>${o&&!o.hid?`<button type="button" class="lk" data-act="smxovr">Override</button>`:""}</span><span class="mny">${money(r.sub)}</span></div>`)+
   `<div class="cf" data-f="mnote" style="margin:0">${n?`<div class="ch-h">${n}</div>`:""}</div>`+
   box("disc","Discount",`data-inp="smxdisc" data-k="${amt?"disc_amt":"disc"}"${amt?"":' max="100"'}`,num(ch[amt?"disc_amt":"disc"])?ch[amt?"disc_amt":"disc"]:"",{opt:1,ph:amt?"Discount amount":"Discount percent",pre:amt?"$":"",suf:amt?"":"%",link:`<button type="button" class="lk" data-act="smxdmode">Change to ${amt?"Percent":"Amount"}</button>`})+
   `<div class="cl2 da cf" data-f="da"><b>Discount Amount</b><span class="mny">${r.disc?"-"+money(r.disc):"--"}</span></div><div class="cl2 ctt cf" data-f="tt"><b>Total</b><span class="mny">${money(r2(r.sub-r.disc))}</span></div>`}
const chBody=()=>{const f=formFor(DR.ch);return `<div class="cfm">${f.h}${sumHtml(DR.ch)}${f.more||DR.mode==="edit"?`<details ${DR.more?"open":""}><summary>More options</summary>${f.more}${(ovrOf(DR.ch)||{}).hid&&DR.ovt==null&&!DR.ovr?`<button type="button" class="lk" data-act="smxovr" style="display:block;margin-bottom:12px">Override the subtotal</button>`:""}${DR.mode==="edit"?`<button type="button" class="lk rm" data-act="smxdrdel">Remove Charge</button>`:""}</details>`:""}</div>`};
function chTitle(ch){const t=ch.type,add=DR.mode!=="edit";if(t==="Hourly"||(t==="Fixed"&&catK(ch.cat)==="MovingLabor"&&(fxRead(ch.q)||{}).k==="hour"))return (add?"Add ":"Edit ")+(ch.name||"Moving Labor - Hourly");return (add?"Add ":"Edit ")+catName(catK(ch.cat))}
function drawDrawer(){
  const d=$("#smxd");if(!d||!DR)return;let title="Add Charge",body="",foot="";
  if(DR.mode==="cats"){
    body=CATS.map(c=>`<div class="it" role="button" tabindex="0" data-act="smxcat" data-c="${c[0]}"><span class="ico">${msi(CHI[c[0]])}</span><span>${c[1]}</span></div>`).join("");
  }else if(DR.mode==="fees"){
    const list=feesFor(DR.cat),q=(DR.q||"").toLowerCase();title="Add "+catName(DR.cat);
    const shown=list.map((f,i)=>({f,i})).filter(x=>!q||x.f.name.toLowerCase().includes(q));
    body=(list.length>8?`<div class="srch"><input type="search" id="smx_fq" placeholder="Search charges…" value="${esc(DR.q||"")}" data-inp="smxfq"></div>`:"")+
     (shown.map(x=>`<div class="it fee" role="button" tabindex="0" data-act="smxfee" data-i="${x.i}"><span>${esc(x.f.name)}</span><span class="pr">${esc(priceHint(x.f))}</span></div>`).join("")||`<p class="mut" style="padding:16px 24px">This tariff (${esc((tariffOf(XO())||{}).name||"")}) has no ${esc(catName(DR.cat).toLowerCase())} charges. Use Custom Charge instead.</p>`);
  }else{
    const ch=DR.ch;if(DR.dm==null){DR.dm=num(ch.disc_amt)?"amt":"pct";if(ch.type==="Fixed"){const x=fxRead(ch.q);DR.ovr=x&&Math.abs(x.calc-num((ch.q||{}).price))>0.011?1:0}}
    title=chTitle(ch);body=chBody();
    foot=DR.acc&&DR.acc.lock?`<button class="btn link" data-act="smxclose">Close</button>`:`<button class="btn link" data-act="smxclose">Cancel</button><button class="btn pri" data-act="smxsave">${DR.mode==="edit"?"Save Changes":"+ Add New"}</button>`;
  }
  const wide=(DR.mode==="edit"||DR.mode==="form")&&body.includes('data-f="hest"');
  d.innerHTML=`<div class="sh" data-act="smxclose"></div><div class="pn${wide?" w6":""}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="ph2">${DR.mode==="fees"||DR.mode==="form"?`<button data-act="smxback" aria-label="Back">${msi("arrow_back")}</button>`:""}<span style="flex:1">${esc(title)}</span><button data-act="smxclose" aria-label="Close">${msi("close")}</button></div><div class="bd">${body}</div>${foot?`<div class="ftr">${foot}</div>`:""}</div>`;
  if(DR.acc&&DR.acc.lock)d.querySelectorAll(".cfm :is(input,select,button)").forEach(x=>x.disabled=true);
  const det=$("#smxd details");if(det)det.addEventListener("toggle",()=>{if(DR)DR.more=det.open});
  const f=DR.mode==="form"?$("#smxd .cfm input:not([disabled])"):$("#smx_fq");if(f&&DR.mode!=="edit")setTimeout(()=>f.focus(),30);else{const w=$("#smxd .pn");w.tabIndex=-1;setTimeout(()=>{if(DR&&!w.contains(document.activeElement))w.focus({preventScroll:true})},30)}
}
Object.assign(ACT,{
 smxcat:el=>{const cat=el.dataset.c,list=feesFor(cat),acc=DR&&DR.acc;if(cat==="Custom"||list.length===1){DR={mode:"form",cat,ch:newCharge(list[0]||{name:"",type:"Custom",cat}),acc};drawDrawer();return}DR={mode:"fees",cat,acc};drawDrawer()},
 smxfee:el=>{const f=feesFor(DR.cat)[+el.dataset.i];DR={mode:"form",cat:DR.cat,ch:newCharge(f),acc:DR.acc};drawDrawer()},
 smxback:()=>{if(DR.mode==="form"&&DR.cat&&feesFor(DR.cat).length>1){DR={mode:"fees",cat:DR.cat,acc:DR.acc}}else DR={mode:"cats",acc:DR.acc};drawDrawer()},
 smxsave:()=>{if(!DR||!DR.ch)return;const ch=DR.ch,wasEdit=DR.mode==="edit";if(!String(ch.name||"").trim()){const i=$('#smxd [data-inp="smxname"]:not(:disabled)');if(i){const d=i.closest("details");if(d)d.open=true;i.focus()}return toast("Give the charge a name",true)}
   if(DR.ovt!=null&&!String(DR.ovt).trim()){const i=$("#cf_sub");if(i)i.focus();return toast("Type the subtotal",true)}
   if(!wasEdit&&ch.type==="Materials"&&!(ch.q.items||[]).some(x=>num(x.n)>0))return toast("Pick at least one material",true);if(DR.acc)return DR.acc.save(ch,priceCharge(ch,drCtx()),wasEdit);ensureCharges();
   if(DR.mode==="edit"){EST.charges[DR.idx]=ch}else{ch.job=JOB;swapPrice(ch);EST.charges.push(ch)}closeDrawer();save();toast(wasEdit?"Charge saved":"Charge added")},
 smxdrdel:()=>{if(!DR)return;if(DR.acc)return DR.acc.remove();ensureCharges();EST.charges.splice(DR.idx,1);closeDrawer();save();toast("Charge removed")},
 smxmat:el=>{const ch=DR.ch;ch.q.items=ch.q.items||[];const it=ch.q.items.find(x=>x.name===el.dataset.n);const d=+el.dataset.d;
   if(it){it.n=Math.max(0,num(it.n)+d)}else if(d>0)ch.q.items.push({name:el.dataset.n,p:num(el.dataset.p),n:1});updSum()},
 smxrst:el=>{const ch=DR.ch,k=el.dataset.k;if(k==="sub"){const o=ovrOf(ch);DR.ovt=null;if(o)o.off()}else{ch.q[k]=null;if(k==="hours")delete ch.q.tm;DR.ovt=null;DR.ovr=0}updSum(true)},
 smxovr:()=>{DR.ovt=mny(priceCharge(DR.ch,drCtx()).sub);updSum(true);const i=$("#cf_sub");if(i){i.focus();i.select()}},
 smxdmode:()=>{const ch=DR.ch,r=priceCharge(ch,drCtx());if(DR.dm==="amt"){DR.dm="pct";if(num(ch.disc_amt)){ch.disc=r.sub>0?+(r.disc/r.sub*100).toFixed(4):null;ch.disc_amt=null}}else{DR.dm="amt";if(isSet(ch.disc)){ch.disc_amt=r.disc;ch.disc=null}}updSum(true);const i=$("#cf_disc");if(i)i.focus()}
});
/* for accharges.js: the same panel, fees and prices for the final charges of a job in Accounting */
window.crmChargeKit={price:priceCharge,open:openDrawer,close:()=>closeDrawer(),read:fxRead,catK,
  ctx:(est,opp,calc)=>{const c=ctxOf(est,opp,calc),r=est.rated;if(!isBookedOpp(opp)||!r||typeof r!=="object"||!rateDiff(r,c))return c;const w=Math.round(num(r.vol)*num((SET.tariff||{}).lb_per_cuft||7));return {...c,...r,weight:w,cwt:w/100}}};
const valPrice=name=>{const k=t=>String(t||"").toLowerCase().replace(/[^a-z0-9]/g,""),a=plist(SET.valuation).find(x=>k(x[0])===k(name));return a?{price:num(a[1]),note:a[2]||""}:null};
function newCharge(f){const ch={id:uid(),cat:f.cat,name:f.name||"",type:f.type,s:JSON.parse(JSON.stringify(f.s||{})),q:{},manual:1};
  /* the price is the one the customer reads in the documents (Settings, valuation), flat: Daniel, Dec 27 2026. Smart Moving's table by declared value is used only for a name that is not in that list */
  const vp=f.type==="Valuation"&&f.v&&valPrice(f.v.name);
  if(vp){ch.vopts=[];ch.q.price=vp.price;ch.q.note=f.v.method==="Released"?"Released value, 60 cents per pound per article":vp.note}
  else if(f.type==="Valuation"&&f.v){ch.q.note=f.v.method==="Released"?"Released value, 60 cents per pound per article":"";ch.vopts=f.v.flat||[];if(ch.vopts.length){ch.q.declared=ch.vopts[0].declaredValue;ch.q.price=ch.vopts[0].value;ch.q.ded=ch.vopts[0].deductible}else ch.q.price=0}
  if(f.type==="Materials")ch.q.items=[];
  return ch}
/* put the new numbers on the panel. The box being typed in is left alone until the cursor leaves it (all = that one too) */
function updSum(all){if(!DR||!DR.ch)return;const was=$("#smxd .cfm");if(!was)return;const t=document.createElement("div");t.innerHTML=chBody();const act=all?null:document.activeElement;
  const a=[...was.querySelectorAll(".cf")],b=[...t.querySelectorAll(".cf")];
  if(a.length!==b.length||a.some((x,i)=>x.dataset.f!==b[i].dataset.f)){if(all||!was.contains(act))was.replaceWith(t.firstElementChild);else a.forEach(x=>{const y=b.find(z=>z.dataset.f===x.dataset.f);if(y&&!x.contains(act))x.replaceWith(y)});return}
  a.forEach((x,i)=>{const n=x.querySelector("input"),m=b[i].querySelector("input");if(!(act&&x.contains(act)&&act.matches("input,select"))&&(x.outerHTML!==b[i].outerHTML||(n&&n.value!==m.value)))x.replaceWith(b[i])})}
document.addEventListener("toggle",e=>{if(DR&&e.target.matches&&e.target.matches("#smxd details"))DR.more=e.target.open},true);
document.addEventListener("mousedown",e=>{if(e.target.closest&&e.target.closest("#smxd .rs,#smxd .cfm .lk"))e.preventDefault()});
document.addEventListener("focusout",e=>{if(DR&&DR.ch&&e.target.matches&&e.target.matches("#smxd .cfm input"))setTimeout(()=>updSum(),0)});
document.addEventListener("wheel",e=>{const a=document.activeElement;if(DR&&a&&a.type==="number"&&a===e.target&&a.closest("#smxd"))a.blur()},{passive:true});
document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches&&e.target.matches("#smxd .it")){e.preventDefault();e.target.click()}});
document.addEventListener("input",e=>{const el=e.target.closest&&e.target.closest("[data-inp]");if(!el||!DR)return;const k=el.dataset.inp;
  if(k==="smxfq"){DR.q=el.value;const pos=el.selectionStart;drawDrawer();const n=$("#smx_fq");if(n){n.focus();n.setSelectionRange(pos,pos)}return}
  const ch=DR.ch;if(!ch)return;const x=num(el.dataset.x),val=el.value===""?null:x?String(+(num(el.value)/x).toFixed(6)):el.value;ch.q=ch.q||{};
  const o=DR.ovt!=null&&k!=="smxsub"&&k!=="smxdisc"&&k!=="smxname"&&k!=="smxnote";if(o){DR.ovt=null;if(ch.type!=="Fixed")DR.ovr=0}
  if(k==="smxq"){ch.q[el.dataset.k]=val}
  else if(k==="smxfx"){const n=el.dataset.t?toMin(el.value):num(val);if(n!=null)fxWrite(ch,+el.dataset.i,n)}
  else if(k==="smxtm"){const m=toMin(el.value),f=el.dataset.k;if(m==null&&el.value.trim())return;
    if(f==="bill"){ch.q.hours=m==null?null:String(m/60);delete ch.q.tm}
    else if(f==="minh")ch.q.minh=m==null?null:String(m/60);
    else{const T=hourTimes(ch,drCtx());if(f==="l"&&m==null){ch.q.hours=null;delete ch.q.tm}else{T[f]=m||0;ch.q.hours=String((T.l+T.d+T.o+T.s+T.e)/60);if(f!=="l")ch.q.tm={d:T.d,o:T.o,s:T.s,e:T.e}}}}
  else if(k==="smxinc"){ch.s=ch.s||{};ch.s.includedMiles=num(el.value)}
  else if(k==="smxsub"){DR.ovt=el.value;const v=ovrOf(ch);if(v&&el.value!=="")v.set(el.value)}
  else if(k==="smxname"){ch.name=el.value}
  else if(k==="smxnote"){ch.q.note=el.value}
  else if(k==="smxdetail"){ch.q.detail=el.value;const y=ch.type==="Fixed"&&fxRead(ch.q);DR.ovr=y&&Math.abs(y.calc-num(ch.q.price))>0.011?1:0}
  else if(k==="smxdisc"){ch[el.dataset.k]=el.value===""?null:el.value;if(el.dataset.k==="disc"&&el.value!=="")ch.disc_amt=null;if(el.dataset.k==="disc_amt"&&el.value!=="")ch.disc=null}
  else if(k==="smxval"){const v=(ch.vopts||[])[+el.value];if(v){ch.q.declared=v.declaredValue;ch.q.price=v.value;ch.q.ded=v.deductible;updSum(true);return}}
  updSum()});

/* =====================================================================
   INVENTORY (Smart Moving item list, rooms and categories; instant search)
   ===================================================================== */
const IV={room:"",cat:"",q:"",sort:"name"};
let CAT_CACHE=null,CAT_KEY="";
function invCatalog(){
  const src=SET.inv_catalog&&Array.isArray(SET.inv_catalog.items)?SET.inv_catalog.items:null,key=src?"sm:"+src.length:"old";
  if(CAT_CACHE&&CAT_KEY===key)return CAT_CACHE;
  let items;
  if(src){const seen=new Map();items=[];src.forEach(x=>{const full=x.d?`${x.n} (${x.d})`:x.n;let it=seen.get(full);
      if(!it){it={full,n:x.n,d:x.d||"",c:num(x.c),lb:num(x.lb),code:x.code||"",common:!!x.common,rooms:new Set(),cats:new Set()};seen.set(full,it);items.push(it)}
      it.rooms.add(x.room);it.cats.add(x.room+"|"+x.cat)})}
  else items=catalog().map(x=>{const m=String(x.n).match(/^(.*?)\s*\((.*)\)$/);return {full:x.n,n:m?m[1]:x.n,d:m?m[2]:"",c:x.c,lb:x.lb||Math.round(x.c*7),code:x.code,common:x.common,rooms:new Set([x.room]),cats:new Set()}});
  items.forEach(it=>{it.k=(it.n+" "+it.d+" "+it.code+" "+[...it.cats].map(s=>s.split("|")[1]).join(" ")).toLowerCase()});
  CAT_CACHE=items;CAT_KEY=key;return items}
function roomTypes(){const r=SET.inv_catalog&&SET.inv_catalog.rooms;return Array.isArray(r)?r.map(x=>x.room).sort():roomList()}
function catsFor(type){const r=SET.inv_catalog&&(SET.inv_catalog.rooms||[]).find(x=>x.room===type);return r?(r.cats||[]).filter(c=>!/carrier pack|pack by owner/i.test(c)):[]}
const baseType=name=>String(name||"").replace(/\s+\d+$/,"");
function invStatsHtml(){const c=CALC,t=c.inv||{};let cp=0,pbo=0;(EST.rooms||[]).forEach(r=>(r.items||[]).forEach(i=>{if(i.cp)cp+=num(i.q);if(i.pbo)pbo+=num(i.q)}));
  return `<div><span>Rooms</span><b>${t.rooms||0}</b></div><div><span>Items</span><b>${t.items||0}</b></div><div><span>CP</span><b>${cp}</b></div><div><span>PBO</span><b>${pbo}</b></div><div><span>Volume</span><b>${r1(c.vol)} cuft</b></div><div><span>Weight</span><b>${c.weight.toLocaleString()} lbs</b></div>`}
function hl(text,q){if(!q)return esc(text);let s=esc(text);q.split(/\s+/).filter(w=>w.length>1).forEach(w=>{s=s.replace(new RegExp("("+w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+")","ig"),"<mark>$1</mark>")});return s}
function itemCard(room,it,q,qty,showRoom){const lbs=it.lb||Math.round(it.c*num((SET.tariff||{}).lb_per_cuft||7));
  return `<div class="ic ${qty?"has":""}" data-full="${esc(it.full)}"><div class="h"><b>${hl(it.n,q)}</b><i>${esc(it.code||"")}</i></div><div class="d">${hl(it.d,q)}</div>${showRoom?`<div class="rmn">${esc([...it.rooms].slice(0,3).join(", "))}</div>`:""}
   <div class="f"><span>${r1(it.c)} cuft ${lbs} lbs</span><span class="q"><button data-act="smiq" data-r="${esc(room)}" data-n="${esc(it.full)}" data-d="-1" ${qty?"":"disabled"} aria-label="Less">−</button><b>${qty}</b><button data-act="smiq" data-r="${esc(room)}" data-n="${esc(it.full)}" data-d="1" aria-label="More">+</button></span></div></div>`}
function searchItems(q){const words=q.toLowerCase().split(/\s+/).filter(Boolean);if(!words.length)return [];
  const out=[];for(const it of invCatalog()){if(words.every(w=>it.k.includes(w)))out.push(it)}
  const w0=words[0];out.sort((a,b)=>(b.n.toLowerCase().startsWith(w0))-(a.n.toLowerCase().startsWith(w0))||(b.common-a.common)||a.n.localeCompare(b.n));return out}
function gridHtml(){
  const rooms=EST.rooms||[],cur=rooms.find(r=>r.name===IV.room),q=IV.q.trim();
  const have=new Map();(cur?cur.items:[]).forEach(i=>have.set(i.n,i));
  if(q){const res=searchItems(q),room=cur?cur.name:"";
    const allQty=full=>{let n=0;rooms.forEach(r=>(r.items||[]).forEach(i=>{if(i.n===full)n+=num(i.q)}));return n};
    return `<div class="mut sml" style="margin-bottom:8px">${res.length} item${res.length===1?"":"s"} match “${esc(q)}”${cur?` · adding to <b>${esc(cur.name)}</b>`:" · adding to a new room (pick a room on the left first to choose)"}. Enter adds the first one.</div>
     <div class="grid2">${res.slice(0,120).map(it=>itemCard(room,it,q,cur?num((have.get(it.full)||{}).q):allQty(it.full),true)).join("")||'<p class="mut">No item matches. Add it as a custom item below.</p>'}</div>${customRow()}`}
  if(!cur){ /* summary */
    const filled=rooms.filter(r=>(r.items||[]).some(i=>num(i.q)>0));
    return `<div class="sum">${filled.map(r=>{const v=r1((r.items||[]).reduce((a,i)=>a+num(i.c)*num(i.q),0));return `<h3>${esc(r.name)} <small>${v} cuft ${Math.round(v*num((SET.tariff||{}).lb_per_cuft||7))} lbs${r.up?" · upstairs":""}</small><a href="#" class="lnk" data-act="smiroom" data-r="${esc(r.name)}">Edit</a><a href="#" class="lnk" data-act="invclear" data-r="${esc(r.name)}">Clear Items</a></h3>
      <div class="grid2">${r.items.filter(i=>num(i.q)>0).map(i=>{const it=invCatalog().find(x=>x.full===i.n)||{full:i.n,n:i.n,d:"",c:num(i.c),lb:0,code:"",rooms:new Set()};return itemCard(r.name,{...it,c:num(i.c)},"",num(i.q))}).join("")}</div>`}).join("")||'<div class="warn">No items yet. Pick a room on the left (or add one), then tap + on each item. Or just type in Search.</div>'}</div>`}
  const type=baseType(cur.name),cats=catsFor(type);
  let list=invCatalog().filter(it=>it.rooms.has(type)||(!roomTypes().includes(type)));
  if(IV.cat)list=list.filter(it=>it.cats.has(type+"|"+IV.cat));
  const names=new Set(list.map(x=>x.full));(cur.items||[]).forEach(i=>{if(!names.has(i.n))list.push({full:i.n,n:i.n,d:"",c:num(i.c),lb:0,code:"",rooms:new Set([type]),cats:new Set()})});
  list=list.slice().sort((a,b)=>(num((have.get(b.full)||{}).q)>0)-(num((have.get(a.full)||{}).q)>0)||(IV.sort==="cuft"?b.c-a.c:0)||(b.common-a.common)||a.n.localeCompare(b.n));
  return `<div class="hd" style="display:flex;gap:10px;align-items:baseline;margin-bottom:8px;flex-wrap:wrap"><h3 style="margin:0;font-size:16px">${esc(cur.name)}</h3><span class="mut sml" id="smi_rv">${r1((cur.items||[]).reduce((a,i)=>a+num(i.c)*num(i.q),0))} cuft</span>
    <label class="chk"><input type="checkbox" data-chg="invup" ${cur.up?"checked":""}> Upstairs room</label><a href="#" class="lnk" data-act="invclear" data-r="${esc(cur.name)}">Clear Items</a><a href="#" class="lnk" data-act="invdelroom" data-r="${esc(cur.name)}" style="color:var(--bad)">Remove room</a></div>
   ${cats.length?`<div class="cats"><button class="${IV.cat?"":"on"}" data-act="smicat" data-c="">All</button>${cats.map(c=>`<button class="${IV.cat===c?"on":""}" data-act="smicat" data-c="${esc(c)}">${esc(c)}</button>`).join("")}</div>`:""}
   <div class="grid2">${list.slice(0,300).map(it=>itemCard(cur.name,it,"",num((have.get(it.full)||{}).q))).join("")}</div>${customRow()}`}
function customRow(){return `<div class="filters" style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap"><input id="inv_cn" placeholder="Custom item name" style="max-width:240px"><input id="inv_cc" type="number" step="any" placeholder="cu ft" style="max-width:90px"><button class="btn sm" data-act="invcustom">Add custom item</button></div>`}
function sideHtml(){const rooms=EST.rooms||[];
  return `<div class="rm ${IV.room?"":"on"}" data-act="smiroom" data-r=""><b>Summary</b></div>${rooms.map(r=>{const v=r1((r.items||[]).reduce((a,i)=>a+num(i.c)*num(i.q),0));return `<div class="rm ${IV.room===r.name?"on":""}" data-act="smiroom" data-r="${esc(r.name)}"><span style="color:inherit;font-size:13.5px">${esc(r.name)}</span><span>${v||""}</span></div>`}).join("")}
   <h4>Add room</h4><select data-chg="invaddroom" aria-label="Add room"><option value="">+ Add room…</option>${roomTypes().map(r=>`<option>${esc(r)}</option>`).join("")}</select>`}
VIEWS.inventory=async()=>{
  if(!P||P.opp.id!==ST.oppId)await loadJob();CALC=calcEstimate(EST,P.opp);
  if(IV.room&&!(EST.rooms||[]).some(r=>r.name===IV.room))IV.room="";
  $("#view").innerHTML=`<div class="smi"><a href="#" class="kick" data-act="backest">‹ Back to opportunity</a>
   <div class="itop"><div><h1 style="font-size:24px">Inventory</h1><div class="mut sml">For ${who(P.opp)} · #${P.opp.quote_number} <span id="es_ind"></span></div></div><div class="st" id="inv_stats">${invStatsHtml()}</div></div>
   ${num(EST.manual_vol)>0?`<div class="warn" style="margin-bottom:10px">The estimate uses a typed-in volume of ${num(EST.manual_vol)} cuft, not this item list (${CALC.inv.inv} cuft). <button class="btn sm" data-act="invusetotal">Use the item list instead</button></div>`:""}
   <div class="itb"><select data-chg="smiroomsel" aria-label="Room"><option value="">Summary</option>${(EST.rooms||[]).map(r=>`<option ${IV.room===r.name?"selected":""}>${esc(r.name)}</option>`).join("")}</select>
    <input type="search" id="smi_q" placeholder="Search all items…  ( / )" value="${esc(IV.q)}" aria-label="Search items" autocomplete="off">
    <select data-chg="smisort" aria-label="Sort" style="font-size:13px;font-weight:500"><option value="name">Sort: Name</option><option value="cuft" ${IV.sort==="cuft"?"selected":""}>Sort: Largest first</option></select><span style="flex:1"></span><span class="mut sml">${invCatalog().length} items in the list</span></div>
   <div class="ibd"><div class="isd" id="smi_side">${sideHtml()}</div><div id="smi_grid">${gridHtml()}</div></div></div>`;
  const s=$("#smi_q");if(s&&IV.q){s.focus();s.setSelectionRange(s.value.length,s.value.length)}
};
/* instant search: redraw only the grid, never the whole page */
let qT=null;
document.addEventListener("input",e=>{if(e.target.id!=="smi_q")return;IV.q=e.target.value;clearTimeout(qT);qT=setTimeout(()=>{const g=$("#smi_grid");if(g)g.innerHTML=gridHtml()},40)});
document.addEventListener("keydown",e=>{
  if(e.target.id==="smi_q"&&e.key==="Enter"){e.preventDefault();const b=$('#smi_grid .ic button[data-d="1"]');if(b)b.click();return}
  if(e.target.id==="smi_q"&&e.key==="Escape"){IV.q="";e.target.value="";const g=$("#smi_grid");if(g)g.innerHTML=gridHtml();return}
  if(e.key==="/"&&$("#smi_q")&&!/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName||"")){e.preventDefault();$("#smi_q").focus()}});
function roomFor(name){let r=(EST.rooms||[]).find(x=>x.name===name);if(!r){const base=name||"Other";let nm=base,n=2;while(EST.rooms.some(x=>x.name===nm))nm=base+" "+(n++);r={name:nm,items:[]};EST.rooms.push(r)}return r}
Object.assign(ACT,{
 smiq:el=>{let rn=el.dataset.r;const full=el.dataset.n,d=+el.dataset.d;
   if(!rn){/* search on the summary: add to the room that already has it, else the first room of its type, else a new one */
     const holder=(EST.rooms||[]).find(r=>(r.items||[]).some(i=>i.n===full&&num(i.q)>0));
     if(holder)rn=holder.name;else{if(d<0)return;const it=invCatalog().find(x=>x.full===full),t=it?[...it.rooms][0]:"Other";const ex=(EST.rooms||[]).find(r=>baseType(r.name)===t);rn=ex?ex.name:roomFor(t).name}}
   const r=roomFor(rn);let it=(r.items||[]).find(i=>i.n===full);
   if(!it){if(d<0)return;const cat=invCatalog().find(x=>x.full===full);it={n:full,c:cat?cat.c:1,q:0};if(r.up)it.up=true;r.items.push(it)}
   it.q=Math.max(0,num(it.q)+d);if(!it.q)r.items=r.items.filter(i=>i!==it);
   const card=el.closest(".ic");if(card){$(".q b",card).textContent=it.q;card.classList.toggle("has",it.q>0);const m=$('.q button[data-d="-1"]',card);if(m)m.disabled=!it.q}
   CALC=calcEstimate(EST,P.opp);const st=$("#inv_stats");if(st)st.innerHTML=invStatsHtml();const sd=$("#smi_side");if(sd&&(!IV.room||!el.dataset.r))sd.innerHTML=sideHtml();
   const rv=$("#smi_rv");if(rv)rv.textContent=r1((r.items||[]).reduce((a,i)=>a+num(i.c)*num(i.q),0))+" cuft";queueSave()},
 smiroom:el=>{IV.room=el.dataset.r;IV.cat="";IV.q="";route()},
 smicat:el=>{IV.cat=el.dataset.c;const g=$("#smi_grid");if(g)g.innerHTML=gridHtml()},
 inventory:()=>{IV.q="";go("inventory")},
 invcustom:()=>{const n=$("#inv_cn").value.trim(),c=num($("#inv_cc").value);if(!n||!c)return toast("Enter the item name and its cubic feet",true);const r=roomFor(IV.room||"Other");IV.room=r.name;r.items.push({n,c,q:1});queueSave();route()}
});
Object.assign(CHG,{
 smiroomsel:el=>{IV.room=el.value;IV.cat="";route()},
 smisort:el=>{IV.sort=el.value;const g=$("#smi_grid");if(g)g.innerHTML=gridHtml()},
 invaddroom:el=>{if(!el.value)return;let nm=el.value,n=2;while((EST.rooms||[]).some(x=>x.name===nm))nm=el.value+" "+(n++);EST.rooms.push({name:nm,items:[]});IV.room=nm;IV.q="";IV.cat="";queueSave();route()},
 invup:el=>{const r=(EST.rooms||[]).find(x=>x.name===IV.room);if(r){r.up=el.checked;(r.items||[]).forEach(i=>i.up=el.checked);queueSave()}}
});
/* the old inventory code keeps INV.room; keep both in step */
const _ir=ACT.invdelroom;ACT.invdelroom=el=>{IV.room="";_ir(el)};

/* re-draw an open estimate / inventory with the new look */
if(document.readyState!=="loading"&&typeof P!=="undefined"&&P){const h=(location.hash||"").slice(1);if(h==="opp"&&ST.otab==="estimate")renderOpp();else if(h==="inventory")route()}
console.info("Estimate module loaded");
})();

/* ============ Address suggestions as you type (like Smart Moving's stop window, Dec 17, 2026; rebuilt Dec 22, 2026).
   Edit Stop / Add Stop: type part of the address, click it in the list, and street, city, state and ZIP are set.
   Create Opportunity / New Lead address boxes and the old two-stop editor (Sales tab pencil) use the same list.
   Escape closes only the list. */
(function(){
"use strict";
const css=document.createElement("style");
css.textContent=".stac{position:absolute;left:0;right:0;z-index:5;background:var(--panel,#fff);color:var(--text,#111);border:1px solid var(--line,#ccc);border-top:0;border-radius:0 0 4px 4px;box-shadow:0 2px 6px rgba(0,0,0,.3);max-height:260px;overflow:auto;font-size:13px;font-weight:400}.stac div{padding:9px 10px;cursor:pointer;border-top:1px solid var(--line,#eee);display:flex;align-items:baseline;gap:8px;line-height:1.35}.stac div:hover,.stac div.on{background:rgba(45,108,192,.12)}.stac svg{width:13px;height:13px;flex:none;opacity:.45;align-self:center}.stac small{opacity:.65;font-size:12px}.stac .stac-n{cursor:default;opacity:.7}";
document.head.appendChild(css);
const OLD={st_origin_address:["st_origin_city","st_origin_zip"],st_dest_address:["st_dest_city","st_dest_zip"]};
const wz=inp=>/^[od]_addr$/.test((inp.dataset||{}).wz||"");
const own=inp=>inp&&(inp.id==="stm_q"||OLD[inp.id]||wz(inp));
let box=null,cur=null,items=[],timer=null,seq=0;
const close=()=>{if(box){box.remove();box=null}items=[];cur=null};
const esc_=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const line=it=>[it.address,it.city,[it.stateAb||it.state,it.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
function pick(i){const it=items[i],inp=cur;if(!it||!inp)return;clearTimeout(timer);seq++;close();
  if(inp.id==="stm_q")window.crmStopPick({address:it.address,city:it.city,state:it.state,zip:it.zip},it.exact);
  else if(OLD[inp.id]){const [c,z]=OLD[inp.id];inp.value=it.address;const ce=document.getElementById(c),ze=document.getElementById(z);if(ce&&it.city)ce.value=it.city;if(ze&&it.zip)ze.value=it.zip}
  else inp.value=line(it);
  inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length)}
const PIN='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>';
const hi=(t,q)=>{let n=0;const a=t.toLowerCase(),b=q.toLowerCase();while(n<a.length&&n<b.length&&a[n]===b[n])n++;return n?`<b>${esc_(t.slice(0,n))}</b>${esc_(t.slice(n))}`:esc_(t)};
function show(inp,msg){if(box)box.remove();box=null;cur=inp;const host=inp.parentElement;if(!host)return;if(getComputedStyle(host).position==="static")host.style.position="relative";
  box=document.createElement("div");box.className="stac";box.style.top=(inp.offsetTop+inp.offsetHeight)+"px";box.style.left=inp.offsetLeft+"px";box.style.right="auto";box.style.width=inp.offsetWidth+"px";
  box.innerHTML=items.length?items.map((it,k)=>`<div data-k="${k}">${PIN}<span>${hi(it.address||it.city,inp.value.trim())} <small>${esc_([it.address?it.city:"",[it.stateAb||it.state,it.zip].filter(Boolean).join(" ")].filter(Boolean).join(", "))}</small></span></div>`).join(""):`<div class="stac-n">${esc_(msg||"No matches")}</div>`;
  box.addEventListener("mousedown",e=>{const d=e.target.closest("[data-k]");e.preventDefault();if(d)pick(+d.dataset.k)});host.appendChild(box)}
const SAB={Alabama:"AL",Alaska:"AK",Arizona:"AZ",Arkansas:"AR",California:"CA",Colorado:"CO",Connecticut:"CT",Delaware:"DE","District of Columbia":"DC",Florida:"FL",Georgia:"GA",Hawaii:"HI",Idaho:"ID",Illinois:"IL",Indiana:"IN",Iowa:"IA",Kansas:"KS",Kentucky:"KY",Louisiana:"LA",Maine:"ME",Maryland:"MD",Massachusetts:"MA",Michigan:"MI",Minnesota:"MN",Mississippi:"MS",Missouri:"MO",Montana:"MT",Nebraska:"NE",Nevada:"NV","New Hampshire":"NH","New Jersey":"NJ","New Mexico":"NM","New York":"NY","North Carolina":"NC","North Dakota":"ND",Ohio:"OH",Oklahoma:"OK",Oregon:"OR",Pennsylvania:"PA","Rhode Island":"RI","South Carolina":"SC","South Dakota":"SD",Tennessee:"TN",Texas:"TX",Utah:"UT",Vermont:"VT",Virginia:"VA",Washington:"WA","West Virginia":"WV",Wisconsin:"WI",Wyoming:"WY"};
/* the 50 states, San Diego first */
const ask=async q=>{const r=await fetch("https://photon.komoot.io/api/?limit=12&lang=en&lat=32.72&lon=-117.16&bbox=-172,18,-66,72&q="+encodeURIComponent(q));if(!r.ok)throw new Error(r.status);return (await r.json()).features||[]};
const ABS=Object.fromEntries(Object.entries(SAB).map(([n,a])=>[a,n]));
/* Esri's free address suggestions: "8810 Cuyamaca St, Santee, CA, 92071, USA" */
/* a name with no number ("Escondido") is most likely a city: cities come first, streets after */
const askE=async q=>/\d/.test(q)?askE1(q,"Address,Postal"):(await Promise.all([askE1(q,"City").catch(()=>[]),askE1(q,"Address")])).flat();
const askE1=async(q,cat)=>{const r=await fetch("https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/suggest?f=json&countryCode=USA&maxSuggestions="+(cat==="City"?3:8)+"&location=-117.16,32.72&category="+encodeURIComponent(cat)+"&text="+encodeURIComponent(q));if(!r.ok)throw new Error(r.status);
  return ((await r.json()).suggestions||[]).filter(x=>!x.isCollection).map(x=>{const t=String(x.text||"").split(",").map(y=>y.trim()).filter(Boolean);if(/^(usa|united states)$/i.test(t[t.length-1]||""))t.pop();
    let zip="",st="";if(/^\d{5}(-\d{4})?$/.test(t[t.length-1]||""))zip=t.pop().slice(0,5);if(/^[A-Z]{2}$/.test(t[t.length-1]||""))st=t.pop();if(!st)return null;
    if(/^\d{5}$/.test(t[0]||"")&&t.length<=2){/* "92071, Santee, CA": a ZIP code on its own */return {address:"",city:t[1]||"",state:ABS[st]||st,stateAb:st,zip:t[0]}}
    const city=t.length>1?t.pop():(/\d/.test(t[0]||"")?"":t.pop()||""),address=t.length?t[t.length-1]:"";
    if(address&&!/\d/.test(address)&&t.length>1)return null;
    return {address,city,state:ABS[st]||st,stateAb:st,zip}}).filter(Boolean)};
async function lookup(inp){const q=inp.value.trim();if(q.length<3){close();return}const my=++seq;
  /* a house number in front of half a street name confuses the map search ("123 Cu" finds Cuba), so the street is also searched on its own */
  const m=q.match(/^(\d+[A-Za-z]?)\s+(\S.*)$/),hn=m?m[1]:"";
  const [esri,...got]=await Promise.allSettled([askE(q),...(m?[ask(q),ask(m[2])]:[ask(q)])]);
  if(my!==seq||document.activeElement!==inp)return;
  const ok=esri.status==="fulfilled"||got.some(x=>x.status==="fulfilled"),seen=new Set(),L=[];
  const E=(esri.value||[]).map(it=>({...it,exact:!hn||(it.address||"").toLowerCase().startsWith(hn.toLowerCase()+" ")})).filter(it=>!hn||it.exact);
  got.forEach(x=>(x.value||[]).forEach(f=>{const p=f.properties||{};if(p.countrycode!=="US")return;
    const road=p.street||(p.type==="street"?p.name:""),city=p.city||p.town||p.village||(p.type==="city"?p.name:"")||p.locality||p.district||"";
    if(hn&&!road)return;
    /* a business that only matched by its name (Cuyamaca College for "123 Cu") says nothing about the street typed */
    if(hn&&p.type!=="street"&&!road.toLowerCase().includes(m[2].split(/[\s,]+/)[0].toLowerCase()))return;
    const no=hn||p.housenumber||"",address=road?(no?no+" ":"")+road:(["house","other"].includes(p.type)?p.name||"":"");
    if(!address&&!city)return;
    L.push({address,city,state:p.state||"",stateAb:SAB[p.state]||"",zip:String(p.postcode||"").slice(0,5),exact:!hn||String(p.housenumber||"").toLowerCase()===hn.toLowerCase()})}));
  if(hn)L.sort((a,b)=>b.exact-a.exact);
  const key=it=>(it.address||"").toLowerCase().replace(/\b(street|st|avenue|ave|drive|dr|road|rd|boulevard|blvd|lane|ln|court|ct|place|pl|way)\b\.?/g,"").replace(/[^a-z0-9]/g,"")+"|"+(it.city||"").toLowerCase();
  items=E.concat(L).filter(it=>{const k=key(it);if(seen.has(k))return false;seen.add(k);return true}).slice(0,6);
  show(inp,ok?"No matches. Keep typing, or use Custom Address.":"Address suggestions can't be reached right now. Type the full address with the ZIP code.")}
document.addEventListener("input",e=>{const t=e.target;if(!own(t))return;if(t.id==="stm_q")window.crmStopTyped(t.value.trim());
  clearTimeout(timer);timer=setTimeout(()=>lookup(t),250)});
document.addEventListener("keydown",e=>{if(!box||!cur||e.target!==cur)return;const els=[...box.querySelectorAll("[data-k]")];let i=els.findIndex(x=>x.classList.contains("on"));
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();if(!els.length)return;i=e.key==="ArrowDown"?Math.min(i+1,els.length-1):Math.max(i-1,0);els.forEach((x,k)=>x.classList.toggle("on",k===i))}
  else if(e.key==="Enter"){e.preventDefault();e.stopPropagation();pick(i>=0?i:0)}
  else if(e.key==="Tab"&&els.length&&i>=0){pick(i)}
  else if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close()}},true);
document.addEventListener("focusout",e=>{if(own(e.target))setTimeout(()=>{if(cur===e.target&&document.activeElement!==e.target)close()},150)});
})();
