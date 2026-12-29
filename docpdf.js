/* ============ Documents as real PDF files, like Smart Moving's (Dec 29, 2026) ============
   Smart Moving opens every estimate, contract and form as a PDF: white paper, sharp letters at any zoom, legal or letter size.
   This module lays the same document out in a hidden frame and writes every word, line, picture and the logo to a PDF at the place
   the browser put it. Text stays text (can be selected and searched), the logo is a drawing, so nothing is made of pixels.
   crmDocPdf(html,{key,tpl}) -> Promise<Blob>. Nothing is saved or sent here. */
(function(){
"use strict";
const f=n=>(Math.round(n*100)/100).toString(),N=v=>parseFloat(v)||0;
/* Paper and text size of each Smart Moving document, measured on the PDFs Smart Moving made for real jobs:
   [paper height in points, points per page pixel, side margin in points]. Paper sizes come from the template's own settings. */
const LETTER=792,LEGAL=1008,STD=[LETTER,0.6935,11.2];
const FORMAT={"7cb7e4f3":[LEGAL,0.4733,8],"9fc9e428":STD,"18bd5b1f":STD,"f82e1861":STD,"93c03a71":[LETTER,0.6935,40],"19e3793d":STD,"9db44ec5":STD,"333bb31f":STD,
  "a88c1361":[LETTER,0.65,15],"8bda95f0":[LETTER,0.65,11.2],"1d2484de":[LEGAL,0.65,11.2],"f8bba386":[LETTER,0.589,11.2],"b1997619":[LEGAL,0.6935,11.2],"7df60e73":[LEGAL,0.6935,11.2],
  "b95d42e8":[LEGAL,0.6935,11.2],"7d6fb833":[LETTER,0.65,15]};
const PW=612,TOP=9,BOTTOM=14;
const CSS=`html,body{margin:0;background:#fff;text-rendering:geometricPrecision;font-kerning:none;-webkit-text-size-adjust:100%}
.page{color:#000;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.4}
.page,.page *{box-sizing:border-box;max-height:none}.page table{border-collapse:collapse;width:100%}.page td,.page th{vertical-align:top;padding:8px 9px;text-transform:none;letter-spacing:normal}
.page th{text-align:left;font-weight:bold}.page h1,.page h2,.page h3{margin:4px 0;font-weight:bold;letter-spacing:normal;text-transform:none}.page h1{font-size:22px}.page h2{font-size:18px}.page h3{font-size:14px}
.page img{max-width:100%}.page p{margin:0 0 6px}.page ul,.page ol{margin:2px 0 6px;padding-left:22px}.page li{margin:0}.page hr{border:0;border-top:1px solid #777;margin:8px 0}
.page header{border-bottom:1px solid #c8c8c8}.page header table td{vertical-align:middle}.page .signature-wrapper,.page .initials-wrapper{margin:6px 0 10px}
.page [data-required]:not(.smsig){display:none}.page .smpb{height:0!important;margin:0!important;padding:0!important;border:0!important;overflow:hidden}
.smadd{display:none!important}
.smi{font-family:Arial,Helvetica,sans-serif;color:#333}.page .smi-r{border:2px solid #c5c7c5}.page .smi-r td{padding:6px 7px;width:20%;border:0}.page .smi-r td:first-child{width:40%}
.smi-r small{display:block;font-size:11px;font-weight:bold;line-height:15px}.smi-r b{display:block;font-size:14px;line-height:16px}.page .smi .r{text-align:right}
.page .smi-t{margin:0 0 20px;table-layout:fixed}.page .smi-t td,.page .smi-t th{border:1px solid #c5c7c5;padding:3px 4px;font-size:10.5px;line-height:13px;width:5%}
.page .smi-t th{font-size:9.5px;vertical-align:bottom;text-align:left;color:#444}.page .smi-t th:not(.d){text-align:center}.page .smi-t td:nth-child(5n+1),.page .smi-t th:nth-child(5n+1){width:30%}`;

const col=c=>{const m=/rgba?\(([^)]+)\)/.exec(c||"");if(!m)return null;const v=m[1].split(/[ ,/]+/).map(Number),a=v.length>3?v[3]:1;if(!a)return null;return v.slice(0,3).map(x=>f((255-(255-x)*a)/255)).join(" ")};
/* the letters the PDF's own fonts have (Windows Latin); other alphabets are written with the closest Latin letters */
const WIN={"€":128,"‚":130,"„":132,"…":133,"‘":145,"’":146,"“":147,"”":148,"•":149,"–":150,"—":151,"™":153,"−":45};
const CYR={а:"a",б:"b",в:"v",г:"g",ґ:"g",д:"d",е:"e",є:"ye",ё:"yo",ж:"zh",з:"z",и:"i",і:"i",ї:"yi",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"kh",ц:"ts",ч:"ch",ш:"sh",щ:"shch",ъ:"",ы:"y",ь:"",э:"e",ю:"yu",я:"ya"};
function bytes(s){let r="";for(const ch of s){const c=ch.charCodeAt(0);
  if(c===0x200b||c===0xfeff||c===0xad)continue;if(c>31&&c<127||c>160&&c<256)r+=ch;else if(WIN[ch])r+=String.fromCharCode(WIN[ch]);
  else{const lo=ch.toLowerCase(),t=CYR[lo];if(t!=null)r+=lo===ch?t:t.charAt(0).toUpperCase()+t.slice(1);else{const d=ch.normalize("NFD").replace(/[\u0300-\u036f]/g,"");r+=d&&d.charCodeAt(0)<127?d:"?"}}}
  return r}
const safe=s=>s.replace(/[\\()]/g,"\\$&");
/* check marks and boxes are drawn: the PDF's own fonts do not have them */
const MARK=/[☐☑☒✓✔✕✗●○▪]/;
function mark(ch,x,b,s,c){const k=s*0.72,X=n=>f(x+n*k),Y=n=>f(b+n*k),w=f(Math.max(0.35,s*0.075));let o="";
  if("☐☑☒".includes(ch))o+=`${c} RG ${w} w ${X(0.06)} ${Y(0)} ${f(k*0.98)} ${f(k*0.98)} re S\n`;
  if("☑✓✔".includes(ch))o+=`${c} RG ${f(s*0.11)} w 1 J 1 j ${X(0.24)} ${Y(0.5)} m ${X(0.46)} ${Y(0.24)} l ${X(0.88)} ${Y(0.82)} l S\n`;
  if("☒✕✗".includes(ch))o+=`${c} RG ${f(s*0.09)} w 1 J ${X(0.26)} ${Y(0.2)} m ${X(0.84)} ${Y(0.78)} l ${X(0.84)} ${Y(0.2)} m ${X(0.26)} ${Y(0.78)} l S\n`;
  if("●○▪".includes(ch))o+=dot(x+k*0.5,b+k*0.45,k*0.32,c);return o}
function dot(x,y,r,c){const q=r*0.5523;return `${c} rg ${f(x+r)} ${f(y)} m ${f(x+r)} ${f(y+q)} ${f(x+q)} ${f(y+r)} ${f(x)} ${f(y+r)} c ${f(x-q)} ${f(y+r)} ${f(x-r)} ${f(y+q)} ${f(x-r)} ${f(y)} c ${f(x-r)} ${f(y-q)} ${f(x-q)} ${f(y-r)} ${f(x)} ${f(y-r)} c ${f(x+q)} ${f(y-r)} ${f(x+r)} ${f(y-q)} ${f(x+r)} ${f(y)} c f\n`}

/* the logo as a drawing (logo-black.svg: moves, lines and curves only) */
let LOGO=null;
async function logo(){if(LOGO)return LOGO;const t=await (await fetch("/logo-black.svg")).text(),d=/ d="([^"]+)"/.exec(t)[1],vb=/viewBox="([^"]+)"/.exec(t)[1].split(" ").map(Number);
  let s="0.067 g\n";for(const m of d.matchAll(/([MLCZ])([^MLCZ]*)/g)){const n=m[2].trim().split(/[ ,]+/);s+=m[1]==="Z"?"h\n":n.join(" ")+" "+m[1].toLowerCase()+"\n"}
  return LOGO={s:s+"f*\n",vb}}

async function layout(html,w,pad){
  const fr=document.createElement("iframe");fr.setAttribute("aria-hidden","true");fr.style.cssText=`position:fixed;left:-9000px;top:0;width:${w}px;height:1400px;border:0;visibility:hidden`;
  /* the text is ready at once; a picture that never answers must not hold the document back */
  const ready=new Promise((ok,no)=>{fr.onload=ok;const t0=Date.now(),t=setInterval(()=>{const d=fr.contentDocument;if(d&&d.readyState!=="loading"&&d.querySelector(".page")){clearInterval(t);ok()}else if(Date.now()-t0>12000){clearInterval(t);no(new Error("The document took too long to open."))}},40)});
  fr.srcdoc=`<!DOCTYPE html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body><div class="page" style="padding:0 ${pad}px">${html.replace(/<script[\s\S]*?<\/script>/gi,"")}</div></body></html>`;
  document.body.appendChild(fr);await ready;
  await Promise.all([...fr.contentDocument.images].map(i=>i.complete?0:new Promise(r=>{i.onload=i.onerror=r;setTimeout(r,3500)})));return fr}

function collect(doc){
  const win=doc.defaultView,root=doc.querySelector(".page"),R=root.getBoundingClientRect(),o={rects:[],words:[],imgs:[],dots:[],solid:[],breaks:[],scripts:[]},rg=doc.createRange();
  const shown=e=>e.getClientRects().length>0;
  root.querySelectorAll("*").forEach(e=>{if(!shown(e))return;const c=win.getComputedStyle(e),r=e.getBoundingClientRect(),x=r.left-R.left,y=r.top-R.top;if(c.visibility==="hidden")return;
    if(e.classList.contains("smpb")){o.breaks.push(y);return}
    if(e.tagName==="IMG"){if(e.naturalWidth&&r.width&&r.height){o.imgs.push({e,x,y,w:r.width,h:r.height});o.solid.push([y,y+r.height])}return}
    const bg=col(c.backgroundColor);if(bg&&r.width&&r.height&&(bg!=="1 1 1"||o.rects.some(q=>!q.b&&q.c!=="1 1 1"&&q.x<x+r.width&&q.x+q.w>x&&q.y<y+r.height&&q.y+q.h>y)))o.rects.push({x,y,w:r.width,h:r.height,c:bg});
    for(const [s,rx,ry,rw,rh] of [["Top",x,y,r.width,0],["Bottom",x,y+r.height,r.width,0],["Left",x,y,0,r.height],["Right",x+r.width,y,0,r.height]]){
      const w=N(c["border"+s+"Width"]),st=c["border"+s+"Style"],k=w&&st!=="none"&&st!=="hidden"?col(c["border"+s+"Color"]):null;if(!k)continue;
      const cl=c.borderCollapse==="collapse"&&/^(TD|TH|TABLE)$/.test(e.tagName)?w/2:0; /* shared table lines sit half in each cell */
      if(s==="Top")o.rects.push({x:rx-cl,y:ry-cl,w:rw+2*cl,h:w,c:k,b:w});else if(s==="Bottom")o.rects.push({x:rx-cl,y:ry-w+cl,w:rw+2*cl,h:w,c:k,b:w});
      else if(s==="Left")o.rects.push({x:rx-cl,y:ry-cl,w,h:rh+2*cl,c:k,b:w});else o.rects.push({x:rx-w+cl,y:ry-cl,w,h:rh+2*cl,c:k,b:w})}
    /* a frame around a block (the yellow one around the delivery signatures) */
    const ow=N(c.outlineWidth),ok=ow&&c.outlineStyle!=="none"?col(c.outlineColor):null;
    if(ok)for(const [ax,ay,aw,ah] of [[x-ow,y-ow,r.width+2*ow,ow],[x-ow,y+r.height,r.width+2*ow,ow],[x-ow,y,ow,r.height],[x+r.width,y,ow,r.height]])o.rects.push({x:ax,y:ay,w:aw,h:ah,c:ok,b:ow+9});
    if(e.tagName==="TR"||e.classList.contains("smsig")||/avoid/.test(c.breakInside)||/(signature|initials)-wrapper/.test(e.className))o.solid.push([y-2,y+r.height+1.5,1]);
    if(e.tagName==="LI"&&c.display==="list-item"&&c.listStyleType!=="none"){const fs=N(c.fontSize),t=doc.createTreeWalker(e,win.NodeFilter.SHOW_TEXT);let n;while((n=t.nextNode())&&!n.data.trim());let q=r;if(n){rg.selectNodeContents(n);q=rg.getClientRects()[0]||r}
      const ym=q.top-R.top+q.height/2+fs*0.06;if(/decimal/.test(c.listStyleType)){const i=[...e.parentElement.children].filter(z=>z.tagName==="LI").indexOf(e)+(e.parentElement.start||1);o.words.push({t:i+".",x:x-fs*1.35,y:q.top-R.top,h:q.height,size:fs,c:col(c.color)||"0 0 0",w:0})}
      else o.dots.push({x:x-fs*0.75,y:ym,r:fs*0.18,c:col(c.color)||"0 0 0"})}});
  const walk=doc.createTreeWalker(root,win.NodeFilter.SHOW_TEXT);
  for(let n;n=walk.nextNode();){if(!n.data.trim())continue;const p=n.parentElement;if(!shown(p)||/^(STYLE|SCRIPT)$/.test(p.tagName))continue;const c=win.getComputedStyle(p);if(c.visibility==="hidden")continue;
    const size=N(c.fontSize),k=col(c.color)||"0 0 0",bold=parseInt(c.fontWeight,10)>=600,it=/italic|oblique/.test(c.fontStyle),u=/underline/.test(c.textDecorationLine)||!!p.closest("u,a[href]"),st=!!p.closest("s,del,strike");
    if(/cursive/.test(c.fontFamily)){rg.selectNodeContents(n);const r=rg.getBoundingClientRect();o.scripts.push({t:n.data.trim(),font:`${c.fontStyle} ${size*4}px ${c.fontFamily}`,x:r.left-R.left,y:r.top-R.top,w:r.width,h:r.height,c:c.color});continue}
    const re=/[^\s\u00a0]+/g;for(let m;m=re.exec(n.data);){
      /* a word cut by the edge of a column can sit on two lines */
      rg.setStart(n,m.index);rg.setEnd(n,m.index+m[0].length);const L=[...rg.getClientRects()].filter(r=>r.width>0);if(!L.length)continue;
      const put=(t,r)=>o.words.push({t,x:r.left-R.left,y:r.top-R.top,h:r.height,w:r.width,size,bold,it,c:k,u,st});
      const tops=new Set(L.map(r=>Math.round(r.top)));if(tops.size===1&&!MARK.test(m[0]))put(c.textTransform==="uppercase"?m[0].toUpperCase():m[0],L.length===1?L[0]:rg.getBoundingClientRect());
      else for(let i=0;i<m[0].length;i++){rg.setStart(n,m.index+i);rg.setEnd(n,m.index+i+1);const r=rg.getClientRects()[0];if(r&&r.width)put(m[0][i],r)}}}
  o.words.forEach(w=>o.solid.push([w.y,w.y+w.h]));
  /* fills first, then lines from thin to thick: where two lines meet the thicker one shows, as on the page */
  o.rects=o.rects.filter(r=>!r.b).concat(o.rects.filter(r=>r.b).sort((a,b)=>a.b-b.b));return o}

/* page breaks: where the document asks for one, and otherwise between rows and lines, never through them */
function pages(o,room){const end=Math.max(0,...o.words.map(w=>w.y+w.h),...o.imgs.map(i=>i.y+i.h),...o.scripts.map(i=>i.y+i.h)),B=o.breaks.filter(b=>b>4&&b<end-2),cuts=[0];
  /* a heading stays with the text under it */
  o.words.filter(w=>w.bold&&w.size>=13.5).forEach(w=>o.solid.push([w.y,w.y+w.h+34]));
  const S=o.solid.filter(s=>s[1]-s[0]<room*(s[2]?0.62:0.95)).sort((a,b)=>a[0]-b[0]);
  for(let g=0;g<200;g++){const a=cuts[cuts.length-1],lim=a+room,b=B.find(x=>x>a+4&&x<=lim+2);if(b!=null){cuts.push(b);continue}if(end<=lim)break;
    let y=lim;for(let i=S.length-1,again=true;again;){again=false;for(const s of S)if(s[0]<y-0.6&&s[1]>y+0.6){y=s[0];again=true}}
    cuts.push(y>a+room*0.25?y:lim)}
  return cuts.map((a,i)=>[a,cuts[i+1]??Infinity])}

const latin=u8=>{let s="";for(let i=0;i<u8.length;i+=32768)s+=String.fromCharCode.apply(null,u8.subarray(i,i+32768));return s};
const zip=async s=>{const u=typeof s==="string"?Uint8Array.from(s,c=>c.charCodeAt(0)):s;return latin(new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()))};
/* pictures (signatures, icons) keep every pixel they have and their see-through background */
async function pixels(cv){const w=cv.width,h=cv.height,d=cv.getContext("2d").getImageData(0,0,w,h).data,rgb=new Uint8Array(w*h*3),a=new Uint8Array(w*h);let clear=false;
  for(let i=0,j=0;i<d.length;i+=4){rgb[j++]=d[i];rgb[j++]=d[i+1];rgb[j++]=d[i+2];a[i>>2]=d[i+3];if(d[i+3]<255)clear=true}return {w,h,rgb:await zip(rgb),a:clear?await zip(a):null}}
function canvas(w,h){const c=document.createElement("canvas");c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c}

async function build(o,F,W){const [PH,,]=F,s=PW/W,room=(PH-TOP-BOTTOM)/s,obj=[],add=x=>obj.push(x),stream=async(d,x)=>{const z=await zip(x);return `<< ${d} /Filter /FlateDecode /Length ${z.length} >>\nstream\n${z}\nendstream`};
  add("<< /Type /Catalog /Pages 2 0 R >>");add("");
  const fonts=["Helvetica","Helvetica-Bold","Helvetica-Oblique","Helvetica-BoldOblique"].map((n,i)=>`/F${i} ${add(`<< /Type /Font /Subtype /Type1 /BaseFont /${n} /Encoding /WinAnsiEncoding >>`)} 0 R`).join(" ");
  const X=[],seen=new Map();
  for(const m of o.imgs){const src=m.e.currentSrc||m.e.src;
    if(/logo-black\.(svg|png)/.test(src)){const L=await logo();if(!seen.has("logo"))seen.set("logo",add(await stream(`/Type /XObject /Subtype /Form /BBox [${L.vb[0]} ${L.vb[1]} ${L.vb[0]+L.vb[2]} ${L.vb[1]+L.vb[3]}]`,L.s)));m.id="L";m.vb=L.vb;continue}
    if(!seen.has(src)){let id=0;try{const e=m.e,k=Math.min(1,1600/e.naturalWidth),cv=canvas(e.naturalWidth*k,e.naturalHeight*k);cv.getContext("2d").drawImage(e,0,0,cv.width,cv.height);const p=await pixels(cv),q=p.a?add(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${p.a.length} >>\nstream\n${p.a}\nendstream`):0;
        id=add(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Interpolate true ${q?`/SMask ${q} 0 R `:""}/Filter /FlateDecode /Length ${p.rgb.length} >>\nstream\n${p.rgb}\nendstream`);X.push(`/I${id} ${id} 0 R`)}catch(e){console.warn("docpdf picture",e)}seen.set(src,id)}
    m.id=seen.get(src)}
  for(const m of o.scripts){const z=4,cv=canvas(m.w*z+40,m.h*z),g=cv.getContext("2d");g.font=m.font;g.fillStyle=m.c;g.textBaseline="middle";g.fillText(m.t,8,cv.height/2);const p=await pixels(cv),q=add(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${(p.a||"").length} >>\nstream\n${p.a||""}\nendstream`);
    m.id=add(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Interpolate true /SMask ${q} 0 R /Filter /FlateDecode /Length ${p.rgb.length} >>\nstream\n${p.rgb}\nendstream`);X.push(`/I${m.id} ${m.id} 0 R`);m.pw=cv.width/z}
  if(seen.has("logo"))X.push(`/Lg ${seen.get("logo")} 0 R`);
  const ms=canvas(1,1).getContext("2d"),kids=[];ms.fontKerning="none";
  for(const [a,b] of pages(o,room)){const Y=y=>f(PH-TOP-(y-a)*s),x=v=>f(v*s),inn=(y,h)=>y>=a-1&&y+Math.min(h,2)<=b+1;let t="";
    o.rects.forEach(r=>{const y0=Math.max(r.y,a),y1=Math.min(r.y+r.h,b,a+room);if(y1<=y0||r.y>=b-0.5&&r.h<4)return;t+=`${r.c} rg ${x(r.x)} ${Y(y1)} ${x(r.w)} ${f((y1-y0)*s)} re f\n`});
    o.dots.forEach(d=>{if(inn(d.y,1))t+=dot(d.x*s,PH-TOP-(d.y-a)*s,d.r*s,d.c)});
    o.imgs.forEach(m=>{if(!m.id||!inn(m.y,m.h))return;if(m.id==="L"){const k=m.w*s/m.vb[2],kh=m.h*s/m.vb[3];t+=`q ${f4(k)} 0 0 ${f4(-kh)} ${f(m.x*s-m.vb[0]*k)} ${f(PH-TOP-(m.y-a)*s+m.vb[1]*kh)} cm /Lg Do Q\n`}else t+=`q ${x(m.w)} 0 0 ${x(m.h)} ${x(m.x)} ${Y(m.y+m.h)} cm /I${m.id} Do Q\n`});
    o.scripts.forEach(m=>{if(inn(m.y,m.h))t+=`q ${x(m.pw)} 0 0 ${x(m.h)} ${x(m.x-2)} ${Y(m.y+m.h)} cm /I${m.id} Do Q\n`});
    o.words.forEach(w=>{if(!inn(w.y,w.h))return;const base=w.y+(w.h-w.size*1.117)/2+w.size*0.905;if(MARK.test(w.t)){t+=mark(w.t,w.x*s,PH-TOP-(base-a)*s,w.size*s,w.c)+"0 J 0 j\n";return}
      const tx=bytes(w.t);if(!tx)return;let z=100;if(w.w){ms.font=`${w.it?"italic ":""}${w.bold?"bold ":""}100px Arial,Helvetica,sans-serif`;const nat=ms.measureText(tx.replace(/[\x80-\x9f]/g,"x")).width*w.size/100;if(nat&&!/[\x80-\x9f]/.test(tx))z=Math.max(80,Math.min(120,w.w/nat*100))}
      t+=`BT ${w.c} rg /F${(w.bold?1:0)+(w.it?2:0)} ${f(w.size*s)} Tf ${f(z)} Tz ${x(w.x)} ${Y(base)} Td (${safe(tx)}) Tj ET\n`;
      if(w.u)t+=`${w.c} rg ${x(w.x)} ${Y(base+w.size*0.16)} ${x(w.w)} ${f(Math.max(0.35,w.size*s*0.06))} re f\n`;if(w.st)t+=`${w.c} rg ${x(w.x)} ${Y(base-w.size*0.28)} ${x(w.w)} ${f(Math.max(0.35,w.size*s*0.06))} re f\n`});
    const c=add(await stream("",t));kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << ${fonts} >> /XObject << ${X.join(" ")} >> >> /Contents ${c} 0 R >>`))}
  obj[1]=`<< /Type /Pages /Count ${kids.length} /Kids [${kids.map(k=>k+" 0 R").join(" ")}] >>`;
  const info=add(`<< /Title (${safe(bytes(o.title||"Document"))}) /Author (Elite Furniture Moving) >>`);
  let out="%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";const at=obj.map((q,i)=>{const p=out.length;out+=`${i+1} 0 obj\n${q}\nendobj\n`;return p}),xr=out.length;
  out+=`xref\n0 ${obj.length+1}\n0000000000 65535 f \n${at.map(p=>String(p).padStart(10,"0")+" 00000 n \n").join("")}trailer\n<< /Size ${obj.length+1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xr}\n%%EOF`;
  return new Blob([Uint8Array.from(out,c=>c.charCodeAt(0))],{type:"application/pdf"})}
const f4=n=>(Math.round(n*100000)/100000).toString();

window.crmDocPdf=async(html,opt)=>{const F=(FORMAT[String((opt||{}).tpl||"").slice(0,8)]||STD).slice();
  /* paper and margins picked in the document editor (Layout Settings) win */
  if(/^legal$/i.test((opt||{}).paper||""))F[0]=LEGAL;else if(/^letter$/i.test((opt||{}).paper||""))F[0]=LETTER;
  if((opt||{}).margins){const m={thin:15,normal:40}[String(opt.margins).toLowerCase()];if(m)F[2]=m}
  let W=Math.round(PW/F[1]),fr;
  try{fr=await layout(html,W,F[2]/F[1]);let d=fr.contentDocument;
    /* a table wider than the page makes the whole page a little smaller, the way Smart Moving's PDF maker does */
    const over=d.documentElement.scrollWidth;if(over>W+2){W=Math.min(over,Math.round(W*1.6));fr.style.width=W+"px";await new Promise(r=>setTimeout(r,30))}
    let o=collect(d);if(!o.words.length)throw new Error("The document came out empty.");
    /* a few lines alone on one more page: the page is drawn a little smaller (16% at most) when that saves the page */
    const count=(x,w)=>pages(x,(F[0]-TOP-BOTTOM)*w/PW).length,n=count(o,W);
    if(n>1)for(const k of [1.03,1.06,1.09,1.12,1.16]){const w=Math.round(W*k);fr.style.width=w+"px";d.querySelector(".page").style.padding=`0 ${F[2]*w/PW}px`;await new Promise(r=>setTimeout(r,20));const x=collect(d);if(count(x,w)<n){o=x;W=w;break}}
o.title=(opt||{}).title;return await build(o,F,W)}finally{if(fr)fr.remove()}};
})();
