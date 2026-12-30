/* What's New (Dec 26, 2026), like the release pages of HubSpot, Slack and Notion: name menu, What's New (#whatsnew), also in Ctrl+K.
   One or two sentences for every new feature, where to find it, and a button that opens the page. An orange dot on the name button until the person has looked.
   What a person has seen is kept in this browser. No pop-ups. When a feature goes live, add a line to the END of its group in NEW with an id that was never used:
   [id, name, what it does, where it is, page to open or "", who sees it: "" everybody, "o" office, "a" admin]. Only list what is really live. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),KEY="crm_new_seen";
const NEW=[
["Find and call the right customer",[
 ["callnext","Who to call next","Open leads in order of their chance to book, learned from your own past jobs, with the reason next to each one.","Sales, Who to call next","callnext",""],
 ["callqueue","Start calling","Go through that list one lead after another. Write down the result and the next call day, and the next lead opens by itself.","Who to call next, Start calling","callnext",""],
 ["callresult","Log a call with one click","No Answer, Left Voicemail and Busy are one press on a job, with Undo. Connected opens the call log.","A job, Sales tab","","o"],
 ["fudone","Finish the follow-up after a call","When you called a customer and the follow-up for that call is still open, the job asks if it is done or should come back tomorrow.","A job, Sales tab","","o"],
 ["surveycal","Survey and box delivery calendar","One day at a glance: who does a survey or brings boxes, and at what time. Click a free slot to add one.","A job, Estimate tab, Survey, Schedule","","o"],
 ["quicksteps","Quick Steps","One click on a job writes the note, plans the next follow-up, changes the lead status and puts a template in the box. An admin can change the list.","On a job, Sales tab, Quick Steps","",""],
 ["callguide","Call guide","The steps of your sales script and your answers to objections, beside the open job. What you type can be saved as a note.","On a job, Call Guide","",""],
 ["noanswer","Not answered","Customers who wrote, called or left a voicemail and have had no answer yet.","Tasks, Not answered","noanswer",""],
 ["nextstep","No next step","Open leads without a follow-up. You can add one to many leads at once.","Tasks, No next step","nextstep",""],
 ["cold","Going cold","Open quotes and leads nobody has been in touch with for days, leads that were never called, and jobs whose lead status is behind.","Sales, Going cold","cold",""],
 ["writeto","Write to them","Go through that list with a text or email template. Each job opens with the message ready, you read it and press Send yourself.","Going cold, Write to them","cold",""],
 ["lostinfo","Why a job was lost","Mark Lost now asks who got the job and at what price, and can plan one more call before the move.","A job, Mark Lost","",""],
 ["winback","Win back","Lost leads and past customers who are worth another call.","Sales, Win back","winback",""],
 ["coach","Call coach","Which steps of the script were heard on each call.","Sales, Call coach","coach","a"]]],
["Work faster in the lists",[
 ["quickgo","Search for anything","Press Ctrl+K, or Cmd+K on a Mac, to jump to a page, a customer or an action.","Everywhere","",""],
 ["story","The story so far","A few lines on every open job: calls and talks, who has to answer, the price, the next step and the last note. For anyone who picks up a job of somebody else.","A job, Sales, right side, and in the Preview","",""],
 ["keys","Keyboard shortcuts","On a job press N for a note, T for a text, E for an email, C for a call or F for a follow-up. Press ? to see all keys.","Everywhere, on a computer","",""],
 ["copy","Copy a phone number or email","Point at a phone number or an email address and press Copy.","Everywhere, on a computer","",""],
 ["placelook","See the place","Next to a street address on a job: opens it on Google Maps with the photo of the street, to check parking and stairs.","A job, Estimate tab","","o"],
 ["drafts","Unsent messages","Texts, emails and notes you typed on a job and never sent, in one list. The Morning Briefing shows them too.","Tasks, Unsent messages","drafts",""],
 ["keepnew","Unfinished new leads are kept","If the New Opportunity or New Lead window closes before you save, open it again and press Continue it. Kept for 12 hours in this browser.","New Opportunity or New Lead","","o"],
 ["undosend","Undo Send","After Send Text or Send Email there are 5 seconds to press Undo. Clicking in the message also stops it. Anything else you do sends it at once.","A job, Sales tab","","o"],
 ["starred","Starred jobs","Press the star beside a customer's name to keep the job at hand, with a note to yourself. Only you see the list, in this browser.","Search, Starred jobs","starred","o"],
 ["peek","Preview","Point at a job in a list and press Preview. The details, the last messages and a note open on the right, without leaving the list.","Any list of jobs, on a computer","new",""],
 ["listnav","Next in the list","A job opened from a list shows its place, such as 3 of 16. The arrows open the one before or after it.","Top of a job","",""],
 ["views","Saved views","Keep the filters you use often under a name.","New Leads and My Leads","my",""],
 ["listcols","Choose the columns","Hide the columns you do not need in the lead lists. Admins can also export the list to a file for Excel.","New Leads and My Leads, Columns","new",""],
 ["board","Board by stage","See the open leads as cards in columns, one for each stage.","Who to call next, View","callnext",""],
 ["alerts","Desktop alerts","A small message on your computer for a new lead, a text, an opened or signed estimate or a payment. Off until you turn it on.","Name menu, Desktop Alerts","",""],
 ["appinstall","Install the App","Give the CRM its own icon on a phone or computer.","Name menu, Install the App","",""]]],
["New leads and prices",[
 ["quickprice","Quick Price","Pick the size and the two places while the customer is on the phone, and see the price at once.","Plus button, Quick Price","",""],
 ["similar","What similar customers paid","Next to the estimate and in Quick Price: what booked customers with the same kind of move paid. It never changes a price.","A job, Estimate tab","",""],
 ["options","Price options","Keep up to four versions of one estimate, such as Standard and With packing. When you switch them on, the customer sees them side by side and can pick one before signing.","A job, Estimate tab","",""],
 ["pastelead","Paste a lead","Paste an email or a text, and the name, phone, date and places go into the form. Check them, then save.","Create New Lead and New Opportunity","",""],
 ["typelist","Type or paste an item list","Write or paste \"2 sofas, king bed, 10 boxes\", and the items go into the inventory after you check them.","Inventory, Type or paste a list","",""],
 ["askitems","Did you ask about","The Inventory page names the things most homes of that size have but this list does not, such as boxes or a TV.","On a job, Inventory","",""],
 ["mentioned","What the customer mentioned","The Inventory page names things the customer wrote about in texts and emails that are not on the list.","Inventory","",""],
 ["pricecheck","Check the price in a message","When a text or email says a price that is not the price saved on the job, such as the minimum price on a lead with no estimate, the CRM stops and asks before it goes out.","Sales tab, Send","",""],
 ["actsearch","Search in a job","Type a word, a price or a phone number above the Activity of a job, and only the notes, texts, emails and calls with it stay on the screen.","Sales tab, Activity","",""],
 ["repeatcheck","Already sent","When the customer got the same text or email in the last 7 days, the CRM says when and asks before it goes out again.","Sales tab, Send","",""],
 ["sendcheck","Check before sending","Before an estimate goes out, the CRM names what is missing, such as the date, the items or a phone number.","Send Estimate","",""],
 ["goodtil","Price good until","Give an estimate an end date. The customer sees it, and after that day has to call before signing.","Estimate, Price Good Until","",""],
 ["slash","Type / for a template","In a text, email or note, type / and a word to find a template.","Sales tab of a job","",""],
 ["missing","Missing details","Jobs without a phone number, an address, a date or an item list, and prices that were never sent.","Tasks, Missing details","missing",""],
 ["filltruck","Fill the truck","Open jobs that go back the other way after a booked long move.","Sales, Fill the truck","filltruck",""]]],
["The customer and the job",[
 ["client","One page for each customer","All jobs, contacts, claims, storage and reviews of one person together. Double profiles can be joined.","Click the customer's name on a job","customers",""],
 ["shown","The estimate the customer got","See the estimate exactly as it was sent.","Sales tab of a job","",""],
 ["estviews","Who is reading the estimate","When the customer had the estimate open, for how long, and how far they got.","Sales tab of a job","",""],
 ["custphotos","Photos from the customer","On the estimate page the customer can send pictures of the rooms and big items. They land in Files & Photos, under Customer.","The customer's estimate link","",""],
 ["askus","Questions from the estimate page","The customer can write a question, a new date, a change in the items, or that they chose another mover, right on the estimate page. It becomes a task for the salesperson and shows in the bell.","The customer's estimate link","",""],
 ["moveready","Get ready for the move","A booked customer can add the move to a calendar and gets a list of things to do.","The customer's own page","",""],
 ["tasktpl","Task templates","Add a list of tasks to a job in one step, with dates counted from the move date.","Sales tab, Apply Task Template","",""],
 ["jobdates","Surveys and box deliveries on the calendar","A survey or a box delivery with a date now shows on the Office Calendar.","Office Calendar","officecal",""],
 ["zip","All files in one ZIP","Select several photos or files of a job and download them together.","Files & Photos of a job","",""],
 ["talksearch","Search conversations","Find words in the calls, texts, emails and notes of all customers at once.","Customers, Search conversations","talksearch","o"],
 ["callwords","Said on the calls","Prices, doubts, call backs and other movers the customer talked about, and the whole text of each call.","Sales tab of a job","",""],
 ["fieldlog","History of changes","Who changed the price, the date, an address and more on a job, with the old and the new value. It starts today.","Sales tab of a job","",""],
 ["doubles","Double leads","The same customer entered twice, next to each other, so the extra lead can be closed.","Tasks, Double leads","doubles",""],
 ["jobnotice","Tell the customer","After you book or confirm a job, cancel it or change its move date, a small bar offers to write the customer an email or a text. You read it and press Send.","A job, after Book, Confirm, Cancel Job or a new move date","",""],
 ["stcontainers","Storage containers and items","Move, mark or release many stored items at once, import an item list, add photos and damage notes, and see which account each container held before.","Storage, Containers","storage","o"],
 ["stbilling","Storage invoices you can fix","Invoice single charges now, make a final invoice, change an unpaid one or void it and bill those days again. Every window shows the amounts first.","Storage, an account","storage","o"],
 ["claimitems","Claim items, notes and emails","Each damaged or missing item has its own line with the offer and the payment, notes keep their author, and the claim emails open for you to read before they go out.","Customer Service, Claims","service","o"]]],
["Running the company",[
 ["leadalert","Leads stopped coming in","A line on Home and in the Morning Briefing when a lead company that normally brings leads has gone quiet.","Home","home","o"],
 ["briefing","Morning Briefing","The day on one page: jobs, money, customers who wait for an answer and jobs that could fill a truck.","Name menu, Morning Briefing","briefing","o"],
 ["estreviews","Reviews on the Estimate","Pick a few real customer reviews and customers see them on their estimate page, under the place where they sign. Off until an admin picks them.","Search, Reviews on the Estimate","estreviews","a"],
 ["estquestions","Common Questions on the Estimate","Questions and answers the customer can open on the estimate page, such as how to pay. Four answers are ready to add. Off until an admin saves them.","Search, Common Questions on the Estimate","estquestions","a"],
 ["weekly","Weekly Review","One week on one page: new leads, booked jobs and moves next to the week before, a usual week and last year, and what stands out. Can be printed or copied.","Home, Weekly Review","weekly","o"],
 ["forecast","Revenue Forecast","Booked money by month next to the same time last year, and how each month filled up.","Name menu, Revenue Forecast","forecast","o"],
 ["charts","Charts","The most asked numbers as small charts on one page: what each source earns, why jobs are lost, booked money by month. Your saved reports show there too.","Insights, Charts","charts","o"],
 ["ownreports","Own reports","Choose what to count and how to group it, and save the report for the office.","Reporting, Own reports","ownreports","o"],
 ["phonelines","Phone numbers","How many new people each of your numbers reaches, with a warning when one starts to reach fewer.","Marketing, Phone numbers","phonelines","o"],
 ["textresults","Text results","Which of your texts get answers.","Marketing, Text results","textresults","o"],
 ["emailresults","Email results","Which email subjects customers open and answer.","Marketing, Email results","emailresults","o"],
 ["meet","The customer picks a time for a call","A link where the customer picks a time to talk. It becomes a task for the salesperson. It is off until you fill in your hours.","Search, Customer picks a time","meet","a"],
 ["quoteform","Quote form and QR codes","Your own quote form with a link or QR code for each partner, and a link for friends. It is off until you turn it on.","Marketing, Quote form","quoteform","a"],
 ["sendlater","Send a text later","Write a text now and pick when it goes out. It is off until an admin turns it on.","A job, Sales tab, Text","","a"],
 ["demand","Busy and slow days","Which move days fill up and which stay empty.","Sales, Busy and slow days","demand",""],
 ["territory","Territory map","Where the leads and the booked jobs come from.","Sales, Territory map","territory","o"],
 ["tv","Office screen","Large numbers for a TV on the wall. They stay up to date by themselves.","Who to call next, Office screen","tv","o"],
 ["daysoff","Days off","Take a mover or a truck off the board for several days at once.","Dispatch","dispatch","o"],
 ["crewevents","Crew events","Plan work that is not a customer's job, such as a day in the warehouse. The movers see it in the Crew App.","Dispatch","dispatch","o"],
 ["audience","Email Lists","Lists of past customers for a Mailchimp campaign, without people who must not get one. The page sends nothing.","Marketing, Email Lists","audience","a"],
 ["health","System Check","Shows whether everything that runs by itself still works, and which errors the pages had.","Settings, System Check","health","a"],
 ["salescomm","Sales commission worked out","Save a person's percentages once and the commission of each pay period is worked out from their jobs. You still press Add Commission.","Payroll, a pay period, Sales","accounting","a"],
 ["salessplit","Sales pay split between two people","For jobs under a shared name the pay period works out the commission and $4 a job for each person. A job counts half for each until you pick who sold it.","Payroll, a pay period, Sales","accounting","a"],
 ["rolebox","Role boxes that really block","Giving leads to someone, opening New Leads, moving a payment, resetting or regenerating a document, sales goals and booking on a closed day now follow the role. Boxes the CRM does not use yet say so.","Settings, Roles & Permissions","settings","a"],
 ["autoexp","Payroll taxes and workers' comp in the profit","The Profitability tab of a job adds them and the truck cost, with your own percentages from Settings.","A job, Profitability","","a"],
 ["visitmsg","Message for a survey or box delivery","After you plan, change or remove one, the CRM writes the email or text for the customer. You read it and press Send.","A job, Estimate","",""],
 ["phonecal","Jobs in your phone calendar","Turn it on once and your booked jobs, surveys and box deliveries show up in Google Calendar or on your iPhone.","My Account","myaccount",""],
 ["mailbrand","Your colors, logo and footer in customer emails","What you save on the Branding page is now used in the emails the CRM sends. Until you save something the emails look the same.","Settings, Branding","","a"],
 ["booknotice","Minimum notice for online booking","Customers cannot accept online too close to the move day and are asked to call. It is off until you type the hours.","Settings, Customer Portal, Common","","a"],
 ["twostep","Two-step sign-in","After your password the CRM asks for a code from your phone, so a stolen password alone opens nothing. Each person turns it on.","My Account","","o"],
 ["roompre","Room presets","Add a typical bedroom, kitchen or living room to an item list with one press and change the numbers. Admins can keep their own.","A job, Inventory","","o"],
 ["cfsearch","Search by custom fields","The search at the top also finds jobs by the custom fields you named in Settings.","Search, the list next to the box","","o"],
 ["mcunsub","Unsubscribe from marketing emails","Take a customer off your Mailchimp emails from the job.","A job, Sales, Mailchimp","","o"]],
 ["repeatjob","Repeat a job on more dates","For a customer who books again and again: pick the dates and each one gets its own quote with the same addresses, crew and price. Nothing is booked or sent.","A job, Sales, Repeat Job","","o"]]];
const role=()=>((BOOT||{}).me||{}).role||"",can=w=>w===""||(w==="a"?role()==="admin":/^(admin|dispatcher|dispatch|office)$/.test(role()));
const all=()=>NEW.flatMap(g=>g[1]).filter(x=>can(x[5]));
const seen=()=>{try{return new Set(JSON.parse(localStorage.getItem(KEY)||"[]"))}catch(_){return new Set()}};
const fresh=()=>{const s=seen();return all().filter(x=>!s.has(x[0]))};
let mark=new Set(),q="";
/* pages that exist right now: a line never points to a page that is not there */
const sales=new Set(["new","my"]),there=r=>r&&(sales.has(r)||typeof VIEWS[r]==="function");
function rows(){const b=$("#wn_l");if(!b)return;const W=q.toLowerCase().split(/\s+/).filter(Boolean);let n=0;
  b.innerHTML=NEW.map(([g,L])=>{const X=L.filter(x=>can(x[5])&&W.every(w=>(x[1]+" "+x[2]+" "+x[3]).toLowerCase().includes(w)));n+=X.length;
    return X.length?`<section class="card wn-g"><h3>${E(g)}</h3>${X.map(x=>`<div class="wn-r"><div><b>${E(x[1])}</b>${mark.has(x[0])?' <span class="wn-n">New</span>':""}<p>${E(x[2])}</p><p class="mut sml">Where: ${E(x[3])}</p></div>${there(x[4])?`<button class="btn sm" data-act="wnopen" data-r="${E(x[4])}" aria-label="Open ${E(x[1])}">Open</button>`:""}</div>`).join("")}</section>`:""}).join("")||'<div class="card mut">Nothing found.</div>'}
VIEWS.whatsnew=async()=>{if(!BOOT)await reboot();mark=new Set(fresh().map(x=>x[0]));q="";
  $("#view").innerHTML=ph("Help","What's New",`<input id="wn_q" type="search" placeholder="Search" aria-label="Search the new features">`)+'<div id="wn_l"></div>';rows();
  $("#wn_q").addEventListener("input",e=>{q=e.target.value;rows()});
  try{localStorage.setItem(KEY,JSON.stringify([...new Set([...seen(),...all().map(x=>x[0])])]))}catch(_){}dot()};
ACT.wnopen=el=>{const r=el.dataset.r;if(sales.has(r)){ST.sales.tab=r;return go("sales")}location.hash=r};
ACT.wngo=()=>{const m=document.getElementById("x_acctmenu");if(m)m.hidden=true;if((location.hash||"").slice(1)==="whatsnew")route();else location.hash="whatsnew"};
function dot(){const a=document.getElementById("x_av"),m=document.getElementById("x_acctmenu");if(!a||!m||!BOOT)return;const n=fresh().length;
  let b=m.querySelector("[data-act=wngo]");if(!b){b=document.createElement("button");b.className="btn link";b.style.cssText="display:block;width:100%;text-align:left";b.dataset.act="wngo";m.insertBefore(b,m.querySelector('[data-act="signout"]'))}
  if(b.textContent!=="What's New")b.textContent="What's New";b.classList.toggle("nw",n>0);b.title=n?n+" new":"";
  let d=a.querySelector(".wn-d");if(n&&!d){d=document.createElement("i");d.className="wn-d";d.setAttribute("aria-hidden","true");a.appendChild(d)}else if(!n&&d)d.remove()}
setInterval(dot,1700);
const st=document.createElement("style");st.textContent="#view .card.wn-g{margin-bottom:14px}.wn-g h3{margin:0 0 6px;font-size:16px}.wn-r{display:flex;gap:16px;align-items:flex-start;justify-content:space-between;padding:10px 0;border-top:1px solid var(--line)}.wn-r p{margin:3px 0 0;max-width:80ch}.wn-r .btn{flex:none}.wn-n{background:#b45309;color:#fff;border-radius:9px;padding:1px 7px;font-size:11px;font-weight:600}.wn-d{position:absolute;top:-1px;right:-1px;width:10px;height:10px;border-radius:50%;background:#e8590c;border:2px solid var(--panel,#fff);box-sizing:content-box;pointer-events:none}#wn_q{max-width:260px}";
document.head.appendChild(st);
if((location.hash||"").replace("#","").split("/")[0]==="whatsnew"&&$("#view")&&typeof BOOT!=="undefined"&&BOOT)setTimeout(()=>{try{route()}catch(_){}},50);
})();
