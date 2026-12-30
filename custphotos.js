/* Photos from the customer (Dec 26, 2026), like the photo surveys of Yembo and Supermove. A card on the customer's estimate page: pictures of the rooms and the big items. They are made smaller on the
   phone, go to the private file storage in the folder of this job and appear in Files & Photos under Customer, with a line in the activity and the bell (crm_portal_photos). Nothing is sent to anybody.
   portal.js calls window.crmPhotos; it must load before portal.js. */
(function(){
"use strict";
const E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]),MAX=60;
let C=null,L=[],busy=false,msg="",bad=false;/* L: {url, path, saved} of this visit */
window.crmPhotos=o=>{C=o;if(!window.__estPortal)return "";return `<div class="cp-card noprint" id="cp-pho">${inner()}</div>`};
const inner=()=>{const n=L.filter(x=>x.saved).length;return `<h2 style="margin-top:0">Send us photos</h2><p style="margin:0 0 12px">A picture of each room, the big items, the stairs and the parking helps us check your price and plan the truck. Only our office sees them.</p>
   ${L.length?`<div class="ph-g">${L.map(x=>`<span class="${x.saved?"":"w"}"><img src="${E(x.url)}" alt=""></span>`).join("")}</div>`:""}
   <label class="cp-btn out full ph-b${busy?" off":""}">${busy?"Sending…":n?"Add more photos":"Choose or take photos"}<input type="file" accept="image/*" multiple id="ph_f" ${busy?"disabled":""}></label>
   <p id="ph_m" role="status" class="${bad?"cp-err":"cp-sm"}" style="margin:10px 0 0" ${msg?"":"hidden"}>${E(msg)}</p>${!busy&&L.some(x=>!x.saved)?'<button type="button" class="cp-btn pri full" data-phagain style="margin-top:10px">Try again</button>':""}`};
const draw=()=>{const b=document.getElementById("cp-pho");if(b)b.innerHTML=inner()};
async function small(f){let w,h,src,u=null;
  try{src=await createImageBitmap(f,{imageOrientation:"from-image"});w=src.width;h=src.height}
  catch(_){u=URL.createObjectURL(f);src=new Image();src.src=u;await src.decode();w=src.naturalWidth;h=src.naturalHeight}
  const k=Math.min(1,1600/Math.max(w,h)),c=document.createElement("canvas");c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));c.getContext("2d").drawImage(src,0,0,c.width,c.height);if(u)URL.revokeObjectURL(u);if(src.close)src.close();
  const b=await new Promise(r=>c.toBlob(r,"image/jpeg",.82));if(!b)throw new Error("picture");return b}
const rnd=()=>(Math.random().toString(36).slice(2)+"000000").slice(0,6);
async function save(){const w=L.filter(x=>x.path&&!x.saved);if(!w.length)return;await restCall("crm_portal_photos",{token:window.__estPortal,paths:w.map(x=>x.path)},false);w.forEach(x=>x.saved=true)}
document.addEventListener("change",async e=>{if(e.target.id!=="ph_f"||busy)return;let F=[...e.target.files];if(!F.length)return;
  const room=MAX-L.length,cutN=Math.max(0,F.length-room);F=F.slice(0,Math.max(0,room));busy=true;bad=false;let no=0,up=0;
  for(let i=0;i<F.length;i++){msg=`Sending photo ${i+1} of ${F.length}`;draw();let b;try{b=await small(F[i])}catch(_){no++;continue}
    const path=`customer/${String(window.__estPortal).toLowerCase()}/${Date.now()}-${rnd()}.jpg`;let ok=false;
    for(let t=0;t<2&&!ok;t++)try{const r=await fetch(CFG.url+"/storage/v1/object/crm-files/"+path,{method:"POST",headers:{apikey:CFG.key,"Content-Type":"image/jpeg"},body:b});ok=r.ok||r.status===409}catch(_){}
    if(!ok){up++;continue}L.push({url:URL.createObjectURL(b),path,saved:false})}
  try{await save()}catch(_){try{await new Promise(r=>setTimeout(r,1500));await save()}catch(x){up=-1}}
  busy=false;const n=L.filter(x=>x.saved).length,call=C&&C.phone?" or call "+C.phone:"";bad=up!==0||no>0||cutN>0;
  msg=up<0?"The photos did not reach us. Please try again"+call+".":[n?`Thank you! We have ${n} photo${n===1?"":"s"} from you.`:"",up?`${up} did not go through. Please try again${call}.`:"",no?`${no} could not be opened on this device.`:"",cutN?`Only ${MAX} photos fit here.`:""].filter(Boolean).join(" ");draw()});
document.addEventListener("click",async e=>{if(busy||!e.target.closest||!e.target.closest("[data-phagain]"))return;busy=true;bad=false;msg="Sending";draw();
  try{await save();msg=`Thank you! We have ${L.length} photo${L.length===1?"":"s"} from you.`}catch(_){bad=true;msg="The photos did not reach us. Please try again"+(C&&C.phone?" or call "+C.phone:"")+"."}busy=false;draw()});
const st=document.createElement("style");
st.textContent=`.ph-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:8px;margin:0 0 12px}.ph-g img{display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px}.ph-g .w img{opacity:.5}.cp label.ph-b{display:block;text-align:center;background:none;border:1.5px solid var(--g);color:var(--g);cursor:pointer;position:relative;box-sizing:border-box}.cp label.ph-b.off{opacity:.6}.ph-b input{position:absolute;opacity:0;inset:0;width:100%;height:100%;cursor:pointer}.ph-b:focus-within{outline:2px solid var(--g);outline-offset:2px}`;
document.head.appendChild(st);
})();
