/* ============ Accounting: Jobs (Pending, Finalized, Paid, Closed, All Jobs), Payroll pay periods, Account Balances.
   Built to work like Smart Moving's accounting window. Data lives in crm_job_acct and the pay_* payroll tables,
   reached through the crm_acct database function (supabase/migrations/20261209000000_crm_accounting.sql). ============ */
(function(){
if(typeof NAV==="undefined"||typeof VIEWS==="undefined")return;

async function acct(action,p={}){
  setBusy(1);
  try{
    if(MODE==="mcp"){
      const u=new TextEncoder().encode(JSON.stringify(p)); let bin=""; for(let i=0;i<u.length;i+=0x8000) bin+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
      if(!/^[a-z_]+$/.test(action)) throw new Error("bad action");
      const query="select public.crm_acct('"+action+"', convert_from(decode('"+btoa(bin)+"','base64'),'UTF8')::jsonb) as r";
      const run=()=>mcp.callTool("Supabase","execute_sql",{project_id:CFG.project,query},{cache:false});
      let res; try{res=await run()}catch(e){ if(READ.has(action)&&e&&e.retryable){await new Promise(r=>setTimeout(r,(e.retryAfterMs||1200)+Math.random()*800));res=await run()} else throw e }
      const rows=extractRows(res); if(!rows||!rows.length) throw new Error("Unexpected reply from the database."); return rows[0].r;
    }
    return await restCall("crm_acct",{action,p},true);
  }finally{setBusy(-1);if(!READ.has(action))ACACHE.clear()}
}
const READ=new Set(["jobs","job","balances","periods","period"]);
const railOn=()=>$$("#rail a").forEach(a=>a.classList.toggle("on",a.dataset.r==="accounting"));
const r2n=n=>Math.round(num(n)*100)/100;
/* Speed: show the last copy of a list at once and refresh it in the background; the boot refresh no longer blocks. */
const ACACHE=new Map();let ATOK=0;
const rb=()=>BOOT?void reboot().catch(()=>{}):reboot();
async function swr(action,p,render){const k=action+JSON.stringify(p),tok=++ATOK,hash=location.hash,c=ACACHE.get(k);
  if(c)render(c);
  const f=acct(action,p).then(d=>{ACACHE.set(k,d);if(ATOK===tok&&location.hash===hash&&JSON.stringify(d)!==JSON.stringify(c))render(d);return d});
  if(c){f.catch(()=>{if(ATOK===tok&&location.hash===hash)toast("Could not refresh. These are the last numbers loaded.",true)});return}return f}

/* ============ Accounting, laid out like Smart Moving's Accounting module ============
   Jobs: Pending Finalize (move date passed, not finalized), Pending Close (finalized, not closed; marked Paid when the balance
   is zero), Closed and All, with the "Crew Wages Out of Date" filter. Finalize records the actual charges and calculates the crew
   wages (or Finalize without wages). Close Out Job with money still owed carries the balance to Account Balances. A closed job's
   wages can't change until it is reopened. Payroll: pay periods with Crew and Sales payroll, paid by check, direct deposit or EFT.
   Data comes from the crm_acct database function. */
const ACC_TABS=[["pending","Pending Finalize"],["close","Pending Close"],["closed","Closed"],["all","All"]];
const STAGE={pending:"Pending Finalize",finalized:"Pending Close",paid:"Pending Close",closed:"Closed",upcoming:"Scheduled"};
const STC={pending:"#e37f46",finalized:"#2d6cc0",paid:"#2d6cc0",closed:"#212121",upcoming:"#65c87a"};
const stg=s=>`<span class="ac-st" style="background:${STC[s]||"#9aa3ad"}">${esc(STAGE[s]||s)}</span>`;
const oodChip=()=>`<span class="ac-ood" title="The job's charges, time or tips changed after its crew wages were calculated">Out of date</span>`;
if(!document.getElementById("ac-css")){const st=document.createElement("style");st.id="ac-css";st.textContent=`
.ac-wrap{display:grid;grid-template-columns:200px minmax(0,1fr);background:var(--panel);border:1px solid var(--line);border-radius:4px;min-height:480px}
@media(max-width:800px){.ac-wrap{grid-template-columns:1fr}.ac-side{border-right:0!important;border-bottom:1px solid var(--line)}}
.ac-side{border-right:1px solid var(--line);padding:4px 0 12px}
.ac-side h4{font-size:10.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);margin:14px 18px 4px}
.ac-side button{display:flex;justify-content:space-between;gap:8px;width:100%;text-align:left;border:0;background:none;padding:8px 18px;font-size:13.5px;color:var(--text);cursor:pointer;border-left:3px solid transparent}
.ac-side button:hover{background:var(--panel2)}.ac-side button.on{color:#2d6cc0;font-weight:600;border-left-color:#2d6cc0;background:rgba(45,108,192,.07)}
.ac-side button i{font-style:normal;color:var(--muted);font-size:12px;font-weight:400}
.ac-main{min-width:0;padding:14px 0 0}
.ac-h{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;padding:0 18px 10px}.ac-h h2{margin:0;font-size:20px;font-weight:600}.ac-h .sp{flex:1}
.ac-tot{font-size:11px;font-weight:700;letter-spacing:.06em;color:var(--muted);text-transform:uppercase}
.ac-bar{display:flex;align-items:center;flex-wrap:wrap;gap:6px 16px;padding:0 18px 10px;font-size:13px}
.ac-bar label{display:inline-flex!important;flex-direction:row!important;align-items:center;gap:6px;color:var(--muted);font-size:12.5px;margin:0;font-weight:400;white-space:nowrap}
.ac-bar select,.ac-bar input[type=date]{height:auto;border:1px solid var(--line);border-radius:3px;padding:4px 6px;font-size:13px;background:var(--panel);color:var(--text);width:auto;min-width:0;margin:0}
.ac-sb{margin-left:auto}.ac-sb input{width:240px;max-width:100%;padding:6px 10px;border:1px solid var(--line);border-radius:3px;font-size:13px;margin:0}
.ac-tabs{display:flex;flex-wrap:wrap;border-bottom:1px solid var(--line);padding:0 12px;margin-bottom:12px}
.ac-tabs button{border:0;background:none;padding:10px 12px;font-size:13.5px;color:var(--muted);border-bottom:2px solid transparent;margin-bottom:-1px;cursor:pointer}
.ac-tabs button.on{color:#2d6cc0;border-bottom-color:#2d6cc0;font-weight:600}
.ac-tw{overflow-x:auto;border-top:1px solid var(--line)}
table.ac-t{width:100%;border-collapse:collapse;font-size:13px}
.ac-t th{font-size:10.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);text-align:left;padding:10px 6px;white-space:nowrap;border-bottom:1px solid var(--line);background:var(--panel)}
.ac-t th.s{cursor:pointer}.ac-t th.on{color:#2d6cc0}
.ac-t td{padding:9px 6px;border-bottom:1px solid var(--line);white-space:nowrap;vertical-align:middle}
.ac-t tr.rw:hover td{background:var(--panel2);cursor:pointer}
.ac-t .r{text-align:right}.ac-t .ck{width:30px;text-align:center}.ac-t input[type=checkbox]{width:15px;height:15px;margin:0;cursor:pointer}
.ac-t a{color:#2d6cc0;cursor:pointer}.ac-t td.w{white-space:normal;min-width:150px}
.ac-t tr.grp td{background:var(--panel2);font-weight:700;font-size:12px;letter-spacing:.03em}
.ac-t tr.sub td{font-weight:700}.ac-t tr.det td{background:rgba(45,108,192,.04);font-size:12.5px}
.ac-t tfoot td{font-weight:700;background:var(--panel2)}
.ac-bulk th{background:#2d6cc0!important;color:#fff!important;padding:7px 8px}
.ac-bulk .bb{display:flex;align-items:center;flex-wrap:wrap}.ac-bulk .bb b{font-size:11px;letter-spacing:.05em;padding-right:14px}
.ac-bulk .bb button{border:0;border-left:1px solid rgba(255,255,255,.35);background:none;color:#fff;font-size:11px;font-weight:700;letter-spacing:.05em;padding:3px 14px;cursor:pointer;text-transform:uppercase}
.ac-bulk .bb button:hover{text-decoration:underline}
.ac-st{display:inline-block;color:#fff;font-size:11px;font-weight:600;padding:2px 7px;border-radius:3px;white-space:nowrap}
.ac-ood{display:inline-block;background:#fff0e8;color:#b4501e;font-size:11px;font-weight:600;padding:2px 6px;border-radius:3px;white-space:nowrap}
.ac-paid{display:inline-block;background:#e3f4e8;color:#1e7a37;font-size:11px;font-weight:600;padding:2px 6px;border-radius:3px}
.ac-empty{padding:28px 18px!important;color:var(--muted);font-size:13.5px;white-space:normal!important}
.ac-pg{display:flex;justify-content:center;align-items:center;gap:10px;padding:14px 0;font-size:13px;color:var(--muted)}
.ac-pg button{border:1px solid var(--line);background:var(--panel);color:#2d6cc0;font-size:13px;padding:5px 11px;cursor:pointer;border-radius:3px}.ac-pg button:disabled{color:var(--muted);cursor:default}
.fzw{display:flex;margin:-18px -20px;min-height:520px}.fzl{flex:0 0 220px;background:#c8571d;color:#fff;padding:18px 16px;border-radius:10px 0 0 10px;font-size:13px;line-height:1.45}
.fzl p{margin:14px 0 0}.fzk{font-size:10px;letter-spacing:.08em;text-transform:uppercase;opacity:.85}.fzt{font-size:19px;font-weight:700;margin-top:2px}.fzs{font-size:14px;margin-top:4px}
.fzclk{margin-top:18px;border-top:1px solid rgba(255,255,255,.35);padding-top:10px}.fzclk div{margin-top:6px}.fzclk i{opacity:.85}
.fzr{flex:1;padding:16px 20px;min-width:0}.fzr label{display:block;font-size:12px;color:var(--muted);margin:10px 0 3px}.fzr input,.fzr select{width:100%}
.fzh{display:flex;justify-content:space-between;align-items:flex-end}.fzh a,.fzded a{color:#2d6cc0;cursor:pointer;font-size:12px;margin:10px 0 3px}
.fz2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.fz3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}
.fzbox{display:flex!important;flex-direction:row!important;justify-content:flex-start!important;text-align:left!important;align-items:center;gap:8px;border:1px solid var(--line);border-radius:4px;padding:9px 10px;margin:12px 0 0!important;font-size:13px!important;color:var(--text)!important}.fzbox input{width:auto!important}
.fzded a{margin:0 0 0 12px}.fzded .sp{flex:1}.fzdr{display:grid;grid-template-columns:110px 1fr auto;gap:6px;margin-top:6px}
.fzbill{font-size:13px;text-align:right;padding-bottom:9px}.fzu{display:flex}.fzu input{border-radius:4px 0 0 4px}.fzu span{border:1px solid var(--line);border-left:0;padding:7px 10px;font-size:12px;color:var(--muted);background:var(--panel2);border-radius:0 4px 4px 0}
.fzch{margin-top:14px;border:1px solid var(--line);border-radius:4px;padding:8px 10px}.fzch summary{cursor:pointer;font-size:13px}
.fzbtn{display:flex;justify-content:flex-end;align-items:center;gap:10px;margin-top:16px}.fzsplit{position:relative;display:inline-flex}.fzsplit>.btn{border-radius:0}.fzsplit>.btn:first-child{border-radius:4px 0 0 4px}.fzsplit>.btn:nth-child(2){border-radius:0 4px 4px 0;border-left:1px solid rgba(255,255,255,.3);padding:0 8px}
.fzr label.chk{display:flex!important;gap:8px;align-items:center;font-size:13px;color:var(--text)}.fzr label.chk input{width:auto}
#fz_menu{position:absolute;right:0;bottom:110%;white-space:nowrap}
.fzone{min-height:0}.fzone .fzr{min-width:0}
@media(max-width:720px){.fzw{flex-direction:column;margin:-14px}.fzl{flex:none;border-radius:0}.fz3{grid-template-columns:1fr 1fr}}
.ac-btn{border:1px solid #2d6cc0;background:var(--panel);color:#2d6cc0;border-radius:3px;padding:6px 12px;font-size:13px;font-weight:500;cursor:pointer;white-space:nowrap;min-height:0}
.ac-btn.p{background:#2d6cc0;color:#fff}.ac-btn.s{padding:3px 8px;font-size:12px}.ac-btn:disabled{opacity:.45;cursor:default}
.ac-lnk{border:0;background:none;color:#2d6cc0;cursor:pointer;font-size:12.5px;padding:2px 4px;min-height:0}.ac-lnk.bad{color:var(--bad)}
.ac-sum{display:flex;flex-wrap:wrap;gap:8px 28px;padding:0 18px 12px;font-size:13px}.ac-sum b{font-size:16px;display:block;font-weight:600}.ac-sum span{color:var(--muted);font-size:10.5px;text-transform:uppercase;letter-spacing:.06em;font-weight:700}
.ac-warnbox{margin:0 0 10px;background:#fff6ef;border:1px solid #f3c9ad;color:#8a3d12;border-radius:4px;padding:9px 12px;font-size:13px}
.ac-pad{padding:0 0 18px}#view .ph:has(.ac-bk){height:auto!important;min-height:75px!important;overflow:visible}@media(max-width:1700px){#view .ac-tp th{white-space:normal;padding:4px 6px;line-height:15px;vertical-align:middle}#view .ac-tp td:nth-child(n){padding-left:6px;padding-right:6px}}
.ac-jstrip{padding:0!important;display:flex;align-items:center;margin-bottom:14px}.ac-jstrip>a.on{display:block;padding:10px 16px;min-width:170px;background:#f6f8fa;border-bottom:2px solid #306eba;cursor:default}
.ac-jstrip>a.on b{display:block;font-size:14px;font-weight:500;color:rgba(0,0,0,.87)}.ac-jstrip>a.on>span{font-size:12px;color:rgba(0,0,0,.64);display:flex;justify-content:space-between;gap:12px;align-items:center;margin-top:2px}
.ac-jstrip .sp{flex:1}.ac-jstrip .ac-smc{color:#306eba;font-size:13px;padding:0 16px;cursor:pointer}
.ac-notes .ac-note{border-top:1px solid #eef1f4;padding:9px 0}.ac-notes .ac-note:first-child{border-top:0}.ac-note .h{display:flex;gap:8px;align-items:baseline;font-size:13px}.ac-note .h b{font-weight:600}.ac-note .h .sp{flex:1}
.ac-note .b{white-space:pre-wrap;font-size:14px;margin:3px 0 2px;overflow-wrap:anywhere}
.ac-brk{border-top:1px solid #eef1f4;margin-top:12px;padding-top:10px;font-size:14px}.ac-brk b{font-weight:600}.ac-brk ul{margin:4px 0 6px;padding-left:18px}
.acx,.acx button,.acx input,.acx textarea,.acx select{font-family:var(--body,"Nunito",system-ui,sans-serif)}
.acx .acbar{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center}
.acx .hdx .ac-btn{margin-left:2px}
.hdx .sp~.ac-arr{margin-left:4px}.ac-wrap.ac-one{grid-template-columns:minmax(0,1fr)!important}.ac-foot{margin:10px 0 0}.ac-dts{display:inline-flex;gap:6px;align-items:center}
.ac-stack{border-radius:4px;overflow:hidden;box-shadow:0 2px 2px rgba(0,0,0,.2);background:var(--panel)}.ac-stack>.card{box-shadow:none!important;border:0!important;border-radius:0!important;margin:0!important}
.ac-arr{margin-left:auto;border:0;background:none;color:var(--text);opacity:.8;padding:0;cursor:pointer;display:inline-flex;min-height:0}.ac-shut .ac-arr svg{transform:rotate(180deg)}.ac-shut>:not(.hdx){display:none!important}
.ac-ovb{display:flex;gap:6px;flex-wrap:wrap}.acx .ov .sp{flex:1}.acx .ov b>span{display:inline-flex;gap:5px;align-items:center}.ac-dot2{display:inline-block;width:6px;height:6px;border-radius:50%;background:#ff9c64;margin-left:8px;vertical-align:middle}
.ac-ps.open{color:#65c87a}.ac-ch:disabled{opacity:.65;cursor:default}.ac-chg{table-layout:fixed}@media(min-width:801px){#view .acx .ov{gap:0}#view .acx .ov>div:not(.ac-ovb){min-width:136px;padding-right:12px;box-sizing:border-box}}#view .ac-jstrip>a.on{border-bottom-color:#5096eb}.ac-chg th:first-child{width:40%}.ac-chg th:nth-child(2){width:20%}@media(max-width:800px){.ac-chg{table-layout:auto}}@media(min-width:1101px){.ac-jl th:nth-child(2){width:12%}.ac-jl th:nth-child(3){width:30%}}
.ac-tls{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:16px;margin:0 0 16px}.ac-tls.f{grid-template-columns:repeat(4,minmax(0,1fr))}#view .ph h1:has(.ac-bk){display:flex;align-items:center;flex-wrap:wrap;gap:4px 12px}.ac-bk{width:39px;height:38px;border:0;border-radius:3px;background:var(--panel2);color:var(--text);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;min-height:0}.ac-bk svg,.ac-cv2{width:22px;height:22px;flex:none}.ac-cv2{color:var(--muted)}#view .ph h1 a.ac-c0{color:inherit;cursor:pointer}#view .ph h1 .ac-cr{font-size:24px;font-weight:300;color:var(--link)}#view .ph h1 a.ac-cr{cursor:pointer}#view .ac-btn.ck{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-width:188px;height:45px;font-size:16px;background:#306eba;border-color:#306eba;color:#fff}#view .ac-btn.ck svg{width:20px;height:20px}#view .ac-btn.ck.re{background:#e94b35;border-color:#e94b35}#view .ac-pbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:0 0 14px}#view .ac-pbar .ac-sb{margin-left:auto}#view .ac-t th.gl,#view .ac-t td.gl{border-left:1px solid var(--line)}.ac-ponly{display:none}@media print{.ac-ponly{display:block}.ac-who{display:none!important}#view:has(.ac-who) .ac-tw{display:none}#view .ac-ponly .doc{box-shadow:none}}@media(max-width:1000px){#view .ac-tls.f{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:800px){#view .ph h1 .ac-cr{font-size:18px}#view .ac-pbar .ac-sb{margin-left:0}}
.acx .ac-nf{display:flex;flex-direction:column;align-items:center;text-align:center;gap:4px;padding:36px 24px!important;font-size:14px;line-height:21px;color:var(--muted)}.ac-nf>span{width:72px;height:72px;border-radius:50%;background:var(--accent-soft);color:var(--link);display:flex;align-items:center;justify-content:center;margin-bottom:12px}.ac-nf svg{width:34px;height:34px}.ac-nf b{font-size:16px;font-weight:600;line-height:24px;color:var(--text)}
.ac-ntab{display:flex;flex-wrap:wrap;border-bottom:1px solid var(--line);margin:8px 0 12px}.acx .ac-ntab button{border:0;border-bottom:2px solid transparent;background:none;color:var(--text);font-size:14px;padding:9px 14px;cursor:pointer;min-height:0}.acx .ac-ntab button.on{border-bottom-color:#5096eb}.ac-np p{white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 8px;font-size:14px;line-height:21px}
.acx table.at td .ac-mn{display:inline-block;margin:0 -6px 0 6px;vertical-align:middle}.acx table.at td .ac-mn summary{width:22px;text-align:center;color:var(--link);font-size:17px;line-height:20px}.acx .ac-nm{border:0;background:none;padding:0;color:var(--link);font:inherit;text-align:left;cursor:pointer;min-height:0}.acx table.at tr.ca td{color:var(--muted)}.acx table.at td.ds{color:var(--muted);font-size:13px}.ac-ot0{color:var(--muted);opacity:.55;font-size:12px;line-height:18px;display:block;cursor:default}
#view .ac-cw .whd td{font-size:12px;color:var(--muted)}#view .ac-cw .ft td{font-weight:700}.acx .warnline svg{width:16px;height:16px;vertical-align:-3px;margin-right:6px}
#modal .mbox.ac-est{width:1000px;max-width:calc(100vw - 24px);box-sizing:border-box}.ac-est table{width:100%;border-collapse:collapse;font-size:16px}.ac-est th{font-size:12px;font-weight:500;text-align:right;padding:12px;color:var(--muted);border-bottom:1px solid var(--line)}.ac-est td{padding:14px 12px;border-bottom:1px solid var(--line);text-align:right}.ac-est :is(td,th):first-child{text-align:left}.ac-est tr.g td{font-weight:600}.ac-est .ac-eh{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}.ac-est .ac-eh h2{margin:0}
.ac-iv .hdx{align-items:flex-end;margin-bottom:16px}.acx .ac-ib{font-size:12px;font-weight:500;letter-spacing:.08em;text-transform:uppercase;color:var(--link);cursor:pointer;display:block;margin-bottom:6px}.acx .ac-is{display:inline-flex;gap:8px;align-items:center;color:var(--link);font-size:16px;cursor:pointer}.ac-iv iframe{display:block;width:100%;height:802px;border:1px solid var(--line);border-radius:4px;background:#fff}
#modal .acf label.of{display:flex;flex-direction:row;justify-content:space-between}#modal .acf .of a{color:var(--link);font-weight:400;cursor:pointer}#modal .acf input:read-only,#modal .acf input:disabled{background:var(--panel2)}#modal .ac-ct{display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding:16px 0;font-size:16px}#modal .ac-ct b{font-size:24px;font-weight:400}
#modal .acf{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:26px 15px;margin-bottom:25px}#modal .acf label{display:block;margin:0;font-size:14px;font-weight:600;line-height:20px;color:var(--muted)}#modal .acf .w2{grid-column:1/-1}#modal .acf :is(input,select){width:100%;height:47px;box-sizing:border-box;margin:4px 0 0;font-size:16px;font-weight:400}#modal .acf label i{font-style:normal;color:#e94b35}@media(max-width:1000px){.ac-tls{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:800px){#view .ac-tl small{display:none}#view .ph .ac-mn>div{right:auto;left:0}}.ac-tl{background:var(--panel);border:1.5px solid var(--line);border-radius:4px;padding:16px;min-height:72px;box-sizing:border-box;display:flex;justify-content:space-between;align-items:center;gap:8px}.ac-tl b{font-size:14px;font-weight:600;display:block}.ac-tl small{font-size:11px;line-height:15px;color:var(--muted);display:block}
.ac-tl small{font-weight:500}@media(min-width:1700px){.ac-tl{padding:24px;min-height:99px}.ac-tl b{font-size:20px;font-weight:500}.ac-tl small{font-size:12px;line-height:18px}.ac-tl span:nth-child(n){font-size:24px}}.ac-tl span{font-size:18px;font-weight:500;color:var(--link);white-space:nowrap}.ac-tl span.g{color:#65c87a}.ac-tl span.o{color:#e37f46}.ac-tl span.r{color:#e94b35}.ac-psub{font-size:13px;color:var(--muted);margin:0 0 14px}.ac-psub b{color:var(--text);font-weight:600}.ac-red{color:#e94b35!important}.ac-col{position:relative}.ac-col .ac-btn{visibility:hidden;margin-right:10px;position:absolute;right:100px;top:11px}tr:hover .ac-col .ac-btn,.ac-col .ac-btn:focus{visibility:visible}@media(hover:none){.ac-col .ac-btn{visibility:visible;position:static}}
.acx table.at input{width:100%;min-width:60px;padding:4px 6px;margin:0}
.acx table.at td.x{white-space:nowrap;text-align:right}
.acx table.at tr.ln td{font-size:12.5px;color:rgba(0,0,0,.64);padding:5px 8px;background:#fbfcfd}
@media print{.ac-side,.ac-bar,.ac-tabs,.ac-h .ac-btn,.ac-h .ac-lnk{display:none!important}.ac-wrap{display:block;border:0}#view:has(.ac-stub) .ph,#view:has(.ac-stub) .subtabs,#view:has(.ac-stub) .ac-sum,#view:has(.ac-stub) .ac-tls,#view:has(.ac-stub) .ac-psub,#view:has(.ac-stub) .ac-warnbox{display:none!important}}
`;document.head.appendChild(st)}
const WAGE_KINDS=[["labor","Hourly"],["flat","Flat pay"],["commission","Commission"],["tip","Tip"],["bonus","Bonus"],["reimbursement","Reimbursement"],["advance","Advance"],["deduction","Deduction"],["sales_commission","Sales commission"],["sales_hourly","Sales hourly"],["sales_per_job","Sales per job"],["other","Other"]];
const wkind=k=>(WAGE_KINDS.find(x=>x[0]===k)||[k,k])[1];
const lpct=(pay,bill)=>num(bill)?Math.round(num(pay)/num(bill)*100):null;
const lpctTd=(pay,bill)=>{const p=lpct(pay,bill);return `<td class="r" style="color:${p!=null&&p>33?"var(--bad)":"inherit"}">${p==null||!num(pay)?"—":p+"%"}</td>`};
const hrs=h=>h==null||h===""?"—":r1(num(h))+" h";
/* Smart Moving groups crew by Driver, Foreman and Helper (Crew Member); sales reps are their own group. */
const ROLES=[["driver","Drivers","Driver"],["foreman","Crew Foremen","Crew Foreman"],["helper","Crew Members","Crew Member"],["sales","Sales","Sales"]];
const roleOf=(role,kind)=>kind==="sales"||/sales/i.test(role||"")?"sales":/driver/i.test(role||"")?"driver":/foreman|lead/i.test(role||"")?"foreman":"helper";
const roleName=r=>(ROLES.find(x=>x[0]===r)||["","",""])[2];
const isTravel=l=>l.kind==="labor"&&/travel|trip/i.test(l.description||"");
/* Wage types as Smart Moving names them. b = paid as base × %, pc = default %, a = default amount. */
const WTYPES=[["Crew",[["hourly","labor","Hourly Wage"],["travel","labor","Hourly Wage - Trip/Travel Time"],["office","labor","Hourly Payment - Office work"],["dispatch","labor","Hourly Payment - Dispatch"],["event","labor","Crew Event"],["flat","flat","Lump Sum Payment"],["extra","flat","Extra Payment"],
   ["comm","commission","Commission",{b:1}],["comm_sub","commission","Commission - Invoice Subtotal",{b:1}],["comm_mat","commission","Commission - Materials",{b:1,pc:20,al:"materials commission"}],["comm_pack","commission","Commission - Packing Materials",{b:1,pc:10,al:"packing materials commission"}],["tip","tip","Tip",{al:"tips"}]]],
 ["Bonuses",[["bonus","bonus","Bonus"],["rev_yelp","bonus","Review bonus - Yelp",{a:30}],["rev_google","bonus","Review bonus - Google",{a:20}],["sheet","bonus","Bonus per sheet"],["reimb","reimbursement","Reimbursement"]]],
 ["Deductions",[["ded_job","deduction","Job deduction"],["ded_truck","deduction","Deduction - Damaged truck"],["ded_furn","deduction","Deduction - Damaged furniture"],["ded_other","deduction","Deduction - Other"],["advance","advance","Deduction - Other - Advance"]]],
 ["Sales",[["s_comm","sales_commission","Commission on booked jobs",{b:1,pc:4}],["s_hourly","sales_hourly","Hourly Payment - Sales"],["s_job","sales_per_job","Sales per job"]]],
 ["Other",[["other","other","Other"]]]];
const WT=WTYPES.flatMap(g=>g[1].map(t=>({id:t[0],kind:t[1],name:t[2],...(t[3]||{})})));
const wtFor=w=>{const d=String(w.description||"").toLowerCase(),d2=d.replace(/\s*\(.*$/,"");const is=(t,x)=>t.kind===w.kind&&(t.name.toLowerCase()===x||t.al===x);return WT.find(t=>is(t,d))||WT.find(t=>is(t,d2))||(w.kind==="labor"&&isTravel(w)?WT.find(t=>t.id==="travel"):null)||WT.find(t=>t.kind===(w.kind||"labor"))||WT[0]};
let ACC_COUNTS=null, ACCJ=null, ACCP=null, ACC_ROWS=[], ACC_EL=null;
const accEmbed=()=>!!(ACC_EL&&document.body.contains(ACC_EL));
const ACC_SEL=new Set(), PSEL=new Set(), POPEN=new Set();
function csvDownload(name,rows){const q=v=>{const t=v==null?"":String(v);return /[",\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t};
  const blob=new Blob([rows.map(r=>r.map(q).join(",")).join("\r\n")],{type:"text/csv"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
const accState=()=>{const s=ST.acc&&ST.acc.sec?ST.acc:(ST.acc={sec:"jobs",tab:"pending",q:"",from:"",to:"",off:0,wages:"",bal:"",bq:"",boff:0,bsort:"date",poff:0,ptype:""});if(s.tab==="finalized"||s.tab==="paid")s.tab="close";return s};
function accSide(){const s=accState(),c=ACC_COUNTS||{},sec=ST.accView==="per"?"payroll":s.sec;
  /* like Smart Moving: the top tabs pick Jobs / Payroll / Account Balances, the left list shows only that tab's lists */
  if(sec!=="jobs")return "";
  return `<nav class="ac-side" aria-label="Jobs">${ACC_TABS.map(t=>`<button class="${s.sec==="jobs"&&s.tab===t[0]&&!ST.accView?"on":""}" data-act="accsec" data-s="jobs" data-t="${t[0]}" title="${c[t[0]]!=null?Number(c[t[0]]).toLocaleString()+" jobs":""}"><span>${t[1]}</span></button>`).join("")}</nav>`}
function accTop(tot,right,title){const s=accState(),sec=ST.accView==="per"?"payroll":s.sec,T=[["jobs","Jobs"]].concat(BOOT.me.role==="admin"?[["payroll","Payroll"]]:[]).concat([["balances","Account Balances"]]);
  return ph("Accounting",(ST.accView==="per"?title:(T.find(t=>t[0]===sec)||T[0])[1])+(tot?` <small class="ll-tot">${tot}</small>`:""),right)+`<div class="subtabs" role="tablist">${T.map(t=>`<button role="tab" class="${t[0]===sec?"on":""}" data-act="accsec" data-s="${t[0]}">${t[1]}</button>`).join("")}</div>`}
/* like Smart Moving: the count sits beside the page title and the page's button in the title row */
const shell=(title,tot,right,body)=>{const side=accSide();return `${ST.accView==="job"?"":accTop(tot,right,title)}<div class="ac-wrap ${side?"":"ac-one"}">${side}<div class="ac-main">${body}</div></div>`};
const lnkSel=(chg,first,opts,cur,x="")=>`<select class="cj-f" data-chg="${chg}" aria-label="${esc(first)}" ${x}>${[["",first]].concat(opts).map(o=>`<option value="${esc(o[0])}" ${o[0]===(cur||"")?"selected":""}>${esc(o[1])}</option>`).join("")}</select>`;
const acPager=(act,off,total,size=50)=>{const n=Math.max(1,Math.ceil(total/size)),c=Math.floor(off/size)+1;if(n<2)return "";const P=[];for(let i=1;i<=n;i++)if(i===1||i===n||Math.abs(i-c)<=2)P.push(i);
  const b=(p,l,dis)=>`<button data-act="${act}" data-d="${(p-c)*size}" class="${p===c&&!dis?"on":""}" ${dis?"disabled":""}>${l}</button>`;
  return `<div class="ac-pg" title="${off+1} to ${Math.min(off+size,total)} of ${Number(total).toLocaleString()}">${b(c-1,"« Previous",c===1)}${P.map((p,i)=>(i&&p-P[i-1]>1?'<button disabled>…</button>':"")+b(p,p)).join("")}${b(c+1,"Next »",c===n)}</div>`};
VIEWS.accounting=async()=>{railOn();ST.accView="";await rb();const s=accState();
  if(s.sec==="payroll"&&BOOT.me.role!=="admin"){s.sec="jobs"}
  if(s.sec==="payroll")return accPayroll();
  if(s.sec==="balances")return accBalances();
  return accJobs()};
const BRS=[["San Diego","San Diego"],["San Jose","San Jose"]];
/* the pay periods in the Jobs filter, newest first (payroll is for admins; others keep the plain date ranges) */
let ACC_PF=null;
async function accPF(){if(ACC_PF||BOOT.me.role!=="admin")return;try{ACC_PF=((await acct("periods",{limit:200})).rows||[]).sort((a,b)=>String(b.start_date).localeCompare(String(a.start_date)))}catch(_){}}
async function accJobs(){const s=accState();if(!ACC_PF){const h=location.hash;await accPF();if(location.hash!==h)return}
  /* like Smart Moving, Closed opens on the newest pay period; the other lists open on all of them */
  if(s.auto===1){const p=(ACC_PF||[]).find(x=>x.period_type==="crew_biweekly"&&x.start_date<=BOOT.today);if(p){s.from=p.start_date;s.to=p.end_date;s.auto=2}else s.auto=0}
  return swr("jobs",{tab:s.tab,q:s.q,from:s.from,to:s.to,wages:s.wages,bal:s.bal,branch:s.br||"",sort:s.srt||"",dir:s.dir||"",limit:30,offset:s.off},d=>accJobsR(s,d))}
function jobsHead(rows){const n=ACC_SEL.size,s=accState();rows=rows.filter(j=>j.stage!=="upcoming");
  if(n)return `<tr class="ac-bulk"><th colspan="7"><div class="bb"><b>${n} SELECTED</b><button data-act="accbulk" data-s="closed">Close Jobs</button><button data-act="accbulk" data-s="finalized">Mark Finalized</button><button data-act="accbulk" data-s="pending">Reset to Pending Finalize</button><button data-act="accselclr">Clear</button></div></th></tr>`;
  return `<tr><th class="ck"><input type="checkbox" data-act="accselall" aria-label="Select all" ${rows.length&&rows.every(j=>ACC_SEL.has(j.id))?"checked":""}></th><th>Status</th>${[["name","Customer Name"],["job","Job #"],["type","Service Type"],["date","Job Date"],["bill","Billed"]].map(([k,l])=>`<th class="${k==="bill"?"r ":""}thsort ${s.srt===k?(s.dir==="desc"?"dn":"up"):""}" data-act="accsort" data-k="${k}">${l}</th>`).join("")}</tr>`}
function accJobsR(s,d){const S=d.sums,C=d.counts||{};ACC_COUNTS={...C,bal:d.bal};ACC_ROWS=d.rows;const tabName=(ACC_TABS.find(t=>t[0]===s.tab)||["",""])[1];
  const t0=BOOT.today,m0=t0.slice(0,8)+"01",lm1=addDays(m0,-1),lm0=lm1.slice(0,8)+"01",PF=ACC_PF&&ACC_PF.length,RG=PF?ACC_PF.map(p=>[p.start_date+"|"+p.end_date,p.label||perName(p.start_date,p.end_date,p.period_type)]):[[m0+"|"+t0,"This month"],[lm0+"|"+lm1,"Last month"],[addDays(t0,-13)+"|"+t0,"Last 2 weeks"],[t0.slice(0,5)+"01-01|"+t0,"This year"]],rk=s.from||s.to?s.from+"|"+s.to:"",own=ST.accRg||(rk&&!RG.some(x=>x[0]===rk));
  const bar=`<div class="ac-bar">${lnkSel("accrange","All Payroll Records",RG.concat([["own","Choose dates"]]),own?"own":rk)}${own?`<span class="ac-dts"><input type="date" data-chg="accd" data-f="from" value="${s.from}" aria-label="From"> to <input type="date" data-chg="accd" data-f="to" value="${s.to}" aria-label="To"></span>`:""}
   ${lnkSel("accbranch","All",BRS,s.br,'title="Branch"')}
   ${lnkSel("accbal","All Balances",[["due","Balance due"],["paid","Paid in full"]],s.bal)}
   ${lnkSel("accwages","All Crew Wages",[["ood","Crew Wages Out of Date"]],s.wages)}
   <span class="ac-sb"><input type="search" placeholder="Search jobs..." value="${esc(s.q)}" data-chg="accq" aria-label="Search jobs"></span></div>`;
  const rows=d.rows.map(j=>`<tr class="rw" data-act="accjob" data-id="${j.id}"><td class="ck"><input type="checkbox" data-act="accsel" data-id="${j.id}" aria-label="Select job ${esc(j.job_number)}" ${j.stage==="upcoming"?"disabled":""} ${ACC_SEL.has(j.id)?"checked":""}></td><td>${stg(j.stage)}${j.wages_ood?" "+oodChip():""}</td><td class="w">${esc(j.customer_name||"(no name)")}</td><td><a data-act="accjob" data-id="${j.id}">${esc(j.job_number)}</a></td><td>${esc(j.service_type||j.move_type||"")}</td><td>${sdate(j.service_date)}</td><td class="r">${money(j.bill)}</td></tr>`).join("");
  const foot="";
  $("#view").innerHTML=shell(tabName+" Jobs",`<span title="Billed: ${money(S.bill)}">${Number(d.total).toLocaleString()} total</span>`,"",bar+`<div class="ac-tw"><table class="ac-t ac-jl"><thead id="acchead">${jobsHead(d.rows)}</thead><tbody>${rows||`<tr><td colspan="7" class="ac-empty">${s.wages==="ood"?"No jobs in this view have out-of-date crew wages.":"No jobs match your filters. Try choosing a different filter or changing your search."}</td></tr>`}</tbody></table></div>`+foot+acPager("accpage",s.off,d.total,30))}

/* ---------- one job's accounting page, laid out like Smart Moving's job Accounting tab ---------- */
VIEWS.accjob=async()=>{if(!ST.accJob)return go("accounting");ACC_EL=null;railOn();++ATOK;await rb();ST.accView="job";ACCJ=await acct("job",{id:ST.accJob});renderAccJob()};
const hm=h=>{if(h==null||h==="")return "--";const m=Math.round(num(h)*60);return `${Math.floor(m/60)}h ${m%60}m`};
const kv=(k,v)=>v==null||v===""?"":`<span>${k}</span><span>${v}</span>`;
const SM_CATS=[["Labor","estimated_labor_cost","actual_labor_cost"],["Travel time","travel_time_fees_estimated_cost","travel_time_fees_actual_cost"],["Truck fees","truck_fees_estimated_cost","truck_fees_actual_cost"],["Materials","estimated_materials_cost","actual_materials_cost"],["Additional services","estimated_additional_services_cost","actual_additional_services_cost"],["Trip fees","estimated_trip_fees_cost","actual_trip_fees_cost"],["Fuel surcharge","estimated_fuel_surcharges_cost","actual_fuel_surcharges_cost"],["Valuation","estimated_valuation_cost","actual_valuation_cost"],["Insurance","estimated_insurance_cost","actual_insurance_cost"],["Storage","estimated_prepaid_storage_cost","actual_prepaid_storage_cost"],["Other fees","estimated_other_fees_cost","actual_other_fees_cost"],["Discount","estimated_discount","actual_discount"],["Tax","estimated_tax_amount","actual_tax_amount"],["Credit card fees",null,"credit_card_fees_actual_cost"],["Tips",null,"tip_amount"]];
/* what Smart Moving has for the open job (its own charges, discounts, tax and fees), read only */
function smAcc(d){const p=typeof P!=="undefined"&&P;return accEmbed()&&p&&p.opp&&p.opp.id===d.job.id&&p.smx&&p.smx.acc||null}
function estRows(d){try{if(d.estimate){const C=calcEstimate(normEstimate(d.estimate,d.opp||{}),d.opp||{}),L=(C.lines||[]).filter(l=>num(l.amount)).map(l=>({name:l.label,detail:l.detail||"",est:num(l.amount),total:null}));if(num(C.discount))L.push({name:"Discount",detail:"",est:-Math.abs(num(C.discount)),total:null});if(d.dep_fee)L.push({name:d.dep_fee.label,detail:"",est:num(d.dep_fee.amount),total:null});return L}}catch(_){}return []}
/* nte = the Not-to-Exceed of this job (set in Accounting, else on the estimate). cap = what the charges are above it: the customer does not pay that part */
function chargeRows(d){const R=chargeRows0(d),F=(d.acct&&d.acct.final)||{};R.nte=F.nte!=null?num(F.nte):num(R.nte)||num((d.estimate||{}).nte);R.cap=F.before_nte!=null&&num(F.before_nte)>num(F.final_total)?r2n(num(F.before_nte)-num(F.final_total)):0;return R}
function chargeRows0(d){const F=(d.acct&&d.acct.final)||{},pend=d.job.stage==="pending"||d.job.stage==="upcoming";
  if(Array.isArray(F.lines)&&F.lines.length){const E={};estRows(d).forEach(x=>{E[x.name]=(E[x.name]||0)+x.est}); /* the estimate stays next to the final charge of the same name */
    return {src:"Finalized in the CRM",rows:F.lines.map(l=>{const e=E[l.name];delete E[l.name];return {name:l.name,detail:l.qty!=null&&l.qty!==""?`${l.qty}${l.rate!=null&&l.rate!==""?" × "+money(l.rate):""}`:l.detail||"",est:e??null,total:num(l.amount),...(num(l.disc)?{sub:num(l.sub),disc:num(l.disc)}:{})}})}}
  const A=smAcc(d),C=A&&Array.isArray(A.jobs)?A.jobs.flatMap(j=>j.charges||[]):[];
  if(C.length){const T=A.totals||{},D=(T.discounts||[]).filter(x=>num(x.amount)).map(x=>({name:x.name||"Discount",detail:"",est:pend?-Math.abs(num(x.amount)):null,total:pend?null:-Math.abs(num(x.amount))}));
    return {src:"Smart Moving",nte:num(T.nte),tax:pend?0:num(T.actTax),fees:pend?0:num(T.ccFees),rows:C.map(c=>({name:c.name||"Charge",detail:c.desc||"",est:c.est==null?null:num(c.est),sub:pend?null:num(c.sub),disc:pend?0:num(c.disc),total:pend?null:num(c.total)})).concat(D)}}
  const R=d.sm_jobs||[],sum=k=>R.reduce((x,r)=>x+num(r[k]),0),has=k=>R.some(r=>r[k]!=null);
  const sm=SM_CATS.filter(c=>c[0]!=="Tips"&&((c[1]&&has(c[1])&&sum(c[1]))||(has(c[2])&&sum(c[2])))).map(c=>({name:c[0],detail:"",est:c[1]&&(sum(c[1])||c[0]!=="Discount")?sum(c[1]):null,total:pend&&!sum(c[2])?null:c[0]==="Discount"?-Math.abs(sum(c[2])):sum(c[2])}));
  if(sm.length)return {src:"Smart Moving",rows:sm};
  const L=estRows(d);return L.length?{src:"Estimate (not finalized yet)",rows:L}:{src:"",rows:[]}}
/* the totals card: tax and card fees stand apart from the subtotal, and whatever the charges do not explain is an adjustment */
function chargeTotals(CR,bill){const v=x=>num(x.total??x.est),isT=x=>/^(sales )?tax(es)?$/i.test(x.name),isF=x=>/^(credit )?card (processing )?fees?$|^credit card fees$/i.test(x.name),R=CR.rows,C=R.filter(x=>!isT(x)&&!isF(x));
  const sub=C.reduce((a,x)=>a+(x.sub!=null?x.sub:Math.max(0,v(x))),0),disc=C.reduce((a,x)=>a+num(x.disc)+Math.max(0,-v(x)),0),tax=num(CR.tax)+R.filter(isT).reduce((a,x)=>a+v(x),0),f0=num(CR.fees)+R.filter(isF).reduce((a,x)=>a+v(x),0);
  const cap=num(CR.cap),base=sub-disc+tax-cap,fees=Math.abs(num(bill)-base-f0)<Math.abs(num(bill)-base)?f0:0,gap=r2n(num(bill)-base-fees);
  return {cap,sub:r2n(sub),disc:r2n(disc),tax:r2n(tax),fees:r2n(fees),gap:R.length&&Math.abs(gap)>0.015?gap:0}}
const accBind=d=>{const o=d.opp||{},X=o.extra||{};return (d.estimate||{}).method==="hourly"?"Hourly":X.sm_is_binding===false||(X.sm_is_binding==null&&/interstate/i.test(o.move_type||""))?"Non-Binding":"Binding"};
const isSalesW=w=>/sales/i.test(w.role||"")||String(w.kind||"").startsWith("sales_");
/* AP: the database can keep a role, rates and a crew per job (acctpay.js has the windows); without it the card works as before */
function payrollCard(title,wages,crew,lock,sales,j){const by={},AP=!!(ACCJ&&ACCJ.payx&&window.accPay),cr=Object.fromEntries((crew||[]).map(c=>[c.mover_id,c]));wages.forEach(w=>{(by[w.mover_id]=by[w.mover_id]||{id:w.mover_id,name:w.name,role:w.role,L:[]}).L.push(w)});
  if(!sales||AP)(crew||[]).forEach(c=>{if(!by[c.mover_id])by[c.mover_id]={id:c.mover_id,name:c.name,role:c.role||(sales?"Sales":""),L:[],none:true};else if(AP&&!sales)by[c.mover_id].role=c.role});
  const P=Object.values(by).sort((a,b)=>ROLES.findIndex(r=>r[0]===roleOf(a.role,sales?"sales":"crew"))-ROLES.findIndex(r=>r[0]===roleOf(b.role,sales?"sales":"crew"))||String(a.name).localeCompare(b.name));
  const tot=wages.reduce((x,w)=>x+num(w.amount),0),jn=esc(String(j.job_number).split(",")[0]),dt=j.service_date||"";
  const OP=ST.ajOpen=ST.ajOpen||{},pre=j.stage==="pending"||j.stage==="upcoming",lk=lock?"This job is closed. Click Reopen Job to change its wages.":"",lab=tot-wages.reduce((x,w)=>x+(w.kind==="tip"?num(w.amount):0),0),tip=!sales&&num(j.bill)&&tot?`Crew pay without tips is ${lpct(lab,j.bill)}% of the invoice (target 33% or less). ${lk}`:lk;
  /* like Smart Moving, the buttons of a closed job stay in place and cannot be clicked */
  const hb=(a,l,x="")=>`<button class="ac-ch" ${lock?'disabled title="Reopen the job first"':`data-act="${a}" ${x}`}>${l}</button>`,mn=(l,B)=>`<details class="ac-mn"><summary aria-label="${l}">⋮</summary><div>${B}</div></details>`;
  const line=l=>{const c=["commission","sales_commission"].includes(l.kind)?comParts(l):null,t=c?(/^commission/i.test(c.k)?c.k:"Commission - "+c.k):l.description||wkind(l.kind);
    return `<tr class="ln"><td title="${esc(l.description||"")}">${esc(t)}${l.source==="crm_auto"?" · auto":""}${l.period?" · "+esc(l.period):""}</td><td class="r">${c?c.base||"--":l.hours!=null?hm(l.hours):"--"}</td><td class="r">${c?c.rate||"--":l.rate!=null?money(l.rate):"--"}</td><td class="r">${money(l.amount)}${lock?"":mn("Wage actions",`<button data-act="wageedit" data-id="${l.id}">Edit</button><button class="ac-red" data-act="wagedel" data-id="${l.id}">Remove</button>`)}</td></tr>`};
  const roleSel=x=>`<select class="ap-role" data-act="apnone" data-chg="aprole" data-id="${x.id}" data-was="${roleOf(x.role,"crew")}" aria-label="Role of ${esc(x.name)}">${["helper","driver","foreman"].map(k=>`<option value="${k}" ${roleOf(x.role,"crew")===k?"selected":""}>${roleName(k)}</option>`).join("")}</select>`;
  const chips=x=>(x.none?' <span class="ac-ood">No wages</span>':"")+(AP&&!sales&&cr[x.id]&&cr[x.id].stale?' <span class="ac-ood" title="Click the three dots, then Recalculate Payroll">Role changed</span>':"")+(!sales&&cr[x.id]&&!num(cr[x.id].hourly_rate)?' <span class="ac-ood" title="Payroll is calculated with $0 an hour until a rate is saved">No pay rate</span>':"");
  const acts=x=>(sales?(AP?`<button data-act="apscalc" data-id="${x.id}">Recalculate Payroll</button><button data-act="aprates" data-id="${x.id}" data-s="1">Pay Rates</button>`:""):`<button data-act="ajgen" data-r="1" ${AP?`data-id="${x.id}"`:'title="Works out the whole crew again"'}>Recalculate Payroll</button>${AP?`<button data-act="aprates" data-id="${x.id}">Pay Rates</button>`:""}${window.accPay?`<button data-act="aptime" data-id="${x.id}">View Time Card</button>`:""}`)+(x.L.length||AP?`<button class="ac-red" data-act="ajwagerm" data-id="${x.id}" data-s="${sales?1:""}">Remove</button>`:"");
  const over=!sales&&num(j.bill)&&lab/num(j.bill)>0.33,sood=sales&&AP&&ACCJ.payx.sales_ood;
  return `<div class="card">${sood||over?`<div class="warnline">${sood?"Sales wages are out of date.":`Crew pay is ${(lab*100/num(j.bill)).toFixed(1)}% of the invoice. It should be 33% or less: check the hours, rates and charges.`}</div>`:""}${!sales&&j.wages_ood?`<div class="warnline" title="The charges, time or tips changed after they were calculated.${lock?" Reopen the job, then":""} Click Recalculate Payroll to include the latest amounts."><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.500v.5"/></svg>Crew wages are out of date.</div>`:""}<div class="hdx"><h3>${title}</h3>${tip?`<i class="ac-i" title="${tip}">i</i>`:""}${sales?(AP?hb("apadd","Add Sales",'data-s="1"')+hb("apscalc","Recalculate Payroll"):hb("wageadd","Add Sales",`data-job="${jn}" data-date="${dt}" data-wt="s_comm"`)):(AP?hb("apadd","Add Crew"):hb("wageadd","Add Crew",`data-job="${jn}" data-date="${dt}"`))+hb("ajgen","Recalculate Payroll",'data-r="1"')+(lock?"":mn("More payroll actions",`<button data-act="ajgen">Calculate only missing wages</button><button data-act="prmodal">Pay Rules</button>`))}<span class="sp"></span><b style="font-weight:500">${money(tot)}</b></div>
   ${P.length?`<table class="at ac-cw"><thead><tr><th>${sales?"Sales Person":"Crew Member"}</th><th></th><th></th><th class="r">Total</th></tr></thead>${P.map(x=>{const h=x.L.filter(l=>l.kind==="labor"||l.kind==="sales_hourly").reduce((a,l)=>a+num(l.hours),0),t=x.L.reduce((a,l)=>a+num(l.amount),0),k=(sales?"s":"c")+x.id;
     return `<tbody class="${OP[k]?"on":""}"><tr class="p" data-act="ajcrow" data-k="${k}"><td><svg class="ac-cv" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>${esc(x.name)}${chips(x)}</td><td>${AP&&!sales&&!lock?roleSel(x):esc(x.role?String(x.role).replace(/^[a-z]/,c=>c.toUpperCase()):roleName(roleOf(x.role,"crew")))}</td><td class="r">${lock?"":`<button class="ac-ch" data-act="wageadd" data-mover="${x.id}" data-job="${jn}" data-date="${dt}" data-wt="${sales?"s_comm":"hourly"}">Add Wage</button>`}</td><td class="r" title="${h?hm(h):""}"><b>${money(t)}</b>${lock||!acts(x)?"":mn("Actions for "+esc(x.name),acts(x))}</td></tr>`+
      (x.L.length?`<tr class="ln whd"><td>Wage Type</td><td class="r">Amount</td><td class="r">Rate</td><td class="r">Total</td></tr>${x.L.map(line).join("")}<tr class="ln ft"><td>Total</td><td></td><td></td><td class="r">${money(t)}</td></tr>`:'<tr class="ln"><td colspan="4">No wages yet.</td></tr>')+"</tbody>"}).join("")}</table>`:`<p class="sml muted" style="margin:8px 0 0">${sales?"No sales wages on this job.":"No crew, yet. Add crew to this job to see them here."}</p>`}</div>`.replace(/<h3>([^<]*) Summary<\/h3>/,(m,a)=>pre?`<h3>${a} Preview</h3>`:m)}
/* what someone typed on this job and did not save yet: drawing the page again must not lose it */
const accFld=e=>e.id?"#"+e.id:e.closest("tr[data-truck]")&&e.name?e.closest("tr").dataset.truck+"|"+e.name:"";
function accTyped(id){const box=document.querySelector(`.acx[data-job="${id}"]`);return box?$$("input,textarea",box).filter(e=>accFld(e)&&e.value!==e.defaultValue).map(e=>[accFld(e),e.value]):[]}
function accPutBack(K){if(!K.length)return;const by=new Map($$(".acx input,.acx textarea").map(e=>[accFld(e),e]));K.forEach(([k,v])=>{const e=by.get(k);if(e)e.value=v})}
function renderAccJob(){if(window.accPaySync)window.accPaySync(ACCJ);const d=ACCJ,j=d.job,o=d.opp||{},a=d.acct||{},F=a.final||{},adm=BOOT.me.role==="admin",W=a.weights||{};
  const wages=d.wages||[],closed=j.stage==="closed",fin=j.stage==="finalized"||j.stage==="paid",sm=d.sm_jobs||[];
  const emb=accEmbed();
  /* the other pages of this job (Profitability, invoice, estimate) read the final bill from the open job */
  if(typeof P!=="undefined"&&P&&P.opp&&P.opp.id===j.id){P.acctFinal=F.final_total!=null&&F.final_total!==""&&j.stage!=="pending"&&j.stage!=="upcoming"?F:null}
  const split=(a,l,M)=>`<span class="ac-spl"><button class="ac-btn p" data-act="${a}">${l}</button><details class="ac-mn"><summary class="ac-btn p" aria-label="More actions">▾</summary><div>${M.map(m=>`<button data-act="${m[0]}" ${m[2]||""}>${m[1]}</button>`).join("")}</div></details></span>`;
  const btns=(emb?"":`<button class="ac-btn" data-act="accback">‹ Jobs</button>`)+(j.stage==="pending"?split("ajfinal","Finalize",[["ajfinal","Finalize without wages",'data-nowage="1"'],["ajinvoice","Send Invoice"]]):fin?split("ajclose","Close Out Job",[["ajfinal","Re-Finalize"],["ajstage","Reset",'data-s="pending" title="Back to Pending Finalize"'],["ajinvoice","Send Invoice"]]):closed?split("ajreopen","Reopen Job",[["ajstage","Reset",'data-s="pending" title="Back to Pending Finalize"'],["ajinvoice","Send Invoice"]]):"");
  const cnt=v=>String(v||"").split(",").filter(x=>x.trim()).length||null;
  const ovi=p=>`<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${p}"/></svg>`,I_T=ovi("M2 6h12v11H2zM14 10h4l4 4v3h-8M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4"),I_P=ovi("M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-5 4-7 8-7s8 2 8 7"),I_C=ovi("M4 6h16v14H4zM4 10h16M8 3v4M16 3v4");
  const ov=(k,x)=>`<div><div class="lbl">${k}</div><b><span title="Trucks">${I_T} ${x.t??"--"}</span><span title="Crew">${I_P} ${x.c??"--"}</span></b></div>`;
  const smH=sm.some(r=>r.actual_time_hours!=null)?sm.reduce((x,r)=>x+num(r.actual_time_hours),0):null;
  const labor=F.labor_hours!=null&&F.labor_hours!==""?num(F.labor_hours):smH!=null?smH:j.hours,travel=num(F.travel_hours),drive=num(F.drive_hours),bill=F.billable_hours!=null&&F.billable_hours!==""?num(F.billable_hours):labor!=null?num(labor)+drive+(F.include_travel?travel:0):null;
  const CR=chargeRows(d),tips=window.accTips?window.accTips(d):num(j.tips),pend=j.stage==="pending"||j.stage==="upcoming",TT=chargeTotals(CR,j.bill),sub=TT.sub,disc=TT.disc;
  const T=a.truck||{},tn=String(j.truck_names||"").split(",").map(x=>x.trim()).filter(Boolean);if(!tn.length)tn.push("Truck");
  const AC=d.activity||{},tI=t=>`<i class="ac-i" title="${t}">i</i>`,mnu=(l,B)=>`<details class="ac-mn"><summary aria-label="${l}">⋮</summary><div>${B}</div></details>`;
  const pT=t=>new Date(t).toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit"}).replace(" ",""),pD=t=>new Date(t).toLocaleDateString("en-US",{month:"2-digit",day:"2-digit",year:"numeric"}),dtA=t=>pD(t)+" @ "+pT(t),span=(x,y)=>x?dtA(x)+(y?" - "+(pD(y)===pD(x)?"":pD(y)+" @ ")+pT(y):""):"";
  const travelRow=`<tr><td>Travel Time${F.include_travel?"":" (Not Included)"}${tI("Time from office to origin plus destination back to office.")}</td><td></td><td class="r">--</td><td class="r">${travel?hm(travel):"--"}</td></tr>`;
  const left=`
  <div class="card"><div class="hdx"><h3>Job Overview</h3><span class="sp"></span></div>
   <div class="ov"><div><div class="lbl">Schedule</div><b>${I_C} ${esc(sdate(j.service_date))}</b></div>${ov("Estimated",{t:o.trucks,c:o.crew})}${ov("Dispatched",{t:cnt(j.truck_names),c:(d.crew||[]).length||cnt(j.crew_names)})}${ov("Invoiced",pend?{}:{t:j.trucks_n,c:j.crew_n})}<span class="sp"></span><div class="ac-ovb">${btns}</div></div></div>
  ${pend?`<div class="card ac-nf"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 8h18v12H3zM8 8V5h8v3M3 13h18M12 12v3"/></svg></span><b>Job needs to be finalized.</b>Please finalize jobs before viewing charges in accounting.${(c=>c&&c.at?`<span class="sml" style="display:block;margin-top:6px">Completed by the movers in their app: ${esc(c.by||"")}, ${esc(fts(c.at))}${c.carry&&num(c.balance)>0?`. Balance left for the office: ${money(c.balance)}`:""}</span>`:"")((o.extra||{}).crew_complete)}</div>`:`
  <div class="card"><div class="hdx"><h3>Job Time</h3>${[["ajdedadd","Add Deduction"],["ajtimes","Edit Times"]].map(b=>`<button class="ac-ch" ${closed?'disabled title="Reopen the job to change its times"':`data-act="${b[0]}"`}>${b[1]}</button>`).join("")}<span class="sp"></span><b style="font-weight:500">${hm(bill)}</b></div>
   <table class="at"><thead><tr><th>Times</th><th>Description</th><th class="r">Estimated</th><th class="r">Actual</th></tr></thead><tbody>
    <tr><td>Labor Time${tI("Time worked on the job, including any drive time between origin and destination.")}</td><td class="ds">${span(F.start_at||AC.start,F.end_at||AC.finish)}</td><td class="r">${hm(o.est_hours)}</td><td class="r">${hm(F.gross_labor_hours??labor)}</td></tr>
    ${(F.deduction_list||[]).filter(x=>num(x.hours)).map(x=>`<tr><td>Deduction</td><td class="ds">${esc(x.reason||"")}</td><td class="r">--</td><td class="r ac-red">-${hm(x.hours)}</td></tr>`).join("")}
    ${drive?`<tr><td>Double Drive Time${tI("The drive between the stops, billed a second time.")}</td><td></td><td class="r">--</td><td class="r">${hm(drive)}</td></tr>`:""}
    ${F.include_travel?travelRow:""}<tr class="sum"><td colspan="3">Billable Hours${tI("Rounded up to the quarter hour.")}</td><td class="r">${hm(bill)}</td></tr>${F.include_travel?"":travelRow}</tbody></table>
   <table class="at"><thead><tr><th>Crew Activity</th><th></th></tr></thead><tbody>${[["on_the_way","En Route"],["arrive","Arrived"],["start","Started"],["load_start","Loading"],["load_finish","Finished Loading"],["unload_start","Unloading"],["finish","Ended"]].map(x=>`<tr><td>${x[1]}</td><td class="r">${AC[x[0]]?dtA(AC[x[0]]):"--"}</td></tr>`).join("")}<tr class="sum"><td>Closed</td><td class="r">${closed&&a.closed_at?dtA(a.closed_at):closed&&j.closed_at?sdate(j.closed_at):"--"}</td></tr></tbody></table></div>
  <div class="card"><div class="hdx"><h3>Charge Summary</h3><button class="ac-ch" ${closed?'disabled title="Reopen the job to change its charges"':'data-act="ajchg" data-i="new"'}>Add Charge</button><span class="sp"></span><b style="font-weight:500" title="${esc(CR.src)}">${money(j.bill)}</b></div>
   ${CR.rows.length?`<table class="at ac-chg"><thead><tr><th>Charges</th><th class="r">Estimated</th><th class="r">Subtotal</th><th class="r">Discount</th><th class="r">Total</th></tr></thead><tbody>${CR.rows.map((r,i)=>`<tr><td class="nm" title="${esc(r.detail||"")}"><button class="ac-nm" data-act="ajchg" data-i="${i}">${esc(r.name)}</button></td><td class="r">${r.est==null?"--":money(r.est)+`<i class="ac-i" title="Subtotal: ${money(r.est)} / Discount: $0.00">i</i>`}</td><td class="r">${r.total==null?"--":money(r.sub??r.total)}</td><td class="r">${num(r.disc)?"-"+money(r.disc):"--"}</td><td class="r">${r.total==null?"--":money(r.total)}${r.est!=null&&r.total!=null&&Math.abs(num(r.est)-num(r.total))>0.005?'<i class="ac-dot2" title="Different from the estimate"></i>':""}${closed?"":mnu("Charge actions",`<button data-act="ajchg" data-i="${i}">Edit Charge</button><button class="ac-red" data-act="ajchgrm" data-i="${i}">Remove Charge</button>`)}</td></tr>`).join("")}
    ${[[TT.fees&&num(CR.fees),"Credit Card Fees"],[num(CR.tax),"Sales Tax"]].map(x=>x[0]?`<tr><td>${x[1]}</td><td class="r">--</td><td></td><td></td><td class="r">${money(x[0])}</td></tr>`:"").join("")}${TT.cap?`<tr><td title="The charges above the Not-to-Exceed. The customer does not pay this part">Over Not-to-Exceed</td><td class="r">--</td><td></td><td></td><td class="r">-${money(TT.cap)}</td></tr>`:""}${TT.gap?`<tr><td title="The saved bill and the charges listed here differ by this much">Adjustment</td><td class="r">--</td><td></td><td></td><td class="r">${money(TT.gap)}</td></tr>`:""}
    <tr class="sum"><td>Total</td><td class="r">${money(j.est_total)}</td><td></td><td></td><td class="r">${money(j.bill)}</td></tr><tr><td>Tips</td><td></td><td></td><td></td><td class="r">${money(tips)}${closed?"":mnu("Tips actions",'<button data-act="ajtips">Edit Tips</button>')}</td></tr></tbody></table>`:`<p class="sml muted" style="margin:8px 0 0">No charges yet. Click Add Charge.</p>`}
</div>`}
  ${adm?payrollCard("Crew Payroll Summary",wages.filter(w=>!isSalesW(w)),d.crew,closed,false,j)+payrollCard("Sales Payroll Summary",wages.filter(isSalesW),(d.payx||{}).sales||[],closed,true,j):""}
  <div class="card"><div class="hdx"><h3>Truck ${pend?"Preview":"Summary"}</h3></div><table class="at"><thead><tr><th>Truck</th><th>Driver</th><th>Start odometer</th><th>End odometer</th><th class="r">Miles</th><th>Fuel $</th><th>Tolls / parking $</th><th>Notes</th></tr></thead><tbody>${tn.map(n=>{const t=T[n]||{},mi=num(t.odo_end)&&num(t.odo_start)?num(t.odo_end)-num(t.odo_start):null;return `<tr data-truck="${esc(n)}"><td><b style="font-weight:500">${esc(n)}</b></td><td><input name="driver" value="${esc(t.driver||"")}"></td><td><input name="odo_start" type="number" value="${esc(t.odo_start??"")}"></td><td><input name="odo_end" type="number" value="${esc(t.odo_end??"")}"></td><td class="r">${mi==null?"--":mi.toLocaleString()}</td><td><input name="fuel" type="number" step="any" value="${esc(t.fuel??"")}"></td><td><input name="tolls" type="number" step="any" value="${esc(t.tolls??"")}"></td><td><input name="notes" value="${esc(t.notes||"")}"></td></tr>`}).join("")}</tbody></table><div class="acbar"><button class="ac-btn s" data-act="ajtruck">Save Truck Summary</button></div></div>
  ${(()=>{const L=((o.extra||{}).legs||{}).legs,g=Array.isArray(L)&&L.length>2?L:null,m=(...k)=>k.reduce((x,i)=>x+num(g[i].min),0),mi=(...k)=>r1(k.reduce((x,i)=>x+num(g[i].mi),0)),t=v=>Math.floor(v/60)+"h "+Math.round(v%60)+"m";
    return `<div class="ac-stops"><h3>Stops</h3>${[["RT",0,1,2],["O → O",0],["O → D",1],["D → O",2],["Travel",0,2]].map(([k,...x])=>`<span><b>${k}</b> ${g?t(m(...x))+" / "+mi(...x)+" mi":"--"}</span>`).join("")}</div>`})()}
  <div class="card"><div class="hdx"><h3>Job Notes</h3><span class="sp"></span><span class="sml muted" id="aj_ncount"></span></div>
   ${(()=>{const n=(d.estimate&&d.estimate.notes)||{},X=o.extra||{},cur=ST.ajNote||"acc",tx=t=>`<p>${esc(t||"--")}</p>`,FB=(d.feedback||[]).map(f=>`<p><b>${esc(f.by||"Crew")}</b> <span class="sml muted">${esc(fts(f.at))}</span>\n${esc(f.text)}</p>`).join("");
     const N=[["acc","Accounting",`<textarea id="aj_notes" style="min-height:90px" placeholder="Anything about the payment, payroll or the move that accounting should know">${esc(a.notes||"")}</textarea><div class="acbar"><button class="ac-btn s" data-act="ajnotes">Save Notes</button>${a.updated_by?`<span class="sml muted">Last saved ${fts(a.updated_at)} by ${esc(a.updated_by)}</span>`:""}</div>${brkNote(j,o)}`],
      ["int","Internal",tx(n.internal)+(o.notes?`<p class="sml muted"><b>Sales notes:</b> ${esc(o.notes)}</p>`:"")],["cus","Customer",tx(n.customer)],["crew","Crew Notes",tx(n.crew)],["fb","Crew Feedback",FB||tx("")],["dis","Dispatcher Notes",tx(X.dispatch_notes)],
      ["all","All Notes",`<textarea id="aj_newnote" style="min-height:60px" placeholder="Add a note"></textarea><div class="acbar"><button class="ac-btn s" data-act="ajaddnote">Add Note</button></div><div id="aj_notelist" class="ac-notes"><p class="sml muted">Loading notes…</p></div>`]];
     return `<div class="ac-ntab" role="tablist">${N.map(x=>`<button role="tab" class="${x[0]===cur?"on":""}" data-act="ajntab" data-t="${x[0]}">${x[1]}</button>`).join("")}</div>${N.map(x=>`<div class="ac-np" data-np="${x[0]}" ${x[0]===cur?"":"hidden"}>${x[2]}</div>`).join("")}`})()}</div>`;
  const pays=d.payments||[],SI=(emb&&typeof P!=="undefined"&&P&&P.smx&&P.smx.info)||{},E0=d.estimate||{},X0=o.extra||{};
  const HIS=[["Completed",sdate(j.completed_at)],["Finalized",a.finalized_at?fts(a.finalized_at)+" by "+(a.finalized_by||""):""],[closed?"Closed":"Last closed",a.closed_at?fts(a.closed_at)+" by "+(a.closed_by||""):j.closed_at?sdate(j.closed_at):""],["Invoice sent",a.invoiced_at?fts(a.invoiced_at):""]].filter(x=>x[1]&&x[1]!=="--").map(x=>x.join(": ")).join("\n")||"No history yet";
  const bind=accBind(d);let trf="";try{const t=emb&&typeof tariffOf==="function"&&tariffOf(o);trf=t?t.name:""}catch(_){}
  const kI=(p,l,x)=>`<a ${x}>${ovi(p)}${l}</a>`,PT=ST.ajPay||"tx";
  const NTE=num(CR.nte),nteOn=!!(window.accNteOn&&window.accNteOn());
  const right=`
  <div class="card"><h3 class="ct" style="margin:0 0 10px;font-size:16px;font-weight:500">Information <i class="ac-i" title="${esc(HIS)}">i</i></h3>
   <div class="kvr">${kv("Quote",esc(String(j.quote_number)))}${emb?"":kv("Job #",esc(j.job_number))+kv("Customer",esc(j.customer_name||""))+kv("Phone",esc(j.phone||o.phone||""))}${kv("Binding Type",bind)}${kv("Branch",esc(String((o.extra||{}).branch||(sm.find(x=>x.branch_name)||{}).branch_name||"San Diego").replace(" (National City)","")))}${kv("Tariff",esc(trf))}${kv("Type",esc([...new Set([j.move_type||o.move_type,j.service_type].filter(Boolean))].join(", ")))}${kv("Sales",esc(j.sales_rep||""))}${kv("Estimator",esc(SI.estimator||"Unassigned"))}${kv("Move Coordinator",esc(SI.coordinator||"Unassigned"))}${kv("Source",esc(o.source||""))}${kv("Signed at",o.signed_at?fts(o.signed_at):"")}${kv("Lead Status",esc(o.lead_status||""))}${kv("Tags",(SI.tags||[]).map(esc).join(", ")||"--")}</div>
   <div class="links">${kI("M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7z","Send Invoice",'data-act="ajinvoice"')}${kI("M5 3h10l4 4v14H5zM9 12h6M9 16h6","Activity",`data-act="open" data-id="${j.id}" data-tab="sales"`)}${kI("M8 8h12v12H8zM16 8V4H4v12h4","Docs",emb?'data-act="smxdocopen"':`data-act="ajdocs" data-id="${j.id}"`)}</div></div>
  <div class="card ot"><div class="hdx" style="margin-bottom:4px"><h3 style="font-weight:500">Opportunity Total</h3><span class="sp"></span><button class="ac-ch" data-act="ajest">View Estimated</button></div>
   <div class="l"><span>Subtotal</span><span>${pend?"--":money(sub||j.bill)}</span></div><div class="l"><span>Discounts${fin?`<a class="ac-sl" data-act="ajchg" data-i="disc">+ Add Discount</a>`:`<span class="ac-ot0" title="${pend?"Finalize":"Reopen"} the job first">+ Add Discount</span>`}</span><span>${disc&&!pend?"-"+money(disc):"--"}</span></div>
   <div class="l"><span>Subtotal <small>(Less Discounts)</small></span><span>${pend?"--":money((sub||num(j.bill))-disc)}</span></div><div class="l"><span title="The most the customer pays for this move">${NTE&&!pend?`Not-to-Exceed${fin&&nteOn?`<a class="ac-sl" data-act="ajnte">Change</a>`:""}`:!nteOn?"Not-to-Exceed":fin?`<a class="ac-sl" style="margin-left:0" data-act="ajnte">+ Add Not-to-Exceed</a>`:`<span class="ac-ot0" style="margin-left:0" title="${pend?"Finalize":"Reopen"} the job first">+ Add Not-to-Exceed</span>`}</span><span>${NTE&&!pend?money(NTE):"--"}</span></div>${TT.cap&&!pend?`<div class="l"><span title="The charges above the Not-to-Exceed. The customer does not pay this part">Over Not-to-Exceed</span><span>-${money(TT.cap)}</span></div>`:""}${pend?"":`${TT.tax?`<div class="l"><span>Sales Tax</span><span>${money(TT.tax)}</span></div>`:""}${TT.fees?`<div class="l"><span>Card Fees</span><span>${money(TT.fees)}</span></div>`:""}`}${TT.gap&&!pend?`<div class="l"><span title="The bill and the charges differ by this much">Adjustment</span><span>${money(TT.gap)}</span></div>`:""}
   <div class="l"><span>Grand Total</span><span>${pend?"--":money(j.bill)}</span></div><div class="l blue"><span>Payments</span><span>${money(j.paid)}</span></div>
   <div class="l" style="border:0"><span>${pend?"Outstanding Balance":"Balance Due"}</span>${(b=>`<span style="${b>0.005?"color:var(--bad);font-weight:600":""}">${b>0.005?money(b):b<-0.005?money(-b)+" credit":"--"}</span>`)(num(j.bill)?num(j.bill)-num(j.paid):num(j.balance))}</div></div>
  <div class="card ac-pay"><div class="hdx"><h3>Payments</h3><span class="sp"></span><button class="ac-lnk" data-act="${emb&&typeof ACT.dppaymenu==="function"&&P&&P.opp&&P.opp.id===j.id?"dppaymenu":"ajpaym"}">+ Payment</button></div>
   <p class="sml">Captured, pending, and refunded payments for this opportunity</p>
   <div class="ac-pt">${[["tx","Transactions"],["cards",`Cards <span id="pc_badge">${emb&&window.crmCardBadge?window.crmCardBadge():""}</span>`],["ec","E-Check"]].map(x=>`<button class="${PT===x[0]?"on":""}" data-act="ajptab" data-t="${x[0]}">${x[1]}</button>`).join("")}</div>
   ${window.accPayBody?window.accPayBody(d,PT,emb):'<p class="ac-pe">The payments did not load. Refresh the page.</p>'}</div>
  <div class="card"><div class="hdx"><h3>Weights</h3><span class="sp"></span><button class="ac-ch" ${closed?'disabled title="Reopen the job first"':'data-act="ajwedit"'}>Edit Weights</button></div><p class="sml muted" style="margin:0 0 8px">${W.gross||W.net?"Scale Ticket":"Manual Entry"}</p>
   <div class="kvr">${kv("Volume (cuft)",j.volume?Math.round(num(j.volume)).toLocaleString():"--")}${kv("Weight (lbs)",j.weight?num(j.weight).toLocaleString():"--")}${kv("Net (lbs)",W.net&&num(W.net)!==num(j.weight)?num(W.net).toLocaleString():"")}${kv("Scale ticket #",esc(W.ticket||""))}</div>
   <div class="ac-wf" ${ST.ajWe?"":"hidden"}><div class="grid" style="margin-top:12px">${fld("Gross (lbs)","aw_gross",W.gross,"number")}${fld("Tare (lbs)","aw_tare",W.tare,"number")}${fld("Net (lbs)","aw_net",W.net,"number","",'placeholder="gross − tare"')}${fld("Scale ticket #","aw_ticket",W.ticket)}${fld("Scale location","aw_scale",W.scale,"text","w2")}</div>
   <div class="acbar"><button class="ac-btn s" data-act="ajweights">Save Weights</button></div></div></div>`;
  const strip=`<div class="card ac-jstrip"><a class="on"><b>${esc(String(j.service_type||j.move_type||o.move_type||"Moving").replace(/([a-z])([A-Z])/g,"$1 $2"))}</b><span><span>${esc(sdate(j.service_date))}</span><span>${esc(String(j.job_number).split(",")[0])}</span></span></a>${emb&&window.accSmCopy?`<span class="sp"></span><a class="ac-smc" data-act="ajsmcopy" title="What Smart Moving has for this job (read only)">Smart Moving copy</a>`:""}</div>`;
  const keep=accTyped(j.id);
  (emb?ACC_EL:$("#view")).innerHTML=`<div class="smx2 acx" data-job="${j.id}"><div class="smx"><div class="col"><div class="hdx ac-ttl"><h2 class="t">Accounting - #${esc(String(j.quote_number))}</h2>${emb?"":`<span class="muted" style="font-size:15px">${esc(j.customer_name||"")}</span>`}${j.stage==="paid"?' <span class="ac-paid">Paid</span>':""}</div>
   <div class="ac-stack">${strip}${left}</div></div><div class="col">${right}</div></div></div>`;
  /* every section opens and closes with its arrow; Job Time starts closed, as in Smart Moving */
  $$(".ac-stack>.card:not(.ac-jstrip)").forEach(c=>{const h=c.querySelector(".hdx"),k=h&&h.querySelector("h3")&&h.querySelector("h3").textContent;if(!k)return;const O=ST.acSec=ST.acSec||{"Job Time":1,"Truck Summary":1,"Truck Preview":1};c.classList.toggle("ac-shut",!!O[k]);
    h.insertAdjacentHTML("beforeend",`<button class="ac-arr" data-act="acsec" data-k="${esc(k)}" aria-label="Open or close ${esc(k)}" aria-expanded="${!O[k]}"><svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 14l5-5 5 5"/></svg></button>`)});
  accPutBack(keep);
  if(window.sfAccSync)window.sfAccSync(d); /* the button on the Estimate tab follows the new stage */
  accNotes(j.id,o);
}
/* Scheduled breaks: a 15 minute paid break every 3 hours from the start, and an off-duty 30 minute meal break that starts before the end of the 5th hour (a second one before the end of the 10th). A plan only: nothing here says a break was taken. Same rule in crew.html */
function brkPlan(start,hours){const L=[];for(let k=1;k<=4;k++)L.push([k*180,"15 minute paid break",k*3]);L.push([270,"30 minute meal break, off duty",5],[570,"second 30 minute meal break, off duty",10]);
  const t=m=>{const x=start+m,h=Math.floor(x/60)%24;return (h%12||12)+":"+String(x%60).padStart(2,"0")+(h>=12?" PM":" AM")};
  const all=L.sort((a,b)=>a[0]-b[0]).map(x=>({at:t(x[0]),what:x[1],on:hours>x[2]}));return {on:all.filter(x=>x.on),later:all.filter(x=>!x.on).slice(0,3)}}
function brkNote(j,o){if(!j.service_date||String(j.service_date)<"2026-12-30")return ""; /* older jobs never had a break plan, so none is written on them */
  const h=num(o.est_hours),pm=num((o.extra||{}).start_hr||8)>=12,B=brkPlan(pm?765:465,h),li=L=>L.map(x=>`<li>${x.at} ${esc(x.what)}</li>`).join("");
  return `<div class="ac-brk"><b>Scheduled breaks</b> <span class="sml muted">Crew start ${pm?"12:45 PM":"7:45 AM"}, ${h?hm(h)+" estimated":"no estimated hours yet"}</span>${B.on.length?`<ul>${li(B.on)}</ul>`:""}${B.later.length?`<div class="sml muted">If the job runs longer: ${B.later.map(x=>x.at+" "+esc(x.what)).join(", ")}.</div>`:""}<div class="sml muted">This is the schedule shown in the crew app. It is not a record that the breaks were taken.</div></div>`}
/* Notes, like the notes on Smart Moving's job: Smart Moving's own notes, the CRM's notes, the sales notes and the accounting note, newest first */
const SMN=new Map(),CRMN=new Map();
function drawNotes(id,o){const box=$("#aj_notelist");if(!box||!ACCJ||ACCJ.job.id!==id)return;
  const a=ACCJ.acct||{},all=[...(SMN.get(id)||[]),...(CRMN.get(id)||[])];
  if(a.notes)all.push({at:a.updated_at,by:a.updated_by||"",body:a.notes,src:"Accounting note"});
  if(o&&o.notes)all.push({at:null,by:"",body:o.notes,src:"Sales notes"});
  all.sort((x,y)=>String(y.at||"").localeCompare(String(x.at||"")));
  const wait=!SMN.has(id)||!CRMN.has(id);
  $("#aj_ncount").textContent=all.length?all.length+(all.length===1?" note":" notes"):"";
  box.innerHTML=all.map(n=>`<div class="ac-note"><div class="h"><b>${esc(n.by||n.src)}</b><span class="sp"></span><span class="sml muted">${n.at?esc(fts(n.at)):""}</span></div><div class="b">${esc(n.body)}</div><div class="sml muted">${esc(n.src)}</div></div>`).join("")
    +(wait?'<p class="sml muted" style="margin:8px 0 0">Loading notes…</p>':all.length?"":'<p class="sml muted" style="margin:8px 0 0">No notes on this job yet.</p>')}
function accNotes(id,o,force){drawNotes(id,o);
  const mine=typeof P!=="undefined"&&P&&P.opp&&P.opp.id===id;
  const crm=a=>{CRMN.set(id,(a||[]).filter(x=>x.kind==="note"&&x.body).map(x=>({at:x.created_at,by:x.created_by||"",body:x.body,src:"CRM"})));drawNotes(id,o)};
  if(force||!CRMN.has(id)){if(mine&&!force)crm(P.activities);else api("opp",{id}).then(b=>{if(mine&&P.opp.id===id)P.activities=b.activities;crm(b.activities)}).catch(()=>crm([]))}
  if(!SMN.has(id))restCall("crm_sm_sales",{p:{id}},true).then(sm=>{SMN.set(id,((sm&&sm.act)||[]).filter(a=>a.k==="note"&&a.body).map(a=>({at:a.at,by:a.by||"Smart Moving",body:a.body,src:"Smart Moving"})));drawNotes(id,o)}).catch(()=>{SMN.set(id,[]);drawNotes(id,o)})}
/* the CRM accounting job, shown on the opportunity's Accounting tab */
window.accJobInto=async(id,el)=>{ACC_EL=el;ST.accJob=id;ST.accView="job";el.innerHTML='<p class="mut" style="padding:20px">Loading accounting…</p>';
  try{const d=await acct("job",{id});if(ACC_EL!==el||!document.body.contains(el))return;ACCJ=d;renderAccJob()}catch(e){if(ACC_EL!==el||!document.body.contains(el))return;const none=/Job not found/.test(String(e&&e.message||e)),st=P&&P.opp&&P.opp.id===id?P.opp.status:""; /* accounting has no entry for a lead: that is not an error */
    el.innerHTML=`<p class="mut" style="padding:20px">${!none?"Could not load accounting for this job.":/^(lead|opportunity)$/.test(st)?"Accounting starts when this job is booked.":"This job has no accounting yet."}</p>`;if(!none)fail(e)}};
function wageRow(w,withJob){return `<tr><td>${esc(wkind(w.kind))}</td>${withJob?`<td class="nw">${w.job_number?`<a href="#" data-act="accjobq" data-q="${esc(String(w.job_number).split("-")[0])}">${esc(w.job_number)}</a>`:"—"}</td><td class="clip">${esc(w.customer_name||"")}</td>`:""}<td class="sml">${esc(w.description||"")}${w.source==="crm_auto"?' <span class="chip gray">auto</span>':""}</td><td class="r">${w.hours!=null?r1(num(w.hours)):""}</td><td class="r">${w.rate!=null?num(w.rate):""}</td><td class="r">${money(w.amount)}</td>${withJob?"":`<td class="sml">${esc(w.period||"none")}</td>`}<td class="nw"><button class="btn sm" data-act="wageedit" data-id="${w.id}">Edit</button> <button class="btn sm bad" data-act="wagedel" data-id="${w.id}">Remove</button></td></tr>`}
function wageModal(w,ctx){const M=[...(ctx.movers||[])],P=[...(ctx.periods||[])],t0=w.wt?WT.find(t=>t.id===w.wt):wtFor(w);
  /* someone who left, or an older pay period, is not on the lists: keep the wage where it is */
  if(w.mover_id&&!M.some(m=>m.id===w.mover_id))M.push({id:w.mover_id,name:w.name||"(this person)",role:w.role,kind:w.mkind||(String(w.kind||"").startsWith("sales_")?"sales":"crew")});
  if(w.period_id&&!P.some(p=>p.id===w.period_id))P.push({id:w.period_id,label:w.period||"This wage's pay period"});
  let bm=String(w.description||"").match(/(?:base|invoice|materials)\s*\$([\d,.]+)\s*@\s*([\d.]+)%/i);
  if(!bm&&t0.b){const pc=String(w.description||"").match(/\(([\d.]+)%\)/);if(pc&&num(pc[1])&&w.amount!=null)bm=["",String(r2n(num(w.amount)*100/num(pc[1]))),pc[1]]}
  modal(`<h2>${w.id?"Edit wage":"Add wage"}</h2><div class="grid">
   <label class="w2">Person<select id="wg_mover">${w.mover_id?"":'<option value="">Choose a person</option>'}${ROLES.map(r=>{const L=M.filter(m=>roleOf(m.role,m.kind)===r[0]);return L.length?`<optgroup label="${r[1]}">${L.map(m=>`<option value="${m.id}" data-rate="${m.rate??(m.kind==="sales"?SALES_RATE:"")}" ${m.id===w.mover_id?"selected":""}>${esc(m.name)}</option>`).join("")}</optgroup>`:""}).join("")}</select></label>
   <label class="w2">Wage type<select id="wg_type">${WTYPES.map(g=>`<optgroup label="${g[0]}">${g[1].map(t=>`<option value="${t[0]}" ${t[0]===t0.id?"selected":""}>${esc(t[2])}</option>`).join("")}</optgroup>`).join("")}</select></label>
   <label>Pay period<select id="wg_period"><option value="">None</option>${P.map(p=>`<option value="${p.id}" ${p.id===w.period_id?"selected":""}>${esc(p.label)}${p.status==="closed"?" (closed)":""}</option>`).join("")}</select></label>
   ${fld("Job #","wg_job",w.job_number||"","text","",'placeholder="e.g. 17203-1"')}${fld("Work date","wg_date",w.work_date||"","date")}
   <span class="wg_h">${fld("Hours","wg_hours",w.hours??"","number","",'step="0.01"')}</span><span class="wg_h">${fld("Rate $","wg_rate",w.rate??"","number")}</span>
   <span class="wg_b">${fld("Base $","wg_base",bm?bm[1].replace(/,/g,""):"","number")}</span><span class="wg_b">${fld("Percent %","wg_pct",bm?bm[2]:(t0.pc??""),"number")}</span>
   ${fld("Amount $","wg_amount",w.amount!=null?(["deduction","advance"].includes(w.kind)?Math.abs(num(w.amount)):w.amount):"","number","",'placeholder="hours × rate"')}
   ${fld("Description","wg_desc",w.description||t0.name,"text","w2")}</div>
   <p class="mut sml" id="wg_help"></p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="wagesave" data-id="${w.id||""}" data-ot="${w.id?t0.id:""}" data-oh="${w.hours??""}" data-or="${w.rate??""}">Save wage</button></div>`,true);
  const ms=$("#wg_mover"),rt=$("#wg_rate"),ty=$("#wg_type"),am=$("#wg_amount"),ds=$("#wg_desc");let lastName=t0.name;
  const cur=()=>WT.find(t=>t.id===ty.value)||WT[0];
  const sync=first=>{const t=cur(),hourly=["labor","sales_hourly"].includes(t.kind),neg=["deduction","advance"].includes(t.kind);
    $$(".wg_h").forEach(e=>e.style.display=hourly?"":"none");$$(".wg_b").forEach(e=>e.style.display=t.b?"":"none");
    am.placeholder=hourly?"hours × rate":t.b?"base × %":"";
    if(!first){if(!ds.value||ds.value===lastName)ds.value=t.name;lastName=t.name;if(t.pc!=null)$("#wg_pct").value=t.pc;if(t.a!=null&&!am.value)am.value=t.a;
      const o=ms.selectedOptions[0];if(hourly&&!rt.value&&o&&o.dataset.rate)rt.value=o.dataset.rate}
    $("#wg_help").textContent=neg?"Deductions and advances are taken off the person's pay. Enter the amount as a positive number.":hourly?"Leave the amount empty to pay hours × rate.":t.b?"Leave the amount empty to pay base × percent.":""};
  ty.addEventListener("change",()=>sync(false));
  ms.addEventListener("change",()=>{const o=ms.selectedOptions[0];if(o&&o.dataset.rate&&!rt.value&&["labor","sales_hourly"].includes(cur().kind))rt.value=o.dataset.rate});
  /* new hours, rate, base or percent: the amount follows */
  const calc=()=>{const t=cur(),v=i=>$("#"+i).value;if(["labor","sales_hourly"].includes(t.kind)){if(v("wg_hours")!==""&&v("wg_rate")!=="")am.value=r2n(num(v("wg_hours"))*num(v("wg_rate")))}else if(t.b&&v("wg_base")!==""&&v("wg_pct")!=="")am.value=r2n(num(v("wg_base"))*num(v("wg_pct"))/100)};
  ["wg_hours","wg_rate","wg_base","wg_pct"].forEach(i=>$("#"+i).addEventListener("input",calc));
  sync(true);if(!w.id){const o=ms.selectedOptions[0];if(!rt.value&&o&&o.dataset.rate&&["labor","sales_hourly"].includes(t0.kind))rt.value=o.dataset.rate;if(t0.a!=null&&!am.value)am.value=t0.a}}
const perMovers=()=>{const M=[...ACCP.movers],ids=new Set(M.map(m=>m.id));ACCP.jobs.forEach(j=>(j.crew||[]).forEach(c=>{if(!ids.has(c.id)){ids.add(c.id);M.push({id:c.id,name:c.name,role:c.role,kind:"crew",rate:c.rate})}}));return M.sort((a,b)=>String(a.name).localeCompare(b.name))};
const wageCtx=()=>ST.accView==="per"&&ACCP?{movers:perMovers(),periods:ACCP.allPeriods||[ACCP.period]}:ACCJ?{movers:ACCJ.movers,periods:ACCJ.periods}:{movers:[],periods:[]};
const allWages=()=>ST.accView==="per"&&ACCP?ACCP.lines:(ACCJ&&ACCJ.wages)||[];
/* the open accounting job, for payplus.js (Move Payment, Payment Adjustment, Send Invoice) */
/* Send Invoice opens the invoice as a page first, like Smart Moving; the link at the right picks who gets it */
function invPage(D){const el=accEmbed()?ACC_EL:$("#view");
  el.innerHTML=`<div class="smx2 acx ac-iv"><div class="hdx"><div><a class="ac-ib" data-act="ajinvback">‹ Back to Summary</a><h2 class="t">Accounting</h2></div><span class="sp"></span><a class="ac-is" data-act="ajinvsend">Send Invoice <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a></div><iframe title="Invoice" sandbox=""></iframe></div>`;
  $("iframe",el).srcdoc=window.smInvoiceHtml(D).replace('<div class="bar">','<div class="bar" style="display:none">').replace("html{background:#525659}","html{background:#fff}");scrollTo(0,0)}
window.accJobApi={get:()=>ACCJ,invoice:invPage,refresh:()=>accRefresh(),bind:accBind,charges:chargeRows,totals:chargeTotals,lines:linesNow,side:(...a)=>sidePanel(...a),
  acct:(a,p)=>acct(a,p),clock:id=>crewClock(id),isSales:isSalesW,wkind,hm,roleOf,roleName,
  save:async(action,p)=>{const id=ST.accJob,d=await acct(action,{id,...p});if(ST.accJob!==id)return;ACCJ=d;ACC_COUNTS=null;closeModal();renderAccJob()}};
async function accRefresh(){if(ST.accView==="per"&&!accEmbed())return route();ACCJ=await acct("job",{id:ST.accJob});renderAccJob()}
/* Starting charge lines for Finalize: saved lines, else the CRM estimate, else Smart Moving's actual charges, else the basics. */
function startLines(D=ACCJ){const j=D.job,F=(D.acct&&D.acct.final)||{};if(Array.isArray(F.lines)&&F.lines.length)return F.lines.map(l=>({...l}));
  try{if(D.estimate){const C=calcEstimate(normEstimate(D.estimate,D.opp||{}),D.opp||{});const L=(C.lines||[]).filter(l=>num(l.amount)).map(l=>{const h=crmFinal.hourOf(l.detail);return {name:l.label,qty:h?h.h:"",rate:h&&h.r!=null?h.r:"",amount:r2n(l.amount),...(h&&h.c?{trucks:h.t,crew:h.c}:{})}});if(num(C.discount))L.push({name:"Discount",qty:"",rate:"",amount:-Math.abs(r2n(C.discount))});if(L.length&&D.dep_fee)L.push({name:D.dep_fee.label,qty:"",rate:"",amount:r2n(D.dep_fee.amount)}); /* the 3% of a card deposit, by itself */if(L.length)return L}}catch(_){}
  const R=D.sm_jobs||[],sum=k=>R.reduce((x,r)=>x+num(r[k]),0);
  const sm=[["Labor","actual_labor_cost"],["Travel time","travel_time_fees_actual_cost"],["Truck fees","truck_fees_actual_cost"],["Materials","actual_materials_cost"],["Additional services","actual_additional_services_cost"],["Trip fees","actual_trip_fees_cost"],["Fuel surcharge","actual_fuel_surcharges_cost"],["Valuation","actual_valuation_cost"],["Storage","actual_prepaid_storage_cost"],["Other fees","actual_other_fees_cost"],["Discount","actual_discount"],["Tax","actual_tax_amount"]].map(c=>({name:c[0],qty:"",rate:"",amount:r2n(c[0]==="Discount"?-Math.abs(sum(c[1])):sum(c[1]))})).filter(l=>l.amount);
  if(sm.length)return sm;
  if(num(j.bill)>0){const m=Math.min(num(j.materials),num(j.bill));return [{name:"Moving services",qty:"",rate:"",amount:r2n(num(j.bill)-m)}].concat(m?[{name:"Materials",qty:"",rate:"",amount:r2n(m)}]:[])}
  return [{name:"Labor",qty:j.hours??"",rate:"",amount:""},{name:"Travel time",qty:"",rate:"",amount:""},{name:"Materials",qty:"",rate:"",amount:num(j.materials)||""}]}
const CHARGE_NAMES=["Labor","Travel time","Truck fee","Materials","Packing","Additional services","Stairs / long carry","Heavy item","Trip fee","Fuel surcharge","Valuation","Storage","Other fee","Discount","Tax"];
/* what a line has besides these boxes (its discount, trucks, crew...) stays on the row and is saved with it again */
const lineX=l=>{const x={...l};["name","qty","rate","amount"].forEach(k=>delete x[k]);return x},rowX=tr=>{try{return JSON.parse(tr.dataset.x||"{}")}catch(_){return {}}};
const rowAmt=tr=>{const t=r2n(num($(".fz_q",tr).value)*num($(".fz_r",tr).value));{const x=rowX(tr),p=num((x.ch||{}).disc);if(p){x.disc=r2n(t*p/100);tr.dataset.x=JSON.stringify(x)}} /* a percent discount follows the new amount */$(".fz_a",tr).value=r2n(t-Math.min(Math.max(0,num(rowX(tr).disc)),Math.max(0,t)))};
const lineRow=(l,i)=>`<tr data-fzl="${i}" data-x="${esc(JSON.stringify(lineX(l)))}"><td><input list="fz_names" class="fz_n" value="${esc(l.name||"")}" placeholder="Charge" style="min-width:150px"></td><td><input type="number" step="any" class="fz_q" value="${l.qty??""}" style="width:70px" placeholder="hrs/qty"></td><td><input type="number" step="any" class="fz_r" value="${l.rate??""}" style="width:80px" placeholder="rate"></td><td><input type="number" step="any" class="fz_a" value="${l.amount??""}" style="width:100px"></td><td><button class="btn sm bad" data-act="fzldel">×</button></td></tr>`;
function readLines(){return $$("tr[data-fzl]").map(tr=>{const g=c=>$("."+c,tr).value.trim();let a=g("fz_a"),q=g("fz_q"),r=g("fz_r");if(a===""&&q!==""&&r!=="")a=String(r2n(num(q)*num(r)));let name=g("fz_n");if(a===""&&q==="")return null;a=num(a);if(/discount/i.test(name))a=-Math.abs(a);const x=rowX(tr);if(num(x.disc))x.sub=r2n(a+num(x.disc));return {...x,name:name||"Charge",qty:q===""?null:num(q),rate:r===""?null:num(r),amount:r2n(a)}}).filter(Boolean).map(l=>window.accFresh?window.accFresh(l):l)}
function fzSum(){if(typeof fzCalc==='function'&&$("#fz_bill"))fzCalc({target:{dataset:{}}})}
/* Finalize = Smart Moving's "Final Charges" window: Labor Time (or Start and End Times), Travel Time, Tips, include travel,
   time Deductions, Minimum Job Time → Billable Time, Number of Trucks / Crew / Dispatch Count, Invoiced Volume and Weight (or Gross and Tare).
   The charge lines sit under "Charges" (closed by default); the labor line follows the billable time. Movers Portal clock times fill Start/End. */
const r4n=x=>Math.round(num(x)*1e4)/1e4;
const parseH=v=>{v=String(v??"").trim().toLowerCase().replace(/hours?|hrs?/g,"h").replace(/minutes?|mins?/g,"m");if(!v)return null;if(/^\d*\.?\d+$/.test(v))return +v;const m=v.match(/^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+)\s*m?)?$/);if(m&&(m[1]||m[2]))return num(m[1])+num(m[2])/60;const c=v.match(/^(\d+):(\d{1,2})$/);if(c)return num(c[1])+num(c[2])/60;return null};
const hmS=h=>{if(h==null)return "0h";const m=Math.round(num(h)*60);return m%60?(m>60?Math.floor(m/60)+"h ":"")+m%60+"m":`${m/60}h`};
const dtLocal=t=>{if(!t)return ["",""];const d=new Date(t),p=n=>String(n).padStart(2,"0");return [`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`,`${p(d.getHours())}:${p(d.getMinutes())}`]};
let FZ={};
/* An hourly job, by its labor charge (some hourly jobs are saved with another estimate type). What the window fills in by itself, like Smart Moving:
   the 3 hour minimum, Travel Time (office to origin plus destination to office, not billed unless ticked) and Double Drive Time
   (the drive between the stops once more; Labor Time already has it once), which is billed on California local moves. */
const isHourCh=c=>c&&(c.type==="Hourly"||c.type==="Fixed"&&!!crmFinal.hourOf((c.q||{}).detail))&&/labor/i.test((c.cat||"")+(c.label||c.name||""));
function hourlyJob(D=ACCJ){const E=D.estimate||{},ch=(Array.isArray(E.charges)?E.charges:[]).find(isHourCh);if(!ch)return null;
  const q=ch.q||{},T=(typeof SET!=="undefined"&&SET&&SET.tariff)||{},L=(((D.opp||{}).extra||{}).legs||{}).legs,g=Array.isArray(L)&&L.length>2?L.map(l=>num(l.min)):null;
  return {min:num(q.minh)||num(T.min_hours)||3,travel:g?r4n((g[0]+g[g.length-1])/60):null,drive:g?r4n(g.slice(1,-1).reduce((a,x)=>a+x,0)/60):null}}
function finalModal(nowage){const j=ACCJ.job,o=ACCJ.opp||{},F=(ACCJ.acct&&ACCJ.acct.final)||{},W=(ACCJ.acct&&ACCJ.acct.weights)||{},v=(k,d)=>k in F?F[k]??"":d;
  const binding=accBind(ACCJ)==="Binding",SL=startLines();
  const CC=((o.extra||{}).crew_complete)||{};
  /* hours change the price only when the job is not binding, or on the hourly part of a truck fee estimate */
  const HJ=hourlyJob(),day=String(j.service_date||"").slice(0,10),AC=ACCJ.activity||{},fe=num(F.from_est)>0&&!F.start_at&&Math.abs(num(F.gross_labor_hours)-num(F.from_est))<0.001, /* finalized without times, with the hours of the estimate */
    blank=!F.start_at&&(fe||F.labor_hours==null||F.labor_hours===""),pre=(k,d)=>{const own=k in F&&!(fe&&k==="drive_hours"),x=own?F[k]:HJ&&blank?d:null;return x!=null&&x!==""&&(own||num(x))?hmS(x):""};
  FZ={hourly:!!HJ||!binding||SL.some(l=>/shared truck/i.test(l.name)),hj:!!HJ,mode:F.start_at||blank?"se":"lt",ded:Array.isArray(F.deduction_list)?F.deduction_list.map(x=>({...x})):(num(CC.deduct_min)>0?[{hours:Math.round(num(CC.deduct_min)/60*100)/100,reason:(CC.deduct_reason||"Taken off by the crew")+" (Movers Portal)"}]:[]),gt:W.gross!=null&&W.gross!==""};
  const lab0=fe?"":F.gross_labor_hours??F.labor_hours??""; /* before deductions: they are taken off again below */
  let [sd,st]=dtLocal(F.start_at||(blank&&AC.start&&AC.finish?AC.start:"")),[ed,et]=dtLocal(F.end_at||(blank&&AC.start&&AC.finish?AC.finish:""));
  if(blank){sd=sd||day;ed=ed||day} /* the move date is there already: only the two times are typed */
  modal(`<div class="fzw"><div class="fzl"><div class="fzk">Accounting</div><div class="fzt">Final Charges</div><div class="fzs">${binding?"Binding Estimate":"Non-Binding Estimate"} · job ${esc(j.job_number)}</div>
    <p>Enter the actual values for the job. These values will be used to generate the final charges and wages.</p>
    <p>If you wish, you may also finalize the charges without entering the actual values, in which case the system will use the values from the estimate.</p>
    <div id="fz_clk" class="fzclk"></div></div>
   <div class="fzr">
    <div id="fz_lt" ${FZ.mode==="se"?'hidden':''}><div class="fzh"><label>Labor Time</label><a data-act="fzmode">Switch to Start and End Times</a></div><input id="fz_labor" value="${esc(lab0!==""?hmS(lab0):"")}" placeholder="0h"></div>
    <div id="fz_se" ${FZ.mode==="se"?'':'hidden'}><div class="fzh"><label>Start Date and Time *</label><a data-act="fzmode">Switch to Labor Time</a></div><div class="fz2"><input type="date" id="fz_sd" value="${sd}"><input type="time" id="fz_st" value="${st}"></div>
      <label>End Date and Time *</label><div class="fz2"><input type="date" id="fz_ed" value="${ed}"><input type="time" id="fz_et" value="${et}"></div></div>
    <div class="${HJ||num(F.drive_hours)?"fz3":"fz2"}"><div><label>Travel Time</label><input id="fz_travel" value="${esc(pre("travel_hours",HJ&&HJ.travel))}" placeholder="0h"></div>${HJ||num(F.drive_hours)?`<div><label title="The drive between the stops, billed a second time. Labor Time already has it once.">Double Drive Time</label><input id="fz_drive" value="${esc(pre("drive_hours",HJ&&HJ.drive))}" placeholder="0h"></div>`:""}<div><label>Tips</label><input id="fz_tips" type="number" step="0.01" value="${v("tips",num(j.tips)||num(CC.tip)||"")}" placeholder="$ 0"></div></div>
    <label class="fzbox"><input type="checkbox" id="fz_inctravel" ${F.include_travel?"checked":""}> Include travel time in billable time?</label>
    <div class="fzbox fzded"><span>Deductions: <b id="fz_dedt">0h</b></span><span class="sp"></span><a data-act="fzdedview">View All</a><a data-act="fzdedadd">+ Add Deduction</a></div><div id="fz_dedl"></div>
    <div class="fz2" style="align-items:end"><div><label>Minimum Job Time</label><input id="fz_min" value="${esc(pre("min_hours",HJ&&HJ.min))}" placeholder="0h"></div><div class="fzbill">Billable Time: <b id="fz_bill">0h</b></div></div>
    <p class="mut sml" id="fz_how"></p>
    <div class="fz3"><div><label>Number of Trucks *</label><input type="number" id="fz_trucks" min="0" step="1" value="${v("trucks",j.trucks_n??o.trucks??"")}"></div><div><label>Number of Crew *</label><input type="number" id="fz_crew" min="1" step="1" value="${v("crew",j.crew_n??o.crew??"")}"></div>
      <div><label>Dispatch Count</label><select id="fz_dc"><option value="est">Estimated</option><option value="disp" ${F.dispatch_count==="disp"?"selected":""}>Dispatched</option><option value="crew" ${F.dispatch_count==="crew"?"selected":""}>Added from Crew App</option></select></div></div>
    <p class="mut sml" id="fz_rate" hidden></p>
    <label>Invoiced Volume</label><div class="fzu"><input type="number" id="fz_vol" value="${v("volume",j.volume??o.volume??(crmFinal.estVol(ACCJ)||""))}"><span>cuft</span></div>
    <div id="fz_w1" ${FZ.gt?"hidden":""}><div class="fzh"><label>Invoiced Weight</label><a data-act="fzwt">Switch to Gross and Tare Weight</a></div><div class="fzu"><input type="number" id="fz_net" value="${v("net",W.net??(j.weight||""))}"><span>lbs</span></div></div>
    <div id="fz_w2" ${FZ.gt?"":"hidden"}><div class="fzh"><label>Tare Weight *</label><a data-act="fzwt">Switch to Invoiced Weight</a></div><div class="fzu"><input type="number" id="fz_tare" min="0" value="${v("tare",W.tare??"")}"><span>lbs</span></div>
     <div class="fz2"><div><label>Gross Weight *</label><div class="fzu"><input type="number" id="fz_gross" min="0" value="${v("gross",W.gross??"")}"><span>lbs</span></div></div><div class="fznet">Net Weight: <b id="fz_nw">--</b></div></div></div>
    <details class="fzch" ${FZ.hj?"open":""}><summary>Charges · Final total <b id="fz_tshow">${money(v("final_total",j.bill))}</b></summary>
     <datalist id="fz_names">${CHARGE_NAMES.map(n=>`<option value="${n}">`).join("")}</datalist>
     <div class="tw"><table class="tight"><thead><tr><th>Charge</th><th>Hours / qty</th><th>Rate $</th><th>Amount $</th><th></th></tr></thead><tbody id="fz_lines">${SL.map(lineRow).join("")}</tbody>
     <tfoot><tr><td><button class="btn sm" data-act="fzladd">+ Add charge</button></td><td colspan="2" class="r"><b>Charges total</b></td><td><b id="fz_lsum"></b></td><td></td></tr></tfoot></table></div>
     <div class="fz2"><div><label>Final total $</label><input id="fz_total" type="number" value="${v("final_total",r2n(j.bill))}"></div><div><label>Materials sold $</label><input id="fz_mat" type="number" value="${v("materials",num(j.materials)||"")}"></div></div>
     <p class="sml" id="fz_gap" style="color:var(--bad)" hidden></p>
     <p class="mut sml">${binding&&!FZ.hourly?"Binding job: the final total stays the signed price unless you change the charges.":"Hourly charges follow the billable time, rounded up to 15 minutes. Without times, the charges stay as estimated."}</p></details>
    ${BOOT.me.role==="admin"?`<label class="chk" style="margin-top:8px"><input type="checkbox" id="fz_wages" ${nowage?"":"checked"}> Calculate crew payroll (each mover's own Movers Portal clock hours, or the labor time, × their rate)</label>`:""}
    <div class="fzbtn"><button class="btn" data-act="closemodal">Cancel</button><span class="fzsplit"><button class="btn pri" data-act="ajfinalsave">Finalize</button><button class="btn pri" data-act="fzmenu">▾</button><span id="fz_menu" hidden><button class="btn" data-act="ajfinalsave" data-nowage="1">Finalize without wages</button></span></span></div>
   </div></div>`,true);
  /* change orders the customer signed on the movers' phone: lines of their own until the office has one on the bill; the first time the total goes up with them */
  {const cos=((o.extra||{}).crew_changes||[]).filter(c=>c&&num(c.amount)>0&&!(F.co_seen||[]).includes(c.at));if(cos.length&&ACCJ.job.stage!=="closed"&&!readLines().some(l=>/change order/i.test(l.name))){const tb=$("#fz_lines");cos.forEach(c=>tb.insertAdjacentHTML("beforeend",lineRow({name:("Change order: "+(c.text||"")).slice(0,90),qty:"",rate:"",amount:num(c.amount)},tb.children.length)));
    if(F.final_total==null||F.final_total==="")$("#fz_total").value=r2n(num($("#fz_total").value)+cos.reduce((x,c)=>x+num(c.amount),0));const dt=$(".fzch");if(dt)dt.open=true}}
  const vc=(o.extra||{}).valuation_choice;if(vc&&num(vc.price)>0&&!F.val_seen&&!readLines().some(l=>/valuation/i.test(l.name))){const tb=$("#fz_lines");tb.insertAdjacentHTML("beforeend",lineRow({name:"Valuation",qty:"",rate:"",amount:num(vc.price)},tb.children.length))}
  const m=$("#modal");if(!m.__fz){m.__fz=1;m.addEventListener("input",fzCalc);m.addEventListener("change",fzCalc)}
  /* the hourly rates already agreed: the estimate's, and the one this job was finalized with. Another truck or crew count takes the tariff's rate */
  {const q=crmFinal.estHourly(ACCJ),h=q.find(l=>/labor/i.test(l.name))||q[0],p=fzMain(fzRows());FZ.eh=q;FZ.base=[];if(p&&Array.isArray(F.lines)&&F.lines.length&&$(".fz_r",p).value!=="")FZ.base.push({t:num(F.trucks),c:num(F.crew),r:num($(".fz_r",p).value)});if(h&&h.r&&h.c)FZ.base.push({t:h.t,c:h.c,r:h.r})}
  if(FZ.hourly)crmFinal.load();
  FZ.clk=null;const FC=FZ;crmFinal.clocked(ST.accJob).then(n=>{if(FZ!==FC)return;FZ.clk=n;const op=$('#fz_dc option[value="crew"]');if(op&&!n&&F.dispatch_count!=="crew"){op.disabled=true;op.textContent="Added from Crew App (nobody clocked in)"}if(n&&FZ.dcw)$("#fz_dc").dispatchEvent(new Event("change",{bubbles:true}))});
  fzDed();fzCalc();
  crewClock(ST.accJob).then(C=>{if(!C.length)return;const t=x=>x?new Date(x).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}):"";
    const ins=C.map(x=>x.clock_in).filter(Boolean).sort(),outs=C.map(x=>x.clock_out).filter(Boolean).sort();
    $("#fz_clk").innerHTML=`<div class="fzk">Movers Portal clock</div>${C.map(x=>`<div>${esc(x.name)}<br><b>${t(x.clock_in)} – ${x.still_on?"still on":t(x.clock_out)}</b> · ${hmS(x.hours)}${x.mover_id?"":" <i>(no payroll profile)</i>"}</div>`).join("")}<p>Each mover is paid their own clock hours.</p>`;
    if(blank&&ins.length&&outs.length&&!$("#fz_st").value&&!$("#fz_et").value&&!$("#fz_labor").value){if(!("travel_hours" in F))$("#fz_travel").value=""; /* the clock runs from the yard, so the travel is in it */
      const[a1,a2]=dtLocal(ins[0]),[b1,b2]=dtLocal(outs[outs.length-1]);$("#fz_sd").value=a1;$("#fz_st").value=a2;$("#fz_ed").value=b1;$("#fz_et").value=b2;if(FZ.mode!=="se")fzToggle();fzCalc()}})}
/* The charges as they are now, ready to change one of them: the CRM's own lines, or what the page shows (with tax and card fees as lines of their own) */
function linesNow(){const F=(ACCJ.acct&&ACCJ.acct.final)||{},CR=chargeRows(ACCJ);if(Array.isArray(F.lines)&&F.lines.length)return F.lines.map(l=>({...l}));
  const T=chargeTotals(CR,ACCJ.job.bill),L=CR.rows.map(r=>({name:r.name,qty:null,rate:null,...(r.detail?{detail:r.detail}:{}),amount:r2n(r.total??r.est),...(num(r.disc)?{sub:r2n(r.sub),disc:r2n(r.disc)}:{})}));
  if(num(CR.tax))L.push({name:"Sales Tax",qty:null,rate:null,amount:r2n(CR.tax)});if(T.fees&&num(CR.fees))L.push({name:"Credit Card Fees",qty:null,rate:null,amount:r2n(CR.fees)});return L}
const sidePanel=(t,body,foot)=>{const m=modal(`<div class="nl-h"><b>${t}</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div>${body}<div class="nl-foot">${foot}</div>`);$(".mbox",m).classList.add("nl-side");return m};
/* Add Charge, Edit Charge, Remove Charge, Add Discount and Not-to-Exceed are in accharges.js */
/* what the customer was quoted beside what the job came to */
function estModal(){const j=ACCJ.job,pend=j.stage==="pending"||j.stage==="upcoming",CR=chargeRows(ACCJ),T=chargeTotals(CR,j.bill),E=ACCJ.estimate?estRows(ACCJ):CR.rows.filter(r=>r.est!=null),up=E.reduce((a,r)=>a+Math.max(0,num(r.est)),0),dn=E.reduce((a,r)=>a+Math.max(0,-num(r.est)),0),tot=num(j.est_total),nte=num((ACCJ.estimate||{}).nte),ntA=num(CR.nte),sub=T.sub||num(j.bill);
  const row=(l,a,b,c="")=>`<tr class="${c}"><td>${l}</td><td>${a}</td><td>${b}</td></tr>`,A=v=>pend?"--":money(v),es=E.length?r2n(up):tot;
  const m=modal(`<div class="ac-eh"><h2>Opportunity Total</h2><a href="#" class="btn link" data-act="closemodal" aria-label="Close">✕</a></div><div class="tw"><table><thead><tr><th></th><th>ESTIMATED</th><th>ACTUAL</th></tr></thead><tbody>${row("Subtotal",money(es),A(sub))}${row("Subtotal (Less Discounts)",money(r2n(es-(E.length?dn:0))),A(sub-T.disc))}${row("Not-to-Exceed",nte?money(nte):"--",ntA&&!pend?money(ntA):"--")}${row("Grand Total",money(tot),A(j.bill),"g")}${row("Payments","--",money(j.paid))}${row("Balance Due",money(tot),money(num(pend?j.balance:num(j.bill)-num(j.paid))),"g")}</tbody></table></div><p style="margin:14px 0 0"><a href="#" data-act="open" data-id="${j.id}" data-tab="estimate" style="color:var(--link)">Open the estimate</a></p>`);
  $(".mbox",m).classList.add("ac-est")}
function tipsModal(){const j=ACCJ.job,p=(ACCJ.payments||[]).filter(x=>x.kind==="tip").reduce((a,x)=>a+num(x.amount),0);
  sidePanel("Edit Tips",`<div class="acf"><label class="w2">Tips $<input id="ch_tips" type="number" step="0.01" min="0" value="${Math.max(num(j.tips),r2n(p))||""}"></label></div>${p>0?`<p class="mut sml">${money(p)} in tips was already paid by the customer. The tips on this job cannot go below that.</p>`:""}`,
   `<button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ajtipssave" data-min="${r2n(p)}">Save Changes</button>`)}
/* Edit Times: the job's labor, travel and minimum time on their own, without going through Final Charges.
   Same boxes (and ids) as the Finalize window, so the billable time is worked out the same way. Charges are not changed here. */
function timesModal(){const F=(ACCJ.acct&&ACCJ.acct.final)||{},CC=((ACCJ.opp||{}).extra||{}).crew_complete||{},v=k=>F[k]!=null&&F[k]!==""?hmS(F[k]):"",[sd,st]=dtLocal(F.start_at),[ed,et]=dtLocal(F.end_at),lab=F.gross_labor_hours??F.labor_hours,dd=!!hourlyJob()||num(F.drive_hours);
  FZ={times:true,mode:F.start_at?"se":"lt",ded:Array.isArray(F.deduction_list)?F.deduction_list.map(x=>({...x})):(num(CC.deduct_min)>0?[{hours:Math.round(num(CC.deduct_min)/60*100)/100,reason:(CC.deduct_reason||"Taken off by the crew")+" (Movers Portal)"}]:[])};
  modal(`<div class="fzw fzone"><div class="fzr"><div class="fzt" style="margin-bottom:12px">Edit Times</div>
    <div id="fz_lt" ${FZ.mode==="se"?"hidden":""}><div class="fzh"><label>Labor Time</label><a data-act="fzmode">Switch to Start and End Times</a></div><input id="fz_labor" value="${esc(lab!=null&&lab!==""?hmS(lab):"")}" placeholder="0h"></div>
    <div id="fz_se" ${FZ.mode==="se"?"":"hidden"}><div class="fzh"><label>Start Date and Time *</label><a data-act="fzmode">Switch to Labor Time</a></div><div class="fz2"><input type="date" id="fz_sd" value="${sd}"><input type="time" id="fz_st" value="${st}"></div>
      <label>End Date and Time *</label><div class="fz2"><input type="date" id="fz_ed" value="${ed}"><input type="time" id="fz_et" value="${et}"></div></div>
    <div class="${dd?"fz3":"fz2"}"><div><label>Travel Time</label><input id="fz_travel" value="${esc(v("travel_hours"))}" placeholder="0h"></div>${dd?`<div><label>Double Drive Time</label><input id="fz_drive" value="${esc(v("drive_hours"))}" placeholder="0h"></div>`:""}<div><label>Minimum Job Time</label><input id="fz_min" value="${esc(v("min_hours"))}" placeholder="0h"></div></div>
    <label class="fzbox"><input type="checkbox" id="fz_inctravel" ${F.include_travel?"checked":""}> Include travel time in billable time?</label>
    <div class="fzbox fzded"><span>Deductions: <b id="fz_dedt">0h</b></span><span class="sp"></span><a data-act="fzdedview">View All</a><a data-act="fzdedadd">+ Add Deduction</a></div><div id="fz_dedl"></div>
    <div class="fzbill">Billable Time: <b id="fz_bill">0h</b></div>
    ${["finalized","paid"].includes(ACCJ.job.stage)?'<p class="mut sml">The charges stay as they are. Use Re-Finalize to charge the new time, and Recalculate Payroll to pay it.</p>':'<p class="mut sml">Finalize uses these times.</p>'}
    <div class="fzbtn"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ajtimessave">Save</button></div></div></div>`);
  const m=$("#modal");if(!m.__fz){m.__fz=1;m.addEventListener("input",fzCalc);m.addEventListener("change",fzCalc)}fzDed();fzCalc()}
/* the hourly charges of the window, and the moving labor among them */
function fzRows(){return $$("tr[data-fzl]").filter(tr=>crmFinal.isHourName($(".fz_n",tr).value))}
const fzMain=H=>H.find(tr=>/labor/i.test($(".fz_n",tr).value))||H[0]||null;
/* Dispatch Count: which truck and crew count the charges use */
function fzCount(k){const j=ACCJ.job,o=ACCJ.opp||{},cnt=v=>String(v||"").split(",").filter(x=>x.trim()).length||null,t=cnt(j.truck_names);
  if(k==="est")return {t:o.trucks,c:o.crew};if(k==="disp")return {t,c:(ACCJ.crew||[]).length||cnt(j.crew_names)};
  if(FZ.clk==null){FZ.dcw=true;return null} /* still loading: filled as soon as it is here */
  return FZ.clk?{t,c:FZ.clk}:(toast("Nobody clocked in on the Movers Portal for this job",true),null)}
/* the times typed in either window; null (after a message) when something is wrong */
function fzTimes(){const se=FZ.mode==="se",iso=(d,t)=>$(d).value&&$(t).value?new Date($(d).value+"T"+$(t).value).toISOString():null,sa=se?iso("#fz_sd","#fz_st"):null,ea=se?iso("#fz_ed","#fz_et"):null,no=m=>(toast(m,true),null);
  const none=se&&!FZ.times&&!$("#fz_st").value&&!$("#fz_et").value; /* no times: finalized with the values from the estimate */
  if(se&&!none&&(!sa||!ea||ea<=sa))return no("Enter the start and end date and time (end after start)");
  const badT=[["fz_labor","Labor Time"],["fz_travel","Travel Time"],["fz_drive","Double Drive Time"],["fz_min","Minimum Job Time"]].find(x=>!(se&&x[0]==="fz_labor")&&$("#"+x[0])&&$("#"+x[0]).value.trim()&&parseH($("#"+x[0]).value)==null);
  if(badT)return no(badT[1]+": type it like 5h 30m");
  if($$("[data-dh]").some(i=>i.value.trim()&&parseH(i.value)==null))return no("Deductions: type the time like 0h 30m");
  if(FZ.ded.some(d=>num(d.hours)>0&&!d.reason))return no("Choose the reason of each deduction");
  if(FZ.lab!=null&&FZ.ded.reduce((x,d)=>x+num(d.hours),0)>FZ.lab+0.001)return no("The deductions are longer than the labor time");
  const lab=FZ.lab,ded=FZ.ded.filter(d=>num(d.hours)>0),off=ded.reduce((x,d)=>x+num(d.hours),0),hr=(id,r)=>{const h=$(id)?parseH($(id).value):null;return h==null?null:r(h)};
  return {include_travel:$("#fz_inctravel").checked,labor_hours:lab==null?null:r4n(Math.max(0,lab-off)),gross_labor_hours:lab==null?null:r4n(lab),start_at:sa,end_at:ea,travel_hours:hr("#fz_travel",r4n),drive_hours:hr("#fz_drive",r4n),
    deduction_list:ded,deduct_hours:r2n(off),min_hours:hr("#fz_min",r2n),billable_hours:FZ.bill==null?null:r2n(FZ.bill)}}
function fzToggle(){FZ.mode=FZ.mode==="se"?"lt":"se";$("#fz_lt").hidden=FZ.mode==="se";$("#fz_se").hidden=FZ.mode!=="se";fzCalc()}
function fzLabor(){if(FZ.mode==="se"){const a=$("#fz_sd").value&&$("#fz_st").value?new Date($("#fz_sd").value+"T"+$("#fz_st").value):null,b=$("#fz_ed").value&&$("#fz_et").value?new Date($("#fz_ed").value+"T"+$("#fz_et").value):null;return a&&b&&b>a?(b-a)/36e5:null}return parseH($("#fz_labor").value)}
function fzDed(){const t=FZ.ded.reduce((x,d)=>x+num(d.hours),0);$("#fz_dedt").textContent=hmS(t);$("#fz_dedl").innerHTML=FZ.showDed||FZ.ded.length&&FZ.addDed?(FZ.ded.map((d,i)=>`<div class="fzdr"><input data-dh="${i}" value="${esc(d.hours!=null?hmS(d.hours):"")}" placeholder="0h 30m"><select data-dn="${i}" aria-label="Deduction Reason">${crmFinal.reasonOpts(d.reason||"")}</select><button class="btn sm bad" data-act="fzdeldel" data-i="${i}">×</button></div>`).join("")||'<div class="mut sml">No deductions.</div>'):"";return t}
function fzCalc(e){if(!$("#fz_bill"))return;if(e&&e.target){const t=e.target;if(t.dataset.dh!=null){FZ.ded[+t.dataset.dh].hours=parseH(t.value);$("#fz_dedt").textContent=hmS(FZ.ded.reduce((x,d)=>x+num(d.hours),0))}if(t.dataset.dn!=null)FZ.ded[+t.dataset.dn].reason=t.value;
   if(t.id==="fz_dc"&&e.type==="change"){const x=fzCount(t.value);if(x){$("#fz_trucks").value=x.t??"";$("#fz_crew").value=x.c??""}}}
  if(e&&e.target&&e.target.id==="fz_sd"&&$("#fz_sd").value&&(!$("#fz_ed").value||$("#fz_ed").value<$("#fz_sd").value||FZ.sd===$("#fz_ed").value))$("#fz_ed").value=$("#fz_sd").value;
  FZ.sd=$("#fz_sd").value;
  const lab=fzLabor(),drv=$("#fz_drive")?num(parseH($("#fz_drive").value)):0,trv=parseH($("#fz_travel").value),ded=FZ.ded.reduce((x,d)=>x+num(d.hours),0),min=parseH($("#fz_min").value);
  let bill=lab==null?null:Math.max(0,lab-ded)+drv+($("#fz_inctravel").checked?num(trv):0);if(bill!=null)bill=Math.ceil(bill*4-0.02)/4; /* like Smart Moving: billed in 15 minute steps, rounded up */
  if(bill!=null&&min!=null)bill=Math.max(bill,min);
  $("#fz_bill").textContent=hmS(bill);FZ.bill=bill;FZ.lab=lab;if(FZ.times)return;
  {const a=$("#fz_gross").value,b=$("#fz_tare").value;$("#fz_nw").textContent=a!==""&&b!==""?r2n(num(a)-num(b)).toLocaleString("en-US")+" lbs":"--"}
  const inT=$("#fz_inctravel").checked?num(trv):0;$("#fz_how").textContent=lab==null?(h=>h?`No times entered: the ${hmS(h)} of the estimate will be used.`:"")(crmFinal.estHours(ACCJ)):[hmS(lab)+" labor",ded?"less "+hmS(ded)+" deductions":"",drv?"plus "+hmS(drv)+" double drive":"",inT?"plus "+hmS(inT)+" travel":""].filter(Boolean).join(", ")+(min!=null&&bill<=min&&Math.max(0,lab-ded)+drv+inT<min-0.01?`. The ${hmS(min)} minimum applies.`:".");
  const T=e&&e.target,row=T&&T.closest&&T.closest("tr[data-fzl]");let moved=!!(T&&(row||!T.closest)); /* a charge line changed, was added or removed */
  if(row&&/fz_[qr]/.test(T.className)&&$(".fz_q",row).value!==""&&$(".fz_r",row).value!=="")rowAmt(row);
  const H=fzRows(),main=fzMain(H),oth=H.filter(x=>x!==main&&($(".fz_q",x).value!==""||x.__q)),set=(tr,q)=>{$(".fz_q",tr).value=q;if($(".fz_r",tr).value!==""){rowAmt(tr);moved=true}};
  H.forEach(tr=>{if(tr.__q==null||T&&row===tr&&/fz_q/.test(T.className)){const e=(FZ.eh||[]).find(x=>x.name===$(".fz_n",tr).value);tr.__q=tr.__q==null&&tr!==main&&e?Math.max(num(e.h),num($(".fz_q",tr).value)):num($(".fz_q",tr).value)}});
  if(FZ.last===undefined)FZ.l0=H.map(tr=>[tr,$(".fz_q",tr).value,$(".fz_a",tr).value]);
  if(row===main&&T&&/fz_r/.test(T.className))FZ.rateTyped=true;
  /* another number of trucks or crew: the moving labor takes the rate for it */
  if(main&&FZ.hourly&&T&&/^fz_(trucks|crew|dc)$/.test(T.id||"")&&!FZ.rateTyped&&$("#fz_crew").value!==""&&$("#fz_trucks").value!==""){const t=num($("#fz_trucks").value),c=num($("#fz_crew").value),b=(FZ.base||[]).find(x=>x.t===t&&x.c===c);
    const put=()=>{const r=b?b.r:crmFinal.rateFor(ACCJ,t,c),m=$("#fz_rate");if(r==null||!main.isConnected||num($("#fz_trucks").value)!==t||num($("#fz_crew").value)!==c)return;m.hidden=false;m.textContent=`Hourly rate for ${t} truck${t===1?"":"s"} and ${c} crew: ${money(r)} (${b?"the agreed rate":"from the tariff"}).`;
      if(num($(".fz_r",main).value)!==r||$(".fz_r",main).value===""){$(".fz_r",main).value=r;if($(".fz_q",main).value!=="")rowAmt(main);(FZ.l0||[]).forEach(x=>{if(x[0]===main&&x[1]!=="")x[2]=r2n(num(x[1])*r)});return true}};
    if(b)moved=!!put()||moved;else crmFinal.load().then(()=>{if(put())fzSum()})}
  if(!row&&bill==null&&FZ.last!=null&&FZ.hourly&&FZ.l0){FZ.l0.forEach(([tr,q,a])=>{$(".fz_q",tr).value=q;$(".fz_a",tr).value=a});moved=true} /* the times were cleared: back to what the window opened with */
  if(main&&!row&&bill!=null&&FZ.last!==undefined&&bill!==FZ.last&&(FZ.hourly||$(".fz_r",main).value==="")){const S=crmFinal.spread(bill,oth.map(tr=>tr.__q));oth.forEach((tr,i)=>set(tr,S.q[i]));set(main,S.rest)}
  FZ.last=bill;
  /* a card fee line follows the other charges: it grows or shrinks by 3% of the change, until someone types over it */
  {const R=$$("tr[data-fzl]"),nm=x=>$(".fz_n",x).value,fr=R.find(x=>CARDFEE.test(nm(x))),so=r2n(R.reduce((x,r)=>{const v=r===fr?0:num($(".fz_a",r).value);return x+(/discount/i.test(nm(r))?-Math.abs(v):v)},0));
   if(!fr)FZ.cf=null;else if(!FZ.cf||row===fr)FZ.cf={o:so,f:num($(".fz_a",fr).value)};else $(".fz_a",fr).value=Math.max(0,r2n(FZ.cf.f+(so-FZ.cf.o)*feePct()/100)).toFixed(2)}
  const L=readLines(),t=r2n(L.reduce((x,l)=>x+l.amount,0));$("#fz_lsum").textContent=money(t);
  if(moved&&L.length&&t)$("#fz_total").value=t;
  const gap=r2n(num($("#fz_total").value)-t),gp=$("#fz_gap");gp.hidden=!(L.length&&t&&Math.abs(gap)>0.005);if(!gp.hidden)gp.innerHTML=`The charges add up to ${money(t)}, not the final total. <a data-act="fzuse">Use ${money(t)}</a>`;
  $("#fz_tshow").textContent=money($("#fz_total").value)}
/* ---------- account balances: closed jobs that still owe money (Smart Moving's columns) ---------- */
const POP='<svg class="ac-pop" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/></svg>';
async function accBalances(){const s=accState();return swr("balances",{q:s.bq,branch:s.br||"",sort:s.bsort==="balance"?"balance":"date",limit:50,offset:s.boff},d=>accBalancesR(s,d))}
function accBalancesR(s,d){const sum=d.sum!=null?d.sum:(d.aging||{}).all;if(ACC_COUNTS)ACC_COUNTS.bal={n:d.total,sum};
  const th=(k,l,cls="")=>`<th class="s ${cls} ${s.bsort===k?"on":""}" data-act="accbsort" data-k="${k}">${l}</th>`;
  $("#view").innerHTML=shell("Account Balances",Number(d.total).toLocaleString()+" total","",
   `<div class="ac-bar">${lnkSel("accbranch","All Branches",BRS,s.br)}<span class="ac-sb"><input type="search" placeholder="Search..." title="Search customer, phone or quote #" value="${esc(s.bq)}" data-chg="accbq" aria-label="Search balances"></span></div>
   <div class="ac-tw"><table class="ac-t"><thead><tr><th>Customer</th><th>Quote #</th>${th("date","Service Date")}<th>Invoice Sent At</th><th class="r">Amount</th><th class="r">Payments</th>${th("balance","Balance","r")}</tr></thead><tbody>
   ${(ACC_BAL=d.rows).map(j=>`<tr class="rw" data-act="accjob" data-id="${j.id}"><td class="w">${esc(j.customer_name||"(no name)")}</td><td><a data-act="accjob" data-id="${j.id}">${esc(String(j.quote_number))}${POP}</a></td><td>${sdate(j.service_date)}</td><td>${j.invoiced_at?fts(j.invoiced_at):"--"}</td><td class="r">${money(j.bill)}</td><td class="r">${money(j.paid)}</td><td class="r ac-col"><button class="ac-btn s p" data-act="acccollect" data-id="${j.id}">Collect</button>${money(j.balance)}</td></tr>`).join("")||'<tr><td colspan="7" class="ac-empty">No closed jobs owe money.</td></tr>'}</tbody></table></div>${d.rows.length?`<p class="mut sml ac-foot">Total balance on ${Number(d.total).toLocaleString()} job${d.total===1?"":"s"}: ${money(sum)}</p>`:""}`+acPager("accbpage",s.boff,d.total))}

/* ---------- payroll: pay periods ---------- */
let PSUMS=null,PERDEL="";
async function accPayroll(){const s=accState();if(s.pstat==null)s.pstat="open";PERDEL="";PSUMS=await restCall("crm_pay_sums",{p:{}},true).catch(e=>({err:String(e&&e.message||e)}));return swr("periods",{limit:s.pyear?200:50,offset:s.pyear?0:s.poff,type:s.ptype||null,status:s.pstat||null},d=>accPayrollR(s,s.pyear?(r=>({...d,rows:r,total:r.length}))(d.rows.filter(p=>String(p.end_date).slice(0,4)===s.pyear)):d))}
function accPayrollR(s,d){const C=d.counts||{};ACC_PERIODS=d.rows;
  const X=PSUMS||{},v=(p,k)=>{const n=num((X[p.id]||{})[k]);return n?money(n):"--"};
  /* like Smart Moving: Net Revenue = revenue less hourly pay, commissions, bonuses and lump payments, with the deductions back in (ours are negative) */
  const net=p=>{const x=X[p.id];if(!x||!num(x.revenue))return "--";return money(r2n(num(x.revenue)-num(x.hourly)-num(x.commissions)-num(x.bonuses)-num(x.lump)-num(x.tips)-num(x.deductions)))};
  const newest=p=>s.pstat!=="closed"&&!s.poff&&!d.rows.some(x=>x.period_type===p.period_type&&String(x.end_date)>String(p.end_date))&&(!s.pyear||s.pyear===BOOT.today.slice(0,4));
  $("#view").innerHTML=shell("Payroll",null,`<button class="btn pri" data-act="pernew">${ic("plus")}Create Period</button>`,
   `<div class="ac-bar">${lnkSel("accpyear","All Years",Array.from({length:+BOOT.today.slice(0,4)-2021},(_,i)=>{const y=String(+BOOT.today.slice(0,4)-i);return [y,y]}),s.pyear)}<select class="cj-f" data-chg="accptstat" aria-label="Status">${[["","Any Status"],["open","Active"],["closed","Closed"]].map(o=>`<option value="${o[0]}" ${o[0]===s.pstat?"selected":""}>${o[1]}</option>`).join("")}</select>${lnkSel("accptype","All Departments",[["crew_biweekly","Crew (every 2 weeks)"],["sales_month","Sales (monthly)"]],s.ptype)}<span class="ac-sb"><button class="ac-lnk" data-act="prmodal">Pay Rules</button></span></div>${X.err?`<div class="ac-warnbox">The revenue and wage columns could not be loaded (${esc(X.err)}). The dashes are not zeros. Open Payroll again to retry.</div>`:""}
   <div class="ac-tw"><table class="ac-t ac-tp"><thead id="perlhead">${perListHead()}</thead><tbody>
   ${d.rows.map(p=>perListRow(p,newest(p),v,net)).join("")||`<tr><td colspan="14" class="ac-empty">${s.pstat==="open"?"No open pay periods. Click Create Period, or choose Closed.":"No pay periods here."}</td></tr>`}</tbody></table></div>`+acPager("accppage",s.poff,d.total))}
/* like Smart Moving, only the newest pay period has a box: it is the one that can be deleted */
const perListHead=()=>PERDEL?`<tr class="ac-bulk"><th colspan="14"><div class="bb"><b>1 SELECTED</b><button data-act="perdel" data-id="${PERDEL}">Delete</button></div></th></tr>`:`<tr><th class="ck"></th><th>Status</th><th>Period</th><th>Jobs</th><th class="r">Total Revenue</th><th class="r">Hourly Earnings</th><th class="r">Commissions</th><th class="r">Crew Bonuses</th><th class="r">Lump Payments</th><th class="r">Deductions</th><th class="r">Net Revenue</th><th class="r">Total Wages</th><th class="r">Paid</th><th class="r">Unpaid</th></tr>`;
const perListRow=(p,nw,v,net,X=PSUMS||{})=>`<tr class="rw" data-act="accper" data-id="${p.id}" title="${p.period_type==="sales_month"?"Sales":"Crew"} · ${p.people??0} people · payday ${sdate(p.payday)}"><td class="ck">${nw?`<input type="checkbox" data-act="perpick" data-id="${p.id}" aria-label="Select ${esc(p.label||"this pay period")}" ${PERDEL===p.id?"checked":""}>`:""}</td><td class="ac-ps ${p.status}">${p.status==="closed"?"Closed":"Open"}</td><td><a data-act="accper" data-id="${p.id}">${sdate(p.start_date)} - ${sdate(p.end_date)}</a>${p.period_type==="sales_month"?' <span class="mut">Sales</span>':""}</td><td>${p.period_type==="sales_month"&&!num(p.jobs)?"--":p.jobs}</td><td class="r">${v(p,"revenue")}</td><td class="r">${v(p,"hourly")}</td><td class="r">${v(p,"commissions")}</td><td class="r">${v(p,"bonuses")}</td><td class="r">${v(p,"lump")}</td><td class="r" ${num((X[p.id]||{}).deductions)?'style="color:#e94b35"':""}>${v(p,"deductions")}</td><td class="r">${net(p)}</td><td class="r">${money(p.total)}</td><td class="r">${money(p.paid)}</td><td class="r">${money(num(p.total)-num(p.paid))}</td></tr>`;
let ACC_PERIODS=[], ACC_BAL=[];
/* Pay rules by role, saved in Settings (key "payrules") and used by Calculate payroll. */
const PR_DEF={driver:"",foreman:"",helper:"",own:true,min_hours:0,travel:"driver",mat_pct:20,tips:"even"};
const PR=()=>({...PR_DEF,...((typeof SET!=="undefined"&&SET.payrules)||{})});
function rulesModal(){const r=PR();
  modal(`<h2>Pay rules</h2><p class="mut sml">Calculate payroll uses these for every job. Leave a rate empty to use each person's own rate from their profile.</p><div class="grid">
   ${fld("Driver rate $/h","pr_driver",r.driver,"number")}${fld("Foreman rate $/h","pr_foreman",r.foreman,"number")}${fld("Helper rate $/h","pr_helper",r.helper,"number")}
   ${fld("Minimum paid hours per job","pr_min",r.min_hours||"","number")}
   <label>Travel time is paid to<select id="pr_travel">${[["driver","The driver only"],["lead","The driver and the foreman"],["all","Everyone on the job"]].map(o=>`<option value="${o[0]}" ${r.travel===o[0]?"selected":""}>${o[1]}</option>`).join("")}</select></label>
   ${fld("Materials commission to the driver %","pr_mat",r.mat_pct,"number")}
   <label class="w2 chk"><input type="checkbox" id="pr_own" ${r.own?"checked":""}> When a person has their own rate in their profile, use it instead of the role rate</label></div>
   <p class="mut sml">Tips are split evenly among everyone on the job.</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="prsave">Save pay rules</button></div>`,true)}
/* Build the wage lines for one job from the job's accounting data (acct "job"), following the pay rules. */
function calcLines(d,periodId){const r=PR(),j=d.job,F=(d.acct&&d.acct.final)||{},crew=d.crew||[],have=new Set((d.wages||[]).map(w=>w.mover_id));
  const jn=String(j.job_number).split(",")[0],hours=Math.max(num(F.labor_hours??j.hours),num(r.min_hours)),travel=num(F.travel_hours),tips=window.accTips?window.accTips(d):num(F.tips??j.tips),mat=num(F.materials??j.materials);
  const rateOf=c=>{const g=roleOf(c.role,"crew"),rr=num(r[g]);return r.own&&num(c.hourly_rate)?num(c.hourly_rate):rr||num(c.hourly_rate)};
  const lead=[...crew].sort((a,b)=>["driver","foreman","helper"].indexOf(roleOf(a.role,"crew"))-["driver","foreman","helper"].indexOf(roleOf(b.role,"crew")))[0];
  const L=[];const base={job_number:jn,work_date:j.service_date,period_id:periodId||""};
  const clk=new Map((d.clock||[]).filter(x=>x.mover_id&&num(x.hours)>0).map(x=>[x.mover_id,num(x.hours)]));
  crew.forEach(c=>{if(have.has(c.mover_id))return;const g=roleOf(c.role,"crew"),rate=rateOf(c),own=clk.has(c.mover_id),h=own?Math.max(r2n(Math.max(0,clk.get(c.mover_id)-num(F.deduct_hours))),num(r.min_hours)):hours;
    if(h>0)L.push({...base,mover_id:c.mover_id,kind:"labor",hours:h,rate,amount:"",description:own?"Hourly Wage (crew clock)":"Hourly Wage"});
    const getsTravel=r.travel==="all"||(r.travel==="lead"&&(g==="driver"||g==="foreman"))||(c===lead&&g!=="helper");
    if(travel>0&&getsTravel)L.push({...base,mover_id:c.mover_id,kind:"labor",hours:travel,rate,amount:"",description:"Hourly Wage - Trip/Travel Time"});
    if(mat>0&&c===lead&&g!=="helper"&&num(r.mat_pct))L.push({...base,mover_id:c.mover_id,kind:"commission",amount:r2n(mat*num(r.mat_pct)/100),description:`Commission - Materials (base $${r2n(mat).toFixed(2)} @ ${num(r.mat_pct)}%)`});
    if(tips>0)L.push({...base,mover_id:c.mover_id,kind:"tip",amount:r2n(tips/crew.length),description:`Tip (split ${crew.length} ways)`})});
  return L}
/* Each mover's own clock-in to clock-out time from the Movers Portal (crm_crew_clock). Used for that person's paid hours. */
async function crewClock(oppId){try{const r=MODE==="mcp"?null:await restCall("crm_crew_clock",{opp:oppId},true);return Array.isArray(r)?r:[]}catch(e){return []}}
async function calcJob(oppId,periodId){if(!(typeof SET!=="undefined"&&SET.payrules)){const r=await acct("wage_gen",{id:oppId});return r.added||0}
  const d=await acct("job",{id:oppId});if(d.payx)return (await acct("wage_gen",{id:oppId})).added||0; /* the database follows the pay rules itself */
  d.clock=await crewClock(oppId);let pid=periodId;if(!pid){const p=(d.periods||[]).find(p=>p.period_type==="crew_biweekly"&&p.start_date<=d.job.service_date&&p.end_date>=d.job.service_date&&p.status!=="closed");pid=p?p.id:""}
  const L=calcLines(d,pid);for(const l of L)await acct("wage_save",l);return L.length}
const stmtText=(j,link)=>`Hi ${String(j.customer_name||"").split(" ")[0]||"there"}, this is ${SET.company.name||"your moving company"}. Your move on ${fdate(j.service_date)} (job ${j.job_number}) came to ${money(j.bill)}. We received ${money(j.paid)}, so ${money(j.balance)} is still due.${link?" You can pay by card here: "+link:" Please call us to pay."} Thank you!`;
function collectModal(j){
  modal(`<h2>Collect from ${esc(j.customer_name||"customer")}</h2>
   <div class="doc card" id="stmt"><div class="ch"><div><div class="kick">${esc(SET.company.name||"")}</div><h3 style="margin:2px 0">Statement</h3><span class="sml">${esc(j.customer_name||"")}${j.phone?" · "+esc(j.phone):""}${j.email?" · "+esc(j.email):""}</span></div><span class="sp"></span><div class="sml" style="text-align:right">${fdate(BOOT.today)}<br>Job ${esc(j.job_number)}</div></div>
    ${[["Move date",fdate(j.service_date)],["Final total",money(j.bill)],["Paid",money(j.paid)]].map(r=>`<div class="line"><span>${r[0]}</span><span>${r[1]}</span></div>`).join("")}<div class="line"><span><b>Balance due</b></span><span><b>${money(j.balance)}</b></span></div></div>
   <label style="margin-top:10px">Message to the customer<textarea id="cl_msg" style="min-height:110px">${esc(stmtText(j,""))}</textarea></label>
   <label class="chk" style="margin-top:12px"><input type="checkbox" id="cl_fee" checked> Add the ${feePct()}% card fee to the card link (left out when it is already in the job's charges)</label>
   <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Close</button><button class="btn" data-act="accstmtprint">Print statement</button><button class="btn" data-act="acclink" data-id="${j.id}">Add card payment link</button><button class="btn pri" data-act="acctext" data-id="${j.id}" ${j.phone?"":"disabled title='No phone number'"}>Text it to ${esc(j.phone||"customer")}</button></div>`,true)}
/* a new period starts the day after the newest one of its kind, whatever the list is filtered to; sales periods are calendar months */
function perDates(type,L){const last=(L||[]).filter(x=>x.period_type===type).sort((a,b)=>String(b.end_date).localeCompare(String(a.end_date)))[0];
  if(type==="sales_month"){const st=last?addDays(last.end_date,1):BOOT.today.slice(0,8)+"01",en=addDays(addDays(st.slice(0,8)+"28",4).slice(0,8)+"01",-1);return [st,en,addDays(en,7)]}
  const st=last?addDays(last.end_date,1):BOOT.today,en=addDays(st,13);return [st,en,addDays(en,7)]}
async function perNew(){let L=ACC_PERIODS||[];try{L=(await acct("periods",{limit:200})).rows||L}catch(_){toast("Could not load the earlier pay periods. Check the dates.",true)}
  const s=accState(),t0=s.ptype==="sales_month"?"sales_month":"crew_biweekly";perModal(null,t0,perDates(t0,L));
  const el=$("#pp_type");if(el)el.addEventListener("change",()=>{const D=perDates(el.value,L);["pp_start","pp_end","pp_pay"].forEach((k,i)=>{$("#"+k).value=D[i]})})}
const perName=(a,b,t)=>t==="sales_month"?"Sales "+String(a).slice(0,7):a&&b?`${a.slice(5,7)}/${a.slice(8,10)}-${b.slice(5,7)}/${b.slice(8,10)}/${b.slice(0,4)}`:"";
function perModal(p,type,D){const st=p?p.start_date:D[0],en=p?p.end_date:D[1],pay=p?p.payday:D[2],ty=p?p.period_type:type;
  const m=modal(`<div class="nl-h"><b>${p?"Edit Payroll Period":"Create New Payroll Period"}</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div><div class="acf">
   <label>Start Date <i>*</i><input type="date" id="pp_start" value="${esc(st||"")}"></label><label>End Date <i>*</i><input type="date" id="pp_end" value="${esc(en||"")}"></label>
   <label class="w2">Name <i>*</i><input id="pp_label" value="${esc(p?p.label||"":perName(st,en,ty))}"></label>
   <label>Payroll for<select id="pp_type">${[["crew_biweekly","Crew (every 2 weeks)"],["sales_month","Sales (monthly)"]].map(o=>`<option value="${o[0]}" ${o[0]===ty?"selected":""}>${o[1]}</option>`).join("")}</select></label><label>Payday<input type="date" id="pp_pay" value="${esc(pay||"")}"></label>
   <label class="w2">Notes<input id="pp_notes" value="${esc(p?p.notes||"":"")}"></label></div>
   <div class="nl-foot">${p?`<button class="btn link" style="color:var(--bad);margin-right:auto" data-act="perdel" data-id="${p.id}">Delete</button>`:""}<button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" data-act="persave" data-id="${p?p.id:""}">${p?"Save Changes":"Create Payroll Period"}</button></div>`);
  $(".mbox",m).classList.add("nl-side");let own=!!p;const nm=()=>{if(!own)$("#pp_label").value=perName($("#pp_start").value,$("#pp_end").value,$("#pp_type").value)};
  $("#pp_label").addEventListener("input",()=>{own=true});["pp_start","pp_end","pp_type"].forEach(k=>$("#"+k).addEventListener("change",()=>setTimeout(nm)))}
const PER_TABS=[["depts","Department List"],["open","Open Jobs"],["events","Unpublished Events"],["crew","Crew Payroll"],["sales","Sales Payroll"],["jobs","Jobs"],["stubs","Wage Sheets"],["trucks","Truck Summary"],["payments","Payments"],["lines","All Wage Records"]];
VIEWS.accper=async()=>{if(!ST.accPer)return go("accounting");railOn();await rb();ST.accView="per";
  const pl=ACC_PERIODS.length?null:acct("periods",{limit:30,status:"open"}).then(r=>{ACC_PERIODS=r.rows}).catch(()=>{});
  return swr("period",{id:ST.accPer},async d=>{if(pl)await pl;d.allPeriods=ACC_PERIODS.some(x=>x.id===d.period.id)?ACC_PERIODS:[d.period,...ACC_PERIODS];ACCP=d;renderAccPer()})};
const blankP=(id,name,role,kind)=>({id,name,role,kind,grp:roleOf(role,kind),jobs:new Set(),rates:new Set(),hours:0,travel:0,labor:0,flat:0,comm:0,tips:0,bonus:0,ded:0,other:0,sales:0,lump:0,total:0,paid:0,lines:[],pays:[]});
function addLine(x,l){x.lines.push(l);if(l.job_number)x.jobs.add(l.job_number);const a=num(l.amount);x.total+=a;if(["flat","other","reimbursement"].includes(l.kind))x.lump+=a;
  if(l.kind==="labor"){if(isTravel(l))x.travel+=num(l.hours);else x.hours+=num(l.hours);x.labor+=a}else if(l.kind==="flat")x.flat+=a;else if(l.kind==="commission")x.comm+=a;else if(l.kind==="tip")x.tips+=a;else if(l.kind==="bonus"||l.kind==="reimbursement")x.bonus+=a;else if(l.kind==="deduction"||l.kind==="advance")x.ded+=a;else if(l.kind==="sales_hourly"){x.hours+=num(l.hours);x.labor+=a;if(l.rate!=null)x.rates.add(num(l.rate))}else if(String(l.kind).startsWith("sales_"))x.sales+=a;else x.other+=a}
function perPeople(d){const P={};const mv=Object.fromEntries((d.movers||[]).map(m=>[m.id,m]));
  d.lines.forEach(l=>{const x=P[l.mover_id]=P[l.mover_id]||blankP(l.mover_id,l.name,l.role,l.mkind);addLine(x,l)});
  d.payments.forEach(p=>{const m=mv[p.mover_id]||{};const x=P[p.mover_id]=P[p.mover_id]||blankP(p.mover_id,p.name,m.role,m.kind);x.paid+=num(p.amount);x.pays.push(p)});
  Object.values(P).forEach(x=>x.pays.sort((a,b)=>String(a.paid_on||"").localeCompare(String(b.paid_on||""))));
  return Object.values(P).sort((a,b)=>ROLES.findIndex(r=>r[0]===a.grp)-ROLES.findIndex(r=>r[0]===b.grp)||String(a.name).localeCompare(b.name))}
const qn=j=>String(j||"").split("-")[0];
/* Crew payroll: every job in the period with its driver, foreman and helpers, their hours and every charge, like Smart Moving's Crew Payroll Summary. */
function perJobsTab(d,closed){const byJob={};d.lines.forEach(l=>{if(l.job_number)(byJob[qn(l.job_number)]=byJob[qn(l.job_number)]||[]).push(l)});
  const jobQs=new Set(d.jobs.map(j=>String(j.quote_number)));
  const card=j=>{const lk=closed||j.stage==="closed",L=byJob[String(j.quote_number)]||[],P={};
    (j.crew||[]).forEach(c=>{P[c.id]=P[c.id]||{...blankP(c.id,c.name,c.role,"crew"),rate:c.rate,disp:true}});
    L.forEach(l=>{const x=P[l.mover_id]=P[l.mover_id]||blankP(l.mover_id,l.name,l.role,l.mkind);addLine(x,l)});
    const ppl=Object.values(P).sort((a,b)=>ROLES.findIndex(r=>r[0]===a.grp)-ROLES.findIndex(r=>r[0]===b.grp)||String(a.name).localeCompare(b.name));
    const tot=ppl.reduce((a,x)=>a+x.total,0),jn=esc(String(j.job_number).split(",")[0]),dt=j.service_date||"";
    const add=(x,wt,label,cls="")=>lk?"":`<button class="btn sm ${cls}" data-act="wageadd" data-mover="${x.id}" data-job="${jn}" data-date="${dt}" data-wt="${wt}">${label}</button>`;
    return `<div class="card" style="margin-bottom:12px"><div class="ch" style="flex-wrap:wrap;gap:8px"><div><h3 style="margin:0">Job ${esc(j.job_number)} · ${esc(j.customer_name||"")}</h3>
      <span class="mut sml">${sdate(j.service_date)} · ${stg(j.stage)}${j.wages_ood?" "+oodChip():""} · ${esc(j.truck_names||"No truck")} · ${j.hours!=null?r1(num(j.hours))+" h billed":"hours not entered"} · bill ${money(j.bill)}${num(j.balance)>0.005?` · <span style="color:var(--warn)">owes ${money(j.balance)}</span>`:""}</span></div><span class="sp"></span>
      <button class="btn sm" data-act="accjob" data-id="${j.id}">Accounting job</button><button class="btn sm" data-act="open" data-id="${j.id}" data-tab="sales">Opportunity</button>${lk?(closed?"":`<span class="sml muted">Job closed · open it and click Reopen Job to change wages</span>`):`<button class="btn sm" data-act="pergen" data-id="${j.id}" ${j.wages_ood?'data-r="1"':""}>${j.wages_ood?"Recalculate payroll":"Calculate payroll"}</button>`}</div>
     <div class="tw"><table class="tight"><thead><tr><th>Name</th><th>Role</th><th class="r">Labor hrs</th><th class="r">Travel hrs</th><th class="r">Hourly $</th><th class="r">Commission</th><th class="r">Tips</th><th class="r">Bonus / other</th><th class="r">Deductions</th><th class="r">Total</th><th></th></tr></thead><tbody>
     ${ppl.map(x=>`<tr><td><b>${esc(x.name)}</b>${x.lines.length?"":' <span class="chip warn">no wages</span>'}</td><td>${roleName(x.grp)}</td><td class="r">${hr2(x.hours)}</td><td class="r">${hr2(x.travel)}</td><td class="r">${money(x.labor)}</td><td class="r">${money(x.comm)}</td><td class="r">${money(x.tips)}</td><td class="r">${money(x.bonus+x.flat+x.other+x.sales)}</td><td class="r">${money(x.ded)}</td><td class="r"><b>${money(x.total)}</b></td>
       <td><div style="display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end;min-width:150px">${add(x,"hourly","+ Time")}${add(x,"travel","+ Travel")}${add(x,"bonus","+ Charge")}${add(x,"ded_job","− Deduct")}</div></td></tr>
       ${x.lines.map(l=>`<tr class="sml"><td></td><td class="mut" colspan="2">${esc(l.description||wkind(l.kind))}${l.source==="crm_auto"?' <span class="chip gray">auto</span>':""}</td><td class="r mut">${l.hours!=null?num(l.hours).toFixed(2)+" h":""}</td><td class="r mut">${l.rate!=null?"@ "+money(l.rate):""}</td><td colspan="4"></td><td class="r">${money(l.amount)}</td><td class="nw">${lk?"":`<button class="btn sm" data-act="wageedit" data-id="${l.id}">Edit</button> <button class="btn sm bad" data-act="wagedel" data-id="${l.id}">Remove</button>`}</td></tr>`).join("")}`).join("")||'<tr><td colspan="11" class="mut">No crew assigned in Dispatch and no wages on this job.</td></tr>'}
     <tr style="font-weight:700"><td colspan="9">Crew pay on this job${j.bill?` · labor ${lpct(tot,j.bill)}% of the bill`:""}</td><td class="r">${money(tot)}</td><td>${lk?"":`<button class="btn sm" data-act="wageadd" data-job="${jn}" data-date="${dt}">+ Add crew member</button>`}</td></tr></tbody></table></div></div>`};
  const off={};d.lines.filter(l=>!l.job_number||!jobQs.has(qn(l.job_number))).forEach(l=>{const x=off[l.mover_id]=off[l.mover_id]||blankP(l.mover_id,l.name,l.role,l.mkind);addLine(x,l)});
  const offL=Object.values(off).sort((a,b)=>String(a.name).localeCompare(b.name));
  return (d.jobs.length?d.jobs.map(card).join(""):'<p class="mut">No jobs in these dates.</p>')+
   (offL.length?`<h3 style="margin:16px 0 6px">Other wages in this pay period (office work, sales, bonuses, jobs from other dates)</h3><div class="tw"><table class="tight"><thead><tr><th>Name</th><th>Role</th><th>Job #</th><th>Type</th><th>Description</th><th class="r">Hours</th><th class="r">Amount</th><th></th></tr></thead><tbody>${offL.flatMap(x=>x.lines.map(l=>`<tr><td><b>${esc(x.name)}</b></td><td>${roleName(x.grp)}</td><td>${esc(l.job_number||"")}</td><td>${esc(wkind(l.kind))}</td><td class="sml">${esc(l.description||"")}</td><td class="r">${l.hours!=null?num(l.hours).toFixed(2):""}</td><td class="r">${money(l.amount)}</td><td class="nw">${closed?"":`<button class="btn sm" data-act="wageedit" data-id="${l.id}">Edit</button> <button class="btn sm bad" data-act="wagedel" data-id="${l.id}">Remove</button>`}</td></tr>`)).join("")}</tbody></table></div>`:"")}
/* Crew or Sales payroll for the pay period, like Smart Moving: each person's wages, select people and pay them. */
const PAY_METHODS=["Check","Direct Deposit","EFT","Zelle","Cash"];
/* the Crew tab pays crew only and the Sales tab sales only, whoever else was ticked before */
const inDept=x=>ST.perDept==="sales"?x.grp==="sales":x.grp!=="sales"&&(!ST.perRole||x.grp===ST.perRole);
const hr2=n=>num(n)?num(n).toFixed(2):"--";
const tileA=(t,sub,v,c="")=>`<div class="ac-tl"><div><b>${t}</b><small>${sub}</small></div><span class="${c}">${v}</span></div>`;
/* like Smart Moving, a pay period opens on its departments; click one to see its people */
function perDeptTab(people){const sum=(A,f)=>A.reduce((a,x)=>a+f(x),0);
  const line=(r,A)=>{const jobs=new Set(A.flatMap(x=>[...x.jobs].map(qn))).size,m=f=>money(sum(A,f)),ded=sum(A,x=>x.ded);
    return `<tr class="${A.length?"rw":""}" ${A.length?`data-act="perdept" data-g="${r[0]}"`:""}><td>${A.length?`<a data-act="perdept" data-g="${r[0]}">${r[2]}</a>`:r[2]}</td><td>${jobs||"--"}</td><td class="r">${hr2(sum(A,x=>x.hours+x.travel))}</td><td class="r">${m(x=>x.labor)}</td><td class="r">${m(x=>x.tips)}</td><td class="r">${m(x=>x.comm+x.sales)}</td><td class="r">${m(x=>x.bonus+x.flat+x.other-x.lump)}</td><td class="r">${m(x=>x.lump)}</td><td class="r ${ded?"ac-red":""}">${money(ded)}</td><td class="r">${m(x=>x.total)}</td><td class="r">${m(x=>x.paid)}</td><td class="r">${m(x=>x.total-x.paid)}</td></tr>`};
  return `<div class="ac-tw"><table class="ac-t"><thead><tr><th>Department</th><th>Jobs</th><th class="r">Hours</th><th class="r">Hourly Earnings</th><th class="r">Tips</th><th class="r">Commission</th><th class="r">Crew Bonuses</th><th class="r">Lump Sum Payments</th><th class="r">Deductions</th><th class="r">Total Due</th><th class="r">Paid</th><th class="r">Balance</th></tr></thead><tbody>${["foreman","helper","driver","sales"].map(g=>line(ROLES.find(r=>r[0]===g),people.filter(x=>x.grp===g))).join("")}</tbody></table></div>`}
const owed=x=>x.total-x.paid>0.005;
/* like Smart Moving: ticking people turns the table head into the pay bar */
function perHead(L,cols,nc){const sel=L.filter(x=>PSEL.has(x.id)),can=L.filter(owed);
  if(sel.length)return `<tr class="ac-bulk"><th colspan="${nc}"><div class="bb"><b title="${money(sel.reduce((a,x)=>a+Math.max(0,x.total-x.paid),0))} owed">${sel.length} SELECTED</b>${PAY_METHODS.map(m=>`<button data-act="perpaysel" data-m="${m}">Pay by ${m}</button>`).join("")}<button data-act="perselclr">Clear</button></div></th></tr>`;
  return `<tr><th class="ck">${can.length?'<input type="checkbox" data-act="perselall" aria-label="Select everyone who is owed">':""}</th>${cols}</tr>`}
function perPayTab(people,d,closed,dept){ST.perDept=dept;const A0=people.filter(inDept),q=String(ST.perQ||"").toLowerCase(),L=q?A0.filter(x=>String(x.name).toLowerCase().includes(q)):A0;const cq=new Set(d.jobs.filter(j=>j.stage==="closed").map(j=>String(j.quote_number)));
  const T=(A,f)=>A.reduce((a,x)=>a+f(x),0),bon=x=>x.bonus+x.flat+x.other-x.lump,com=x=>x.comm+x.sales,sales=dept==="sales",one=!sales&&ST.perRole?ROLES.find(r=>r[0]===ST.perRole):null,showRole=!sales&&!one,nc=sales?16:showRole?16:15;
  const td=(v,c="")=>`<td class="r ${c}">${v}</td>`;
  /* the average commission: percent of the invoices it was worked out from, and dollars for each job */
  const avg=A=>{const C=A.flatMap(x=>x.lines.filter(l=>l.kind==="sales_commission"||l.kind==="commission")),B=C.map(l=>[comParts(l).base$,num(l.amount)]).filter(b=>b[0]),bs=T(B,b=>b[0]),n=new Set(C.filter(l=>l.job_number).map(l=>qn(l.job_number))).size;
    if(!C.length)return "--";return [bs?r1(T(B,b=>b[1])*100/bs)+"%":"",n?money(T(C,l=>num(l.amount))/n):""].filter(Boolean).join(" / ")||"--"};
  const nums=(A,who)=>sales?`<td>${avg(A)}</td>`+td(money(T(A,x=>x.tips+x.bonus+x.flat+x.other)))+td(hr2(T(A,x=>x.hours+x.travel)))+td(who&&who.hours?[...who.rates].map(v=>money(v)).join(", ")||"--":"--")+td(money(T(A,x=>x.labor)))+td(money(T(A,com)))+ends(A,who)
    :td(hr2(T(A,x=>x.hours+x.travel)))+td(money(T(A,x=>x.labor)))+td(money(T(A,com)))+td(money(T(A,x=>x.tips)))+td(money(T(A,bon)))+td(money(T(A,x=>x.lump)))+ends(A,who);
  const ends=(A,who)=>td(money(T(A,x=>x.ded)),T(A,x=>x.ded)?"ac-red":"")+td(`<b>${money(T(A,x=>x.total))}</b>`)+td(money(T(A,x=>x.total-x.paid)),T(A,x=>x.total-x.paid)>0.005&&who?"ac-red":"");
  const act=l=>closed?"":cq.has(qn(l.job_number))?'<span class="sml muted" title="Reopen the job to change this wage">job closed</span>':`<button class="ac-lnk" data-act="wageedit" data-id="${l.id}">Edit</button><button class="ac-lnk bad" data-act="wagedel" data-id="${l.id}">Remove</button>`;
  const det=x=>[...x.lines].sort((a,b)=>String(a.work_date||"").localeCompare(String(b.work_date||""))||String(a.job_number||"").localeCompare(String(b.job_number||""))).map(l=>`<tr class="det"><td></td><td colspan="3">${sdate(l.work_date)} · ${l.job_number?`<a data-act="accjobq" data-q="${esc(qn(l.job_number))}">${esc(l.job_number)}</a> ${esc(l.customer_name||"")}`:"no job"}</td><td colspan="${nc-10}">${esc(l.description||wkind(l.kind))}${l.source==="crm_auto"?' <span class="sml muted">auto</span>':""}${l.hours!=null?` · ${hr2(l.hours)} h`+(l.rate!=null?" @ "+money(l.rate):""):""}</td><td colspan="2" class="r ${num(l.amount)<0?"ac-red":""}">${money(l.amount)}</td><td colspan="4" class="r">${act(l)}</td></tr>`).join("")
    +x.pays.map(p=>`<tr class="det"><td></td><td colspan="3">${sdate(p.paid_on)} · Payment</td><td colspan="${nc-10}">${esc(p.method||"")}${p.note?" · "+esc(p.note):""}</td><td colspan="2" class="r ac-red">${money(-num(p.amount))}</td><td colspan="4"></td></tr>`).join("")
    +(closed?"":`<tr class="det"><td></td><td colspan="${nc-1}"><button class="ac-lnk" data-act="wageadd" data-mover="${x.id}">+ Add Wage Record for ${esc(x.name)}</button><button class="ac-lnk" data-act="perpay" data-id="${x.id}">+ Record Payment</button></td></tr>`);
  const row=x=>{const lp=x.pays[x.pays.length-1];return `<tr class="rw" data-act="pertog" data-id="${x.id}"><td class="ck">${owed(x)?`<input type="checkbox" data-act="persel" data-id="${x.id}" aria-label="Select ${esc(x.name)}" ${PSEL.has(x.id)?"checked":""}>`:""}</td><td><a data-act="perwho" data-id="${x.id}">${esc(x.name)}</a> <span class="sml muted" title="Show every wage">${POPEN.has(x.id)?"▾":"▸"}</span></td>${showRole?`<td>${roleName(x.grp)}</td>`:""}<td>${x.jobs.size||"--"}</td>${nums([x],x)}<td>${lp?sdate(lp.paid_on):"--"}</td><td>${lp?esc(lp.method||"--"):"--"}</td><td class="r"><button class="ac-lnk" data-act="perstub" data-id="${x.id}">Wage Sheet</button></td></tr>${POPEN.has(x.id)?det(x):""}`};
  const groups=sales?[["sales","Sales"]]:ROLES.filter(r=>r[0]!=="sales"&&(!ST.perRole||r[0]===ST.perRole)),rc=showRole?2:1;
  const body=groups.map(r=>{const A=L.filter(x=>x.grp===r[0]);if(!A.length)return "";return (groups.length>1?`<tr class="grp"><td></td><td colspan="${nc-1}">${r[1]} <span class="sml muted">(${A.length})</span></td></tr>`:"")+A.map(row).join("")+(groups.length>1?`<tr class="sub"><td></td><td colspan="${rc}">${r[1]} total</td><td></td>${nums(A)}<td colspan="3"></td></tr>`:"")}).join("");
  const R=t=>`<th class="r">${t}</th>`,cols=`<th>Name</th>${showRole?"<th>Role</th>":""}<th>Jobs</th>`+(sales?"<th>Average Commission</th>"+["Additional Payments","Hours","Rate","Hourly Earnings","Commission"].map(R).join(""):["Hours","Hourly Earnings","Commissions","Tips","Crew Bonuses","Lump Sum Payments"].map(R).join(""))+["Deductions","Total Due","Balance Due"].map(R).join("")+`<th>Last Payment Date</th><th>${sales?"Last Payment Type":"Payment Type"}</th><th></th>`;
  PHEAD=()=>perHead(L,cols,nc);
  return `<div class="ac-pbar">${L.some(owed)?`<button class="ac-lnk" data-act="perselowed">Select everyone owed</button>`:""}${one?`<button class="ac-lnk" data-act="perdept" data-g="crew">Show all crew</button>`:""}<span class="ac-sb"><input type="search" placeholder="Search..." value="${esc(ST.perQ||"")}" data-chg="perq" aria-label="Search people"></span></div>
   <div class="ac-tw"><table class="ac-t ac-tp"><thead id="perhead">${PHEAD()}</thead>
   <tbody>${body||`<tr><td colspan="${nc}" class="ac-empty">${q?"No one here matches your search.":sales?"No sales wages in this pay period.":one?`No ${one[1].toLowerCase()} have wages in this pay period.`:"No crew wages in this pay period yet. Click Include crew from Dispatch, or open the Jobs tab and click Calculate payroll on a job."}</td></tr>`}</tbody>
   ${L.length?`<tfoot><tr><td></td><td colspan="${rc}">Totals:</td><td></td>${nums(L)}<td colspan="3"></td></tr></tfoot>`:""}</table></div>`}
let PHEAD=null;
/* what a commission line was worked out from: "Fuel: 20% of $100", "invoice $900 @ 5%", "Per cube: 650 cu ft x $0.10" */
function comParts(l){const t=String(l.description||""),n=v=>num(String(v).replace(/,/g,""));let m;
  if((m=t.match(/^(.*?):?\s*([\d,.]+) cu ?ft [x×] \$([\d.]+)/i)))return {k:m[1].trim()||"Per cube",base:m[2]+" cu ft",rate:"$"+m[3],base$:0};
  if((m=t.match(/^(.*?):?\s*([\d.]+)% of \$([\d,.]*\d)/i)))return {k:m[1].trim()||"Commission",base:money(n(m[3])),rate:num(m[2])+"%",base$:n(m[3])};
  if((m=t.match(/^(.*?)\s*\(?(?:base )?\$([\d,.]*\d) @ ([\d.]+)%/i)))return {k:(m[1].replace(/^commission\s*-?\s*/i,"").replace(/[\s(]+$/,"")||"Commission").replace(/^./,c=>c.toUpperCase()),base:money(n(m[2])),rate:num(m[3])+"%",base$:n(m[2])};
  return {k:"Commission",base:"",rate:"",base$:0}}
/* one person's pay in the period, like Smart Moving's page behind a name: one row for each job, then the lines without a job */
function perWhoPage(x,p,closed){const L=[...x.lines].sort((a,b)=>String(a.work_date||"").localeCompare(String(b.work_date||""))||String(a.job_number||"").localeCompare(String(b.job_number||""))),G=new Map();
  const isC=l=>l.kind==="commission"||l.kind==="sales_commission",isH=l=>l.kind==="labor"||l.kind==="sales_hourly",isD=l=>l.kind==="deduction"||l.kind==="advance",isT=l=>l.kind==="tip",isB=l=>!isC(l)&&!isH(l)&&!isD(l)&&!isT(l);
  L.forEach(l=>{const k=l.job_number&&!isD(l)?"j"+l.job_number+l.work_date:"l"+l.id;(G.get(k)||G.set(k,[]).get(k)).push(l)});
  const kinds=[...new Set(L.filter(isC).map(l=>comParts(l).k))],tips=L.some(isT),bon=L.some(isB),sum=(A,f)=>A.filter(f).reduce((a,l)=>a+num(l.amount),0),uq=A=>[...new Set(A.filter(Boolean))].join(", "),m0=(A,f)=>A.some(f)?money(sum(A,f)):"--",r=(v,c="")=>`<td class="r ${c}">${v}</td>`;
  const row=A=>{const l=A[0],H=A.filter(isH),d=isD(l),name=l.job_number?`<a data-act="accjobq" data-q="${esc(qn(l.job_number))}">${esc(l.customer_name||"")}${l.customer_name?": ":""}Job ${esc(l.job_number)}</a>${d?" · "+esc(l.description||wkind(l.kind)):""}`:esc(l.description||wkind(l.kind));
    return `<tr><td>${sdate(l.work_date)}</td><td class="w">${name}</td>${kinds.map(k=>{const C=A.filter(q=>isC(q)&&comParts(q).k===k),P=C.map(comParts);return C.length?r(uq(P.map(q=>q.base))||"--","gl")+r(uq(P.map(q=>q.rate))||"--")+r(money(sum(C,isC))):r("--","gl")+r("--")+r("--")}).join("")}${tips?r(m0(A,isT)):""}${bon?r(m0(A,isB)):""}${r(H.some(q=>q.hours!=null)?hr2(H.reduce((a,q)=>a+num(q.hours),0)):"--")}${r(uq(H.filter(q=>q.rate!=null).map(q=>money(q.rate)))||"--")}${r(m0(A,isH))}${r(m0(A,isD),d?"ac-red":"")}${r("<b>"+money(A.reduce((a,q)=>a+num(q.amount),0))+"</b>")}<td class="r">${closed?"":`<details class="ac-mn"><summary class="ac-lnk" aria-label="More">⋮</summary><div>${A.map(q=>`<button data-act="wageedit" data-id="${q.id}">Edit${A.length>1?" "+esc(wkind(q.kind)+" "+money(q.amount)):""}</button>`).join("")}${A.length===1?`<button class="ac-red" data-act="wagedel" data-id="${l.id}">Delete</button>`:""}</div></details>`}</td></tr>`};
  const all=f=>r(m0(L,f)),n=7+kinds.length*3+(tips?1:0)+(bon?1:0);
  return `<h3 class="ac-who" style="font-size:20px;font-weight:500;margin:0 0 12px">Activity</h3><div class="ac-tw"><table class="ac-t ac-tp"><thead><tr><th>Date</th><th>Description</th>${kinds.map(k=>`<th class="r gl">${esc(k)}</th><th class="r">Comm. Rate</th><th class="r">Commission</th>`).join("")}${tips?'<th class="r">Tips</th>':""}${bon?'<th class="r">Bonuses, Other</th>':""}<th class="r">Hours</th><th class="r">Hourly Rate</th><th class="r">Hourly Earnings</th><th class="r">Deductions</th><th class="r">Total</th><th></th></tr></thead><tbody>${[...G.values()].map(row).join("")||`<tr><td colspan="${n+1}" class="ac-empty">No wages for this person in this pay period.</td></tr>`}</tbody>
   ${L.length?`<tfoot><tr><td colspan="2">Totals:</td>${kinds.map(k=>'<td class="gl"></td><td></td>'+all(l=>isC(l)&&comParts(l).k===k)).join("")}${tips?all(isT):""}${bon?all(isB):""}${r(hr2(x.hours+x.travel))}<td></td>${all(isH)}${r(m0(L,isD),L.some(isD)?"ac-red":"")}${r(money(x.total))}<td></td></tr></tfoot>`:""}</table></div>
   <div class="ac-who"><h3 style="font-size:20px;font-weight:500;margin:24px 0 12px">Payments</h3><div class="ac-tw"><table class="ac-t"><thead><tr><th>Paid on</th><th>Payment Type</th><th>Note</th><th class="r">Amount</th><th></th></tr></thead><tbody>${x.pays.map(q=>`<tr><td>${sdate(q.paid_on)}</td><td>${esc(q.method||"--")}</td><td>${esc(q.note||"")}</td><td class="r">${money(q.amount)}</td><td class="r"><button class="ac-lnk bad" data-act="perpaydel" data-id="${q.id}">Remove</button></td></tr>`).join("")||'<tr><td colspan="5" class="ac-empty">No payments yet.</td></tr>'}</tbody></table></div></div><div class="ac-ponly">${stubHtml(x,p)}</div>`}
/* events planned on Dispatch that have passed and are not in payroll yet, one row for each person */
const EVTS={};
async function loadEvts(d){const p=d.period,id=p.id,y=addDays(BOOT.today,-1),to=String(p.end_date)<y?p.end_date:y;if(EVTS[id]&&Date.now()-EVTS[id].at<60000)return;
  let v={at:Date.now(),rows:[]};if(p.start_date<=to)try{const r=MODE==="rest"?await restCall("crm_crew_event",{p:{action:"list",from:p.start_date,to}},true):[];v.rows=Array.isArray(r)?r:[]}catch(e){v.err=String(e&&e.message||e)}
  EVTS[id]=v;const b=$("#perevts");if(b&&ACCP&&ACCP.period.id===id)b.innerHTML=evtsHtml(ACCP)}
function evtRows(d){const v=EVTS[d.period.id];return ((v&&v.rows)||[]).flatMap(e=>(e.crew||[]).map(c=>({e,c,m:(d.movers||[]).find(m=>m.id===c.id)||(d.movers||[]).find(m=>nmKey(m.name)===nmKey(c.name))}))).filter(({e,m})=>!m||!d.lines.some(l=>l.mover_id===m.id&&l.work_date===e.day&&/^crew event/i.test(l.description||"")&&String(l.description).includes(e.title)))}
function evtsHtml(d){const v=EVTS[d.period.id],closed=d.period.status==="closed",R=evtRows(d);
  return `<div class="ac-tw"><table class="ac-t"><thead><tr><th>Date</th><th>Title</th><th>Crew Member</th><th class="r">Hours</th><th class="r">Hourly Rate</th><th></th></tr></thead><tbody>${v&&v.err?`<tr><td colspan="6" class="ac-empty">The events could not be loaded (${esc(v.err)}). Open this tab again to retry.</td></tr>`:!v?'<tr><td colspan="6" class="ac-empty">Loading…</td></tr>':R.map(({e,c,m},i)=>`<tr><td>${sdate(e.day)}</td><td class="w">${esc(e.title)}</td><td>${esc(c.name)}</td><td class="r">${hr2(num(e.duration_min)/60)}</td><td class="r">${e.rate!=null?money(e.rate):"--"}</td><td class="r">${closed||!m?"":`<button class="ac-btn s" data-act="perevadd" data-i="${i}">Add to Payroll</button>`}</td></tr>`).join("")||'<tr><td colspan="6" class="ac-empty">No past events are currently unpublished in this payroll period. There may be future events however.</td></tr>'}</tbody></table></div>`}
const perOpenTab=d=>{const O=d.jobs.filter(j=>j.stage!=="closed");return `<div class="ac-tw"><table class="ac-t"><thead><tr><th>Job #</th><th>Status</th><th>Customer Name</th><th>Service Type</th><th>Service Date</th><th class="r">Billed</th></tr></thead><tbody>${O.map(j=>`<tr class="rw" data-act="accjob" data-id="${j.id}"><td><a data-act="accjob" data-id="${j.id}">${esc(j.job_number)}</a></td><td>${stg(j.stage)}${j.wages_ood?" "+oodChip():""}</td><td class="w">${esc(j.customer_name||"")}</td><td>${esc(j.service_type||j.move_type||"")}</td><td>${sdate(j.service_date)}</td><td class="r">${money(j.bill)}</td></tr>`).join("")||'<tr><td colspan="6" class="ac-empty">Every job in this payroll period is closed.</td></tr>'}</tbody></table></div>`};
/* Sales people's hours from the Time Tracker for this pay period, with the hourly rate and what it comes to. Nothing is added to payroll until Add to Payroll is clicked. */
const SALES_RATE=4; /* $ an hour on every sales pay sheet; a rate saved on the person wins */
const SHRS={};const SHOPEN=new Set();
const nmKey=s=>String(s||"").toLowerCase().replace(/[^a-z]/g,"").replace(/(.)\1+/g,"$1");
/* pay records and the tracker have no common id: match by first name in the tracker name, then in the email, then the one person left */
function salesMatch(movers,users){const out={},left=new Set(users.filter(u=>!u.demo).map(u=>u.email)),by=Object.fromEntries(users.map(u=>[u.email,u]));
  const reps=movers.filter(m=>m.kind==="sales"&&!/&| and /i.test(m.name));
  const tests=[(u,k)=>nmKey(String(u.name).split(" ")[0])===k&&!/&/.test(u.name),(u,k)=>nmKey(String(u.email).split("@")[0]).includes(k),(u,k)=>nmKey(u.name).includes(k)];
  tests.forEach(t=>reps.forEach(m=>{if(out[m.id])return;const k=nmKey(String(m.name).split(" ")[0]);if(k.length<3)return;const hit=[...left].filter(e=>t(by[e],k));if(hit.length===1){out[m.id]=hit[0];left.delete(hit[0])}}));
  return reps.filter(m=>out[m.id]).map(m=>({m,email:out[m.id]}))}
async function loadSalesHrs(d){const id=d.period.id;if(SHRS[id]&&Date.now()-SHRS[id].at<60000||MODE!=="rest")return;
  let v;try{const [users,rows]=await Promise.all([restCall("tt_api",{op:"users",p:{}},true),restCall("tt_api",{op:"report",p:{from:d.period.start_date,to:d.period.end_date}},true)]);v={at:Date.now(),users:users||[],rows:rows||[]}}catch(e){v={at:Date.now(),err:String(e&&e.message||e)}}
  SHRS[id]=v;const b=$("#saleshrs");if(b&&ACCP&&ACCP.period.id===id)b.innerHTML=salesHrsHtml(ACCP,perPeople(ACCP),ACCP.period.status==="closed");const t=$("#teampay");if(t&&ACCP&&ACCP.period.id===id)t.innerHTML=teamHtml(ACCP,ACCP.period.status==="closed")}
function salesHrs(d){const v=SHRS[d.period.id];if(!v||v.err)return [];
  return salesMatch(d.movers,v.users).map(({m,email})=>{const R={};v.rows.filter(r=>r.email===email).forEach(r=>{const x=R[r.day]=R[r.day]||{day:r.day,secs:0,act:0,off:0};x.secs+=num(r.secs);x.act+=num(r.active);x.off+=num(r.offline_secs)});
    const days=Object.values(R).sort((a,b)=>a.day.localeCompare(b.day)),sum=k=>days.reduce((a,x)=>a+x[k],0);
    return {m,days,secs:sum("secs"),act:sum("act"),off:sum("off"),hours:r2n((sum("secs")+sum("off"))/3600),rate:num(m.rate)||SALES_RATE}})}
function salesHrsHtml(d,people,closed){const v=SHRS[d.period.id],head=`<h3 style="margin:18px 0 6px">Hours worked, from the Time Tracker</h3>`,h=s=>(s/3600).toFixed(2);
  if(!v)return head+`<p class="sml muted">${MODE==="rest"?"Loading…":"Open the CRM in a browser and sign in to see the tracked hours."}</p>`;if(v.err)return head+`<p class="sml muted">Could not load the tracked hours: ${esc(v.err)}</p>`;
  const L=salesHrs(d);if(!L.length)return head+`<p class="sml muted">No salesperson has tracked time.</p>`;
  return head+`<div class="ac-tw"><table class="ac-t"><thead><tr><th>Salesperson</th><th class="r">Days</th><th class="r">Tracked hours</th><th class="r">Active hours</th><th class="r">Active</th><th class="r">Offline hours</th><th class="r">Total hours</th><th class="r">Rate</th><th class="r">Hours × rate</th><th class="r">In payroll</th><th></th></tr></thead><tbody>${L.map(x=>{const p=people.find(q=>q.id===x.m.id),open=SHOPEN.has(x.m.id);
    return `<tr class="rw" data-act="shrtog" data-id="${x.m.id}"><td><b>${esc(x.m.name)}</b> <span class="sml muted">${open?"▾":"▸"}</span></td><td class="r">${x.days.length}</td><td class="r">${h(x.secs)}</td><td class="r">${h(x.act)}</td><td class="r">${x.secs?Math.round(x.act*100/x.secs):0}%</td><td class="r">${h(x.off)}</td><td class="r"><b>${x.hours.toFixed(2)}</b></td><td class="r">${money(x.rate)}/h</td><td class="r"><b>${money(x.hours*x.rate)}</b></td><td class="r">${p&&p.hours?`${r1(p.hours)} h · ${money(p.labor)}`:"—"}</td><td class="r">${closed||!x.hours||p&&p.hours?"":`<button class="ac-btn s" data-act="shradd" data-id="${x.m.id}">Add to Payroll</button>`}</td></tr>`+
     (open?x.days.map(y=>`<tr class="det"><td>${sdate(y.day)}</td><td></td><td class="r">${h(y.secs)}</td><td class="r">${h(y.act)}</td><td class="r">${y.secs?Math.round(y.act*100/y.secs):0}%</td><td class="r">${h(y.off)}</td><td class="r">${h(y.secs+y.off)}</td><td></td><td class="r">${money((y.secs+y.off)/3600*x.rate)}</td><td colspan="2"></td></tr>`).join(""):"")}).join("")}</tbody></table></div>
   <p class="sml muted" style="margin:8px 0 0">Click a name to see each day. Tracked is when the timer was on, active is when the keyboard or mouse was used. Add to Payroll opens a wage record with these hours, so you can change them before saving.</p>`}
function perTiles(d,people,tab,x){const sum=(A,f)=>A.reduce((a,x)=>a+f(x),0),bon=x=>x.bonus+x.flat+x.other-x.lump;
  if(x)return `<div class="ac-tls">${tileA("Earnings","Wages, tips, bonuses, etc.",money(x.total-x.ded))}${tileA("Crew Bonuses","Total Amount Paid in Bonuses",money(bon(x)),"g")}${tileA("Deductions","Total of all pay deductions",money(x.ded),"r")}${tileA("Payments","Total of all payments",money(x.paid))}${tileA("Balance","Total balance due",money(x.total-x.paid),"o")}</div>`;
  if(tab==="crew"||tab==="sales"){ST.perDept=tab;const L=people.filter(inDept),jobs=new Set(L.flatMap(x=>[...x.jobs].map(qn))).size,bal=money(sum(L,x=>x.total-x.paid)),pay=money(sum(L,x=>x.total)),pd=money(sum(L,x=>x.paid));
    if(tab==="sales")return `<div class="ac-tls f">${tileA("Jobs","Number of jobs with sales commission",new Set(L.flatMap(x=>x.lines.filter(l=>l.kind==="sales_commission"&&l.job_number).map(l=>qn(l.job_number)))).size||"--")}${tileA("Payroll","Total payroll for this period",pay,"g")}${tileA("Payments","Total payments made",pd)}${tileA("Balance Due","Balance due for this period",bal,"o")}</div>`;
    return `<div class="ac-tls">${tileA("Jobs","Number of jobs worked",jobs||"--")}${tileA("Payroll","Total labor, tips, bonuses, commissions, etc.",pay,"g")}${tileA("Crew Bonuses","Total Amount Paid in Bonuses",money(sum(L,bon)),"g")}${tileA("Payments","Total paid out",pd)}${tileA("Balance Due","Amount owed",bal,"o")}</div>`}
  return `<div class="ac-tls">${tileA("Jobs","Total number of jobs in period",d.jobs.length||"--")}${tileA("Revenue","Total earned from jobs in period",money(d.jobs.reduce((a,j)=>a+num(j.bill),0)))}${tileA("Crew Bonuses","Total Amount Paid in Bonuses",money(sum(people,bon)),"g")}${tileA("Labor","Amount paid to crew and foremen",money(sum(people.filter(x=>x.grp!=="sales"),x=>x.total)),"o")}${tileA("Sales","Amount paid out to sales people",money(sum(people.filter(x=>x.grp==="sales"),x=>x.total)),"g")}</div>`}
function stubHtml(x,p){return `<div class="doc card ac-stub" style="margin-bottom:14px;break-inside:avoid;page-break-after:always"><div class="ch"><div><div class="kick">${esc(SET.company.name||"Wage sheet")}</div><h2 style="margin:2px 0">${esc(x.name)}</h2><span class="mut sml">${roleName(x.grp)}${x.role&&roleName(x.grp)!==x.role?" · "+esc(x.role):""}</span></div><span class="sp"></span><div style="text-align:right"><div><b>Wage sheet</b></div><div class="sml">${esc(p.label||"")} · ${sdate(p.start_date)} – ${sdate(p.end_date)}</div><div class="sml">Payday ${sdate(p.payday)}</div></div></div>
     <table class="tight"><thead><tr><th>Date</th><th>Job #</th><th>Customer</th><th>Type</th><th>Description</th><th class="r">Hours</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${[...x.lines].sort((a,b)=>String(a.work_date||"").localeCompare(String(b.work_date||""))||String(a.job_number||"").localeCompare(String(b.job_number||""))).map(l=>`<tr><td>${sdate(l.work_date)}</td><td>${esc(l.job_number||"")}</td><td class="clip">${esc(l.customer_name||"")}</td><td>${esc(wkind(l.kind))}</td><td class="sml">${esc(l.description||"")}</td><td class="r">${l.hours!=null?num(l.hours).toFixed(2):""}</td><td class="r">${l.rate!=null?num(l.rate):""}</td><td class="r">${money(l.amount)}</td></tr>`).join("")}</tbody></table>
     <div class="cols" style="margin-top:10px"><div>${[["Jobs",x.jobs.size],["Labor hours",hr2(x.hours)],["Travel hours",hr2(x.travel)],["Total hours",hr2(x.hours+x.travel)]].map(r=>`<div class="line"><span>${r[0]}</span><span>${r[1]}</span></div>`).join("")}</div>
      <div>${[["Hourly Earnings",x.labor],["Commission",x.comm+x.sales],["Tips",x.tips],["Crew Bonuses",x.bonus+x.flat+x.other-x.lump],["Lump Sum Payments",x.lump],["Deductions",x.ded]].filter(r=>num(r[1])).map(r=>`<div class="line"><span>${r[0]}</span><span>${money(r[1])}</span></div>`).join("")}
       <div class="line"><span><b>Total Due</b></span><span><b>${money(x.total)}</b></span></div>${x.pays.map(q=>`<div class="line"><span>Payment ${sdate(q.paid_on)}${q.method?" · "+esc(q.method):""}</span><span>${money(-num(q.amount))}</span></div>`).join("")||`<div class="line"><span>Paid</span><span>${money(0)}</span></div>`}<div class="line"><span><b>Balance</b></span><span><b>${money(x.total-x.paid)}</b></span></div></div></div></div>`}
/* a salesperson's own percentages (Settings, User Management, Commission) worked out job by job: local, intrastate and interstate each have their own */
const savedComm=(r,d)=>{const U=SET["smx:user-management"],n=String(r.rep||"").trim().toLowerCase(),u=U&&typeof U==="object"?Object.values(U).find(x=>x&&!x.movedTo&&x.commission&&String(x.displayName||"").trim().toLowerCase()===n):null;if(!u)return null;
  const T={};let no=0;d.jobs.forEach(j=>{if(String(j.sales_rep||"(Unassigned)")!==r.rep)return;const k=String(j.move_type||"Local").toLowerCase(),pc=num(u.commission[k]);if(!pc){no++;return}const t=T[k]=T[k]||{pc,rev:0,n:0};t.rev+=num(j.bill);t.n++});
  const L=Object.entries(T);if(!L.length)return null;return {amt:r2n(L.reduce((a,x)=>a+r2n(x[1].rev*x[1].pc/100),0)),how:L.map(([k,t])=>`${t.pc}% of ${money(t.rev)} on ${t.n} ${k} job${t.n===1?"":"s"}`).join(", ")+(no?`, ${no} with no saved %`:"")}};
const commIn=(r,d)=>d.lines.some(l=>l.kind==="sales_commission"&&String(l.description||"").endsWith("("+r.rep+")"));
/* Jobs sold under a shared name ("Eugene & Emmanuel"): each person gets their own part. A job counts half for each until somebody picks who sold it (setting sales_who, job id: pay record id).
   $4 a job and the saved percentages are paid on every job; a shared job pays each of them half of both. */
const SALES_JOB=4;let TMOPEN="";
function salesTeam(r,d){const n=String(r.rep||"").split(/&| and /i).map(x=>nmKey(x.trim().split(" ")[0])).filter(Boolean);if(n.length<2)return null;
  const M=d.movers.filter(m=>m.kind==="sales"&&!/&| and /i.test(m.name)),T=n.map(k=>M.filter(m=>nmKey(String(m.name).split(" ")[0])===k));return T.every(x=>x.length===1)?T.map(x=>x[0]):null}
const teamUser=r=>{const U=SET["smx:user-management"],n=String(r.rep||"").trim().toLowerCase();return U&&typeof U==="object"?Object.values(U).find(x=>x&&!x.movedTo&&x.commission&&String(x.displayName||"").trim().toLowerCase()===n):null};
function teamPay(r,d,pc){const T=salesTeam(r,d);if(!T)return null;const W=SET.sales_who||{},u=teamUser(r),P=T.map(m=>({m,own:0,half:0,rev:0,comm:0}));
  const J=d.jobs.filter(j=>String(j.sales_rep||"")===r.rep).map(j=>{const who=P.find(x=>x.m.id===W[j.id]),pct=pc||num(u&&u.commission[String(j.move_type||"Local").toLowerCase()]);
    (who?[who]:P).forEach(x=>{const f=who?1:1/P.length;if(who)x.own++;else x.half++;x.rev+=num(j.bill)*f;x.comm+=num(j.bill)*f*pct/100});return {j,who:who?who.m.id:"",pct}});
  P.forEach(x=>{x.comm=r2n(x.comm);x.per=r2n((x.own+x.half/P.length)*SALES_JOB);const n=[x.own?x.own+" own":"",x.half?x.half+" shared":""].filter(Boolean).join(" and ")+(x.own+x.half===1?" job":" jobs");
    const R=[...new Set(J.filter(q=>q.pct&&(!q.who||q.who===x.m.id)).map(q=>q.pct))];
    x.lines=[["sales_commission",x.comm,`${R.join("% / ")}% of ${money(x.rev)}, ${n} (${r.rep})`],["sales_per_job",x.per,`${n} x $${SALES_JOB}${x.half?", shared jobs split":""} (${r.rep})`]].filter(l=>l[1]>0)});
  return {P,J,pct:J.some(q=>q.pct)}}
function teamHtml(d,closed){return d.sales.map((r,i)=>{const t=teamPay(r,d,0);if(!t||!t.J.length)return "";const o=TMOPEN===r.rep,H=salesHrs(d);
  return `<h3 style="margin:18px 0 6px">${esc(r.rep)}: pay for each person</h3><div class="ac-tw"><table class="ac-t"><thead><tr><th>Salesperson</th><th class="r">Own jobs</th><th class="r">Shared jobs</th><th class="r">Revenue, their part</th><th class="r">Commission</th><th class="r">$${SALES_JOB} a job</th><th class="r">Hours × rate</th><th class="r">Total</th></tr></thead><tbody>${t.P.map(x=>{const h=H.find(q=>q.m.id===x.m.id),hp=h?r2n(h.hours*h.rate):0;return `<tr><td><b>${esc(x.m.name)}</b></td><td class="r">${x.own}</td><td class="r">${x.half}</td><td class="r">${money(x.rev)}</td><td class="r">${money(x.comm)}</td><td class="r">${money(x.per)}</td><td class="r">${h?money(hp):"—"}</td><td class="r"><b>${money(x.comm+x.per+hp)}</b></td></tr>`}).join("")}</tbody></table></div>
   <div style="display:flex;gap:8px;align-items:center;margin:8px 0 0"><button class="ac-btn s" data-act="tmjobs" data-i="${i}">${o?"Hide the jobs":"Who sold which job"}</button>${closed?"":`<button class="ac-btn s" data-act="tmadd" data-i="${i}">Add Commission and Job Pay</button>`}</div>
   <p class="sml muted" style="margin:8px 0 0">A job counts half for each person until you pick who sold it. Hours are added in the table above.${t.J.some(q=>!q.pct)?" Some jobs have no saved commission %.":""}</p>
   ${o?`<div class="ac-tw" style="margin-top:8px"><table class="ac-t"><thead><tr><th>Job #</th><th>Customer Name</th><th>Service Date</th><th class="r">Billed</th><th class="r">Commission</th><th>Sold by</th></tr></thead><tbody>${t.J.map(q=>`<tr><td>${esc(q.j.job_number)}</td><td class="w">${esc(q.j.customer_name||"")}</td><td>${sdate(q.j.service_date)}</td><td class="r">${money(q.j.bill)}</td><td class="r">${money(num(q.j.bill)*q.pct/100)}</td><td><select data-chg="tmwho" data-id="${esc(q.j.id)}" aria-label="Who sold job ${esc(q.j.job_number)}" style="margin:0" ${closed?"disabled":""}><option value="">Shared</option>${t.P.map(x=>`<option value="${x.m.id}" ${q.who===x.m.id?"selected":""}>${esc(x.m.name)}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table></div>`:""}`}).join("")}
function renderAccPer(){const d=ACCP,p=d.period,tab=PER_TABS.some(t=>t[0]===ST.perTab)?ST.perTab:"depts",closed=p.status==="closed",people=perPeople(d),crew=people.filter(x=>x.grp!=="sales"),who=ST.perWho?people.find(x=>x.id===ST.perWho):null;
  const rev=d.jobs.reduce((a,j)=>a+num(j.bill),0),pay=d.lines.reduce((a,l)=>a+num(l.amount),0),crewPay=crew.reduce((a,x)=>a+x.total,0),paid=d.payments.reduce((a,x)=>a+num(x.amount),0),ood=d.jobs.filter(j=>j.wages_ood).length;
  let body="";
  if(who)body=perWhoPage(who,p,closed);
  else if(tab==="depts")body=perDeptTab(people);
  else if(tab==="open")body=perOpenTab(d);
  else if(tab==="events")body=`<div id="perevts">${evtsHtml(d)}</div>`;
  else if(tab==="crew")body=perPayTab(people,d,closed,"crew");
  else if(tab==="jobs")body=perJobsTab(d,closed);
  else if(tab==="sales")body=perPayTab(people,d,closed,"sales")+`<div id="saleshrs">${salesHrsHtml(d,people,closed)}</div><div id="teampay">${teamHtml(d,closed)}</div>`+`<h3 style="margin:18px 0 6px">Jobs by salesperson</h3><div class="ac-tw"><table class="ac-t"><thead><tr><th>Salesperson</th><th class="r">Jobs</th><th class="r">Revenue</th><th class="r">Collected</th><th class="r">Crew pay</th><th class="r">Commission %</th><th></th></tr></thead><tbody>${d.sales.map((r,i)=>`<tr><td>${esc(r.rep)}</td><td class="r">${r.jobs}</td><td class="r">${money(r.revenue)}</td><td class="r">${money(r.collected)}</td><td class="r">${money(r.crew_pay)}</td><td class="r"><input type="number" step="any" id="sc_${i}" style="width:80px;margin:0" placeholder="%" aria-label="Commission % for ${esc(r.rep)}">${(q=>q?`<div class="mut sml" title="${esc(q.how)}">Saved: ${money(q.amt)}</div>`:"")(savedComm(r,d))}${commIn(r,d)?'<div class="sml"><b>Already added</b></div>':""}</td><td>${closed?"":`<button class="ac-btn s" data-act="${salesTeam(r,d)?"tmadd":"salescomm"}" data-i="${i}">Add Commission</button>`}</td></tr>`).join("")||'<tr><td colspan="7" class="ac-empty">No jobs in these dates.</td></tr>'}</tbody></table></div><p class="mut sml">Leave the % empty to use the percentages saved for that person (Settings, User Management, Commission).</p>`;
  else if(tab==="trucks"){body=`<div class="ac-tw"><table class="ac-t"><thead><tr><th>Truck</th><th class="r">Jobs</th><th class="r">Labor hours</th><th class="r">Cuft</th><th class="r">Weight (lbs)</th><th class="r">Revenue</th><th class="r">Crew pay</th><th class="r">Labor</th></tr></thead><tbody>${d.trucks.map(t=>`<tr><td><b>${esc(t.truck)}</b></td><td class="r">${t.jobs}</td><td class="r">${r1(num(t.hours))}</td><td class="r">${num(t.volume).toLocaleString()}</td><td class="r">${num(t.weight)?num(t.weight).toLocaleString():"—"}</td><td class="r">${money(t.revenue)}</td><td class="r">${money(t.crew_pay)}</td>${lpctTd(t.crew_pay,t.revenue)}</tr>`).join("")||'<tr><td colspan="8" class="mut">No jobs in these dates.</td></tr>'}</tbody></table></div><p class="mut sml">Trucks come from Dispatch, or from Smart Moving for older jobs. A job with two trucks counts on both.</p>`}
  else if(tab==="stubs"){const who1=ST.stubFor||"",grp=ST.perGrp||"";const list=people.filter(x=>(!who1||x.id===who1)&&(!grp||x.grp===grp));
    body=`<div class="filters noprint"><span class="mut sml">Wage sheets for</span>${[["","Everyone"],...ROLES.map(r=>[r[0],r[1]])].map(o=>`<button class="btn sm ${!who1&&grp===o[0]?"pri":""}" data-act="pergrp" data-g="${o[0]}">${o[1]}</button>`).join("")}<select data-chg="perstubsel" aria-label="Wage sheet for"><option value="">Pick a person</option>${people.map(x=>`<option value="${x.id}" ${x.id===who1?"selected":""}>${esc(x.name)} · ${roleName(x.grp)}</option>`).join("")}</select><button class="btn sm pri" data-act="perprint">${ic("doc")}Print ${list.length} wage sheet${list.length===1?"":"s"}</button></div>
    ${list.map(x=>stubHtml(x,p)).join("")||'<p class="mut">No wages for this group in this pay period yet.</p>'}`}
  else if(tab==="payments"){body=`<div class="filters"><button class="btn pri sm" data-act="perpay">Record a payment</button></div><div class="ac-tw"><table class="ac-t"><thead><tr><th>Paid on</th><th>Name</th><th>Method</th><th>Note</th><th class="r">Amount</th><th></th></tr></thead><tbody>${d.payments.map(x=>`<tr><td>${sdate(x.paid_on)}</td><td>${esc(x.name)}</td><td>${esc(x.method||"")}</td><td class="sml">${esc(x.note||"")}</td><td class="r">${money(x.amount)}</td><td><button class="btn sm bad" data-act="perpaydel" data-id="${x.id}">Remove</button></td></tr>`).join("")||'<tr><td colspan="6" class="mut">No payments to the crew recorded for this pay period.</td></tr>'}</tbody></table></div>`}
  else if(tab==="lines"){body=`<div class="ac-tw"><table class="ac-t"><thead><tr><th>Name</th><th>Date</th><th>Type</th><th>Job #</th><th>Customer</th><th>Description</th><th class="r">Hours</th><th class="r">Rate</th><th class="r">Amount</th><th></th></tr></thead><tbody>${[...d.lines].sort((a,b)=>String(a.name).localeCompare(b.name)||String(a.work_date||"").localeCompare(String(b.work_date||""))).map(w=>`<tr><td class="clip"><b>${esc(w.name)}</b></td><td>${sdate(w.work_date)}</td>${wageRow(w,true).replace(/^<tr>/,"").replace(/<\/tr>$/,"")}</tr>`).join("")||'<tr><td colspan="10" class="mut">No wages yet.</td></tr>'}</tbody></table></div>`}
  const CK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.500 4.500L19 7.500"/></svg>',CV='<svg class="ac-cv2" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  /* like Smart Moving, a period with a job still under Open Jobs cannot be closed */
  const nOpen=d.jobs.filter(j=>j.stage!=="closed").length,stop=!closed&&p.period_type!=="sales_month"&&nOpen>0;
  const more=`<details class="ac-mn"><summary class="ac-btn" aria-label="More pay period actions">⋮</summary><div>${closed?"":`<button data-act="wageadd" data-date="${p.start_date}">Add Wage Record</button>`}${closed||p.period_type==="sales_month"?"":`<button data-act="perpull">Include crew from Dispatch</button>`}<button data-act="percsv">Export</button><button data-act="peredit">Edit Period</button></div></details>`;
  const right=who?`<button class="ac-btn" data-act="perwhoprint">Print Pay Details</button>${closed?"":`<button class="ac-btn p" data-act="wageadd" data-mover="${who.id}" data-wt="extra" data-date="${BOOT.today<p.end_date?BOOT.today:p.end_date}">Apply Misc Payment / Deduction</button>`}<details class="ac-mn"><summary class="ac-btn" aria-label="More">⋮</summary><div><button data-act="perpay" data-id="${who.id}">Record Payment</button><button data-act="perstub" data-id="${who.id}">Wage Sheet</button></div></details>`
    :`<button class="ac-btn ck ${closed?"re":""}" data-act="perstatus" data-s="${closed?"open":"closed"}" ${stop?`disabled title="${nOpen} job${nOpen===1?" is":"s are"} still under Open Jobs. Close ${nOpen===1?"it":"them"} first."`:""}>${CK}${closed?"Re-Open Payroll Period":"Close Payroll Period"}</button>${more}`;
  const dep=tab==="sales"?"Sales":tab==="crew"&&ST.perRole?roleName(ST.perRole):"",cr=[[esc(p.label||sdate(p.start_date)),"depts"]].concat(dep||who?[[dep||roleName(who.grp),dep?tab:who.grp==="sales"?"sales":"crew"]]:[]).concat(who?[[esc(who.name),""]]:[]);
  const title=`<button class="ac-bk" data-act="perback" aria-label="Back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button><a class="ac-c0" data-act="accback">Payroll</a>`+cr.map((c,i)=>CV+(i===cr.length-1?`<span class="ac-cr">${c[0]}</span>`:`<a class="ac-cr" data-act="percrumb" data-t="${c[1]}">${c[0]}</a>`)).join("");
  $("#view").innerHTML=shell(title,"",right,
   perTiles(d,people,tab,who)+(who?"":`<p class="ac-psub">${p.period_type==="sales_month"?"Sales":"Crew"} · ${closed?"Closed":"Open"} · ${sdate(p.start_date)} – ${sdate(p.end_date)} · Payday <b>${p.payday?sdate(p.payday):"--"}</b> · Paid <b>${money(paid)}</b> · Unpaid <b class="${pay-paid>0.005?"ac-red":""}">${money(pay-paid)}</b> · Labor <b>${lpct(crewPay,rev)??0}%</b> of revenue</p>`)+
   (closed?`<div class="ac-warnbox">This payroll period is closed. Click Re-Open Payroll Period to change its wages.</div>`:ood&&!who?`<div class="ac-warnbox">${ood} job${ood===1?" has":"s have"} out-of-date crew wages in this period. Open the Jobs tab and recalculate them before you pay the crew.</div>`:"")+
   (who?"":`<div class="ac-tabs">${PER_TABS.map(t=>`<button class="${t[0]===tab?"on":""}" data-act="pertab" data-t="${t[0]}">${t[1]}</button>`).join("")}</div>`)+`<div class="ac-pad">${body}</div>`);if(tab==="sales"&&!who)loadSalesHrs(d);if(tab==="events"&&!who)loadEvts(d)}
function payModal(id,amt){const M=ACCP.movers,owed=Object.fromEntries(perPeople(ACCP).map(x=>[x.id,r2n(Math.max(0,x.total-x.paid))]));modal(`<h2>Record a payment to the crew</h2><div class="grid"><label class="w2">Person<select id="mp_mover">${id?"":'<option value="">Choose a person</option>'}${M.map(m=>`<option value="${m.id}" ${m.id===id?"selected":""}>${esc(m.name)}</option>`).join("")}</select></label>${fld("Amount $","mp_amount",amt||"","number")}${fld("Paid on","mp_date",BOOT.today,"date")}<label>Method<select id="mp_method">${PAY_METHODS.map(m=>`<option>${m}</option>`).join("")}</select></label>${fld("Check # or note","mp_note","","text","w2")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="perpaysave">Record payment</button></div>`);
  const s=$("#mp_mover"),a=$("#mp_amount");s.addEventListener("change",()=>{a.value=owed[s.value]||""});if(id&&!a.value)a.value=owed[id]||""}
/* Smart Moving does not stop at an unsigned contract, so neither do we: the office is told. A job from Smart Moving has its contract there */
const noContract=()=>{const p=typeof P!=="undefined"&&P,o=p&&p.opp;return !!(o&&ACCJ&&o.id===ACCJ.job.id&&!o.imported&&Array.isArray(p.signatures)&&!p.signatures.some(g=>!g.voided&&/contract$/.test(g.doc_id||"")))};
Object.assign(ACT,{
 accsec:el=>{const s=accState();s.sec=el.dataset.s;if(el.dataset.t){const t0=s.tab;s.tab=el.dataset.t;s.off=0;if(s.auto&&s.tab!=="closed"){s.from=s.to="";s.auto=0}else if(s.tab==="closed"&&t0!=="closed"&&!s.from&&!s.to&&!s.q)s.auto=1}ACC_SEL.clear();ST.accView="";go("accounting")},
 accpage:el=>{const s=accState();ACC_SEL.clear();s.off=Math.max(0,s.off+ +el.dataset.d);route()},
 accbpage:el=>{const s=accState();s.boff=Math.max(0,s.boff+ +el.dataset.d);route()},
 accppage:el=>{const s=accState();s.poff=Math.max(0,s.poff+ +el.dataset.d);route()},
 acsec:el=>{const O=ST.acSec=ST.acSec||{"Job Time":1},k=el.dataset.k;O[k]=O[k]?0:1;el.closest(".card").classList.toggle("ac-shut",!!O[k]);el.setAttribute("aria-expanded",!O[k])},
 accclr:()=>{const s=accState();s.from=s.to="";ST.accRg=false;s.off=0;route()},
 /* like Smart Moving: a job opens on the Accounting tab of the job itself */
 accjob:el=>{if(typeof openOpp==="function")return openOpp(el.dataset.id,"accounting");ST.accJob=el.dataset.id;ST.accJobTab=ST.accJobTab||"info";ST.accView="job";go("accjob")},
 accjobq:async el=>{try{const d=await acct("jobs",{tab:"all",q:el.dataset.q,limit:1});if(d.rows[0])ACT.accjob({dataset:{id:d.rows[0].id}});else toast("That job is not in Accounting",true)}catch(e){fail(e)}},
 accper:el=>{const id=el.dataset.id,p=(ACC_PERIODS||[]).find(x=>x.id===id),sale=p&&p.period_type==="sales_month";if(ST.accPer!==id){PSEL.clear();POPEN.clear()}ST.accPer=id;ST.perRole="";ST.perWho="";ST.perQ="";ST.perTab=sale?"sales":"depts";go("accper")},
 ajinvback:()=>renderAccJob(),
 accback:()=>{ST.accView="";go("accounting")},
 ajtab:el=>{ST.accJobTab=el.dataset.t;renderAccJob()},
 ajfinal:el=>finalModal(!!(el&&el.dataset.nowage)),
 ajfinalsave:async el=>{const g=id=>{const e=$("#"+id);const v=e?e.value.trim():"";return v===""?null:num(v)};
   const lines=readLines();if(lines.length&&$("#fz_total").value.trim()==="")$("#fz_total").value=r2n(lines.reduce((x,l)=>x+l.amount,0));
   const T=fzTimes();if(!T)return;
   if(g("fz_trucks")==null||g("fz_crew")==null||g("fz_trucks")<0||g("fz_crew")<1)return toast("Enter the number of trucks and crew",true);
   if(FZ.gt&&(g("fz_gross")==null||g("fz_tare")==null))return toast("Enter the tare and the gross weight, or switch to Invoiced Weight",true);
   if(FZ.gt&&g("fz_gross")<g("fz_tare"))return toast("The gross weight must be more than the tare weight",true);
   const net=FZ.gt?r2n(g("fz_gross")-g("fz_tare")):g("fz_net"),hr=lines.filter(l=>crmFinal.isHourName(l.name)&&l.qty!=null),mn=hr.find(l=>/labor/i.test(l.name))||hr[0];
   if(mn&&FZ.hourly){mn.trucks=g("fz_trucks");mn.crew=g("fz_crew")}
   if(T.labor_hours==null){const h=crmFinal.estHours(ACCJ);if(h){T.from_est=T.gross_labor_hours=r4n(h);T.labor_hours=r4n(Math.max(0,h-num(T.deduct_hours)));T.drive_hours=null;T.billable_hours=FZ.hourly&&hr.length?r2n(hr.reduce((x,l)=>x+num(l.qty),0)):r2n(h)}}
   const X=(ACCJ.opp||{}).extra||{};
   const final={...T,lines,final_total:g("fz_total"),tips:g("fz_tips"),materials:g("fz_mat"),deductions:null,crew:g("fz_crew"),trucks:g("fz_trucks"),dispatch_count:$("#fz_dc").value,volume:g("fz_vol"),
     gross:FZ.gt?g("fz_gross"):null,tare:FZ.gt?g("fz_tare"):null,net,co_seen:(X.crew_changes||[]).map(c=>c&&c.at).filter(Boolean),val_seen:!!X.valuation_choice};
   if(final.final_total==null)return toast("Enter the final total under Charges",true);
   const wages=el&&el.dataset&&el.dataset.nowage?false:!!($("#fz_wages")&&$("#fz_wages").checked);
   if(FZ.busy)return;FZ.busy=true;
   try{ACCJ=await acct("job_finalize",{id:ST.accJob,final,wages});closeModal();ACC_COUNTS=null;renderAccJob();toast(wages?"Job finalized":"Job finalized without wages")}catch(e){FZ.busy=false;fail(e)}},
 ajtimes:()=>timesModal(),
 ajdedadd:()=>{timesModal();ACT.fzdedadd()},
 ajest:()=>estModal(),
 ajtips:()=>tipsModal(),
 ajtipssave:async el=>{const v=$("#ch_tips").value.trim(),n=num(v);if(v===""||n<0)return toast("Type the tips",true);if(n<num(el.dataset.min)-0.005)return toast("The customer already paid "+money(el.dataset.min)+" in tips",true);
   el.disabled=true;try{ACCJ=await acct("job_charges",{id:ST.accJob,tips:r2n(n)});closeModal();renderAccJob();toast("Tips saved")}catch(e){el.disabled=false;fail(e)}},
 ajwagerm:async el=>{const id=el.dataset.id,s=!!el.dataset.s,AP=!!(ACCJ&&ACCJ.payx),L=((ACCJ&&ACCJ.wages)||[]).filter(w=>w.mover_id===id&&isSalesW(w)===s),who=(L[0]||(s?((ACCJ||{}).payx||{}).sales||[]:(ACCJ||{}).crew||[]).find(c=>c.mover_id===id)||{}).name;
   if(!L.length&&!AP||!confirm(`Remove ${who} from this job's payroll?${L.length?` ${L.length===1?"1 wage":L.length+" wages"}, ${money(L.reduce((a,w)=>a+num(w.amount),0))} in all.`:""}`))return;
   let ok=0;try{for(const w of L){await acct("wage_del",{id:w.id});ok++}if(AP){await acct("wage_crew",{id:ST.accJob,op:s?"sales_out":"out",mover_id:id});ok++}toast("Removed")}catch(e){fail(e)}if(ok)await accRefresh()},
 ajntab:el=>{const t=ST.ajNote=el.dataset.t,c=el.closest(".card");$$(".ac-ntab button",c).forEach(b=>b.classList.toggle("on",b.dataset.t===t));$$("[data-np]",c).forEach(p=>p.hidden=p.dataset.np!==t)},
 ajtimessave:async el=>{const T=fzTimes();if(!T)return;el.disabled=true;try{ACCJ=await acct("job_times",{id:ST.accJob,times:T});closeModal();renderAccJob();toast("Times saved")}catch(e){el.disabled=false;fail(e)}},
 fzmode:()=>fzToggle(),
 fzuse:()=>{$("#fz_total").value=r2n(readLines().reduce((x,l)=>x+l.amount,0));fzCalc()},
 fzwt:()=>{const a=$("#fz_gross").value,b=$("#fz_tare").value;if(FZ.gt&&a!==""&&b!==""&&num(a)>=num(b))$("#fz_net").value=r2n(num(a)-num(b));FZ.gt=!FZ.gt;$("#fz_w1").hidden=FZ.gt;$("#fz_w2").hidden=!FZ.gt},
 fzdedadd:()=>crmFinal.dedDialog(parseH,v=>{FZ.ded.push({hours:r4n(v.hours),reason:v.reason});FZ.showDed=true;fzDed();fzCalc()}),
 fzdedview:()=>{FZ.showDed=!FZ.showDed;fzDed()},
 fzdeldel:el=>{FZ.ded.splice(+el.dataset.i,1);FZ.showDed=true;fzDed();fzCalc()},
 fzmenu:()=>{const m=$("#fz_menu");m.hidden=!m.hidden},
 /* Reset puts the job back to Pending Finalize. Nothing is removed: the numbers are the starting point of the next Finalize */
 ajstage:el=>{if(el.dataset.s!=="pending")return;const j=ACCJ.job;
   modal(`<h2>Reset this job?</h2><p>Job ${esc(j.job_number)} goes back to Pending Finalize and has to be finalized again.</p><p>Nothing is deleted: the last final charges and the crew and sales wages stay until you finalize again. All payments (${money(j.paid)}) and signed documents stay too.</p>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ajresetgo">Reset Job</button></div>`)},
 ajresetgo:async el=>{el.disabled=true;try{ACCJ=await acct("job_stage",{id:ST.accJob,stage:"pending"});closeModal();ACC_COUNTS=null;renderAccJob();toast("Job reset. It is under Pending Finalize again.")}catch(e){el.disabled=false;fail(e)}},
 ajpay:async()=>{let amt=num($("#ap_amount").value);if(!amt)return toast("Enter an amount",true);if($("#ap_kind").value==="refund")amt=-Math.abs(amt);
   try{await api("payment_add",{opp_id:ST.accJob,amount:amt,kind:$("#ap_kind").value,method:$("#ap_method").value,paid_at:$("#ap_date").value,note:$("#ap_note").value});closeModal();await accRefresh();toast("Payment recorded")}catch(e){fail(e)}},
 ajgen:async el=>{if(el.dataset.r&&window.accPay)return window.accPay.recalc(ST.accJob,(ACCJ&&ACCJ.wages)||[],el.dataset.id||"",()=>accRefresh());try{const r=el.dataset.r||!(typeof SET!=="undefined"&&SET.payrules)?await acct("wage_gen",{id:ST.accJob,replace:!!el.dataset.r}):{added:await calcJob(ST.accJob,"")};await accRefresh();toast(r.added?r.added+" wage lines added":"Nothing to add: everyone on the crew already has wages, or no crew is assigned in Dispatch")}catch(e){fail(e)}},
 ajtruck:async()=>{const t={};$$("tr[data-truck]").forEach(tr=>{const o={};$$("input",tr).forEach(i=>{if(i.value!=="")o[i.name]=i.type==="number"?num(i.value):i.value});t[tr.dataset.truck]=o});
   try{ACCJ=await acct("job_save",{id:ST.accJob,truck:t});renderAccJob();toast("Truck summary saved")}catch(e){fail(e)}},
 ajweights:async()=>{const g=id=>{const v=$("#"+id).value.trim();return v===""?null:v};const w={gross:g("aw_gross")&&num(g("aw_gross")),tare:g("aw_tare")&&num(g("aw_tare")),net:g("aw_net")&&num(g("aw_net")),ticket:g("aw_ticket"),scale:g("aw_scale")};
   if(w.net==null&&w.gross!=null&&w.tare!=null)w.net=w.gross-w.tare;try{ACCJ=await acct("job_save",{id:ST.accJob,weights:w});ST.ajWe=false;renderAccJob();toast("Weights saved")}catch(e){fail(e)}},
 ajaddnote:async el=>{const t=$("#aj_newnote"),b=t&&t.value.trim();if(!b)return toast("Type the note first",true);el.disabled=true;
   try{const r=await api("activity_add",{opp_id:ACCJ.job.id,kind:"note",body:b});if(typeof P!=="undefined"&&P&&P.opp&&P.opp.id===ACCJ.job.id&&r&&r.opp&&typeof setBundle==="function")setBundle(r);t.value="";const ra=r&&r.activities;if(ra){CRMN.delete(ACCJ.job.id);CRMN.set(ACCJ.job.id,ra.filter(x=>x.kind==="note"&&x.body).map(x=>({at:x.created_at,by:x.created_by||"",body:x.body,src:"CRM"})));drawNotes(ACCJ.job.id,ACCJ.opp||{})}else accNotes(ACCJ.job.id,ACCJ.opp||{},true);toast("Note added")}catch(e){fail(e)}finally{el.disabled=false}},
 ajcrow:el=>{const O=ST.ajOpen=ST.ajOpen||{},k=el.dataset.k;O[k]=!O[k];el.parentElement.classList.toggle("on",O[k])},
 ajptab:el=>{ST.ajPay=el.dataset.t;renderAccJob()},
 ajwedit:()=>{const f=document.querySelector(".ac-wf");if(f){f.hidden=!f.hidden;ST.ajWe=!f.hidden}},
 ajsmcopy:()=>{if(window.accSmCopy)window.accSmCopy()},
 ajnotes:async()=>{try{ACCJ=await acct("job_save",{id:ST.accJob,notes:$("#aj_notes").value});renderAccJob();toast("Notes saved")}catch(e){fail(e)}},
 wageadd:el=>{const c=wageCtx(),sale=String(el.dataset.wt||"").startsWith("s_");let per="";if(ST.accView==="per"&&ACCP)per=ACCP.period.id;else{const dt=el.dataset.date;const f=(c.periods||[]).find(p=>p.period_type===(sale?"sales_month":"crew_biweekly")&&dt&&p.start_date<=dt&&p.end_date>=dt);per=f?f.id:""}
   let who=el.dataset.mover||"";if(!who&&sale&&ST.accView!=="per"&&ACCJ){const rep=nmKey(String(ACCJ.job.sales_rep||"").split(" ")[0]),m=rep&&(c.movers||[]).filter(x=>x.kind==="sales"&&nmKey(String(x.name).split(" ")[0])===rep);if(m&&m.length===1)who=m[0].id}
   wageModal({job_number:el.dataset.job||"",work_date:el.dataset.date||"",period_id:per,kind:el.dataset.kind||"labor",wt:el.dataset.wt||"",amount:el.dataset.amt||null,description:el.dataset.desc||"",mover_id:who},c)},
 wageedit:el=>{const w=allWages().find(x=>x.id===el.dataset.id);if(w)wageModal({...w,period_id:w.period_id||(ST.accView==="per"&&ACCP?ACCP.period.id:"")},wageCtx())},
 wagesave:async el=>{const g=id=>$("#"+id).value.trim(),t=WT.find(x=>x.id===g("wg_type"))||WT[0];if(!g("wg_mover"))return toast("Choose who the wage is for",true);
   const hourly=["labor","sales_hourly"].includes(t.kind);let amount=g("wg_amount"),desc=g("wg_desc")||t.name,same=el.dataset.ot===t.id,hours=hourly?g("wg_hours"):same?el.dataset.oh:"",rate=hourly?g("wg_rate"):same?el.dataset.or:"";
   if(t.b&&amount===""){if(g("wg_base")===""||g("wg_pct")==="")return toast("Enter the base amount and the percent, or an amount",true);amount=String(r2n(num(g("wg_base"))*num(g("wg_pct"))/100))}
   if(t.b&&g("wg_base")!==""&&g("wg_pct")!==""){const was=desc.match(/@\s*([\d.]+)%|\(([\d.]+)%\)/);if(!was||num(was[1]||was[2])!==num(g("wg_pct"))||/base \$/.test(desc))desc=desc.replace(/\s*\((?:base [^)]*|[\d.]+%)\)$/,"")+` (base $${r2n(g("wg_base")).toFixed(2)} @ ${num(g("wg_pct"))}%)`}
   if(amount===""&&(!hourly||hours===""||rate===""))return toast(hourly?"Enter hours and a rate, or an amount":"Enter an amount",true);
   try{await acct("wage_save",{id:el.dataset.id||null,mover_id:g("wg_mover"),period_id:g("wg_period"),kind:t.kind,job_number:g("wg_job"),work_date:g("wg_date"),hours,rate,amount,description:desc});closeModal();await accRefresh();toast("Wage saved")}catch(e){fail(e)}},
 wagedel:async el=>{if(!confirm("Remove this wage line?"))return;try{await acct("wage_del",{id:el.dataset.id});await accRefresh();toast("Wage removed")}catch(e){fail(e)}},
 pernew:()=>perNew(),
 peredit:()=>perModal(ACCP.period),
 persave:async el=>{const g=id=>$("#"+id).value.trim();if(!g("pp_start")||!g("pp_end")||!g("pp_label"))return toast("Enter the start date, the end date and the name",true);if(g("pp_end")<g("pp_start"))return toast("The end date is before the start date",true);try{const r=await acct("period_save",{id:el.dataset.id||null,label:g("pp_label"),period_type:g("pp_type"),start_date:g("pp_start"),end_date:g("pp_end"),payday:g("pp_pay"),notes:g("pp_notes")});closeModal();ACC_PERIODS=[];ACC_PF=null;ST.accPer=r.id;ST.perTab=el.dataset.id?ST.perTab:g("pp_type")==="sales_month"?"sales":"crew";PSEL.clear();POPEN.clear();toast(el.dataset.id?"Pay period saved":"Pay period created");go("accper")}catch(e){fail(e)}},
 perdel:async el=>{if(!confirm("Delete this pay period?"))return;try{await acct("period_del",{id:el.dataset.id});closeModal();ACC_PERIODS=[];ACC_PF=null;toast("Pay period deleted");ST.accView="";go("accounting")}catch(e){fail(e)}},
 perstatus:async el=>{try{ACCP={...ACCP,...await acct("period_status",{id:ST.accPer,status:el.dataset.s})};ACC_PERIODS=[];ACC_PF=null;renderAccPer();toast(el.dataset.s==="closed"?"Pay period closed":"Pay period reopened")}catch(e){fail(e)}},
 perpull:async()=>{try{const r=await acct("period_pull",{id:ST.accPer});ACCP={...ACCP,...r};renderAccPer();toast(r.added?r.added+" wage lines added from Dispatch":"Every crew member on these jobs already has wages")}catch(e){fail(e)}},
 pertab:el=>{ST.perTab=el.dataset.t;ST.perRole="";ST.perWho="";ST.perQ="";renderAccPer()},
 perpick:(el,e)=>{if(e)e.stopPropagation();PERDEL=el.checked?el.dataset.id:"";const same=PERDEL;$$('[data-act="perpick"]').forEach(i=>i.checked=i.dataset.id===same);const h=$("#perlhead");if(h)h.innerHTML=perListHead()},
 perwho:(el,e)=>{if(e)e.stopPropagation();ST.perWho=el.dataset.id;renderAccPer();window.scrollTo(0,0)},
 perback:()=>{if(ST.perWho)ST.perWho="";else if(ST.perTab==="crew"&&ST.perRole||ST.perTab==="sales"&&ACCP.period.period_type!=="sales_month"){ST.perTab="depts";ST.perRole=""}else return ACT.accback();ST.perQ="";renderAccPer()},
 percrumb:el=>{const w=ST.perWho&&perPeople(ACCP).find(x=>x.id===ST.perWho),t=el.dataset.t;ST.perWho="";ST.perQ="";ST.perTab=t;ST.perRole=t==="crew"?ST.perRole||(w?w.grp:""):"";renderAccPer()},
 perwhoprint:()=>window.print(),
 perevadd:el=>{const r=evtRows(ACCP)[+el.dataset.i];if(!r||!r.m)return;wageModal({kind:"labor",wt:"event",period_id:ACCP.period.id,mover_id:r.m.id,work_date:r.e.day,hours:r2n(num(r.e.duration_min)/60),rate:r.e.rate!=null?num(r.e.rate):"",description:`Crew Event (${r.e.title})`},wageCtx())},
 perdept:el=>{const g=el.dataset.g;ST.perWho="";ST.perQ="";ST.perRole=g==="sales"||g==="crew"?"":g;ST.perTab=g==="sales"?"sales":"crew";PSEL.clear();renderAccPer()},
 ajclose:()=>{const j=ACCJ.job,a=ACCJ.acct||{},bal=num(j.balance);
   modal(`<h2>Close Out Job</h2>${bal>0.005?`<p>This job still has a balance of <b>${money(bal)}</b>. Closing it carries the balance to Account Balances, where you can collect it later.</p>`:`<p>Close job ${esc(j.job_number)}? Its charges and crew wages are locked until you reopen it.</p>`}
    ${noContract()?'<div class="banner warn" style="margin:0 0 10px"><b>Contract not signed.</b> The customer has not signed the contract for this job. You can still close it.</div>':""}
    ${a.closed_at?`<label class="chk"><input type="radio" name="cl_d" value="keep" checked> Keep the original close date (${fdate(String(a.closed_at).slice(0,10))})</label><label class="chk"><input type="radio" name="cl_d" value="new"> Use today's date</label>`:""}
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ajclosego">Close Out Job</button></div>`)},
 ajclosego:async el=>{if(el)el.disabled=true;const r=document.querySelector('input[name="cl_d"]:checked');
   try{ACCJ=await acct("job_stage",{id:ST.accJob,stage:"closed",keep_date:!r||r.value==="keep"});closeModal();ACC_COUNTS=null;renderAccJob();toast(num(ACCJ.job.balance)>0.005?"Job closed. The balance is under Account Balances.":"Job closed")}catch(e){if(el)el.disabled=false;fail(e)}},
 ajreopen:()=>modal(`<h2>Reopen this job?</h2><p>Job ${esc(ACCJ.job.job_number)} goes back to Pending Close. Its charges and wages stay as they are and can be changed again. Close it out again when you are done.</p>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ajreopengo">Reopen Job</button></div>`),
 ajreopengo:async el=>{el.disabled=true;try{ACCJ=await acct("job_stage",{id:ST.accJob,stage:"finalized"});closeModal();ACC_COUNTS=null;renderAccJob();toast("Job reopened")}catch(e){el.disabled=false;fail(e)}},
 ajpaym:()=>{const j=ACCJ.job;modal(`<h2>Add Payment</h2><div class="grid">${fld("Amount $","ap_amount",num(j.balance)>0?r2n(j.balance):"","number","",`data-bal="${Math.max(0,r2n(j.balance))}" data-raw="${r2n(j.balance)}"`)}<label>Type<select id="ap_kind"><option value="payment" selected>Payment</option><option value="deposit">Deposit</option><option value="tip">Tip</option><option value="refund">Refund</option></select></label><label>Method<select id="ap_method"><option>Cash</option><option>Debit card</option><option>Credit card</option><option>Zelle</option><option>Check</option></select></label>${fld("Date","ap_date",BOOT.today,"date")}${fld("Note","ap_note","","text","w2")}</div><p class="mut sml">This records money you already collected. Cards are not charged from here.</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ajpay">Add Payment</button></div>`)},
 accbsort:el=>{const s=accState();s.bsort=el.dataset.k;s.boff=0;route()},
 persel:(el,e)=>{if(e)e.stopPropagation();el.checked?PSEL.add(el.dataset.id):PSEL.delete(el.dataset.id);const b=$("#perhead");if(b&&PHEAD)b.innerHTML=PHEAD()},
 perselall:el=>{perPeople(ACCP).filter(x=>inDept(x)&&owed(x)&&(!ST.perQ||String(x.name).toLowerCase().includes(ST.perQ.toLowerCase()))).forEach(x=>el.checked?PSEL.add(x.id):PSEL.delete(x.id));renderAccPer()},
 perselowed:()=>{perPeople(ACCP).filter(x=>inDept(x)&&owed(x)&&(!ST.perQ||String(x.name).toLowerCase().includes(ST.perQ.toLowerCase()))).forEach(x=>PSEL.add(x.id));renderAccPer()},
 perselclr:()=>{PSEL.clear();renderAccPer()},
 pertog:(el,e)=>{if(e&&e.target&&e.target.closest("button,a,input"))return;const id=el.dataset.id;POPEN.has(id)?POPEN.delete(id):POPEN.add(id);renderAccPer()},
 perpaysel:el=>{const m=el.dataset.m,P=perPeople(ACCP).filter(x=>inDept(x)&&PSEL.has(x.id)&&x.total-x.paid>0.005);if(!P.length)return toast("Select people who are still owed money",true);
   const ood=ACCP.jobs.filter(j=>j.wages_ood).length,tot=P.reduce((a,x)=>a+x.total-x.paid,0);
   modal(`<h2>Pay by ${esc(m)}</h2>${ood?`<div class="banner warn" style="margin-bottom:10px">${ood} job${ood===1?" has":"s have"} out-of-date crew wages in this period. Re-open the payroll period and recalculate those wages to include the latest amounts.</div>`:""}
    <p>Record ${money(tot)} paid to ${P.length} ${P.length===1?"person":"people"} for pay period ${esc(ACCP.period.label||"")}:</p><div class="tw" style="max-height:260px;overflow:auto"><table class="tight"><tbody>${P.map(x=>`<tr><td>${esc(x.name)}</td><td class="r">${money(x.total-x.paid)}</td></tr>`).join("")}</tbody></table></div>
    <div class="grid" style="margin-top:10px">${fld("Paid on","pb_date",BOOT.today,"date")}${fld(m==="Check"?"First check #":"Reference (optional)","pb_ref","","text")}</div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="perpaygo" data-m="${esc(m)}">Pay ${money(tot)}</button></div>`)},
 perpaygo:async el=>{const m=el.dataset.m,P=perPeople(ACCP).filter(x=>inDept(x)&&PSEL.has(x.id)&&x.total-x.paid>0.005),dt=$("#pb_date").value||BOOT.today,ref=$("#pb_ref").value.trim();let ok=0,stop="",why="",chk=m==="Check"&&/^\d+$/.test(ref)?+ref:null;
   el.disabled=true;for(const x of P){try{await acct("mover_pay",{mover_id:x.id,period_id:ST.accPer,amount:r2n(x.total-x.paid),paid_on:dt,method:m,note:chk!=null?"Check #"+(chk++):ref||"Pay period "+(ACCP.period.label||"")});ok++;PSEL.delete(x.id)}catch(e){stop=x.name;why=String(e&&e.message||e);break}}
   closeModal();ACCP={...ACCP,...await acct("period",{id:ST.accPer})};renderAccPer();toast(stop?`${ok} of ${P.length} paid. Stopped at ${stop}: ${why}`:ok+" paid by "+m,!!stop)},
 fzladd:()=>{const tb=$("#fz_lines");tb.insertAdjacentHTML("beforeend",lineRow({name:"",qty:"",rate:"",amount:""},tb.children.length));fzSum()},
 fzldel:el=>{el.closest("tr").remove();fzSum()},
 /* print only; payplus.js replaces it with the Send Invoice panel, which records the sent date */
 /* payplus.js opens Send Invoice in its place */
 /* the job's Accounting page outside the job: open the job's own Accounting tab with its Documents panel, the same one as on the estimate */
 ajdocs:async el=>{const id=el.dataset.id;await openOpp(id,"accounting");if(typeof P!=="undefined"&&P&&P.opp&&P.opp.id===id&&ACT.smxdocopen)ACT.smxdocopen()},
 ajinvoice:()=>{if(typeof window.smInvoiceFinal==="function")window.smInvoiceFinal(ACCJ);else toast("The invoice page did not load. Refresh and try again.",true)},
 accsel:(el,e)=>{if(e)e.stopPropagation();const id=el.dataset.id;el.checked?ACC_SEL.add(id):ACC_SEL.delete(id);$$(`[data-act="accsel"][data-id="${id}"]`).forEach(i=>i.checked=el.checked);const h=$("#acchead");if(h)h.innerHTML=jobsHead(ACC_ROWS)},
 accsort:el=>{const s=accState(),k=el.dataset.k;s.dir=s.srt===k&&s.dir==="asc"?"desc":"asc";s.srt=k;s.off=0;route()},
 accselall:el=>{ACC_ROWS.filter(j=>j.stage!=="upcoming").forEach(j=>el.checked?ACC_SEL.add(j.id):ACC_SEL.delete(j.id));route()},
 accselclr:()=>{ACC_SEL.clear();route()},
 accbulk:async el=>{const st=el.dataset.s,sel=ACC_ROWS.filter((j,i,A)=>ACC_SEL.has(j.id)&&A.findIndex(x=>x.id===j.id)===i) /* jobs of one quote share the bill and the status */,n=x=>x+" job"+(x===1?"":"s");
   /* like Smart Moving: a job is finalized first, then closed */
   const rows=st==="closed"?sel.filter(j=>["finalized","paid"].includes(j.stage)):st==="finalized"?sel.filter(j=>["pending","closed"].includes(j.stage)):sel.filter(j=>j.stage!=="pending"),skip=sel.length-rows.length;
   if(!rows.length)return toast(st==="closed"?"Finalize these jobs first, then close them out":"Nothing to change on these jobs",true);
   const owe=rows.filter(j=>num(j.balance)>0.005),sk=skip?`\n\n${n(skip)} will be skipped${st==="closed"?": not finalized yet, or already closed":""}.`:"";
   const ask=st==="closed"?`Close out ${n(rows.length)}?${owe.length?`\n\n${n(owe.length)} still owe${owe.length===1?"s":""} ${money(owe.reduce((a,j)=>a+num(j.balance),0))}. The balance goes to Account Balances.`:""}`
     :st==="finalized"?`Finalize ${n(rows.length)} with the estimated charges, without calculating wages? Closed jobs are reopened.`:`Reset ${n(rows.length)} to Pending Finalize?\n\nThey have to be finalized again. Nothing is deleted: charges, wages, payments and signed documents stay.`;
   if(!confirm(ask+sk))return;let ok=0,bad=0;
   let why="";for(const r of rows){const id=r.id;try{
     if(st==="finalized"&&r.stage==="pending"){const d=await acct("job",{id}),j=d.job,e=v=>v===""||v==null?null:v,L=startLines(d).filter(l=>l.amount!==""&&l.amount!=null).map(l=>({name:l.name,qty:e(l.qty),rate:e(l.rate),amount:num(l.amount)}));
       await acct("job_finalize",{id,wages:false,final:{lines:L,final_total:r2n(j.bill),trucks:j.trucks_n,crew:j.crew_n}})}
     else await acct("job_stage",{id,stage:st,...(st==="closed"?{keep_date:true}:{})});
     ok++;ACC_SEL.delete(id)}catch(e){bad++;why=why||String(e&&e.message||e)}}
   ACC_COUNTS=null;toast(n(ok)+" updated"+(bad?", "+bad+" failed: "+why:""),!!bad);route()},
 acccollect:(el,e)=>{if(e)e.stopPropagation();const j=ACC_BAL.find(x=>x.id===el.dataset.id);if(j)collectModal(j)},
 accstmtprint:()=>{const w=window.open("","_blank");if(!w)return toast("Allow pop-ups to print",true);w.document.write(`<html><head><title>Statement</title><style>body{font:14px system-ui;padding:30px;max-width:560px}.line{display:flex;justify-content:space-between;border-bottom:1px solid #eee;padding:6px 0}.ch{display:flex;justify-content:space-between}.sp{flex:1}</style></head><body>${$("#stmt").innerHTML}</body></html>`);w.document.close();w.print()},
 acclink:async el=>{const j=ACC_BAL.find(x=>x.id===el.dataset.id);if(!j)return;if(MODE!=="rest")return toast("Card links work when the CRM is opened from its web address",true);
   el.disabled=true;el.textContent="Making the link…";
   try{const d=await restCall("crm_sales",{action:"stripe_charge",p:{id:j.id,amount:r2n(j.balance),kind:"payment",fee_pct:$("#cl_fee").checked?feePct():0}},true);
     $("#cl_msg").value=stmtText(j,d.url);el.textContent="Link added";toast("Card payment link added to the message")}catch(e){el.disabled=false;el.textContent="Add card payment link";fail(e)}},
 acctext:async el=>{const body=$("#cl_msg").value.trim();if(!body)return toast("Type the message first",true);el.disabled=true;
   try{await api("sms_send",{opp_id:el.dataset.id,body});closeModal();toast("Statement texted")}catch(e){el.disabled=false;fail(e)}},
 percsv:()=>{const d=ACCP,p=d.period,people=perPeople(d),nm=String(p.label||"pay-period").replace(/[^\w-]+/g,"_");
   csvDownload("payroll_"+nm+"_summary.csv",[["Name","Group","Role","Jobs","Labor hours","Travel hours","Total hours","Hourly pay","Flat","Commission","Tips","Bonus / reimbursement","Deductions","Other","Gross pay","Paid","Owed"],
     ...people.map(x=>[x.name,roleName(x.grp),x.role||"",x.jobs.size,r1(x.hours),r1(x.travel),r1(x.hours+x.travel),r2n(x.labor),r2n(x.flat),r2n(x.comm+x.sales),r2n(x.tips),r2n(x.bonus),r2n(x.ded),r2n(x.other),r2n(x.total),r2n(x.paid),r2n(x.total-x.paid)])]);
   csvDownload("payroll_"+nm+"_lines.csv",[["Name","Group","Date","Job #","Customer","Type","Description","Hours","Rate","Amount"],
     ...[...d.lines].sort((a,b)=>String(a.name).localeCompare(b.name)||String(a.work_date||"").localeCompare(String(b.work_date||""))).map(l=>[l.name,roleName(roleOf(l.role,l.mkind)),l.work_date||"",l.job_number||"",l.customer_name||"",wkind(l.kind),l.description||"",l.hours??"",l.rate??"",r2n(l.amount)])]);
   toast("Downloaded the summary and every wage line")},
 perpayall:async()=>{const owe=perPeople(ACCP).filter(x=>x.total-x.paid>0.005);if(!owe.length)return toast("Everyone in this pay period is already paid");
   const tot=owe.reduce((a,x)=>a+x.total-x.paid,0);const method=prompt(`Record ${money(tot)} paid to ${owe.length} people on ${fdate(BOOT.today)}?\n\nHow were they paid? (for example Direct deposit, Check, Cash, Zelle)`,"Direct deposit");if(method==null)return;
   let ok=0;for(const x of owe){try{await acct("mover_pay",{mover_id:x.id,period_id:ST.accPer,amount:r2n(x.total-x.paid),paid_on:BOOT.today,method,note:"Pay period "+(ACCP.period.label||"")});ok++}catch(e){fail(e);break}}
   ACCP={...ACCP,...await acct("period",{id:ST.accPer})};renderAccPer();toast(ok+" people marked paid")},
 pergrp:el=>{ST.perGrp=el.dataset.g;ST.stubFor="";renderAccPer()},
 pergen:async el=>{if(el.dataset.r&&window.accPay){const q=(ACCP.jobs.find(x=>x.id===el.dataset.id)||{}).quote_number;return window.accPay.recalc(el.dataset.id,ACCP.lines.filter(l=>qn(l.job_number)===String(q)),"",async()=>{ACCP={...ACCP,...await acct("period",{id:ST.accPer})};renderAccPer()})}try{const n=el.dataset.r?(await acct("wage_gen",{id:el.dataset.id,replace:true})).added||0:await calcJob(el.dataset.id,ST.accPer);ACCP={...ACCP,...await acct("period",{id:ST.accPer})};renderAccPer();toast(n?n+" wage lines added":"Nothing to add: everyone on this job already has wages")}catch(e){fail(e)}},
 prmodal:()=>rulesModal(),
 prsave:async()=>{const g=id=>$("#"+id).value.trim();const v={driver:g("pr_driver")===""?"":num(g("pr_driver")),foreman:g("pr_foreman")===""?"":num(g("pr_foreman")),helper:g("pr_helper")===""?"":num(g("pr_helper")),own:$("#pr_own").checked,min_hours:num(g("pr_min")),travel:$("#pr_travel").value,mat_pct:num(g("pr_mat")),tips:"even"};
   try{await api("setting_save",{key:"payrules",value:v});SET.payrules=v;closeModal();toast("Pay rules saved");reboot(true).catch(()=>{})}catch(e){fail(e)}},
 accpstat:el=>{const s=accState();s.pstat=el.dataset.s;s.poff=0;route()},
 perstub:el=>{ST.perWho="";ST.stubFor=el.dataset.id;ST.perGrp="";ST.perTab="stubs";renderAccPer()},
 perprint:()=>window.print(),
 perpay:el=>payModal(el.dataset.id,el.dataset.amt),
 perpaysave:async()=>{const g=id=>$("#"+id).value.trim();if(!g("mp_mover"))return toast("Choose a person",true);if(!num(g("mp_amount")))return toast("Enter an amount",true);
   try{await acct("mover_pay",{mover_id:g("mp_mover"),period_id:ST.accPer,amount:num(g("mp_amount")),paid_on:g("mp_date"),method:g("mp_method"),note:g("mp_note")});closeModal();route();toast("Payment recorded")}catch(e){fail(e)}},
 perpaydel:async el=>{if(!confirm("Remove this payment?"))return;try{await acct("mover_pay_del",{id:el.dataset.id});route();toast("Payment removed")}catch(e){fail(e)}},
 shrtog:el=>{SHOPEN.has(el.dataset.id)?SHOPEN.delete(el.dataset.id):SHOPEN.add(el.dataset.id);const b=$("#saleshrs");if(b)b.innerHTML=salesHrsHtml(ACCP,perPeople(ACCP),ACCP.period.status==="closed")},
 shradd:el=>{const x=salesHrs(ACCP).find(q=>q.m.id===el.dataset.id);if(!x)return;const f=s=>sdate(s);
   wageModal({kind:"sales_hourly",period_id:ACCP.period.id,mover_id:x.m.id,hours:x.hours,rate:x.rate,description:`Hours from the Time Tracker ${f(x.days[0].day)} – ${f(x.days[x.days.length-1].day)}`},wageCtx())},
 tmjobs:el=>{const k=ACCP.sales[+el.dataset.i].rep;TMOPEN=TMOPEN===k?"":k;$("#teampay").innerHTML=teamHtml(ACCP,ACCP.period.status==="closed")},
 tmadd:async el=>{const d=ACCP,r=d.sales[+el.dataset.i],i=$("#sc_"+el.dataset.i),t=teamPay(r,d,i?num(i.value):0);if(!t||!t.pct)return toast("Enter the commission %, or save this person's percentages in Settings, User Management",true);
   const L=t.P.flatMap(x=>x.lines.map(l=>({m:x.m,kind:l[0],amt:l[1],desc:l[2]}))),has=[...t.P.map(x=>x.m),...d.movers.filter(m=>m.name===r.rep)].filter(m=>d.lines.some(l=>l.mover_id===m.id&&(l.kind==="sales_commission"||l.kind==="sales_per_job")));
   if(!L.length)return toast("Nothing to add",true);
   if(!confirm((has.length?"Commission or job pay for "+has.map(m=>m.name).join(" and ")+" is already in this pay period. Add it again?":"Add to this pay period?")+"\n\n"+L.map(l=>l.m.name+": "+money(l.amt)+(l.kind==="sales_per_job"?" job pay":" commission")).join("\n")))return;
   el.disabled=true;let n=0;try{for(const l of L){await acct("wage_save",{id:null,mover_id:l.m.id,period_id:d.period.id,kind:l.kind,job_number:"",work_date:"",hours:"",rate:l.kind==="sales_per_job"?SALES_JOB:"",amount:String(l.amt),description:l.desc});n++}await accRefresh();toast("Commission and job pay added")}
   catch(e){if(n)await accRefresh().catch(()=>{});fail(n?new Error(n+" of "+L.length+" lines were added, then it stopped: "+(e&&e.message||e)):e)}finally{el.disabled=false}},
 salescomm:el=>{const r=ACCP.sales[+el.dataset.i],pc=num($("#sc_"+el.dataset.i).value),own=pc?null:savedComm(r,ACCP);if(!pc&&!own)return toast("Enter the commission %, or save this person's percentages in Settings, User Management",true);
   if(commIn(r,ACCP)&&!confirm("A commission for "+r.rep+" is already in this pay period. Add another one?"))return;
   const m=ACCP.movers.find(x=>x.kind==="sales"&&String(r.rep).toLowerCase().includes(String(x.name).toLowerCase().split(" ")[0]));
   wageModal({kind:"sales_commission",period_id:ACCP.period.id,amount:own?own.amt:r2n(num(r.revenue)*pc/100),description:own?own.how+" ("+r.rep+")":pc+"% of "+money(r.revenue)+" on "+r.jobs+" jobs ("+r.rep+")",mover_id:m?m.id:""},wageCtx())}
});
Object.assign(CHG,{
 tmwho:async el=>{const id=el.dataset.id,W=Object.assign({},SET.sales_who||{});W[id]=el.value;el.disabled=true;
   try{await api("setting_save",{key:"sales_who",value:W});SET.sales_who=W;toast("Saved")}catch(e){fail(e)}$("#teampay").innerHTML=teamHtml(ACCP,ACCP.period.status==="closed")},
 accq:el=>{const s=accState();ACC_SEL.clear();s.q=el.value.trim();if(s.auto){s.from=s.to="";s.auto=0}s.off=0;route()},
 accd:el=>{const s=accState();ACC_SEL.clear();s[el.dataset.f]=el.value;s.off=0;route()},
 accbq:el=>{const s=accState();s.bq=el.value.trim();s.boff=0;route()},
 accrange:el=>{const s=accState(),v=el.value;s.auto=0;ACC_SEL.clear();ST.accRg=v==="own";if(v!=="own"){[s.from,s.to]=v?v.split("|"):["",""]}s.off=0;route()},
 accbranch:el=>{const s=accState();ACC_SEL.clear();s.br=el.value;s.off=s.boff=0;route()},
 accptstat:el=>{const s=accState();s.pstat=el.value==="open"?"open":el.value;s.poff=0;route()},
 accwages:el=>{const s=accState();ACC_SEL.clear();s.wages=el.value;s.off=0;route()},
 accbal:el=>{const s=accState();ACC_SEL.clear();s.bal=el.value;s.off=0;route()},
 accpyear:el=>{const s=accState();s.pyear=el.value;s.poff=0;route()},
 accptype:el=>{const s=accState();s.ptype=el.value;s.poff=0;route()},
 perq:el=>{ST.perQ=el.value.trim();PSEL.clear();renderAccPer()},
 perstubsel:el=>{ST.stubFor=el.value;renderAccPer()}
});

/* The opportunity's Accounting tab shows the CRM accounting job (Finalize, Close Out Job, Reopen Job, payroll, notes),
   the same page as Accounting > Jobs. What Smart Moving has stays one click away ("Smart Moving copy", read only).
   Set after every script has loaded, so it wins over the older tabs in sales.js and smx.js. */
function hookOppTab(){if(window.__accOppTab)return;window.__accOppTab=1;const smx=window.tabAccounting;let smFor=null;
  window.accSmCopy=typeof smx==="function"?()=>{smFor=P.opp.id;smx();const b=$("#obody");
    if(!b||!b.querySelector(".smx2")){smFor=null;window.tabAccounting();return toast("Smart Moving has no accounting copy for this job",true)}
    b.insertAdjacentHTML("afterbegin",`<div class="ac-warnbox" style="margin:0 0 12px;display:flex;gap:10px;align-items:center;background:#e8f0fa;border-color:#b9d0ee;color:#1d4f8f"><span>Smart Moving copy, read only. Finalize, close and reopen the job on the CRM accounting page.</span><span style="flex:1"></span><button class="ac-btn s" data-act="ajcrm">Back to CRM accounting</button></div>`)}:null;
  window.tabAccounting=function(){if(!P||!P.opp)return;if(smFor===P.opp.id&&window.accSmCopy)return window.accSmCopy();smFor=null;
    const b=$("#obody");if(b)window.accJobInto(P.opp.id,b)};
  ACT.ajcrm=()=>{smFor=null;window.tabAccounting()};
  ACT.smxacccrm=ACT.ajcrm;
  const ot=ACT.otab;if(ot)ACT.otab=el=>{smFor=null;return ot(el)};
  if(typeof P!=="undefined"&&P&&(location.hash||"").slice(1)==="opp"&&ST.otab==="accounting"&&typeof renderOpp==="function"){try{renderOpp()}catch(_){}}}
if(document.readyState==="complete")hookOppTab();else window.addEventListener("load",hookOppTab);

/* an open menu closes on the next click */
document.addEventListener("click",e=>{document.querySelectorAll("details.ac-mn[open]").forEach(d=>{if(!e.target.closest("details.ac-mn")||e.target.closest("details.ac-mn div")||!d.contains(e.target))d.open=false})});
if(["accounting","accjob","accper"].includes((location.hash||"").slice(1))&&$("#view"))route();
})();
