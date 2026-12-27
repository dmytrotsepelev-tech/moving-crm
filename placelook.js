/* See the place (Dec 27, 2026): next to a street address on a job, a small link that opens it on Google Maps with the photo of the street,
   to look at parking, stairs and the walk to the truck before the estimate goes out. The address itself still opens Zillow.
   Only an address with a house number gets the link. Nothing is looked up or sent before somebody presses it. */
(function(){
"use strict";
const Z="https://www.zillow.com/homes/";let t=null;
function put(){t=null;if((location.hash||"").slice(1)!=="opp")return;
  document.querySelectorAll(`#view a[href^="${Z}"]`).forEach(a=>{if(a.nextElementSibling&&a.nextElementSibling.classList.contains("pl-a"))return;
    let q="";try{q=decodeURIComponent(a.getAttribute("href").slice(Z.length)).replace(/_rb\/$/,"").trim()}catch(_){}
    if(!/^\d+[a-z]?\s+\S/i.test(q)||/^\d{5}(\s|$)/.test(q)&&!/\d.*\d{5}/.test(q.slice(5)))return;
    const n=document.createElement("a");n.className="pl-a noprint";n.href="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(q);n.target="_blank";n.rel="noopener noreferrer";
    n.textContent="See the place";n.title="Opens this address on Google Maps, with the photo of the street: parking, stairs, the walk to the truck";a.after(n)})}
const soon=()=>{if(!t)t=setTimeout(put,120)};
const go=()=>{const v=document.getElementById("view");if(!v)return setTimeout(go,500);new MutationObserver(soon).observe(v,{childList:true,subtree:true});soon()};go();
const st=document.createElement("style");
st.textContent=`.pl-a{display:inline-block;margin-left:8px;font-size:12px;white-space:nowrap;color:var(--link,#306eba)}@media print{.pl-a{display:none}}`;
document.head.appendChild(st);
})();
