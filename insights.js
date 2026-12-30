/* ============ Insights: every Smart Insights report from Smart Moving, rebuilt on the CRM's own data.
   List (Favorites / Recent / All Reports) and one report page per report: summary cards, sortable table, date range, filters, CSV export.
   Numbers come from the crm_insights database function (CRM records + the Smart Moving history copied into the database).
   This file is owned by the "Insights" chat. ============ */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined"){console.warn("insights.js: main CRM script not found");return}

/* ---------- data ---------- */
async function iapi(action,p={}){
  if(action==="sched_set"&&p.list)p={...p,list:p.list.map(x=>x.st&&x.st.by==="all"?{...x,st:{...x.st,by:""}}:x)}; /* the database knows "all" as no choice */
  setBusy(1);
  try{
    if(MODE==="mcp"){
      const u=new TextEncoder().encode(JSON.stringify(p)); let bin=""; for(let i=0;i<u.length;i+=0x8000) bin+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
      if(!/^[a-z_]+$/.test(action)) throw new Error("bad action");
      const query="select public.crm_insights('"+action+"', convert_from(decode('"+btoa(bin)+"','base64'),'UTF8')::jsonb) as r";
      const res=await mcp.callTool("Supabase","execute_sql",{project_id:CFG.project,query},{cache:false});
      const rows=extractRows(res); if(!rows||!rows.length) throw new Error("Unexpected reply from the database."); return rows[0].r;
    }
    return await restCall("crm_insights",{action,p},true);
  }finally{setBusy(-1)}
}

/* ---------- column types ---------- */
const $m=v=>v==null||v===""?"--":money(v);
const fmtMins=v=>{if(v==null||v==="")return"--";let m=Math.round(Number(v));if(!isFinite(m))return"--";if(m<0)return"-"+fmtMins(-m);if(m<60)return m+"m";const d=Math.floor(m/1440);m-=d*1440;const h=Math.floor(m/60);m-=h*60;return(d?d+"d ":"")+(h?h+"h ":"")+(m&&!d?m+"m":"").trim()||"0m"};
const fmtHrs=v=>{if(v==null||v==="")return"--";const neg=v<0;let m=Math.round(Math.abs(Number(v))*60);const h=Math.floor(m/60);m-=h*60;return(neg?"-":"")+(h?h+"h ":"")+(m?m+"m":"")||"0h"};
const fdt=v=>{if(!v)return"--";const d=new Date(String(v).replace(" ","T"));if(isNaN(d))return esc(v);return d.toLocaleDateString("en-US",{month:"2-digit",day:"2-digit",year:"numeric"})+" "+d.toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit"})};
const fd=v=>{if(!v)return"--";const s=String(v).slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return esc(v);const[y,m,d]=s.split("-").map(Number);return m+"/"+d+"/"+y};
const fnum=(v,dp=0)=>v==null||v===""?"--":Number(v).toLocaleString("en-US",{maximumFractionDigits:dp});
const FMT={
  sent:v=>v&&String(v).length>10?fdt(v):fd(v),
  txt:v=>v==null||v===""?"--":esc(v), money:$m, int:v=>fnum(v), num:v=>fnum(v,2), pct:v=>v==null?"--":fnum(v,2)+"%",
  date:fd, dt:fdt, ago:v=>{if(!v)return"--";const t=new Date(v).getTime();if(isNaN(t))return esc(v);const s=Math.max(0,(Date.now()-t)/1000),m=s/60,h=m/60,d=h/24;return s<45?"a few seconds ago":s<90?"a minute ago":m<45?Math.round(m)+" minutes ago":m<90?"an hour ago":h<22?Math.round(h)+" hours ago":h<36?"a day ago":d<26?Math.round(d)+" days ago":d<45?"a month ago":d<320?Math.round(d/30.44)+" months ago":d<548?"a year ago":Math.round(d/365.25)+" years ago"},// SM shows Last Activity as time ago
  mins:fmtMins, hrs:fmtHrs, yes:v=>v?"Yes":"No",
  phone:v=>{if(v==null||v==="")return"--";let d=String(v).replace(/\D/g,"");if(d.length===11&&d[0]==="1")d=d.slice(1);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:esc(v)}
};
/* a column: [label, type, extra]; "of" = also show the share of another column, like Smart Moving's "8 (4%)" */
const C=(l,t="txt",x={})=>({l,t,...x});
const MONEYS=["Total Estimated Cost","Estimated Amount","Invoiced Amount","Est. Dollar Amount","Estimated Revenue","Amount","Booked Total","Average Booking"];

/* every column of Smart Moving's All Jobs file, in its order. The ones marked opt show only when the database sends them */
const sr12Jobs=()=>{
  const have={"Job Number":["Job Number","txt",{link:1}],"Opportunity Status":0,"Job Rating":0,"Job Date":0,"Sales Person Name":["Sales Person"],"Opportunity Type":0,"Job Type":0,"Customer Name":0,"Referral Source":0,"Volume":0,"Weight":0,"Round Trip Mileage":0,
    "Total Estimated Time Hours":["Estimated Hours","hrs"],"Total Estimated Cost":0,"Actual Time Hours":["Actual Hours","hrs"],"Hourly Rate Billed":0,"Tip Amount":0,"Total Actual Cost":0,"Crew Member Names":0,"Wages":0,"Truck Names":0};
  const ty=l=>/Time Utc$|Zip|Names$/.test(l)?"txt":/Date$|at Utc$/.test(l)?"date":/Phone/.test(l)?"phone":/Mileage/.test(l)?"num":/Rating|^Volume|^Weight|Number of|Minutes|0 if None/.test(l)?"int":/Hourly Rate|Cost$|Amount$|Discount$|^Wages/.test(l)?"money":"txt";
  return "Job Id|Job Number|Opportunity Status|Job Rating|Job Date|End Date|Sales Person Name|Estimator Name|Move Coordinator Name|Branch Name|Opportunity Type|Job Type|Customer Name|Customer Email|Customer Phone|Referral Source|Affiliate Name|Created at Utc|Booked at Utc|Volume|Weight|Origin to Destination Mileage|Round Trip Mileage|Hourly Rate Quoted|Travel Time Fees Estimated Cost|Total Estimated Time Hours|Truck Fees Estimated Cost|Estimated Tax Amount|Estimated Labor Cost|Estimated Materials Cost|Estimated Additional Services Cost|Estimated Other Fees Cost|Estimated Trip Fees Cost|Estimated Fuel Surcharges Cost|Estimated Valuation Cost|Estimated Prepaid Storage Cost|Estimated Warehouse Handling Cost|Estimated Storage in Transit Cost|Estimated Insurance Cost|Estimated Number of Crew|Estimated Number of Trucks|Estimated Discount|Total Estimated Cost|Actual Labor Cost|Actual Materials Cost|Actual Additional Services Cost|Actual Other Fees Cost|Actual Trip Fees Cost|Actual Fuel Surcharges Cost|Actual Valuation Cost|Actual Prepaid Storage Cost|Actual Warehouse Handling Cost|Actual Storage in Transit Cost|Actual Insurance Cost|Actual Number of Crew|Actual Number of Trucks|Truck Fees Actual Cost|Actual Time Hours|Actual Discount|Actual Tax Amount|Hourly Rate Billed|Travel Time Fees Actual Cost|Credit Card Fees Actual Cost|Tip Amount|Total Actual Cost|Start Time Utc|End Time Utc|Total Job Time Deductions Minutes|Completed at Utc|Closed at Utc|Origin Address|Origin Unit|Origin Street|Origin City|Origin State|Origin Zip|Origin Type|Destination Address|Destination Unit|Destination Street|Destination City|Destination State|Destination Zip|Destination Type|Crew Member Names|Wages|Truck Names|Pricing Method|Items to Take Apart Assemble 0 if None|Glass Marble Items to Wrap 0 if None|Move Date Is TBD".split("|").map(l=>{const h=have[l],o=h===undefined?{opt:1}:{};return h?C(h[0],h[1]||"txt",{...(h[2]||{}),h:l}):C(l,ty(l),o)});
};
/* Payroll: Smart Moving's commission columns, one for each kind of charge */
const SR12_COMM="Labor|Moving Labor|Packing Labor|Transportation|Materials|Services|Valuation|Truck Fees|Trip Fees|Fuel Surcharge Fees|Travel Time Fees|Prepaid Storage|Warehouse Handling|Bulky Item|Shuttle Fee|Trip & Travel Fee|Storage in Transit|Insurance|Other Fees".split("|").map(l=>C(l+" Commission","money",{opt:1}));
/* a card taken in the CRM reads like the others: Type "Credit Card", last four digits under Check / CC # */
function sr12Pay(x){
  const t=String(x.Type||""),m=t.match(/(\d{4})\s*$/);
  if(/^credit card\s*\((?!record only)/i.test(t)){x.Type="Credit Card";if(m&&!x["Check / CC #"])x["Check / CC #"]=m[1]}
  if(/^final$/i.test(x["Payment Category"]||""))x["Payment Category"]="Balance due";
}
/* Accounting Storage Revenue by invoice date: every line is always listed, with $0.00 when nothing was invoiced */
function sr12Stor(rows,s){
  if(s.by==="payment")return rows;
  const L=["Balance Forward","Credit Card Fee","Custom","Hourly Labor","Late Fee","Monthly Perm","Monthly SIT","OS Item","Valuation Perm","Valuation SIT","Vault Access","Warehouse Handling","Taxes","Credits"];
  const g=new Map(L.map(l=>[l.toLowerCase(),{Category:l,Amount:0}])),as={"monthly storage":"monthly sit"},tail=[];
  rows.forEach(x=>{if(x._b){tail.push(x);return}const k=String(x.Category||"").toLowerCase(),o=g.get(as[k]||k);if(o)o.Amount=r2(o.Amount+num(x.Amount));else g.set(k,{...x})});
  const a=k=>num((g.get(k)||{}).Amount),i=tail.findIndex(x=>x.Category==="Total Invoiced"),t=i<0?{Category:"Total Invoiced",Amount:0,_b:true}:tail.splice(i,1)[0];
  const net={Category:"Net Invoiced Less taxes and credits",Amount:r2(num(t.Amount)-a("taxes")-Math.abs(a("credits"))),_b:true};
  return [...g.values(),t,net,...tail.filter(x=>x.Category!==net.Category)];
}

/* ---------- the report catalogue (same names, areas, descriptions and columns as Smart Insights) ---------- */
const DF_MOVE=[["service","Move Date"],["received","Received Date"],["booked","Booked Date"]];
const R=[
 {k:"sp_perf",n:"Sales Person Performance",a:"Sales",d:"An overview of how your sales people are performing.",per:"thisMonth",df:DF_MOVE,
  cols:[C("Name"),C("# Leads Received","int"),C("Bad","int",{of:"# Leads Received"}),C("Sent","int",{of:"# Leads Received"}),C("Pending","int",{of:"# Leads Received"}),
        C("Booked","int",{of:"# Leads Received"}),C("Lost","int",{of:"# Leads Received"}),C("Cancelled","int",{of:"# Leads Received"}),C("Booked Total","money"),C("Average Booking","money")],
  prep:r=>{r["Average Booking"]=r.Booked?r["Booked Total"]/r.Booked:0},
  cards:[["Leads Received","sum","# Leads Received","int"],["Bad","sum","Bad","int","# Leads Received"],["Sent","sum","Sent","int","# Leads Received"],["Pending","sum","Pending","int","# Leads Received"],
         ["Booked","sum","Booked","int","# Leads Received"],["Lost","sum","Lost","int","# Leads Received"],["Cancelled","sum","Cancelled","int","# Leads Received"],["Booked Total","sum","Booked Total","money"],
         ["Average Booking","ratio","Booked Total","money","Booked"]]},
 {k:"sp_act_sum",n:"Sales Person Activity Summary",a:"Sales",d:"Aggregate information about your sales team.",per:"thisMonth",
  cols:["Sales Person","# Booked","# Quotes Sent","# Opportunities","# Emails","# Total Calls","# Calls (Manual)","# Calls (RingCentral)","# Calls - No Answer","# Calls - Connected","# Calls - Other","# Inbound Calls","# Texts Sent","# Follow-ups Completed","# Auto Follow-ups Removed"].map((l,i)=>C(l,i?"int":"txt",l==="# Auto Follow-ups Removed"?{h:"# Auto Follow-ups Deleted"}:undefined)).concat([C("$ Booked","money")]),
  drill:"sp_act_det"},
 {k:"sp_act_det",n:"Sales Person Activity Details",a:"Sales",d:"Detailed timeline of a sales person for a day.",per:"yesterday",person:true,
  cols:[C("Activity Time","dt"),C("Details")]},
 {k:"rev_fcst",n:"Revenue Forecast",a:"Sales",d:"Revenue estimates for the current and future months.",per:"all",nodate:true,by:[["","By Opportunity"],["job","By Job"]],
  cols:[C("Date"),C("# Not Booked","int"),C("Unbooked Revenue","money"),C("# Booked","int"),C("Booked Revenue","money"),C("# Completed","int"),C("Completed Revenue","money"),C("Committed Revenue","money"),C("Total Taxes","money"),C("Total Tips","money")]},
 {k:"opp_move",n:"Opportunities by Move Date",a:"Sales",d:"Opportunities by the date of the move.",per:"thisMonth",
  cols:[C("Customer","txt",{link:1}),C("Email"),C("Phone","phone"),C("Move Date","date"),C("Date First Sent","date"),C("Lead Status"),C("Quote #","txt",{link:1}),C("Total Estimated Cost","money"),C("Service Type"),C("Branch"),C("Sales Person"),C("Estimator"),C("Move Coordinator"),C("Move Date Is TBD","txt",{h:"Move Date is TBD"})],
  cards:[["Weight","sumavg","_weight","lbs"],["Volume","sumavg","_volume","cuft"],["Estimated Amount","sumavg","Total Estimated Cost","money"]]},
 {k:"new_leads",n:"New Leads",a:"Sales",d:"Leads received by referral source.",per:"yesterday",
  cols:[C("Quote #","txt",{link:1}),C("Customer Name"),C("Customer Email"),C("Customer Phone","phone"),C("Referral Source"),C("Received At","date"),C("Move Date","date"),C("Origin"),C("Destination")]},
 {k:"moves_sold",n:"Moves Sold",t:"Moves Sold by Zip Code",a:"Sales",d:"Moves grouped by origin or destination zip code.",per:"thisMonth",by:[["origin","By Origin"],["destination","By Destination"]],df:[["service","Service Date"],["booked","Booked Date"]],
  cols:[C("Zip Code"),C("# of Opportunities","int"),C("Total Amount","money"),C("Average Amount","money")]},
 {k:"natexp",n:"NationalExpress Move Referral Details",a:"Sales",d:"Details of leads sent to NationalExpress Move.",per:"thisMonth",df:[["referral","Referral Date"]],none:true,nohelp:true,
  cols:[C("Referral Date","date"),C("Referral #"),C("Customer Name"),C("Move Date","date"),C("Status"),C("Sent By Sales Person"),C("Completed Date","date"),C("Commission","money")]},
 {k:"lost_det",n:"Lost Leads & Opportunities Details",ord:["Lost Date"],a:"Sales",d:"Details of leads / opportunities lost by date range.",per:"thisMonth",df:[["service","By Move Date"],["lost","By Lost Date"],["received","By Received Date"]],
  cols:[C("Quote #","txt",{link:1}),C("Name"),C("Lost Date","date"),C("Move Date","date"),C("Reason"),C("Est. Dollar Amount","money"),C("Date Received","dt"),C("Time to First Contact","mins")]},
 {k:"lost_sum",n:"Lost Leads & Opportunities Summary",a:"Sales",d:"Summation of leads / opportunities lost by reason.",per:"thisMonth",df:[["service","By Move Date"],["lost","By Lost Date"],["received","By Received Date"]],
  cols:[C("Reason"),C("Count","int"),C("Percentage","pct")]},
 {k:"lead_status",n:"Lead Status",ord:["Service Date","Received At"],nf:1,a:"Sales",d:"Status of leads received by date range.",per:"thisMonth",df:[["received","Received Date"],["service","Service Date"]],
  cols:[C("Quote #","txt",{link:1}),C("Branch Name"),C("Status"),C("Lead Status"),C("Service Type"),C("Volume/Weight"),C("Received At","dt",{h:"Received at"}),C("Service Date","date"),C("Quote Sent","sent"),C("Sales Person"),C("Estimator"),C("Move Coordinator"),C("Time to Contact","mins"),C("Last Communication","dt"),C("Referral Source"),C("Estimated Revenue","money")],
  cards:[["Time To Contact (Avg)","avg","Time to Contact","mins"],["Weight","sumavg","_weight","lbs"],["Volume","sumavg","_volume","cuft"]]},
 {k:"canc_sum",n:"Cancellation Summary",a:"Sales",d:"Overview of cancelled jobs.",per:"thisMonth",cols:[C("Reason"),C("Count","int"),C("Percentage","pct")]},
 {k:"canc_det",n:"Cancellation Details",ord:["Cancelled Date"],a:"Sales",d:"Detailed listing of cancelled jobs.",per:"thisMonth",
  cols:[C("Quote #","txt",{link:1}),C("Name"),C("Amount","money"),C("Reason"),C("Cancelled Date","date"),C("Service Type"),C("Move Date","date"),C("Phone","phone"),C("Email")]},
 {k:"survey_pct",n:"Booking Percent by Survey Type",nocount:true,prep:x=>["Avg. Job Value","Avg. Volume","Avg. Weight"].forEach(k=>{x[k]=x[k]||0}),a:"Sales",d:"Booking percentages by the type of survey performed.",per:"thisMonth",df:[["service","Service Date"],["received","Received Date"]],
  cols:[C("Type"),C("Total Opportunities","int"),C("Total Booked","int"),C("Total Booked (%)","pct"),C("Total Booked ($)","money"),C("Avg. Job Value","money"),C("Avg. Volume","num"),C("Avg. Weight","num")]},
 {k:"booked_svc",n:"Booked Opportunities by Service Date",a:"Sales",d:"This report shows all booked opportunities by service date.",per:"thisMonth",cols:"BOOKED",cards:"BOOKED"},
 {k:"booked_bk",n:"Booked Opportunities by Date Booked",a:"Sales",d:"This report shows all booked opportunities by date booked.",per:"thisMonth",cols:"BOOKED",cards:"BOOKED"},
 {k:"bad_leads",n:"Bad Leads",a:"Sales",d:"This report shows bad leads by date lead received.",per:"thisMonth",
  cols:[C("Provider"),C("Customer Name","txt",{link:1}),C("Customer Email"),C("Customer Phone","phone"),C("Move Date","date"),C("Date Lead Received","date"),C("Lead Bad Reason")]},

 {k:"tasks",n:"Task Report",a:"Operations",d:"A list of each task added into SmartMoving with details on completion, assignment, and due dates.",per:"thisMonth",df:[["due","Due Date"],["created","Created Date"],["completed","Completed Date"]],
  cols:[C("Task Name"),C("Status"),C("Created Date","date"),C("Due Date","date"),C("Completed Date","date"),C("Assigned"),C("Priority"),C("Customer Name","txt",{link:1}),C("Quote Number"),C("Claim Number"),C("Type")],sm:"Task Report",smd:"Due Date"},
 {k:"containers",n:"Containers",a:"Operations",d:"See the status of all your storage containers.",per:"all",nodate:true,by:[["","All"],["used","In Use"],["empty","Empty"]],go:["storage","Open Storage"],
  cols:[C("Warehouse"),C("Container Number","txt",{link:1}),C("Type"),C("Volume Capacity (CUFT)","int"),C("Weight Capacity (LBS)","int"),C("Accounts"),C("Zone"),C("Aisle"),C("Row"),C("Shelf"),C("Status")],
  cards:[["Total Containers","count"]],empty:"No containers yet. Add containers on a storage account in the Storage tab and they show up here."},
 {k:"storage_accts",n:"Storage Accounts",a:"Operations",d:"Storage account details.",per:"all",nodate:true,by:[["active","Active"],["all","All Accounts"],["closed","Closed"]],go:["storage","Open Storage"],
  prep:x=>{x._next=/active|open/i.test(x.Status||"")?val(x,"$ Recurring Storage")||0:0},
  cols:[C("Account #","txt",{link:1}),C("Name"),C("Email"),C("Customer Phone Number","phone"),C("Status"),C("Move In Date","date"),C("Move Out Date","date"),C("Estimated Move Out Date","date"),C("$ Recurring Storage","money"),C("Container Count","int"),C("Moving Pads Used","int"),C("OS Item Count","int"),C("Card on File"),C("Auto-Collect"),C("Tax Exempt"),C("Late Fees Waived"),C("Next Invoice Date","date"),C("Volume","int"),C("Weight","int"),C("0-30 Days","money"),C("31-60 Days","money"),C("61-90 Days","money"),C("90+ Days","money")],
  cards:[["Total Storage Accounts","count"],["Total Outstanding Balance","sum","_bal","money"],["Total Estimated Next Invoice","sum","_next","money"],["Volume","sum","Volume","cuft"],["Weight","sum","Weight","lbs"]]},
 {k:"profit_det",n:"Profitability Details",newest:"Service Date",a:"Operations",d:"Profitability information per opportunity.",per:"thisMonth",
  cols:[C("Quote #","txt",{link:1}),C("Branch"),C("Customer","txt",{link:1}),C("Service Type"),C("Service Date","date"),C("Opportunity Type"),C("Moving From"),C("Moving To","txt",{h:"Moving to"}),C("Weight (lbs)","int",{h:"Weight (LBS)"}),C("Estimated Amount","money"),C("Revenue","money"),C("Profit Amount","money"),C("Profit Percent","pct"),C("Sales Person"),C("Estimator"),C("Referral Source")],
  cards:[["Overall Average Profitability","pctratio","Profit Amount","pct","Revenue"],["Revenue","sumavg","Revenue","money"],["Profit","sumavg","Profit Amount","money"]]},
 {k:"materials_sold",n:"Materials Sold",a:"Operations",d:"Materials sold on completed jobs.",per:"thisMonth",exp:"Materials Sold",expd:"Job Date",agg:1},
 {k:"login",n:"Login History",a:"Operations",d:"See a detailed list of users who have recently logged into your SmartMoving instance.",per:"thisMonth",exp:"Login History",expd:"Login Time Stamp"},
 {k:"itemized",n:"Itemized Profitability",a:"Operations",d:"Itemized profitability information, such as additional services and materials per job.",per:"thisMonth",exp:"Itemized Profitability",expd:"_day",
  cards:[["Profit","sumper","Line-Item Profit","money","Customer"],["Revenue","sumper","Line-Item Revenue","money","Customer"],["Expense","sumper","Line-Item Expense","money","Customer"]]},
 {k:"acc_sum",n:"Estimate Accuracy Summary",a:"Operations",d:"View your accuracy by sales person, foreman, or estimator.",per:"lastWeek",by:[["","By Sales Person"],["foreman","By Foreman"],["estimator","By Estimator"]],
  cols:[C("Name"),C("Total $ Over/Under","money"),C("Average $ Over/Under","money"),C("Average $ Over/Under (%)","pct"),C("Total Time Over/Under","hrs"),C("Total Time Over/Under (%)","pct"),C("Jobs in Range (%)","pct"),C("Jobs Left Out","int")]},
 {k:"acc_det",n:"Estimate Accuracy Details",newest:"Job Date",a:"Operations",d:"See accuracy information per job.",per:"lastWeek",
  cols:[C("Job Number","txt",{link:1}),C("Job Date","date"),C("Customer Name","txt",{link:1}),C("Weight (lbs)","int",{h:"Weight (LBS)"}),C("Volume (cuft)","int",{h:"Volume (CUFT)"}),C("Service Type"),C("Referral Source"),C("Total Estimated","money"),C("Total Billed","money"),C("Total Billed Variance","money"),C("Estimated Hours","hrs",{z:1}),C("Actual Hours","hrs"),C("Total Hours Variance","hrs"),C("Quoted Range"),C("Range Result"),C("Crew Members")],
  prep:x=>{const q=quoted(val(x,"Total Estimated")),b=val(x,"Total Billed");x["Quoted Range"]=q?FMT.money(q[0])+" - "+FMT.money(q[1]):"";x["Range Result"]=!q||b==null?"":b<q[0]?"Under Range":b>q[1]?"Over Range":"In Range"},
  cards:[["Billed Variance","sumavg","Total Billed Variance","money"],["Hours Variance","sumavg","Total Hours Variance","hrs"],["Total Estimated","sumavg","Total Estimated","money"],["Total Billed","sumavg","Total Billed","money"],["Estimated Hours","sumavg","Estimated Hours","hrs"],["Actual Hours","sumavg","Actual Hours","hrs"]]},
 {k:"employees",n:"All Employee Data",a:"Operations",d:"Detailed information for Crew Members and Office Users including contact, employment, license, and payroll data.",per:"all",
  cols:[C("Name"),C("Title"),C("Email"),C("Phone","phone"),C("Role"),C("Employee #"),C("Branch"),C("Employment Type"),C("Hire Date","date"),C("Termination Date","date"),C("Pay Type"),C("Labor Hourly Rate","money"),C("Pay Status"),C("Notes")],sm:"All Employee Data"},
 {k:"tickets",n:"Customer Service Tickets",a:"Operations",d:"Tickets by date created.",per:"thisMonth",go:["service","Open Customer Service"],
  cols:[C("Job #","txt",{link:1}),C("Status"),C("Ticket Name"),C("Customer"),C("Type"),C("Created","date"),C("Priority"),C("Assigned"),C("Last Activity","ago"),C("Follow-Up","dt")],sm:"Customer Service Tickets",smd:"Created"},
 {k:"crew_ratings",n:"Crew Ratings",a:"Operations",d:"This report shows the crew ratings by job date.",per:"lastMonth",go:["service","Open Customer Service"],
  cols:[C("Crew User Name"),C("Branch"),C("Job Number","txt",{link:1}),C("Customer"),C("Job Date","date"),C("Service Type"),C("Referral Source"),C("Rating","int"),C("Subpar Review Reasons"),C("Other Comments")],cards:[["Ratings","count"],["Average Rating","avg","Rating","num"]]},
 {k:"completed",n:"Completed Moves",dash:1,a:"Operations",d:"This report shows completed moves by service date.",per:"thisWeek",
  cols:[C("Quote #","txt",{link:1}),C("Service Type"),C("Customer Name"),C("Email"),C("Phone Number","phone"),C("Branch Name"),C("Moving From"),C("Moving To"),C("Service Date","date"),C("Hourly Rate","money"),C("Estimated Amount","money"),C("Invoiced Amount","money"),C("Referral Source"),C("Estimator"),C("Sales Person"),C("Move Coordinator"),C("Status")],
  cards:[["Estimated Amount","sumavg","Estimated Amount","money"],["Invoiced Amount","sumavg","Invoiced Amount","money"]]},
 {k:"claims",n:"Claims Management",a:"Operations",d:"A report showing all claims data including status, timeline, settlement details, and assigned adjusters.",per:"last90",dash:1,df:[["received","Claim Received Date"]],go:["service","Open Customer Service"],
  cols:[C("Claim Number","txt",{link:1}),C("Life Cycle"),C("Status"),C("Customer"),C("Complaint Type"),C("Agency"),C("Assigned To"),C("Claim Received Date","date"),C("Acknowledge Date","date"),C("Closed Date","date"),C("Days Open","int"),C("Items"),C("Weight (lbs)","int"),C("Claim Amount","money"),C("Settlement Amount","money"),C("Branch")],
  cards:[["Total Claims","count"],["Claim Amount","sum","Claim Amount","money"],["Claims Paid","sum","Settlement Amount","money"]]},
 {k:"addl_sold",n:"Additional Services Sold",a:"Operations",d:"Additional services sold by month for completed Jobs.",per:"thisMonth",exp:"Additional Services Sold",expd:"Job Date",agg:1},
 {k:"all_jobs",n:"All Jobs",a:"Operations",d:"All of your jobs by job date.",per:"thisMonth",cols:sr12Jobs(),
  cards:[["Jobs","count"],["Total Estimated","sum","Total Estimated Cost","money"],["Total Actual","sum","Total Actual Cost","money"],["Wages","sum","Wages","money"]]},
 {k:"materials_check",n:"Materials Checklist",a:"Operations",d:"Materials needed per-truck for a chosen date.",per:"tomorrow",
  cols:[C("Job Date","date"),C("Job Number","txt",{link:1}),C("Customer Name"),C("Trucks"),C("Volume","int"),C("Estimated Materials","money"),C("Materials Used","money")]},
 {k:"mover_check",n:"Mover Checklist",a:"Operations",d:"Crew members per dispatch slot.",per:"tomorrow",
  cols:[C("Job Date","date"),C("Job Number","txt",{link:1}),C("Customer Name"),C("Status"),C("Job Type"),C("Crew Members"),C("Trucks"),C("# Crew","int"),C("# Trucks","int"),C("Origin")]},
 {k:"storage_jobs",n:"Storage Jobs",a:"Operations",d:"Your booked inbound and outbound storage jobs.",per:"thisMonth",
  cols:[C("Job Number","txt",{link:1}),C("Type"),C("Job Date","date"),C("Opportunity Status"),C("Customer Name"),C("Email"),C("Phone","phone"),C("Volume","int"),C("Weight","int"),C("Account"),C("Account Status"),C("# Containers","int")]},

 {k:"mkt_roi",n:"Marketing ROI",a:"Marketing",d:"ROI-related statistics across your referral sources.",per:"thisMonth",df:[["service","Service Date"],["received","Received Date"]],
  cols:[C("Source"),C("Potential Opportunities","int"),C("Booked","int",{of:"Potential Opportunities"}),C("Completed","int",{of:"Potential Opportunities"}),C("Lost","int",{of:"Potential Opportunities"}),C("Cancelled","int",{of:"Potential Opportunities"}),C("Bad","int",{of:"Potential Opportunities"}),
        C("Actual Revenue","money"),C("Marketing Spent","money"),C("Cost Per Lead","money"),C("Marketing Spend %","pct",{h:"% Spent"}),C("Average Move","money"),C("Acquisition Cost","money"),C("ROI","pct")],
  cards:[["Total Number of Opportunities","sum","Potential Opportunities","int"],["Marketing Spent","sum","Marketing Spent","money"],["Average Lead Cost","rowavg","Cost Per Lead","money"],
         ["Average % Spent","rowavg","% Spent","pct"],["Revenue","sumavgrow","Actual Revenue","money"],["Acquisition Cost","sumavgrow","Acquisition Cost","money"]]},
 {k:"lead_src_conv",n:"Lead Source and Conversion Analysis",prep:x=>["Estimated Amount","Invoiced Amount"].forEach(k=>{x[k]=x[k]||0}),a:"Marketing",d:"Marketing statistics across all leads.",per:"yesterday",
  cols:["Quote #","Customer Name","Customer Email","Customer Phone","Referral Source","Received At","Move Date","Origin","Destination","Service Type","Estimated Amount","Invoiced Amount","Estimator","Sales Person","Booked Date","UTM Ad Group","UTM Campaign","UTM Content","UTM Custom Tracking","UTM Keyword","UTM Medium","UTM Source"]
   .map(l=>C(l,/Amount/.test(l)?"money":/At$|Date$/.test(l)?"date":"txt",Object.assign(l==="Quote #"?{link:1}:{},{h:l.replace(/^UTM /,"Utm ").replace("Received At","Received at")})))},
 {k:"src_funnel",n:"Lead Source Funnel",a:"Marketing",d:"Each lead source from lead to booked: bad leads, estimates sent, booked, lost, booking rate and speed of first contact.",per:"thisMonth",df:[["received","Received Date"],["service","Service Date"],["booked","Booked Date"]],
  cols:[C("Source"),C("Leads","int"),C("Bad","int",{of:"Leads"}),C("Estimates Sent","int",{of:"Leads"}),C("Booked","int",{of:"Leads"}),C("Lost","int",{of:"Leads"}),C("Cancelled","int",{of:"Leads"}),C("Still Open","int",{of:"Leads"}),C("Booking Rate","pct"),C("Booked Amount","money"),C("Average Booked Move","money"),C("Minutes to First Contact","int")],
  cards:[["Leads","sum","Leads","int"],["Bad Leads","sum","Bad","int"],["Booked","sum","Booked","int"],["Booked Amount","sum","Booked Amount","money"]]},
 {k:"src_trend",n:"Lead Source by Month",a:"Marketing",d:"Leads, bookings and revenue for every lead source, month by month.",per:"thisYear",df:[["received","Received Date"],["service","Service Date"],["booked","Booked Date"]],
  cols:[C("Month"),C("Source"),C("Leads","int"),C("Bad","int",{of:"Leads"}),C("Booked","int",{of:"Leads"}),C("Booking Rate","pct"),C("Booked Amount","money"),C("Completed Revenue","money")],
  cards:[["Leads","sum","Leads","int"],["Booked","sum","Booked","int"],["Booked Amount","sum","Booked Amount","money"],["Completed Revenue","sum","Completed Revenue","money"]]},
 {k:"utm_rep",n:"UTM Report",a:"Marketing",d:"Leads grouped by the UTM tags on the link they came in through (source, medium, campaign, content), with bookings.",per:"thisMonth",df:[["received","Received Date"],["service","Service Date"]],
  empty:"No lead in this period came in with UTM tags. The website form does not pass UTM tags to the CRM or Smart Moving yet.",
  cols:[C("Lead Source"),C("UTM Source"),C("UTM Medium"),C("UTM Campaign"),C("UTM Content"),C("Leads","int"),C("Bad","int",{of:"Leads"}),C("Booked","int",{of:"Leads"}),C("Booking Rate","pct"),C("Booked Amount","money")],
  cards:[["Leads with UTM tags","sum","Leads","int"],["Booked","sum","Booked","int"],["Booked Amount","sum","Booked Amount","money"]]},
 {k:"calls_line",n:"Calls by Tracking Number",a:"Marketing",d:"Incoming RingCentral calls for each company number: unique callers, new callers, answered or not, and how many became leads and booked jobs.",per:"thisMonth",
  cols:[C("Line"),C("Incoming Calls","int"),C("Incoming Unique Callers","int"),C("New Callers","int",{of:"Incoming Unique Callers"}),C("Answered","int",{of:"Incoming Unique Callers"}),C("Never Answered","int",{of:"Incoming Unique Callers"}),C("Answer Rate","pct"),C("Callers With a Lead","int",{of:"Incoming Unique Callers"}),C("Booked","int",{of:"Incoming Unique Callers"}),C("Booked Amount","money")],
  cards:[["Incoming Calls","sum","Incoming Calls","int"],["Incoming Unique Callers","sum","Incoming Unique Callers","int"],["Never Answered","sum","Never Answered","int"],["Booked","sum","Booked","int"],["Booked Amount","sum","Booked Amount","money"]]},
 {k:"missed_calls",n:"Missed Calls and Callbacks",a:"Sales",d:"Every caller we did not answer (RingCentral): when they called, on which number, whether and how fast we called or texted back, whether we ever spoke with them, and whether they booked. A call picked up within 90 seconds on another line is not counted as missed.",per:"last30",
  cols:[C("Date","date"),C("Time"),C("Line"),C("Caller"),C("Customer","txt",{link:1}),C("Missed Calls","int"),C("Left Voicemail"),C("Called or Texted Back"),C("Minutes to Call Back","int"),C("Spoke With Them"),C("Lead Status"),C("Booked Amount","money")],
  cards:[["Missed Callers","count"],["Missed Calls","sum","Missed Calls","int"],["Average Minutes to Call Back","avg","Minutes to Call Back","int"],["Booked Amount","sum","Booked Amount","money"]]},
 {k:"missed_hours",n:"Missed Calls by Hour",a:"Sales",d:"Incoming RingCentral calls by hour of the day: answered, missed, and missed calls where nobody called back or reached the caller within 24 hours.",per:"last30",
  cols:[C("Hour"),C("Incoming Calls","int"),C("Answered","int",{of:"Incoming Calls"}),C("Missed","int",{of:"Incoming Calls"}),C("Missed %","pct"),C("Missed, No Contact in 24 Hours","int",{of:"Incoming Calls"})],
  cards:[["Incoming Calls","sum","Incoming Calls","int"],["Missed","sum","Missed","int"],["Missed, No Contact in 24 Hours","sum","Missed, No Contact in 24 Hours","int"]]},
 {k:"speed_lead",n:"Speed to Lead",a:"Sales",d:"How fast each new lead got its first outgoing call (RingCentral call log, automatic call-outs included) and how each speed group books. Leads from before Oct 19, 2025 are left out because the call log starts there.",per:"last30",
  cols:[C("First Call to the Lead"),C("Leads","int"),C("% of Leads","pct"),C("Booked","int",{of:"Leads"}),C("Booking Rate","pct"),C("Booked Amount","money")],
  cards:[["Leads","sum","Leads","int"],["Booked","sum","Booked","int"],["Booked Amount","sum","Booked Amount","money"]]},
 {k:"repeat_value",n:"Repeat and Referral Customers",a:"Marketing",d:"Year by year: customers, completed moves and revenue, how much came from customers who had moved with us before (same phone number), and moves from referral sources.",per:"all",
  cols:[C("Year"),C("Customers","int"),C("Completed Moves","int"),C("Revenue","money"),C("Returning Customers","int",{of:"Customers"}),C("Moves by Returning Customers","int",{of:"Completed Moves"}),C("Revenue From Returning Customers","money"),C("Returning Share of Revenue %","pct"),C("Referral Moves","int"),C("Referral Revenue","money"),C("Average Revenue per Customer","money")],
  cards:[["Revenue","sum","Revenue","money"],["Revenue From Returning Customers","sum","Revenue From Returning Customers","money"],["Referral Revenue","sum","Referral Revenue","money"]]},
 {k:"reviews",n:"Google and Yelp Reviews",a:"Marketing",d:"Every Google and Yelp review with its rating, whether it was answered, and the job it belongs to when known.",per:"last90",
  cols:[C("Date","date"),C("Platform"),C("Location"),C("Rating","int"),C("Reviewer"),C("Review"),C("Replied"),C("Quote #","txt",{link:1})],
  cards:[["Reviews","count"],["Average Rating","avg","Rating","int"]]},
 {k:"direct_mail",n:"Direct Mail",a:"Marketing",d:"Mailers month by month: cards prepared, printed and sent, calls to the mailer numbers, website visits from the QR code, leads and booked jobs. Attribution is approximate.",per:"thisYear",
  cols:[C("Month"),C("Cards Prepared","int"),C("Printed and Sent","int"),C("Incoming Calls","int"),C("Incoming Unique Callers","int"),C("New Callers","int",{of:"Incoming Unique Callers"}),C("Website Visits","int"),C("Leads","int"),C("Booked","int",{of:"Leads"}),C("Booked Amount","money")],
  cards:[["Incoming Unique Callers","sum","Incoming Unique Callers","int"],["Leads","sum","Leads","int"],["Booked","sum","Booked","int"],["Booked Amount","sum","Booked Amount","money"]]},
 {k:"affiliates",n:"Affiliates",a:"Marketing",d:"Contact information related to your company’s affiliates.",per:"all",exp:"Affiliates"},

 {k:"payroll",n:"Payroll",a:"Accounting",d:"Detailed information for all employee wages.",per:"thisMonth",df:[["service","Job Date"]],
  cols:[C("Employee"),C("Number"),C("Branch"),C("Date","date"),C("Description"),C("Invoice Subtotal Commission","money"),...SR12_COMM,C("Hours","num"),C("Hourly Rate","money"),C("Hourly Earnings","money"),C("Tips","money"),C("Lump Sum Payments","money"),C("Crew Bonus","money"),C("Deductions","money"),C("Total","money")],
  cards:[["Matching Records","count"],["Hours","sum","Hours","num"],["Hourly Earnings","sum","Hourly Earnings","money"],["Commission","sum","Invoice Subtotal Commission","money"],["Total","sum","Total","money"]],sm:"Payroll",smd:"Date"},
 {k:"missing_dep",n:"Missing Deposits",sub:"Booked opportunities that do not have a deposit",a:"Accounting",d:"Booked opportunities that do not have a deposit.",per:"all",df:[["service","Move Date"],["booked","Booked Date"]],
  cols:[C("Quote #","txt",{link:1}),C("Status"),C("Customer"),C("Email"),C("Branch"),C("Date","date"),C("Type"),C("Sales Person"),C("Booked Date","date"),C("Estimated Amount","money")],
  cards:[["Booked Without Deposit","count"],["Estimated Amount","sum","Estimated Amount","money"]]},
 {k:"pay_ratio",n:"Payment Ratio",a:"Accounting",d:"Ratio of payments by payment type.",per:"yesterday",cols:[C("Payment Type"),C("# Payments","int"),C("Amount","money"),C("Ratio (%)","pct")]},
 {k:"storage_rev",n:"Accounting Storage Revenue",a:"Accounting",d:"Revenue breakdown for storage by invoice date or payment date.",per:"thisMonth",by:[["","Invoice Date"],["payment","Payment Date"]],nosort:true,whole:sr12Stor,go:["storage","Open Storage"],
  cols:[C("Category"),C("Amount","money")]},
 {k:"unapplied",n:"Unapplied Storage Payments",sub:"Payments with a balance",a:"Accounting",d:"Storage payments that are not fully applied.",per:"all",nodate:true,go:["storage","Open Storage"],
  cols:[C("Storage Account #","txt",{link:1}),C("Customer","txt",{link:1}),C("Status"),C("Payment Date","date"),C("Type"),C("Payment Amount","money"),C("Payment Unapplied","money")],
  cards:[["Payments With a Balance","count"],["Unapplied","sum","Payment Unapplied","money"]],sm:"Unapplied Storage Payments"},
 {k:"comm_sum",n:"Sales Commission Summary",a:"Accounting",d:"Summary of sales commission data by sales person.",per:"thisMonth",rate:true,
  cols:[C("Sales Person"),C("Total Estimated","money"),C("Invoiced (Before Taxes and Tip)","money"),C("Total Invoiced (Including Taxes and Tip)","money"),C("Commission Base","money"),C("Calculated Commissions","money"),C("Lump Sums","money"),C("Deductions","money"),C("Net Commissions","money")],sm:"Sales Commission Summary"},
 {k:"comm_det",n:"Sales Commission Details",a:"Accounting",d:"Detailed sales commission data by sales person.",per:"thisMonth",rate:true,
  cols:["Sales Person","Branch","Job Number","Service Type","Date","Drop Off Date","Customer","Referral","Total Estimated","Invoiced","Labor","Materials","Additional Services","Trip Fees","Truck Fees","Fuel Surcharges","Travel Time Fees","Prepaid Storage","Warehouse Handling","Discounts","Other Fees","Valuation","Tips","Taxes","Commissions","Lump Sum","Deductions","Net Commissions"]
   .map((l,i)=>C(l,i<8?(/Date/.test(l)?"date":"txt"):"money",l==="Job Number"?{link:1}:{})),sm:"Sales Commission Details",smd:"Date"},
 {k:"refunds",n:"Refunds",a:"Accounting",d:"Detailed information about all refunds issued.",per:"thisMonth",
  cols:[C("Quote/Account #","txt",{link:1}),C("Customer Name","txt",{link:1}),C("Branch"),C("Payment Type"),C("Payment","money"),C("Refund","money"),C("CC #"),C("Refund Date","date"),C("Refunded By"),C("Is Record Only Refund"),C("Refund Reason")],sm:"Refunds",smd:"Refund Date"},
 {k:"payroll_sum",n:"Payroll Summary",dash:1,a:"Accounting",d:"Payroll information grouped by employee, branch, and role.",per:"lastWeek",
  cols:[C("Name"),C("Employee #"),C("Employment Type"),C("Branch"),C("Role"),C("Hourly Rate","money"),C("Hours","num"),C("Hourly Amount","money"),C("Tip Amount","money"),C("Commission Amount","money"),C("Crew Bonus Amount","money"),C("Other Amount","money"),C("Deduction Amount","money"),C("Total Amount","money")],
  cards:[["Total Hours","sum","Hours","num"],["Total Tips","sum","Tip Amount","money"],["Total Hourly Wages","sum","Hourly Amount","money"],["Total Crew Bonuses","sum","Crew Bonus Amount","money"],["Total Commissions","sum","Commission Amount","money"],["Total Other Wages","sum","Other Amount","money"],["Total Deductions","sum","Deduction Amount","money"],["Total Amount","sum","Total Amount","money"]],sm:"Payroll Summary"},
 {k:"payments",n:"Payments",dash:1,nohelp:true,prep:sr12Pay,a:"Accounting",d:"Detailed information about all payments received.",per:"today",
  cols:[C("Quote/Account #","txt",{link:1}),C("Customer Name"),C("Type"),C("Amount","money"),C("CC Fee","money"),C("Check / CC #"),C("CC Conf Code"),C("Terminal ID"),C("Merchant Ref"),C("Date","date"),C("Branch"),C("Custom Payment Description"),C("Payment Category")],
  cards:[["Payment Amount","sum","Amount","money"],["Refund Amount","sum","_refund","money"],["Net Payments","net","Amount","money","_refund"],["Credit Card Fees","sum","CC Fee","money"]],sm:"Payments",smd:"Date"},
 {k:"outstanding",n:"Outstanding Balances",a:"Accounting",d:"Shows which completed and closed opportunities still have an outstanding balance.",per:"thisMonth",
  cols:[C("Customer Name"),C("Quote #","txt",{link:1}),C("Service Date","date"),C("Invoice Sent At","date"),C("Opportunity Total","money"),C("Payments","money"),C("Balance","money")],
  cards:[["Opportunities","count"],["Total Balance","sum","Balance","money"]]},
 {k:"job_rev",n:"Accounting Job Revenue",a:"Accounting",d:"Revenue breakdown for jobs by move date or close date.",per:"thisMonth",df:[["service","Job Date"],["closed","Close Date"],["completed","Completed Date"]],nosort:true,whole:rows=>rows.filter(x=>num(x.Amount)||!/^(Fuel, Trip|Other Fees)/.test(x.Category)),
  cols:[C("Category"),C("Amount","money")]}
];
const BOOKED_COLS=[C("Quote #","txt",{link:1}),C("Status"),C("Customer Name"),C("Email"),C("Phone Number","phone"),C("Branch Name"),C("Moving From"),C("Moving To"),C("Service Date","date"),C("Service Type"),C("Weight","num"),C("Volume","num"),C("Hourly Rate","money"),C("Estimated Amount","money"),C("Invoiced Amount","money"),C("Referral Source"),C("Estimator"),C("Sales Person"),C("Move Coordinator"),C("Booked Date","date")];
const BOOKED_CARDS=[["Weight","sumavg","Weight","lbs"],["Volume","sumavg","Volume","cuft"],["Estimated Amount","sumavg","Estimated Amount","money"],["Invoiced Amount","sumavgnz","Invoiced Amount","money"]];
R.forEach(r=>{if(r.cols==="BOOKED")r.cols=BOOKED_COLS;if(r.cards==="BOOKED")r.cards=BOOKED_CARDS});
const BYK=Object.fromEntries(R.map(r=>[r.k,r]));
const AREAS=["Sales","Operations","Marketing","Accounting"];
/* Smart Moving's own order on its All Reports tab (Dec 19, 2026); CRM-only reports follow */
const SM_ORDER=["sales person performance","sales person activity summary","sales person activity details","revenue forecast","opportunities by move date","new leads","nationalexpress move referral details","moves sold","lost leads & opportunities details","lost leads & opportunities summary","lead status","cancellation summary","cancellation details","booking percent by survey type","booked opportunities by service date","booked opportunities by date booked","bad leads","task report","containers","storage accounts","profitability details","materials sold","login history","itemized profitability","estimate accuracy summary","estimate accuracy details","all employee data","customer service tickets","crew ratings","completed moves","claims management","additional services sold","marketing roi","lead source and conversion analysis","affiliates","all jobs","materials checklist","mover checklist","storage jobs","payroll","missing deposits","payment ratio","accounting storage revenue","unapplied storage payments","sales commission summary","sales commission details","refunds","payroll summary","payments","outstanding balances","accounting job revenue"];
const smIdx=r=>{const i=SM_ORDER.indexOf(r.n.toLowerCase());return i<0?1000+AREAS.indexOf(r.a)*100+R.indexOf(r):i};
const IC={
 starOn:'<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 17.3l6.2 3.7-1.6-7 5.4-4.7-7.1-.6L12 2 9.1 8.7 2 9.3l5.4 4.7-1.6 7z"/></svg>',
 starOff:'<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" d="M12 3.2l2.6 6 6.5.6-4.9 4.3 1.5 6.4L12 17.1l-5.7 3.4 1.5-6.4-4.9-4.3 6.5-.6z"/></svg>',
 kebab:'<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="3" r="1.4" fill="currentColor"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/><circle cx="8" cy="13" r="1.4" fill="currentColor"/></svg>',
 sort:'<svg width="7" height="10" viewBox="0 0 7 10" aria-hidden="true"><path d="M3.5 0L7 4H0zM3.5 10L0 6h7z" fill="currentColor"/></svg>',
 sortUp:'<svg width="7" height="10" viewBox="0 0 7 10" aria-hidden="true"><path d="M3.5 0L7 4H0z" fill="currentColor"/></svg>',
 sortDn:'<svg width="7" height="10" viewBox="0 0 7 10" aria-hidden="true"><path d="M3.5 10L0 6h7z" fill="currentColor"/></svg>',
 cal:'<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M2 6.5h12M5 1.5v3M11 1.5v3" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>',
 filter:'<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M4.5 8h7M7 12h2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>',
 hist:'<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13 3a9 9 0 0 0-9 9H1l3.9 3.9.1.1L9 12H6a7 7 0 1 1 2.1 5l-1.4 1.4A9 9 0 1 0 13 3zm-1 5v5l4.3 2.5.7-1.2-3.5-2.1V8z"/></svg>',
 help:'<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M6.2 6.2a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.1v.4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><circle cx="8" cy="11.6" r=".8" fill="currentColor"/></svg>',
 ext:'<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M9 2h5v5M14 2L7.5 8.5M12 9.5V14H2V4h4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 plus:'<svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor" opacity=".25"/><path d="M8 4.5v7M4.5 8h7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
 dl:'<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v8M4.5 6.5L8 10l3.5-3.5M2.5 13.5h11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'};
const AREA_AB={Sales:"SA",Operations:"OP",Marketing:"MK",Accounting:"AC"};

/* ---------- periods (same choices as Smart Moving's date button) ---------- */
const PERIODS=[["today","Today"],["yesterday","Yesterday"],["tomorrow","Tomorrow"],["thisWeek","This Week"],["lastWeek","Last Week"],["thisMonth","This Month"],["lastMonth","Last Month"],["nextMonth","Next Month"],["last30","Last 30 Days"],["last90","Last 90 Days"],["thisYear","This Year"],["lastYear","Last Year"],["all","All Time"],["custom","Custom range"]];
function range(per,c,base){
  const t=pd(base||(BOOT&&BOOT.today?BOOT.today:iso(new Date()))),Y=t.getFullYear(),M=t.getMonth(),D=t.getDate(),wd=(t.getDay()+6)%7;// SM weeks run Monday to Sunday
  const d=(y,m,x)=>iso(new Date(y,m,x));
  switch(per){
    case"today":return[iso(t),iso(t)];case"yesterday":return[d(Y,M,D-1),d(Y,M,D-1)];case"tomorrow":return[d(Y,M,D+1),d(Y,M,D+1)];
    case"thisWeek":return[d(Y,M,D-wd),d(Y,M,D-wd+6)];case"lastWeek":return[d(Y,M,D-wd-7),d(Y,M,D-wd-1)];
    case"thisMonth":return[d(Y,M,1),d(Y,M+1,0)];case"lastMonth":return[d(Y,M-1,1),d(Y,M,0)];case"nextMonth":return[d(Y,M+1,1),d(Y,M+2,0)];
    case"last30":return[d(Y,M,D-29),iso(t)];case"last90":return[d(Y,M,D-89),iso(t)];
    case"thisYear":return[d(Y,0,1),d(Y,11,31)];case"nextYear":return[d(Y+1,0,1),d(Y+1,11,31)];case"next12":return[iso(t),d(Y+1,M,D)];
    case"nextWeek":return[d(Y,M,D-wd+7),d(Y,M,D-wd+13)];
    case"thisQuarter":{const q=Math.floor(M/3)*3;return[d(Y,q,1),d(Y,q+3,0)]}case"lastQuarter":{const q=Math.floor(M/3)*3;return[d(Y,q-3,1),d(Y,q,0)]}case"nextQuarter":{const q=Math.floor(M/3)*3;return[d(Y,q+3,1),d(Y,q+6,0)]}case"lastYear":return[d(Y-1,0,1),d(Y-1,11,31)];
    case"custom":return[c.from||iso(t),c.to||iso(t)];default:return["",""];
  }
}

/* ---------- remembered per viewer: favorites, recently viewed ---------- */
const LS=k=>{try{return JSON.parse(localStorage.getItem("ins_"+k)||"null")}catch(_){return null}};
const LSset=(k,v)=>{try{localStorage.setItem("ins_"+k,JSON.stringify(v))}catch(_){}};
const IS={tab:LS("tab")||"all",q:"",cur:null,state:{},data:null,meta:null,sort:null,off:0,fopen:false,saved:null,hide:{},mine:null};
const hidden=k=>IS.hide[k]||(IS.hide[k]=new Set(LS("hide_"+k)||[]));
const vis=(r,cols)=>cols.filter(c=>!hidden(r.k).has(c.l));
async function loadSaved(){if(IS.saved)return IS.saved;try{IS.saved=((await iapi("saved_get"))||{}).list||[]}catch(e){fail(e);IS.saved=[]}return IS.saved}
/* saved insights and schedules are one shared list each: read it again right before every save, so nobody's newer entry (or the "already sent today" mark on a schedule) is written over.
   A failed read stops the save. */
async function editList(kind,fn){try{const cur=((await iapi(kind+"_get"))||{}).list||[],list=fn(cur);if(!list)return false;IS[kind]=((await iapi(kind+"_set",{list}))||{}).list||list;return true}catch(e){fail(e);return false}}
const meName=()=>(BOOT&&BOOT.me&&BOOT.me.name)||"";
const ownView=x=>!x.by||!meName()||x.by===meName();
const canEditView=x=>ownView(x)||!!(BOOT&&BOOT.me&&BOOT.me.role==="admin");
const here=()=>(location.hash||"").slice(1)==="insights";
/* drawing after a slow answer: only while the page is still open, and never over boxes somebody is ticking */
const redraw=()=>{if(here()&&!(IS.fcat&&IS.fcat!=="_person"))render()};
ST.ins=IS;
const favs=()=>LS("favs")||["sp_perf","lead_status","missing_dep","outstanding","payments","payroll_sum","rev_fcst","mkt_roi"];
const recent=()=>LS("recent")||{};

/* ---------- styles ---------- */
const css=`
.ins-list td a.nm{font-weight:600;color:var(--link);cursor:pointer}
.ins-star{background:none;border:0;cursor:pointer;font-size:17px;line-height:1;color:var(--muted);padding:0 4px}
.ins-star.on{color:#e0a02e}
.ins-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}
.ins-head h1{font-size:20px;margin:0}
.ins-head .sp{flex:1}
.ins-head select,.ins-head input{width:auto}
.ins-back{background:none;border:0;cursor:pointer;font-size:20px;color:var(--muted);padding:0 4px}
.ins-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin-bottom:14px}
.ins-card{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:12px 14px;box-shadow:var(--shadow)}
.ins-card .l{font-size:10.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--muted);font-weight:700}
.ins-card b{display:block;font-size:20px;font-weight:600;margin-top:4px}
.ins-card b small{font-size:12px;color:var(--muted);font-weight:600;margin-left:6px}
.ins-card .s{font-size:12px;color:var(--muted)}
.ins-tbl th{cursor:pointer;user-select:none}
.ins-tbl td{white-space:nowrap;max-width:380px;overflow:hidden;text-overflow:ellipsis}
.ins-tbl td.wrap{white-space:normal;max-width:640px}
.ins-tbl tr.tot td{font-weight:700;border-top:2px solid var(--line)}
.ins-tbl tr.clk{cursor:pointer}
.ins-tbl tr.clk:hover td{background:var(--accent-soft)}
.ins-tbl a.ql{color:var(--link);font-weight:600}
.ins-head .kick{font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700}
.ins-help{font-size:14px;color:var(--muted);cursor:help;font-weight:400;vertical-align:2px}
.ins-dd{position:relative;display:inline-block}
.ins-ddb{display:inline-flex;align-items:center;gap:6px}
.ins-ddb.i-on,.ins-head .btn.i-on{border-color:var(--accent);color:var(--link)}
.ins-n{display:inline-block;min-width:18px;padding:0 5px;border-radius:9px;background:var(--accent);color:var(--accent-ink);font-size:11px;line-height:18px;text-align:center}
.ins-ico{padding-left:9px;padding-right:9px;display:inline-flex;align-items:center}
.ins-pop{position:absolute;top:calc(100% + 6px);right:0;z-index:60;background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:0 10px 28px rgba(16,24,40,.18)}
.ins-menu{min-width:190px;padding:6px}
.ins-menu.i-right{right:0}
.ins-menu button{display:block;width:100%;text-align:left;background:none;border:0;padding:8px 12px;border-radius:6px;cursor:pointer;color:var(--text);font:inherit;white-space:nowrap}
.ins-menu button:hover{background:var(--accent-soft)}
.ins-menu button.i-sel{color:var(--link);font-weight:700}
.ins-menu button.i-sel:after{content:" ✓"}
.ins-date{display:flex;width:520px;max-width:92vw}
.ins-date .i-qp{width:170px;border-right:1px solid var(--line);padding:8px}
.ins-date .i-gh{display:flex;align-items:center;justify-content:space-between;padding:4px 2px 8px}
.ins-date .i-gh button,.ins-date .i-mh button{background:none;border:0;cursor:pointer;font-size:18px;color:var(--muted);padding:0 8px}
.ins-date .i-q{display:block;width:100%;text-align:left;background:none;border:0;padding:7px 10px;border-radius:6px;cursor:pointer;color:var(--text);font:inherit}
.ins-date .i-q:hover{background:var(--accent-soft)}
.ins-date .i-q.i-sel{background:var(--accent);color:var(--accent-ink);font-weight:600}
.ins-date .i-cal{flex:1;padding:10px 12px}
.ins-date .i-mh{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
.ins-date .i-mh select{width:auto;border:0;font-weight:700;background:none;color:var(--text);cursor:pointer}
.ins-date .i-wk,.ins-date .i-days{display:grid;grid-template-columns:repeat(7,1fr);text-align:center}
.ins-date .i-wk span{font-size:11px;color:var(--muted);font-weight:700;padding:4px 0}
.ins-date .i-d{background:none;border:0;height:32px;padding:0;cursor:pointer;color:var(--text);font:inherit;border-radius:0}
.ins-date .i-d:hover{background:var(--accent-soft)}
.ins-date .i-d.i-in{background:var(--accent-soft)}
.ins-date .i-d.i-end{background:var(--accent);color:var(--accent-ink);border-radius:50%;font-weight:700}
.ins-date .i-d.i-end,.ins-date .i-d.i-tdy:not(.i-in){width:32px;justify-self:center}
.ins-date .i-d.i-tdy:not(.i-end){box-shadow:inset 0 0 0 1.5px var(--accent);border-radius:50%}
.ins-date .i-ft{display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px}
.ins-back-drop{position:fixed;inset:0;background:rgba(16,24,40,.28);z-index:70}
.ins-drawer{position:fixed;top:0;right:0;bottom:0;width:380px;max-width:100vw;background:var(--panel);z-index:71;display:flex;flex-direction:column;box-shadow:-8px 0 28px rgba(16,24,40,.18)}
.ins-drawer .i-dh{display:flex;align-items:center;gap:8px;background:var(--accent);color:var(--accent-ink);padding:14px 16px;font-size:16px}
.ins-drawer .i-dh b{flex:1}
.ins-drawer .i-ib{background:none;border:0;color:inherit;font-size:18px;cursor:pointer;padding:0 4px}
.ins-drawer .i-db{flex:1;overflow:auto;padding:14px 16px}
.ins-drawer .i-df{display:flex;gap:8px;justify-content:flex-end;align-items:center;padding:12px 16px;border-top:1px solid var(--line)}
.ins-drawer .i-df .i-sp{flex:1}
.ins-drawer .i-vw{display:flex;gap:8px;align-items:center;margin-bottom:12px}
.ins-drawer .i-vw select{flex:1}
.ins-drawer .i-vf{display:flex;gap:6px;align-items:center;flex-wrap:wrap;background:var(--bg);border-radius:8px;padding:10px;margin-bottom:12px}
.ins-drawer .i-vf input[type=text],.ins-drawer .i-vf input:not([type]){flex:1;min-width:140px}
.ins-drawer .i-vf.i-cols{flex-direction:column;align-items:flex-start}
.ins-drawer .i-vf.i-cols label{display:flex;flex-direction:row;gap:6px;align-items:center;font-size:13px;font-weight:400;color:var(--text)}
.ins-drawer .i-vf input[type=checkbox]{width:auto}
.ins-drawer .i-cats{border-top:1px solid var(--line)}
.ins-drawer .i-cat{display:flex;width:100%;justify-content:space-between;align-items:center;gap:10px;background:none;border:0;border-bottom:1px solid var(--line);padding:13px 4px;cursor:pointer;font:inherit;color:var(--text);text-align:left}
.ins-drawer .i-cat:hover{background:var(--accent-soft)}
.ins-drawer .i-cat.i-in{cursor:default;font-weight:400;flex-direction:row;justify-content:space-between;align-items:center;color:var(--text);font-size:14px}
.ins-drawer .i-cat.i-in:hover{background:none}
.ins-drawer .i-cat .i-fs{display:block;font-size:12px;color:var(--link);font-weight:600;margin-top:2px}
.ins-drawer .i-cat .i-cv{color:var(--muted);font-size:18px}
.ins-drawer .ins-mode{width:auto;font-weight:700;font-size:12px;letter-spacing:.04em;margin-bottom:10px}
.ins-drawer #ins_fq{margin-bottom:8px}
.ins-drawer .i-ck label{display:flex;flex-direction:row;justify-content:flex-start;text-align:left;gap:8px;align-items:center;padding:7px 2px;margin:0;font-size:14px;font-weight:400;color:var(--text);cursor:pointer}
.ins-drawer .i-ck label.i-all{font-weight:700;border-bottom:1px solid var(--line);margin-bottom:4px}
.ins-drawer .i-ck input{width:auto;margin:0;flex:0 0 auto}
.ins-drawer .i-fl{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:var(--muted);margin-bottom:10px}
.ins-drawer .i-rad{display:flex;gap:18px;margin:4px 0 12px}
.ins-drawer .i-rad label{display:flex;flex-direction:row;gap:6px;align-items:center;cursor:pointer;font-size:14px;font-weight:400;color:var(--text)}
.ins-drawer .i-rad input{width:auto}
.ins-drawer .i-sch .i-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line);font-size:13px}
.ins-drawer .btn.i-link{background:none;border:0;color:var(--link);padding-left:0}
.ins-pager{display:flex;gap:2px;align-items:center;flex-wrap:wrap}
.ins-pager button{background:none;border:1px solid transparent;border-radius:6px;padding:4px 9px;cursor:pointer;color:var(--link);font:inherit}
.ins-pager button.i-on{border-color:var(--line);background:var(--panel);color:var(--text);font-weight:700}
.ins-pager button:disabled{color:var(--muted);cursor:default}
.ins-pager .i-gap{padding:0 4px;color:var(--muted)}
@media(max-width:720px){.ins-date{flex-direction:column;width:94vw}.ins-date .i-qp{width:auto;border-right:0;border-bottom:1px solid var(--line)}.ins-pop{position:fixed;left:3vw;right:3vw;top:120px}}
.ins-foot{display:flex;justify-content:space-between;align-items:center;margin-top:8px;color:var(--muted);font-size:13px}
.ins-area{font-size:11.5px;font-weight:600;border-radius:4px;padding:2px 6px;background:#b3d5ff;color:#306eba}
.ins-area.a-Operations{background:#e37f46;color:#fff}.ins-area.a-Marketing{background:#9b59b6;color:#fff}.ins-area.a-Accounting{background:#65c87a;color:#fff}
.ins-list th.i-s{cursor:pointer;white-space:nowrap;user-select:none}
.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.ins-list td a.nm{white-space:nowrap}
.ins-sa{display:inline-block;vertical-align:-1px;margin-left:3px;color:var(--muted)}
.ins-tbl th .ins-sa{opacity:.75}
.ins-kb{background:none;border:0;cursor:pointer;color:var(--muted);padding:2px 6px;border-radius:4px;line-height:0}
.ins-kb:hover{background:var(--accent-soft)}
.ins-rowm{position:relative}
.ins-rowm .ins-menu{right:0;left:auto;top:26px;min-width:140px}
.ins-hb{display:inline-flex;align-items:center;justify-content:center;padding:6px 10px;margin-left:8px}
.ins-cr{display:inline-flex;align-items:center;gap:5px;margin-left:8px}
.ins-star svg{display:block}
.ins-star.on{color:#306eba}
.ins-xl{display:inline-block;margin-left:5px;color:var(--link);vertical-align:-1px;line-height:0}
.ins-help{display:inline-flex;vertical-align:1px;margin-left:4px;color:var(--muted);cursor:help}
.ins-btni{display:inline-flex;align-items:center;gap:6px}
.ins-head .btn:disabled{opacity:.5;cursor:default}
.ins-ld .i-it{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--line);font-size:12.5px}
.ins-ld .i-it .i-tx{flex:1;min-width:0}
.ins-ld .i-it .i-k{font-size:10.5px;letter-spacing:.06em;color:var(--muted);font-weight:700}
.ins-ld .i-it b{display:block;font-size:13px}
.ins-ld .i-it a{color:var(--link);cursor:pointer}
.ins-ld .i-av{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:0 0 30px;font-size:11px;font-weight:700;background:var(--accent-soft)}
.ins-ld .i-av.a-Sales{color:#306eba}.ins-ld .i-av.a-Operations{color:#e37f46}.ins-ld .i-av.a-Marketing{color:#9b59b6}.ins-ld .i-av.a-Accounting{color:#4aa35f}
.ins-ld .ins-rowm .ins-menu{top:24px}
.ins-ld .i-grp{font-size:11px;font-weight:700;letter-spacing:.06em;color:var(--muted);margin:14px 0 4px}
.ins-ld .i-pk{display:block;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);padding:9px 2px;cursor:pointer;font:inherit;color:var(--link)}
.ins-ld .i-pk span{display:block;color:var(--muted);font-size:12px}
.ins-tbl th.i-ns{cursor:default}
#view .ins-head:has(.ins-back) .btn:not(.i-on,.primary):not(:disabled){border-color:#5c5c5c}
#view .ins-head:has(.ins-back) .btn.i-on{background:#5c5c5c;border-color:#5c5c5c;color:#fff}
.ins-menu button svg{vertical-align:-3px;margin-right:6px;color:var(--link)}
.ins-date{width:480px;min-height:432px;box-sizing:border-box;border-radius:4px}
.ins-date .i-qp{width:152px;box-sizing:border-box}
.ins-date .i-q{padding:9px 10px;border-radius:4px}
.ins-date .i-cal{display:flex;flex-direction:column;min-width:0;padding:12px}
.ins-date .i-wk span{font-size:12px;font-weight:600;padding:8px 0}
.ins-date .i-d{height:40px;margin:2px 0}
.ins-date .i-d.i-end{width:40px;justify-self:center}
.ins-date .i-d.i-tdy:not(.i-in){width:auto;justify-self:stretch}
.ins-date .i-d.i-tdy:not(.i-end){position:relative;box-shadow:none;border-radius:0}
.ins-date .i-d.i-tdy:not(.i-end):after{content:"";position:absolute;top:0;bottom:0;left:50%;width:40px;margin-left:-20px;box-sizing:border-box;border:1.5px solid var(--accent);border-radius:50%}
.ins-date .i-ft{margin-top:auto;padding-top:8px}
#view .ins-date .i-ft .btn{font-size:14px;min-height:37px;padding:7px 16px}
#view .ins-drawer{width:min(525px,100vw);box-shadow:-1px 0 5px rgba(0,0,0,.4)}
.ins-back-drop{background:rgba(0,0,0,.4)}
#view .ins-drawer .i-dh{background:#306eba;color:#fff;min-height:62px;box-sizing:border-box;padding:16px 25px;font-size:20px;line-height:30px}
#view .ins-drawer .i-dh b{font-weight:400}
#view .ins-drawer .i-ib{font-size:22px;line-height:30px}
#view .ins-drawer .i-db{padding:20px 25px}
#view .ins-drawer .i-df{min-height:79px;box-sizing:border-box;padding:16px;background:#f6f8fa;border-top:1px solid #ccd7e3}
#view .ins-drawer .i-df .btn{font-size:16px;font-weight:500;line-height:24px;min-height:45px;padding:9px 16px;border-radius:3px}
#view .ins-drawer .i-df .btn:not(.primary){background:none;border-color:transparent;color:var(--link)}
#view .ins-drawer :is(.i-fl :is(input,select),#ins_fq,.i-vw select,.i-vf>input:not([type=checkbox])){min-height:47px;font-size:16px;padding:8px 16px;border-radius:3px;box-sizing:border-box}
#view .ins-drawer .i-vw .btn{min-height:47px;min-width:47px}
#view .ins-drawer .i-fl{font-size:14px;font-weight:600;line-height:20px;color:var(--text)}
#view .ins-drawer button.i-cat{font-size:14px;font-weight:600;line-height:21px;padding:16px 4px}
.ins-ld .i-more{display:block;width:100%;background:none;border:0;padding:16px;cursor:pointer;font:inherit;font-size:14px;font-weight:600;text-transform:uppercase;color:var(--link)}
.ins-ld .i-it b{font-size:14px}
html[data-ui=dark] #view .ins-drawer .i-dh{background:#5096eb}
html[data-ui=dark] #view .ins-drawer .i-df{background:#2a2f3a;border-top-color:#3a4a5a}
@media(max-width:720px){#view .ins-date{width:94vw;max-width:94vw;min-height:0;max-height:calc(100vh - 130px);overflow:auto}#view .ins-date .i-qp{width:auto}#view .ins-drawer .i-db{padding:16px}#view .ins-drawer .i-dh{padding:16px}}

`;
if(!document.getElementById("ins-css")){const st=document.createElement("style");st.id="ins-css";st.textContent=css;document.head.appendChild(st)}

/* ---------- list page ---------- */
function listView(){
  const f=favs(),rc=recent(),q=IS.q.trim().toLowerCase();
  const TABS=[["fav","Favorites"],["mine","My Insights"],["shared","Shared With Me"],["recent","Recent"],["all","All Reports"]];
  const right=`<input type="search" placeholder="Search insight name or description" value="${esc(IS.q)}" data-chg="insq" data-enter="insq" class="ins-q" aria-label="Search reports">`+
    (VIEWS.ownreports&&/^(admin|dispatcher|dispatch|office)$/.test((BOOT.me||{}).role||"")?`<a class="btn" href="#charts">Charts</a> <a class="btn" href="#ownreports">Own reports</a>`:"")+
    `<button class="btn ins-hb" data-act="insld" data-d="exports" title="Recent Exports" aria-label="Recent Exports">${IC.hist}</button>`+
    `<button class="btn ins-hb" data-act="insld" data-d="sched" title="Scheduled Reports" aria-label="Scheduled Reports">${IC.cal}</button>`+
    `<button class="btn primary ins-cr" data-act="insld" data-d="create">Create Insight ${IC.plus}</button>`;
  const top=ph("Reporting","Smart Insights",right)+subtabs("instab",IS.tab,TABS);
  const keep=keepPos();
  const drawer=IS.ldrawer?`<div class="ins-back-drop" data-act="insldclose"></div>`+listDrawer():"";
  if(IS.tab==="mine"||IS.tab==="shared"){
    if(!IS.saved){loadSaved().then(()=>{if(here()&&!IS.cur&&(IS.tab==="mine"||IS.tab==="shared"))listView()});}
    const sv=(IS.saved||[]).filter(x=>BYK[x.k]&&(IS.tab==="shared"?!ownView(x):ownView(x))&&(!q||(x.name+" "+BYK[x.k].n).toLowerCase().includes(q)));
    $("#view").innerHTML=top+
    `<div class="tw ins-list"><table><thead><tr><th>Insight Name</th><th>Based On</th><th>Business Area</th><th>${IS.tab==="shared"?"Shared By":"Saved By"}</th><th></th></tr></thead><tbody>`+
    (!IS.saved?`<tr><td colspan="5" class="mut">Loading…</td></tr>`:sv.length?sv.map(x=>`<tr><td><a class="nm" data-act="insmine" data-id="${esc(x.id)}">${esc(x.name)}</a></td><td>${esc(BYK[x.k].n)}</td><td><span class="ins-area a-${BYK[x.k].a}">${BYK[x.k].a}</span></td><td class="mut sml">${esc(x.by||"")} ${x.at?fd(x.at):""}</td><td class="r">${IS.tab==="mine"?`<button class="btn sm" data-act="insminerm" data-id="${esc(x.id)}">Remove</button>`:""}</td></tr>`).join("")
      :`<tr><td colspan="5" class="mut">${q?"No insights match your search.":IS.tab==="shared"?"Nothing has been shared with you yet. Insights other CRM users save show here.":"No saved insights yet. Click Create Insight, or open any report, set it up the way you want, then click Filters and Save as New View."}</td></tr>`)+`</tbody></table></div>`+drawer;keep();
    return;
  }
  let rows=R.slice();
  if(IS.tab==="fav")rows=f.map(k=>BYK[k]).filter(Boolean);
  if(IS.tab==="recent")rows=rows.filter(r=>rc[r.k]).sort((a,b)=>rc[b.k]-rc[a.k]);
  if(q)rows=rows.filter(r=>(r.n+" "+r.d+" "+r.a).toLowerCase().includes(q));
  if(IS.tab==="all")rows.sort((a,b)=>smIdx(a)-smIdx(b));
  const ls=IS.lsort;
  if(ls){const g={n:r=>r.n,a:r=>r.a,d:r=>r.d}[ls.k];rows.sort(ls.k==="v"?(a,b)=>(rc[a.k]||0)-(rc[b.k]||0):(a,b)=>String(g(a)).localeCompare(String(g(b))));if(!ls.asc)rows.reverse()}
  const ago=t=>{if(!t)return"";const s=(Date.now()-t)/1000;return s<90?Math.max(1,Math.round(s))+" seconds ago":s<3600?Math.round(s/60)+" minutes ago":s<86400?Math.round(s/3600)+" hours ago":Math.round(s/86400)+" days ago"};
  const th=(k,l)=>`<th class="i-s" data-act="inslsort" data-k="${k}">${l}<span class="ins-sa">${ls&&ls.k===k?(ls.asc?IC.sortUp:IC.sortDn):IC.sort}</span></th>`;
  $("#view").innerHTML=top+
  `<div class="tw ins-list"><table><thead><tr><th style="width:34px"></th>${th("n","Insight Name")}${th("a","Business Area")}${th("d","Description")}${th("v","Last Viewed")}<th style="width:40px"></th></tr></thead><tbody>`+
  (rows.length?rows.map(r=>{const on=f.includes(r.k);return `<tr><td><button class="ins-star ${on?"on":""}" data-act="insfav" data-k="${r.k}" title="${on?"Unfavorite":"Favorite"}" aria-label="${on?"Unfavorite":"Favorite"}">${on?IC.starOn:IC.starOff}</button></td>
     <td><a class="nm" data-act="insopen" data-k="${r.k}">${esc(r.n)}</a></td><td><span class="ins-area a-${r.a}">${r.a}</span></td><td>${esc(r.d)}</td><td class="sml">${ago(rc[r.k])}</td>
     <td class="r"><span class="ins-rowm"><button class="ins-kb" data-act="insrowm" data-k="${r.k}" aria-label="More options" aria-haspopup="true">${IC.kebab}</button>${IS.lpop===r.k?`<div class="ins-pop ins-menu" role="menu"><button role="menuitem" data-act="insfav" data-k="${r.k}">${on?IC.starOn:IC.starOff} ${on?"Unfavorite":"Favorite"}</button></div>`:""}</span></td></tr>`}).join("")
   :`<tr><td colspan="6" class="mut">${q?"No insights match your search.":IS.tab==="fav"?"No favorites yet. Click the star next to a report in All Reports.":"Nothing here yet."}</td></tr>`)+
  `</tbody></table></div>`+drawer;
  keep();
}
/* redrawing puts back where the side panel and the table were scrolled to, and hangs the row menu on its button (the table would cut it off) */
function keepPos(){const d=$(".ins-drawer .i-db"),t=$("#view .tw"),id=(IS.cur||"")+"|"+IS.tab,dk=(IS.cur?IS.drawer+"|"+(IS.fcat||""):IS.ldrawer)||"",was=IS.posk||{};
  const pos={d:d?d.scrollTop:0,x:t?t.scrollLeft:0};IS.posk={id,dk};
  return()=>{const D=$(".ins-drawer .i-db"),T=$("#view .tw");if(D&&was.dk===dk)D.scrollTop=pos.d;if(T&&was.id===id)T.scrollLeft=pos.x;
    const m=$(".ins-rowm .ins-menu");if(m){const b=m.parentElement.querySelector(".ins-kb").getBoundingClientRect(),h=m.offsetHeight;IS.mtop=b.top;
      m.style.cssText=`position:fixed;left:auto;right:${Math.max(6,document.documentElement.clientWidth-b.right)}px;top:${b.bottom+4+h>innerHeight?b.top-h-4:b.bottom+4}px`}}}
/* list page side panels: Recent Exports, Scheduled Reports, Create Insight (same three buttons as Smart Moving) */
function exportsLog(){return LS("exports")||[]}
/* what was exported: the choices, and the real dates, so downloading it again next month still gives the same days */
function logExport(r,kind){const s=stFor(r),l=exportsLog(),rg=r.nodate?["",""]:range(s.per,s);
  l.unshift({k:r.k,at:Date.now(),kind,nm:IS.mine&&IS.mine.k===r.k?IS.mine.name:"",rg,hide:[...hidden(r.k)],st:{per:s.per,from:s.from,to:s.to,df:s.df,by:s.by,lt:s.lt,person:s.person,rate:s.rate,sm:!!s.sm,f:s.f||{}}});LSset("exports",l.slice(0,50))}
/* this browser's exports plus the scheduled emails, newest first */
function exportItems(){const auto=(IS.sched||[]).filter(x=>x.last&&BYK[x.k]).map(x=>({k:x.k,at:Date.parse(String(x.last).slice(0,10)+"T"+(/^\d\d:\d\d/.test(x.time||"")?x.time.slice(0,5):"07:00")),kind:"AUTOMATED",nm:x.name,bad:x.result&&x.result!=="Sent"?x.result:"",cols:x.cols,st:{...(x.st||{}),f:x.f||{}}}));
  return exportsLog().filter(x=>BYK[x.k]).concat(auto).filter(x=>x.at).sort((a,b)=>b.at-a.at)}
function loadSched(){return iapi("sched_get").then(x=>{IS.sched=(x&&x.list)||[]}).catch(e=>{IS.sched=[];fail(e)}).then(()=>{if(!here())return;if(IS.cur)redraw();else if(IS.ldrawer)listView()})}
/* when a scheduled email goes out next (same rule as ins_sched_tick in the database) */
function nextRun(x){
  const tm=(x.time||"07:00").slice(0,5),t=new Date("2000-01-01T"+tm).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}),now=BOOT&&BOOT.today?BOOT.today:iso(new Date());if(!x.start)return t;
  const st=pd(x.start),d=pd(x.start>now?x.start:now);
  for(let i=0;i<70;i++,d.setDate(d.getDate()+1)){const v=iso(d),end=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();if(v===String(x.last||"").slice(0,10))continue;
    if(x.freq==="Weekdays"?d.getDay()%6:x.freq==="Weekly"?d.getDay()===st.getDay():x.freq==="Monthly"?d.getDate()===Math.min(st.getDate(),end):true)break}
  return d.toLocaleDateString("en-US",{weekday:"long",month:"numeric",day:"numeric",year:"2-digit"})+" "+t;
}
function listDrawer(){
  const head=t=>`<div class="i-dh"><b>${esc(t)}</b><button class="i-ib" data-act="insldclose" aria-label="Close">✕</button></div>`;
  const when=t=>{const d=new Date(t);return d.toLocaleDateString("en-US",{weekday:"long",month:"numeric",day:"numeric",year:"2-digit"})+" "+d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})};
  if(IS.ldrawer==="exports"){
    const items=exportItems(),n=IS.lmore?items.length:10;
    return `<div class="ins-drawer ins-ld" role="dialog" aria-label="Recent Exports">${head("Recent Exports")}<div class="i-db">`+
      (items.length?items.slice(0,n).map((x,i)=>`<div class="i-it"><div class="i-tx"><div class="i-k">${esc(x.kind)}</div><b>${esc(x.nm||BYK[x.k].n)}</b>${when(x.at)}${x.bad?`<br><span class="mut">Email not sent: ${esc(x.bad)}</span>`:""}<br><a data-act="insredl" data-i="${i}">Download Ready</a></div><button class="ins-kb" data-act="insredl" data-i="${i}" aria-label="Download">${IC.dl}</button></div>`).join("")+
        (items.length>n?`<button class="i-more" data-act="inslmore">View more</button>`:"")
       :`<p class="mut">No exports yet. Exports you download or email from a report, and scheduled report emails, show here.</p>`)+`</div></div>`;
  }
  if(IS.ldrawer==="sched"){
    const l=(IS.sched||[]).filter(x=>BYK[x.k]);
    return `<div class="ins-drawer ins-ld" role="dialog" aria-label="Scheduled Reports">${head("Scheduled Reports")}<div class="i-db">`+
      (!IS.sched?`<p class="mut">Loading…</p>`:l.length?l.map(x=>{const r=BYK[x.k];return `<div class="i-it"><span class="i-av a-${r.a}">${AREA_AB[r.a]||""}</span><div class="i-tx"><b>${esc(x.name||r.n)}</b>${esc(nextRun(x))} - ${esc(x.freq||"Daily")}<br><span class="mut">${esc(x.to||"")}</span></div>
        <span class="ins-rowm"><button class="ins-kb" data-act="insschm" data-id="${esc(x.id)}" aria-label="More options" aria-haspopup="true">${IC.kebab}</button>${IS.lpop==="s:"+x.id?`<div class="ins-pop ins-menu" role="menu"><button role="menuitem" data-act="insschgo" data-id="${esc(x.id)}" data-m="preview">Preview</button><button role="menuitem" data-act="insschgo" data-id="${esc(x.id)}" data-m="edit">Edit</button><button role="menuitem" data-act="insschgo" data-id="${esc(x.id)}" data-m="delete">Delete</button></div>`:""}</span></div>`}).join("")
       :`<p class="mut">No scheduled reports. Open a report, click the export button and pick Scheduled.</p>`)+`</div></div>`;
  }
  if(IS.ldrawer==="create"){
    return `<div class="ins-drawer ins-ld" role="dialog" aria-label="Create Insight">${head("Create Insight")}<div class="i-db"><p class="mut sml" style="margin-top:0">Pick the report to start from. Set the dates, filters, sorting and columns, then save it under your own name in My Insights.</p>`+
      AREAS.map(a=>{const l=R.filter(r=>r.a===a).sort((x,y)=>x.n.localeCompare(y.n));return l.length?`<div class="i-grp">${a.toUpperCase()}</div>`+l.map(r=>`<button class="i-pk" data-act="inscreate" data-k="${r.k}">${esc(r.n)}<span>${esc(r.d)}</span></button>`).join(""):""}).join("")+`</div></div>`;
  }
  return "";
}
ACT.insld=el=>{IS.ldrawer=el.dataset.d;IS.lpop=null;IS.lmore=false;if(el.dataset.d!=="create"){IS.sched=null;loadSched()}listView()};
ACT.insldclose=()=>{IS.ldrawer=null;IS.lpop=null;listView()};
ACT.inslmore=()=>{IS.lmore=true;listView()};
ACT.inslsort=el=>{const k=el.dataset.k;IS.lsort=IS.lsort&&IS.lsort.k===k?{k,asc:!IS.lsort.asc}:{k,asc:true};listView()};
ACT.insrowm=el=>{IS.lpop=IS.lpop===el.dataset.k?null:el.dataset.k;listView()};
ACT.insschm=el=>{const v="s:"+el.dataset.id;IS.lpop=IS.lpop===v?null:v;listView()};
ACT.insschgo=async el=>{const x=(IS.sched||[]).find(y=>y.id===el.dataset.id),m=el.dataset.m;IS.lpop=null;if(!x||!BYK[x.k])return;
  if(m==="delete"){if(!confirm(`Delete the scheduled "${x.name||BYK[x.k].n}" email to ${x.to}?`)){listView();return}
    if(await editList("sched",l=>l.filter(y=>y.id!==x.id)))toast("Schedule deleted");if(here()&&!IS.cur)listView();return}
  const r=BYK[x.k];IS.ldrawer=null;await openReport(r.k,{st:{...(x.st||{}),f:x.f||{}},hide:hideFrom(r,x.cols),then:m==="edit"?"export":null,sedit:m==="edit"?x:null})};
const hideFrom=(r,cols)=>cols&&cols.length&&r.cols?r.cols.map(c=>c.l).filter(l=>!cols.includes(l)):[];
ACT.insredl=async el=>{const x=exportItems()[+el.dataset.i];if(!x)return;
  const r=BYK[x.k],st={...(x.st||{})},rg=x.rg||range(st.per||"thisMonth",st,iso(new Date(x.at)));
  if(!r.nodate&&rg[0]&&st.per!=="custom"){st.per="custom";st.from=rg[0];st.to=rg[1]}
  IS.ldrawer=null;await openReport(r.k,{st,hide:x.hide||hideFrom(r,x.cols),then:"csv"})};
ACT.inscreate=async el=>{const r=BYK[el.dataset.k];if(!r)return;IS.ldrawer=null;await openReport(r.k,{then:"create"})};

/* ---------- report page ---------- */
function stFor(r){
  if(!IS.state[r.k]){const s=LS("st_"+r.k)||{};IS.state[r.k]={per:s.per||r.per||"thisMonth",from:s.from||"",to:s.to||"",df:s.df||(r.df?r.df[0][0]:""),by:s.by||(r.by?r.by[0][0]:""),rep:"",source:"",person:s.person||"",rate:s.rate||"4",sm:false,f:s.f||{},lt:s.lt||"All"}}
  if(r.nodate)IS.state[r.k].per="all";
  return IS.state[r.k];
}
function saveSt(r){if(IS.mine||IS.tmp)return;/* a saved view, old export or schedule on screen does not change what the plain report remembers */const s=IS.state[r.k];LSset("st_"+r.k,{per:s.per,from:s.from,to:s.to,df:s.df,by:s.by,person:s.person,rate:s.rate,f:s.f,lt:s.lt})}
async function sr12Load(r){
  const s=stFor(r);let [from,to]=range(s.per,s);if(r.nodate){from="";to=""}
  if(r.none)return {rows:[],cols:r.cols};
  const p={report:r.k,from,to,df:s.df,by:s.by==="all"?"":s.by,rep:s.rep,source:s.source,person:s.person,rate:s.rate,f:PAYF[r.k]?{}:s.f||{},lt:s.lt||"All"};
  if(r.exp||s.sm){
    const name=r.exp||r.sm, dkey=r.expd||r.smd||"";
    const d=await iapi("export",{slug:name,dkey,from:dkey?from:"",to:dkey?to:""});
    let rows=(d&&d.rows)||[];
    if(r.agg)rows=aggSold(rows);
    let cols=(d&&d.columns)||[]; if(!cols.length&&rows.length)cols=Object.keys(rows[0]);
    return {rows,cols:cols.map(l=>C(l,guessType(l,rows))),export:true,has:!!(d&&d.columns)||rows.length>0};
  }
  const d=await iapi("run",p);
  IS.unclosed=(d&&d.unclosed)||0;
  const rows=(d&&d.rows)||[];
  if(r.k==="mkt_roi"&&window.crmSpendReady)await window.crmSpendReady();
  if(r.k==="mkt_roi")addSpend(rows,from,to);
  if(r.prep)rows.forEach(r.prep);
  if(PAYF[r.k])await payMatch(rows,s.f||{});
  /* Smart Moving's own first order: oldest date first; no date first (Lead Status) or last */
  if(r.ord)rows.sort((a,b)=>{for(const k of r.ord){const x=a[k]||(r.nf?"":"9"),y=b[k]||(r.nf?"":"9");if(x!==y)return x<y?-1:1}return 0});
  return {rows,cols:r.cols};
}
async function load(r){IS.unclosed=0;return sr12After(r,await sr12Load(r))}
/* after the rows are in: newest first, rows added or left out, and columns the database does not send yet stay hidden */
function sr12After(r,o){
  if(o.export)return o;
  if(r.newest)o.rows.sort((a,b)=>String(b[r.newest]||"").localeCompare(String(a[r.newest]||"")));
  if(r.whole)o.rows=r.whole(o.rows,stFor(r));
  o.cols=(o.cols||[]).filter(c=>!c.opt||o.rows.some(x=>x[c.l]!==undefined));
  return o;
}
/* Materials / Additional Services Sold: Smart Moving's daily rows summed by name, then Subtotal, Line-item discounts, Total */
function aggSold(rows){
  if(!rows.some(x=>x["Job Date"]!==undefined))return rows;
  const g=new Map();let sub=0,disc=0,q=0;
  rows.forEach(x=>{const t=+x.Total||0,qq=+x.Quantity||0;if(x._s==="disc"){disc+=t;return}
    const o=g.get(x.Name)||{Name:x.Name,Quantity:0,Total:0,q:false};o.Total+=t;if(x.Quantity!==""&&x.Quantity!=null){o.Quantity+=qq;o.q=true}g.set(x.Name,o);sub+=t;q+=qq});
  const out=[...g.values()].sort((a,b)=>String(a.Name).localeCompare(String(b.Name))).map(o=>({Name:o.Name,Quantity:o.q?o.Quantity:"",Total:Math.round(o.Total*100)/100}));
  if(out.length)out.push({Name:"Subtotal",Quantity:"",Total:Math.round(sub*100)/100,_b:1},{Name:"Line-item discounts",Quantity:"",Total:Math.round(disc*100)/100,_b:1},{Name:"Total",Quantity:q,Total:Math.round((sub-disc)*100)/100,_b:1});
  return out;
}
function guessType(l,rows){
  const v=rows.slice(0,30).map(x=>x[l]).filter(x=>x!=null&&x!=="");
  if(/date|time stamp|^date$|received|created|due/i.test(l)&&v.every(x=>!isNaN(Date.parse(x))||/^\d{5}(\.\d+)?$/.test(x)))return"txt";
  if(/amount|total|revenue|expense|profit|payment|balance|refund|fee|cost|commission|wage|tips?$|\$/i.test(l)&&v.every(x=>!isNaN(parseFloat(String(x).replace(/[$,]/g,"")))))return"money";
  return"txt";
}
function addSpend(rows,from,to){
  const days=from&&to?Math.max(1,(pd(to)-pd(from))/864e5+1):30.4, src=(SET&&SET.sources)||{};
  /* Settings, Marketing Spend, month by month. Without any cost there for these dates, the one monthly number per source */
  const ms=window.crmMarketingSpend?window.crmMarketingSpend(from||"2022-01-01",to||(BOOT&&BOOT.today)||iso(new Date())):{},has=Object.values(ms).some(o=>o.monthly||o.cpl);
  /* a lead provider with no cost of its own in Marketing Spend: its price per lead (Settings, Lead Providers), as Smart Moving counts it */
  const lp=window.crmLeadPrices?window.crmLeadPrices():{};
  rows.forEach(x=>{const m=ms[x.Source]||{},n=num(x["Potential Opportunities"]),own=has?num(m.monthly)+num(m.cpl)*n:num((src[x.Source]||{}).spend)*days/30.4,sp=own||num(lp[x.Source])*n;x["Marketing Spent"]=r2(sp);
    x["Cost Per Lead"]=x["Potential Opportunities"]?r2(sp/x["Potential Opportunities"]):0;
    x["% Spent"]=x["Actual Revenue"]?r2(sp/x["Actual Revenue"]*100):null;
    /* Daniel's rule: every ROI column is followed by Marketing Spend % (spend ÷ revenue) */
    x["ROI"]=sp?r2((num(x["Actual Revenue"])-sp)/sp*100):null;
    x["Marketing Spend %"]=x["% Spent"];
    x["Average Move"]=x.Completed?r2(x["Actual Revenue"]/x.Completed):0;
    x["Acquisition Cost"]=x.Completed?r2(sp/x.Completed):0});
}
const val=(x,k)=>{const v=x[k];if(v==null||v==="")return null;if(typeof v==="number")return v;const n=parseFloat(String(v).replace(/[$,%]/g,""));return isFinite(n)?n:null};
/* the price range a customer is shown for an estimate (Settings, Price Ranges); same rule as estimate.js and ins_in_range in the database */
function quoted(t){
  if(!(t>0))return null;
  const L=((SET&&SET.sm_est)||{}).price_ranges, p=(Array.isArray(L)?L:[]).slice().sort((a,b)=>num(a.value)-num(b.value)).find(x=>num(x.value)>=t);
  return p?[num(p.lowValue),num(p.highValue)]:[Math.floor(t*0.95/50)*50,Math.ceil(t*1.1/50)*50];
}
function cardsHtml(r,rows){
  if(!r.cards||(IS.data.export&&!r.exp))return"";
  const sum=k=>rows.reduce((a,x)=>a+(val(x,k)||0),0), cnt=k=>rows.filter(x=>val(x,k)!=null).length;
  const show=(v,t)=>t==="lbs"?fnum(v,2)+" lbs":t==="cuft"?fnum(v,2)+" cuft":(FMT[t]||FMT.txt)(v);
  return `<div class="ins-cards">`+r.cards.map(([label,how,k,t,k2])=>{
    let main="",sub="";
    if(how==="sumper"){const n=new Set(rows.map(x=>x[k2]).filter(Boolean)).size,has=cnt(k);return `<div class="ins-card"><div class="l">${esc(label)}</div><b>${has?show(sum(k),t):"--"}</b><div class="s">Avg ${has&&n?show(sum(k)/n,t):"--"}</div></div>`}
    if(r.dash&&(how==="sum"&&!k2&&!sum(k)||how==="sumavg"&&!sum(k)||how==="net"&&!(sum(k)-sum(k2))||how==="count"&&!rows.length))return `<div class="ins-card"><div class="l">${esc(label)}</div><b>--</b>${how==="sumavg"?`<div class="s">Avg --</div>`:""}</div>`;
    if(how==="count")main=fnum(rows.length);
    else if(how==="sum"){const v=sum(k);main=show(v,t);if(k2){const b=sum(k2);sub=b&&v?`<small>${Math.round(v/b*100)}%</small>`:"<small>--</small>"}}
    else if(how==="avg"){const n=cnt(k);main=n?show(sum(k)/n,t):"--"}
    else if(how==="sumavg"||how==="sumavgnz"){const n=how==="sumavg"?cnt(k):rows.filter(x=>val(x,k)).length;main=n?show(sum(k),t):"--";return `<div class="ins-card"><div class="l">${esc(label)}</div><b>${main}</b><div class="s">Avg ${n?show(sum(k)/n,t):"--"}</div></div>`}
    else if(how==="rowavg")main=rows.length?(t==="pct"?Math.round(sum(k)/rows.length)+"%":show(sum(k)/rows.length,t)):"--";
    else if(how==="sumavgrow"){const n=rows.length;main=show(sum(k),t);return `<div class="ins-card"><div class="l">${esc(label)}</div><b>${main}</b><div class="s">Avg ${n?show(sum(k)/n,t):"--"}</div></div>`}
    else if(how==="ratio"){const b=sum(k2);main=b?show(sum(k)/b,t):"--"}
    else if(how==="pctratio"){const b=sum(k2);main=b?Math.round(sum(k)/b*100)+"%":"--"}
    else if(how==="roi"){const sp=sum(k2);main=sp?Math.round((sum(k)-sp)/sp*100)+"%":"--"}
    else if(how==="net"){main=show(sum(k)-sum(k2),t)}
    return `<div class="ins-card"><div class="l">${esc(label)}</div><b>${main}${sub}</b></div>`}).join("")+`</div>`;
}
function cell(c,x,r){
  const v=x[c.l];
  if(c.of&&v!=null){const b=val(x,c.of);return `${fnum(v)} <span class="mut">(${b?Math.round(v/b*100):0}%)</span>`}
  if(c.z&&!val(x,c.l))return "--";
  let h=(FMT[c.t]||FMT.txt)(v);
  if(c.l==="Status"&&typeof v==="string"&&/:\s*$/.test(v))h=esc(v.replace(/:\s*$/,""));
  if(c.link&&v!=null&&v!==""){
    if(x._sid)h=`<a class="ql" data-act="insstor" data-id="${esc(x._sid)}">${h}</a>`;
    else if(x._cid)h=`<a class="ql" data-act="insclaim" data-id="${esc(x._cid)}">${h}</a>`;
    else if(x._id)h=`<a class="ql" data-act="insopp" data-id="${esc(x._id)}">${h}</a><a class="ins-xl" href="?job=${encodeURIComponent(x._id)}&t=sales#opp" target="_blank" rel="noopener" title="Open in a new tab" aria-label="Open in a new tab">${IC.ext}</a>`;
  }
  return h;
}
function sorted(rows,cols){
  const s=IS.sort; if(!s)return rows;
  const c=cols.find(c=>c.l===s.k); if(!c)return rows;
  const numt=["money","int","num","pct","mins","hrs"].includes(c.t);
  const mk=/^(Date|Month)$/.test(s.k)&&rows.length&&rows[0]._k?"_k":s.k;
  /* dates written 12/31/2026 (copied reports) sort as dates */
  const md=v=>{const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})\b(.*)$/.exec(v);if(!m)return null;const t=Date.parse(v);return isNaN(t)?Date.UTC(+m[3],m[1]-1,+m[2]):t},dts=!numt&&mk===s.k&&rows.some(x=>x[s.k])&&rows.every(x=>x._b||x[s.k]==null||x[s.k]===""||md(String(x[s.k]))!=null);
  const out=rows.slice().sort((a,b)=>{let x=a[mk],y=b[mk];
    if(numt){x=val(a,s.k);y=val(b,s.k);x=x==null?-Infinity:x;y=y==null?-Infinity:y;return x===y?0:x-y}
    if(dts){x=x?md(String(x)):-Infinity;y=y?md(String(y)):-Infinity;return x===y?0:x-y}
    return String(x??"").localeCompare(String(y??""),undefined,{numeric:true})});
  const body=out.filter(x=>!x._b),tot=rows.filter(x=>x._b);
  return (s.asc?body:body.reverse()).concat(tot);
}
const PAGE=50;
/* ---------- Smart Moving's header choices and filter lists, report by report ---------- */
/* reports the database filters itself (opportunity-based); the rest are filtered here on the rows */
const SERVER_F=new Set(["sp_perf","opp_move","new_leads","moves_sold","lost_det","lost_sum","lead_status","canc_sum","canc_det","survey_pct","booked_svc","booked_bk","bad_leads","profit_det","completed","mkt_roi","lead_src_conv","missing_dep","outstanding","rev_fcst","acc_sum","job_rev","comm_det","comm_sum","src_funnel","src_trend","utm_rep","speed_lead"]);
/* filter type: [label, list in meta, row columns to match when filtering on the page] */
const FT={
  Branch:["Branch","branches",["Branch","Branch Name"]],SalesPerson:["Sales Person","reps",["Sales Person","Salesperson","Sales Rep"]],
  ReferralSource:["Referral Source","sources",["Referral Source","Source","Lead Source"]],Estimator:["Estimator","estimators",["Estimator"]],
  ServiceType:["Service Type","service_types",["Service Type"]],OpportunityTags:["Opportunity Tags","tags",["Tags","Opportunity Tags"]],
  Affiliate:["Affiliate","affiliates",["Affiliate","Affiliate Name"]],TaskStatus:["Task Status",null,["Task Status","Status"]],
  Warehouse:["Warehouse",null,["Warehouse"]],ContainerType:["Container Type",null,["Container Type","Type"]],ContainerStatus:["Container Status",null,["Container Status","Status"]],
  AccountStatus:["Account Status",null,["Account Status","Status"]],StorageAutoCollect:["Auto Collect",null,["Auto Collect"]],StorageCardOnFile:["Card On File",null,["Card On File"]],
  PaymentType:["Payment Type",null,["Payment Type","Type"]],PaymentCategory:["Payment Category",null,["Payment Category"]],
  TicketType:["Ticket Type",null,["Ticket Type","Type"]],TicketStatus:["Ticket Status",null,["Ticket Status","Status"]],TicketPriority:["Ticket Priority",null,["Priority","Ticket Priority"]],
  Role:["Role",null,["Role"]],EmploymentType:["Employment Type",null,["Employment Type"]],EmploymentSchedule:["Employment Schedule",null,["Employment Schedule"]],
  CrewMember:["Crew Member",null,["Crew Member","Name","Employee"]],ClaimStatus:["Claim Status",null,["Claim Status","Status"]],ClaimLifecycle:["Claim Lifecycle",null,["Claim Lifecycle","Lifecycle"]],
  SurveyType:["Survey Type",null,["Survey Type"]],InventoryCreated:["Inventory Created",null,["Inventory Created"]]
};
const OPPF=["Branch","ReferralSource","SalesPerson","OpportunityTags","Affiliate"];
const SMF={
  sp_perf:["Branch","ReferralSource","SalesPerson"],sp_act_sum:["Branch","ReferralSource","SalesPerson","Estimator"],
  rev_fcst:["Branch","ReferralSource","SalesPerson","Estimator"],opp_move:["Branch","SalesPerson","Estimator","OpportunityTags","Affiliate"],
  new_leads:["Branch","ReferralSource","OpportunityTags","Affiliate"],moves_sold:["SalesPerson","Estimator","ReferralSource","Branch","ServiceType","OpportunityTags","Affiliate"],
  lost_det:OPPF,lost_sum:OPPF,lead_status:["Branch","SalesPerson","Estimator","ReferralSource","OpportunityTags","Affiliate"],
  canc_sum:["ReferralSource","SalesPerson","Branch","OpportunityTags","Affiliate"],canc_det:["ReferralSource","SalesPerson","Branch","OpportunityTags","Affiliate"],
  survey_pct:["Branch","SalesPerson","Estimator","ReferralSource","OpportunityTags","Affiliate"],
  booked_svc:["ReferralSource","SalesPerson","Branch","Estimator","OpportunityTags","Affiliate"],booked_bk:["ReferralSource","SalesPerson","Branch","Estimator","OpportunityTags","Affiliate"],
  bad_leads:["Branch","ReferralSource","OpportunityTags","Affiliate"],tasks:["SalesPerson","TaskStatus"],containers:["Warehouse","ContainerType","ContainerStatus"],
  storage_accts:["Warehouse","AccountStatus","StorageAutoCollect","StorageCardOnFile"],profit_det:["SalesPerson","Estimator","Branch","ServiceType","ReferralSource","Affiliate"],
  materials_sold:["Branch","ReferralSource","SalesPerson"],itemized:["SalesPerson","Estimator","Branch","ServiceType","ReferralSource","Affiliate"],
  acc_sum:["ServiceType","SurveyType","InventoryCreated","SalesPerson","Estimator"],acc_det:["ServiceType","SurveyType","InventoryCreated","SalesPerson","Estimator","ReferralSource"],
  employees:["Branch","Role","EmploymentType","EmploymentSchedule"],tickets:["Branch","SalesPerson","TicketType","TicketStatus","TicketPriority"],
  crew_ratings:["CrewMember","Branch","ReferralSource"],completed:["ReferralSource","SalesPerson","Branch","Estimator","OpportunityTags","Affiliate"],
  claims:["Branch","SalesPerson","ClaimStatus","ClaimLifecycle"],addl_sold:["SalesPerson","Branch"],mkt_roi:["ReferralSource","SalesPerson","Branch"],
  lead_src_conv:["Branch","ReferralSource","OpportunityTags","Affiliate","ServiceType","Estimator","SalesPerson"],affiliates:["Branch"],src_funnel:["ReferralSource","SalesPerson"],src_trend:["ReferralSource","SalesPerson"],utm_rep:["ReferralSource","SalesPerson"],speed_lead:["ReferralSource","SalesPerson"],
  comm_sum:["ReferralSource","SalesPerson","Branch","ServiceType"],comm_det:["ReferralSource","SalesPerson","Branch","ServiceType"],
  refunds:["PaymentType","Branch","SalesPerson","Estimator","ReferralSource","ServiceType"],payroll_sum:["Branch"],
  payments:["PaymentType","Branch","SalesPerson","Estimator","ReferralSource","ServiceType","PaymentCategory"],
  outstanding:["Branch","OpportunityTags","SalesPerson","Estimator","ReferralSource","Affiliate"],job_rev:["ReferralSource","SalesPerson","Branch","Estimator","ServiceType"],
  all_jobs:["Branch","SalesPerson","ServiceType"],missing_dep:["Branch","SalesPerson","ReferralSource"],storage_jobs:["Warehouse"],storage_rev:["Warehouse"],payroll:["Branch","Role"]
};
/* Payments and Refunds: always the same filter groups, also on a day without payments. Payment type and category are on the payment itself.
   Sales person, estimator, referral source and service type belong to the job: until the database sends them with the payment, ask which jobs match */
const PAYF={payments:1,refunds:1},PAYO=["SalesPerson","Estimator","ReferralSource","ServiceType"],
  PAYL={PaymentType:["Bill To Account","Cash","Credit Card","Credit Card (Record Only)","Debit Card","E-Check"],PaymentCategory:["Balance due","Deposit","Other"]};
async function payMatch(rows,f){
  const on=PAYO.filter(t=>f[t]&&f[t].v&&f[t].v.length);if(!on.length||!rows.length||rows.some(x=>x["Sales Person"]!==undefined))return;
  const hit=await Promise.all(on.map(t=>iapi("run",{report:"lead_status",from:"",to:"",df:"received",f:{[t]:{m:"any",v:f[t].v}}}).then(d=>new Set(((d&&d.rows)||[]).map(x=>x._id)))));
  rows.forEach(x=>{x._m={};on.forEach((t,i)=>x._m[t]=!!x._id&&hit[i].has(x._id))});
}
/* the date-type button in the header, worded the way Smart Moving words it */
const SMDF={
  sp_perf:[["service","Move Date"],["received","Lead Received Date"]],lost_det:[["service","By Move Date"],["lost","By Lost Date"]],lost_sum:[["service","By Move Date"],["lost","By Lost Date"]],
  moves_sold:[["service","Service Date"],["booked","Date Booked"]],survey_pct:[["service","Service Date"],["received","Date Received"]],
  lead_status:[["received","Received Date"],["service","Service Date"]],mkt_roi:[["service","Service Date"],["received","Received Date"]],
  comm_sum:[["service","Job Date"],["closed","Closed Date"]],comm_det:[["service","Job Date"],["closed","Closed Date"]],job_rev:[["service","Job Date"],["closed","Closed Date"]]
};
Object.entries(SMDF).forEach(([k,v])=>{if(BYK[k])BYK[k].df=v});
/* single-choice buttons in the header (Smart Moving's "All / Lead / Opportunity") */
const SMHC={lost_det:["lt",[["All","All"],["Lead","Lead"],["Opportunity","Opportunity"]]],lost_sum:["lt",[["All","All"],["Lead","Lead"],["Opportunity","Opportunity"]]]};

/* Smart Moving's date button: Past / Current / Future quick picks plus a calendar */
const PGROUPS=[["Past",[["yesterday","Yesterday"],["lastWeek","Last Week"],["lastMonth","Last Month"],["lastQuarter","Last Quarter"],["lastYear","Last Year"],["last90","Last 90 Days"]]],
  ["Current",[["today","Today"],["thisWeek","This Week"],["thisMonth","This Month"],["thisQuarter","This Quarter"],["thisYear","This Year"],["next12","Next 12 Months"],["all","All Time"]]],
  ["Future",[["tomorrow","Tomorrow"],["nextWeek","Next Week"],["nextMonth","Next Month"],["nextQuarter","Next Quarter"],["nextYear","Next Year"]]]];
const PLABEL=Object.fromEntries(PGROUPS.flatMap(g=>g[1]).concat(PERIODS));
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const sd=v=>{const[y,m,d]=String(v).split("-").map(Number);return MON[m-1]+" "+d+", "+y};
function perLabel(s){if(s.per==="custom"){const[a,b]=range("custom",s);return a===b?sd(a):sd(a)+" - "+sd(b)}return PLABEL[s.per]||"This Month"}

/* filters: which ones show for a report, their choices, and filtering rows on the page */
function fcol(t,rows,cols){const names=FT[t][2],labels=(cols||[]).map(c=>c.l);const hit=names.find(n=>labels.includes(n));if(hit)return hit;
  return rows&&rows.length?names.find(n=>rows.some(x=>x[n]!=null&&x[n]!=="")):null}
function fTypes(r){
  const d=IS.data,list=SMF[r.k]||[];
  if(SERVER_F.has(r.k)&&!(d&&d.export))return list.filter(t=>FT[t]&&FT[t][1]);
  if(PAYF[r.k]&&!(d&&d.export))return list;
  if(!d)return[];
  return list.filter(t=>FT[t]&&fcol(t,d.rows,d.cols));
}
/* a choice picked earlier stays in the list even when today's rows no longer have it, so it can be taken off */
function fOpts(r,t){const o=fOpts0(r,t),v=((stFor(r).f||{})[t]||{}).v||[];return o.concat(v.filter(x=>!o.includes(x)))}
function fOpts0(r,t){
  const d=IS.data,m=IS.meta||{};
  if(SERVER_F.has(r.k)&&!(d&&d.export)){return[...new Set((m[FT[t][1]]||[]).filter(x=>x!=null&&x!==""))]}
  if(PAYF[r.k]&&!(d&&d.export)&&PAYO.includes(t))return m[FT[t][1]]||[];
  if(PAYF[r.k]&&!(d&&d.export)){const c=fcol(t,d&&d.rows,d&&d.cols);return[...new Set((PAYL[t]||m[FT[t][1]]||[]).concat(c?d.rows.map(x=>x[c]).filter(x=>x!=null&&x!==""):[]).map(String))].sort((a,b)=>a.localeCompare(b))}
  if(!d)return[];const c=fcol(t,d.rows,d.cols);return c?[...new Set(d.rows.filter(x=>!x._b).map(x=>x[c]).filter(x=>x!=null&&x!==""))].map(String).sort((a,b)=>a.localeCompare(b)):[];
}
function fCount(s){return Object.values(s.f||{}).filter(x=>x&&x.v&&x.v.length).length}
function viewRows(r){
  const d=IS.data;if(!d)return[];const s=stFor(r);let rows=d.rows;
  if(SERVER_F.has(r.k)&&!d.export)return rows;
  Object.entries(s.f||{}).forEach(([t,f])=>{if(!f||!f.v||!f.v.length||!FT[t])return;const c=fcol(t,d.rows,d.cols),jm=d.rows.some(x=>x._m&&t in x._m);if(!c&&!jm)return;const set=new Set(f.v.map(String));
    rows=rows.filter(x=>x._b||(f.m==="not")!==(jm?x._m[t]:set.has(String(x[c]??""))))});
  return rows;
}

/* ---------- header pieces ---------- */
const chev=`<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;
function ddBtn(id,label,items,cur,act,attr){
  return `<span class="ins-dd"><button class="btn ins-ddb ${IS.pop===id?"i-on":""}" data-act="inspop" data-p="${id}" aria-haspopup="true" aria-expanded="${IS.pop===id}">${esc(label)} ${chev}</button>`+
   (IS.pop===id?`<div class="ins-pop ins-menu" role="menu">${items.map(([v,l])=>`<button role="menuitemradio" aria-checked="${v===cur}" class="${v===cur?"i-sel":""}" data-act="${act}" data-v="${esc(v)}" ${attr||""}>${esc(l)}</button>`).join("")}</div>`:"")+`</span>`;
}
function datePop(r,s){
  const c=IS.cal, g=PGROUPS[IS.dgroup], first=new Date(c.y,c.m,1), start=first.getDay(), dim=new Date(c.y,c.m+1,0).getDate(), today=BOOT&&BOOT.today?BOOT.today:iso(new Date());
  const lo=c.a&&c.b?(c.a<c.b?c.a:c.b):c.a, hi=c.a&&c.b?(c.a<c.b?c.b:c.a):c.a;
  let cells="";for(let i=0;i<start;i++)cells+=`<span></span>`;
  for(let dd=1;dd<=dim;dd++){const v=iso(new Date(c.y,c.m,dd)),inr=lo&&hi&&v>=lo&&v<=hi,end=v===lo||v===hi;
    cells+=`<button class="i-d ${inr?"i-in":""} ${end?"i-end":""} ${v===today?"i-tdy":""}" data-act="insday" data-d="${v}" aria-label="${sd(v)}">${dd}</button>`}
  return `<div class="ins-pop ins-date" role="dialog" aria-label="Pick dates">
    <div class="i-qp"><div class="i-gh"><button data-act="insdg" data-d="-1" aria-label="Previous group">‹</button><b>${g[0]}</b><button data-act="insdg" data-d="1" aria-label="Next group">›</button></div>
      ${g[1].map(([k,l])=>`<button class="i-q ${s.per===k?"i-sel":""}" data-act="insper" data-p="${k}">${l}</button>`).join("")}</div>
    <div class="i-cal"><div class="i-mh"><button data-act="inscalm" data-d="-1" aria-label="Previous month">‹</button>
      <select data-chg="inscalj" aria-label="Month">${Array.from({length:37},(_,i)=>{const dt=new Date(c.y,c.m-18+i,1);return `<option value="${dt.getFullYear()}-${dt.getMonth()}" ${i===18?"selected":""}>${MON[dt.getMonth()].toUpperCase()} ${dt.getFullYear()}</option>`}).join("")}</select>
      <button data-act="inscalm" data-d="1" aria-label="Next month">›</button></div>
      <div class="i-wk">${["S","M","T","W","T","F","S"].map(x=>`<span>${x}</span>`).join("")}</div><div class="i-days">${cells}</div>
      <div class="i-ft"><span class="mut sml">${lo?sd(lo)+(hi&&hi!==lo?" - "+sd(hi):""):"Pick a start and end day"}</span><button class="btn primary sm" data-act="insapply" ${lo?"":"disabled"}>Apply</button></div></div></div>`;
}
function drawerHtml(r,s){
  if(IS.drawer==="export")return exportDrawer(r,s);
  if(IS.drawer!=="filters")return"";
  const head=(t,back)=>`<div class="i-dh">${back?`<button class="i-ib" data-act="insfback" aria-label="Back">‹</button>`:""}<b>${esc(t)}</b><button class="i-ib" data-act="insdclose" aria-label="Close">✕</button></div>`;
  if(IS.fcat){
    const t=IS.fcat,opts=IS.fcat==="_person"?(IS.meta&&IS.meta.reps)||[]:fOpts(r,t),cur=(s.f||{})[t]||{m:"any",v:[]},on=new Set(cur.v||[]);
    const single=t==="_person", lab=t==="_person"?"Sales Person":FT[t][0];
    return `<div class="ins-drawer" role="dialog" aria-label="${esc(lab)}">${head(lab,true)}<div class="i-db">
      ${single?"":`<select id="ins_fm" class="ins-mode" aria-label="Match"><option value="any" ${cur.m!=="not"?"selected":""}>IS ANY OF</option><option value="not" ${cur.m==="not"?"selected":""}>NOT ANY OF</option></select>`}
      ${opts.length>8?`<input type="search" id="ins_fq" placeholder="Search" aria-label="Search choices">`:""}
      <div class="i-ck">${single?`<label><input type="radio" name="insps" value="" ${s.person?"":"checked"}> Everyone</label>`:(opts.length>1?`<label class="i-all"><input type="checkbox" id="ins_fall"> Select All</label>`:"")}
      ${opts.length?opts.map(o=>`<label data-v="${esc(String(o).toLowerCase())}"><input type="${single?"radio":"checkbox"}" ${single?`name="insps" ${s.person===o?"checked":""}`:on.has(o)?"checked":""} value="${esc(o)}"> ${esc(o)}</label>`).join(""):`<p class="mut sml">No choices in this report's data.</p>`}</div></div>
      <div class="i-df"><button class="btn" data-act="insfback">Back</button><button class="btn primary" data-act="insfapply">Apply</button></div></div>`;
  }
  const types=fTypes(r),saved=(IS.saved||[]).filter(x=>x.k===r.k);
  if(!IS.meta&&(SERVER_F.has(r.k)||PAYF[r.k]))return `<div class="ins-drawer" role="dialog" aria-label="Filters">${head("Filters")}<div class="i-db"><p class="mut">Loading filters…</p></div></div>`;
  const summ=t=>{const f=(s.f||{})[t];if(!f||!f.v||!f.v.length)return"";return `<span class="i-fs">${f.m==="not"?"Not ":""}${f.v.length===1?esc(f.v[0]):f.v.length+" selected"}</span>`};
  const smName=r.exp||r.sm,meta=IS.meta||{},smSlug=smName?smName.toLowerCase().replace(/[^a-z0-9]/g,""):"",hasSm=smSlug&&meta.exports&&meta.exports[smSlug];
  let vb="";
  if(IS.vmode==="new"||IS.vmode==="rename")vb=`<div class="i-vf"><input id="ins_savename" placeholder="View name" value="${esc(IS.vmode==="rename"&&IS.mine?IS.mine.name:"")}" aria-label="View name"><button class="btn primary sm" data-act="${IS.vmode==="new"?"inssave":"insrename"}">${IS.vmode==="new"?"Save":"Rename"}</button><button class="btn sm" data-act="insvcancel">Cancel</button></div>`;
  else if(IS.vmode==="cols")vb=`<div class="i-vf i-cols"><div class="mut sml" style="font-weight:700">Columns to show</div>${(IS.data?IS.data.cols:r.cols||[]).map(c=>`<label><input type="checkbox" data-chg="inscol" data-c="${esc(c.l)}" ${hidden(r.k).has(c.l)?"":"checked"}> ${esc(c.l)}</label>`).join("")}<button class="btn sm" data-act="insvcancel">Done</button></div>`;
  return `<div class="ins-drawer" role="dialog" aria-label="Filters">${head("Filters")}<div class="i-db">
    <div class="i-vw"><select data-chg="insview" aria-label="Saved view"><option value="">Default View</option>${saved.map(x=>`<option value="${esc(x.id)}" ${IS.mine&&IS.mine.id===x.id?"selected":""}>${esc(x.name)}</option>`).join("")}</select>
      <span class="ins-dd"><button class="btn ins-gear" data-act="inspop" data-p="gear" aria-label="View options">⚙</button>${IS.pop==="gear"?`<div class="ins-pop ins-menu i-right"><button data-act="insvm" data-m="new">Save as New View</button>${IS.mine&&IS.mine.k===r.k&&canEditView(IS.mine)?`<button data-act="insvm" data-m="update">Save Changes to "${esc(IS.mine.name)}"</button><button data-act="insvm" data-m="rename">Rename</button><button data-act="insvm" data-m="delete">Delete</button>`:""}<button data-act="insvm" data-m="cols">Manage Views</button></div>`:""}</span></div>
    ${vb}
    <div class="i-cats">${types.map(t=>`<button class="i-cat" data-act="inscat" data-t="${t}"><span>${esc(FT[t][0])}${summ(t)}</span><span class="i-cv">›</span></button>`).join("")}
    ${r.person?`<button class="i-cat" data-act="inscat" data-t="_person"><span>Sales Person${s.person?`<span class="i-fs">${esc(s.person)}</span>`:""}</span><span class="i-cv">›</span></button>`:""}
    ${r.rate?`<label class="i-cat i-in">Commission % of estimate<input type="number" step="0.1" value="${esc(s.rate)}" data-chg="insf" data-f="rate" style="width:90px"></label>`:""}
    ${r.sm&&!r.exp?`<label class="i-cat i-in">Data<select data-chg="insf" data-f="sm"><option value="">CRM (live)</option><option value="1" ${s.sm?"selected":""}>Smart Moving copy${hasSm?"":" (not copied yet)"}</option></select></label>`:""}
    ${!types.length&&!r.person&&!r.rate&&!(r.sm&&!r.exp)?`<p class="mut sml">${IS.data?"This report has no filters.":"Loading filters…"}</p>`:""}</div></div>
    <div class="i-df"><button class="btn" data-act="insfclear" ${fCount(s)||s.person?"":"disabled"}>Clear All</button><button class="btn primary" data-act="insdclose">Done</button></div></div>`;
}
function exportDrawer(r,s){
  const sch=(IS.sched||[]).filter(x=>x.k===r.k),canSch=!(r.exp||s.sm),e=IS.exd||(IS.exd=exNew()),ed=IS.sedit;
  return `<div class="ins-drawer" role="dialog" aria-label="${ed?"Edit Schedule":"Export"}">${`<div class="i-dh"><b>${ed?"Edit Schedule":"Export"}</b><button class="i-ib" data-act="insdclose" aria-label="Close">✕</button></div>`}<div class="i-db">
    <label class="i-fl">Recipients<input id="ins_exto" type="text" placeholder="Enter Email Address" value="${esc(e.to)}"></label>
    <p class="mut sml" style="margin:2px 0 12px">${ed?"":"Leave it empty to download the spreadsheet now. "}Use commas between addresses. Reports only go to people on the CRM user list.</p>
    <div class="i-rad" ${ed?'style="display:none"':""}><label><input type="radio" name="insexm" value="once" data-chg="insexm" ${IS.exm!=="sched"?"checked":""}> One Time</label>
      <label class="${canSch?"":"mut"}"><input type="radio" name="insexm" value="sched" data-chg="insexm" ${IS.exm==="sched"?"checked":""} ${canSch?"":"disabled"}> Scheduled</label></div>
    ${canSch?"":`<p class="mut sml">Scheduled emails work on reports built from CRM data. This one shows the Smart Moving copy.</p>`}
    <div id="ins_schf" style="display:${IS.exm==="sched"?"block":"none"}">
      <label class="i-fl">Send on Schedule<select id="ins_exf">${["Daily","Weekdays","Weekly","Monthly"].map(x=>`<option ${x===e.freq?"selected":""}>${x}</option>`).join("")}</select></label>
      <label class="i-fl">Starting On<input id="ins_exs" type="date" value="${esc(e.start)}"></label>
      <label class="i-fl">Time<input id="ins_ext" type="time" value="${esc(e.time)}"></label>
      <p class="mut sml">Each email covers "${esc(perLabel(s))}" counted from the day it goes out, with the ${fSched(r)?"filters and ":""}columns you have now.${fSched(r)?"":" The filters picked here are not used in the scheduled email."}</p></div>
    ${sch.length&&!ed?`<div class="i-sch"><div class="mut sml" style="font-weight:700;margin:12px 0 4px">Scheduled for this report</div>${sch.map(x=>`<div class="i-row"><span>${esc(x.freq)} at ${esc(x.time||"07:00")} to ${esc(x.to)}<br><span class="mut sml">${esc(PLABEL[(x.st||{}).per]||"")}${x.last?" · last "+fd(x.last)+(x.result?" ("+esc(x.result)+")":""):""}</span></span><button class="btn sm" data-act="insschrm" data-id="${esc(x.id)}">Remove</button></div>`).join("")}</div>`:""}
    </div><div class="i-df">${ed?"":`<button class="btn i-link" data-act="insprint">Print</button>`}<span class="i-sp"></span><button class="btn" data-act="insdclose">Cancel</button><button class="btn primary" data-act="insexport">${ed?"Save":"Export"}</button></div></div>`;
}
/* a scheduled email is made by the database, which knows only these filters */
const fSched=r=>!fCount(stFor(r))||SERVER_F.has(r.k)||!!(PAYF[r.k]&&IS.data&&IS.data.rows.some(x=>x["Sales Person"]!==undefined));
/* the export window's own fields: empty each time it opens (an address left from last time would send an email nobody asked for), kept while it is redrawn */
const exNow=()=>new Date().toLocaleTimeString("en-GB",{timeZone:"America/Los_Angeles",hour:"2-digit",minute:"2-digit",hour12:false});
function exNew(){const t=pd(BOOT&&BOOT.today?BOOT.today:iso(new Date()));if(exNow()>="07:00")t.setDate(t.getDate()+1);return{to:"",freq:"Daily",start:iso(t),time:"07:00"}}
const EXF={ins_exto:"to",ins_exf:"freq",ins_exs:"start",ins_ext:"time"};
document.addEventListener("input",e=>{const f=e.target&&EXF[e.target.id];if(f&&IS.exd)IS.exd[f]=e.target.value});
function pager(total){
  const pages=Math.ceil(total/PAGE),cur=Math.floor(IS.off/PAGE)+1;if(pages<=1)return"";
  const n=new Set([1,pages,cur-1,cur,cur+1].filter(x=>x>=1&&x<=pages));let last=0,h="";
  [...n].sort((a,b)=>a-b).forEach(p=>{if(p-last>1)h+=`<span class="i-gap">…</span>`;h+=`<button class="${p===cur?"i-on":""}" data-act="inspgn" data-n="${p}" aria-label="Page ${p}">${p}</button>`;last=p});
  return `<div class="ins-pager"><button data-act="inspgn" data-n="${cur-1}" ${cur>1?"":"disabled"}>« Previous</button>${h}<button data-act="inspgn" data-n="${cur+1}" ${cur<pages?"":"disabled"}>Next »</button></div>`;
}
function hasFilters(r){if(r.none)return false;return !!((SMF[r.k]||[]).length||r.person||r.rate||(r.sm&&!r.exp))}
function reportView(r){
  const s=stFor(r),d=IS.data,vrows=viewRows(r),rows=d?sorted(vrows,d.cols):[],allCols=d?d.cols:r.cols||[],cols=vis(r,allCols);
  const pos=keepPos();
  const total=rows.length, page=rows.slice(IS.off,IS.off+PAGE);
  let body;
  if(!d) body=`<p class="mut">Loading…</p>`;
  else if(IS.err) body=`<div class="banner bad">This report could not be loaded. ${esc(IS.err)} <button class="btn sm" data-act="insretry">Try again</button></div>`;
  else if(d.export&&!d.has) body=`<div class="banner">Smart Moving has no records for this report (checked Dec 8, 2026). New records will show here once they exist.</div>`;
  else body=cardsHtml(r,vrows)+`<div class="tw"><table class="ins-tbl"><thead><tr>${cols.map(c=>`<th class="${IS.sort&&IS.sort.k===c.l?"sorted"+(IS.sort.asc?" asc":""):""} ${["money","int","num","pct","mins","hrs"].includes(c.t)?"r":""} ${r.nosort?"i-ns":""}" ${r.nosort?"":'data-act="inssort"'} data-k="${esc(c.l)}">${esc(c.h||c.l)}${r.nosort?"":`<span class="ins-sa">${IS.sort&&IS.sort.k===c.l?(IS.sort.asc?IC.sortUp:IC.sortDn):IC.sort}</span>`}</th>`).join("")}</tr></thead><tbody>`+
    (page.length?page.map(x=>`<tr class="${x._b?"tot":""} ${x._id&&!cols.some(c=>c.link)?"clk":""}" ${x._id&&!cols.some(c=>c.link)?`data-act="insopp" data-id="${esc(x._id)}"`:""}>${cols.map(c=>`<td class="${["money","int","num","pct","mins","hrs"].includes(c.t)?"r":""} ${c.l==="Details"?"wrap":""}" title="${esc(x[c.l]??"")}">${cell(c,x,r)}</td>`).join("")}</tr>`).join("")
     :`<tr><td colspan="${cols.length}" class="mut">${esc(r.empty||"No data matches your current filters. Please adjust and try again.")}</td></tr>`)+
    `</tbody></table></div><div class="ins-foot">${pager(total)||"<span></span>"}<span>${r.nocount?"":total===1?"1 Result":total&&total<=PAGE?total+" Total Results":total?`${(IS.off+1).toLocaleString()} - ${Math.min(IS.off+PAGE,total).toLocaleString()} of ${total.toLocaleString()} Total Results`:"0 Results"}</span></div>`;
  const hc=SMHC[r.k], nf=fCount(s)+(s.person?1:0);
  const hdr=[
    r.go?`<button class="btn" data-act="insgo" data-h="${r.go[0]}">${esc(r.go[1])}</button>`:"",
    r.by?ddBtn("by",(r.by.find(o=>o[0]===(s.by||"all"))||r.by.find(o=>o[0]===s.by)||r.by[0])[1],r.by,s.by,"insset",'data-f="by"'):"",
    r.df&&r.df.length?ddBtn("df",(r.df.find(o=>o[0]===s.df)||r.df[0])[1],r.df,s.df,"insset",'data-f="df"'):"",
    hc?ddBtn("hc",(hc[1].find(o=>o[0]===(s[hc[0]]||hc[1][0][0]))||hc[1][0])[1],hc[1],s[hc[0]]||hc[1][0][0],"insset",`data-f="${hc[0]}"`):"",
    r.person?ddBtn("person",s.person||"All Sales People",[["","All Sales People"]].concat(((IS.meta&&IS.meta.reps)||[]).map(x=>[x,x])),s.person||"","insset",'data-f="person"'):"",
    r.nodate?"":`<span class="ins-dd"><button class="btn ins-ddb ${IS.pop==="date"?"i-on":""}" data-act="inspop" data-p="date" aria-haspopup="dialog">${IC.cal} ${esc(perLabel(s))}</button>${IS.pop==="date"?datePop(r,s):""}</span>`,
    `<button class="btn ins-btni ${IS.drawer==="filters"?"i-on":""}" data-act="insdrawer" data-d="filters" ${hasFilters(r)?"":"disabled"}>${IC.filter} Filters${nf?` <span class="ins-n">${nf}</span>`:""}</button>`,
    `<button class="btn ins-ico ${IS.drawer==="export"?"i-on":""}" data-act="insdrawer" data-d="export" title="Export" aria-label="Export">${IC.dl}</button>`
  ].join("");
  $("#view").innerHTML=`<div class="ins-head"><button class="ins-back" data-act="insback" aria-label="Back to reports">‹</button><div><div class="kick">Reporting</div><h1>${esc(IS.mine&&IS.mine.k===r.k?IS.mine.name:r.t||r.n)}${r.d&&!r.nohelp?`<span class="ins-help" tabindex="0" title="${esc(r.d)}" aria-label="${esc(r.d)}">${IC.help}</span>`:""}</h1></div>
    <span class="i-sp"></span>${hdr}</div>`+body+
    (IS.drawer?`<div class="ins-back-drop" data-act="insdclose"></div>`+drawerHtml(r,s):"");
  pos();
  const q=$("#ins_fq");if(q){q.addEventListener("input",()=>{const t=q.value.trim().toLowerCase();$$(".ins-drawer .i-ck label[data-v]").forEach(l=>{l.style.display=!t||l.dataset.v.includes(t)?"":"none"})});q.focus()}
  if(r.sub)$("#view .ins-head h1").insertAdjacentHTML("afterend",`<div class="mut sml">${esc(r.sub)}</div>`);
  if(d&&IS.unclosed)$("#view .ins-head").insertAdjacentHTML("afterend",`<div class="banner">You have ${fnum(IS.unclosed)} unclosed job${IS.unclosed===1?"":"s"} in the selected period. Unclosed jobs are not included in the report. <button class="btn sm" data-act="sr12unclosed">View Unclosed Jobs</button></div>`);
  const all=$("#ins_fall");if(all){const boxes=()=>$$('.ins-drawer .i-ck label[data-v] input[type=checkbox]');all.checked=boxes().length&&boxes().every(b=>b.checked);
    all.addEventListener("change",()=>boxes().forEach(b=>{if(b.closest("label").style.display!=="none")b.checked=all.checked}))}
}
/* o: a saved insight (mine), or the choices of an old export or a schedule (st, hide). Without it the report opens with its own remembered choices. */
async function openReport(k,o={}){
  const r=BYK[k]; if(!r)return;
  IS.mine=o.mine||null; IS.tmp=!!o.st&&!o.mine; IS.afterLoad=o.then||null; IS.sedit=o.sedit||null;
  delete IS.state[k]; delete IS.hide[k];
  if(o.st)IS.state[k]={...stFor(r),f:{},person:"",...o.st};
  if(o.hide)IS.hide[k]=new Set(o.hide);
  IS.cur=k; IS.data=null; IS.sort=o.sort||null; IS.drawer=null; IS.pop=null; IS.fcat=null; IS.vmode=null;
  const rc=recent(); rc[k]=Date.now(); LSset("recent",rc);
  if(!here()){IS.opening=true;location.hash="insights"}else{if(!o.back)addr(true);window.scrollTo(0,0);await refresh()}
}
const openView=(x,o)=>openReport(x.k,{mine:x,st:x.st||{},hide:x.hide||[],sort:x.sort,...o});
async function refresh(){
  const r=BYK[IS.cur],n=IS.run=(IS.run||0)+1; IS.data=null; IS.err=""; IS.off=0; if(here())render();
  let d,err="";try{ d=await load(r) }catch(e){ d={rows:[],cols:r.cols||[]}; err=(typeof friendly==="function"?friendly(e):e&&e.message)||"Please try again." }
  if(n!==IS.run||IS.cur!==r.k)return;/* a newer choice was made while this one was loading */
  IS.data=d; IS.err=err;
  if(here()){
    const a=IS.afterLoad;IS.afterLoad=null;
    if(a==="export"){const x=IS.sedit||{};IS.drawer="export";IS.exm="sched";IS.exd={...exNew(),to:x.to||"",freq:x.freq||"Daily",start:x.start||"",time:x.time||"07:00"}}
    if(a==="create"){IS.drawer="filters";IS.vmode="new";needFilters()}
    if(IS.fcat&&IS.fcat!=="_person"&&$(".ins-drawer .i-ck"))return;
    reportView(r);
    if(a==="csv"&&!err)ACT.inscsv();
    if(a==="create"){const n=$("#ins_savename");if(n)n.focus()}
  }
}
function needFilters(){if(!IS.saved)loadSaved().then(redraw);if(!IS.meta)iapi("meta").then(m=>{IS.meta=m||{};redraw()}).catch(e=>{IS.meta={};fail(e);redraw()})}
function render(){ if(IS.cur&&BYK[IS.cur])reportView(BYK[IS.cur]); else listView(); }

/* the open report (and saved insight) is kept in the address: ?rep=lead_status#insights. Refresh, the browser's Back button and a copied link all work */
const urlq=()=>{const q=new URLSearchParams(location.search);return{q,k:BYK[q.get("rep")]?q.get("rep"):null,v:q.get("rv")||""}};
const setq=(q,push)=>{const t=q.toString();try{history[push?"pushState":"replaceState"](push?null:history.state,"",location.pathname+(t?"?"+t:"")+location.hash)}catch(_){}};
function addr(push){if(!here())return;const u=urlq(),v=IS.mine&&IS.mine.k===IS.cur?IS.mine.id:"";if(u.k===IS.cur&&u.v===v)return;
  if(IS.cur)u.q.set("rep",IS.cur);else u.q.delete("rep");if(v)u.q.set("rv",v);else u.q.delete("rv");setq(u.q,push)}
async function fromAddr(o){const u=urlq(),x=u.k&&u.v?(await loadSaved()).find(y=>y.id===u.v&&y.k===u.k):null;if(!here())return;if(x)await openView(x,o);else if(u.k)await openReport(u.k,o);else toList()}
function toList(){IS.cur=null;IS.data=null;IS.mine=null;IS.tmp=false;IS.sedit=null;IS.afterLoad=null;IS.drawer=null;IS.pop=null;IS.fcat=null;IS.vmode=null;listView()}
window.addEventListener("popstate",()=>{if(!here()||IS.opening||!IS.init)return;const u=urlq();if(u.k===IS.cur&&u.v===(IS.mine?IS.mine.id:""))return;
  if(($("#view")||{dataset:{}}).dataset.cur==="insights")fromAddr({back:true});else if(u.k)IS.init=false;else{IS.cur=null;IS.data=null}});
window.addEventListener("hashchange",()=>{if(here())return;const{q}=urlq();if(q.has("rep")||q.has("rv")){q.delete("rep");q.delete("rv");setq(q)}});
/* the browser says nothing about a new page when Back or Forward also changes the part before the # (?rep=, ?job=), so say it here */
let lastHash=location.hash;window.addEventListener("hashchange",()=>{lastHash=location.hash});
window.addEventListener("popstate",()=>setTimeout(()=>{if(location.hash!==lastHash)window.dispatchEvent(new HashChangeEvent("hashchange"))},30));
/* the menu's Insights button goes back to the list from an open report */
document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest('a[href="#insights"]');if(a&&here()&&IS.cur&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();ACT.insback()}});

VIEWS.insights=async()=>{
  const opening=IS.opening;IS.opening=false;
  try{ if(typeof reboot==="function")await reboot() }catch(_){}
  if(!here())return;
  if(!IS.init){IS.init=true;if(!opening&&urlq().k){await fromAddr({back:true});return}}
  addr();
  if(IS.cur&&BYK[IS.cur]){ if(!IS.data){ render(); await refresh(); } else render(); }
  else listView();
};

/* ---------- actions ---------- */
ACT.instab=el=>{IS.tab=el.dataset.t;LSset("tab",IS.tab);listView()};
/* the list narrows while typing; leaving the box draws nothing, so the first click on a result counts */
ACT.insq=CHG.insq=el=>{if(IS.q===el.value)return;IS.q=el.value;listView()};
document.addEventListener("input",e=>{const el=e.target;if(!el||!el.classList||!el.classList.contains("ins-q")||IS.cur||!here())return;const p=el.selectionStart;IS.q=el.value;listView();const n=$(".ins-q");if(n){n.focus();try{n.setSelectionRange(p,p)}catch(_){}}});
ACT.insretry=()=>refresh();
ACT.insopen=el=>{openReport(el.dataset.k)};
ACT.insback=()=>{toList();addr(true);window.scrollTo(0,0)};
ACT.insfav=el=>{const k=el.dataset.k;let f=favs();f=f.includes(k)?f.filter(x=>x!==k):f.concat(k);LSset("favs",f);IS.lpop=null;render()};
ACT.inssort=el=>{const k=el.dataset.k;IS.sort=IS.sort&&IS.sort.k===k?{k,asc:!IS.sort.asc}:{k,asc:false};IS.off=0;render()};
ACT.insopp=el=>{const id=el.dataset.id;if(id&&typeof openOpp==="function")openOpp(id)};
ACT.insstor=el=>{const id=el.dataset.id;if(typeof window.openStorageAccount==="function")window.openStorageAccount(id);else location.hash="storage"};
ACT.insclaim=el=>{const id=el.dataset.id;if(typeof ACT.svclaim==="function"){try{ACT.svclaim({dataset:{id}})}catch(e){location.hash="service"}}else location.hash="service"};
ACT.sr12unclosed=()=>{if(typeof ST!=="undefined"&&ST.acc)ST.acc={...ST.acc,sec:"jobs",tab:"pending"};location.hash="accounting"};
ACT.insgo=el=>{location.hash=el.dataset.h};
CHG.inscol=el=>{const r=BYK[IS.cur];if(!r)return;const h=hidden(r.k);if(el.checked)h.delete(el.dataset.c);else{const l=(IS.data?IS.data.cols:r.cols||[]).map(c=>c.l);if(l.filter(c=>!h.has(c)).length<2){el.checked=true;toast("Keep at least one column");return}h.add(el.dataset.c)}
  if(!IS.mine&&!IS.tmp)LSset("hide_"+r.k,[...h]);render()};
ACT.insmine=async el=>{const x=(IS.saved||[]).find(y=>y.id===el.dataset.id);if(x&&BYK[x.k])await openView(x)};
ACT.insminerm=async el=>{const id=el.dataset.id,x=(IS.saved||[]).find(y=>y.id===id);if(!x||!confirm(`Delete "${x.name}"?`))return;if(await editList("saved",l=>l.filter(y=>y.id!==id)))toast("Insight deleted");if(here()&&!IS.cur)listView()};
ACT.insprint=()=>{const r=BYK[IS.cur],d=IS.data;if(!r||!d)return;const cols=vis(r,d.cols),rows=sorted(viewRows(r),d.cols),s=stFor(r),[from,to]=r.nodate?["",""]:range(s.per,s);
  const w=window.open("","_blank");if(!w){toast("Allow pop-ups to print");return}
  w.document.write(`<html><head><title>${esc(r.n)}</title><style>body{font:12px Arial;margin:18px}h1{font-size:18px;margin:0 0 4px}table{border-collapse:collapse;width:100%;margin-top:10px}th,td{border:1px solid #ccc;padding:4px 6px;text-align:left;font-size:11px}th{background:#eee}</style></head><body><h1>${esc(r.n)}</h1><div>Elite Furniture Moving · ${r.nodate?"":(from?fd(from)+" – "+fd(to):"All time")+" · "}${rows.length} results</div><table><thead><tr>${cols.map(c=>"<th>"+esc(c.h||c.l)+"</th>").join("")}</tr></thead><tbody>${rows.map(x=>"<tr>"+cols.map(c=>"<td>"+(FMT[c.t]||FMT.txt)(x[c.l])+"</td>").join("")+"</tr>").join("")}</tbody></table></body></html>`);
  w.document.close();w.focus();setTimeout(()=>w.print(),300)};
CHG.insf=el=>{const r=BYK[IS.cur];if(!r)return;const s=stFor(r),f=el.dataset.f;
  if(f==="sm")s.sm=!!el.value; else s[f]=el.value;
  if(f==="per"&&el.value==="custom"){const[a,b]=range("thisMonth",s);s.from=s.from||a;s.to=s.to||b}
  saveSt(r); refresh()};
ACT.inscsv=()=>{const r=BYK[IS.cur],d=IS.data;if(!r||!d||!viewRows(r).length){toast("Nothing to export");return}
  const cols=vis(r,d.cols),q=v=>{const s=v==null?"":String(v);return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  const cv=(c,v)=>v!=null&&v!==""&&["date","dt","sent","mins","hrs"].includes(c.t)?FMT[c.t](v):v;
  const lines=[cols.map(c=>q(c.h||c.l)).join(",")].concat(sorted(viewRows(r),d.cols).map(x=>cols.map(c=>q(cv(c,x[c.l]))).join(",")));
  const blob=new Blob(["﻿"+lines.join("\r\n")],{type:"text/csv"});const a=document.createElement("a");
  const s=stFor(r),[from,to]=r.nodate?["",""]:range(s.per,s);a.href=URL.createObjectURL(blob);a.download=(r.n.replace(/[^A-Za-z0-9 ]/g,"")+(from?" "+from+" to "+to:r.nodate?"":" all time")+".csv");
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
  logExport(r,"MANUAL")};

/* header pop-ups and drawers */
function openCal(r){const s=stFor(r);let[a,b]=range(s.per,s);if(!a){a=b=BOOT&&BOOT.today?BOOT.today:iso(new Date())}const dt=pd(a);IS.cal={y:dt.getFullYear(),m:dt.getMonth(),a,b};
  IS.dgroup=PGROUPS.findIndex(g=>g[1].some(x=>x[0]===s.per));if(IS.dgroup<0)IS.dgroup=s.per==="last30"?0:1}
ACT.inspop=el=>{const p=el.dataset.p,r=BYK[IS.cur];if(!r)return;IS.pop=IS.pop===p?null:p;if(IS.pop==="date")openCal(r);if(IS.pop==="person"&&!IS.meta)iapi("meta").then(m=>{IS.meta=m||{};render()}).catch(e=>{IS.meta={};fail(e)});render()};
ACT.insset=el=>{const r=BYK[IS.cur];if(!r)return;const s=stFor(r);s[el.dataset.f]=el.dataset.v;IS.pop=null;saveSt(r);refresh()};
ACT.insdg=el=>{IS.dgroup=(IS.dgroup+Number(el.dataset.d)+PGROUPS.length)%PGROUPS.length;render()};
ACT.insper=el=>{const r=BYK[IS.cur];if(!r)return;const s=stFor(r);s.per=el.dataset.p;IS.pop=null;saveSt(r);refresh()};
ACT.inscalm=el=>{const c=IS.cal;const dt=new Date(c.y,c.m+Number(el.dataset.d),1);c.y=dt.getFullYear();c.m=dt.getMonth();render()};
CHG.inscalj=el=>{const[y,m]=el.value.split("-").map(Number);IS.cal.y=y;IS.cal.m=m;render()};
ACT.insday=el=>{const c=IS.cal,v=el.dataset.d;if(!c.a||(c.a&&c.b&&c.a!==c.b)||c.pick!==1){c.a=v;c.b=v;c.pick=1}else{c.b=v;c.pick=0}render()};
ACT.insapply=()=>{const r=BYK[IS.cur],c=IS.cal;if(!r||!c||!c.a)return;const s=stFor(r);const lo=c.a<c.b?c.a:c.b,hi=c.a<c.b?c.b:c.a;s.per="custom";s.from=lo;s.to=hi;IS.pop=null;saveSt(r);refresh()};
ACT.insdrawer=el=>{IS.drawer=el.dataset.d;IS.fcat=null;IS.vmode=null;IS.pop=null;IS.sedit=null;if(IS.drawer==="filters")needFilters();
  if(IS.drawer==="export"){IS.exm="once";IS.exd=null;loadSched()}render()};
ACT.insdclose=()=>{IS.drawer=null;IS.fcat=null;IS.vmode=null;IS.pop=null;IS.sedit=null;render()};
ACT.inscat=el=>{IS.fcat=el.dataset.t;IS.pop=null;render()};
ACT.insfback=()=>{IS.fcat=null;render()};
ACT.insfapply=()=>{const r=BYK[IS.cur];if(!r)return;const s=stFor(r),t=IS.fcat;
  if(t==="_person"){const ch=$('.ins-drawer input[name="insps"]:checked');s.person=ch?ch.value:""}
  else{const v=$$('.ins-drawer .i-ck label[data-v] input:checked').map(b=>b.value),m=($("#ins_fm")||{}).value||"any";s.f=Object.assign({},s.f);if(v.length)s.f[t]={m,v};else delete s.f[t]}
  IS.fcat=null;saveSt(r);refresh()};
ACT.insfclear=()=>{const r=BYK[IS.cur];if(!r)return;const s=stFor(r);s.f={};s.person="";saveSt(r);refresh()};
ACT.insvm=async el=>{const m=el.dataset.m,r=BYK[IS.cur];IS.pop=null;
  if(m==="delete"){if(!IS.mine)return;if(!confirm(`Delete the view "${IS.mine.name}"?`)){render();return}const id=IS.mine.id;
    if(await editList("saved",l=>l.filter(y=>y.id!==id))){IS.mine=null;IS.tmp=true;addr();toast("View deleted")}if(here())render();return}
  if(m==="update"){if(!IS.mine)return;IS.vmode=null;await saveView(r,IS.mine.name,IS.mine.id);if(here())render();return}
  IS.vmode=m;render();const n=$("#ins_savename");if(n)n.focus()};
ACT.insvcancel=()=>{IS.vmode=null;render()};
CHG.insview=async el=>{const r=BYK[IS.cur];if(!r)return;const id=el.value;
  if(!id){IS.mine=null;IS.tmp=false;IS.state[r.k]=null;const s=stFor(r);s.f={};s.person="";IS.hide[r.k]=new Set();LSset("hide_"+r.k,[]);IS.sort=null;saveSt(r);addr();refresh();return}
  const x=(IS.saved||[]).find(y=>y.id===id);if(!x)return;delete IS.state[r.k];IS.state[r.k]={...stFor(r),f:{},person:"",...x.st};IS.hide[r.k]=new Set(x.hide||[]);IS.mine=x;IS.tmp=false;IS.sort=x.sort||null;addr();refresh()};
async function saveView(r,name,keepId){
  const s=stFor(r),me=meName();let item;
  const ok=await editList("saved",cur=>{const list=cur.slice(),ex=list.findIndex(x=>keepId?x.id===keepId:x.k===r.k&&ownView(x)&&String(x.name).toLowerCase()===name.toLowerCase());
    item={id:ex>=0?list[ex].id:"m"+Date.now().toString(36),name,k:r.k,st:{per:s.per,from:s.from,to:s.to,df:s.df,by:s.by,lt:s.lt,f:s.f||{},rep:s.rep,source:s.source,person:s.person,rate:s.rate,sm:!!s.sm},hide:[...hidden(r.k)],sort:IS.sort,by:(ex>=0&&list[ex].by)||me,at:iso(new Date())};
    if(ex>=0)list[ex]=item;else list.push(item);return list});
  if(ok){IS.mine=item;IS.tmp=false;addr();toast("Saved to My Insights")}return ok;
}
ACT.inssave=async()=>{const r=BYK[IS.cur];if(!r)return;const name=(($("#ins_savename")||{}).value||"").trim();if(!name){toast("Type a name first");return}if(IS.saving)return;IS.saving=true;const ok=await saveView(r,name);IS.saving=false;if(ok){IS.vmode=null;if(here())render()}};
ACT.insrename=async()=>{const r=BYK[IS.cur];if(!r||!IS.mine)return;const id=IS.mine.id,name=(($("#ins_savename")||{}).value||"").trim();if(!name){toast("Type a name first");return}
  if(await editList("saved",l=>l.map(y=>y.id===id?{...y,name}:y))){IS.mine=IS.saved.find(y=>y.id===id)||IS.mine;IS.vmode=null;toast("Renamed");if(here())render()}};
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target&&e.target.id==="ins_savename"){e.preventDefault();(IS.vmode==="rename"?ACT.insrename:ACT.inssave)()}});
CHG.insexm=el=>{IS.exm=el.value;const f=$("#ins_schf");if(f)f.style.display=IS.exm==="sched"?"block":"none"};
function htmlTable(r,cols,rows,sub){
  const e=v=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");const td="border:1px solid #d5dbe2;font-size:12px;padding:5px";
  return `<div style="font:13px Arial,sans-serif;color:#1d2733"><h2 style="font-size:17px;margin:0 0 4px">${e(r.n)}</h2><div style="color:#6a7684;margin-bottom:10px">${e(sub)}</div><table style="border-collapse:collapse"><tr>${cols.map(c=>`<th style="${td};background:#eef1f4;text-align:left">${e(c.h||c.l)}</th>`).join("")}</tr>`+
   rows.slice(0,1000).map(x=>"<tr>"+cols.map(c=>`<td style="${td}">${(FMT[c.t]||FMT.txt)(x[c.l])}</td>`).join("")+"</tr>").join("")+`</table>${rows.length>1000?`<p style="color:#6a7684">First 1,000 of ${rows.length} rows. Open the report in the CRM for the rest.</p>`:""}<p style="color:#6a7684;font-size:11px;margin-top:14px">Sent from Smart Insights in the Elite Furniture Moving CRM.</p></div>`;
}
ACT.insexport=async()=>{const r=BYK[IS.cur],d=IS.data;if(!r||!d)return;const s=stFor(r),to=(($("#ins_exto")||{}).value||"").trim();
  if(IS.err){toast("This report could not be loaded, so there is nothing to export.");return}
  const cols=vis(r,d.cols),rows=sorted(viewRows(r),d.cols),[from,to2]=r.nodate?["",""]:range(s.per,s),sub=(r.nodate?"":(from?sd(from)+" - "+sd(to2):"All time")+" · ")+rows.length+" results";
  if(IS.exm==="sched"){const ed=IS.sedit;
    if(!to){toast("Add who gets the email");return}
    const it={id:"s"+Date.now().toString(36),k:r.k,name:ed?ed.name||r.n:IS.mine&&IS.mine.k===r.k?IS.mine.name:r.n,st:{per:s.per,from:s.from,to:s.to,df:s.df,by:s.by,lt:s.lt,person:s.person,rate:s.rate},f:s.f||{},cols:cols.map(c=>c.l),
      to,freq:$("#ins_exf").value,start:$("#ins_exs").value,time:$("#ins_ext").value,by:(BOOT&&BOOT.me&&BOOT.me.name)||"",created:iso(new Date())};
    if(!it.start||!it.time){toast("Pick the day and time to start");return}
    let gone=false;const ok=await editList("sched",l=>{if(!ed)return l.concat(it);const i=l.findIndex(x=>x.id===ed.id);if(i<0){gone=true;return null}const n=l.slice();n[i]={...l[i],...it,id:ed.id,by:l[i].by||it.by,created:l[i].created||it.created};return n});
    if(gone)toast("This schedule was deleted by someone else.");if(!ok)return;
    const now=!ed&&it.start<=BOOT.today&&it.time<=exNow()&&(it.freq==="Daily"||it.start===BOOT.today);
    toast(`${ed?"Schedule saved":"Scheduled"}: ${it.freq} at ${it.time}`+(now?". The first email goes out within 15 minutes.":""));IS.exm="once";IS.exd=null;if(ed){IS.sedit=null;IS.drawer=null}if(here())render();return}
  if(!to){ACT.inscsv();IS.drawer=null;render();return}
  if(!rows.length){toast("Nothing to send");return}
  try{const x=await iapi("email",{to,subject:r.n+(from?" ("+sd(from)+" - "+sd(to2)+")":""),html:htmlTable(r,cols,rows,sub)});toast("Sent to "+((x&&x.to)||to));logExport(r,"EMAILED");IS.drawer=null;if(here())render()}catch(e){fail(e)}};
ACT.insschrm=async el=>{const id=el.dataset.id,x=(IS.sched||[]).find(y=>y.id===id);if(!x||!confirm(`Delete the scheduled "${x.name||(BYK[x.k]||{}).n}" email to ${x.to}?`))return;if(await editList("sched",l=>l.filter(y=>y.id!==id))){toast("Schedule removed");if(here())render()}};
/* the row menu hangs on its button, so it closes when the page scrolls away under it */
document.addEventListener("scroll",()=>{if(!IS.lpop||IS.cur||!here())return;const m=$(".ins-rowm .ins-menu"),b=m&&m.parentElement.querySelector(".ins-kb");if(b&&Math.abs(b.getBoundingClientRect().top-IS.mtop)>4){IS.lpop=null;listView()}},true);
ACT.inspgn=el=>{const n=Number(el.dataset.n);if(!n)return;IS.off=(n-1)*PAGE;render();window.scrollTo(0,0)};
document.addEventListener("click",e=>{if(IS.lpop&&!IS.cur&&!e.target.closest(".ins-rowm")&&(location.hash||"").slice(1)==="insights"){IS.lpop=null;listView();return}if(!IS.pop||!IS.cur)return;if(e.target.closest(".ins-pop,.ins-dd"))return;IS.pop=null;if((location.hash||"").slice(1)==="insights")render()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!IS.cur&&(IS.ldrawer||IS.lpop)&&(location.hash||"").slice(1)==="insights"){IS.ldrawer=null;IS.lpop=null;listView();return}if(e.key!=="Escape"||!IS.cur||(location.hash||"").slice(1)!=="insights")return;if(IS.pop){IS.pop=null;render()}else if(IS.drawer){ACT.insdclose()}});

/* a link from anywhere in the CRM can open a report: #insights then ST.ins.cur */
window.openInsight=k=>openReport(k);
window.crmReports=()=>R.map(r=>[r.k,r.n,r.a]); /* names for the quick search (quickgo.js) */
if((location.hash||"").slice(1)==="insights"&&typeof route==="function")route();
})();
