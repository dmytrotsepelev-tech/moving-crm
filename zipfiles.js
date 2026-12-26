/* One ZIP from several files, made in the browser (Dec 26, 2026). Files are stored as they are, because photos and PDFs do not get smaller.
   crmZip(files) takes [{name, blob}] and gives back a Blob; crmSaveBlob(blob, name) saves it. Used by Files & Photos (jobtabs.js). */
(function(){
"use strict";
const T=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;T[n]=c>>>0}
const crc=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=T[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0};
/* names safe on Windows and Mac, and never twice the same */
function names(L){const used=new Set();return L.map(f=>{const n=String(f.name||"file").replace(/[\\/:*?"<>|\u0000-\u001f]/g,"_").replace(/^\.+/,"_").trim().slice(0,120)||"file",i=n.lastIndexOf("."),a=i>0?n.slice(0,i):n,x=i>0?n.slice(i):"";
  let t=n,k=2;while(used.has(t.toLowerCase()))t=`${a} (${k++})${x}`;used.add(t.toLowerCase());return t})}
window.crmZip=async L=>{const N=names(L),parts=[],dir=[],enc=new TextEncoder(),d=new Date(),tm=d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1,dt=(d.getFullYear()-1980)<<9|(d.getMonth()+1)<<5|d.getDate();let off=0,dl=0;
  for(let i=0;i<L.length;i++){const b=new Uint8Array(await L[i].blob.arrayBuffer()),nm=enc.encode(N[i]),c=crc(b);
    if(off+b.length>4e9)throw new Error("These files are too big for one ZIP. Pick fewer.");
    const h=new DataView(new ArrayBuffer(30));[[0,0x04034b50,4],[4,20,2],[6,0x0800,2],[8,0,2],[10,tm,2],[12,dt,2],[14,c,4],[18,b.length,4],[22,b.length,4],[26,nm.length,2],[28,0,2]].forEach(([o,v,s])=>s===4?h.setUint32(o,v,true):h.setUint16(o,v,true));
    const e=new DataView(new ArrayBuffer(46));[[0,0x02014b50,4],[4,20,2],[6,20,2],[8,0x0800,2],[10,0,2],[12,tm,2],[14,dt,2],[16,c,4],[20,b.length,4],[24,b.length,4],[28,nm.length,2],[42,off,4]].forEach(([o,v,s])=>s===4?e.setUint32(o,v,true):e.setUint16(o,v,true));
    parts.push(h.buffer,nm,L[i].blob);dir.push(e.buffer,nm);off+=30+nm.length+b.length;dl+=46+nm.length}
  const z=new DataView(new ArrayBuffer(22));z.setUint32(0,0x06054b50,true);z.setUint16(8,L.length,true);z.setUint16(10,L.length,true);z.setUint32(12,dl,true);z.setUint32(16,off,true);
  return new Blob([...parts,...dir,z.buffer],{type:"application/zip"})};
window.crmSaveBlob=(b,n)=>{const a=document.createElement("a"),u=URL.createObjectURL(b);a.href=u;a.download=n;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)};
})();
