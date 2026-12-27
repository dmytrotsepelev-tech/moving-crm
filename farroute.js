/* A long move that is marked Local (Dec 27, 2026). Leads from the lead companies arrive as Local, and the job type only changes once someone opens the job and the miles are worked out.
   Until then the templates say "guaranteed" with a local price, also for San Diego to Sacramento. This compares the ZIP codes of the pickup and the drop-off:
   window.crmFar(job) gives {type, mi, say} when the job is marked Local and the ZIP codes say otherwise, else null. Used by missing.js and pricecheck.js.
   Miles are rough (middle of the ZIP area), so only 300 miles or more counts, over Smart Moving's line of 250. The type is changed only when a person presses the button. */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
/* first three digits of a California ZIP: latitude, longitude (the same list as filltruck.js) */
const Z={};"900 34.05 -118.27,901 34.05 -118.27,902 33.95 -118.35,903 33.96 -118.35,904 34.02 -118.48,905 33.83 -118.32,906 33.95 -118.06,907 33.85 -118.2,908 33.8 -118.16,910 34.18 -118.1,911 34.15 -118.13,912 34.16 -118.25,913 34.25 -118.6,914 34.19 -118.45,915 34.18 -118.32,916 34.17 -118.38,917 34.07 -117.75,918 34.08 -118.13,919 32.75 -116.97,920 33.1 -117.18,921 32.82 -117.14,922 33.8 -116.4,923 34.25 -117.3,924 34.12 -117.3,925 33.75 -117.2,926 33.62 -117.85,927 33.74 -117.85,928 33.87 -117.85,930 34.25 -119.1,931 34.43 -119.72,932 36.1 -119.3,933 35.37 -119.02,934 35.1 -120.5,935 34.75 -118.2,936 36.75 -119.7,937 36.75 -119.78,938 36.75 -119.78,939 36.6 -121.7,940 37.42 -122.2,941 37.77 -122.43,942 38.58 -121.49,943 37.43 -122.15,944 37.56 -122.31,945 37.85 -122.05,946 37.8 -122.24,947 37.87 -122.28,948 37.95 -122.34,949 38.08 -122.6,950 37.1 -121.85,951 37.32 -121.88,952 37.97 -121.3,953 37.55 -120.9,954 38.5 -122.75,955 40.7 -124.1,956 38.68 -121.3,957 38.55 -121.3,958 38.57 -121.47,959 39.3 -121.4,960 40.7 -122.3,961 39.3 -120.3".split(",").forEach(x=>{const a=x.split(" ");Z[a[0]]=[+a[1],+a[2]]});
const zip=v=>(String(v||"").match(/^\s*(\d{5})/)||[])[1]||"",ca=z=>z>="90000"&&z<="96199";
const road=(a,b)=>{const r=Math.PI/180,h=Math.sin((b[0]-a[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((b[1]-a[1])*r/2)**2;return 3959*2*Math.asin(Math.sqrt(h))*1.1};
function far(o){if(!o||isLDMove(o)||!/^(lead|opportunity)$/.test(o.status||"")||o.signed_at)return null;
  const a=zip(o.origin_zip),b=zip(o.dest_zip);if(!a||!b)return null;
  if(ca(a)!==ca(b))return {type:"Interstate",mi:0,say:"Marked Local, but one address is in another state"};
  const p=Z[a.slice(0,3)],q=Z[b.slice(0,3)];if(!p||!q)return null;
  const m=Math.round(road(p,q)/10)*10;return m>=300?{type:"Intrastate",mi:m,say:`Marked Local, but the addresses are about ${m} miles apart`}:null}
window.crmFar=far;
ACT.farfix=async el=>{const o=typeof P!=="undefined"&&P&&P.opp,f=far(o);if(!f)return;el.disabled=true;
  try{const d=await api("save_opp",{id:o.id,patch:{move_type:f.type}});if(!(P&&P.opp&&P.opp.id===o.id))return;setBundle(d);CALC=calcEstimate(EST,P.opp);renderOpp();toast("Job type set to "+f.type)}
  catch(e){el.disabled=false;toast(e.message||"The job type was not saved",true)}};
})();
