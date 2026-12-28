/* ============ Makes a real PDF file of an invoice, for the email that carries it as an attachment.
   The invoice page (invdoc.js) is laid out in a hidden frame, and every word, line, color and the logo is written to the
   PDF at the place the browser put it, so the file looks like the page. Letter size; long invoices continue on more pages.
   smDocPdf(html) -> Promise<Blob>. Nothing is saved or sent here. ============ */
(function(){
"use strict";
const S=0.75,PW=612,PH=792,PAGE=1056,MARGIN=36; /* 96 px per inch on the page, 72 points per inch in the PDF */
const f=n=>(Math.round(n*100)/100).toString();
const rgb=c=>{const m=/rgba?\(([^)]+)\)/.exec(c||"");if(!m)return null;const v=m[1].split(/[ ,/]+/).map(Number);return v.length>3&&v[3]===0?null:v.slice(0,3).map(x=>f(x/255)).join(" ")};
/* the letters the PDF's own fonts have (Windows Latin); other alphabets are written with the closest Latin letters */
const WIN={"€":128,"‚":130,"„":132,"…":133,"‘":145,"’":146,"“":147,"”":148,"•":149,"–":150,"—":151,"™":153};
const CYR={а:"a",б:"b",в:"v",г:"g",ґ:"g",д:"d",е:"e",є:"ye",ё:"yo",ж:"zh",з:"z",и:"i",і:"i",ї:"yi",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"kh",ц:"ts",ч:"ch",ш:"sh",щ:"shch",ъ:"",ы:"y",ь:"",э:"e",ю:"yu",я:"ya"};
function bytes(s){let r="";for(const ch of s){const c=ch.charCodeAt(0);
  if(c<128||c>=160&&c<256)r+=ch;else if(WIN[ch])r+=String.fromCharCode(WIN[ch]);
  else{const lo=ch.toLowerCase(),t=CYR[lo];if(t!=null)r+=lo===ch?t:t.charAt(0).toUpperCase()+t.slice(1);else{const d=ch.normalize("NFD").replace(/[\u0300-\u036f]/g,"");r+=d.charCodeAt(0)<128?d:"?"}}}
  return r.replace(/[\\()]/g,"\\$&")}

async function layout(html){
  const fr=document.createElement("iframe");fr.setAttribute("aria-hidden","true");fr.style.cssText="position:fixed;left:-3000px;top:0;width:816px;height:1056px;border:0;visibility:hidden";
  const ready=new Promise((ok,no)=>{fr.onload=ok;setTimeout(()=>no(new Error("The invoice PDF could not be made. Try again.")),8000)});
  fr.srcdoc=html;document.body.appendChild(fr);await ready;return fr}

function collect(doc){
  const win=doc.defaultView,root=doc.querySelector(".page")||doc.body,R0=root.getBoundingClientRect(),out={rects:[],words:[],imgs:[],stops:[]};
  root.querySelectorAll("*").forEach(e=>{const c=win.getComputedStyle(e),r=e.getBoundingClientRect(),x=r.left-R0.left,y=r.top-R0.top;if(!r.width)return;
    const bg=rgb(c.backgroundColor);if(bg&&r.height)out.rects.push({x,y,w:r.width,h:r.height,c:bg});
    for(const [side,ly] of [["Top",y],["Bottom",y+r.height]]){const w=parseFloat(c["border"+side+"Width"]);if(w&&c["border"+side+"Style"]!=="none")out.rects.push({x,y:side==="Top"?ly:ly-w,w:r.width,h:w,c:rgb(c["border"+side+"Color"])})}
    if(/^(TR|DIV|HR)$/.test(e.tagName))out.stops.push(y);
    if(e.tagName==="IMG"&&e.naturalWidth)out.imgs.push({e,x,y,w:r.width,h:r.height})});
  const walk=doc.createTreeWalker(root,win.NodeFilter.SHOW_TEXT),rg=doc.createRange();
  for(let n;n=walk.nextNode();){const c=win.getComputedStyle(n.parentElement),size=parseFloat(c.fontSize),bold=parseInt(c.fontWeight,10)>=600,col=rgb(c.color)||"0 0 0",re=/\S+/g;
    for(let m;m=re.exec(n.data);){rg.setStart(n,m.index);rg.setEnd(n,m.index+m[0].length);const r=rg.getClientRects()[0];if(!r||!r.width)continue;
      out.words.push({t:m[0],x:r.left-R0.left,y:r.top-R0.top,h:r.height,base:r.top-R0.top+r.height*0.81,size,bold,c:col,u:!!n.parentElement.closest("u"),w:r.width})}}
  return out}

/* the logo, drawn on white the way the page fits it into its box */
function jpeg(im){const e=im.e,k=Math.min(im.w/e.naturalWidth,im.h/e.naturalHeight),w=e.naturalWidth*k,h=e.naturalHeight*k,cv=document.createElement("canvas"),z=3;
  cv.width=Math.round(w*z);cv.height=Math.round(h*z);const g=cv.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,cv.width,cv.height);g.drawImage(e,0,0,cv.width,cv.height);
  return {data:atob(cv.toDataURL("image/jpeg",0.92).split(",")[1]),pw:cv.width,ph:cv.height,x:im.x,y:im.y+(im.h-h)/2,w,h}}

function build(L){
  /* page breaks fall between rows, never through one */
  const end=Math.max(0,...L.words.map(w=>w.y+w.h)),cuts=[0];
  for(;;){const from=cuts[cuts.length-1],room=PAGE-MARGIN-(cuts.length>1?MARGIN:0);if(end-from<=room+(cuts.length>1?0:MARGIN/2))break;
    const s=L.stops.filter(y=>y>from+100&&y<=from+room);cuts.push(s.length?Math.max(...s):from+room)}
  const obj=[],add=s=>obj.push(s),imgs=L.imgs.map(jpeg),pages=cuts.map((a,i)=>{const b=cuts[i+1]??Infinity,top=i?MARGIN:0,X=x=>f(x*S),Y=y=>f(PH-(y-a+top)*S),inn=y=>y>=a-0.5&&y<b-0.5;let s="";
    L.rects.filter(r=>inn(r.y)).forEach(r=>{if(r.c)s+=`${r.c} rg ${X(r.x)} ${Y(r.y+r.h)} ${f(r.w*S)} ${f(r.h*S)} re f\n`});
    imgs.forEach((m,k)=>{if(inn(m.y))s+=`q ${f(m.w*S)} 0 0 ${f(m.h*S)} ${X(m.x)} ${Y(m.y+m.h)} cm /I${k} Do Q\n`});
    L.words.filter(w=>inn(w.y)).forEach(w=>{s+=`BT ${w.c} rg /${w.bold?"B":"R"} ${f(w.size*S)} Tf ${X(w.x)} ${Y(w.base)} Td (${bytes(w.t)}) Tj ET\n`;if(w.u)s+=`${w.c} rg ${X(w.x)} ${Y(w.base+2)} ${f(w.w*S)} 0.6 re f\n`});
    return s});
  add("<< /Type /Catalog /Pages 2 0 R >>");add("");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const im=imgs.map((m,k)=>`/I${k} ${add(`<< /Type /XObject /Subtype /Image /Width ${m.pw} /Height ${m.ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${m.data.length} >>\nstream\n${m.data}\nendstream`)} 0 R`).join(" ");
  const kids=pages.map(s=>{const c=add(`<< /Length ${s.length} >>\nstream\n${s}endstream`);return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /R 3 0 R /B 4 0 R >> /XObject << ${im} >> >> /Contents ${c} 0 R >>`)});
  obj[1]=`<< /Type /Pages /Count ${kids.length} /Kids [${kids.map(k=>k+" 0 R").join(" ")}] >>`;
  let out="%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";const at=obj.map((o,i)=>{const p=out.length;out+=`${i+1} 0 obj\n${o}\nendobj\n`;return p}),x=out.length;
  out+=`xref\n0 ${obj.length+1}\n0000000000 65535 f \n${at.map(p=>String(p).padStart(10,"0")+" 00000 n \n").join("")}trailer\n<< /Size ${obj.length+1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return new Blob([Uint8Array.from(out,c=>c.charCodeAt(0))],{type:"application/pdf"})}

window.smDocPdf=async html=>{let fr;try{fr=await layout(html);const L=collect(fr.contentDocument);if(!L.words.length)throw new Error("The invoice PDF came out empty.");return build(L)}finally{if(fr)fr.remove()}};
})();
