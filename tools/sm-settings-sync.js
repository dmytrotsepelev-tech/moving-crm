/* Smart Moving -> CRM settings copy (read only in Smart Moving).
   How to run: in a signed-in CRM admin tab add a listener that saves {t:'sms',key,data} messages from
   https://app.smartmoving.com with restCall('crm_sm_settings_save',{key,data},true) and answers {t:'sms_ack',key,ok};
   open Smart Moving's Settings from that tab (window.open after a click) and paste this file into the Smart Moving tab.
   It only clicks menu links (no Save buttons) and reads the GET requests each settings page makes, then posts the
   answers to the CRM tab. The sign-in token never leaves the page. Result: window.__smsResult. */
(async()=>{
const CRM='https://booking.elitefurnituremoving.com',API='https://smartmoving-prod-api2.azurewebsites.net/api';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const RESP=window.__smsResp=window.__smsResp||{};let pending=0,cur=null;
if(!window.__smsHook){window.__smsHook=1;const o=XMLHttpRequest.prototype.open,s=XMLHttpRequest.prototype.send;
 XMLHttpRequest.prototype.open=function(m,u){this.__m=m;this.__u=String(u);return o.apply(this,arguments)};
 XMLHttpRequest.prototype.send=function(){if(this.__u.startsWith(API)){pending++;const x=this;x.addEventListener('loadend',()=>{pending--;if(x.__m==='GET'&&x.status===200){const p=x.__u.slice(API.length).replace(/[?&]cacheBust=[^&]*/,'');if(!/^\/(features|packages|devops|authentication|notifications|users\/current|integrations\/ring-central)/.test(p)){RESP[p]=x.responseText;if(cur)cur.gets.push(p)}}})}return s.apply(this,arguments)}}
const sm=async p=>{const U=JSON.parse(localStorage.getItem('SmartMoving.CurrentUser'));const r=await fetch(API+p,{headers:{Authorization:'Bearer '+U.token}});if(!r.ok)throw new Error(r.status+' '+p);const t=await r.text();return t?JSON.parse(t):null};
const acks={};window.addEventListener('message',e=>{if(e.origin===CRM&&e.data&&e.data.t==='sms_ack')acks[e.data.key]=e.data});
const post=async(key,data)=>{window.opener.postMessage({t:'sms',key,data},CRM);for(let i=0;i<80&&!acks[key];i++)await sleep(250);const a=acks[key];delete acks[key];if(!a||!a.ok)throw new Error('save '+key+': '+(a?a.err:'no answer'))};
const quiet=async(max=7000)=>{await sleep(600);const t0=Date.now();let calm=0;while(Date.now()-t0<max){if(pending===0){calm+=150;if(calm>=900)break}else calm=0;await sleep(150)}};
const GROUPS=['Company Settings','Estimates','Tariffs','Sales','Customer Portal','Smart Reputation','Forms & Documents','Dispatch','Claims','Crew App','Storage','Accounting & Profitability','Integrations','Workflow Automation','1.0 Legacy Settings'];
/* window.__smsRoutes=['/settings/x',...] crawls just those pages (menu already saved); triggers are copied first */
if(!window.__smsTrigDone){try{const tr=await sm('/settings/triggers');const det=[];for(const t of tr){try{det.push(await sm('/settings/triggers/'+t.id))}catch(e){det.push({id:t.id,err:e.message})}}await post('triggers',{list:tr,detail:det});window.__smsTrigDone=1}catch(e){window.__smsTrigErr=e.message}}
const menu=[];const seen=new Set();
if(window.__smsRoutes)menu.push({g:'',items:window.__smsRoutes.map(u=>({u,l:u.split('/').pop()}))});
else for(const g of GROUPS){const h=[...document.querySelectorAll('a,div,span,button')].find(e=>e.offsetParent&&e.getBoundingClientRect().left>48&&e.getBoundingClientRect().left<230&&(e.innerText||'').trim().replace(/\s*NEW$/,'')===g&&e.children.length<4);if(!h)continue;
 const before=new Set([...document.querySelectorAll('a[href^="/settings/"]')].map(a=>a.getAttribute('href').split('?')[0]));const grab=()=>[...document.querySelectorAll('a[href^="/settings/"]')].filter(a=>a.offsetParent).map(a=>[a.getAttribute('href').split('?')[0],a.innerText.trim()]).filter(([u])=>!seen.has(u));
 h.click();await sleep(500);let mine=grab();if(!mine.length){h.click();await sleep(500);mine=grab()}mine.forEach(([u])=>seen.add(u));menu.push({g,items:mine.map(([u,l])=>({u,l}))});}
if(!window.__smsRoutes)await post('menu',menu);
const SKIPDATA=/company-audit-activity|claims\/audit-log/;const log=[];
for(const grp of menu)for(const it of grp.items){
 window.__smsAt=it.u;const a=[...document.querySelectorAll('a[href^="/settings/"]')].find(x=>x.getAttribute('href').split('?')[0]===it.u);
 cur={gets:[]};try{if(a)a.click();else{history.pushState({},'',it.u);dispatchEvent(new PopStateEvent('popstate'))}await quiet();
  const main=document.querySelector('router-outlet + *')||document.querySelector('main')||document.body;
  const h=[...document.querySelectorAll('h1,h2,h3,.page-title,.title')].find(e=>e.offsetParent&&e.getBoundingClientRect().left>220);
  const title=h?h.innerText.trim():it.l;let desc='';if(h){let n=h.nextElementSibling||(h.parentElement&&h.parentElement.nextElementSibling);if(n&&n.innerText&&n.innerText.length<400)desc=n.innerText.trim()}
  const data={};if(!SKIPDATA.test(it.u))[...new Set(cur.gets)].forEach(p=>{try{data[p]=JSON.parse(RESP[p])}catch(_){data[p]=RESP[p]}});
  const text=(document.querySelector('.settings-content,.content-area,[class*=content]')||main).innerText.slice(0,6000);
  await post('page:'+it.u.replace('/settings/',''),{g:grp.g,l:it.l,title,desc,gets:[...new Set(cur.gets)],data,text:SKIPDATA.test(it.u)?'':text});log.push(it.u)}catch(e){log.push(it.u+' ERR '+e.message)}}
cur=null;
/* details behind list pages */
if(!window.__smsTrigDone)try{const tr=await sm('/settings/triggers');const det=[];for(const t of tr){try{det.push(await sm('/settings/triggers/'+t.id))}catch(e){det.push({id:t.id,err:e.message})}}await post('triggers',{list:tr,detail:det});log.push('triggers '+det.length)}catch(e){log.push('triggers ERR '+e.message)}
window.__smsResult=log.filter(x=>/ERR/.test(x)).join('; ')||('ok '+log.length+' pages');
})().catch(e=>{window.__smsResult='FAILED '+e.message});
