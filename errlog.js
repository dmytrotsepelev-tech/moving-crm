/* Error log: a page that hits an error reports it to the database (crm_err), so problems are found before someone has to describe them.
   Sent: the message, where in the code, the screen name and the browser. Never the address of the page, a customer link or anything typed.
   Each different error goes out once per page opening, 15 at most. If this file or its call fails, nothing else notices. */
(function(){
"use strict";
if(window.__errlog)return;window.__errlog=true;
if(!/(^|\.)elitefurnituremoving\.com$/.test(location.hostname)&&!window.__errTest)return;
const HOST="https://bkymlwbzrfsqdgpiyeed.supabase.co",KEY="sb_publishable_dHJPMSW3sfZMFoX1E7lhTA__Q2xmZji";
const seen=new Set();let q=[],t=0;
const page=(location.pathname.split("/").pop()||"index")+(/[?&]e=/.test(location.search)?" estimate":/[?&]s=/.test(location.search)?" storage":/[?&]i=/.test(location.search)?" inventory":"");
/* normal answers, not faults: no internet, signed out, a script from a browser add-on */
const SKIP=/internet connection dropped|failed to fetch|load failed|networkerror|please sign in|invalid login|^script error\.?$|resizeobserver loop|aborterror|play\(\) request/i;
function add(kind,e){
  try{
    const m=String(e&&e.message||e||"").slice(0,400),s=String(e&&e.stack||"").split("\n").slice(0,7).join("\n").replace(/https?:\/\/[^\s)]*\/([^\s)\/]*)/g,"$1").replace(/\?e=[^\s:)]*/g,"").slice(0,1200);
    if(!m||(e&&e.net)||SKIP.test(m)||/-extension:\/\//.test(String(e&&e.stack||"")))return;
    const k=m+s.slice(0,200);if(seen.has(k)||seen.size>=15)return;seen.add(k);
    const real=e&&/^(Type|Reference|Syntax|Range)Error$/.test(e.name);
    q.push({k:real?"bug":kind,m:(e&&e.name&&e.name!=="Error"?e.name+": ":"")+m,s,h:(location.hash||"").slice(1).split(/[?/=]/)[0].slice(0,40)});
    if(!t)t=setTimeout(send,3000);
  }catch(_){}
}
function send(){
  t=0;const e=q.splice(0,8);if(!e.length)return;
  try{
    let tok="";try{const s=JSON.parse(localStorage.getItem("crm_sess")||"null");if(s&&s.access_token&&s.expires_at>Date.now()+5000)tok=s.access_token}catch(_){}
    const h={apikey:KEY,"Content-Type":"application/json"};if(tok&&page==="index")h.Authorization="Bearer "+tok;
    fetch(HOST+"/rest/v1/rpc/crm_err",{method:"POST",headers:h,keepalive:true,body:JSON.stringify({p:{pg:page,ua:navigator.userAgent.slice(0,160),e}})}).catch(()=>{});
  }catch(_){}
  if(q.length)t=setTimeout(send,3000);
}
window.addEventListener("error",e=>{if(e.error||e.message)add("error",e.error||e.message);else if(e.target&&e.target.tagName==="SCRIPT")add("file","A page file did not load: "+String(e.target.src||"").split("/").pop())},true);
window.addEventListener("unhandledrejection",e=>add("promise",e.reason));
/* screens catch their errors and write them to the console; those count too */
const ce=console.error;console.error=function(){try{for(const a of arguments)if(a instanceof Error){add("shown",a);break}}catch(_){}return ce.apply(console,arguments)};
})();
