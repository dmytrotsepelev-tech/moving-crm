/* Map window of the Stops panel (Estimate tab), like Smart Moving's: the office and every stop with a letter, and the road between them.
   The CRM's own map (Leaflet with OpenStreetMap, as in Fleet) and the same address search and route service as "Calculate miles".
   Only looks: nothing is saved and the miles of the estimate stay as they are. The Google Maps route is one press away. */
(function(){
"use strict";
if(typeof ACT==="undefined"||!window.crmStopList||!window.FLX)return;
const PTS={};let run=0,map=null;
const find=async a=>PTS[a]||(PTS[a]=await window.crmGeo.geocode(a));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4 3 6.500v13.500l6-2.500 6 2.500 6-2.500V4l-6 2.500zM9 4v13.500M15 6.500V20"/></svg>';
const pin=c=>L.divIcon({className:"stw-p",iconSize:[28,38],iconAnchor:[14,38],popupAnchor:[0,-34],html:`<svg viewBox="0 0 28 38" width="28" height="38"><path d="M14 1C6.800 1 1 6.800 1 14c0 9.500 13 23 13 23s13-13.500 13-23C27 6.800 21.200 1 14 1z" fill="#ea4335" stroke="#b31412"/><text x="14" y="19" text-anchor="middle" font-size="14" font-weight="700" font-family="Arial,sans-serif" fill="#fff">${c}</text></svg>`});
ACT.stmap=async()=>{
  const o=P.opp,S=window.crmStopList(o).map(s=>({name:s.type==="DropOff"?"Drop-off":"Pick-up",a:window.crmStopAddress(s)})).filter(s=>s.a);if(!S.length)return;
  const A=[{name:"Dispatch",a:window.crmGeo.office()},...S].filter(x=>x.a),me=++run;
  modal(`<div class="stw"><div class="stw-h">${ICON}<span>Map</span><a href="${esc(window.mapsUrl())}" target="_blank" rel="noopener">Open in Google Maps</a><button data-act="closemodal" aria-label="Close">×</button></div><div class="stw-b"><div id="stw_map"></div><div id="stw_msg" role="status">Finding the addresses…</div></div></div>`);
  $("#modal .mbox").classList.add("st-map");
  const here=()=>me===run&&!!$("#stw_map"),say=t=>{const m=$("#stw_msg");if(m){m.textContent=t;m.style.display=t?"":"none"}};
  try{await window.FLX.leaflet()}catch(e){if(here())say(e.message||"The map could not load.");return}
  if(!here())return;
  if(map){try{map.remove()}catch(_){}}
  map=L.map("stw_map").setView([32.72,-117.12],11);
  const dark=document.documentElement.getAttribute("data-ui")==="dark";
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,className:dark?"fl-darkt":"",attribution:"&copy; OpenStreetMap contributors"}).addTo(map);
  const got=[],lost=[],fit=()=>map.fitBounds(L.latLngBounds(got.map(x=>x.ll)),{padding:[50,50],maxZoom:15});
  for(let i=0;i<A.length;i++){const x=A[i];
    try{const known=PTS[x.a],p=await find(x.a);if(!here())return;x.ll=[p[1],p[0]];got.push(x);
      L.marker(x.ll,{icon:pin(String.fromCharCode(65+i)),title:x.name+": "+x.a}).addTo(map).bindPopup(`<b>${esc(x.name)}</b><br>${esc(x.a)}`);fit();
      if(!known&&i<A.length-1&&!PTS[A[i+1].a])await wait(1100)}
    catch(_){lost.push(String.fromCharCode(65+i)+" ("+x.a+")")}
    if(!here())return}
  const miss=lost.length?"Not found on the map: "+lost.join(", ")+".":"";
  if(got.length<2)return say(miss);
  say("Drawing the route…");
  /* from the office through the stops and back, like the miles; a stop that was not found is left out and named below */
  const seq=got[0]===A[0]?[...got,got[0]]:got;
  try{const r=await fetch("https://router.project-osrm.org/route/v1/driving/"+seq.map(x=>x.ll[1]+","+x.ll[0]).join(";")+"?overview=full&geometries=geojson"),j=await r.json();if(!here())return;if(j.code!=="Ok")throw 0;
    const g=j.routes[0].geometry.coordinates.map(c=>[c[1],c[0]]),l=L.polyline(g,{color:"#4285f4",weight:5,opacity:.85}).addTo(map);map.fitBounds(l.getBounds(),{padding:[50,50]});say(miss)}
  catch(_){if(here())say((miss+" The route service did not answer, so only the places are shown.").trim())}};
const st=document.createElement("style");st.textContent=`
#modal .mbox.st-map{width:min(1003px,100%);height:659px;max-height:100%;padding:0;box-sizing:border-box;overflow:hidden;display:flex;flex-direction:column}#modal .st-map>.stw{flex:1;display:flex;flex-direction:column;min-height:0}
#modal .stw-h{height:57px;flex:none;display:flex;align-items:center;gap:8px;padding:0 16px;font-size:16px;line-height:24px;color:var(--text)}#modal .stw-h>svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.7}#modal .stw-h>span{flex:1}#modal .stw-h>a{font-size:14px;color:var(--link)}#modal .stw-h>button{border:0;background:none;color:var(--link);font-size:24px;line-height:1;padding:4px 6px;cursor:pointer}
#modal .stw-b{flex:1;position:relative;min-height:0}#stw_map{position:absolute;inset:0;z-index:0}#stw_msg{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);z-index:1;max-width:90%;box-sizing:border-box;background:var(--panel);color:var(--text);padding:8px 14px;border-radius:4px;box-shadow:0 1px 5px rgba(0,0,0,.35);font-size:14px;line-height:20px}
.stw-p{background:none;border:0}`;document.head.appendChild(st);
})();
