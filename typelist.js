/* Type or paste a list (Dec 26, 2026): Inventory, "Type or paste a list". Like the item recognition of Supermove and Yembo, but plain rules in the browser: nothing is sent to anybody.
   "queen bed, 2 nightstands, couch, dining table and 6 chairs, 55 inch tv, 15 boxes" becomes items of our own catalog with their cubic feet. The person checks the list first:
   a size nobody mentioned is the one our salespeople used most, marked "size not said", and can be changed. Words we cannot place stay visible, never dropped quietly.
   A bed is a frame and a mattress with box spring, as our salespeople enter it. */
(function(){
"use strict";
if(typeof ACT==="undefined"||!window.crmInv||!window.crmInv.add)return;
const E=s=>esc(s==null?"":String(s)),I=window.crmInv,N=I.N;
const NUM={a:1,an:1,one:1,single:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,fifteen:15,twenty:20,thirty:30,forty:40,fifty:50,pair:2,dozen:12};
/* [words, name in the catalog, size when nobody said one, room] */
const SYN=[
 [/\b(mattress(es)? (and|&|\+|with|w\/?) box ?springs?|box ?springs? (and|&|\+) mattress(es)?)\b/,"Mattress & Box Spring","Queen","Bedroom"],
 [/\bbunk ?beds?\b/,"Bunk Bed","","Kids Room"],[/\b(sofa ?beds?|sleeper sofas?|pull ?out (couch|sofa)(es|s)?|sleeper)\b/,"Sofa Bed","","Living Room"],[/\bday ?beds?\b/,"Daybed","","Bedroom"],[/\bmurphy beds?\b/,"Murphy Bed","","Bedroom"],[/\btoddler('?s)? beds?\b/,"Toddler's Bed","","Kids Room"],[/\b(kids?|child(ren)?)('?s)? beds?\b/,"Children's Bed","","Kids Room"],[/\bcaptain'?s beds?\b/,"Captains Bed","","Bedroom"],
 [/\bsofa chairs?\b/,"Arm Chair","","Living Room"],[/\bmetal (bed )?frames?\b/,"Metal Bed Frame, Collapsible","","Bedroom"],[/\bfuton/,"Futon and Mattress","Full","Living Room"],[/\bbed ?frames?\b/,"Wood Bed Frame","","Bedroom"],[/\bbox ?springs?\b/,"Box Spring","Queen","Bedroom"],[/\bmattress/,"Mattress","Queen Size","Bedroom"],[/\bheadboards?\b/,"Headboard","","Bedroom"],[/\bbeds?\b(?! ?room)/,"BED","Queen","Bedroom"],
 [/\b(night ?stands?|bed ?side tables?|night tables?)\b/,"Nightstand","","Bedroom"],[/\b(dressers?|chests? of drawers|bureaus?)\b/,"Dresser","approx 5' x 5'","Bedroom"],[/\b(armoires?)\b/,"Armoire","approx 4' x 8'","Bedroom"],[/\bwardrobe box/,"Wardrobe Box","","Other"],[/\bwardrobes?\b/,"Wardrobe Closet","","Bedroom"],[/\b(vanity|vanities|makeup table)\b/,"Vanity","","Bedroom"],
 [/\b(patio|outdoor) (couch|sofa|loveseat)/,"Outdoor Sofa","Loveseat","Outdoor"],[/\b(patio|outdoor) (dining )?tables?\b/,"Outdoor Table","Seats 4","Outdoor"],[/\b(patio|outdoor|lawn) chairs?\b/,"Outdoor Chair","","Outdoor"],
 [/\blove ?seats?\b/,"Sofa","Loveseat","Living Room",1],[/\b(sectionals?|l[- ]shaped? (couch|sofa)|(couch|sofa) sectional)\b/,"Sofa","4 Seater Sectional","Living Room"],[/\b(couch|couches|sofas?)\b/,"Sofa","3 Seater","Living Room"],[/\brecliners?\b/,"Recliner Chair","","Living Room"],[/\b(arm ?chairs?|accent chairs?|side chairs?|lounge chairs?|living room chairs?)\b/,"Arm Chair","","Living Room"],[/\bottomans?\b/,"Ottoman","approx 2' x 2' x 2'","Living Room"],
 [/\b(tv|television|entertainment) (stands?|consoles?|units?|tables?)\b/,"TV Stand","6' or longer","Living Room"],[/\bentertainment cent(er|re)s?\b/,"Entertainment Center","approx 4' long","Living Room"],[/\b(tvs?|televisions?|flat ?screens?)\b/,"Flat Panel TV","Over 55 Inch","Living Room"],[/\bcoffee tables?\b/,"Coffee Table","5' x 3' or larger","Living Room"],[/\bend tables?\b/,"End Table","approx 2' x 2'","Living Room"],[/\bside tables?\b/,"Side Table","approx 2' x 2'","Living Room"],[/\b(standing lamps?|floor lamps?)\b/,"Floor Lamp","approx 7' tall","Living Room"],[/\blamps?\b/,"Table Lamp","approx 2' x 2' x 2'","Living Room"],[/\b(rugs?|carpets?)\b/,"Rug","4' long rolled","Living Room"],
 [/\b(book ?cases?|book ?shel(f|ves?)|shel(f|ves|ving)( units?)?)\b/,"Bookcase","approx 4' x 6'","Living Room"],[/\bmirrors?\b/,"Mirror","approx 2.5' x 5'","Bedroom"],[/\bpaintings?\b/,"Painting","approx 2.5' x 4'","Living Room"],[/\b(pictures?|art ?work|wall art)\b/,"Picture","approx 2.5' x 4'","Living Room"],[/\b(fish ?tanks?)\b/,"Aquarium","","Living Room"],
 [/\b(baby grand)\b/,"Baby Grand Piano","","Living Room"],[/\bgrand pianos?\b/,"Grand Piano","","Living Room"],[/\bpianos?\b/,"Upright Piano","","Living Room"],
 [/\b(dining|dinner)( room)? chairs?\b/,"Dining Chair","","Dining Room"],[/\b(dining|dinner)( room)? (tables?|sets?)\b/,"Dining Table","Seats 4","Dining Room"],[/\b(china (cabinets?|hutch)|hutch(es)?|curios?( cabinets?)?)\b/,"China Cabinet","approx 3' x 7' tall","Dining Room"],[/\b(bar ?stools?|counter ?stools?|stools?)\b/,"Bar Stool","","Kitchen"],[/\bkitchen tables?\b/,"Kitchen Table","","Kitchen"],[/\bkitchen chairs?\b/,"Kitchen Chair","","Kitchen"],
 [/\bmini ?(refrigerators?|fridges?)\b/,"Refrigerator","Mini","Kitchen",1],[/\bwine (refrigerators?|fridges?|coolers?)\b/,"Refrigerator","Wine","Kitchen",1],[/\b(refrigerators?|fridges?)\b/,"Refrigerator","approx 6.5' tall","Kitchen"],[/\bfreezers?\b/,"Chest Freezer","","Kitchen"],[/\b(stoves?|ovens?|ranges?)\b(?<!toaster ovens?)/,"Oven","","Kitchen"],[/\bwashers?\b(?!\/)|\bwashing machines?\b/,"Washing Machine","","Other"],[/\bdryers?\b/,"Dryer","","Other"],[/\bmicrowaves?\b/,"Microwave","","Kitchen"],[/\bvacuums?\b/,"Vacuum Cleaner","","Other"],
 [/\b(office|desk|computer|gaming) chairs?\b/,"Office Chair","","Office"],[/\b(gaming desks?)\b/,"Gaming Desk","","Office"],[/\b(computer |office |writing |standing )?desks?\b/,"Desk","approx 6' x 2.5'","Office"],[/\b(file|filing) ?cabinets?\b/,"File Cabinet","2 Drawer Vertical","Office"],[/\b(computer |pc )?(monitors?)\b|\b(computer|pc) screens?\b/,"Monitor","approx 3' x 1.5'","Office"],[/\bprinters?\b/,"Printer","approx 1.5' cube","Office"],[/\b(computers?|pcs?|desktops?)\b/,"Computer","Medium","Office"],
 [/\b(bikes?|bicycles?)\b(?! rack)/,"Bicycle","","Other"],[/\b(peloton( bikes?)?|(exercise|stationary|spin) bikes?)\b/,"Exercise Bike","","Other"],[/\bweight bench(es)?\b/,"Workout Bench ","","Other"],[/\b(grills?|bbqs?|barbecues?)\b/,"Grill","approx 3.5' long","Outdoor"],[/\b(plants?|trees?)\b(?<!cat trees?)/,"Plant","under 4' tall","Outdoor"],[/\bcat trees?\b/,"Cat Tree","Medium","Other"],[/\bladders?\b/,"Ladder","Medium","Other"],[/\btool ?box(es)?\b/,"Tool Box","","Other"],[/\bgolf (clubs?|bags?)\b/,"Golf Bag","","Other"],[/\bcribs?\b/,"Crib","","Kids Room"],[/\bstrollers?\b/,"Stroller","","Kids Room"],[/\bfans?\b/,"Fan","Standing","Other"],[/\b(ac|a\/c) units?\b/,"Air Conditioner","approx 1.5' x 1.5' x 4'","Other"],
 [/\b(suit ?cases?|luggage)\b/,"Suitcase","","Other"],[/\b(bins?|totes?|tubs?|plastic containers?|storage containers?)\b(?<!toy bins?)/,"Plastic Bin","approx 3' x 2' x 2'","Other"],[/\b(small|book) box(es)?\b/,"Small Box","","Other"],[/\b(large|big) box(es)?\b/,"Large Box","","Other"],[/\bbox(es)?\b/,"Medium Box","","Other"],[/\b(trash|garbage|plastic) bags?\b/,"Trash Bag","small","Other"],[/\bfolding tables?\b/,"Folding Table","","Other"],[/\bfolding chairs?\b/,"Folding Chair","","Other"],
 [/\btables?\b/,"Table","Medium (approx 4' x 2')","Other"],[/\bchairs?\b/,"Dining Chair","","Dining Room"]];
const ROOM=/^(?:the |in (?:the )?)?((?:master|main|guest|second|third|kids?'?s?|front|back|\d+(?:st|nd|rd)?)? ?(?:bed ?rooms?|living ?room|family ?room|dining ?room|kitchen|office|garage|patio|balcony|storage(?: unit)?|laundry(?: room)?|bath ?room|hallway|closet|den|nursery|play ?room|basement|attic|outdoors?|yard|back ?yard)(?: ?#?\d+)?)$/;
const cap=s=>s.replace(/(^|\s)[a-z]/g,m=>m.toUpperCase()).replace("Livingroom","Living Room").replace("Bed Room","Bedroom");
const one=w=>w.replace(/(ch|sh|ss|x)es$/,"$1").replace(/ies$/,"y").replace(/([^s])s$/,"$1"),toks=s=>String(s).toLowerCase().replace(/[^a-z0-9 ]+/g," ").split(/\s+/).filter(Boolean).map(one);
let CAT=null,FAM=null,EXACT=[];
async function ready(){if(FAM)return;CAT=await I.cat();if(!CAT.items.length)throw new Error("The item list did not load");FAM=new Map();CAT.items.forEach(i=>{const k=i.n;if(!FAM.has(k))FAM.set(k,[]);FAM.get(k).push(i)});FAM.forEach(L=>L.sort((a,b)=>a.v-b.v));
  /* catalog names SYN does not know, said word for word: "treadmill", "massage chair", "grandfather clock" */
  EXACT=[...FAM.keys()].map(n=>n.trim()).filter(n=>/^[A-Za-z][A-Za-z ]+$/.test(n)&&(n.includes(" ")||n.length>7)&&!SYN.some(y=>y[0].test(n.toLowerCase())&&!/chair|table|fan|plant/i.test(n))&&!SYN.some(y=>y[1].trim()===n)).sort((a,b)=>b.length-a.length).map(n=>[new RegExp("\\b"+n.toLowerCase().replace(/s$/,"").replace(/ /g,"[- ]?")+"s?\\b"),[...FAM.keys()].find(k=>k.trim()===n),"",roomFor(FAM.get([...FAM.keys()].find(k=>k.trim()===n))[0])])}
/* the size somebody said, or null */
function size(base,L,s){const by=re=>L.find(i=>re.test(i.d||""));let m;
  if(L.length<2)return L[0];
  if(/Mattress/.test(base)){if(/\b(cal(ifornia)?|eastern|grand) ?king\b/.test(s))return by(/grand king/i)||by(/king/i);m=s.match(/\b(king|queen|full|double|twin|single)\b/);return m?by(new RegExp({double:"full",twin:"single"}[m[1]]||m[1],"i")):null}
  if(/TV$/.test(base)){m=s.match(/\b(\d{2})\b ?(?:"|”|''|in\b|inch|-inch)?/);if(!m)return null;const n=+m[1];return n<32?by(/under 32/i):n<=45?by(/32 to 45/i):n<=55?by(/46 to 55/i):by(/over 55/i)}
  if(/Sofa/.test(base)){const c=/sectional|l[- ]shape/.test(s);m=s.match(/\b(\d)[- ]?(?:seat|person|piece|pc)/);if(m){const n=+m[1];return c?(n>5?by(/8 seater/i):by(/4 seater sectional/i)):n<=2?by(/loveseat/i):n===3?by(/3 seater/i):L.find(i=>/^4 Seater$/.test(i.d))||by(/3 seater/i)}if(c&&/\b(large|big|huge)\b/.test(s))return by(/8 seater/i);return null}
  if(/Table/.test(base)&&by(/seats/i)){m=s.match(/\b(?:seats?|for|x) ?(\d+)\b|\b(\d+)[- ]?(?:seat|person|people|top)/);if(m){const n=+(m[1]||m[2]);return n<=4?by(/seats 4/i):n<=6?by(/seats 6/i):by(/seats 8/i)}return null}
  if(base==="File Cabinet"){m=s.match(/\b([24])[- ]?drawer/);return m?by(new RegExp("^"+m[1]+" drawer "+(/lateral/.test(s)?"lateral":"vertical")+"$","i")):null}
  m=s.match(/\b(\d+(?:\.\d+)?) ?(?:'|’|ft\b|feet|foot|-foot)/);if(m){const f=+m[1],d=L.map(i=>[Math.abs(parseFloat((i.d||"").replace(/^[^\d]*/,""))-f),i]).filter(x=>x[0]===x[0]).sort((a,b)=>a[0]-b[0]);if(d.length)return d[0][1]}
  if(/\b(small|little|short|tiny)\b/.test(s))return by(/^small|under|less|runner/i)||L[0];if(/\b(large|big|huge|tall|long)\b/.test(s))return by(/^large/i)||L[L.length-1];if(/\bmedium\b/.test(s))return by(/^medium/i)||L[Math.floor(L.length/2)];
  return null}
const pick=(base,def,s,sure)=>{const L=FAM.get(base);if(!L)return null;const got=size(base,L,s),d=got||L.find(i=>i.d===def)||L[0];return {it:d,fam:L,guess:!got&&!sure&&L.length>1}};
/* "Bedroom" goes into the job's first bedroom when it has one */
const mine=n=>{const L=(EST.rooms||[]).map(r=>r.name),f=x=>String(x).toLowerCase().trim();return L.find(x=>f(x)===f(n))||L.find(x=>f(x).startsWith(f(n)))||n};
const roomFor=i=>{const t=CAT.rooms.filter(r=>r.cats.some(c=>c.ids.includes(i.id))).map(r=>r.name);return t.includes("Other")?"Other":t[0]||"Other"};
function qty(s){let m,sure=true,q=0,t=s.replace(/^\s*(?:and|&|\+|with|plus|also|have|has|i have|we have|there(?:'s| is| are)|about|around|approximately|approx\.?|maybe|roughly|~|my|our|the|some)\s+/g,"").replace(/^(?:about|around|maybe|roughly|~)\s*/,"");
  if((m=t.match(/^(\d+) ?(?:-|–|to|or) ?(\d+)(?![\d'"”])\s+/))&&+m[2]>+m[1]){q=+m[2];sure=false;t=t.slice(m[0].length)}
  else if((m=t.match(/^(\d+)\+? ?x? (?!(?:inch|in|ft|feet|foot|seat|seater|person|drawer|piece|pc|shelf|door)\b)/))){q=+m[1];t=t.slice(m[0].length)}
  else if((m=t.match(/^(?:a )?(couple|pair)(?: of)?\s+/))){q=2;t=t.slice(m[0].length)}
  else if((m=t.match(/^(?:a )?(few|several|bunch of|lots? of|many)\s+/))){q=m[1]==="few"?3:5;sure=false;t=t.slice(m[0].length)}
  else if((m=t.match(/^([a-z]+)\s+/))&&NUM[m[1]]&&!(m[1]==="single"&&/^single (bed|mattress)/.test(t))){q=NUM[m[1]];t=t.slice(m[0].length)}
  if(!/\btvs? \d+$/.test(t)&&(m=t.match(/(?:^|\s)[x×(] ?(\d+)\)?\s*$|\s-\s*(\d+)$|\s(\d+)$/))&&!q){q=+(m[1]||m[2]||m[3]);t=t.slice(0,m.index)}
  return {q:q||1,sure,t:t.trim()}}
/* "1 bed 1 crib 1 sofa coffee table tv": several things with no commas */
function pieces(s){const L=s.split(/(?<=[a-z)"'])\s+(?=\d+ (?!(?:inch|in|ft|feet|foot|seat|seater|person|people|drawer|piece|pc|shelf|door)\b)[a-z])/),out=[];
  L.forEach(x=>{const T=toks(x);let ends=[],mask=x;const whole=[...FAM.keys()].some(n=>{const k=toks(n);return k.length>1&&k.length>=T.length-1&&k.every(w=>T.includes(w))});
    if(!whole)for(let g=0;g<8;g++){let m=null;for(const y of SYN){m=mask.match(y[0]);if(m)break}if(!m)break;ends.push(m.index+m[0].length);mask=mask.slice(0,m.index)+"~".repeat(m[0].length)+mask.slice(m.index+m[0].length)}
    if(ends.length<2)return out.push(x);ends.sort((a,b)=>a-b);let at=0;ends.forEach((e,i)=>{out.push(x.slice(at,i===ends.length-1?x.length:e).trim());at=e})});
  return out}
/* text -> rows {n,q,it,fam,guess,room,said} or {miss} */
function parse(text){let room="",last=null;const out=[];
  const src=String(text||"").toLowerCase().replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/washer ?(?:\/|&|and|\+) ?dryer( combo)?/g,(m,c)=>c?"washer/dryer combo":"washer, dryer").replace(/(mattress(?:es)?) and (box ?springs?)/g,"$1 & $2").replace(/\btv'?s\b/g,"tvs");
  src.split(/\r?\n|;|•|\*|\.(?=\s|$)/).forEach(line=>{let h=line.match(/^\s*([^:]{3,30}):\s*(.*)$/);if(h&&ROOM.test(h[1].trim())){room=cap(h[1].trim());line=h[2]}
    line.split(/,|\s(?:and|&(?! box)|\+|plus|with)\s(?!box)/).forEach(raw=>{let s=raw.replace(/^[\s\-–·>()]+|[\s().!?-]+$/g,"").replace(/\s+/g," ");if(!s||/^(and|etc|thanks?|thank you|hi|hello|that's (it|all)|i think|(we|i) have|there (is|are)|please)$/.test(s))return;
      if(ROOM.test(s)){room=cap(s.replace(/^(the|in the|in) /,""));return}
      if(/^(no|not|without|don'?t|won'?t|zero|0)\b/.test(s)){out.push({miss:raw.trim(),no:true});return}
      pieces(s).forEach(raw=>{const Q=qty(raw),t=Q.t;let base=null,def="",rm="",sure=false;
      const cm=t.match(/^(?:matching )?chairs?$/);if(cm&&last&&/Dining Table|Kitchen Table|Outdoor Table/.test(last.it.n)){base=last.it.n==="Dining Table"?"Dining Chair":last.it.n==="Kitchen Table"?"Kitchen Chair":"Outdoor Chair";rm=last.rm;
        if(last.guess&&last.fam.length>1){const f=last.fam.find(i=>i.d===(Q.q<=4?"Seats 4":Q.q<=6?"Seats 6":"Seats 8"));if(f){last.it=f;last.guess=false}}}
      if(!base){const T=toks(t);let best=null;FAM.forEach((L,n)=>{const k=toks(n);if(k.length&&k.every(w=>T.includes(w))&&(!best||k.length>best[1]))best=[n,k.length]});
        const S=SYN.find(x=>x[0].test(t));
        /* two or more words of a catalog name beat a general word like "chair" */
        if(best&&best[1]>1&&!(S&&(S[1]==="BED"||t.match(S[0])[0].split(/\s+/).length>=best[1]))||best&&!S)base=best[0];else if(S){base=S[1];def=S[2];rm=S[3];sure=!!S[4]}
        if(S&&base===best?.[0]&&S[1]===base){def=S[2];rm=S[3]}}
      if(!base){if(t&&!/^((we|i) have|also|and)$/.test(t))out.push({miss:raw.trim(),q:Q.q});return}
      const add=(b,d,sr)=>{const p=pick(b,d,t,sr);if(!p)return null;const r={...p,q:Q.q,room:room||"",rm:rm||roomFor(p.it),said:raw.trim(),qs:Q.sure};out.push(r);return r};
      if(base==="BED"){last=add("Mattress & Box Spring","Queen",false);const f=add("Wood Bed Frame","",true);if(f)f.guess=false}else last=add(base,def,sure)||last})})});
  return out}
/* Free speech: a call or a text message. Finds the things we know, the words around each one, and leaves out what the customer says is not going.
   Our own speech is in a call too ("we disassemble the beds"), so nothing from here is ever added without a tick */
const NOISE=[/mattress (bags?|covers?|protectors?)/g,/\b(price |cost )?rang(e|es|ing)\b/g,/\b(one|two|three|four|five|\d)?[- ]?beds?,? ?(and )?(one|two|three|\d)?[- ]?baths?\b/g,/\b(one|two|three|four|five|\d)[- ]beds? (apartment|house|home|unit|place|condo|town ?(home|house))/g,/\bbox (truck|cutter)s?\b/g,/\b(mail|voice ?mail|in|drop) ?box(es)?\b/g,/\b(dis|re)?assembl\w*[^.?!,]{0,60}/g,/\b(take|put|taking|putting) (apart|together)[^.?!,]{0,40}/g,/\bcomputer generated\b/g,/\b(picture|photo)s?\b/g,/\bon the table\b/g,/\b(family|decision) tree\b/g,/\bbig fan\b/g,/\bmonitored\b/g,/\bdesktop\b/g,/\bcube\b/g];
const QW="(\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|(?:a )?couple(?: of)?|(?:a )?few|several)";
function scan(text){let s=String(text||"").toLowerCase().replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g," ").replace(/\b(king|queen|full|twin)[- ]?sized?\b/g,"$1"),raw=s;const hide=(m)=>"~".repeat(m.length);
  s=s.replace(/washer ?(?:\/|&|and|\+|,)? ?dryer/g,m=>"washer ,"+" ".repeat(Math.max(0,m.length-14))+"dryer".padStart(Math.min(6,m.length-8)));if(s.length!==raw.length)s=raw;NOISE.forEach(x=>{s=s.replace(x,hide)});
  const hits=[];let mask=s;for(const y of EXACT.concat(SYN)){const g=new RegExp(y[0].source,"g");mask=mask.replace(g,(m,...a)=>{const at=a.find(x=>typeof x==="number");hits.push({y,m,at});return hide(m)})}
  const M=new Map();hits.sort((a,b)=>a.at-b.at).forEach(h=>{const pre=mask.slice(Math.max(0,h.at-45),h.at).replace(/^.*[.?!,;~]/,""),post=s.slice(h.at+h.m.length,h.at+h.m.length+70);
    if(/\b(no|not|without|don'?t (have|need|want)( a| any)?|isn'?t|won'?t|sold|selling|sell|donat\w+|leaving|getting rid of|throw\w*)( \w+){0,2} ?$/.test(pre)||/^[^.!?]{0,45}\? ?(no\b|nope|none|nah)/.test(post)||/^ (is|are|will be|gets?) (staying|not (going|coming)|gone|sold|thrown)/.test(post))return;
    let q=1,m=pre.match(new RegExp("\\b"+QW+" ?(?:to |or |- ?)"+QW+"( [a-z'-]+){0,2} ?$"));const val=w=>/couple/.test(w)?2:/few/.test(w)?3:/several/.test(w)?5:NUM[w]||+w||1;
    if(m)q=val(m[2]);else if((m=pre.match(new RegExp("\\b"+QW+"( [a-z'-]+){0,3} ?$"))))q=val(m[1]);
    if(/tv/i.test(h.y[1])&&q>9||!/box|bin|bag/i.test(h.y[1])&&q>24)q=1;
    let base=h.y[1];if(/^(Mattress|Box Spring|Wood Bed Frame|Mattress & Box Spring)$/.test(base))base="BED";
    const near=pre.split(" ").slice(-4).join(" ")+h.m+post.replace(/[.?!,;~].*$/,"").split(" ").slice(0,3).join(" "),fam=base==="BED"?"Mattress & Box Spring":base,L=FAM.get(fam);if(!L)return;
    const sz=size(fam,L,near)||null,got=L.length>1&&sz,def=base==="BED"?"Queen":h.y[2],k=base+"|"+(h.y[4]?def:got?sz.id:""),it=got||(L.find(i=>i.d===def)||L[0]);
    const said=raw.slice(Math.max(0,h.at-55),h.at+h.m.length+45).replace(/^\S*\s/,"").replace(/\s\S*$/,""),o=M.get(k);if(o){o.q=Math.max(o.q,q);o.n++}else M.set(k,{base,it,fam:L,q,guess:!got&&!h.y[4]&&L.length>1,rm:h.y[3],said,word:h.m,n:1,room:"",qs:true})});
  /* "a bed ... the king bed": the one without a size is the same one */
  [...M.keys()].forEach(k=>{const [b,z]=k.split("|");if(!z&&[...M.keys()].some(x=>x!==k&&x.startsWith(b+"|")))M.delete(k)});
  if(M.size>2&&M.has("Table|"))M.delete("Table|");
  return [...M.values()]}
const LIKE=[[/^BED$|Bed$|Futon|Mattress/,/bed|mattress|futon/i],[/Box$/,/\bbox|dishpack/i],[/^(Dining|Kitchen|Folding|Arm|Office|Recliner) ?Chair$/,/chair|sofa set/i],[/^Table$/,/table/i],[/Sofa/,/sofa|couch|sectional|loveseat/i],[/TV Stand|Entertainment/,/tv stand|entertainment|credenza|console/i],[/TV$/,/tv\b(?! stand)/i],[/Dresser|Armoire|Wardrobe Closet/,/dresser|armoire|wardrobe closet|drawer|chest/i],[/End Table|Side Table|Nightstand/,/end table|side table|nightstand|night table/i],[/Wash|Dryer/,/wash|dryer/i],[/Desk/,/desk/i],[/Bookcase/,/book|shel/i],[/Plastic Bin/,/bin|tote/i],[/Lamp/,/lamp/i],[/Refrigerator/,/refrigerator/i]];
const onList=b=>{const l=LIKE.find(x=>x[0].test(b)),re=l?l[1]:new RegExp(b.trim().split(" ").pop().replace(/[^\w]/g,"."),"i");return (EST.rooms||[]).some(r=>(r.items||[]).some(i=>(N(i.q)>0||N(i.ng)>0)&&re.test(i.n)))};
/* what the customer wrote to us, newest first */
function said(){const L=[];((P&&P.comms)||[]).forEach(c=>{if(c.text&&/inbound/i.test(c.direction||"")&&c.channel!=="call")L.push({at:c.at,k:"Text",t:c.text})});((P&&P.sm)||[]).forEach(c=>{if(c.body&&/inbound/i.test(c.direction||"")&&/text|email/.test(c.kind))L.push({at:c.at,k:c.kind==="email"?"Email":"Text",t:String(c.body).replace(/<[^>]*>/g," ")})});
  ((P&&P.opp&&TL.callsFor===P.opp.id&&TL.calls)||[]).forEach(c=>L.push({at:c.at,k:"Call",t:c.text}));return L.sort((a,b)=>String(b.at).localeCompare(String(a.at)))}
function mentioned(){const M=new Map();said().forEach(m=>scan(m.t).forEach(r=>{const k=r.base+"|"+(r.guess?"":r.it.id),o=M.get(k);if(!o)M.set(k,{...r,src:m.k+" "+sdate(m.at)});else o.q=Math.max(o.q,r.q)}));
  const L=[...M.values()];return L.filter(r=>!onList(r.base)&&!(r.guess&&L.some(x=>x!==r&&x.base===r.base&&!x.guess)))}
/* the line on the Inventory page: things the customer named that are not on the list */
const HK=()=>"tl_hide_"+(P&&P.opp&&P.opp.id),hidden=()=>{try{return JSON.parse(localStorage.getItem(HK())||"[]")}catch(e){return []}};
/* the words of the calls with this customer need the database function crm_job_calls; false until it is there */
const CALLS=false;
function strip(){return `<div id="tl_strip">${line()}</div>`}
async function calls(){const id=P&&P.opp&&P.opp.id;if(!CALLS||!id||TL.callsFor===id)return;TL.callsFor=id;TL.calls=null;try{const L=await restCall("crm_job_calls",{p_opp:id},true);if(TL.callsFor!==id)return;TL.calls=(L||[]).length?L:null;const e=$("#tl_strip");if(e&&TL.calls)e.innerHTML=line()}catch(e){console.warn("typelist.js calls",e)}}
/* names for the check before sending an estimate (sendcheck.js); empty while the job has no item list */
async function notListed(){if(!(EST.rooms||[]).some(r=>(r.items||[]).some(i=>N(i.q)>0)))return [];await ready();await Promise.race([calls(),new Promise(z=>setTimeout(z,3000))]);const h=hidden();return names(mentioned().filter(r=>!h.includes(r.base)))}
const names=L=>[...new Set(L.map(r=>r.base==="BED"?"Bed":r.it.n.trim()))];
function line(){calls();if(!FAM||!P||!P.opp)return "";const h=hidden(),L=mentioned().filter(r=>!h.includes(r.base));if(!L.length)return "";
  const nm=names(L);return `<div class="ivban info"><b>The customer mentioned ${L.length===1?"something":L.length+" things"} not on this list:</b> ${E(nm.slice(0,8).join(", "))}${nm.length>8?" and more":""} <button class="btn sm" data-act="tlsaid">Look and add</button> <button class="lnk" data-act="tlhide">Hide</button></div>`}
ACT.tlsaid=async()=>{try{await ready()}catch(e){return fail(e)}const h=hidden(),none=!(EST.rooms||[]).some(r=>(r.items||[]).some(i=>N(i.q)>0));TL.rows=[];
  mentioned().filter(r=>!h.includes(r.base)).forEach(r=>{const off=!none;TL.rows.push({...r,off});if(r.base==="BED"){const f=FAM.get("Wood Bed Frame");TL.rows.push({...r,it:f[0],fam:f,guess:false,off})}});TL.to="";TL.done=true;TL.said=true;screen()};
ACT.tlhide=()=>{const h=new Set(hidden());mentioned().forEach(r=>h.add(r.base));try{localStorage.setItem(HK(),JSON.stringify([...h]))}catch(e){}route()};
CHG.tlon=el=>{const i=+el.dataset.i;TL.rows[i].off=!el.checked;sums(i)};
const TL={rows:[],text:"",to:""};
const NAMES=()=>`<datalist id="tl_dl">${CAT.items.map(i=>`<option value="${E(I.full(i))}">`).join("")}</datalist>`;
const total=()=>TL.rows.reduce((t,r)=>t+(r.off?0:r.q||0)*(r.it?r.it.v:!r.no&&r.c>0?r.c:0),0),any=()=>TL.rows.some(r=>r.q>0&&!r.off&&(r.it||!r.no&&r.c>0));
/* a typed number changes only its own cells, so Tab goes on to the next box */
function sums(i){const c=$(`#tl_v${i}`),r=TL.rows[i];if(c&&r.it)c.textContent=I.R1(r.q*r.it.v);const t=$("#tl_sum");if(t)t.textContent=I.R1(total())+" cu ft";const b=$("[data-act=tladd]");if(b)b.disabled=!any()}
function screen(){const wrap=$(".tl-w"),top=wrap?wrap.scrollTop:0,R=TL.rows,ok=R.filter(r=>r.it),miss=R.filter(r=>r.miss&&!r.no),no=R.filter(r=>r.no),rooms=(EST.rooms||[]).map(r=>r.name);
  const S=TL.said,snip=r=>{const a=r.said.indexOf(r.word);return a<0?E(r.said):E(r.said.slice(0,a))+"<b>"+E(r.word)+"</b>"+E(r.said.slice(a+r.word.length))};
  const row=(r,i)=>`<tr>${S?`<td><input type="checkbox" data-chg="tlon" data-i="${i}" ${r.off?"":"checked"} aria-label="Add this item"></td>`:""}<td><input type="number" min="0" value="${r.q}" data-chg="tlq" data-i="${i}" aria-label="How many"></td><td>${r.fam.length>1?`<b>${E(r.it.n)}</b><select data-chg="tls" data-i="${i}" aria-label="Size">${r.fam.map((x,j)=>`<option value="${j}" ${x===r.it?"selected":""}>${E(x.d||"standard")}</option>`).join("")}</select>`:`<b>${E(I.full(r.it))}</b>`}<small>${S?`${E(r.src)}: “…${snip(r)}…”`:E(r.said)}${r.guess?' <em>size not said</em>':""}${r.qs?"":" <em>check how many</em>"}</small></td><td class="nw">${E(TL.to||mine(r.room||r.rm))}</td><td class="r nw" id="tl_v${i}">${I.R1(r.q*r.it.v)}</td></tr>`;
  modal(`<h2>${S?"What the customer mentioned":"Type or paste a list"}</h2>${S?`<p class="mut" style="margin:0 0 8px">Taken from the customer's ${TL.calls?"calls and messages":"messages"} by simple word matching, so read the words beside each item. Tick what is really going.</p>`:""}${!TL.done?`<p class="mut" style="margin:0 0 8px">Write what the customer says, or paste their message. Commas or new lines between items. A room name on its own line starts that room.</p>
    <textarea id="tl_t" rows="8" style="width:100%" placeholder="queen bed, 2 nightstands, dresser, couch, 55 inch tv&#10;dining table and 6 chairs&#10;15 boxes">${E(TL.text)}</textarea><div class="tl-f"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="tlread">Find the items</button></div>`
   :`${ok.length?`<div class="tw tl-w"><table class="tl-t"><thead><tr>${S?"<th>Add</th>":""}<th>Qty</th><th>Item</th><th>Room</th><th class="r">Cu ft</th></tr></thead><tbody>${R.map((r,i)=>r.it?row(r,i):"").join("")}</tbody></table></div>`:"<p>No items found in this text.</p>"}
    ${miss.length?`<h3 style="font-size:15px;margin:14px 0 6px">Not in our item list</h3><p class="mut sml" style="margin:0 0 6px">Pick an item, or type the cubic feet of one to add it as it is. Lines without cubic feet are left out.</p>${R.map((r,i)=>r.miss&&!r.no?`<div class="tl-m"><input type="number" min="0" value="${r.q}" data-chg="tlq" data-i="${i}" aria-label="How many"><input list="tl_dl" value="${E(r.nm||r.miss)}" data-chg="tln" data-i="${i}" aria-label="Item"><input type="number" min="0" step="any" value="${r.c||""}" placeholder="cu ft" data-chg="tlc" data-i="${i}" aria-label="Cubic feet each"></div>`:"").join("")}${NAMES()}`:""}
    ${no.length?`<p class="mut sml">Left out, because the text says no: ${no.map(r=>E(r.miss)).join(", ")}</p>`:""}
    <div class="tl-f"><label>Put the items in<select data-chg="tlto"><option value="">The room for each item</option>${rooms.map(n=>`<option ${n===TL.to?"selected":""}>${E(n)}</option>`).join("")}</select></label><b id="tl_sum" style="margin-left:auto">${I.R1(total())} cu ft</b></div>
    <div class="tl-f">${S?"":`<button class="btn" data-act="tlback">Change the text</button>`}<span style="flex:1"></span><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="tladd" ${any()?"":"disabled"}>Add to the inventory</button></div>`}`,true);const w=$(".tl-w");if(w)w.scrollTop=top}
ACT.tlopen=async()=>{TL.rows=[];TL.said=false;TL.done=false;TL.text="";TL.to="";try{await ready()}catch(e){return fail(e)}screen();const t=$("#tl_t");if(t)t.focus()};
ACT.tlread=()=>{TL.text=$("#tl_t").value;if(!TL.text.trim())return toast("Write at least one item",true);TL.rows=parse(TL.text);TL.done=true;screen()};
ACT.tlback=()=>{TL.done=false;screen()};
CHG.tlq=el=>{TL.rows[+el.dataset.i].q=Math.max(0,Math.round(N(el.value)));sums(+el.dataset.i)};
CHG.tls=el=>{const r=TL.rows[+el.dataset.i];r.it=r.fam[+el.value];r.guess=false;screen()};
CHG.tlto=el=>{TL.to=el.value;screen()};
CHG.tlc=el=>{TL.rows[+el.dataset.i].c=Math.max(0,N(el.value));sums(+el.dataset.i)};
CHG.tln=el=>{const i=+el.dataset.i,r=TL.rows[i],c=CAT.byName.get(el.value);if(c){TL.rows[i]={it:c,fam:FAM.get(c.n)||[c],q:r.q,room:"",rm:roomFor(c),said:r.miss,guess:false,qs:true}}else r.nm=el.value.trim();screen()};
ACT.tladd=()=>{const L=TL.rows.filter(r=>r.q>0&&!r.off&&(r.it||r.miss&&!r.no&&r.c>0)).map(r=>({n:r.it?I.full(r.it):(r.nm||r.miss),q:r.q,c:r.it?r.it.v:r.c,custom:!r.it,room:TL.to||mine(r.room||r.rm||"Other")}));if(!L.length)return toast("Nothing to add",true);
  closeModal();I.add(L);const n=L.reduce((t,r)=>t+r.q,0);toast(`Added ${n} item${n===1?"":"s"}`)};
window.crmTypeList={names:()=>EXACT.map(x=>x[1]),parse,ready,scan,mentioned,strip,notListed};
const st=document.createElement("style");
st.textContent=`.tl-f{display:flex;gap:8px;align-items:end;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}.tl-f label{font-size:12px}.tl-f label select{display:block}.tl-w{max-height:46vh;overflow:auto}.tl-t td{vertical-align:top}.tl-t input[type=number]{width:62px}.tl-t select{margin-left:8px;max-width:230px;width:auto;display:inline-block}.tl-t small{display:block;color:var(--muted)}.tl-t em,.tl-m em{font-style:normal;color:var(--warn);font-weight:600}.tl-m{display:grid;grid-template-columns:62px minmax(0,1fr) 84px;gap:8px;margin-bottom:6px}@media(max-width:700px){.ivx .ivbar{flex-wrap:wrap;gap:8px}.ivx .ivbar select.room{flex:1 1 100%}.ivx .ivbar input[type=search]{flex:1 1 100%}.ivx .ivbody{display:block}.ivx .ivtop{flex-wrap:wrap;gap:8px}.ivx .ivstats{width:100%;gap:14px;justify-content:space-between;flex-wrap:wrap}.ivx .ivstats .big b{font-size:16px}.ivx .ivnav a{border-left:0;padding:8px 12px}.ivx .ivnav a.on{font-weight:600}.ivx .ivnav{width:auto;display:flex;flex-direction:row;overflow-x:auto;white-space:nowrap;margin-bottom:10px}.tl-t select{margin:4px 0 0;display:block;max-width:100%}.tl-t td,.tl-t th{padding:6px 5px!important}}`;
document.head.appendChild(st);
})();
