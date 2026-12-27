/* CRM as an app (Dec 26, 2026), like the phone and desktop apps of HubSpot and Pipedrive: its own icon and window on a phone or computer, shortcuts to Leads,
   Not answered, Job Calendar and Tasks, and the number of unread messages on the icon where the device can show it.
   The app is the same web page, always the newest version. Offered only to a signed-in office user (name menu, Install the App), never on a customer's page. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof BOOT==="undefined"||/[?&](e|s|i|quote|estview)=/.test(location.search))return;
const inApp=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true,ios=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
let ask=null;
addEventListener("beforeinstallprompt",e=>{e.preventDefault();ask=e});
addEventListener("appinstalled",()=>{ask=null;closeModal();toast("The CRM is on this device now.")});
function link(rel,href){if(document.querySelector(`link[rel="${rel}"]`))return;const l=document.createElement("link");l.rel=rel;l.href=href;document.head.appendChild(l)}
ACT.appadd=async()=>{const m=document.getElementById("x_acctmenu");if(m&&m.hidden===false)m.hidden=true;
  if(ask){const a=ask;ask=null;a.prompt();try{await a.userChoice}catch(_){}return}
  const s=ios()?["Tap the Share button (the square with an arrow).","Tap Add to Home Screen, then Add.","Open the new icon and sign in once."]:/Android/.test(navigator.userAgent)?["Tap the three dots at the top right of Chrome.","Tap Add to Home screen, then Install."]:["Open this page in Chrome or Edge.","Click the install icon at the right end of the web address. In Chrome it is also in the three dots menu, under Cast, save, and share."];
  modal(`<h2>Install the App</h2><p>The CRM gets its own icon and opens in its own window. It stays up to date by itself.</p><ol style="padding-left:20px;line-height:1.7">${s.map(x=>`<li>${x}</li>`).join("")}</ol><div style="text-align:right"><button class="btn pri" data-act="closemodal">OK</button></div>`)};
/* unread messages on the icon; extras.js calls this with its own count */
let old=-1;window.crmUnread=n=>{if(!inApp()||n===old||!navigator.setAppBadge)return;old=n;(n>0?navigator.setAppBadge(n):navigator.clearAppBadge()).catch(()=>{})};
setInterval(()=>{if(!BOOT||MODE!=="rest")return;link("manifest","app.webmanifest?v=1");link("apple-touch-icon","app-180.png");
  if(inApp())return;const m=document.getElementById("x_acctmenu");if(!m||m.querySelector("[data-act=appadd]"))return;
  const b=document.createElement("button");b.className="btn link";b.style.cssText="display:block;width:100%;text-align:left";b.dataset.act="appadd";b.textContent="Install the App";m.insertBefore(b,m.querySelector('[data-act="signout"]'))},1600);
})();
