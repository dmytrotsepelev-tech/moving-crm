/* Sales tab, laid out like Smart Moving's job Sales tab (owner: Sales tab thread, branch claude/project-thread-o4s2ed).
   Activity comes from the Smart Moving copy (RPC crm_sm_sales: the newest copied batch, so it lists exactly what
   Smart Moving lists), plus the CRM's own notes/calls/texts/emails and RingCentral events that came in after the copy.
   Follow-ups: Smart Moving's copied follow-ups (tools/sm-sales-sync.js) plus the CRM's own (RPC crm_sales_tab).
   Nothing on this tab writes to Smart Moving. Loaded after sales.js; replaces tabSales. */
(function(){
const TZ="America/Los_Angeles";
const S={id:null,sm:null,tab:null,load:false,f:"all",comp:"note",cc:false,toEmail:null,dial:false,logcall:false,follow:false,fl:{},lg:{},full:false,menu:null};
const st=(fn,p)=>restCall(fn,{p},true);
const sapi2=(action,p)=>restCall("crm_sales",{action,p},true);
const esc2=s=>esc(s==null?"":String(s));
const D=t=>{if(!t)return "";const d=new Date(t);if(isNaN(d))return "";return d.toLocaleDateString("en-US",{timeZone:TZ,month:"2-digit",day:"2-digit",year:"numeric"})+" @ "+d.toLocaleTimeString("en-US",{timeZone:TZ,hour:"numeric",minute:"2-digit"})};
const monthOf=t=>{const d=new Date(t);return isNaN(d)?"":d.toLocaleDateString("en-US",{timeZone:TZ,month:"long"})+", "+d.toLocaleDateString("en-US",{timeZone:TZ,year:"numeric"})};
const ph=n=>{const d=String(n||"").replace(/\D/g,"").slice(-10);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(n||"")};
const phd=n=>{const d=String(n||"").replace(/\D/g,"").slice(-10);return d.length===10?`${d.slice(0,3)}-${d.slice(3,6)}-${d.slice(6)}`:String(n||"")};
const words=s=>String(s||"").replace(/([a-z])([A-Z])/g,"$1 $2").replace(/_/g," ").replace(/^./,c=>c.toUpperCase());
/* call recording player (like Smart Moving): the audio loads from RingCentral on the first Play and is kept after that */
function recPlayer(rec,dur){return rec?`<div class="st-recp"><button class="st-recb" data-act="strec" data-rec="${String(rec).replace(/[^0-9]/g,"")}" aria-label="Play call recording" title="Play call recording">&#9654;</button><div class="st-wave"></div><span class="st-rdur">${dur?mmss(dur):""}</span></div>`:""}
function rcRecFor(it){try{const t=new Date((it.a&&(it.a.at||it.a.date))||it.at||it.t||0).getTime();if(!t)return null;return ((typeof P!=="undefined"&&P.comms)||[]).find(c=>c.channel==="call"&&c.rec&&Math.abs(new Date(c.at).getTime()-t)<4*60000)||null}catch(_){return null}}
const mmss=s=>{s=Math.round(+s||0);return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0")};
const isAdmin=()=>BOOT&&BOOT.me&&BOOT.me.role==="admin";
const FUT=["CMET","Call","Email","Text","Other"];
const SVG={info:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 7.5v.01",more:"M12 5.5a1.5 1.5 0 1 0 0 .01M12 12a1.5 1.5 0 1 0 0 .01M12 18.5a1.5 1.5 0 1 0 0 .01",reply:"M10 9V5l-7 7 7 7v-4c5 0 8.5 1.6 11 5-1-5-4-10-11-11z",play:"M8 5v14l11-7z",
  cube:"M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10",caret:"M6 9l6 6 6-6",x:"M6 6l12 12M18 6L6 18",pin:"M14 3l7 7-3 1-4 4 1 5-2 1-4-5-5 5-1-1 5-5-5-4 1-2 5 1 4-4z",
  bold:"M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z",ital:"M10 5h8M6 19h8M14 5l-4 14",und:"M7 4v7a5 5 0 0 0 10 0V4M5 20h14",ul:"M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  ol:"M10 6h10M10 12h10M10 18h10M4 5h1v4M4 14h2l-2 3h2",link:"M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",clock:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  smile:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 14c1 1.500 2.400 2.300 4 2.300s3-.8 4-2.300M9 9.500v.01M15 9.500v.01",clip:"M20 11.500l-8.300 8.300a5 5 0 0 1-7-7L13 4.500a3.300 3.300 0 0 1 4.700 4.700l-8.300 8.200a1.600 1.600 0 0 1-2.300-2.300l7.600-7.600",full:"M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",circle:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",check:"M5 12l5 5L20 7",user:"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"};
const sv=(n,c)=>`<svg class="st-i${c?" "+c:""}" viewBox="0 0 24 24" aria-hidden="true"><path d="${SVG[n]||""}"/></svg>`;

const css=document.createElement("style");css.textContent=`
.st-wrap{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:16px;align-items:start}
@media(max-width:980px){.st-wrap{grid-template-columns:1fr}}
.st-i{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;vertical-align:middle;flex:none}
.st-i.f{fill:currentColor;stroke:none}
.st-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px}.st-head h2{margin:0;font-size:20px}
.st-chip{border:1px solid var(--line);background:var(--panel);border-radius:16px;padding:5px 12px;font-weight:600;font-size:13px;cursor:pointer;display:inline-flex;gap:6px;align-items:center;color:var(--text)}
.st-chip:hover{border-color:var(--link);color:var(--link)} .st-chip.on{background:var(--accent-soft);color:var(--link);border-color:transparent}
.st-split{display:inline-flex;position:relative}.st-split .btn{border-radius:6px 0 0 6px}.st-split .btn+.btn{border-radius:0 6px 6px 0;border-left:1px solid rgba(255,255,255,.35);padding:7px 8px}
.st-menu{position:absolute;z-index:60;background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.18);min-width:170px;padding:4px 0;right:0;top:calc(100% + 4px)}
.st-menu button{display:block;width:100%;text-align:left;background:none;border:0;padding:8px 14px;cursor:pointer;color:var(--text);font-size:14px}.st-menu button:hover{background:var(--panel2)}
.st-menu button.bad{color:var(--bad)}
.sh-band{background:var(--panel);border-bottom:1px solid var(--line);margin:-4px 0 14px;border-radius:8px 8px 0 0}
.sh-top{display:flex;gap:16px;align-items:flex-start;justify-content:space-between;padding:14px 18px 8px;flex-wrap:wrap}
.sh-name{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.sh-name>a{font-size:30px;line-height:1.15;color:#306eba;text-decoration:none;font-weight:400}
.sh-ed{background:none;border:0;cursor:pointer;color:#306eba;padding:2px}.sh-ed svg,.sh-ed .ic{width:15px;height:15px}
.sh-st{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--text)}.sh-dot{width:9px;height:9px;border-radius:50%;background:#21b573;display:inline-block}.sh-dot.bad{background:#e5484d}.sh-dot.gray{background:#9aa1ab}
.sh-ct{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px;font-size:13.5px}.sh-ct b{font-weight:700}
.sh-ppl{background:none;border:0;cursor:pointer;color:#306eba;padding:0;display:inline-flex}.sh-ppl svg,.sh-ppl .ic{width:16px;height:16px}
.sh-lnk{color:#306eba;text-decoration:none}.sh-lnk:hover{text-decoration:underline}
.st-menu a.st-mi{display:block;padding:8px 14px;color:var(--text);text-decoration:none;font-size:14px}.st-menu a.st-mi:hover{background:var(--panel2)}
.st-menu .ic,.st-menu svg{width:15px;height:15px;vertical-align:-2px;margin-right:6px}
.sh-nf{display:flex;gap:12px;align-items:flex-start;min-width:200px}.sh-nfi{color:#306eba;margin-top:12px}.sh-nfi svg,.sh-nfi .ic{width:20px;height:20px}
.sh-nfl{font-size:12px;color:var(--muted)}.sh-nfw{color:#306eba;text-decoration:none;font-size:14px}.sh-nfw b{font-weight:700}.sh-nfp{font-size:13.5px;margin-top:2px}
.sh-tabs{display:flex;gap:2px;padding:0 10px;background:var(--panel2);border-top:1px solid var(--line);overflow-x:auto}
.sh-tabs button{background:none;border:0;border-bottom:2px solid transparent;padding:9px 9px 7px;font-size:13px;font-weight:600;color:var(--text);cursor:pointer;white-space:nowrap}
.sh-tabs .sh-docs{margin-left:auto;display:inline-flex;align-items:center;gap:5px;color:#306eba!important}.sh-tabs button.on{border-bottom-color:#306eba;color:#306eba}.sh-tabs button.dim{color:var(--muted);font-weight:500}.sh-tabs button:hover{color:#306eba}
@media(max-width:700px){.sh-name>a{font-size:24px}.sh-top{padding:10px 12px 6px}.sh-nf{min-width:0}}
.btn.st-danger{background:var(--bad);border-color:var(--bad);color:#fff}
.st-comp{background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:var(--shadow);margin-bottom:14px}
.st-tabs{display:flex;border-bottom:1px solid var(--line)}.st-tabs button{flex:1;background:none;border:0;border-bottom:2px solid transparent;padding:11px 8px;font-weight:600;color:var(--muted);cursor:pointer;display:flex;gap:6px;justify-content:center;align-items:center}
.st-tabs button.on{color:var(--link);border-bottom-color:var(--link)}
.st-cb{padding:12px 14px}.st-cb textarea{min-height:58px;resize:vertical}
.st-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px}.st-sp{flex:1}
.st-to{display:flex;gap:6px;align-items:center;flex-wrap:wrap;border-bottom:1px solid var(--line);padding:0 0 8px;margin-bottom:8px}
.st-to>span:first-child{color:var(--muted);font-weight:600;min-width:28px}
.st-pill{color:var(--text);background:var(--panel2);border:1px solid var(--line);border-radius:14px;padding:3px 6px 3px 10px;display:inline-flex;gap:4px;align-items:center;font-size:13px}
.st-pill button{background:none;border:0;cursor:pointer;color:var(--muted);padding:0 2px;display:flex}
.st-to input{border:0;flex:1;min-width:140px;padding:4px}
.st-dd{position:relative;display:inline-block}
.st-tool{display:flex;gap:2px;border:1px solid var(--line);border-bottom:0;border-radius:6px 6px 0 0;padding:4px;background:var(--panel2)}
.st-tool button{background:none;border:0;border-radius:4px;padding:5px 6px;cursor:pointer;color:var(--text)}.st-tool button:hover{background:var(--panel)}
.st-ed{border:1px solid var(--line);border-radius:0 0 6px 6px;min-height:130px;padding:9px;outline:none;background:var(--panel)}
.st-ed:empty:before{content:attr(data-ph);color:var(--muted)}
.st-foot{display:flex;gap:18px;flex-wrap:wrap;padding:9px 14px;border-top:1px solid var(--line);background:var(--panel2);border-radius:0 0 8px 8px;font-size:13px;color:var(--muted)}
.st-foot b{color:var(--text)}
.st-filt{display:flex;gap:4px;flex-wrap:wrap;align-items:center;margin:10px 0 10px}
.st-month{font-weight:700;font-size:15px;margin:16px 0 8px}
.st-ev{display:flex;gap:12px;background:var(--panel);border:1px solid var(--line);border-left:4px solid var(--line);border-radius:8px;padding:12px 14px;margin-bottom:8px}
.st-ev.unr{border-left-color:#2f80ed}.st-ev.pin{position:relative}.st-pinb{position:absolute;right:-9px;top:-9px;width:22px;height:22px;border-radius:50%;background:#f2994a;color:#fff;display:flex;align-items:center;justify-content:center}
.st-av{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none;color:#fff}
.st-av .st-i{width:17px;height:17px}
.a-call{background:#2f80ed}.a-text{background:#8e5bd6}.a-email{background:#27a35a}.a-audit{background:#8a96a3}.a-note{background:#e3a008}.a-fu{background:#f2994a}
.st-bd{flex:1;min-width:0}.st-bd b{font-size:14px}.st-sub{color:var(--muted);font-size:13px;margin-top:2px}
.st-bd p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}
.st-r{display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex:none}
.st-when{font-size:12px;color:var(--muted);white-space:nowrap;text-transform:uppercase;letter-spacing:.02em}
.st-act{display:flex;gap:2px;position:relative}.st-act>button{background:none;border:0;cursor:pointer;color:var(--muted);padding:3px;border-radius:4px}.st-act>button:hover{background:var(--panel2);color:var(--text)}
.st-ok{color:#27a35a;font-size:13px;margin-top:4px}.st-bad{color:var(--bad);font-size:13px;margin-top:4px}
.st-subj{color:var(--muted);margin-top:4px;font-weight:600}
.st-clamp{max-height:7.5em;overflow:hidden}
.st-recp{display:flex;align-items:center;gap:10px;background:#f3f7fd;border-radius:6px;padding:6px 10px;margin-top:8px}
.st-recb{flex:0 0 auto;width:26px;height:26px;border-radius:50%;border:0;background:#0f2a4a;color:#fff;font-size:11px;line-height:26px;padding:0 0 0 2px;cursor:pointer}
.st-recb:disabled{opacity:.6;cursor:wait}
.st-wave{flex:1;height:22px;background:repeating-linear-gradient(90deg,#b9d3f5 0 2px,transparent 2px 5px);-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 35%,#000 65%,transparent 100%);mask-image:linear-gradient(180deg,transparent 0,#000 35%,#000 65%,transparent 100%)}
.st-rdur{font-size:11px;font-weight:600;color:#33475b;background:#fff;border-radius:4px;padding:1px 6px}
.st-recp audio{flex:1;min-width:0;width:100%;height:34px}.st-spd{display:inline-flex;gap:2px;flex:none}.st-spd button{border:1px solid #c9d6e6;background:#fff;color:#1f2a37;border-radius:4px;padding:2px 6px;font:inherit;font-size:11.5px;cursor:pointer}.st-spd button.on{background:#2f6db5;border-color:#2f6db5;color:#fff}
.st-rec{display:inline-flex;align-items:center;gap:4px;background:var(--panel2);border:1px solid var(--line);border-radius:14px;padding:3px 10px 3px 6px;font-size:13px;margin-top:8px;cursor:pointer;color:var(--text)}
.st-over{color:var(--bad);font-weight:700}
.st-fu .st-circ{background:none;border:0;cursor:pointer;color:var(--muted);padding:0;display:inline-flex;align-items:center;gap:6px;font-size:13px}
.st-fu .st-circ.done{color:#27a35a}
.st-card{background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:var(--shadow);padding:14px 16px;margin-bottom:14px}
.st-card h3{margin:0 0 10px;font-size:15px;display:flex;align-items:center;gap:8px}
.st-kv{display:grid;grid-template-columns:auto 1fr;gap:8px 12px;font-size:14px}.st-kv>span:nth-child(odd){color:var(--muted)}.st-kv>span:nth-child(even){text-align:left;overflow-wrap:anywhere}
.st-lnk{background:none;border:0;color:var(--link);cursor:pointer;font-weight:600;padding:0;display:inline-flex;align-items:center;gap:2px;text-align:left}
.st-pop{position:absolute;z-index:70;background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.2);width:260px;right:0;top:calc(100% + 4px);text-align:left}
.st-pop input{border:0;border-bottom:1px solid var(--line);border-radius:8px 8px 0 0;padding:9px 11px}
.st-pop .st-opts{max-height:260px;overflow:auto;padding:4px 0}.st-pop .st-opts button{display:block;width:100%;text-align:left;background:none;border:0;padding:7px 12px;cursor:pointer;color:var(--text)}
.st-pop .st-opts button:hover,.st-pop .st-opts button.on{background:var(--accent-soft);color:var(--link)}
.st-stop{display:flex;gap:10px;padding:8px 0;border-top:1px solid var(--line)}.st-stop:first-of-type{border-top:0}
.st-dot{width:10px;height:10px;border-radius:50%;margin-top:5px;flex:none;background:var(--link)}.st-dot.d{background:var(--bad)}
.st-det{display:grid;grid-template-columns:1fr 1fr;gap:10px}.st-det div{background:var(--panel2);border-radius:6px;padding:8px 10px}.st-det small{color:var(--muted);display:block}
.st-dr{position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.25);display:flex;justify-content:flex-end}
.st-drb{width:min(420px,100%);background:var(--panel);height:100%;display:flex;flex-direction:column;box-shadow:-8px 0 24px rgba(0,0,0,.2)}
.st-drh{display:flex;align-items:center;padding:16px 18px;border-bottom:1px solid var(--line)}.st-drh h2{margin:0;font-size:18px;flex:1}
.st-drc{padding:16px 18px;overflow:auto;flex:1;display:flex;flex-direction:column;gap:12px}.st-drc label{font-weight:600;font-size:13px;display:flex;flex-direction:column;gap:5px}
.st-drc label i{color:var(--bad);font-style:normal}
.st-drf{display:flex;justify-content:flex-end;gap:8px;padding:12px 18px;border-top:1px solid var(--line)}
.st-date{display:flex;gap:4px;align-items:center}.st-date button{background:none;border:0;cursor:pointer;color:var(--muted)}
.iv-k{display:flex;flex-wrap:wrap;gap:6px 26px;margin-top:8px;font-size:14px}.iv-k small{display:block;color:var(--muted);font-size:11.5px}
.iv-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px 20px;margin-top:8px}.iv-b{font-size:13px;line-height:1.5;min-width:0;overflow-wrap:anywhere}.iv-b ul{margin:2px 0 0;padding:0;list-style:none}
.iv-d{margin-top:8px;font-size:13px}.iv-d summary{cursor:pointer;color:var(--link);font-weight:600}.iv-d table{width:100%;border-collapse:collapse;margin-top:8px}.iv-d td,.iv-d th{text-align:left;vertical-align:top;padding:5px 8px 5px 0;border-bottom:1px solid var(--line);font-weight:400}.iv-d th{color:var(--muted);font-size:11.5px}
.st-pre{background:var(--panel2);border:1px solid var(--line);border-radius:6px;padding:12px;max-height:60vh;overflow:auto;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere}
.st-mc{display:flex;align-items:center;gap:8px;font-weight:700}.st-mc span.lg{background:#ffe01b;color:#241c15;border-radius:50%;width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;font-size:14px}
`;document.head.appendChild(css);

/* ---------- data ---------- */
async function load(force){
  const id=P.opp.id; if(S.load&&!force) return; S.load=true;
  try{const [sm,tb]=await Promise.all([st("crm_sm_sales",{id}).catch(()=>null),st("crm_sales_tab",{action:"get",opp_id:id}).catch(()=>null)]);const xd=window.salesXD?window.salesXD():await sapi2("opp_extra",{id}).catch(()=>null);
    if(P&&P.opp.id===id){S.id=id;S.sm=sm||{act:[],fu:[]};S.tab=tb||{tasks:[],marks:[]};S.xd=xd||(window.salesXD?null:{});S.at=Date.now();loadIb(id);if(ST.otab==="sales"&&$("#st-root"))draw();headRefresh()}}
  finally{S.load=false}
}
/* coming back to a job: a task may have been finished on another page meanwhile */
async function fresh(){const id=P.opp.id;S.at=Date.now();const tb=await st("crm_sales_tab",{action:"get",opp_id:id}).catch(()=>null);if(!tb||!P||P.opp.id!==id||S.id!==id||JSON.stringify(tb)===JSON.stringify(S.tab))return;S.tab=tb;headRefresh();const a=document.activeElement,b=$("#st_body"),r=$("#st-root");if(r&&!(a&&r.contains(a)&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)||a&&a.isContentEditable)&&!(b&&b.value)&&!$("#st_ed"))draw()}
/* which incoming messages are unread (one list for the whole office, crm_inbox): Mark Read and Mark UnRead on each of them */
async function loadIb(id,act,msg){for(let i=0;i<8&&window.crmIbx2===undefined;i++)await new Promise(r=>setTimeout(r,700));if(!window.crmIbx2)return;try{const d=await restCall("crm_inbox",{action:act||"state",p:{opp:id,id:msg||undefined}},!act);if(!P||P.opp.id!==id)return;const was=S.ib&&S.ib.id===id?S.ib.key:"";S.ib={id,un:new Set(d.unread_ids),all:new Set(d.in_ids),key:JSON.stringify([d.unread_ids,d.in_ids])};if((act||S.ib.key!==was)&&ST.otab==="sales"&&$("#st-root")){const b=$("#st_body"),e=$("#st_ed");if(act||!(b&&b.value)&&!e)draw()}}catch(e){if(act)fail(e)}}
const mark=(act,kind)=>(S.tab&&S.tab.marks||[]).find(m=>m.act===act&&m.kind===kind);
const uname=id=>(S.sm&&S.sm.users&&S.sm.users[id])||"";

function items(){
  const out=[],o=P.opp,sm=(S.sm&&S.sm.act)||[],synced=S.sm&&S.sm.act_synced;
  sm.forEach(a=>{
    const k=a.k==="created"||a.k==="edited"||a.k==="deleted"?"audit":a.k;
    out.push({src:"sm",id:a.id,k,at:a.at,a});
  });
  (P.activities||[]).forEach(a=>{if(a.kind==="task")return;const sys=a.kind==="status"||a.kind==="payment";if(!sys&&!["note","call","text","email"].includes(a.kind))return;out.push({src:"crm",id:a.id,k:sys?"sys":a.kind,at:a.kind==="call"&&callParts(a.body).at||a.created_at,c:a})});
  const smCalls=sm.filter(a=>a.k==="call"||a.k==="text").map(a=>+new Date(a.at));
  const legs=(P.comms||[]).filter(c=>c.channel!=="sms").map(c=>({c,t:+new Date(c.at)}));
  (P.comms||[]).forEach(c=>{const t=+new Date(c.at);const old=synced&&t<=+new Date(synced),end=t+(Number(c.dur??c.duration_sec)||0)*1000;
    /* before the last Smart Moving copy: only add what Smart Moving does not have (a hand-logged call is entered a few minutes after it ends) */
    if(old&&c.channel!=="sms"&&sm.some(a=>{const u=+new Date(a.at);return a.k==="call"&&u>t-120000&&u<end+600000}))return;
    /* a call placed from the CRM has two RingCentral legs (our phone in, the customer out): keep the customer leg */
    if(c.channel!=="sms"&&/^in/i.test(c.direction||"")&&legs.some(l=>l.c!==c&&/^out/i.test(l.c.direction||"")&&Math.abs(l.t-t)<15000))return;if(smCalls.some(x=>Math.abs(x-t)<180000))return;
    out.push({src:"rc",id:"rc:"+(c.id||c.at),k:c.channel==="sms"?"text":"call",at:c.at,r:c})});
  (S.inv||[]).forEach(v=>out.push({src:"inv",id:"inv:"+v.id,k:"inv",at:v.at,v}));
  return out.sort((x,y)=>new Date(y.at)-new Date(x.at));
}
/* inventory history (crm_inventory_history): who changed the list, what was added and removed, cubic feet and charges before and after */
async function loadInv(){const id=P.opp.id;try{for(let i=0;i<30&&typeof estSaving!=="undefined"&&estSaving;i++)await new Promise(r=>setTimeout(r,200));
  const L=await st("crm_inventory_history",{opp_id:id});if(!P||P.opp.id!==id)return;S.inv=L||[];S.invFor=id;if(ST.otab==="sales"&&$("#st-root"))draw()}catch(e){console.warn("inventory history",e)}}
const q1=n=>(Math.round(num(n)*10)/10).toLocaleString();
function invHtml(v){
  const chk=v.source==="crew_check",D0=v.diff||[],add=D0.filter(x=>num(x.q1)>num(x.q0)),rem=D0.filter(x=>num(x.q1)<num(x.q0)),siz=D0.filter(x=>num(x.q1)===num(x.q0));
  const li=(x,s)=>`<li>${s}${q1(Math.abs(num(x.q1)-num(x.q0)))} × ${esc2(x.n)} <span class="mut">(${esc2(x.room)}${num(x.q0)&&num(x.q1)?`, ${q1(x.q0)} → ${q1(x.q1)}`:""}${chk?"":", "+q1(num(x.c1??x.c0)*Math.abs(num(x.q1)-num(x.q0)))+" cu ft"})</span></li>`;
  const box=(t,c,L)=>L.length?`<div class="iv-b"><b style="color:${c}">${t} (${L.length})</b><ul>${L.join("")}</ul></div>`:"";
  if(chk)return `<div class="iv-g">${box("More than on the list","#1e8e3e",add.map(x=>li(x,"")))}${box("Not checked off","#c5221f",rem.map(x=>li(x,"")))}</div>${D0.length?"":'<div class="st-ok">Everything on the list was checked off.</div>'}`;
  const dv=num(v.cuft_after)-num(v.cuft_before),pr=num(v.total_after)-num(v.total_before),same=Math.abs(pr)<0.005,sg=n=>n>0?"+":n<0?"-":"";
  const lb=v.lines_before||[],la=v.lines_after||[],key=l=>l.id||String(l.label||"").replace(/\(.*\)/,"").trim(),B=new Map(lb.map(l=>[key(l),l])),A=new Map(la.map(l=>[key(l),l]));
  const byI=lb.length===la.length&&!lb.some(l=>l.id),ch=(byI?la.map((l,i)=>[lb[i],l]):[...new Set([...B.keys(),...A.keys()])].map(k=>[B.get(k),A.get(k)])).filter(([b,a])=>num(b&&b.amount)!==num(a&&a.amount));
  const list=rs=>(rs||[]).map(r=>[r,(r.items||[]).filter(i=>num(i.q)>0)]).filter(x=>x[1].length).map(([r,I])=>`<div><b>${esc2(r.name)}</b>: ${I.map(i=>`${q1(i.q)} × ${esc2(i.n)}`).join(", ")}</div>`).join("")||'<div class="mut">Empty</div>';
  return `<div class="iv-k"><div><small>Volume</small>${q1(v.cuft_before)} → <b>${q1(v.cuft_after)} cu ft</b> <span class="mut">(${sg(dv)}${q1(Math.abs(dv))})</span></div><div><small>Items</small>${q1(v.items_before)} → <b>${q1(v.items_after)}</b></div>
    <div><small>Price</small>${v.total_after==null?"Not priced yet":same?`<b>${money(v.total_after)}</b> <span class="mut">(no change)</span>`:`${money(v.total_before)} → <b>${money(v.total_after)}</b> <span class="mut">(${sg(pr)}${money(Math.abs(pr))})</span>`}</div></div>
   <div class="iv-g">${box("Added","#1e8e3e",add.map(x=>li(x,"+")))}${box("Removed","#c5221f",rem.map(x=>li(x,"-")))}${box("Size changed","#b06000",siz.map(x=>`<li>${esc2(x.n)} <span class="mut">(${esc2(x.room)}, ${q1(x.c0)} → ${q1(x.c1)} cu ft each)</span></li>`))}</div>
   <details class="iv-d"><summary>Old and new inventory${ch.length?" and charges":""}</summary>
    ${ch.length?`<table><tr><th>Charge</th><th>Before</th><th>After</th></tr>${ch.map(([b,a])=>`<tr><td>${esc2((a||b).label)}</td><td>${b?`${money(b.amount)}<div class="mut">${esc2(b.detail||"")}</div>`:"None"}</td><td>${a?`${money(a.amount)}<div class="mut">${esc2(a.detail||"")}</div>`:"None"}</td></tr>`).join("")}</table>`:""}
    <div class="iv-g"><div class="iv-b"><b>Previous inventory (${q1(v.cuft_before)} cu ft)</b>${list(v.rooms_before)}</div><div class="iv-b"><b>New inventory (${q1(v.cuft_after)} cu ft)</b>${list(v.rooms_after)}</div></div></details>`}
function followups(){
  const L=[];
  ((S.sm&&S.sm.fu)||[]).forEach(f=>{if(mark(f.id,"fuhide"))return;const dn=f.done||mark(f.id,"fudone");L.push({src:"sm",id:f.id,type:f.type||"Call",title:f.title,who:f.who,due:f.due,hasTime:!!f.dt,notes:f.notes,done:!!dn,rule:f.rule})});
  ((S.tab&&S.tab.tasks)||[]).forEach(t=>L.push({src:"crm",id:t.id,type:/^cmet$/i.test(t.type||"")?"CMET":/^todo$/i.test(t.type||"")?"To-do":words(t.type||"Call"),raw:t,title:t.title,who:t.who,due:t.ts||t.due,hasTime:!!t.ts,notes:t.notes,done:!!t.done,rule:t.rule}));
  return L.sort((a,b)=>String(a.due).localeCompare(String(b.due)));
}

/* ---------- rendering one activity like Smart Moving ---------- */
const OUTC=["No Answer","Busy","Wrong Number","Left Live Message","Left Voicemail","Connected","Number Disconnected"];
/* a call logged by hand is saved as "Outcome: notes" ("Not In Service" is the older name of Number Disconnected) */
function callParts(b){const s=String(b||""),o=[...OUTC,"Not In Service"].find(x=>s===x||s.startsWith(x+": "));const w=CALLT.exec(s),n=o?s.slice(o.length+2):s;return {out:o||"",note:w?n.replace(CALLT,"").trim():n,inb:!!w&&w[1]==="Inbound",at:w?ptAt(`${w[4]}-${w[2]}-${w[3]}`,h24(w[5])):null}}
/* a call that came in, or one from earlier, carries that in its own words at the end: "(Inbound call, 12/27/2026 at 2:00 PM)" */
const CALLT=/\s*\((Inbound|Outbound) call, (\d\d)\/(\d\d)\/(\d{4}) at (\d{1,2}:\d\d [AP]M)\)$/;
const h24=t=>{const m=/^(\d+):(\d\d) ([AP])M$/.exec(t);return String(+m[1]%12+(m[3]==="P"?12:0)).padStart(2,"0")+":"+m[2]},h12=(t,z)=>{const [h,m]=t.split(":");return (z?String(+h%12||12).padStart(2,"0"):+h%12||12)+":"+m+(+h<12?" AM":" PM")};
const nowT=()=>new Date().toLocaleTimeString("en-GB",{timeZone:TZ,hour:"2-digit",minute:"2-digit"}),nowD=()=>new Date().toLocaleDateString("en-CA",{timeZone:TZ});
/* a day and a time of day in San Diego, as a moment */
const ptAt=(d,t)=>{const u=Date.parse(d+"T"+t+":00Z");for(const h of [7,8]){const x=new Date(u+h*36e5);if(x.toLocaleTimeString("en-GB",{timeZone:TZ,hour:"2-digit",minute:"2-digit"})===t)return x.toISOString()}return new Date(u+288e5).toISOString()};
function kebab(it,opts){if(!opts.length)return "";const open=S.menu===it.id;
  return `<div class="st-act">${opts.some(o=>o[0]==="reply")?`<button data-act="streply" data-k="${it.k}" data-id="${esc2(it.id)}" title="Reply">${sv("reply")}</button>`:""}<button data-act="stmenu" data-id="${esc2(it.id)}" aria-label="More">${sv("more","f")}</button>
   ${open?`<div class="st-menu">${opts.map(o=>`<button data-act="stdo" data-do="${o[0]}" data-id="${esc2(it.id)}" data-k="${it.k}" class="${o[2]||""}">${o[1]}</button>`).join("")}</div>`:""}</div>`}
function evHtml(it){
  const o=P.opp,cust=o.customer_name||"customer",pin=mark(it.id,"pin");let av="audit",title="",sub="",body="",extra="",cls="",menu=[];
  if(it.src==="inv"){const v=it.v,w=esc2(v.by_name||"");av="cube";body=v.note||"";menu=[[pin?"unpin":"pin",pin?"Unpin":"Pin"]];extra=invHtml(v);
    title=v.source==="customer"?"Customer changed the inventory":v.source==="crew"?"Mover changed the inventory":v.source==="crew_check"?(v.sid==="unload"?"Movers checked the items at the drop-off":"Movers checked the items at loading"):"Inventory changed";
    sub=v.source==="customer"?`${w||esc2(cust)} saved the list from the customer link.`:v.source==="crew"?`${w} saved the list from the crew app.`:v.source==="crew_check"?`${w} counted ${q1(v.items_after)} of ${q1(v.items_before)} items.`:`${w||"The office"} changed the list on the estimate.`}
  const pinOpt=[pin?"unpin":"pin",pin?"Unpin":"Pin"];
  if(it.src==="inv"){/* drawn above */}
  else if(it.src==="sm"){const a=it.a;
    if(it.k==="audit"){const who=uname(a.byid)||a.by||"System User";title=esc2(who);body=a.body;
      if(/inventory/i.test(a.body||"")&&/submit|updat|unreview/i.test(a.body||"")){const rv=mark(it.id,"reviewed");extra=`<div class="st-sub">Status: ${rv?"Reviewed":"Unreviewed"}</div>`;if(!rv){cls="unr";menu=[["reviewed","Mark Reviewed"]]}av="cube"}
    }else if(it.k==="call"){av="call";title="Call";const by=a.by||uname(a.byid)||"API User";
      sub=a.ct==="Inbound"?`${esc2(by)} received a call from ${esc2(a.cust||cust)} ${esc2(ph(a.fno))}`:`${esc2(by)} made a phone call to ${esc2(a.cust||cust)} ${esc2(ph(a.tno))} via RingCentral`;
      const cn=mark(it.id,"callnote");body=cn?cn.value:a.body;
      extra=(a.out?`<div class="st-sub">Call Outcome: ${esc2(words(a.out))}</div>`:"")+(rcRecFor(it)?recPlayer(rcRecFor(it).rec,rcRecFor(it).dur||a.rdur||a.dur):"")+(a.rec&&!rcRecFor(it)?`<a class="st-rec" href="https://app.smartmoving.com/opportunities/${esc2(o.sm_opportunity_id)}/sales" target="_blank" rel="noopener" title="Plays in Smart Moving">${sv("play","f")} ${mmss(a.rdur||a.dur)}</a>`:"");
      menu=[pinOpt,["callnote","Edit"],["recsync","Sync missing recording"]];
    }else if(it.k==="text"){av="text";const out=!/^in/i.test(a.dir||"");title=out?"Outgoing SMS":"Incoming SMS";
      sub=out?`${esc2(a.fn||a.by||"You")} sent SMS to ${esc2(a.tn||cust)} (${esc2(phd(a.to))})`:`${esc2(a.fn||cust)} sent SMS to ${esc2(a.tn||"you")} (${esc2(phd(a.to))})`;body=a.body;
      if(a.files)extra=`<div class="st-sub">${a.files.length} attachment${a.files.length>1?"s":""}</div>`;menu=[pinOpt,["reply","Reply"]];
    }else if(it.k==="email"){av="email";title="Email";const out=!/^in/i.test(a.dir||"");
      sub=a.sys?`Tracked System Email sent to ${esc2(a.tn||"")} ${esc2(a.to||"")}`:out?`${esc2(a.by||a.fn||"You")} sent a tracked email to ${esc2(a.to||cust)}`:`${esc2(a.fn||a.f||cust)} sent an email to ${esc2(a.to||"you")}`;
      extra=(a.bnc?`<div class="st-bad">Bounced at ${D(a.bnc)}</div>`:a.opn?`<div class="st-ok">Opened at ${D(a.opn)}</div>`:a.dlv?`<div class="st-ok">Delivered at ${D(a.dlv)}</div>`:"")+(a.sub?`<div class="st-subj">${esc2(a.sub)}</div>`:"");
      body=(a.sub&&a.body&&String(a.body).trim().toLowerCase().startsWith(String(a.sub).trim().toLowerCase())?String(a.body).trim().slice(String(a.sub).trim().length).replace(/^\s+/,""):a.body)||(a.html?a.html.replace(/<style[\s\S]*?<\/style>/gi,"").replace(/<br\s*\/?>|<\/p>|<\/div>/gi,"\n").replace(/<[^>]+>/g,"").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\n{3,}/g,"\n\n").trim():"");
      if(a.files)extra+=`<div class="st-sub">${a.files.map(esc2).join(", ")}</div>`;menu=[pinOpt,["reply","Reply"]];
      if(a.info){title='Email <span class="chip gray" style="font-size:11px;padding:1px 7px;margin-left:6px" title="This email came straight to info@elitefurnituremoving.com and is not in Smart Moving">Sent straight to info@ · not in SM</span>';sub=`${esc2(a.fn||a.f||cust)} (${esc2(a.f||"")}) emailed info@elitefurnituremoving.com`}
    }else if(it.k==="note"){av="note";title="Note";sub=`${esc2(a.by||uname(a.byid)||"System User")} updated a note.`;body=a.body;menu=[pinOpt];}
    else{title=esc2(words(it.k));body=a.body}
  }else if(it.k==="sys"){title=esc2(it.c.created_by||"System User");body=it.c.body;
  }else if(it.src==="crm"){const c=it.c;av={note:"note",call:"call",text:"text",email:"email"}[it.k];
    title={note:"Note",call:"Call",text:"Outgoing SMS",email:"Email"}[it.k];
    sub={note:`${esc2(c.created_by||"You")} added a note.`,call:callParts(c.body).inb?`${esc2(c.created_by||"You")} received a call from ${esc2(cust)}`:`${esc2(c.created_by||"You")} logged a call with ${esc2(cust)}`,text:`${esc2(c.created_by||"You")} sent SMS to ${esc2(cust)} (${esc2(phd(o.phone))})`,email:`${esc2(c.created_by||"You")} sent an email to ${esc2(o.email||cust)}`}[it.k];
    if((it.k==="email"||it.k==="text")&&typeof window.crmEstVersion==="function")extra=window.crmEstVersion(c.id);
    body=c.body;if(it.k==="call"){const p=callParts(c.body),cn=mark(it.id,"callnote");if(p.out)extra=`<div class="st-sub">Call Outcome: ${esc2(p.out)}</div>`;body=cn?cn.value:p.note}
    menu=[pinOpt,...(it.k==="text"||it.k==="email"?[["reply","Reply"]]:it.k==="call"?[["callnote","Edit"]]:[]),["del","Delete","bad"]];
  }else{const r=it.r,inb=/^in/i.test(r.direction||"");av=it.k;
    if(it.k==="call"){title="Call";sub=inb?`${esc2(r.rep||"You")} received a call from ${esc2(cust)} ${esc2(ph(o.phone))}`:`${esc2(r.rep||"You")} made a phone call to ${esc2(cust)} ${esc2(ph(o.phone))} via RingCentral`;extra=(r.result?`<div class="st-sub">Call Outcome: ${esc2(words(r.result))}</div>`:"")+recPlayer(r.rec,r.dur);}
    else{title=inb?"Incoming SMS":"Outgoing SMS";sub=inb?`${esc2(cust)} sent SMS to ${esc2(r.line||"you")}`:`${esc2(r.rep||"You")} sent SMS to ${esc2(cust)} (${esc2(phd(o.phone))})`}
    const cn=it.k==="call"&&mark(it.id,"callnote");body=cn?cn.value:r.text;menu=[pinOpt,...(it.k==="text"?[["reply","Reply"]]:[["callnote","Edit"],["recsync","Sync missing recording"]])];}
  if((it.k==="text"||it.k==="email"||it.k==="call")&&S.ib&&S.ib.id===o.id&&S.ib.all.has(it.id)){const un=S.ib.un.has(it.id);if(un)cls="unr";menu=[...menu,[un?"read":"unread",un?"Mark Read":"Mark UnRead"]]}
  const long=String(body||"").length>420||String(body||"").split("\n").length>6;
  const icon={call:"phone",text:"sms",email:"mail",note:"note",audit:"user",cube:"cube"}[av];
  const ico=av==="cube"?sv("cube"):av==="audit"?sv("user"):ic(icon);
  return `<div class="st-ev ${cls}${pin?" pin":""}">${pin?'<span class="st-pinb" title="Pinned"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M8 3h8v2l-1 1v5l3 3v2h-5v5l-1 1-1-1v-5H6v-2l3-3V6L8 5z"/></svg></span>':""}<div class="st-av a-${av==="cube"?"audit":av}">${ico}</div><div class="st-bd"><b>${title}</b>${sub?`<div class="st-sub">${sub}</div>`:""}${extra}
    ${body?`<p class="${long?"st-clamp":""}">${esc2(body)}</p>${long?'<button class="st-lnk" data-act="stexp">Expand</button>':""}`:""}</div>
    <div class="st-r"><div class="st-when">${D(it.at)}</div>${kebab(it,menu)}</div></div>`;
}
function fuHtml(f){
  const over=!f.done&&f.due&&new Date(f.hasTime?f.due:String(f.due).slice(0,10)+"T23:59:59")<new Date();
  const when=f.hasTime?D(f.due):sdate(String(f.due).slice(0,10));
  const id="fu:"+f.id,open=S.menu===id;
  return `<div class="st-ev st-fu${over?" pin":""}">${over?`<span class="st-pinb" title="Overdue">${sv("clock")}</span>`:""}<div class="st-av a-fu" title="${esc2(f.type)}">${sv("clock")}</div><div class="st-bd"><b>Follow-up (${esc2(f.rule||f.type)})</b>
    <div><button class="st-circ${f.done?" done":""}" data-act="stfudone" data-src="${f.src}" data-id="${esc2(f.id)}" data-on="${f.done?1:0}">${f.done?sv("check"):sv("circle")} Follow-up ${f.done?"complete":"incomplete"}.</button></div>
    ${f.title?`<p class="st-fut">${esc2(f.title)}</p>`:""}${f.notes?`<p class="st-sub">${esc2(f.notes)}</p>`:""}</div>
    <div class="st-r"><div class="st-when">${over?'<span class="st-over">OVERDUE</span> ':""}${esc2(when)}</div>
     <div class="st-act"><button data-act="stmenu" data-id="${esc2(id)}" aria-label="More">${sv("more","f")}</button>${open?`<div class="st-menu">
      ${f.src==="sm"&&f.done?"":`<button data-act="stfuedit" data-src="${f.src}" data-id="${esc2(f.id)}">Edit</button>`}<button data-act="stfudel" data-src="${f.src}" data-id="${esc2(f.id)}" class="bad">Delete</button>
      <button data-act="stfudone" data-src="${f.src}" data-id="${esc2(f.id)}" data-on="${f.done?1:0}">${f.done?"Mark Incomplete":"Mark Complete"}</button></div>`:""}</div><div class="st-sub">Assigned to ${esc2(f.who||"")}</div></div></div>`;
}

/* ---------- composer ---------- */
function tplMenu(kind){const L=(SET.templates||[]).filter(t=>t.kind===kind);const open=S.menu==="tpl";
  return `<div class="st-dd"><button class="st-chip" data-act="stmenu" data-id="tpl">Apply Template ${sv("caret")}</button>${open?`<div class="st-menu" style="${kind==="note"?"right:0;left:auto":"left:0;right:auto"};max-height:300px;overflow:auto;min-width:240px">${L.length>6?`<div style="padding:8px 10px"><input type="search" placeholder="Search templates" aria-label="Search templates" data-ttq="#st-root [data-act=sttpl]" style="width:100%;box-sizing:border-box;padding:7px 9px"></div>`:""}${L.length?L.map(t=>`<button data-act="sttpl" data-q="${esc2(t.name+" "+(t.body||""))}" data-n="${esc2(t.name)}">${esc2(t.name)}</button>`).join(""):'<div class="mut sml" style="padding:8px 14px">No templates yet (Settings, Templates)</div>'}</div>`:""}</div>`}
function mySig(){const m=(typeof BOOT!=="undefined"&&BOOT&&BOOT.me)||{};return ((SET.signatures||{})[String(m.email||"admin").toLowerCase()])||{}}
function sigText(k){const s=mySig(),t=(k==="email"?s.email_sig:s.text_sig)||"";if(!t.trim())return "";try{return fillTags(t,docContext(oppFull(),SET,portalLink()||""),false)}catch(_){return t}}
/* @YourSignature in a template: the signature of the person who is signed in */
if(typeof docContext==="function"){const dc=docContext;docContext=function(){const c=dc.apply(this,arguments);if(c&&!("YourSignature" in c)){c.YourSignature="";const s=mySig();c.YourSignature=fillTags(s.email_sig||s.text_sig||"",c,false)}return c}}
function addSig(force){const s=mySig();if(!force&&s.auto===false)return;
  if(S.comp==="email"){const ed=$("#st_ed"),t=sigText("email");if(!ed||!t)return;if(!force&&ed.innerText.trim())return;if(force&&ed.innerText.includes(t.split("\n")[0]))return toast("The signature is already in this email");ed.innerText=(ed.innerText.trim()?ed.innerText.replace(/\s+$/,"")+"\n\n":"\n\n")+t}
  else if(S.comp==="text"){const b=$("#st_body"),t=sigText("text");if(!b||!t)return;if(!force&&b.value.trim())return;if(force&&b.value.includes(t))return toast("The signature is already in this text");b.value=(b.value.trim()?b.value.replace(/\s+$/,"")+"\n":"\n")+t;seg()}}
function sigChip(){return `<button class="st-lnk" data-act="stsig" title="Add your signature (set it under Signature)">Signature</button><button class="st-lnk" data-act="stsigedit" title="Edit your email and text signatures">Edit</button>`}
/* the line behind the tick, like SmartMoving's: Create a follow-up [Call] assigned to [person] for [Today] + add time */
const sel=(id,L,v,c,lab)=>`<select id="${id}" class="st-sel" data-chg="${c}" aria-label="${lab}">${L.map(x=>`<option value="${esc2(x[0])}" ${x[0]===v?"selected":""}>${esc2(x[1])}</option>`).join("")}</select>`;
const wday=d=>new Date(d+"T12:00:00Z").toLocaleDateString("en-US",{timeZone:"UTC",weekday:"long"}),HRS=[8,9,10,11,12,13,14,15,16,17].map(h=>String(h).padStart(2,"0")+":00");
const flSet=()=>{const f=S.fl,t=nowD();return {type:f.type||"Call",who:f.who||BOOT.me.name,day:f.day||t,date:f.day==="custom"?f.date||"":f.day||t,time:f.time||"",clock:f.time==="custom"?f.clock||"":f.time||""}};
function followChk(){const h=`<label class="chk"><input type="checkbox" id="st_follow" data-chg="stfollow" ${S.follow?"checked":""}> Create a follow-up</label>`;if(!S.follow)return h;
  const f=flSet(),t=nowD(),W=repNames(),D=[[t,"Today"],[addDays(t,1),"Tomorrow"],...[2,3,4,5,6].map(n=>addDays(t,n)).map(d=>[d,wday(d)]),["custom","Custom"]];
  return `<span class="st-fl">${h}${sel("fl_type",["Call","Email","Text"].map(x=>[x,x]),f.type,"stfl","Follow-up type")}<span>assigned to</span>${sel("fl_who",(W.includes(f.who)?W:[f.who,...W]).map(x=>[x,x]),f.who,"stfl","Assigned to")}<span>for</span>${sel("fl_day",D,f.day,"stfl","Day")}${f.day==="custom"?`<input type="date" id="fl_date" class="st-in" data-chg="stfl" min="${t}" value="${esc2(f.date)}" aria-label="Date">`:""}
   ${f.time?`<span>at</span>${sel("fl_time",[...HRS.map(x=>[x,h12(x)]),["custom","Custom"],["","No time"]],f.time,"stfl","Time")}${f.time==="custom"?`<input type="time" id="fl_clock" class="st-in" data-chg="stfl" value="${esc2(f.clock)}" aria-label="Time of day">`:""}`:'<button class="st-lnk" data-act="stfltime">+ add time</button>'}</span>`}
/* null: no tick. false: something is still missing, and the person was told */
function fuPlan(){if(!S.follow)return null;const f=flSet();if(!f.date){toast("Pick the day of the follow-up",true);return false}if(f.time==="custom"&&!f.clock){toast("Pick the time of the follow-up",true);return false}
  return {type:f.type,who:f.who,due:f.date,time:f.clock,title:f.type+" "+(P.opp.customer_name||"customer"),notes:""}}
async function fuMake(id,f){const here=()=>P&&P.opp&&P.opp.id===id;if(here()){S.follow=false;S.fl={}}
  try{const r=await st("crm_sales_tab",{action:"fu_create",opp_id:id,...f});BOOT_AT=0;if(here()&&S.id===id){S.tab=r;headRefresh();if($("#st-root"))draw()}toast("Follow-up created");return true}
  catch(e){fail(e);if(here()&&$("#st-root")){draw();drawer({...f,hasTime:!!f.time,due:f.time?ptAt(f.due,f.time):f.due})}return false}}
/* Log a Call: direction, outcome, day and time */
const lgSet=()=>{const l=S.lg,t=nowD();return {dir:l.dir||"Outbound",out:l.out||"",day:l.day||t,date:l.day==="custom"?l.date||"":l.day||t,time:l.time||"",clock:l.time==="custom"?l.clock||"":l.time||nowT()}};
function logTop(){const l=lgSet(),t=nowD(),D=[-3,-2,-1,0].map(n=>addDays(t,n)).map((d,i)=>[d,i===3?"Today":i===2?"Yesterday":wday(d)]);
  return `<div class="st-row st-lgt" style="margin-top:0">${sel("st_dir",[["Inbound","Inbound"],["Outbound","Outbound"]],l.dir,"stlg","Direction")}${sel("st_out",[["","Select an outcome"],...OUTC.map(x=>[x,x])],l.out,"stlg","Call outcome")}<span class="st-sp"></span>${sel("lg_day",[...D,["custom","Custom"]],l.day,"stlg","Day of the call")}${l.day==="custom"?`<input type="date" id="lg_date" class="st-in" data-chg="stlg" max="${t}" value="${esc2(l.date)}" aria-label="Date of the call">`:""}
   ${sv("clock")}${sel("lg_time",[["",h12(nowT(),1)],...HRS.map(x=>[x,h12(x,1)]),["custom","Custom"]],l.time,"stlg","Time of the call")}${l.time==="custom"?`<input type="time" id="lg_clock" class="st-in" data-chg="stlg" value="${esc2(l.clock)}" aria-label="Time of day of the call">`:""}<button class="st-lnk" data-act="stlogcall" aria-label="Close">${sv("x")}</button></div>`}
/* what was sent or saved is no longer a draft */
function sent(k,id){if(window.crmMail)window.crmMail.clear(k,id)}
/* the message went out while the person had already gone to another page or job: nothing on that screen may change, only the kept draft goes */
function goneFrom(nb,id,box,k,say){if(P&&P.opp&&P.opp.id===id&&(location.hash||"").slice(1)==="opp"&&$(box))return false;if(P&&P.opp&&P.opp.id===id)setBundle(nb);sent(k,id);toast(say);return true}
document.addEventListener("input",ev=>{if(window.crmMail&&ev.target.closest&&ev.target.closest(".st-comp"))window.crmMail.save(S.comp)});
function composer(){
  const o=P.opp,t=S.comp;
  let c="";
  if(t==="note") c=`<textarea id="st_body" placeholder="Note"></textarea>${S.follow?`<div class="st-row st-xt"><span class="st-sp"></span>${window.crmCallRow?window.crmCallRow():""}${tplMenu("note")}</div>`:""}<div class="st-row">${followChk()}<span class="st-sp"></span>${S.follow?"":(window.crmCallRow?window.crmCallRow():"")+tplMenu("note")}<button class="btn pri" data-act="stsave" data-k="note">Add Note</button></div>`;
  if(t==="email"){const to=S.toEmail==null?(o.email||""):S.toEmail;
    c=`<div class="st-to"><span>To:</span>${to?`<span class="st-pill">${esc2(o.customer_name||"")} &lt;${esc2(to)}&gt;<button data-act="sttoclear" aria-label="Remove">${sv("x")}</button></span>`:""}<input id="st_to" placeholder="Type an email" data-chg="stto" aria-label="${to?"Another address (goes in Cc)":"To"}">${tplMenu("email")}${sigChip()}</div>
     <div class="st-to"><span>Subject:</span><input id="st_subj" placeholder="Type a subject" aria-label="Subject">${S.cc?"":'<button class="st-lnk" data-act="stcc">Add Cc</button>'}</div>
     ${S.cc?`<div class="st-to"><span>Cc:</span><input id="st_cc" placeholder="Type an email" aria-label="Cc"></div>`:""}
     <div class="st-tool">${[["bold","bold","Bold"],["italic","ital","Italic"],["underline","und","Underline"],["insertOrderedList","ol","Ordered List"],["insertUnorderedList","ul","Unordered List"],["createLink","link","Insert Link"]].map(b=>`<button data-act="stfmt" data-c="${b[0]}" title="${b[2]}" aria-label="${b[2]}">${sv(b[1])}</button>`).join("")}<span class="st-dd"><button data-act="stemo" title="Emoticons" aria-label="Emoticons">${sv("smile")}</button></span>${window.crmMail?`<button data-act="mfpick" title="Attach" aria-label="Attach">${sv("clip")}</button>`:""}<button data-act="stfull" title="Fullscreen" aria-label="Fullscreen">${sv("full")}</button></div>
     <div id="st_ed" class="st-ed" contenteditable="true" data-ph="Type something"></div>${window.crmMail?window.crmMail.html():""}
     <div class="st-row">${followChk()}<span class="st-sp"></span><button class="btn" data-act="stlog" data-k="email" title="Saves this email to the activity list">Log as Sent</button><button class="btn pri" data-act="stsendmail" title="Sends this email to the customer from info@elitefurnituremoving.com and saves it to the activity list">Send Email</button></div>`}
  if(t==="call"&&S.logcall)c=logTop()+`<textarea id="st_body" placeholder="Describe the call" style="margin-top:10px"></textarea>
     <div class="st-row">${followChk()}<span class="st-sp"></span><button class="btn pri st-pale" data-act="stsave" data-k="call" ${S.lg.out?"":"disabled"}>Log Call</button></div>`;
  else if(t==="call"){c=`<div class="st-row" style="margin-top:0">${o.phone?`<button class="st-chip" data-act="sxcall">${ic("phone")} Call ${esc2(o.customer_name||"customer")}</button>`:""}<button class="st-chip${S.dial?" on":""}" data-act="stdial">${ic("phone")} Dial Number</button>${window.crmCallRow?window.crmCallRow():""}<span class="st-sp"></span><button class="st-lnk" data-act="stlogcall">Log a Call</button></div>
     ${S.dial?`<div class="st-row"><input id="st_dial" type="tel" placeholder="Phone number" style="max-width:220px"><button class="btn sm" data-act="stdialgo">Call</button></div>`:""}
     <textarea id="st_body" placeholder="Call Notes..." style="margin-top:10px"></textarea>
     <div class="st-row">${followChk()}<span class="st-sp"></span><button class="btn pri st-pale" data-act="stfucall" ${S.follow?"":"disabled"}>Create Follow-up</button></div>`}
  if(t==="text"){const stop=textStop();c=`${stop?`<div class="banner bad" style="margin:0 0 10px">This customer texted STOP on ${sdate(stop.slice(0,10))}. Texts are blocked until they text START. Call or email instead.</div>`:""}<div class="st-to"><span>To:</span>${o.phone?`<span class="st-pill">${esc2(o.customer_name||"")} &lt;${esc2(ph(o.phone))}&gt;</span>`:'<span class="mut">No phone number on this job</span>'}<span class="st-sp"></span>${tplMenu("text")}${sigChip()}</div>
     <textarea id="st_body" placeholder="Message" data-inp="stseg"></textarea>
     <div class="st-row">${followChk()}<span class="st-sp"></span><span class="mut" id="st_seg">Number of SMS segments: 0</span><button class="btn" data-act="stopensms" title="Opens your texting app with this message">Open in Texting App</button>${typeof window.crmLaterBtn==="function"&&!stop?window.crmLaterBtn(o):""}<button class="btn pri" data-act="stsms" ${o.phone&&!stop?"":"disabled"} title="Sends this text through RingCentral from (619) 731-0745">Send Text</button></div>${typeof window.crmLaterStrip==="function"?window.crmLaterStrip(o):""}`}
  return `<div class="st-comp${S.full&&t==="email"?" st-full":""}"><div class="st-tabs">${[["note","Note","note"],["email","Email","mail"],["call","Call","phone"],["text","Text","sms"]].map(x=>`<button class="${t===x[0]?"on":""}" data-act="stcomp" data-t="${x[0]}">${ic(x[2])}${x[1]}</button>`).join("")}</div><div id="fd_box">${window.crmFuStrip?window.crmFuStrip():""}</div><div class="st-cb">${c}</div>${footer()}</div>`;
}
/* same rule as crm_text_stopped() in the database, which refuses the send: the message is only the stop word, and START lifts it */
function textStop(){const L=(P.comms||[]).filter(e=>e.channel==="sms"&&e.direction==="Inbound"&&/^[^a-z]*(stop|stop ?all|unsubscribe|opt ?out|stop texting( me)?|start|unstop)[^a-z]*$/i.test(e.text||"")).sort((a,b)=>String(b.at).localeCompare(String(a.at)))[0];
  return L&&!/^[^a-z]*(start|unstop)/i.test(L.text)?String(L.at):""}
function footer(){const L=items(),
  /* Dec 22, 2026: a call that was dialed through RingCentral and also logged by hand is one call, not two */
  dial=L.filter(x=>x.k==="call"&&x.src!=="crm").map(x=>[+new Date(x.at),(Number(x.r&&(x.r.dur??x.r.duration_sec))||0)*1000]),
  n=k=>L.filter(x=>x.k===k&&!(k==="call"&&x.src==="crm"&&dial.some(([t,d])=>{const u=+new Date(x.at);return u>t-120000&&u<t+d+600000}))).length,o=P.opp,nowPT=new Date(new Date().toLocaleString("en-US",{timeZone:TZ})),days=o.service_date?Math.trunc((pd(o.service_date)-nowPT)/864e5):null;
  return `<div class="st-foot"><span>${ic("phone")} <b>${n("call")}</b> Calls</span><span>${ic("sms")} <b>${n("text")}</b> Texts</span><span>${ic("mail")} <b>${n("email")}</b> Emails</span><span>${ic("cal")} ${days==null?"No move date":days<0?`<b>${-days}</b> Days Since Move`:`<b>${days}</b> Days Until Move`}</span></div>`}

/* ---------- right column ---------- */
function pop(key,label,list,cur,saver){const open=S.menu==="pop:"+key;
  return `<span class="st-dd"><button class="st-lnk" data-act="stmenu" data-id="pop:${key}">${esc2(cur||label)} ${sv("caret")}</button>${open?`<div class="st-pop" data-pop="${key}"><input placeholder="${label==="--"?"Search people":"Search "+esc2(label.toLowerCase())}" data-inp="stpopq" autocomplete="off"><div class="st-opts">${list.map(v=>`<button class="${v===cur?"on":""}" data-act="stpick" data-s="${saver}" data-v="${esc2(v)}">${esc2(v)}</button>`).join("")||'<div class="mut sml" style="padding:8px 12px">Nothing to choose</div>'}</div></div>`:""}</span>`}
/* Dec 29, 2026: a signed contract is seen on the job without opening Documents: who signed, when, one click to the signed copy */
function conRow(){const k=typeof window.contractSigned==="function"?window.contractSigned():null,o=P.opp,ask=Object.entries((o.extra||{}).sig_req||{}).filter(([d])=>/contract$/.test(d)).map(x=>x[1]).sort((a,b)=>String(b.at).localeCompare(String(a.at)))[0];
  const f=t=>new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"numeric",day:"numeric",hour:"numeric",minute:"2-digit"});
  if(typeof window.crmContractRow==="function")return window.crmContractRow(P,k,ask); /* finish.js: started, finished, completed, cleared */
  return k?`<span>Contract</span><span><a href="#" data-act="docview" data-sig="${esc2(k.id)}" style="color:#1b7a34;font-weight:600">Signed ${esc2(f(k.signed_at))}</a><br><small>by ${esc2(k.signed_name||"")}</small></span>`
   :ask?`<span>Contract</span><span style="color:#b54708;font-weight:600">Not signed yet<br><small style="font-weight:400">sent ${esc2(f(ask.at))}</small></span>`:""}
function infoCard2(){
  const o=P.opp,ex=o.extra||{},I=(P.smx&&P.smx.info)||{},due=num(o.actual_total??o.est_total)+depFee()-num(o.payments_total);
  const typ=/inter/i.test(o.move_type||"")?"Interstate":/intra|long/i.test(o.move_type||"")?"Intrastate":"Local";
  return `<div class="st-card"><h3>${sv("info")}Information</h3><div class="st-kv">
   <span>Quote Number</span><span>${o.quote_number}</span>
   <span>Service Type</span><span>${esc2(o.service_type||"Moving")}</span>
   <span>Service Date</span><span>${o.service_date?sdate(o.service_date):"--"}</span>
   <span>Move Size</span><span>${esc2(o.move_size||"--")}</span>
   <span>Branch</span><span>${pop("branch","Branch",["San Diego","San Jose"],String(ex.branch||(/san jose/i.test(I.branch||"")?"San Jose":"San Diego")).replace(/\s*\(National City\)/i,""),"x:branch")}</span>
   <span>Opportunity Type</span><span>${typ}</span>
   <span>Source</span><span>${pop("source","Source",crmSources(),o.source,"source")}</span>${o.source==="Affiliate"?`
   <span>Affiliate</span><span><button class="st-lnk" data-act="staff">${esc2((ex.affiliate||{}).name||"Pick an affiliate")} ${sv("caret")}</button></span>`:""}
   <span>Assigned To</span><span>${pop("rep","Assigned To",repNames(),o.sales_rep,"sales_rep")}</span>
   <span>Estimator</span><span>${pop("est","--",repNames(),ex.estimator||I.estimator||"",'x:estimator')}</span>
   <span>Move Coordinator</span><span>${pop("coord","--",repNames(),ex.coordinator||ex.move_coordinator||I.coordinator||"",'x:coordinator')}</span>
   <span>Lead Status</span><span>${pop("ls","Lead Status",lines(SET.lead_statuses),o.lead_status||I.leadStatus,"lead_status")}</span>
   ${conRow()}<span>Outstanding Balance</span><span>${due>0.005&&["booked","completed","closed"].includes(o.status)?money(due):"--"}</span></div></div>`;
}
function stopsCard2(){const o=P.opp,x=(o.extra||{}).stops||{};
  const det=(p,k)=>{const e=x[k]||{};return [o[p+"_type"]||"",(num(e.flights)||0)+" flights of stairs",e.elevator?"Elevator":""].filter(Boolean).join(" • ")};
  /* the whole address (street, city, state, ZIP), the same line the Estimate tab shows */
  const full=p=>{try{const L=window.crmStopList?window.crmStopList(o):[],s=L.find(z=>z.k===p);if(s&&window.crmStopAddress)return window.crmStopAddress(s)}catch(_){}return ""};
  const a=p=>esc2(String(full(p)||o[p+"_address"]||[o[p+"_city"],o[p+"_zip"]].filter(Boolean).join(", ")||"Not entered").replace(/(^|[\s,])([a-z])(?=[a-z])/g,(m,q,ch)=>q+ch.toUpperCase()));
  return `<div class="st-card"><h3>${ic("pin")}Stops<span class="st-sp"></span><button class="st-lnk" data-act="editstops">${ic("edit")}</button></h3>
   <div class="st-stop"><span class="st-dot"></span><div><div class="mut sml">Origin Address</div><div data-act="editstops" title="Click to change this address" style="cursor:pointer">${a("origin")}</div><div class="mut sml">${esc2(det("origin","origin"))}</div></div></div>
   <div class="st-stop"><span class="st-dot d"></span><div><div class="mut sml">Destination Address</div><div data-act="editstops" title="Click to change this address" style="cursor:pointer">${a("dest")}</div><div class="mut sml">${esc2(det("dest","dest"))}</div></div></div></div>`}
function detailsCard(){const c=CALC||{},o=P.opp;
  return `<div class="st-card"><h3>${ic("truck")}Opportunity Details</h3><div class="st-kv"><span>Volume (cuft)</span><span>${Math.round(num(c.vol||o.volume)).toLocaleString()}</span><span>Weight (lbs)</span><span>${Math.round(num(c.weight)||num(c.vol||o.volume)*7).toLocaleString()}</span>
   <span>Crew</span><span class="st-crew"><span title="Trucks">${ic("truck")} ${num(c.trucks||o.trucks)||0}</span><span title="Movers">${sv("user")} ${num(c.men||o.crew)||0}</span></span></div></div>`}
function mailCard(){const xd=window.salesXD?window.salesXD():S.xd,o=P.opp,m=xd&&xd.mailchimp;
  return `<div class="st-card"><div class="st-mc"><span class="lg">✉</span>Mailchimp<span class="st-sp"></span>${m?`<span class="chip${m.status==="subscribed"?"":" gray"}">${esc2(words(m.status))}</span>`:""}</div>
   <div class="mut sml" style="margin-top:8px">${!o.email?"No email on this job.":!xd?"Loading…":!m?"Not on the Mailchimp list.":xd.mailchimp_synced?"Last Synced "+D(xd.mailchimp_synced):""}</div>
   ${o.email?`<button class="btn sm" data-act="mclog" style="margin-top:10px">View email log</button>`:""}${o.email&&m&&m.status==="subscribed"?` <button class="btn sm" data-act="mcunsub" style="margin-top:10px;color:#e8811d;border-color:#e8811d">Unsubscribe</button>`:""}</div>`}
/* only takes a person off the marketing list, never puts one back: that is for the customer to do */
ACT.mcunsub=async el=>{const o=P.opp;if(!confirm(`Unsubscribe ${o.email} from your Mailchimp emails? They get no more campaigns or automatic series. Emails you send from this job still go out.`))return;el.disabled=true;
  try{if(SESS&&SESS.expires_at-Date.now()<60000)await refreshSess();const r=await fetch(CFG.url+"/functions/v1/mc-sync?do=unsub",{method:"POST",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/json"},body:JSON.stringify({opp:o.id})}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||"Mailchimp did not answer");
    const xd=window.salesXD?window.salesXD():S.xd;if(xd&&xd.mailchimp&&P&&P.opp&&P.opp.id===o.id){xd.mailchimp.status="unsubscribed";const c=el.closest(".st-card");if(c)c.outerHTML=mailCard()}toast(o.email+" is unsubscribed")}catch(e){el.disabled=false;fail(e)}};
/* Mailchimp log: every email Mailchimp sent this customer, with opens and clicks; click a row to read that email */
const MCL={opp:null,rows:null,note:"",open:{},mail:{}};
const mcGet=async q=>{if(SESS&&SESS.expires_at-Date.now()<60000)await refreshSess();const r=await fetch(CFG.url+"/functions/v1/mc-activity?"+q,{headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token}});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||"Mailchimp did not answer");return j};
const MCT={sent:["Sent","#2f6db5"],open:["Opened","#2e9d48"],click:["Clicked","#7b4fc4"],bounce:["Bounced","#c8453a"],unsub:["Unsubscribed","#c8453a"],generic_signup:["Added to the list","#7a8594"],marketing_permission:["Permission changed","#7a8594"],note:["Note","#7a8594"],conversation:["Reply","#e8811d"],ecomm:["Order","#7a8594"],event:["Event","#7a8594"]};
function mcDraw(){const o=P.opp,R=MCL.rows;
  const cnt=t=>(R||[]).filter(x=>x.type===t).length;
  const body=!R?'<p class="mut">Loading from Mailchimp…</p>':!R.length?`<p class="mut">${esc2(MCL.note||"Mailchimp has nothing for this email yet.")}</p>`
   :`<div class="st-det" style="grid-template-columns:repeat(3,1fr);margin-bottom:12px"><div><small>Emails sent</small><b>${cnt("sent")}</b></div><div><small>Opened</small><b>${cnt("open")}</b></div><div><small>Clicked</small><b>${cnt("click")}</b></div></div>
     <div style="max-height:60vh;overflow:auto">${R.map((x,i)=>{const t=MCT[x.type]||[x.type,"#7a8594"],ml=x.campaign_id&&MCL.mail[x.campaign_id],op=MCL.open[i];
      return `<div style="border-bottom:1px solid var(--line);padding:9px 2px"><div style="display:flex;gap:10px;align-items:baseline;${x.campaign_id?"cursor:pointer":""}" ${x.campaign_id?`data-act="mcmail" data-i="${i}"`:""}>
        <span style="flex:none;min-width:92px;font-weight:600;color:${t[1]}">${esc2(t[0])}</span><span style="flex:1;min-width:0"><b>${esc2((ml&&ml.subject)||x.subject||x.title||"")}</b>${x.url?`<div class="sml mut" style="overflow-wrap:anywhere">Link: ${esc2(x.url)}</div>`:""}</span><span class="sml mut" style="flex:none">${esc2(D(x.at))}</span>${x.campaign_id?`<span class="sml" style="flex:none;color:var(--accent)">${op?"hide":"read"}</span>`:""}</div>
        ${op?`<div style="margin:8px 0 2px;padding:10px 12px;background:var(--panel2);border-radius:6px;white-space:pre-wrap;font-size:12.5px;overflow-wrap:anywhere">${ml?(ml.error?esc2(ml.error):esc2(ml.body||"")):"Loading the email…"}</div>`:""}</div>`}).join("")}</div>`;
  modal(`<h2>Mailchimp log</h2><p class="sml mut" style="margin:2px 0 12px">${esc2(o.customer_name||"")} · ${esc2(o.email||"")}. Emails are shown as Mailchimp sent them; names like *|FNAME|* are filled in with the customer's own details when it sends.</p>${body}<div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`,true)}
ACT.mclog=async()=>{const o=P.opp;if(MCL.opp!==o.id)Object.assign(MCL,{opp:o.id,rows:null,note:"",open:{}});mcDraw();if(MCL.rows)return;
  try{const j=await mcGet("opp="+encodeURIComponent(o.id));if(MCL.opp!==o.id)return;MCL.rows=j.activity||[];MCL.note=j.note||""}catch(e){MCL.rows=[];MCL.note=e.message}if($("#modal.open"))mcDraw()};
ACT.mcmail=async el=>{const i=+el.dataset.i,x=(MCL.rows||[])[i];if(!x||!x.campaign_id)return;MCL.open[i]=!MCL.open[i];mcDraw();if(!MCL.open[i]||MCL.mail[x.campaign_id])return;
  try{MCL.mail[x.campaign_id]=await mcGet("opp="+encodeURIComponent(P.opp.id)+"&mail="+encodeURIComponent(x.campaign_id))}catch(e){MCL.mail[x.campaign_id]={error:e.message}}if($("#modal.open"))mcDraw()};
function relCard(){const R=P.related||[];return R.length?`<div class="st-card"><h3>Other quotes for this customer</h3>${R.map(r=>`<div class="line" data-act="open" data-id="${r.id}" style="cursor:pointer"><span>#${r.quote_number} ${bdg(r.status)}<small> ${r.service_date?sdate(r.service_date):""}</small></span><span>${money0(r.actual_total??r.est_total)}</span></div>`).join("")}</div>`:""}
function rawCard(){const r=S.sm&&S.sm.raw;if(!r)return "";
  return `<div class="st-card"><h3>${ic("doc")}Inbound Lead Raw Body</h3><button class="btn pri" data-act="straw">View Inbound Lead Raw Body</button></div>`}

/* ---------- the tab ---------- */
function draw(){
  headRefresh();const root=$("#st-root");if(!root)return;const o=P.opp,f=S.f;
  const all=items(),fus=followups();
  const shown=all.filter(x=>f==="all"||(f==="notes"&&x.k==="note")||(f==="emails"&&x.k==="email")||(f==="calls"&&x.k==="call")||(f==="texts"&&x.k==="text")||(f==="inventory"&&(x.k==="inv"||x.k==="audit"&&/inventory/i.test(x.a.body||""))));
  let tl="";const pins=f==="followups"?[]:shown.filter(x=>mark(x.id,"pin"));if(pins.length)tl+=`<div class="st-month">Pinned</div>`+pins.map(evHtml).join("");
  if(f==="all"||f==="followups"){const up=fus.filter(x=>f==="followups"||!x.done);if(up.length)tl+=`<div class="st-month">${f==="followups"?"Follow-ups":"Upcoming"}</div>`+up.map(fuHtml).join("")}
  if(f!=="followups"){
    let last="";shown.forEach(x=>{const m=monthOf(x.at);if(m!==last){tl+=`<div class="st-month">${m}</div>`;last=m}tl+=evHtml(x)})}
  const bm=S.menu==="send";
  const keep={b:S.drawn===S.comp&&$("#st_body")?$("#st_body").value:"",d:$("#st_dial")&&$("#st_dial").value,s:$("#st_subj")&&$("#st_subj").value,e:$("#st_ed")&&$("#st_ed").innerHTML,c:$("#st_cc")&&$("#st_cc").value};
  const af=document.activeElement&&document.activeElement.id==="af_q"?document.activeElement.selectionStart:null;
  const es=$("#es_box");if(es)es.remove();
  root.innerHTML=`<div class="st-wrap"><div>
   <div class="st-head"><h2>Sales - #${o.quote_number}</h2><button class="st-chip" data-act="stfuopen">${sv("clock")} Create Follow-up</button>
    <button class="st-chip${(o.extra||{}).omit_review?" on":""}" data-act="stomit" title="When on, no review request goes out after this move">${(o.extra||{}).omit_review?"Review Request Omitted":"Omit Review Request"}</button>${typeof window.crmQuickBtn==="function"?window.crmQuickBtn():""}${ACT.ttopen?`<button class="st-chip" data-act="tkopen">Apply Task Template</button>`:""}<span class="st-sp"></span>
    <span class="st-split">${window.crmRawLead&&crmRawLead(o)?'<button class="btn pri" data-act="sxleadest">Create Estimate</button>':'<button class="btn pri" data-act="otab" data-t="estimate">Send Estimate</button>'}<button class="btn pri" data-act="stmenu" data-id="send" aria-label="More">${sv("caret")}</button>${bm?`<div class="st-menu"><button data-act="stdelq" class="bad">Delete</button>${["lead","opportunity"].includes(o.status)?`<button data-act="stlost">Mark Lost</button>`:""}</div>`:""}</span></div>
   ${composer()}
   <div id="es_slot"></div>
   ${window.crmTaskShift&&S.tab?window.crmTaskShift(o,S.tab.tasks):""}
   <div class="st-filt"><b style="font-size:17px;font-weight:500;margin-right:auto">Activity</b>${typeof window.crmActBox==="function"?window.crmActBox(all.length+fus.length):""}${[["all","All"],["notes","Notes"],["emails","Emails"],["calls","Calls"],["texts","Texts"],["followups","Follow-ups"],["inventory","Inventory"]].map(x=>`<button class="st-chip${f===x[0]?" on":""}" data-act="stf" data-t="${x[0]}">${x[1]}</button>`).join("")}</div>
   <div class="af-l">${tl||`<p class="mut">${S.sm?"No activity yet.":"Loading activity…"}</p>`}</div>
   ${S.sm&&S.sm.act_synced?`<p class="mut sml">Smart Moving activity copied ${D(S.sm.act_synced)}${S.sm.fu_synced?" · follow-ups copied "+D(S.sm.fu_synced):""}</p>`:""}
  </div><div>${infoCard2()}${stopsCard2()}${detailsCard()}${mailCard()}${rawCard()}${typeof window.crmStoryCard==="function"?window.crmStoryCard(o):""}${typeof window.crmContactsCard==="function"?window.crmContactsCard(o):""}${typeof window.crmMissingCard==="function"?window.crmMissingCard(o):""}${typeof window.crmCustomFields==="function"?window.crmCustomFields(o):""}${typeof window.crmChecklistCard==="function"?window.crmChecklistCard(o):""}${relCard()}</div></div>`;
  if(es&&$("#es_slot"))$("#es_slot").appendChild(es);
  if(keep.b&&$("#st_body"))$("#st_body").value=keep.b; if(keep.s&&$("#st_subj"))$("#st_subj").value=keep.s; if(keep.e&&$("#st_ed"))$("#st_ed").innerHTML=keep.e; if(keep.c&&$("#st_cc"))$("#st_cc").value=keep.c;
  if(keep.d&&$("#st_dial"))$("#st_dial").value=keep.d;S.drawn=S.comp;
  if(window.crmMail)window.crmMail.restore(S.comp);
  seg();if(af!=null&&$("#af_q")){const q=$("#af_q");q.focus();try{q.setSelectionRange(af,af)}catch(_){}}
  if(typeof window.crmActFind==="function")window.crmActFind();
  const pq=$(".st-pop input");if(pq)pq.focus();
}
function seg(){const b=$("#st_body"),s=$("#st_seg");if(!b||!s)return;const t=b.value,uni=/[^\x00-\x7F]/.test(t),n=t.length?Math.ceil(t.length/(uni?(t.length>70?67:70):(t.length>160?153:160))):0;s.textContent="Number of SMS segments: "+n}
function tab(){
  const o=P.opp;$("#obody").innerHTML=`<div id="st-root"></div>`;
  if(S.id!==o.id){S.sm=null;S.tab=null;S.xd=null;S.menu=null;S.toEmail=null;S.cc=false;S.follow=false;S.fl={};S.logcall=false;S.lg={};S.full=false;S.f="all"}
  if(S.invFor!==o.id)S.inv=[];
  draw();if(S.id!==o.id||!S.sm)load();else if(!S.at||Date.now()-S.at>6e4)fresh();loadInv();
}
window.smSalesTab=tab;
window.tabSales=tab;
const _render=window.renderOpp;
window.renderOpp=function(){_render.apply(this,arguments);if(ST.otab==="sales")tab()};

/* ---------- job header like Smart Moving (name, status, phone, email, next follow-up, tabs) ---------- */
const HTABS=[["sales","Sales"],["estimate","Estimate"],["storage","Storage"],["files","Files & Photos"],["accounting","Accounting"],["profit","Profitability"],["claims","Claims"]];
const HSTAT={lead:["Lead","ok"],opportunity:["Opportunity","ok"],booked:["Scheduled","ok"],completed:["Completed","ok"],closed:["Closed","gray"],lost:["Lost","bad"],cancelled:["Cancelled","bad"],bad_lead:["Bad Lead","bad"]};
const DT=t=>{if(!t)return "";const d=new Date(t);if(isNaN(d))return "";return d.toLocaleDateString("en-US",{timeZone:TZ,month:"2-digit",day:"2-digit",year:"numeric"})+" at "+d.toLocaleTimeString("en-US",{timeZone:TZ,hour:"numeric",minute:"2-digit"})};
function nextFollow(){
  const o=P.opp;
  if(S.id===o.id&&(S.sm||S.tab)){const f=followups().find(x=>!x.done);if(f)return {type:f.type,due:f.due,hasTime:f.hasTime,who:f.who};if(S.tab&&S.tab.tasks)return null}
  const t=(P.activities||[]).filter(a=>a.kind==="task"&&!a.done&&!a.deleted).sort((a,b)=>String(a.due_at).localeCompare(String(b.due_at)))[0];
  if(t)return {type:words(t.task_type||"Call"),due:t.due_at,hasTime:/T\d/.test(String(t.due_at||"")),who:t.assigned_to||o.sales_rep};
  return o.follow_up_at?{type:"Call",due:o.follow_up_at,hasTime:true,who:o.sales_rep}:null;
}
function nfHtml(){const n=nextFollow();if(!n)return `<div id="st-nf" class="sh-nf"></div>`;
  const icn={Call:"phone",Email:"mail",Text:"sms"}[n.type]||"clock";
  const when=n.hasTime?DT(n.due):(sdate?sdate(n.due):String(n.due).slice(0,10));
  return `<div id="st-nf" class="sh-nf"><span class="sh-nfi">${ic(icn)}</span><div><div class="sh-nfl">Next Follow-up</div><a href="#" class="sh-nfw" data-act="otab" data-t="sales"><b>${esc2(n.type)}</b> ${esc2(when)}</a><div class="sh-nfp">${esc2(n.who||"")}</div></div></div>`}
function phoneMenu(o){const open=S.menu==="hphone",r=(()=>{try{return JSON.parse(localStorage.getItem("crm_ring")||"null")}catch(_){return null}})();
  return `<span class="st-dd"><a href="#" class="sh-lnk" data-act="stmenu" data-id="hphone">${esc2(ph(o.phone))}</a>${open?`<div class="st-menu" style="left:0;right:auto;min-width:250px">
   <button data-act="sxcall">${ic("phone")} Call ${esc2(ph(o.phone))}</button>
   <button data-act="sxcallpick">${ic("gear")} ${(()=>{try{return (localStorage.getItem("crm_callmode")||"direct")==="direct"}catch(_){return true}})()?"Call settings (dials from your RingCentral app)":r?"Rings first: "+esc2(r.label):"Choose which of my phones rings"}</button>
   <a class="st-mi" href="tel:${esc2(String(o.phone).replace(/[^\d+]/g,""))}">${ic("phone")} Dial on this device</a>
   <button data-act="sttext">${ic("sms")} Text from the Sales tab</button></div>`:""}</span>`}
window.oppHead=function(){
  const o=P.opp,ex=o.extra||{},stt=HSTAT[o.status]||[words(o.status),"ok"];
  if(ST.otab!=="profile"&&!HTABS.some(t=>t[0]===ST.otab))ST.otab="sales";
  const more=(window.crmPhones?window.crmPhones(o):[]).concat(ex.alt_phone?[{n:ex.alt_phone,type:"Mobile"}]:[]).filter((p,i,L)=>L.findIndex(q=>String(q.n).replace(/\D/g,"")===String(p.n).replace(/\D/g,""))===i);
  const lockAcc=!["booked","completed","closed"].includes(o.status);
  return `<div class="sh-band"><div class="sh-top"><div class="sh-l">
    <div class="sh-name"><a href="#" data-act="otab" data-t="profile" title="Customer profile">${who(o)}</a><button class="sh-ed" data-act="editcust" title="Edit customer" aria-label="Edit customer">${ic("edit")}</button>${window.crmStarBtn?window.crmStarBtn(o):""}<span class="sh-st"><i class="sh-dot ${stt[1]}"></i>${esc2(window.sfHeadStatus?window.sfHeadStatus(o,stt[0]):stt[0])}</span></div>
    <div class="sh-ct" id="sh-ct"><button class="sh-ppl" data-act="otab" data-t="profile" title="Customer profile" aria-label="Customer profile">${ic("users")}</button>
     ${o.phone?`<b>${esc2(ex.phone_type||"Mobile")}</b> ${phoneMenu(o)}`:'<span class="mut">No phone</span>'}${more.map(p=>` <b>${esc2(p.type||"Other")}</b> <a class="sh-lnk" href="tel:${esc2(String(p.n).replace(/[^\d+]/g,""))}">${esc2(ph(p.n))}</a>`).join("")}
     ${o.email?`<a class="sh-lnk" href="#" data-act="stmailto">${esc2(o.email)}</a>`:""}</div>
   </div>${nfHtml()}</div>
   <div class="sh-tabs" role="tablist">${HTABS.map(t=>`<button role="tab" class="${t[0]===ST.otab?"on":""}${lockAcc&&(t[0]==="accounting"||t[0]==="profit")?" dim":""}" data-act="otab" data-t="${t[0]}">${t[1]}</button>`).join("")}<button class="sh-docs" data-act="smxdocopen" title="Documents of this job, signed and not signed">${ic("doc")}Documents</button></div></div>`;
};
ACT.sttext=()=>{S.menu=null;ST.otab="sales";S.comp="text";renderOpp()};
ACT.stmailto=()=>{S.menu=null;ST.otab="sales";S.comp="email";renderOpp()};
function headRefresh(){if(!P||!P.opp)return;const n=$("#st-nf");if(n)n.outerHTML=nfHtml();const c=$("#sh-ct"),o=P.opp;if(c){const m=c.querySelector(".st-dd");if(m&&o.phone)m.outerHTML=phoneMenu(o)}}

/* ---------- follow-up drawer ---------- */
/* o = the job when the panel is opened from the Follow-ups list (sales.js) and no job is open */
function drawer(f,o){
  const ed=f&&f.src,me=BOOT.me.name,d=f||{},due=d.due?String(d.due):"",dd=d.hasTime?new Date(due).toLocaleDateString("en-CA",{timeZone:TZ}):due.slice(0,10),
    tm=d.hasTime?new Date(due).toLocaleTimeString("en-GB",{timeZone:TZ,hour:"2-digit",minute:"2-digit"}):"";
  const f1=(l,h,w)=>`<div class="tn-f${w?" w":""}"><span class="tn-l">${l}</span>${h}</div>`;
  /* the same panel as Create New Follow-up of the plus menu (tasknew.js); another job on the screen closes it like every window */
  const m=modal(`<div class="nl-h"><b>${ed?"Edit":"Create New"} Follow-up</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div><div class="tn-g">
    ${f1("Type *",`<select id="fd_type" aria-label="Type">${FUT.map(t=>`<option ${String(d.type||"Call").toLowerCase()===t.toLowerCase()?"selected":""}>${t}</option>`).join("")}</select>`,1)}
    ${f1("Title *",`<input id="fd_title" data-enter="stfusave" autocomplete="off" placeholder="Title" aria-label="Title" value="${esc2(d.title||"")}">`,1)}
    ${f1("Assigned To *",`<select id="fd_who" aria-label="Assigned To">${opts(repNames(),d.who||me)}</select>`,1)}
    ${f1("Due Date *",`<input type="date" id="fd_due" aria-label="Due Date" value="${esc2(dd||BOOT.today)}">`)}
    ${f1("Due Time",`<div id="fd_tw">${tm?`<input type="time" id="fd_time" aria-label="Due Time" value="${tm}">`:'<a href="#" class="tn-add" data-act="staddtime">+ Add Time</a>'}</div>`)}
    ${f1("Notes",`<textarea id="fd_notes" placeholder="Notes" aria-label="Notes">${esc2(d.notes||"")}</textarea>`,1)}
   </div><div class="nl-foot"><button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" id="fd_go" data-act="stfusave" data-id="${f&&f.src==="crm"?esc2(f.id):""}" data-hide="${f&&f.src==="sm"?esc2(f.id):""}" data-opp="${esc2(o||"")}">${ed?"Save":"Create Follow-up"}</button></div>`),
   x=$(".mbox",m),ok=()=>{$("#fd_go").disabled=!($("#fd_title").value.trim()&&$("#fd_due").value)};
  x.classList.add("nl-side");["input","change"].forEach(n=>x.addEventListener(n,ok));ok();$("#fd_title").focus();
}
window.crmFuPanel=drawer;
async function tabCall(p){const id=P.opp.id,r=await st("crm_sales_tab",{opp_id:id,...p});/* the answer belongs to the job it was asked for */if(S.id===id&&P&&P.opp&&P.opp.id===id)S.tab=r;return r}
/* used by tasktpl.js: show the tab again with the answer of crm_sales_tab */
window.crmSalesTabReload=()=>{S.load=false;return load(true)};
window.crmSalesTabSet=(id,r)=>{if(!P||!P.opp||P.opp.id!==id||S.id!==id)return;S.tab=r;if($("#st-root"))draw()};

/* ---------- actions ---------- */
document.addEventListener("click",e=>{if(!S.menu)return;if(e.target.closest(".st-menu,.st-pop,[data-act=stmenu]"))return;S.menu=null;if($("#st-root"))draw()},true);
document.addEventListener("input",e=>{const el=e.target;if(el.dataset.inp==="stseg")seg();
  if(el.dataset.inp==="stpopq"){const q=el.value.toLowerCase();el.parentNode.querySelectorAll(".st-opts button").forEach(b=>b.style.display=b.textContent.toLowerCase().includes(q)?"":"none")}});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){const o=$("#st_emo");if(o)o.remove();else if(S.menu){S.menu=null;draw()}else if(S.full&&$(".st-comp.st-full")&&!$("#modal.open"))ACT.stfull()}});
const need=()=>P&&P.opp;
/* the email goes out as plain text: a link keeps its address and a list keeps its marks */
/* the same email with its bold, lists and links, for the database that can send them (crm_mail_html there lets only these tags through) */
function edHtml(){const ed=$("#st_ed");if(!ed||!ed.querySelector("b,strong,i,em,u,a[href],li"))return "";const e=t=>String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  /* crm_mail_html escapes every sign itself, so words go in as they are: a typed tag must not turn into a real one */
  const raw=t=>/<\/?(b|i|u|ul|ol|li|br|a)\b/i.test(t)?t.replace(/</g,"\u2039").replace(/>/g,"\u203a"):t;
  const T={B:"b",STRONG:"b",I:"i",EM:"i",U:"u",UL:"ul",OL:"ol",LI:"li"};
  const w=n=>{if(n.nodeType===3)return raw(n.data.replace(/\s*\n\s*/g," ").replace(/\u00a0/g," "));if(n.nodeType!==1)return "";const g=n.tagName,x=[...n.childNodes].map(w).join("");
    if(g==="BR")return "\n";if(T[g])return x||g==="LI"?`<${T[g]}>${x.replace(/\n+$/,"")}</${T[g]}>`:"";
    if(g==="A"){const u=n.getAttribute("href")||"";return /^https?:\/\/[^\s"<>]+$/i.test(u)?`<a href="${u}">${x}</a>`:x}
    if(/^(DIV|P)$/.test(g))return (n.previousSibling?"\n":"")+x.replace(/\n$/,"")+(n.nextSibling&&!/^(DIV|P)$/.test(n.nextSibling.tagName||"")?"\n":"");return x};
  const h=[...ed.childNodes].map(w).join("").trim();return h.length>39000?"":h}
function edText(){const ed=$("#st_ed");if(!ed)return "";if(!ed.querySelector("a[href],li"))return ed.innerText;
  const c=ed.cloneNode(true);c.removeAttribute("id");c.style.cssText="position:absolute;left:-9999px;top:0;width:600px";ed.parentNode.appendChild(c);
  c.querySelectorAll("a[href]").forEach(a=>{const u=a.getAttribute("href"),t=a.textContent.trim();if(t&&!u.includes(t.replace(/^https?:\/\//,"")))a.append(" ("+u+")");else a.textContent=u});
  c.querySelectorAll("li").forEach(l=>l.prepend(l.parentNode.tagName==="OL"?[...l.parentNode.children].indexOf(l)+1+". ":"- "));
  const t=c.innerText;c.remove();return t}
Object.assign(ACT,{
 stmenu:el=>{const id=el.dataset.id;S.menu=S.menu===id?null:id;draw()},
 stcomp:el=>{S.comp=el.dataset.t;S.menu=null;S.logcall=false;S.lg={};S.dial=false;S.full=false;draw();addSig(false)},
 stf:el=>{S.f=el.dataset.t;draw()},
 stexp:el=>{const p=el.previousElementSibling;if(!p)return;const c=p.classList.toggle("st-clamp");el.textContent=c?"Expand":"Collapse"},
 stcc:()=>{S.cc=true;draw()},
 sttoclear:()=>{S.toEmail="";draw()},
 stdial:()=>{S.dial=!S.dial;draw()},
 stlogcall:()=>{S.logcall=!S.logcall;S.lg={};draw()},
 stfltime:()=>{S.fl.time="08:00";draw();const e=$("#fl_time");if(e)e.focus()},
 stfucall:async el=>{const f=fuPlan(),id=P.opp.id;if(!f)return;el.disabled=true;f.notes=$("#st_body").value.trim();if(f.notes)$("#st_body").value="";if(await fuMake(id,f))sent("call",id)},
 stfull:()=>{S.full=!S.full;const c=$(".st-comp");if(c)c.classList.toggle("st-full",S.full);$("#st_ed").focus()},
 stemo:el=>{const o=$("#st_emo");if(o)return o.remove();el.insertAdjacentHTML("afterend",`<div class="st-menu" id="st_emo">${["🙂","😀","😊","😉","👍","🙏","👋","🎉","❤️","⭐","✅","📦","🚚","🏠","📅","📞"].map(x=>`<button data-act="stemop" data-e="${x}">${x}</button>`).join("")}</div>`)},
 stemop:el=>{const x=el.dataset.e,o=$("#st_emo");if(o)o.remove();$("#st_ed").focus();document.execCommand("insertText",false,x)},
 stdialgo:()=>{const n=String(($("#st_dial")||{}).value||"").replace(/[^0-9+]/g,"");if(n.length<10)return toast("Type the full phone number",true);location.href="tel:"+n},
 stfmt:el=>{const c=el.dataset.c;$("#st_ed").focus();if(c==="createLink"){const u=prompt("Link address (https://…)");if(u&&/^https?:\/\//.test(u))document.execCommand(c,false,u);return}document.execCommand(c,false,null)},
 sttpl:el=>{const t=(SET.templates||[]).find(x=>x.name===el.dataset.n&&x.kind===(S.comp==="email"?"email":S.comp==="note"?"note":"text"));S.menu=null;if(!t)return draw();
   const ctx=docContext(oppFull(),SET,portalLink()||"(estimate link)"),ownSig=/@YourSignature\b/.test(t.body||"");ctx.YourSignature=sigText(S.comp==="email"?"email":"text");const body=fillTags(typeof msgFor==="function"?msgFor(t.body,ctx):t.body,ctx,false);draw();
   if(S.comp==="email"){$("#st_ed").innerText=body;if(t.subject)$("#st_subj").value=fillTags(typeof msgFor==="function"?msgFor(t.subject,ctx):t.subject,ctx,false)}else{$("#st_body").value=body;seg()}if(S.comp!=="note"&&!ownSig){const s=mySig();if(s.auto!==false)addSig(true)}
   const un=typeof crmTagCheck==="function"?crmTagCheck(t.body).unknown:[];if(un.length)toast("Replace @"+un.join(", @")+" before you send. The CRM cannot fill it in.",true)},
 stsig:()=>{if(!sigText(S.comp==="email"?"email":"text"))return ACT.stsigedit();addSig(true)},
 stsigedit:async()=>{let s=mySig();try{s=await restCall("crm_my_signature",{p:{}},true)||s}catch(_){}
   modal(`<h2>Your signature</h2><p class="mut sml">Added to the emails and texts you write from a job. Only you use it. Tags work here too, for example @CompanyPhone.</p>
    <label style="display:block;margin-top:10px">Email signature<textarea id="sg_e" rows="5" placeholder="Eugene\nElite Furniture Moving\n(619) 731-0745">${esc2(s.email_sig||"")}</textarea></label>
    <label style="display:block;margin-top:10px">Text signature<input id="sg_t" maxlength="300" placeholder="- Eugene, Elite Furniture Moving" value="${esc2(s.text_sig||"")}"></label>
    <label class="chk" style="margin-top:10px"><input type="checkbox" id="sg_a" ${s.auto===false?"":"checked"}> Add it on its own when I start an email or text</label>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stsigsave">Save</button></div>`)},
 stsigsave:async el=>{el.disabled=true;try{const r=await restCall("crm_my_signature",{p:{email_sig:$("#sg_e").value,text_sig:$("#sg_t").value,auto:$("#sg_a").checked}},true);
   const k=String((BOOT.me||{}).email||"admin").toLowerCase();SET.signatures=Object.assign({},SET.signatures||{},{[k]:r});closeModal();toast("Signature saved");addSig(false)}catch(e){el.disabled=false;fail(e)}},
 stsave:async el=>{const k=el.dataset.k,b=$("#st_body").value.trim();if(!b&&k==="note")return toast("Type the note first",true);
   const l=k==="call"?lgSet():null;let when="";
   if(l){if(!l.out)return toast("Select an outcome",true);if(!l.date||!l.clock)return toast("Pick the day and time of the call",true);if(l.date+l.clock>nowD()+nowT())return toast("The call can't be in the future",true);
     if(l.dir==="Inbound"||S.lg.time||l.date!==nowD())when=`(${l.dir} call, ${sdate(l.date)} at ${h12(l.clock)})`}
   const fu=fuPlan();if(fu===false)return;const body=l?l.out+(b||when?": "+[b,when].filter(Boolean).join(" "):""):b;el.disabled=true;
   const id=P.opp.id;
   try{const nb=await api("activity_add",{opp_id:id,kind:k,body});BOOT_AT=0;if(goneFrom(nb,id,"#st_body",k,k==="note"?"Note added":"Call logged")){if(fu)fuMake(id,fu);return}setBundle(nb);sent(k);$("#st_body").value="";S.follow=false;S.logcall=false;S.lg={};draw();toast(k==="note"?"Note added":"Call logged");if(fu)fuMake(id,fu)}catch(e){el.disabled=false;fail(e)}},
 stlog:async el=>{const s=$("#st_subj").value.trim(),b=edText().trim();if(!s&&!b)return toast("Type the email first",true);const fu=fuPlan();if(fu===false)return;el.disabled=true;
   const id=P.opp.id;
   try{const nb=await api("activity_add",{opp_id:id,kind:"email",body:(s?s+"\n":"")+b});BOOT_AT=0;if(goneFrom(nb,id,"#st_ed","email","Email saved to activity")){if(fu)fuMake(id,fu);return}setBundle(nb);sent("email");$("#st_subj").value="";$("#st_ed").innerHTML="";S.follow=false;draw();toast("Email saved to activity");if(fu)fuMake(id,fu)}catch(e){el.disabled=false;fail(e)}},
 strec:async el=>{const box=el.closest(".st-recp"),id=el.dataset.rec;if(!box||!id)return;el.disabled=true;el.innerHTML="&hellip;";
   try{if(SESS&&SESS.expires_at-Date.now()<60000)await refreshSess();
    const r=await fetch(CFG.url+"/functions/v1/rc-rec?mode=url&id="+encodeURIComponent(id),{headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token}});
    if(!r.ok){let m="The recording could not be loaded";try{m=(await r.json()).error||m}catch(_){}throw new Error(m)}
    /* the stored copy streams straight from storage: playback starts at once and you can jump around */
    const ct=r.headers.get("content-type")||"",u=/json/i.test(ct)?(await r.json()).url:URL.createObjectURL(await r.blob());
    let sp=1;try{sp=+localStorage.getItem("crm_rec_speed")||1}catch(_){}
    const SPD=[1,1.25,1.5,1.75,2];
    box.innerHTML=`<audio controls autoplay preload="auto" src="${u}"></audio><span class="st-spd">${SPD.map(x=>`<button type="button" data-sp="${x}" class="${x===sp?"on":""}" title="Playback speed ${x}x">${x}x</button>`).join("")}</span>`;
    const au=box.querySelector("audio");au.playbackRate=sp;au.addEventListener("loadedmetadata",()=>{au.playbackRate=sp});
    box.querySelectorAll("[data-sp]").forEach(b=>b.addEventListener("click",ev=>{ev.preventDefault();ev.stopPropagation();sp=+b.dataset.sp;au.playbackRate=sp;try{localStorage.setItem("crm_rec_speed",sp)}catch(_){}box.querySelectorAll("[data-sp]").forEach(x=>x.classList.toggle("on",x===b))}))}
   catch(e){el.disabled=false;el.innerHTML="&#9654;";fail(e)}},
 stsendmail:async el=>{const to=S.toEmail==null?P.opp.email:(S.toEmail||($("#st_to")||{}).value||"");if(!to)return toast("Add who the email goes to",true);
   const subj=$("#st_subj").value.trim(),body=edText().trim(),cc=(($("#st_cc")||{}).value||"").trim();if(!body)return toast("Type the email first",true);
   if(window.crmMail&&window.crmMail.busy())return toast("Wait for the files to finish uploading",true);const files=window.crmMail?window.crmMail.files():[],fu=fuPlan();if(fu===false)return;
   el.disabled=true;const was=el.textContent;el.textContent="Sending…";
   const id=P.opp.id;
   try{const nb=await api("mail_send",{opp_id:id,mail_to:to,cc,subject:subj,body,html:edHtml()||undefined,...(files.length?{files}:{})});BOOT_AT=0;if(goneFrom(nb,id,"#st_ed","email","Email sent to "+to)){if(fu)fuMake(id,fu);return}setBundle(nb);sent("email");$("#st_subj").value="";$("#st_ed").innerHTML="";S.follow=false;S.full=false;draw();addSig(false);toast("Email sent from info@elitefurnituremoving.com");if(fu)fuMake(id,fu)}
   catch(e){el.disabled=false;el.textContent=was;fail(e)}},
 stmail:el=>ACT.stsendmail(el),
 stopensms:()=>{const o=P.opp;if(!o.phone)return toast("This job has no phone number",true);const a=document.createElement("a");a.href="sms:"+String(o.phone).replace(/[^0-9+]/g,"")+"?&body="+encodeURIComponent($("#st_body").value);a.target="_blank";a.rel="noopener";document.body.appendChild(a);a.click();a.remove()},
 stsms:async el=>{const o=P.opp,body=$("#st_body").value.trim();if(!o.phone)return toast("This job has no phone number",true);if(!body)return toast("Type the text first",true);const fu=fuPlan();if(fu===false)return;
   el.disabled=true;el.textContent="Sending…";try{const nb=await api("sms_send",{opp_id:o.id,body});if(goneFrom(nb,o.id,"#st_body","text","Text sent to "+(o.customer_name||o.phone))){if(fu)fuMake(o.id,fu);return}setBundle(nb);sent("text");$("#st_body").value="";S.follow=false;draw();addSig(false);toast("Text sent from (619) 731-0745");if(fu)fuMake(o.id,fu)}catch(e){el.disabled=false;el.textContent="Send Text";fail(e)}},
 streply:el=>{const k=el.dataset.k;S.comp=k==="email"?"email":"text";S.menu=null;let subj="";if(k==="email"){const it=items().find(x=>x.id===el.dataset.id),a=it&&it.a;subj=a&&a.sub||"";
   /* answer the address that wrote (or that we wrote to), which is not always the one on the job */
   const m=a&&!a.sys&&/[^\s<>"',;()]+@[^\s<>"',;()]+\.[a-z]{2,}/i.exec(String((/^in/i.test(a.dir||"")?a.f:a.to)||""));if(m&&!/@elitefurnituremoving\.com$/i.test(m[0]))S.toEmail=m[0]}draw();
   if(S.comp==="email"&&subj)$("#st_subj").value=/^re:/i.test(subj)?subj:"Re: "+subj;window.scrollTo({top:$("#st-root").offsetTop-60,behavior:"smooth"});const f=$("#st_body")||$("#st_ed");if(f)f.focus()},
 stdo:async el=>{const d=el.dataset.do,id=el.dataset.id;S.menu=null;
   if(d==="reply")return ACT.streply(el);
   if(d==="read"||d==="unread"){await loadIb(P.opp.id,d+"_one",id);if(window.crmInboxTick)window.crmInboxTick();return}
   if(d==="del"){try{setBundle(await api("activity_del",{id}));draw();toast("Deleted")}catch(e){fail(e)}return}
   if(d==="callnote"){const it=items().find(x=>x.id===id),cm=mark(id,"callnote"),cur=cm?cm.value||"":(it&&it.a&&it.a.body)||(it&&it.c&&callParts(it.c.body).note)||"";
     modal(`<h2>Edit Call</h2><label style="display:block;margin-top:8px">Call Notes<textarea id="cn_v" rows="5">${esc2(cur)}</textarea></label><p class="mut sml">Saved in the CRM. Smart Moving keeps its own copy.</p>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="stcnsave" data-id="${esc2(id)}">Save</button></div>`);return}
   if(d==="recsync"){const o=P.opp,rec=()=>{const x=items().find(y=>y.id===id);return !!x&&(x.src==="rc"?x.r.rec:(rcRecFor(x)||{}).rec||x.a&&x.a.rec)};draw();if(rec())return toast("This call already has its recording");
     try{const b=await api("opp",{id:o.id});if(!P||!P.opp||P.opp.id!==o.id)return;setBundle(b);if($("#st-root"))draw();toast(rec()?"Recording found":"No recording has come in from RingCentral for this call yet")}catch(e){fail(e)}return}
   const kind=d==="pin"||d==="unpin"?"pin":d==="reviewed"?"reviewed":null;if(!kind)return draw();
   try{await tabCall({action:d==="unpin"?"unmark":"mark",act:id,kind});draw();toast(d==="pin"?"Pinned":d==="unpin"?"Unpinned":"Marked reviewed")}catch(e){fail(e)}},
 stcnsave:async el=>{try{await tabCall({action:"mark",act:el.dataset.id,kind:"callnote",value:$("#cn_v").value});closeModal();draw();toast("Call notes saved")}catch(e){fail(e)}},
 stfuopen:()=>drawer(),
 staddtime:()=>{$("#fd_tw").innerHTML=`<input type="time" id="fd_time" aria-label="Due Time" value="09:00">`;$("#fd_time").focus()},
 stfusave:async()=>{const el=$("#fd_go"),box=el&&el.closest(".mbox");if(!el||el.disabled)return;const far=el.dataset.opp,id=far||P.opp.id,call=far?p=>st("crm_sales_tab",{opp_id:id,...p}):tabCall,p={action:el.dataset.id?"fu_edit":"fu_create",id:el.dataset.id||undefined,type:$("#fd_type").value,title:$("#fd_title").value.trim(),who:$("#fd_who").value,due:$("#fd_due").value,time:($("#fd_time")||{}).value||"",notes:$("#fd_notes").value.trim()};
   if(!p.title)return toast("Title is required",true);if(!p.due)return toast("Due date is required",true);el.disabled=true;
   /* a follow-up copied from Smart Moving: ours is made first, then the copy is hidden. If only the second step fails, Save must not make ours again */
   try{if(!el.dataset.made)await call(p);el.dataset.made=1;if(el.dataset.hide)await call({opp_id:id,action:"mark",act:el.dataset.hide,kind:"fuhide"});if(box.isConnected)closeModal();BOOT_AT=0;if(far)route();else if($("#st-root"))draw();toast(p.action==="fu_edit"||el.dataset.hide?"Follow-up saved":"Follow-up created")}catch(e){el.disabled=false;fail(e)}},
 stfuedit:el=>{S.menu=null;const f=followups().find(x=>x.id===el.dataset.id);draw();if(f&&f.raw&&f.raw.is_task&&window.crmTaskEdit){const t=f.raw,o=P.opp;return crmTaskEdit({id:t.id,opp_id:o.id,quote_number:o.quote_number,customer_name:o.customer_name,claim_id:t.claim_id,claim_no:t.claim_no,is_task:true,title:t.title,task_type:t.type,due_at:t.due,due_ts:t.ts,notes:t.notes,priority:t.priority,sales_rep:t.who,stage:t.done?"done":t.started?"go":"new"})}if(f)drawer(f)},
 stfudel:el=>{S.menu=null;draw();modal(`<h2>Delete follow-up?</h2><p>This removes the follow-up from this job in the CRM.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn st-danger" data-act="stfudelyes" data-src="${el.dataset.src}" data-id="${esc2(el.dataset.id)}">Delete</button></div>`)},
 stfudelyes:async el=>{if(el.disabled)return;el.disabled=true;try{if(el.dataset.src==="crm")await tabCall({action:"fu_delete",id:el.dataset.id});else await tabCall({action:"mark",act:el.dataset.id,kind:"fuhide"});closeModal();BOOT_AT=0;draw();toast("Follow-up deleted")}catch(e){el.disabled=false;fail(e)}},
 stfudone:async el=>{S.menu=null;const on=el.dataset.on==="1";try{if(el.dataset.src==="crm")await tabCall({action:on?"fu_undone":"fu_done",id:el.dataset.id});else await tabCall({action:on?"unmark":"mark",act:el.dataset.id,kind:"fudone"});BOOT_AT=0;draw();toast(on?"Marked incomplete":"Follow-up complete")}catch(e){fail(e)}},
 stomit:async()=>{const v=!(P.opp.extra||{}).omit_review;try{setBundle(await sapi2("extra_save",{id:P.opp.id,key:"omit_review",value:v}));draw();toast(v?"Review request omitted":"Review request back on")}catch(e){fail(e)}},
 stlost:()=>{S.menu=null;draw();modal(`<h2>Mark Lost</h2><p>Mark quote #${P.opp.quote_number} as lost?</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn st-danger" data-act="stlostyes">Mark Lost</button></div>`)},
 stlostyes:()=>{closeModal();patchOpp({status:"lost"},"Marked lost")},
 stdelq:()=>{S.menu=null;draw();modal(`<h2>Delete quote #${P.opp.quote_number}</h2><p>Quotes aren't deleted from the CRM, so its history, payments and signed documents stay safe. To take it off the lists, mark it lost or as a bad lead.</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button>${["lead","opportunity"].includes(P.opp.status)?`<button class="btn" data-act="stbadyes">Mark Bad Lead</button><button class="btn st-danger" data-act="stlostyes">Mark Lost</button>`:""}</div>`)},
 stbadyes:async()=>{closeModal();let L;try{L=((await sapi2("lost_reasons",{}))||{}).bad||[]}catch(e){return fail(e)}
   modal(`<h2>Mark Bad Lead</h2><label style="display:block">Reason<select id="st_bad" style="width:100%;margin-top:4px"><option value="">Pick a reason…</option>${L.map(x=>`<option>${esc2(x)}</option>`).join("")}</select></label><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn st-danger" data-act="stbadgo">Mark Bad Lead</button></div>`)},
 stbadgo:async el=>{const v=($("#st_bad")||{}).value,id=P.opp.id;if(!v)return toast("Pick a reason",true);el.disabled=true;
   try{const r=await sapi2("bulk",{ids:[id],status:"bad_lead",reason:v});closeModal();if(r&&r.changed===0)return toast("Only an open lead or quote can be marked as a bad lead.",true);BOOT_AT=0;openOpp(id,ST.otab||"sales");toast("Marked bad lead")}catch(e){el.disabled=false;fail(e)}},
 stpick:async el=>{const s=el.dataset.s,v=el.dataset.v;S.menu=null;
   if(s.startsWith("x:")){try{setBundle(await sapi2("extra_save",{id:P.opp.id,key:s.slice(2),value:v}));draw();toast("Saved")}catch(e){fail(e)}}
   else{const aff=s==="source"&&v!=="Affiliate"&&(P.opp.extra||{}).affiliate,id=P.opp.id;await patchOpp({[s]:v||null},"Saved");if(aff&&P.opp.id===id&&P.opp.source===v)try{setBundle(await sapi2("extra_save",{id,key:"affiliate",value:null}));draw()}catch(e){fail(e)}}},
 /* which affiliate sent this lead */
 staff:async()=>{const id=P.opp.id,L=await crmAffLoad();if(!P||!P.opp||P.opp.id!==id)return;const c=((P.opp.extra||{}).affiliate||{}).id;
   modal(`<h2>Affiliate</h2><label style="margin-top:8px">Who sent this customer?<select id="st_aff"><option value="">None</option>${L.map(a=>`<option value="${esc2(a.id)}" ${a.id===c?"selected":""}>${esc2(a.name)}</option>`).join("")}</select></label><p class="mut sml">Affiliates are added in Reputation, Affiliates.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="staffok">Save</button></div>`);S.affs=L},
 staffok:async el=>{const a=(S.affs||[]).find(x=>x.id===$("#st_aff").value)||null;el.disabled=true;try{setBundle(await sapi2("extra_save",{id:P.opp.id,key:"affiliate",value:a}));closeModal();draw();toast("Saved")}catch(e){el.disabled=false;fail(e)}},
 straw:()=>{const r=S.sm&&S.sm.raw;let t=r;try{t=JSON.stringify(JSON.parse(r),null,2)}catch(_){}
   modal(`<div style="display:flex;align-items:center"><h2 style="flex:1;margin:0">Inbound Lead Raw Body</h2><button class="btn link" data-act="closemodal" aria-label="Close">${sv("x")}</button></div><pre class="st-pre" style="margin-top:12px">${esc2(t)}</pre>`,true)}
});
ACT.followmodal=()=>drawer();
const again=id=>{draw();const e=$("#"+id);if(e)e.focus()};
CHG.stfollow=el=>{S.follow=el.checked;S.fl={};again("st_follow")};
CHG.stfl=el=>{const k=el.id.slice(3);S.fl[k]=el.value;again(el.value==="custom"?k==="day"?"fl_date":"fl_clock":el.id)};
CHG.stlg=el=>{const k={st_dir:"dir",st_out:"out"}[el.id]||el.id.slice(3);S.lg[k]=el.value;again(el.value==="custom"?k==="day"?"lg_date":"lg_clock":el.id)};
document.addEventListener("click",e=>{const o=$("#st_emo");if(o&&!e.target.closest(".st-dd"))o.remove()});
/* the button keeps the place of the cursor in the email */
document.addEventListener("mousedown",e=>{if(e.target.closest&&e.target.closest("[data-act=stemo],[data-act=stemop]"))e.preventDefault()});
/* one address in To; a second one goes in Cc, where it is seen */
CHG.stto=el=>{const v=el.value.trim();if(!v)return;const has=S.toEmail==null?P.opp.email:S.toEmail;if(!has){S.toEmail=v;return draw()}const c=$("#st_cc");if(c&&c.value.trim())return toast("An email can have one To and one Cc address",true);S.cc=true;draw();$("#st_cc").value=v;if(window.crmMail)window.crmMail.save("email")};
if(typeof P!=="undefined"&&P&&(location.hash||"").slice(1)==="opp"&&typeof ST!=="undefined"&&ST.otab==="sales"&&$("#obody")){try{tab()}catch(_){}}
})();
