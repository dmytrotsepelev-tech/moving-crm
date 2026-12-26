/* Smart Moving's look on every page (Dec 26, 2026, second pass). Every number below was measured in Smart Moving itself at
   1440 px wide (Supabase table sm_reference, kind "look"): one top bar across the whole window, a 70 px icon menu under it with the
   names shown on hover, a title band with the section name over a light 32 px title, a tab row, then cards and tables on the page color.
   Smart Moving's dark colors are under data-ui="dark"; light mode keeps the same sizes. Fleet & GPS and Time Tracker keep their own
   look inside the page. Phones keep the bottom menu and get Smart Moving's one-row top bar. Loads last. */
(function(){
"use strict";
const own=["fleet","tracker","motivesetup"].map(r=>`:not([data-cur="${r}"])`).join(""),V="#view"+own,D=':root[data-ui="dark"]',PC="@media(min-width:701px)";
if(!document.getElementById("smfont")){const l=document.createElement("link");l.id="smfont";l.rel="stylesheet";l.href="https://fonts.googleapis.com/css2?family=Figtree:wght@300;400;500;600;700&display=swap";document.head.appendChild(l)}
const s=document.createElement("style");s.id="smlook";s.textContent=`
${D}{--bg:#2a2f3a;--panel:#1a1a1a;--panel2:#2a2f3a;--line:#3a4a5a;--tline:#505050;--text:#f5f5f5;--muted:#b0b0b0;--ink:#f5f5f5;
 --accent:#306eba;--accent-ink:#fff;--accent-soft:#0d1f35;--link:#5096eb;--rail:#061a33;--rail-ink:#f5f5f5;--rail-on:#fff;--rail-act:#0e4180;
 --warn:#ff9c64;--bad:#ff6b58;--info:#5096eb;--teal:#8eeee0;--orange:#e37f46;--shadow:0 0 10px rgba(0,0,0,.1);--field:#b0b0b0;--soft:rgba(255,255,255,.05);
 --body:"Figtree","Segoe UI",system-ui,-apple-system,sans-serif}
:root:not([data-ui="dark"]){--line:#ccd7e3;--tline:rgba(0,0,0,.1);--field:#c4cad2;--soft:rgba(0,0,0,.05);--muted:rgba(0,0,0,.64);--rail:#306eba;--rail-ink:rgba(255,255,255,.6);--rail-act:#fff;--rail-on:#306eba;--ink:rgba(0,0,0,.87);--body:"Figtree","Segoe UI",system-ui,-apple-system,sans-serif}
body{letter-spacing:-.012em}#view{background:var(--bg)}${D} body{background:#121212}
#brand{font-size:0!important;gap:0!important}
${D} .bdg{color:#fff}${D} .s-lead{background:#e37f46}${D} .s-opportunity{background:#65c87a}${D} .s-booked{background:#306eba}${D} .s-completed,${D} .s-closed{background:#212121}
${D} .s-lost,${D} .s-bad_lead{background:#e94b35}${D} .s-cancelled{background:#5c5c5c}
${D} .btn.soft{background:#0d1f35;color:#5096eb}
${PC}{
#app{padding-top:56px}#main{position:relative}#busy{position:absolute;top:0;left:0;right:0;z-index:5}
#top{position:fixed;top:0;left:0;right:0;height:56px;min-height:56px;z-index:45;padding:0 25px;border-bottom:0;box-shadow:0 1px 0 var(--line);gap:0}
#top #brand img{height:40px!important}
#top #x_topbar{gap:0!important}
#top #x_topbar .xib,#top #hm_flagw .xib,#top .xib{width:47px;height:44px;min-width:0;display:inline-flex;align-items:center;justify-content:center;border-radius:4px;padding:0}
#top .xib svg{width:23px;height:23px}
#top .xib b,#top .xib b.hm-badge{font-size:10px;font-weight:500;line-height:15px;height:15px;min-width:15px;border-radius:4px;padding:0 4px;color:#fff;background:#306eba;top:4px;right:4px}
#top #x_topbar .xib.xplus{width:24px;height:25px;border:1px solid #306eba;border-radius:4px;margin:0 16px;color:var(--link)}#top .xib.xplus svg{width:17px;height:17px}
#top .xavb{width:32px;height:30px;border-radius:4px;background:#f49c20;color:#fff;font-size:14px;font-weight:500;display:inline-flex;align-items:center;justify-content:center;padding:0;border:0}
#x_newmenu,#x_acctmenu{border-radius:4px!important;box-shadow:0 2px 2px rgba(0,0,0,.4)!important}
#x_newmenu .btn,#x_acctmenu .btn{font-size:14px;font-weight:400;line-height:21px;padding:8px 12px;color:var(--text);border-radius:0}#x_newmenu .btn:hover,#x_acctmenu .btn:hover{background:var(--panel2)}
#rail{width:70px;padding:19px 0 12px;scrollbar-width:none}#rail::-webkit-scrollbar{display:none}
#rail a,#rail .fold>a{width:46px;height:38px;margin:0 12px 12px;padding:0;border:0;border-radius:5px;justify-content:center;gap:0;flex:none;color:var(--rail-ink)}
#rail a:hover{background:none;color:#fff}#rail a.on,#rail .fold>a.on,#rail a.on:hover{background:var(--rail-act);border:0;color:var(--rail-on)}
#rail a svg{width:24px;height:24px}#rail a span{display:none}#rail .fold>a::after{display:none!important}#rail .fold .sub,#rail .fold.open .sub{display:none}
#smtip{position:fixed;z-index:70;background:#061a33;color:#f5f5f5;font-size:14px;line-height:21px;border-radius:3px;padding:2px 10px;pointer-events:none;white-space:nowrap}
#smtip.fly{pointer-events:auto;padding:6px 0;box-shadow:0 2px 6px rgba(0,0,0,.4)}#smtip.fly b{display:block;font-weight:500;padding:4px 14px;opacity:.75;font-size:12px}#smtip.fly a{display:block;color:#f5f5f5;padding:6px 14px;text-decoration:none}#smtip.fly a:hover,#smtip.fly a.on{background:#0e4180}
${V}{padding:24px 24px 40px}
${V}>.ph,${V}>.hm>.ph,${V}>.ins-head{background:var(--panel);margin:-24px -24px 24px;padding:20px 24px 25px;min-height:99px;align-items:center;gap:10px}
${V}>.ph:has(+.subtabs){margin-bottom:0;padding-bottom:0;min-height:74px}
${V}>.ph+.subtabs{background:var(--panel);margin:0 -24px 24px;padding:0 24px;height:57px;align-items:flex-end;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;gap:0;scrollbar-width:thin}
}
${V} .ph .kick,${V}>.ins-head .kick{font-size:10px;font-weight:600;line-height:12px;letter-spacing:.8px;text-transform:uppercase;color:var(--text);opacity:.8;display:block}
${V} .ph h1,${V} .ins-head h1{font-size:32px;font-weight:300;line-height:42px;letter-spacing:0}
${V} .ph small{font-size:10px;font-weight:600;line-height:15px;letter-spacing:0;margin-left:16px}
${V} .subtabs button{font-size:14px;font-weight:400;line-height:20px;padding:4px 8px;height:30px;color:var(--text);white-space:nowrap;flex:none;margin-bottom:0}
${V} .subtabs button.on{font-weight:400;color:var(--text);border-bottom-color:#5096eb}${V} .subtabs button:hover{color:var(--link)}
${V} .card,${V} .smcard,${V} .smtiles,${V} .comp,${V} .ev,${V} .doc{border-radius:4px}
${D} ${V} .card,${D} ${V} .smcard,${D} ${V} .smtiles,${D} ${V} .comp,${D} ${V} .ev:not([class*="k-"]){border-color:transparent}
${V} .card>h3,${V} .smh{font-size:16px;font-weight:400;line-height:24px}
${V} .tw{border-radius:0;border-color:var(--tline);box-shadow:none}
${V} table th{font-size:12px;font-weight:500;line-height:18px;letter-spacing:0;color:var(--text);background:var(--panel2);border-bottom-color:var(--tline)}
${V} table.tight td{font-size:14px;line-height:21px}
${D} ${V} table td{border-bottom-color:rgba(255,255,255,.1)}
${V} .btn{border-radius:3px;font-weight:400}${V} .btn.pri:hover{background:#285c9c;border-color:#265691}
${V} input,${V} select,${V} textarea{border-radius:3px;border-color:var(--field)}
${V} input[type=checkbox]{width:20px;height:20px;border-radius:3px;accent-color:#306eba}
${V} .kv select,${V} .kv input{border-color:transparent}
input::placeholder,textarea::placeholder{color:var(--muted)}
#modal .mbox{border-radius:4.8px;padding:32px}${D} #modal{background:rgba(0,0,0,.67)}
${V} .smtiles{margin-bottom:24px;min-height:109px}${V} .smt-i{width:50px;height:50px;border-radius:4px}${V} .smt-i svg{width:34px;height:34px}
${D} ${V} .smt-i,${D} ${V} .smo-i{background:var(--soft)!important}
${V} .smt-l{font-size:16px;line-height:19.2px}${V} .smt-l small,${V} .smh small{font-size:9.6px;font-weight:400;color:var(--text)}${V} .smt-v{font-size:34px;font-weight:500;line-height:42px}
${D} ${V} .smt-g .smt-v,${D} ${V} .smt-g .smt-i{color:#65c87a}${D} ${V} .smt-t .smt-v,${D} ${V} .smt-t .smt-i{color:#8eeee0}${V} .smt-p .smt-v,${V} .smt-p .smt-i{color:#9b59b6}${V} .smt-b .smt-v,${V} .smt-b .smt-i{color:#306eba}
${V} .smh{padding:12px 20px;border-bottom:1px solid var(--line)}
${V} .smact th{font-size:16px;font-weight:400;background:none;text-transform:none}${V} .smact td{font-size:19.2px;line-height:28.8px;padding:5px 14.4px;border:0!important}
${V} .smo b{font-size:32px;font-weight:400;line-height:36px;opacity:.8}${V} .smo-l{font-size:14px;line-height:16.8px}${V} .smo-i{width:32px;height:32px;border-radius:4px;color:#306eba}
${V} .smb-t{height:7px;border-radius:0}${V} .smb-t i{background:#7edc92;border-radius:0}${V} .smplot i{background:#306eba}
.dx{--dxl:var(--line)!important;--dxb:#306eba}
${D} ${V} .mk-tab.on{background:#0d1f35;color:#5096eb;border-color:transparent}
#view .sh-band{background:var(--panel);border-radius:0}#view .sh-name>a{font-size:34px;line-height:42px;color:var(--link)}#view .sh-ed,#view .sh-ppl,#view .sh-nfi,#view .sh-nfw{color:var(--link)}
#view .sh-ed svg{width:16px;height:16px}#view .sh-dot{width:14px;height:14px;background:#7edc92}#view .sh-dot.bad{background:#e94b35}#view .sh-dot.gray{background:#999}#view .sh-st{font-size:14px;line-height:21px}
#view .sh-ct{font-size:16px;line-height:24px;gap:8px;margin-top:4px}#view .sh-ct b{font-weight:400}#view .sh-lnk{color:#306eba}${D} #view .sh-lnk{color:#5096eb}#view .sh-ct .btn{padding:2px 8px;font-size:12px;font-weight:500}
#view .sh-nfl{font-size:14px;line-height:21px;color:var(--text);opacity:.8}#view .sh-nfw,#view .sh-nfp{font-size:16px;line-height:24px}#view .sh-nfw b{font-weight:400}#view .sh-nfi svg{width:23px;height:23px}
#view .sh-tabs{background:var(--bg);border-top:0;border-bottom:1px solid var(--line);gap:0}#view .sh-tabs button{font-size:14px;font-weight:400;line-height:21px;padding:4px 8px;color:var(--text)}#view .sh-tabs button.on{color:var(--text);border-bottom-color:#5096eb}#view .sh-tabs button.dim{opacity:.5;color:var(--text)}
.sh-back{display:inline-flex;align-items:center;gap:8px;font-size:10px;font-weight:500;line-height:15px;letter-spacing:1.6px;text-transform:uppercase;color:var(--link);text-decoration:none;margin-bottom:6px}.sh-back i{width:20px;height:18px;background:var(--accent-soft);border-radius:2px;display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:12px}
.st-wrap .st-head,.st-head:has(>h2){background:none;border:0;position:static;margin-bottom:24px}#view .st-head h2,#view .smx h2.t,#view .pf h2.t,#view .jt-ph h2{font-size:24px;font-weight:400;line-height:36px}
#view .st-chip{font-size:12px;font-weight:500;line-height:18px;height:29px;padding:5px 8px;border:0;border-radius:3px;background:var(--accent-soft);color:var(--link)}#view .st-chip svg{width:14px;height:14px}
#view .st-filt{gap:0}#view .st-filt .st-chip{background:none;color:var(--text);font-size:14px;font-weight:400;line-height:20px;height:42px;padding:10px 16px;border-radius:0;border-bottom:2px solid transparent}#view .st-filt .st-chip.on{border-bottom-color:#5096eb}
#view .st-split .btn{height:45px;border-radius:3px 0 0 3px}#view .st-split .btn+.btn{width:33px;padding:0;justify-content:center;border-radius:0 3px 3px 0}
#view .st-comp,#view .st-card,#view .st-ev{border-radius:4px}${D} #view .st-comp,${D} #view .st-card{border-color:transparent}#view .st-comp{margin-bottom:24px;box-shadow:0 2px 2px rgba(0,0,0,.4)}${D} #view .st-ev{border-color:transparent;border-left-color:var(--line)}${D} #view .st-ev.unr{border-left-color:#5096eb}
#view .st-tabs button{font-size:14px;font-weight:500;line-height:21px;height:45px;gap:8px;color:var(--text);border-right:1px solid var(--d-hair,rgba(0,0,0,.1))}#view .st-tabs button:last-child{border-right:0}#view .st-tabs button.on{background:var(--panel2);color:var(--text);border-bottom-color:#5096eb}#view .st-tabs svg{width:14px;height:14px;color:var(--link)}
#view .st-comp .st-cb textarea{border:0;padding:8px 4px;min-height:60px;outline-offset:-2px}#view .st-cb .btn.pri{font-size:14px;line-height:20px;padding:4px 10px}
#view .st-foot{background:var(--soft);font-size:14px;min-height:55px;align-items:center;color:var(--text)}#view .st-foot b{font-weight:400}
#view .st-month{font-size:16px;font-weight:400;line-height:24px}#view .st-ev{padding:12px 16px 20px;margin-bottom:24px;gap:10px}#view .st-av{width:26px;height:26px}#view .st-av .st-i{width:14px;height:14px}#view .a-text{background:#ba68c8}#view .a-fu{background:#b0b0b0}#view .a-note{background:#ff9c64}
#view .st-bd b{font-size:16px;font-weight:500;line-height:24px}#view .st-sub{font-size:14px;line-height:21px;color:var(--text);opacity:.8;margin-top:0}#view .st-bd p{font-size:16px;line-height:24px}#view .st-when{font-size:11.2px;font-weight:500;letter-spacing:1.6px;line-height:18px}
#view .st-card{padding:16px;margin-bottom:24px}#view .st-card h3{font-size:14px;font-weight:500;line-height:21px}#view .st-kv{font-size:14px;line-height:21px;gap:9.5px 12px}#view .st-kv>span:nth-child(odd){color:var(--text);opacity:.8}#view .st-kv>span:nth-child(even){font-weight:500}#view .st-lnk{font-weight:400}${D} #view .st-kv .st-lnk{color:#6ba8ef}
#view .smx .card{box-shadow:0 2px 2px rgba(0,0,0,.2);border-radius:4px}#view .smx .ct{font-size:16px;font-weight:500}#view .smx .chipb,#view .smx .chipg{font-weight:500;line-height:18px}#view .smx .lnk{font-weight:500}
#view .smx .kpi{min-height:150px}#view .smx .kpi .ft{background:var(--panel2);min-height:40px;padding:12px 14px;border-radius:0 0 4px 4px}#view .smx .kpi .ft a,#view .smx .kpi .ft button{font-size:10px;font-weight:500;letter-spacing:1.6px}${D} #view .smx .kpi.pr .v{color:#c8f5d3}
#view .smx table.ch td.nm{font-size:14px;font-weight:400}#view .smx table.ch th{font-size:12px;font-weight:500;letter-spacing:0;padding:8px 4px}
${PC}{
#view .sh-band{margin:-24px -24px 24px;border-bottom:0}#view .sh-top{padding:25px 24px 16px;min-height:133px}#view .sh-tabs{padding:9px 16px 0;height:40px}
}
@media(min-width:1101px){#view .st-wrap:has(>div+div),#view .smx{grid-template-columns:minmax(0,1fr) 344px;gap:24px}#view .smx .col{gap:24px}}
@media(max-width:1100px){#view .st-wrap:has(>div+div){grid-template-columns:minmax(0,1fr)}}
@media(max-width:900px){${V} .side,${V} .setm{grid-template-columns:minmax(0,1fr)!important}#view .tk-board{gap:16px}#view .tk-col{padding:0;border:0}}
@media(max-width:700px){#view .tk-tiles{grid-template-columns:1fr 1fr}${V} .stat,#view .tk-tile{padding:14px 14px 12px;min-height:0}${V} .smrow{grid-template-columns:minmax(0,1fr)!important}#view .sh-name>a{font-size:26px;line-height:32px}#view .st-tabs button{font-size:13px}#view .st-filt{flex-wrap:nowrap;overflow-x:auto}#view .st-filt .st-chip{flex:none;padding:10px}}
/* calendars (188 x 219 day boxes), dispatch calendar, accounting and lists */
#view .cal{border:0;border-radius:0}#view .cal .day{min-height:219px;padding:7px 13px 6px;line-height:21px;gap:0;border-color:var(--line)}#view .cal .day.off{background:var(--panel);color:var(--text);opacity:.6}
#view .cal .cj-d{display:flex;align-items:center;min-height:30px;margin-bottom:4px}#view .cal .dn{font-size:20px;font-weight:500;line-height:20px}#view .cal .day.today .dn{width:30px;height:30px;background:#5096eb}${D} #view .cal .day.today .dn{color:#1a1a1a}
#view .cal .dw{font-size:14px;font-weight:400;letter-spacing:0;color:var(--text);margin-left:auto;display:none}#view .cal .day:nth-child(-n+7) .dw{display:block}#view .cal .cj-m{font-size:16px;font-weight:500;color:#306eba}
#view .cal .cj-l{font-size:12px;line-height:21px}#view .cal .bar{height:10px;border-radius:10px;background:var(--panel2)}#view .cal .bar i{background:#5096eb}#view .cal .cj-b .mut{font-size:14px;font-weight:500}
#view .cj-tot{font-size:16px;line-height:24px}#view .cj-tot b{font-weight:400}#view .cj-nav button{width:44px;padding:0;color:var(--text);opacity:.8;font-weight:300}#view .cj-nav{margin:0 0 0 -14px}
#view .dx-grid{box-shadow:none;border-width:1px 0 0 1px}#view .dx-c{min-height:217px;padding:7px 13px 6px;font-size:14px;border-right:1px solid var(--line)!important}#view .dx-dn{font-size:20px;font-weight:500;line-height:20px;min-height:30px}#view .dx-dn .t{width:30px;height:30px;font-size:20px;background:#5096eb}#view .dx-dn .w{font-size:14px;font-weight:400}#view .dx-dn .m{font-size:16px}
#view .dx-r{font-size:14px;font-weight:600;line-height:21px}#view .dx-r .dx-i{width:14px;height:14px}#view .dx-pb{font-size:14px;font-weight:500}#view .dx-pb div{height:10px;border-radius:10px;background:var(--panel2)}#view .dx-pb i{background:#5096eb}
#view .dx-flt,#view .hm-brb,#view .ll-dd{font-size:16px;line-height:24px}${D} #view .dx-flt,${D} #view .ll-dd,${D} #view .hm-brb{color:#6ba8ef}#view .dx-tog button{font-size:16px;line-height:24px;padding:9px 10px}
#view .dx-box{border-radius:4px}${D} #view .dx-box{border-color:transparent}#view .dx-bh{font-size:16px;font-weight:500;line-height:19px;padding:16px 16px 10px}#view .dx-bh a,#view .dx-bh span.l{font-size:14px;font-weight:400}#view .dx-tabs span{font-size:14px;line-height:21px;height:46px;padding:12px 0;color:var(--text)}
#view .dx-sn b{font-size:16px;font-weight:400;line-height:24px;border-bottom-width:1px}#view .dx-ln{font-size:12px;font-weight:500;min-height:22px;margin:3px 0}#view .dx-ln i{font-weight:500;background:var(--panel2);border-radius:4px;padding:2px 6px}#view .dx-th .h span{font-size:16px;color:var(--text);opacity:.8}#view .dx-th .n{font-size:14px;color:var(--muted)}#view .dx-rc{background:var(--panel2);border:0;padding:8px;margin-bottom:8px}#view .dx-rc b{font-size:14px;font-weight:700}
#view .dx-dbox{height:47px;border-radius:3px;border-color:var(--field)}#view .dx-dbox input{font-size:16px;border:0}#view .ph .btn{font-size:16px;line-height:24px;padding:9.12px 10.4px;min-height:45px}#view .ph .btn.sm{font-size:14px;line-height:21px;padding:4px 8px;min-height:0;height:31px}
#view .ac-wrap{background:none;border:0;grid-template-columns:175px minmax(0,1fr);gap:15px}#view .ac-side{border:0;padding:59px 0 0}#view .ac-side button{font-size:16px;line-height:24px;padding:5px 10px;height:34px;color:var(--text);border-left:2px solid transparent;margin-bottom:4px;align-items:center}#view .ac-side button.on{background:var(--panel);border-left-color:#5096eb;color:var(--text);font-weight:600}
#view .ac-main{padding:0}#view .ac-h{padding:0 0 10px}#view .ac-wrap:has(.ac-side) .ac-h h2{font-size:16px;font-weight:500;line-height:24px}#view .ac-bar,#view .ac-sum{padding-left:0;padding-right:0}#view .ac-tw{border:1px solid var(--tline);background:var(--panel)}
#view .ac-bar{font-size:16px}#view .ac-bar label{font-size:14px;color:var(--text)}#view .ac-bar select,#view .ac-bar input[type=date]{font-size:14px;height:34px}#view .ac-sb input,#view .ll-sb input{width:254px;height:47px;font-size:16px;border-radius:3px;border-color:var(--field)}
#view table.ac-t{font-size:14px;line-height:21px}#view .ac-t th{font-size:12px;font-weight:500;letter-spacing:0;line-height:18px;padding:12px;color:var(--text);height:45px}${D} ${V} .ac-t th:nth-child(n),${D} ${V} .dx-tbl th:nth-child(n),${D} ${V} .smx table.ch th:nth-child(n){background:#2a2a2a}#view .ph h1 .btn.sm{border:0;background:none;width:44px;font-size:28px;font-weight:300;padding:0;height:42px;justify-content:center;vertical-align:top;margin-right:0;color:var(--text);opacity:.8}#view .ac-t td{padding:14.4px 12px}#view .ac-t .ck{width:58px}#view .ac-t input[type=checkbox],#view .ll-t input[type=checkbox]{width:20px;height:20px}
#view .ac-st{font-size:14px;font-weight:400;line-height:14px;padding:5px 8px;border-radius:4px}#view .ac-t tfoot td{font-weight:700}${D} #view .ac-t tfoot td{background:#2a2a2a}#view .ac-tot{font-size:10px;font-weight:600;letter-spacing:0;color:var(--text)}
#view .ll-side button{padding:4px 10px;height:34px;color:var(--text);border-left:2px solid transparent;border-radius:3px;margin-bottom:4px;min-width:175px}#view .ll-side button.on{background:var(--panel);border-left-color:#5096eb}#view .ll-tw{border-color:var(--tline)}
#view .ll-pg button,#view .ac-pg button{font-size:16px;line-height:20px;padding:8px 12px;height:39px}#view .ll-pg button.on{background:#5096eb;border-color:#5096eb}${D} #view .ll-pg button{color:rgba(255,255,255,.8);border-color:rgba(255,255,255,.1)}${D} #view .ll-pg button.on{color:#1a1a1a}
/* stat cards, link-style filters, side lists, tasks, customer service, storage, customer profile */
${V} .stat,#view .tk-tile{padding:22px 24px 20px;min-height:107px;border-radius:4px}${V} .stat .l,#view .tk-tile .l{font-size:10px;font-weight:500;line-height:15px;letter-spacing:1.6px;color:var(--text)}${V} .stat b,#view .tk-tile b{font-size:24px;font-weight:400;line-height:36px;margin-top:4px}
${D} #view .tk-tile,${D} #view .tk-card,${D} #view .cl-card,${D} #view .st-sec,${D} #view .st-left{border-color:transparent}#view .tk-tiles{gap:16px;margin-bottom:24px}#view .tk-tile.on{outline:0;box-shadow:inset 0 -2px 0 #5096eb}
${V}>.filters>select,#view .tk-bar select,#view .side .filters>select{border:0;background-color:transparent;font-size:16px;line-height:24px;padding:4px 2px;color:#306eba;cursor:pointer;width:auto;max-width:260px;flex:0 0 auto}${D} ${V}>.filters>select,${D} #view .tk-bar select,${D} #view .side .filters>select{color:#6ba8ef}${V} select option{background:var(--panel);color:var(--text)}
${V}>.filters>input,#view .tk-bar input[type=search]{height:47px;width:254px;max-width:100%;font-size:16px;padding:8px 16px}#view .filters,#view .tk-bar{gap:8px 16px;margin-bottom:16px}
#view .tk-sw{border-radius:3px;border-color:#306eba}#view .tk-sw button{height:45px;padding:0 14px;font-size:14px}#view .tk-board{gap:0}#view .tk-col{padding:0 16px;border-left:1px solid var(--tline)}#view .tk-col:first-child{padding-left:0;border-left:0}#view .tk-col h3{font-size:24px;font-weight:500;line-height:36px;padding:6px 0 18px;border-bottom:1px solid var(--line);margin-bottom:16px}
#view .tk-col h3 i{font-size:12px;font-weight:500;line-height:12px;padding:4px 6px;border-radius:4px;background:var(--d-soft,#e6e6e6);color:var(--link)}#view .tk-col.bad h3 i{background:#e94b35;color:#fff}#view .tk-card{border-radius:4px;padding:12px 14px;font-size:14px;line-height:21px;margin-bottom:12px}#view .tk-card .t{font-size:14px;font-weight:500}
#view .tk-addbtn{background:#65c87a!important;border-color:#65c87a!important}
${V} .side{grid-template-columns:175px minmax(0,1fr);gap:15px}${V} .side>.vlist button,${V} .setm>.vlist button{font-size:16px;font-weight:400;line-height:24px;padding:4px 10px;min-height:34px;border-left:2px solid transparent;border-radius:3px;color:var(--text);margin-bottom:3px}${V} .side>.vlist button.on,${V} .setm>.vlist button.on{background:var(--panel);border-left-color:#5096eb;color:var(--text);font-weight:600}
#view .sv-st,#view .st-pill{font-size:14px;font-weight:400;line-height:14px;padding:5px 8px}${D} #view .sv-st.ip{background:#306eba}${D} #view .sv-st.dn{background:#212121}
${V} .tw table td{font-size:14px;line-height:21px;padding:14.4px 12px}${V} .tw table th{padding:13px 12px}
#view .st-cards{gap:16px;margin-bottom:24px}#view .st-cards .card{min-height:146px;padding:16px 20px}#view .st-cards h4{font-size:13.33px;font-weight:600;line-height:30px}#view .st-big{font-size:19.2px;font-weight:500;line-height:28.8px}#view .st-big svg{width:20px;height:20px}
#view .st-charts{gap:17px;margin-bottom:24px}#view .st-charts .card{padding:0 16px 16px}#view .st-charts .card h4{font-size:14px;font-weight:400;height:51px;margin:0 -16px 12px;padding:0 16px;border-bottom:1px solid var(--line)}#view .st-sched{gap:16px}#view .st-sec{border-radius:4px}
#view .cl{max-width:none}#view .cl-k{gap:16px;margin:0 0 24px}#view .cl-k .cl-card{background:none;box-shadow:none;border:0;padding:0}#view .cl-k small{font-size:10px;font-weight:500;line-height:20px;letter-spacing:1.6px;text-transform:uppercase;color:var(--text);opacity:.85}#view .cl-k b{font-size:16px;font-weight:600;line-height:24px}
#view .cl-card{border-radius:4px;padding:16px 20px;margin-bottom:24px}#view .cl-card h3{font-size:20px;font-weight:400;line-height:30px}
/* side panels and pop-ups: Smart Moving's 525 wide panel, blue 62 high header, gray 79 high footer */
#svpanel,.st-dr .st-drb,#smxd .pn,.jt-side,.xp{width:min(525px,100vw)!important;border-left:0;box-shadow:-1px 0 5px rgba(0,0,0,.4)}
#svpanel .hd,.st-dr .st-drh,#smxd .ph2,.jt-side header,.xp .xp-h{background:#306eba!important;color:#fff!important;min-height:62px;box-sizing:border-box;padding:16px 25px;border:0;font-size:20px;font-weight:400;line-height:30px}${D} #svpanel .hd,${D} .st-dr .st-drh,${D} #smxd .ph2,${D} .jt-side header,${D} .xp .xp-h{background:#5096eb!important}
#svpanel .hd :is(h2,b),.st-dr .st-drh :is(h2,b),#smxd .ph2 :is(h2,b),.jt-side header :is(h2,b),.xp .xp-h :is(h2,b){font-size:20px;font-weight:400;line-height:30px;color:#fff;margin:0}#svpanel .hd button,.st-dr .st-drh button,#smxd .ph2 button,.jt-side header button,.xp .xp-h button{color:#fff!important;font-size:30px;font-weight:300;line-height:30px}#svpanel .hd button svg,.st-dr .st-drh button svg,#smxd .ph2 button svg,.jt-side header button svg,.xp .xp-h button svg{width:24px;height:24px}
#svpanel .bd,.st-dr .st-drc,#smxd .frm,.jt-side .bd,.xp .xp-b{padding:20px 25px}
#svpanel .bd :is(input:not([type=checkbox],[type=radio],[type=file],[type=color],[type=range]),select),.st-dr .st-drc :is(input:not([type=checkbox],[type=radio],[type=file],[type=color],[type=range]),select),#smxd .frm :is(input:not([type=checkbox],[type=radio],[type=file],[type=color],[type=range]),select),.jt-side .bd :is(input:not([type=checkbox],[type=radio],[type=file],[type=color],[type=range]),select),.xp .xp-b :is(input:not([type=checkbox],[type=radio],[type=file],[type=color],[type=range]),select){min-height:47px;font-size:16px;padding:8px 16px;border-radius:3px;box-sizing:border-box}#svpanel .bd textarea,.st-dr .st-drc textarea,#smxd .frm textarea,.jt-side .bd textarea,.xp .xp-b textarea{font-size:16px;line-height:24px;padding:8px 16px;border-radius:3px}
#svpanel .bd label,.st-dr .st-drc label,#smxd .frm label,.jt-side .bd label,.xp .xp-b label{font-size:14px;font-weight:600;line-height:20px;letter-spacing:.32px}
#svpanel .ft,.st-dr .st-drf,.jt-side footer,.xp .xp-f{min-height:79px;box-sizing:border-box;padding:16px;background:#f6f8fa;border-top:1px solid #ccd7e3;align-items:center}${D} #svpanel .ft,${D} .st-dr .st-drf,${D} .jt-side footer,${D} .xp .xp-f{background:#2a2f3a;border-top-color:#3a4a5a}
#svpanel .ft .btn,.st-dr .st-drf .btn,.jt-side footer .btn,.xp .xp-f .btn{font-size:16px;font-weight:500;line-height:24px;padding:9px 16px;min-height:45px;border-radius:3px}#svpanel .ft .btn:not(.pri,.bad,.danger),.st-dr .st-drf .btn:not(.pri,.bad,.danger),.jt-side footer .btn:not(.pri,.bad,.danger),.xp .xp-f .btn:not(.pri,.bad,.danger){background:none!important;border-color:transparent!important;color:var(--link)}
.st-dr,#smxd .sh,.jt-side-bg,.xp-bg{background:rgba(0,0,0,.4)}${D} .st-dr,${D} #smxd .sh,${D} .jt-side-bg,${D} .xp-bg{background:rgba(0,0,0,.67)}
#modal .mbox h2{font-size:20px;font-weight:400;line-height:30px;margin-bottom:16px}#modal .mbox label{font-size:14px;font-weight:600;line-height:20px}#modal .mbox :is(input:not([type=checkbox],[type=radio],[type=file],[type=color],[type=range]),select){font-size:16px;border-radius:3px}#modal .mbox .grid :is(input:not([type=checkbox],[type=radio],[type=file],[type=color],[type=range]),select){min-height:47px;padding:8px 16px}#modal .mbox textarea{font-size:16px;line-height:24px;border-radius:3px}
@media(max-width:800px){#svpanel .hd,.st-dr .st-drh,#smxd .ph2,.jt-side header,.xp .xp-h{padding:16px}#svpanel .bd,.st-dr .st-drc,#smxd .frm,.jt-side .bd,.xp .xp-b{padding:16px}}
/* settings, smart reputation, smart insights */
@media(min-width:901px){#view .sx-wrap{grid-template-columns:248px minmax(0,1fr);gap:24px}}#view .sx-menu{padding:12px 8px;border-radius:4px;box-shadow:none;max-height:calc(100vh - 100px)}#view .sx-g1{font-size:16px;font-weight:300;line-height:30px;min-height:42px;padding:6px 8px}#view .sx-g1.open{font-weight:300}#view .sx-g2{padding:0 0 8px;gap:4px}#view .sx-g2 button{font-size:14px;line-height:21px;min-height:29px;padding:4px 8px 4px 16px;border-radius:2px}
#view .sx-search{padding-bottom:24px;margin-bottom:24px}#view .sx-search input{height:34px;font-size:14px}#view .sx-h{font-size:20px!important;font-weight:400!important;line-height:30px}#view .sx-d{font-size:14px;line-height:21px}
#view .sx-card{border-radius:4px;padding:16px 20px;margin-bottom:24px}${D} #view .sx-card,${D} #view .sx-t{border-color:transparent}#view .sx-ch{padding-bottom:16px;margin-bottom:16px}#view .sx-ch b{font-size:16px!important;font-weight:400!important;line-height:24px}#view .sx-f{font-size:14px;line-height:21px}#view .sx-f input,#view .sx-f select{height:40px;font-size:14px}#view .sx-f textarea{font-size:14px}
#view .sx-t th{font-size:12px;font-weight:500;height:45px;padding:0 12px}#view .sx-t td{font-size:14px;line-height:21px;padding:15px 12px}#view .sx-save{background:#65c87a!important;border-color:#65c87a!important}
#view .rpk{border-radius:8px!important;padding:24px!important;min-height:140px}#view .rpk>div:first-child{font-size:14px;line-height:21px;color:var(--text)}#view .rpk>div:nth-child(2){font-size:24px!important;font-weight:500!important;line-height:36px}#view .rpbars{background:var(--panel);border-radius:8px;padding:24px}
/* payroll and balances (no side list in Smart Moving), accounting job, claims, profitability */
#view .ac-wrap:has(.ac-side>button:only-child){grid-template-columns:minmax(0,1fr)}#view .ac-side:has(>button:only-child){display:none}
#view .acx .hdx h3,#view .acx h3.ct{font-size:20px!important;font-weight:400!important;line-height:30px}#view .acx .smx>.col:last-child .hdx h3,#view .acx .smx>.col:last-child h3.ct{font-size:16px!important;font-weight:500!important;line-height:24px}
#view .acx .hdx>b{font-size:16px;font-weight:600!important}#view .acx .smx .card:not(.ac-jstrip){padding:16px 24px}#view .acx .smx>.col:last-child .card{padding:16px}#view .acx .kvr{font-size:14px;line-height:21px;gap:4px 14px;grid-template-columns:112px 1fr}#view .acx .kvr>span:nth-child(even){font-weight:500}
#view .ac-jstrip>a.on{min-width:201px;min-height:63px;padding:12px 16px}#view .ac-jstrip>a.on>span{line-height:18px;font-weight:500}
#view .smx2 .warnline{margin:12px -24px;padding:9px 24px;font-size:14px;line-height:21px;text-align:center;color:#b4501e;background:#fff0e8}${D} #view .smx2 .warnline{color:#ff9c64;background:#4a2915}
#view .acx .ot .l{font-size:16px;line-height:24px;padding:15px 0}#view .acx .ot .l.blue{background:#e1efff;margin:0 -16px;padding:16px}${D} #view .acx .ot .l.blue{background:#0d1f35}
#view .jt-empty .ico{width:80px;height:80px;border-radius:50%;background:#e1efff;color:#5096eb;display:flex;align-items:center;justify-content:center;margin:0 auto 16px}#view .jt-empty .ico svg{width:40px;height:40px}${D} #view .jt-empty .ico{background:#0d1f35}#view .jt-card:has(>.jt-empty){background:none;border:0;box-shadow:none;padding-top:120px}
#view .pf .kp{gap:24px}#view .pf .kp .card{min-height:107px;padding:20px 24px}#view .pf .kv{font-size:24px;font-weight:400;line-height:36px;margin-top:4px}#view .pf .kv small{font-size:14px;font-weight:500}#view .pf .hd h3{line-height:30px}#view .pf .card{padding:16px 24px}#view .pf table{font-size:14px;line-height:21px}
#view .ins-area{font-size:14px;font-weight:400;line-height:14px;padding:5px 8px}${D} #view .ins-area{background:#505050;color:#5096eb}${D} #view .ins-area[class*="a-"]:not(.a-Sales){color:#fff}
/* dispatch day columns, office calendar button, storage aging cards */
@media(min-width:1280px){#view .dx-sch{grid-template-columns:clamp(240px,21.7vw,312px) minmax(0,1fr) clamp(240px,21.7vw,312px);gap:24px}#view .dx-th,#view .dx-row{grid-template-columns:208px 1fr}#view .dx-row{min-height:171px}}
#view .cx-rates tr{cursor:pointer}#view .cx-rates td>b,#view .cx-bk b{font-weight:500}#view .cx-rates th:first-child{width:25%}#view .cx-rates th:nth-child(2){width:22%}#view .cx-rates .cx-tag{display:inline-block;margin:0 6px 0 0}#view .cx-bk{display:inline-flex;align-items:center;gap:10px}#view .cx-bk i{width:134px;height:12px;border-radius:12px;background:var(--panel2);overflow:hidden}#view .cx-bk u{display:block;height:100%;background:#5096eb}#view .st-pill{border-radius:4px!important}
#view .cx-add{background:#65c87a!important;border-color:#65c87a!important;color:#fff!important;font-size:14px!important;line-height:21px!important;height:42px;min-height:42px!important}
/* customer profile: contacts and activity on the left (317), the rest on the right */
@media(max-width:700px){#view .cl-k{grid-template-columns:1fr 1fr!important;gap:16px 12px}#view .cl-k .cl-card{min-height:0;height:auto}}@media(min-width:981px){#view .cl-g{grid-template-columns:minmax(0,1fr) minmax(0,3fr);gap:16px}#view .cl-g>div:nth-child(2){order:-1}}#view .cl-g>div:nth-child(1)>.cl-card>h3{margin:-16px -20px 16px;padding:16px 20px;border-bottom:1px solid var(--line);min-height:63px}#view .cl-g>div:nth-child(2)>.cl-card>h3{font-weight:500}#view .cl-g .cl-card>p.mut{background:var(--panel2);font-size:12.8px;text-align:center;padding:57px 12px}#view .cl-tag{border-radius:4px;font-size:12px;font-weight:500;padding:3px 6px}
/* job page: Smart Moving stops the content at 1452 in the middle and runs the header bands full width */
#view .owrap{max-width:none}#view .owrap>*:not(.sh-band){max-width:1452px;margin-left:auto;margin-right:auto}#view .sh-band .sh-top{padding-left:max(24px,calc((100% - 1452px)/2));padding-right:max(24px,calc((100% - 1452px)/2))}@media(min-width:1500px){#view .sh-band .sh-tabs{padding-left:max(16px,calc((100% - 1452px)/2));padding-right:max(16px,calc((100% - 1452px)/2))}}
/* quick add menu: four boxes with an icon above the name */
#x_newmenu{width:340px;box-sizing:border-box;padding:0!important;display:grid;grid-template-columns:1fr 1fr;border:0!important;top:33px!important}#x_newmenu .btn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;height:100px;padding:0;text-align:center!important;font-size:16px;font-weight:300;line-height:24px;text-decoration:none}#x_newmenu svg{width:26px;height:26px}
@media(min-width:1600px){#view .st-wrap:has(>div+div){grid-template-columns:minmax(0,1fr) 326px}}
#view .owrap:has(.cl-g)>*:not(.sh-band){max-width:none}#view .owrap:has(.cl-g) .sh-band .sh-top{padding-left:24px;padding-right:24px}#view .owrap:has(.cl-g) .sh-band .sh-tabs{padding-left:16px;padding-right:16px}@media(max-width:980px){#view .cl-g{grid-template-columns:minmax(0,1fr)}}
/* job header and tab titles at Smart Moving's heights; profitability in one column */
@media(min-width:801px){#view .sh-l .sh-back{height:15px;display:flex;width:max-content}#view .sh-ct .btn{min-height:24px;height:24px;line-height:16px;padding:3px 8px}#view .sh-top{padding-bottom:17px}#view .sh-band .sh-tabs{padding-left:max(24px,calc((100% - 1452px)/2));padding-right:max(24px,calc((100% - 1452px)/2))}#view .owrap:has(.cl-g) .sh-band .sh-tabs{padding-left:24px;padding-right:24px}}
#view .jt-ph{padding:0 0 24px;min-height:36px}#view .pf{grid-template-columns:minmax(0,1fr);gap:24px}#view .pf .col{gap:24px}#view .pf .col:nth-child(2){display:grid;grid-template-columns:1fr 1fr;align-items:start}@media(min-width:901px){#view .pf .kp{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:800px){#view .pf .col:nth-child(2){grid-template-columns:minmax(0,1fr)}}
#view .pf .hd:has(>h2) .btn{min-height:45px;font-size:16px;font-weight:600;padding:9px 16px}#view .pf .hd .btn.sm{background:var(--accent-soft);border-color:transparent;color:var(--link);font-size:12px;font-weight:500;min-height:29px}#view .pf thead th{height:35px;padding:0 8px}#view .pf tr.tot td{font-weight:700}
/* lists with a side menu (leads, follow-ups, customers): Smart Moving's places and row heights */
#view .ll-ttl{display:inline-block;height:42px}@media(min-width:801px){${D} #view:has(>.ll-wrap){background:#121212}#view .ph:has(.ll-tot){height:75px!important;min-height:0!important;overflow:hidden}#view .ph:has(.ll-tot) h1{height:42px;line-height:42px;white-space:nowrap}#view:not(:has(>.subtabs)) .ph:has(.ll-tot){height:93px!important}#view .ph:has(.ll-tot)+.subtabs{height:60px!important}#view .ll-wrap{padding-top:0;margin-left:-3px;grid-template-columns:175px minmax(0,1fr);gap:16px}#view .ll-side{padding-top:56px}#view .ll-side button{margin-bottom:0;height:34px}#view .ll-bar{padding:0 0 16px;min-height:63px}#view:not(:has(>.subtabs)) .ll-sb input{width:272px}}
#view .ll-t th{padding-top:0!important;padding-bottom:0!important;height:45px!important;box-sizing:border-box;line-height:18px}#view .ll-t td{height:53px;padding-top:0;padding-bottom:0;box-sizing:border-box}#view .ll-t .ck{width:58px}
@media(max-width:800px){#view .ll-side button{flex:none;width:auto}}
#view .ll-dds{border:0;background-color:transparent;color:#306eba;font-size:16px;line-height:24px;width:auto;padding:0 20px 0 0;min-height:24px;height:24px;cursor:pointer}${D} #view .ll-dds{color:#6ba8ef}#view .fu-t{max-width:362px;overflow:hidden;text-overflow:ellipsis}#view .fu-t svg{width:16px;height:16px;color:#306eba;vertical-align:-3px;margin-right:6px}#view .fu-late{color:#e94b35}#view .fu-p{display:inline-flex;gap:8px;align-items:center}#view .fu-p b{font-weight:400}#view .fu-p .sx-cad{flex-wrap:nowrap}
/* estimate: four equal tiles, job tabs from the left edge, information rows */
@media(min-width:1101px){#view .smx .kpis{gap:14px}#view .smx .kpi{min-height:144px}#view .smx .kpi .ft{height:40px;box-sizing:border-box;white-space:nowrap;overflow:hidden}}#view .smx .jobtabs .jt{width:201px;box-sizing:border-box;padding:12px 16px;margin:0;flex:none;max-width:none}#view .smx .jobtabs .jt b{font-size:14px;font-weight:500;line-height:21px}#view .smx .jobtabs .jt span{font-size:12px;font-weight:500;line-height:18px}#view .smx .jobtabs .add{border-left:0;margin-left:0}
/* home: round account button, branch picker */
#top .xavb{border-radius:50%!important}#view .hm-brb,#top .hm-brb{font-size:14px;line-height:21px}
/* new lead panel */
@media(min-width:901px){#modal .mbox.nl-side{position:fixed;right:0;top:0;bottom:0;width:525px;border-radius:0;border:0;overflow:auto;padding:0 25px 25px;box-shadow:-1px 0 5px rgba(0,0,0,.4)}}#modal .nl-h{display:flex;justify-content:space-between;align-items:center;margin:-32px -32px 20px;min-height:62px;padding:16px 25px;box-sizing:border-box;background:#306eba;color:#fff}#modal .nl-side .nl-h{margin:0 -25px 20px;position:sticky;top:0;z-index:2}${D} #modal .nl-h{background:#5096eb}#modal .nl-h b{font-size:20px;font-weight:400;line-height:30px}#modal .nl-h a{color:#fff;font-size:20px;text-decoration:none}
/* customer profile is its own page in Smart Moving: no job tabs */
#view .owrap:has(.cl-g) .sh-tabs,#view .owrap:has(.cl-g) .sh-nf{display:none}
#view .smx .info .kv2{font-size:14px;line-height:21px;gap:4px 10px;grid-template-columns:112px minmax(0,1fr)}@media(max-width:1600px){#view .smx .kpi .ft a,#view .smx .kpi .ft button{letter-spacing:.9px}}@media(max-width:800px){:root #rail a.on,:root #rail .fold>a.on{color:#fff}}
/* part 7: calendars, tasks, tickets and dispatch */
#view .subtabs .tb-r{margin-left:auto;display:flex;align-items:center;gap:18px;align-self:center;white-space:nowrap}#view .subtabs .cj-tot{margin:0}
#view select.cj-f{border:0!important;background-color:transparent!important;box-shadow:none;font-size:16px;line-height:24px;height:auto;padding:4px 2px;color:#306eba;cursor:pointer;width:auto;max-width:220px;flex:none;field-sizing:content}${D} #view select.cj-f{color:#6ba8ef}#view .ph:has(.cj-f){gap:14px}
#view .cj-nav{margin:0 8px 0 0}#view .cal .day.off{opacity:1}#view .cal .cj-w{display:inline-flex;margin-left:8px}#view .subtabs .cx-add{font-size:14px!important;height:42px;min-height:42px;padding:9px 12px}#view .cx-legend{margin:14px 0 0}
#view:has(>.cx-rates){background:var(--d-rates,var(--bg))}${D} #view:has(>.cx-rates){background:#1e1e1e}#view .cx-rates th.r,#view .cx-rates td.r{text-align:right}#view .cx-rates .ro-v{display:inline-block;min-width:51px;color:#306eba;font-size:14px;line-height:21px}${D} #view .cx-rates .ro-v{color:#6ba8ef}#view .cx-rates .ro-v.mut{color:var(--muted)!important}
@media(min-width:901px){#view .tk-tiles{margin-top:31px}#view .tk-board{margin-top:19px}#view:has(#cs_score)>.filters{margin-top:33px}#view:has(#cs_score) .side>.vlist{margin-top:-17px}}#view .tk-board{grid-template-columns:repeat(3,minmax(0,1fr))}#view .tk-col h3 i,#view .tk-col.bad h3 i{background:#e6eaf0;color:#306eba}${D} #view .tk-col h3 i{background:#505050;color:#5096eb}#view .tk-tile.on{box-shadow:none}#view .tk-sw{height:47px}#view .tk-sw button{padding:0;width:38px;display:inline-flex;align-items:center;justify-content:center}#view .tk-sw button.on{background:#306eba}#view .tk-addbtn{min-width:128px;justify-content:center}#view .tk-b{display:inline-flex;gap:6px}
${D} #view:has(#cs_score){background:#121212}#view:has(#cs_score) .sv-due{color:inherit;font-weight:400}
#view .dx-tog{border:0;gap:0;overflow:visible}#view .dx-tog button{height:45px;border:1px solid #b0b0b0;border-radius:3px;color:var(--text)}#view .dx-tog button:first-child{width:68px;border-radius:3px 0 0 3px}#view .dx-tog button:last-child{width:63px;border-radius:0 3px 3px 0}${D} #view .dx-tog button{border-color:#e0e0e0;background:none}#view .dx-tog button.on{background:#306eba!important;border-color:#306eba;color:#fff}
#view .dx-grid .dx-r{align-self:stretch;justify-content:flex-end}#view .dx-r em{font-style:normal;font-weight:400;font-size:12px;line-height:18px;margin-right:auto;white-space:nowrap}#view .dx-r em.hv{visibility:hidden}#view .dx-c:hover em.hv{visibility:visible}@media(min-width:801px){#view .ph:has(.dx-tog){min-height:86px!important}}
#view .dx-tlin{min-width:calc(208px + var(--hrs)*70px)}#view .dx-ln{min-height:22px;margin:3px 0}#view .dx-ln+.dx-ln{margin-top:6px}#view .dx-sn .dx-ln{min-height:22px}#view .dx-th .n a{color:#6f6f6f}${D} #view .dx-th .n a{color:#b0b0b0}
@media(min-width:1280px){#view .dx-dbox{width:301px}#view .dx-dbox input{flex:1;width:auto!important}#view .dx-dbox button{font-size:22px;padding:0 9px}}#view .ph .dx-split .btn.sm{height:45px;font-size:16px;line-height:24px;padding:9px 10px;border-radius:3px 0 0 3px}#view .ph .dx-split .btn.sm:last-child{border-radius:0 3px 3px 0;width:33px;justify-content:center}#view .ph .btn.sm.dx-more{width:40px;height:47px;font-size:20px;background:none;border:1px solid var(--field,#b0b0b0);color:var(--text);justify-content:center}
#view .dx-rl{padding:15px 15px 8px}#view .dx-rc{min-height:83px;align-content:start}#view .dx-rc .a:not(:empty){grid-column:1/-1;justify-self:start;font-size:12px;font-weight:500;line-height:12px;padding:4px 6px;border-radius:4px;background:#fff;color:#212529;opacity:1;margin-top:4px}
@media(max-width:900px){#view .subtabs .tb-r:not(.keep){display:none}#view .cal .cj-w{margin-left:3px}#view .cal .cj-w svg{width:12px;height:12px}#view .cal .cj-d:has(.cj-w) .dw{display:none!important}#view .cal .day.today .dn{flex:none;width:24px;height:24px}#view .cal~.cx-legend{margin-bottom:0}#view .tk-board{grid-template-columns:1fr}#view .ph:has(.cj-f){flex-wrap:wrap}#view select.cj-f{font-size:14px}#view .dx-r em{display:none}}
/* part 8: accounting */
#view .ac-bar select.cj-f{font-size:16px;height:auto;padding:0 2px}#view .ac-bar{min-height:47px;margin:0;padding:0 0 17px}#view .ac-side{padding-top:55px}${D} #view:has(.ac-side):not(:has(.ac-one)){background:#121212}#view .ac-one .ac-t td{padding:14.4px 12px}#view .ac-foot{color:var(--muted)}
#view .acx .ac-ttl{min-height:36px}#view .acx .smx>.col:first-child{gap:24px}#view .acx .smx .ac-stack>.card:not(.ac-jstrip){padding:14px 24px}#view .ac-ovb .ac-btn{font-size:16px;line-height:24px;padding:9.500px 12px;min-height:45px}#view .ac-ovb .ac-btn.p{background:#306eba;border-color:#306eba}#view .acx .ov{align-items:center}
/* part 9: storage, service, reputation */
#view .xp-only{display:none}#view .st-cards.ag{margin-bottom:32px}#view .st-cards.ag .card{min-height:99px;padding:14px 20px}#view .st-cards.ag h4{font-size:20px;font-weight:500;margin:0 0 6px;line-height:30px}#view .st-ov{display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid var(--line);padding-top:6px}#view .st-ov span{font-size:12px;font-weight:500;line-height:14.4px}#view .st-ov b{font-size:19.2px;font-weight:600;line-height:28.8px;color:#306eba}
#view .st-sch{font-size:19.2px;font-weight:400;line-height:23px;margin:4px 0 25px}#view .st-sch span{font-size:12.8px;color:var(--text);opacity:.8;margin-left:8px}#view .st-charts h4 b{color:#306eba!important;font-weight:500}#view .st-charts h4 .mut{font-size:12px;font-weight:500;color:var(--text)}#view .st-sched>.st-sec{min-height:440px}
${D} #view .st-charts .card h4,${D} #view .st-sec .hd,${D} #view .st-ov{border-color:#505050}#view .st-cards+.filters{margin-bottom:17px}#view .tw td[colspan].mut{color:var(--text)}#view .subtabs .ac-lnk{font-size:14px;color:var(--link)}
#view .rpo-g{display:grid;grid-template-columns:minmax(0,309fr) minmax(0,464fr) minmax(0,498fr);gap:24px;margin:32px 0}#view .rpo-g2{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}#view .rpo-c{display:grid;gap:24px;grid-template-rows:140px 1fr}#view .rpo{background:var(--panel);border-radius:8px;padding:24px;min-width:0}#view .rpo-g>.rpo{min-height:370px;box-sizing:border-box}#view .rpo-g2>.rpo{min-height:368px;box-sizing:border-box}
#view .rpo header{display:flex;justify-content:space-between;gap:12px;margin-bottom:16px}#view .rpo h3{font-size:16px;font-weight:500;line-height:24px;margin:0}#view .rpo p{font-size:12px;line-height:18px;margin:2px 0 0;color:var(--muted)}#view .rpo header a{font-size:14px;white-space:nowrap}#view .rpo.k{padding:20px 24px}#view .rpo.k header{margin-bottom:6px}#view .rpo-v{font-size:24px;font-weight:500;line-height:36px}#view .rpo-v span{font-size:16px}
#view .rpo-b{display:grid;grid-template-columns:12px 1fr 32px;gap:10px;align-items:center;font-size:11px;line-height:15px;margin-bottom:8px}#view .rpo-b>div{height:8px;border-radius:4px;background:rgba(127,127,127,.25);overflow:hidden}#view .rpo-b i{display:block;height:8px;border-radius:4px}#view .rpo-b>:last-child{text-align:right}
#view .rpo-m{display:flex;align-items:flex-end;gap:8px;height:262px}#view .rpo-m>div{flex:1;min-width:0;text-align:center;font-size:11px}#view .rpo-m b{font-weight:400}#view .rpo-m i{display:block;background:#306eba;border-radius:3px 3px 0 0;min-height:2px;margin:4px auto 6px;max-width:28px}#view .rpo .rpo-e{text-align:center;font-size:14px;margin:90px 0 0;color:var(--text)}#view .rpo-s{display:grid;gap:22px}#view .rpo-s b{display:block;font-size:24px;font-weight:500;line-height:32px}#view .rpo-s span{font-size:14px;color:var(--muted)}
#view .rpo table{width:100%;border-collapse:collapse}#view .rpo:not(.t) :is(th,td){padding:10px 6px;border-bottom:1px solid var(--tline,var(--line));font-size:14px;background:none;height:auto}#view .rpo:not(.t) th{font-size:11px;font-weight:500}
#view .rpo-k{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:24px;margin:0 0 24px}#view .rpo.sc{border-radius:4px;min-height:150px;box-sizing:border-box}#view .rpo.sc p{font-size:16px;line-height:24px;color:var(--text);opacity:.8;margin:0}#view .rpo.sc .d{opacity:.5}#view .rpo.sc b{display:block;font-size:20px;font-weight:500;line-height:30px;margin:8px 0}#view .rpo.t{border-radius:4px}
@media(max-width:1100px){#view .rpo-g,#view .rpo-g2{grid-template-columns:1fr}#view .rpo-g2>.rpo{min-height:0}#view .rpo-k{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}#view .rpo-c{grid-template-rows:none}}
#view .stat .sv-i{position:absolute;right:16px;top:50%;margin-top:-8px;color:#5096eb;opacity:.9}#view .stat .sv-i svg{width:16px;height:16px;display:block}#view .stat:has(.sv-i){position:relative;min-height:118px;box-sizing:border-box}#view .sv-kb{border:0;background:none;color:var(--text);font-size:20px;line-height:20px;cursor:pointer;padding:0 8px;min-height:0}#view .sv-more[hidden]{display:none!important}#view .filters>input[data-chg=cff]{width:368px!important;height:37px;font-size:14px}
#view .jt-none{font-size:16px;line-height:24px;margin-bottom:14px;color:var(--text)}#view .jt-empty .jt-btn{font-size:12px;font-weight:500;line-height:18px;padding:8.500px 11px;min-height:37px}#view .jt-dd svg{display:inline}#view .jt-two .jt-ch{min-height:80px;box-sizing:border-box}${D} #view .jt-two .jt-ch{border-bottom-color:#e6e6e6}${D} #view .jt .jt-in{background:#2a2a2a}
#view .sx-g2 button{padding-left:8px}#view .sx-start p{font-size:14px;line-height:21px;margin:14px 0 0}#view .sx-search input:focus{border-color:#5096eb}#view .ins-list :is(td,th):first-child{width:73px;box-sizing:border-box;text-align:center}
@media(max-width:800px){#view .ac-wrap{grid-template-columns:minmax(0,1fr);gap:8px}#view .ac-side{padding:0}#view .ll-side button{min-width:0}#view .cal .day{min-height:104px;padding:5px 5px}#view .cal .cj-l{font-size:0}#view .cal .cj-l b{font-size:12px}#view .cal .day:nth-child(-n+7) .dw{font-size:10px}#view .cal .dn{font-size:15px}#view .cal .cj-m{display:none}#view .cal .cj-b .mut{font-size:10px}#view .cal .bar{height:5px}#view .dx-c{min-height:120px;padding:5px}#view .ph .btn{min-height:38px;padding:6px 10px;font-size:14px}}
@media(max-width:900px){
#top.hm-top>#mode,#top.hm-top>#themebtn,#top.hm-top>.mut.sml{display:none!important}
#top.hm-top{flex-wrap:nowrap}#top.hm-top.xsearch{flex-wrap:wrap}#top.hm-top>.sp{flex:1}
#top.hm-top #brand{font-size:0;gap:0!important}
${V} .ph h1,${V} .ins-head h1,.ll-ttl{font-size:26px;line-height:34px}
.ins-list td:nth-child(4){min-width:300px}
.ll-side{padding-top:0}.ll-wrap{min-height:0;align-content:start}
}
@media(max-width:700px){#top.hm-top #x_topbar .xib{min-width:34px;min-height:36px}${V} .smt-v{font-size:25px;line-height:30px}${V} .smt-i{width:38px;height:38px}${V} .smt-i svg{width:24px;height:24px}${V} .smo b{font-size:23px}}`;
document.head.appendChild(s);

/* menu names on hover; Marketing and Crew App open a small list of their pages, because those pages have no tab row of their own */
const FLY={marketing:1,crewapp:1};let tip=null,hide=0;
const pc=()=>innerWidth>700,off=()=>{clearTimeout(hide);if(tip){tip.remove();tip=null}};
function show(a){off();const f=a.closest(".fold"),k=f&&f.dataset.fold,name=(a.querySelector("span")||a).textContent.trim(),b=a.getBoundingClientRect();
  tip=document.createElement("div");tip.id="smtip";
  if(k&&FLY[k]){tip.className="fly";const h=document.createElement("b");h.textContent=name;tip.appendChild(h);
    f.querySelectorAll(".sub a").forEach(x=>{const n=x.cloneNode(true),i=n.querySelector("svg");if(i)i.remove();tip.appendChild(n)});
    tip.onmouseenter=()=>clearTimeout(hide);tip.onmouseleave=off;tip.onclick=()=>setTimeout(off,0)}
  else tip.textContent=name;
  document.body.appendChild(tip);const h=tip.offsetHeight;tip.style.left=(k&&FLY[k]?70:92)+"px";tip.style.top=Math.max(60,Math.min(innerHeight-h-8,k&&FLY[k]?b.top-6:b.top+(b.height-h)/2))+"px"}
document.addEventListener("mouseover",e=>{if(!pc()||!e.target.closest)return;const a=e.target.closest("#rail a");if(a){a.removeAttribute("title");if(!tip||tip._a!==a){show(a);tip._a=a}else clearTimeout(hide)}});
document.addEventListener("mouseout",e=>{const a=e.target.closest&&e.target.closest("#rail a");if(a&&!a.contains(e.relatedTarget)){clearTimeout(hide);hide=setTimeout(off,tip&&tip.className?250:0)}});
document.addEventListener("click",e=>{const a=pc()&&e.target.closest&&e.target.closest("#rail a[data-fold]");if(!a)return;const f=a.closest(".fold").querySelector(".sub a");if(f){e.preventDefault();e.stopPropagation();location.hash=f.getAttribute("href")}},true);

/* Dark mode for every module: many screens were written with fixed light colors (white boxes, black text, pale blue chips). Each such
   color becomes var(--d-xxx, <the same light color>), and the --d- names exist only in dark mode, so light mode stays exactly as it was
   and no rule changes its order or weight. Paper (invoices, contracts, email previews) is left white. */
const TOK={panel:"#1a1a1a",soft:"#2a2f3a",blue:"#0d1f35",green:"#12331c",orange:"#4a2915",red:"#3d1714",yellow:"#3d3520",purple:"#2a1a35",text:"#f5f5f5",mut:"rgba(255,255,255,.8)",dim:"rgba(255,255,255,.5)",
 tblue:"#5096eb",tgreen:"#7edc92",torange:"#ff9c64",tred:"#ff6b58",tyellow:"#ffdf80",tpurple:"#ba8fd0",line:"#3a4a5a",hair:"rgba(255,255,255,.1)",wash:"rgba(255,255,255,.05)"};
const ds=document.createElement("style");ds.textContent=D+":has(#app){"+Object.keys(TOK).map(k=>`--d-${k}:${TOK[k]}`).join(";")+"}";document.head.appendChild(ds);
const PAPER=/\.ivx|#smdocv|\.doc\b|\.sheet|\.paper|\.page\b|\.docpg|data-ui|\.mo\b|\.mo-|\.tt\b|\.tt-/,cv=document.createElement("canvas").getContext("2d");
function rgba(c){if(!c||/var\(|gradient|url|inherit|currentcolor|transparent|initial|none/i.test(c))return null;let m=c.match(/^rgba?\(([^)]+)\)$/);if(!m){cv.fillStyle="#000";cv.fillStyle=c;const h=cv.fillStyle;if(h[0]!=="#")return null;return [1,3,5].map(i=>parseInt(h.substr(i,2),16)).concat(1)}const v=m[1].split(/[\s,/]+/).map(Number);return [v[0],v[1],v[2],v[3]===undefined?1:v[3]]}
function hue(r,g,b){const x=Math.max(r,g,b),n=Math.min(r,g,b),d=x-n;if(!d)return 0;const h=x===r?((g-b)/d+6)%6:x===g?(b-r)/d+2:(r-g)/d+4;return h*60}
const tint=h=>h<18||h>=335?"red":h<42?"orange":h<68?"yellow":h<170?"green":h<250?"blue":"purple";
function tok(prop,c){const v=rgba(c);if(!v)return null;const [r,g,b,a]=v,l=(.2126*r+.7152*g+.0722*b)/255,sat=Math.max(r,g,b)-Math.min(r,g,b);
  if(prop==="background-color"){if(a<.5)return r+g+b<60&&a>0&&a<=.13?"wash":null;if(l<.8)return null;if(l>.995)return "panel";return sat<14||(l>.93&&sat<=12)?"soft":tint(hue(r,g,b))}
  if(prop==="color"){if(l>.62)return null;if(sat<48)return a<=.5?"dim":a<.8||l>.25?"mut":"text";return l<.55?"t"+tint(hue(r,g,b)):null}
  if(a<.5)return r+g+b<60&&a>0?"hair":null;return l>.72&&sat<40?"line":null}
const PR=["color","background-color","border-top-color","border-right-color","border-bottom-color","border-left-color"];
function conv(st){for(const p of PR){const v=st.getPropertyValue(p),t=v&&tok(p,v);if(t)st.setProperty(p,`var(--d-${t},${v})`,st.getPropertyPriority(p))}}
function walk(rs){for(const x of rs){if(x.cssRules&&x.cssRules.length&&!x.selectorText)walk(x.cssRules);else if(x.style&&x.selectorText&&!PAPER.test(x.selectorText))conv(x.style)}}
const seen=new WeakSet();
function sheets(){for(const e of document.querySelectorAll("style")){if(e===s||e===ds||!e.sheet||seen.has(e.sheet))continue;seen.add(e.sheet);try{walk(e.sheet.cssRules)}catch(_){}}}
const NOI=".doc,.ivx,#smdocv,[contenteditable],[data-cur='fleet'],[data-cur='tracker'],[data-cur='motivesetup']";
function inl(n){if(n.nodeType!==1||n.closest(NOI))return;const f=e=>{if(!e.closest(NOI))conv(e.style)};if(n.hasAttribute("style"))f(n);n.querySelectorAll("[style]").forEach(f)}
sheets();new MutationObserver(sheets).observe(document.head,{childList:true});
const watch=new MutationObserver(L=>{for(const m of L)m.addedNodes.forEach(inl);back()});let vw=null;
function view(){const v=document.getElementById("view");if(v&&v!==vw){vw=v;watch.disconnect();watch.observe(v,{childList:true,subtree:true});inl(v)}}

/* job page: "Back to ..." above the customer name, like Smart Moving */
let from=["home","Home"];
function back(){const r=(location.hash||"#home").slice(1).split("/")[0];const a=document.querySelector("#rail a.on:not(.sub a)");if(r!=="opp"&&r!=="inventory"&&typeof VIEWS!=="undefined"&&VIEWS[r]){const f=a&&a.querySelector("span");from=[r,f?f.textContent.trim():r]}
  const h=document.querySelector("#view .sh-l");if(h&&!h.querySelector(".sh-back")){const b=document.createElement("a");b.className="sh-back";b.href="#"+from[0];b.innerHTML="<i>\u2039</i>";b.append("Back to "+from[1]);h.prepend(b)}}

const now=()=>{for(const f of [window.crmTopBar,window.crmTopPatch])try{f&&f()}catch(_){}view()};
now();const r=document.getElementById("root");if(r)new MutationObserver(now).observe(r,{childList:true});
})();
