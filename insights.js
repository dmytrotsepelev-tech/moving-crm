/* ============ Insights: every Smart Insights report from Smart Moving, rebuilt on the CRM's own data.
   List (Favorites / Recent / All Reports) and one report page per report: summary cards, sortable table, date range, filters, CSV export.
   Numbers come from the crm_insights database function (CRM records + the Smart Moving history copied into the database).
   This file is owned by the "Insights" chat. ============ */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined"){console.warn("insights.js: main CRM script not found");return}

/* ---------- data ---------- */
async function iapi(action,p={}){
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
const fmtMins=v=>{if(v==null||v==="")return"--";let m=Math.round(Number(v));if(m<0)return"--";if(m<60)return m+"m";const d=Math.floor(m/1440);m-=d*1440;const h=Math.floor(m/60);m-=h*60;return(d?d+"d ":"")+(h?h+"h ":"")+(m&&!d?m+"m":"").trim()||"0m"};
const fmtHrs=v=>{if(v==null||v==="")return"--";const neg=v<0;let m=Math.round(Math.abs(Number(v))*60);const h=Math.floor(m/60);m-=h*60;return(neg?"-":"")+(h?h+"h ":"")+(m?m+"m":"")||"0h"};
const fdt=v=>{if(!v)return"--";const d=new Date(String(v).replace(" ","T"));if(isNaN(d))return esc(v);return d.toLocaleDateString("en-US",{month:"2-digit",day:"2-digit",year:"numeric"})+" "+d.toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit"})};
const fd=v=>{if(!v)return"--";const s=String(v).slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return esc(v);const[y,m,d]=s.split("-").map(Number);return m+"/"+d+"/"+y};
const fnum=(v,dp=0)=>v==null||v===""?"--":Number(v).toLocaleString("en-US",{maximumFractionDigits:dp});
const FMT={
  txt:v=>v==null||v===""?"--":esc(v), money:$m, int:v=>fnum(v), num:v=>fnum(v,2), pct:v=>v==null?"--":fnum(v,2)+"%",
  date:fd, dt:fdt, mins:fmtMins, hrs:fmtHrs, yes:v=>v?"Yes":"No"
};
/* a column: [label, type, extra]; "of" = also show the share of another column, like Smart Moving's "8 (4%)" */
const C=(l,t="txt",x={})=>({l,t,...x});
const MONEYS=["Total Estimated Cost","Estimated Amount","Invoiced Amount","Est. Dollar Amount","Estimated Revenue","Amount","Booked Total","Average Booking"];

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
  cols:["Sales Person","# Booked","# Quotes Sent","# Opportunities","# Emails","# Total Calls","# Calls (Manual)","# Calls (RingCentral)","# Calls - No Answer","# Calls - Connected","# Calls - Other","# Inbound Calls","# Texts Sent","# Follow-ups Completed","# Auto Follow-ups Removed"].map((l,i)=>C(l,i?"int":"txt")).concat([C("$ Booked","money")]),
  drill:"sp_act_det"},
 {k:"sp_act_det",n:"Sales Person Activity Details",a:"Sales",d:"Detailed timeline of a sales person for a day.",per:"yesterday",person:true,
  cols:[C("Activity Time","dt"),C("Details")]},
 {k:"rev_fcst",n:"Revenue Forecast",a:"Sales",d:"Revenue estimates for the current and future months.",per:"all",nosortdate:true,
  cols:[C("Date"),C("# Not Booked","int"),C("Unbooked Revenue","money"),C("# Booked","int"),C("Booked Revenue","money"),C("# Completed","int"),C("Completed Revenue","money"),C("Committed Revenue","money"),C("Total Taxes","money"),C("Total Tips","money")]},
 {k:"opp_move",n:"Opportunities by Move Date",a:"Sales",d:"Opportunities by the date of the move.",per:"thisMonth",
  cols:[C("Customer"),C("Email"),C("Phone"),C("Move Date","date"),C("Date First Sent","date"),C("Lead Status"),C("Quote #","txt",{link:1}),C("Total Estimated Cost","money"),C("Service Type"),C("Branch"),C("Sales Person"),C("Estimator"),C("Move Coordinator"),C("Move Date Is TBD")],
  cards:[["Weight","sumavg","_weight","lbs"],["Volume","sumavg","_volume","cuft"],["Estimated Amount","sumavg","Total Estimated Cost","money"]]},
 {k:"new_leads",n:"New Leads",a:"Sales",d:"Leads received by referral source.",per:"yesterday",
  cols:[C("Quote #","txt",{link:1}),C("Customer Name"),C("Customer Email"),C("Customer Phone"),C("Referral Source"),C("Received At","date"),C("Move Date","date"),C("Origin"),C("Destination")]},
 {k:"moves_sold",n:"Moves Sold",a:"Sales",d:"Moves grouped by origin or destination zip code.",per:"thisMonth",by:[["origin","By Origin"],["destination","By Destination"]],df:[["service","Service Date"],["booked","Booked Date"]],
  cols:[C("Zip Code"),C("# of Opportunities","int"),C("Total Amount","money"),C("Average Amount","money")]},
 {k:"lost_det",n:"Lost Leads & Opportunities Details",a:"Sales",d:"Details of leads / opportunities lost by date range.",per:"thisMonth",df:[["service","By Move Date"],["lost","By Lost Date"],["received","By Received Date"]],
  cols:[C("Quote #","txt",{link:1}),C("Name"),C("Lost Date","date"),C("Move Date","date"),C("Reason"),C("Est. Dollar Amount","money"),C("Date Received","dt"),C("Time to First Contact","mins")]},
 {k:"lost_sum",n:"Lost Leads & Opportunities Summary",a:"Sales",d:"Summation of leads / opportunities lost by reason.",per:"thisMonth",df:[["service","By Move Date"],["lost","By Lost Date"],["received","By Received Date"]],
  cols:[C("Reason"),C("Count","int"),C("Percentage","pct")]},
 {k:"lead_status",n:"Lead Status",a:"Sales",d:"Status of leads received by date range.",per:"thisMonth",df:[["received","Received Date"],["service","Service Date"]],
  cols:[C("Quote #","txt",{link:1}),C("Branch Name"),C("Status"),C("Lead Status"),C("Service Type"),C("Volume/Weight"),C("Received At","dt"),C("Service Date","date"),C("Quote Sent","date"),C("Sales Person"),C("Estimator"),C("Move Coordinator"),C("Time to Contact","mins"),C("Last Communication","dt"),C("Referral Source"),C("Estimated Revenue","money")],
  cards:[["Time to Contact (Avg)","avg","Time to Contact","mins"],["Weight","sumavg","_weight","lbs"],["Volume","sumavg","_volume","cuft"]]},
 {k:"canc_sum",n:"Cancellation Summary",a:"Sales",d:"Overview of cancelled jobs.",per:"thisMonth",cols:[C("Reason"),C("Count","int"),C("Percentage","pct")]},
 {k:"canc_det",n:"Cancellation Details",a:"Sales",d:"Detailed listing of cancelled jobs.",per:"thisMonth",
  cols:[C("Quote #","txt",{link:1}),C("Name"),C("Amount","money"),C("Reason"),C("Cancelled Date","date"),C("Service Type"),C("Move Date","date"),C("Phone"),C("Email")]},
 {k:"survey_pct",n:"Booking Percent by Survey Type",a:"Sales",d:"Booking percentages by the type of survey performed.",per:"thisMonth",df:[["service","Service Date"],["received","Received Date"]],
  cols:[C("Type"),C("Total Opportunities","int"),C("Total Booked","int"),C("Total Booked (%)","pct"),C("Total Booked ($)","money"),C("Avg. Job Value","money"),C("Avg. Volume","num"),C("Avg. Weight","num")]},
 {k:"booked_svc",n:"Booked Opportunities by Service Date",a:"Sales",d:"This report shows all booked opportunities by service date.",per:"thisMonth",cols:"BOOKED",cards:"BOOKED"},
 {k:"booked_bk",n:"Booked Opportunities by Date Booked",a:"Sales",d:"This report shows all booked opportunities by date booked.",per:"thisMonth",cols:"BOOKED",cards:"BOOKED"},
 {k:"bad_leads",n:"Bad Leads",a:"Sales",d:"This report shows bad leads by date lead received.",per:"thisMonth",
  cols:[C("Provider"),C("Customer Name","txt",{link:1}),C("Customer Email"),C("Customer Phone"),C("Move Date","date"),C("Date Lead Received","date"),C("Lead Bad Reason")]},

 {k:"tasks",n:"Task Report",a:"Operations",d:"A list of each task added into SmartMoving with details on completion, assignment, and due dates.",per:"thisMonth",df:[["due","Due Date"],["created","Created Date"]],
  cols:[C("Task Name"),C("Status"),C("Created Date","date"),C("Due Date","date"),C("Completed Date","date"),C("Assigned"),C("Priority"),C("Customer Name","txt",{link:1}),C("Quote Number"),C("Claim Number"),C("Type")],sm:"Task Report",smd:"Due Date"},
 {k:"containers",n:"Containers",a:"Operations",d:"See the status of all your storage containers.",per:"all",nodate:true,by:[["","All"],["used","In Use"],["empty","Empty"]],go:["storage","Open Storage"],
  cols:[C("Warehouse"),C("Container Number","txt",{link:1}),C("Type"),C("Accounts"),C("Zone"),C("Location"),C("Status")],
  cards:[["Total Containers","count"]],empty:"No containers yet. Add containers on a storage account in the Storage tab and they show up here."},
 {k:"storage_accts",n:"Storage Accounts",a:"Operations",d:"Storage account details.",per:"all",nodate:true,by:[["","All Accounts"],["active","Active"],["closed","Closed"]],go:["storage","Open Storage"],
  cols:[C("Account #","txt",{link:1}),C("Name"),C("Email"),C("Customer Phone Number"),C("Status"),C("Warehouse"),C("Type"),C("Move In Date","date"),C("Move Out Date","date"),C("Estimated Move Out Date","date"),C("$ Recurring Storage","money"),C("Container Count","int"),C("Moving Pads Used","int"),C("OS Item Count","int"),C("Card on File"),C("Auto-Collect"),C("Tax Exempt"),C("Late Fees Waived"),C("Next Invoice Date","date"),C("Volume","int"),C("Weight","int"),C("0-30 Days","money"),C("31-60 Days","money"),C("61-90 Days","money"),C("90+ Days","money")],
  cards:[["Total Storage Accounts","count"],["Total Outstanding Balance","sum","_bal","money"],["Recurring Storage","sum","$ Recurring Storage","money"],["Volume","sum","Volume","cuft"],["Weight","sum","Weight","lbs"]]},
 {k:"profit_det",n:"Profitability Details",a:"Operations",d:"Profitability information per opportunity.",per:"thisMonth",
  cols:[C("Quote #","txt",{link:1}),C("Branch"),C("Customer"),C("Service Type"),C("Service Date","date"),C("Opportunity Type"),C("Moving From"),C("Moving To"),C("Weight (lbs)","int"),C("Estimated Amount","money"),C("Revenue","money"),C("Profit Amount","money"),C("Profit Percent","pct"),C("Sales Person"),C("Estimator"),C("Referral Source")],
  cards:[["Overall Average Profitability","pctratio","Profit Amount","pct","Revenue"],["Revenue","sumavg","Revenue","money"],["Profit","sumavg","Profit Amount","money"]]},
 {k:"materials_sold",n:"Materials Sold",a:"Operations",d:"Materials sold on completed jobs.",per:"thisMonth",exp:"Materials Sold"},
 {k:"login",n:"Login History",a:"Operations",d:"See a detailed list of users who have recently logged into your SmartMoving instance.",per:"thisMonth",exp:"Login History",expd:"Login Time Stamp"},
 {k:"itemized",n:"Itemized Profitability",a:"Operations",d:"Itemized profitability information, such as additional services and materials.",per:"thisMonth",exp:"Itemized Profitability",expd:"Service Date"},
 {k:"acc_sum",n:"Estimate Accuracy Summary",a:"Operations",d:"View your accuracy by sales person, foreman, or estimator.",per:"lastWeek",by:[["","By Sales Person"],["foreman","By Foreman"],["estimator","By Estimator"]],
  cols:[C("Name"),C("Total $ Over/Under","money"),C("Average $ Over/Under","money"),C("Average $ Over/Under (%)","pct"),C("Total Time Over/Under","hrs"),C("Total Time Over/Under (%)","pct")]},
 {k:"acc_det",n:"Estimate Accuracy Details",a:"Operations",d:"See accuracy information per job.",per:"lastWeek",
  cols:[C("Job Number","txt",{link:1}),C("Job Date","date"),C("Customer Name"),C("Weight (lbs)","int"),C("Volume (cuft)","int"),C("Service Type"),C("Referral Source"),C("Total Estimated","money"),C("Total Billed","money"),C("Total Billed Variance","money"),C("Estimated Hours","hrs"),C("Actual Hours","hrs"),C("Total Hours Variance","hrs"),C("Crew Members")],
  cards:[["Billed Variance","sumavg","Total Billed Variance","money"],["Hours Variance","sumavg","Total Hours Variance","hrs"],["Total Estimated","sumavg","Total Estimated","money"],["Total Billed","sumavg","Total Billed","money"],["Estimated Hours","sumavg","Estimated Hours","hrs"],["Actual Hours","sumavg","Actual Hours","hrs"]]},
 {k:"employees",n:"All Employee Data",a:"Operations",d:"Detailed information for Crew Members and Office Users including contact information, pay rates, and license information.",per:"all",
  cols:[C("Name"),C("Title"),C("Email"),C("Phone"),C("Role"),C("Employee #"),C("Branch"),C("Employment Type"),C("Hire Date","date"),C("Termination Date","date"),C("Pay Type"),C("Labor Hourly Rate","money"),C("Pay Status"),C("Notes")],sm:"All Employee Data"},
 {k:"tickets",n:"Customer Service Tickets",a:"Operations",d:"Tickets by date created.",per:"thisMonth",go:["service","Open Customer Service"],
  cols:[C("Job #","txt",{link:1}),C("Status"),C("Ticket Name"),C("Customer"),C("Type"),C("Created","dt"),C("Priority"),C("Assigned"),C("Last Activity","dt"),C("Follow-Up","dt")],sm:"Customer Service Tickets",smd:"Created"},
 {k:"crew_ratings",n:"Crew Ratings",a:"Operations",d:"This report shows the crew ratings by job date.",per:"thisYear",go:["service","Open Customer Service"],
  cols:[C("Crew User Name"),C("Branch"),C("Job Number","txt",{link:1}),C("Customer"),C("Job Date","date"),C("Service Type"),C("Referral Source"),C("Rating","int"),C("Subpar Review Reasons"),C("Other Comments")],cards:[["Ratings","count"],["Average Rating","avg","Rating","num"]]},
 {k:"completed",n:"Completed Moves",a:"Operations",d:"This report shows completed moves by service date.",per:"thisWeek",
  cols:[C("Quote #","txt",{link:1}),C("Service Type"),C("Customer Name"),C("Email"),C("Phone Number"),C("Branch Name"),C("Moving From"),C("Moving To"),C("Service Date","date"),C("Hourly Rate","money"),C("Estimated Amount","money"),C("Invoiced Amount","money"),C("Referral Source"),C("Estimator"),C("Sales Person"),C("Move Coordinator"),C("Status")],
  cards:[["Estimated Amount","sumavg","Estimated Amount","money"],["Invoiced Amount","sumavg","Invoiced Amount","money"]]},
 {k:"claims",n:"Claims Management",a:"Operations",d:"A report showing all claims data including status, timeline, settlement, and valuation details.",per:"thisYear",go:["service","Open Customer Service"],
  cols:[C("Claim Number","txt",{link:1}),C("Life Cycle"),C("Status"),C("Customer"),C("Complaint Type"),C("Agency"),C("Assigned To"),C("Claim Received Date","date"),C("Acknowledge Date","date"),C("Closed Date","date"),C("Days Open","int"),C("Items"),C("Weight (lbs)","int"),C("Claim Amount","money"),C("Settlement Amount","money"),C("Branch")],
  cards:[["Total Claims","count"],["Claim Amount","sum","Claim Amount","money"],["Claims Paid","sum","Settlement Amount","money"]]},
 {k:"addl_sold",n:"Additional Services Sold",a:"Operations",d:"Additional services sold by month for completed Jobs.",per:"thisMonth",exp:"Additional Services Sold"},
 {k:"all_jobs",n:"All Jobs",a:"Operations",d:"All of your jobs by job date.",per:"thisMonth",
  cols:[C("Job Number","txt",{link:1}),C("Opportunity Status"),C("Job Date","date"),C("Customer Name"),C("Sales Person"),C("Opportunity Type"),C("Job Type"),C("Referral Source"),C("Volume","int"),C("Weight","int"),C("Round Trip Mileage","num"),C("Hourly Rate Billed","money"),C("Estimated Hours","hrs"),C("Actual Hours","hrs"),C("Total Estimated Cost","money"),C("Total Actual Cost","money"),C("Tip Amount","money"),C("Wages","money"),C("Crew Member Names"),C("Truck Names"),C("Job Rating","int")],
  cards:[["Jobs","count"],["Total Estimated","sum","Total Estimated Cost","money"],["Total Actual","sum","Total Actual Cost","money"],["Wages","sum","Wages","money"]]},
 {k:"materials_check",n:"Materials Checklist",a:"Operations",d:"Materials needed per-truck for a chosen date.",per:"tomorrow",
  cols:[C("Job Date","date"),C("Job Number","txt",{link:1}),C("Customer Name"),C("Trucks"),C("Volume","int"),C("Estimated Materials","money"),C("Materials Used","money")]},
 {k:"mover_check",n:"Mover Checklist",a:"Operations",d:"Crew members per dispatch slot.",per:"tomorrow",
  cols:[C("Job Date","date"),C("Job Number","txt",{link:1}),C("Customer Name"),C("Status"),C("Job Type"),C("Crew Members"),C("Trucks"),C("# Crew","int"),C("# Trucks","int"),C("Origin")]},
 {k:"storage_jobs",n:"Storage Jobs",a:"Operations",d:"Your booked inbound and outbound storage jobs.",per:"thisMonth",
  cols:[C("Job Number","txt",{link:1}),C("Type"),C("Job Date","date"),C("Opportunity Status"),C("Customer Name"),C("Email"),C("Phone"),C("Volume","int"),C("Weight","int"),C("Account"),C("Account Status"),C("# Containers","int")]},

 {k:"mkt_roi",n:"Marketing ROI",a:"Marketing",d:"ROI-related statistics across your referral sources.",per:"thisMonth",df:[["service","Service Date"],["received","Received Date"]],
  cols:[C("Source"),C("Potential Opportunities","int"),C("Booked","int",{of:"Potential Opportunities"}),C("Completed","int",{of:"Potential Opportunities"}),C("Lost","int",{of:"Potential Opportunities"}),C("Cancelled","int",{of:"Potential Opportunities"}),C("Bad","int",{of:"Potential Opportunities"}),
        C("Actual Revenue","money"),C("Marketing Spent","money"),C("Cost Per Lead","money"),C("ROI","pct"),C("Marketing Spend %","pct"),C("Average Move","money"),C("Acquisition Cost","money")],
  cards:[["Total Number of Opportunities","sum","Potential Opportunities","int"],["Marketing Spent","sum","Marketing Spent","money"],["Average Lead Cost","ratio","Marketing Spent","money","Potential Opportunities"],
         ["ROI","roi","Actual Revenue","pct","Marketing Spent"],["Marketing Spend %","pctratio","Marketing Spent","pct","Actual Revenue"],["Revenue","sumavgof","Actual Revenue","money","Completed"],["Acquisition Cost","sumavgof","Acquisition Cost","money","Completed"]]},
 {k:"lead_src_conv",n:"Lead Source and Conversion Analysis",a:"Marketing",d:"Marketing statistics across all leads.",per:"yesterday",
  cols:["Quote #","Customer Name","Customer Email","Customer Phone","Referral Source","Received At","Move Date","Origin","Destination","Service Type","Estimated Amount","Invoiced Amount","Estimator","Sales Person","Booked Date","UTM Ad Group","UTM Campaign","UTM Content","UTM Custom Tracking","UTM Keyword","UTM Medium","UTM Source"]
   .map(l=>C(l,/Amount/.test(l)?"money":/At$|Date$/.test(l)?"date":"txt",l==="Quote #"?{link:1}:{}))},
 {k:"affiliates",n:"Affiliates",a:"Marketing",d:"Contact information related to your company’s affiliates.",per:"all",exp:"Affiliates"},

 {k:"payroll",n:"Payroll",a:"Accounting",d:"Detailed information for all employee wages.",per:"thisMonth",
  cols:[C("Employee"),C("Number"),C("Branch"),C("Date","date"),C("Description"),C("Invoice Subtotal Commission","money"),C("Hours","num"),C("Hourly Rate","money"),C("Hourly Earnings","money"),C("Tips","money"),C("Lump Sum Payments","money"),C("Crew Bonus","money"),C("Deductions","money"),C("Total","money")],
  cards:[["Matching Records","count"],["Hours","sum","Hours","num"],["Hourly Earnings","sum","Hourly Earnings","money"],["Commission","sum","Invoice Subtotal Commission","money"],["Total","sum","Total","money"]],sm:"Payroll",smd:"Date"},
 {k:"missing_dep",n:"Missing Deposits",a:"Accounting",d:"Booked opportunities that do not have a deposit.",per:"all",df:[["service","Move Date"],["booked","Booked Date"]],
  cols:[C("Quote #","txt",{link:1}),C("Status"),C("Customer"),C("Email"),C("Branch"),C("Date","date"),C("Type"),C("Sales Person"),C("Booked Date","date"),C("Estimated Amount","money")],
  cards:[["Booked Without Deposit","count"],["Estimated Amount","sum","Estimated Amount","money"]]},
 {k:"pay_ratio",n:"Payment Ratio",a:"Accounting",d:"Ratio of payments by payment type.",per:"yesterday",cols:[C("Payment Type"),C("# Payments","int"),C("Amount","money"),C("Ratio (%)","pct")]},
 {k:"storage_rev",n:"Accounting Storage Revenue",a:"Accounting",d:"Revenue breakdown for storage by invoice date or payment date.",per:"thisMonth",by:[["","Invoice Date"],["payment","Payment Date"]],nosort:true,go:["storage","Open Storage"],
  cols:[C("Category"),C("Amount","money")]},
 {k:"unapplied",n:"Unapplied Storage Payments",a:"Accounting",d:"Storage payments that are not fully applied.",per:"all",nodate:true,go:["storage","Open Storage"],
  cols:[C("Storage Account #","txt",{link:1}),C("Customer"),C("Status"),C("Payment Date","date"),C("Type"),C("Payment Amount","money"),C("Payment Unapplied","money")],
  cards:[["Payments With a Balance","count"],["Unapplied","sum","Payment Unapplied","money"]],sm:"Unapplied Storage Payments"},
 {k:"comm_sum",n:"Sales Commission Summary",a:"Accounting",d:"Summary of sales commission data by sales person.",per:"thisMonth",rate:true,
  cols:[C("Sales Person"),C("Total Estimated","money"),C("Invoiced (Before Taxes and Tip)","money"),C("Total Invoiced (Including Taxes and Tip)","money"),C("Commission Base","money"),C("Calculated Commissions","money"),C("Lump Sums","money"),C("Deductions","money"),C("Net Commissions","money")],sm:"Sales Commission Summary"},
 {k:"comm_det",n:"Sales Commission Details",a:"Accounting",d:"Detailed sales commission data by sales person.",per:"thisMonth",rate:true,
  cols:["Sales Person","Branch","Job Number","Service Type","Date","Drop Off Date","Customer","Referral","Total Estimated","Invoiced","Labor","Materials","Additional Services","Trip Fees","Truck Fees","Fuel Surcharges","Travel Time Fees","Prepaid Storage","Warehouse Handling","Discounts","Other Fees","Valuation","Tips","Taxes","Commissions","Lump Sum","Deductions","Net Commissions"]
   .map((l,i)=>C(l,i<8?(/Date/.test(l)?"date":"txt"):"money",l==="Job Number"?{link:1}:{})),sm:"Sales Commission Details",smd:"Date"},
 {k:"refunds",n:"Refunds",a:"Accounting",d:"Detailed information about all refunds issued.",per:"thisMonth",
  cols:[C("Quote/Account #","txt",{link:1}),C("Customer Name"),C("Branch"),C("Payment Type"),C("Payment","money"),C("Refund","money"),C("CC #"),C("Refund Date","date"),C("Refunded By"),C("Is Record Only Refund"),C("Refund Reason")],sm:"Refunds",smd:"Refund Date"},
 {k:"payroll_sum",n:"Payroll Summary",a:"Accounting",d:"Payroll information grouped by employee, branch, and role.",per:"lastWeek",
  cols:[C("Name"),C("Employee #"),C("Employment Type"),C("Branch"),C("Role"),C("Hourly Rate","money"),C("Hours","num"),C("Hourly Amount","money"),C("Tip Amount","money"),C("Commission Amount","money"),C("Crew Bonus Amount","money"),C("Other Amount","money"),C("Deduction Amount","money"),C("Total Amount","money")],
  cards:[["Total Hours","sum","Hours","num"],["Total Tips","sum","Tip Amount","money"],["Total Hourly Wages","sum","Hourly Amount","money"],["Total Crew Bonuses","sum","Crew Bonus Amount","money"],["Total Commissions","sum","Commission Amount","money"],["Total Other Wages","sum","Other Amount","money"],["Total Deductions","sum","Deduction Amount","money"],["Total Amount","sum","Total Amount","money"]],sm:"Payroll Summary"},
 {k:"payments",n:"Payments",a:"Accounting",d:"Detailed information about all payments received.",per:"today",
  cols:[C("Quote/Account #","txt",{link:1}),C("Customer Name"),C("Type"),C("Amount","money"),C("CC Fee","money"),C("Check / CC #"),C("CC Conf Code"),C("Terminal ID"),C("Merchant Ref"),C("Date","date"),C("Branch"),C("Custom Payment Description"),C("Payment Category")],
  cards:[["Payment Amount","sum","Amount","money"],["Refund Amount","sum","_refund","money"],["Net Payments","net","Amount","money","_refund"],["Credit Card Fees","sum","CC Fee","money"]],sm:"Payments",smd:"Date"},
 {k:"outstanding",n:"Outstanding Balances",a:"Accounting",d:"Shows which completed and closed opportunities still have an outstanding balance.",per:"thisMonth",
  cols:[C("Customer Name"),C("Quote #","txt",{link:1}),C("Service Date","date"),C("Invoice Sent At","date"),C("Opportunity Total","money"),C("Payments","money"),C("Balance","money")],
  cards:[["Opportunities","count"],["Total Balance","sum","Balance","money"]]},
 {k:"job_rev",n:"Accounting Job Revenue",a:"Accounting",d:"Revenue breakdown for jobs by move date or close date.",per:"thisMonth",df:[["service","Job Date"],["closed","Close Date"],["completed","Completed Date"]],nosort:true,
  cols:[C("Category"),C("Amount","money")]}
];
const BOOKED_COLS=[C("Quote #","txt",{link:1}),C("Status"),C("Customer Name"),C("Email"),C("Phone Number"),C("Branch Name"),C("Moving From"),C("Moving To"),C("Service Date","date"),C("Service Type"),C("Weight","int"),C("Volume","int"),C("Hourly Rate","money"),C("Estimated Amount","money"),C("Invoiced Amount","money"),C("Referral Source"),C("Estimator"),C("Sales Person"),C("Move Coordinator"),C("Booked Date","date")];
const BOOKED_CARDS=[["Weight","sumavg","Weight","lbs"],["Volume","sumavg","Volume","cuft"],["Estimated Amount","sumavg","Estimated Amount","money"],["Invoiced Amount","sumavg","Invoiced Amount","money"]];
R.forEach(r=>{if(r.cols==="BOOKED")r.cols=BOOKED_COLS;if(r.cards==="BOOKED")r.cards=BOOKED_CARDS});
const BYK=Object.fromEntries(R.map(r=>[r.k,r]));
const AREAS=["Sales","Operations","Marketing","Accounting"];

/* ---------- periods (same choices as Smart Moving's date button) ---------- */
const PERIODS=[["today","Today"],["yesterday","Yesterday"],["tomorrow","Tomorrow"],["thisWeek","This Week"],["lastWeek","Last Week"],["thisMonth","This Month"],["lastMonth","Last Month"],["nextMonth","Next Month"],["last30","Last 30 Days"],["last90","Last 90 Days"],["thisYear","This Year"],["lastYear","Last Year"],["all","All Time"],["custom","Custom range"]];
function range(per,c){
  const t=pd(BOOT&&BOOT.today?BOOT.today:iso(new Date())),Y=t.getFullYear(),M=t.getMonth(),D=t.getDate(),wd=t.getDay();
  const d=(y,m,x)=>iso(new Date(y,m,x));
  switch(per){
    case"today":return[iso(t),iso(t)];case"yesterday":return[d(Y,M,D-1),d(Y,M,D-1)];case"tomorrow":return[d(Y,M,D+1),d(Y,M,D+1)];
    case"thisWeek":return[d(Y,M,D-wd),d(Y,M,D-wd+6)];case"lastWeek":return[d(Y,M,D-wd-7),d(Y,M,D-wd-1)];
    case"thisMonth":return[d(Y,M,1),d(Y,M+1,0)];case"lastMonth":return[d(Y,M-1,1),d(Y,M,0)];case"nextMonth":return[d(Y,M+1,1),d(Y,M+2,0)];
    case"last30":return[d(Y,M,D-29),iso(t)];case"last90":return[d(Y,M,D-89),iso(t)];
    case"thisYear":return[d(Y,0,1),d(Y,11,31)];case"lastYear":return[d(Y-1,0,1),d(Y-1,11,31)];
    case"custom":return[c.from||iso(t),c.to||iso(t)];default:return["",""];
  }
}

/* ---------- remembered per viewer: favorites, recently viewed ---------- */
const LS=k=>{try{return JSON.parse(localStorage.getItem("ins_"+k)||"null")}catch(_){return null}};
const LSset=(k,v)=>{try{localStorage.setItem("ins_"+k,JSON.stringify(v))}catch(_){}};
const IS={tab:LS("tab")||"all",q:"",cur:null,state:{},data:null,meta:null,sort:null,off:0,fopen:false,saved:null,hide:{},mine:null};
const hidden=k=>IS.hide[k]||(IS.hide[k]=new Set());
const vis=(r,cols)=>cols.filter(c=>!hidden(r.k).has(c.l));
async function loadSaved(){if(IS.saved)return IS.saved;try{IS.saved=((await iapi("saved_get"))||{}).list||[]}catch(e){IS.saved=[]}return IS.saved}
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
.ins-tbl th.sorted:after{content:" ▾";font-size:10px}
.ins-tbl th.sorted.asc:after{content:" ▴"}
.ins-tbl td{white-space:nowrap;max-width:380px;overflow:hidden;text-overflow:ellipsis}
.ins-tbl td.wrap{white-space:normal;max-width:640px}
.ins-tbl tr.tot td{font-weight:700;border-top:2px solid var(--line)}
.ins-tbl tr.clk{cursor:pointer}
.ins-tbl tr.clk:hover td{background:var(--accent-soft)}
.ins-tbl a.ql{color:var(--link);font-weight:600}
.ins-filters{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin-bottom:12px}
.ins-filters label{display:flex;flex-direction:column;font-size:11.5px;color:var(--muted);font-weight:600;gap:3px}
.ins-foot{display:flex;justify-content:space-between;align-items:center;margin-top:8px;color:var(--muted);font-size:13px}
.ins-area{font-size:11.5px;font-weight:600;border-radius:10px;padding:2px 9px;background:var(--accent-soft);color:var(--link)}
`;
if(!document.getElementById("ins-css")){const st=document.createElement("style");st.id="ins-css";st.textContent=css;document.head.appendChild(st)}

/* ---------- list page ---------- */
function listView(){
  const f=favs(),rc=recent(),q=IS.q.trim().toLowerCase();
  let rows=R.slice();
  if(IS.tab==="fav")rows=f.map(k=>BYK[k]).filter(Boolean);
  if(IS.tab==="recent")rows=rows.filter(r=>rc[r.k]).sort((a,b)=>rc[b.k]-rc[a.k]);
  if(IS.tab==="mine"){
    if(!IS.saved){loadSaved().then(()=>{if(!IS.cur&&IS.tab==="mine")listView()});}
    const sv=(IS.saved||[]).filter(x=>BYK[x.k]&&(!q||(x.name+" "+BYK[x.k].n).toLowerCase().includes(q)));
    $("#view").innerHTML=ph("Reporting","Smart Insights",`<input type="search" placeholder="Search insight name or description" value="${esc(IS.q)}" data-chg="insq" data-enter="insq" style="width:300px" aria-label="Search reports">`)+
    subtabs("instab",IS.tab,[["fav","Favorites"],["mine","My Insights"],["recent","Recent"],["all","All Reports"]])+
    `<div class="tw ins-list"><table><thead><tr><th>Insight Name</th><th>Based On</th><th>Business Area</th><th>Saved By</th><th></th></tr></thead><tbody>`+
    (!IS.saved?`<tr><td colspan="5" class="mut">Loading…</td></tr>`:sv.length?sv.map(x=>`<tr><td><a class="nm" data-act="insmine" data-id="${esc(x.id)}">${esc(x.name)}</a></td><td>${esc(BYK[x.k].n)}</td><td><span class="ins-area">${BYK[x.k].a}</span></td><td class="mut sml">${esc(x.by||"")} ${x.at?fd(x.at):""}</td><td class="r"><button class="btn sm" data-act="insminerm" data-id="${esc(x.id)}">Remove</button></td></tr>`).join("")
      :`<tr><td colspan="5" class="mut">No saved insights yet. Open any report, set the dates, filters, sorting and columns the way you want, then click Filters → Save as My Insight.</td></tr>`)+`</tbody></table></div>`;
    return;
  }
  if(q)rows=rows.filter(r=>(r.n+" "+r.d+" "+r.a).toLowerCase().includes(q));
  if(IS.tab==="all")rows.sort((a,b)=>AREAS.indexOf(a.a)-AREAS.indexOf(b.a));
  const ago=t=>{if(!t)return"";const s=(Date.now()-t)/1000;return s<90?"just now":s<3600?Math.round(s/60)+" minutes ago":s<86400?Math.round(s/3600)+" hours ago":Math.round(s/86400)+" days ago"};
  $("#view").innerHTML=ph("Reporting","Smart Insights",`<input type="search" placeholder="Search insight name or description" value="${esc(IS.q)}" data-chg="insq" data-enter="insq" style="width:300px" aria-label="Search reports">`)+
  subtabs("instab",IS.tab,[["fav","Favorites"],["mine","My Insights"],["recent","Recent"],["all","All Reports"]])+
  `<div class="tw ins-list"><table><thead><tr><th style="width:34px"></th><th>Insight Name</th><th>Business Area</th><th>Description</th><th>Last Viewed</th></tr></thead><tbody>`+
  (rows.length?rows.map(r=>`<tr><td><button class="ins-star ${f.includes(r.k)?"on":""}" data-act="insfav" data-k="${r.k}" title="Favorite" aria-label="Favorite">${f.includes(r.k)?"★":"☆"}</button></td>
     <td><a class="nm" data-act="insopen" data-k="${r.k}">${esc(r.n)}</a></td><td><span class="ins-area">${r.a}</span></td><td class="mut">${esc(r.d)}</td><td class="mut sml">${ago(rc[r.k])}</td></tr>`).join("")
   :`<tr><td colspan="5" class="mut">${IS.tab==="fav"?"No favorites yet. Click the star next to a report in All Reports.":"Nothing here yet."}</td></tr>`)+
  `</tbody></table></div><p class="mut sml" style="margin-top:8px">${R.length} reports. Numbers come from your CRM plus the history copied from Smart Moving, and keep updating as you work in the CRM.</p>`;
}

/* ---------- report page ---------- */
function stFor(r){
  if(!IS.state[r.k]){const s=LS("st_"+r.k)||{};IS.state[r.k]={per:s.per||r.per||"thisMonth",from:s.from||"",to:s.to||"",df:s.df||(r.df?r.df[0][0]:""),by:s.by||(r.by?r.by[0][0]:""),rep:"",source:"",person:s.person||"",rate:s.rate||"4",sm:false}}
  return IS.state[r.k];
}
function saveSt(r){const s=IS.state[r.k];LSset("st_"+r.k,{per:s.per,from:s.from,to:s.to,df:s.df,by:s.by,person:s.person,rate:s.rate})}
async function load(r){
  const s=stFor(r);let [from,to]=range(s.per,s);if(r.nodate){from="";to=""}
  const p={report:r.k,from,to,df:s.df,by:s.by,rep:s.rep,source:s.source,person:s.person,rate:s.rate};
  if(r.exp||s.sm){
    const name=r.exp||r.sm, dkey=r.expd||r.smd||"";
    const d=await iapi("export",{slug:name,dkey,from:dkey?from:"",to:dkey?to:""});
    const rows=(d&&d.rows)||[];
    let cols=(d&&d.columns)||[]; if(!cols.length&&rows.length)cols=Object.keys(rows[0]);
    return {rows,cols:cols.map(l=>C(l,guessType(l,rows))),export:true,has:!!(d&&d.columns)||rows.length>0};
  }
  const d=await iapi("run",p);
  const rows=(d&&d.rows)||[];
  if(r.k==="mkt_roi")addSpend(rows,from,to);
  if(r.prep)rows.forEach(r.prep);
  return {rows,cols:r.cols};
}
function guessType(l,rows){
  const v=rows.slice(0,30).map(x=>x[l]).filter(x=>x!=null&&x!=="");
  if(/date|time stamp|^date$|received|created|due/i.test(l)&&v.every(x=>!isNaN(Date.parse(x))||/^\d{5}(\.\d+)?$/.test(x)))return"txt";
  if(/amount|total|revenue|expense|profit|payment|balance|refund|fee|cost|commission|wage|tips?$|\$/i.test(l)&&v.every(x=>!isNaN(parseFloat(String(x).replace(/[$,]/g,"")))))return"money";
  return"txt";
}
function addSpend(rows,from,to){
  const days=from&&to?Math.max(1,(pd(to)-pd(from))/864e5+1):30.4, src=(SET&&SET.sources)||{};
  rows.forEach(x=>{const sp=num((src[x.Source]||{}).spend)*days/30.4;x["Marketing Spent"]=r2(sp);
    x["Cost Per Lead"]=x["Potential Opportunities"]?r2(sp/x["Potential Opportunities"]):0;
    x["% Spent"]=x["Actual Revenue"]?r2(sp/x["Actual Revenue"]*100):null;
    /* Daniel's rule: every ROI column is followed by Marketing Spend % (spend ÷ revenue) */
    x["ROI"]=sp?r2((num(x["Actual Revenue"])-sp)/sp*100):null;
    x["Marketing Spend %"]=x["% Spent"];
    x["Average Move"]=x.Completed?r2(x["Actual Revenue"]/x.Completed):0;
    x["Acquisition Cost"]=x.Completed?r2(sp/x.Completed):0});
}
const val=(x,k)=>{const v=x[k];if(v==null||v==="")return null;if(typeof v==="number")return v;const n=parseFloat(String(v).replace(/[$,%]/g,""));return isFinite(n)?n:null};
function cardsHtml(r,rows){
  if(!r.cards||IS.data.export)return"";
  const sum=k=>rows.reduce((a,x)=>a+(val(x,k)||0),0), cnt=k=>rows.filter(x=>val(x,k)!=null).length;
  const show=(v,t)=>t==="lbs"?fnum(v,1)+" lbs":t==="cuft"?fnum(v,1)+" cuft":(FMT[t]||FMT.txt)(v);
  return `<div class="ins-cards">`+r.cards.map(([label,how,k,t,k2])=>{
    let main="",sub="";
    if(how==="count")main=fnum(rows.length);
    else if(how==="sum"){const v=sum(k);main=show(v,t);if(k2){const b=sum(k2);sub=b?`<small>${Math.round(v/b*100)}%</small>`:"<small>--</small>"}}
    else if(how==="avg"){const n=cnt(k);main=n?show(sum(k)/n,t):"--"}
    else if(how==="sumavg"){const n=cnt(k);main=n?show(sum(k),t):"--";sub="";if(n)return `<div class="ins-card"><div class="l">${esc(label)}</div><b>${main}</b><div class="s">Avg ${show(sum(k)/n,t)}</div></div>`}
    else if(how==="sumavgof"){const n=sum(k2);main=show(sum(k),t);return `<div class="ins-card"><div class="l">${esc(label)}</div><b>${main}</b><div class="s">Avg ${n?show(sum(k)/n,t):"--"}</div></div>`}
    else if(how==="ratio"){const b=sum(k2);main=b?show(sum(k)/b,t):"--"}
    else if(how==="pctratio"){const b=sum(k2);main=b?Math.round(sum(k)/b*100)+"%":"--"}
    else if(how==="roi"){const sp=sum(k2);main=sp?Math.round((sum(k)-sp)/sp*100)+"%":"--"}
    else if(how==="net"){main=show(sum(k)-sum(k2),t)}
    return `<div class="ins-card"><div class="l">${esc(label)}</div><b>${main}${sub}</b></div>`}).join("")+`</div>`;
}
function cell(c,x,r){
  const v=x[c.l];
  if(c.of&&v!=null){const b=val(x,c.of);return `${fnum(v)} <span class="mut">(${b?Math.round(v/b*100):0}%)</span>`}
  let h=(FMT[c.t]||FMT.txt)(v);
  if(c.link&&v!=null&&v!==""){
    if(x._sid)h=`<a class="ql" data-act="insstor" data-id="${esc(x._sid)}">${h}</a>`;
    else if(x._cid)h=`<a class="ql" data-act="insclaim" data-id="${esc(x._cid)}">${h}</a>`;
    else if(x._id)h=`<a class="ql" data-act="insopp" data-id="${esc(x._id)}">${h}</a>`;
  }
  return h;
}
function sorted(rows,cols){
  const s=IS.sort; if(!s)return rows;
  const c=cols.find(c=>c.l===s.k); if(!c)return rows;
  const numt=["money","int","num","pct","mins","hrs"].includes(c.t);
  const out=rows.slice().sort((a,b)=>{let x=a[s.k],y=b[s.k];
    if(numt){x=val(a,s.k);y=val(b,s.k);x=x==null?-Infinity:x;y=y==null?-Infinity:y;return x-y}
    return String(x??"").localeCompare(String(y??""),undefined,{numeric:true})});
  return s.asc?out:out.reverse();
}
const PAGE=100;
function reportView(r){
  const s=stFor(r),d=IS.data,rows=d?sorted(d.rows,d.cols):[],allCols=d?d.cols:r.cols||[],cols=vis(r,allCols);
  const [from,to]=range(s.per,s);
  const dfSel=r.df?`<select data-chg="insf" data-f="df" aria-label="Date type">${r.df.map(o=>`<option value="${o[0]}" ${o[0]===s.df?"selected":""}>${o[1]}</option>`).join("")}</select>`:"";
  const bySel=r.by?`<select data-chg="insf" data-f="by" aria-label="Group">${r.by.map(o=>`<option value="${o[0]}" ${o[0]===s.by?"selected":""}>${o[1]}</option>`).join("")}</select>`:"";
  const perSel=`<select data-chg="insf" data-f="per" aria-label="Date range">${PERIODS.map(o=>`<option value="${o[0]}" ${o[0]===s.per?"selected":""}>${o[1]}</option>`).join("")}</select>`+
    (s.per==="custom"?`<input type="date" data-chg="insf" data-f="from" value="${esc(s.from||from)}" aria-label="From"><span class="mut">to</span><input type="date" data-chg="insf" data-f="to" value="${esc(s.to||to)}" aria-label="To">`:"");
  const meta=IS.meta||{}, reps=meta.reps||[], srcs=meta.sources||[];
  const smName=r.exp||r.sm, smSlug=smName?smName.toLowerCase().replace(/[^a-z0-9]/g,""):"", hasSm=smSlug&&meta.exports&&meta.exports[smSlug];
  const filt=IS.fopen?`<div class="ins-filters">
     ${r.exp?"":`<label>Sales Person<select data-chg="insf" data-f="rep"><option value="">All Sales People</option>${reps.map(x=>`<option ${x===s.rep?"selected":""}>${esc(x)}</option>`).join("")}</select></label>
     <label>Referral Source<select data-chg="insf" data-f="source"><option value="">All Sources</option>${srcs.map(x=>`<option ${x===s.source?"selected":""}>${esc(x)}</option>`).join("")}</select></label>`}
     ${r.person?`<label>Sales Person<select data-chg="insf" data-f="person"><option value="">Everyone</option>${reps.map(x=>`<option ${x===s.person?"selected":""}>${esc(x)}</option>`).join("")}</select></label>`:""}
     ${r.rate?`<label>Commission % of estimate<input type="number" step="0.1" value="${esc(s.rate)}" data-chg="insf" data-f="rate" style="width:90px"></label>`:""}
     ${r.sm&&!r.exp?`<label>Data<select data-chg="insf" data-f="sm"><option value="">CRM (live)</option><option value="1" ${s.sm?"selected":""}>Smart Moving copy${hasSm?"":" (not copied yet)"}</option></select></label>`:""}
     <span class="mut sml">Branch: San Diego</span>
     <div style="flex-basis:100%"><div class="mut sml" style="font-weight:600;margin-bottom:4px">Columns</div><div style="display:flex;flex-wrap:wrap;gap:4px 14px">${allCols.map(c=>`<label style="flex-direction:row;align-items:center;gap:5px;font-weight:400;color:inherit"><input type="checkbox" style="width:auto" data-chg="inscol" data-c="${esc(c.l)}" ${hidden(r.k).has(c.l)?"":"checked"}>${esc(c.l)}</label>`).join("")}</div></div>
     <div style="flex-basis:100%;display:flex;gap:8px;align-items:center"><input id="ins_savename" placeholder="Name this view, e.g. Eugene – booked this month" style="max-width:360px" value="${esc(IS.mine&&IS.mine.k===r.k?IS.mine.name:"")}"><button class="btn primary" data-act="inssave">Save as My Insight</button></div></div>`:"";
  const total=rows.length, page=rows.slice(IS.off,IS.off+PAGE);
  let body;
  if(!d) body=`<p class="mut">Loading…</p>`;
  else if(d.export&&!d.has) body=`<div class="banner">Smart Moving has no records for this report (checked Dec 8, 2026). New records will show here once they exist.</div>`;
  else body=cardsHtml(r,d.rows)+`<div class="tw"><table class="ins-tbl"><thead><tr>${cols.map(c=>`<th class="${IS.sort&&IS.sort.k===c.l?"sorted"+(IS.sort.asc?" asc":""):""} ${["money","int","num","pct","mins","hrs"].includes(c.t)?"r":""}" data-act="inssort" data-k="${esc(c.l)}">${esc(c.l)}</th>`).join("")}</tr></thead><tbody>`+
    (page.length?page.map(x=>`<tr class="${x._b?"tot":""} ${x._id&&!cols.some(c=>c.link)?"clk":""}" ${x._id&&!cols.some(c=>c.link)?`data-act="insopp" data-id="${esc(x._id)}"`:""}>${cols.map(c=>`<td class="${["money","int","num","pct","mins","hrs"].includes(c.t)?"r":""} ${c.l==="Details"?"wrap":""}" title="${esc(x[c.l]??"")}">${cell(c,x,r)}</td>`).join("")}</tr>`).join("")
     :`<tr><td colspan="${cols.length}" class="mut">${esc(r.empty||"No data matches your current filters. Please adjust and try again.")}</td></tr>`)+
    `</tbody></table></div><div class="ins-foot"><span>${total.toLocaleString()} ${total===1?"Result":"Results"}${d.export?" · copied from Smart Moving":""}</span>`+
    (total>PAGE?`<span><button class="btn sm" data-act="inspg" data-d="-1" ${IS.off?"":"disabled"}>‹ Prev</button> ${IS.off+1}–${Math.min(IS.off+PAGE,total)} <button class="btn sm" data-act="inspg" data-d="1" ${IS.off+PAGE<total?"":"disabled"}>Next ›</button></span>`:"")+`</div>`;
  $("#view").innerHTML=`<div class="ins-head"><button class="ins-back" data-act="insback" aria-label="Back to reports">‹</button><div><div class="kick">${esc(r.a)}</div><h1>${esc(r.n)}</h1></div>
    <button class="ins-star ${favs().includes(r.k)?"on":""}" data-act="insfav" data-k="${r.k}" aria-label="Favorite">${favs().includes(r.k)?"★":"☆"}</button><span class="sp"></span>
    ${r.go?`<button class="btn" data-act="insgo" data-h="${r.go[0]}">${esc(r.go[1])}</button>`:""}${bySel}${dfSel}${r.nodate?"":perSel}<button class="btn" data-act="insfilt">Filters${s.rep||s.source||s.person||s.sm?" (on)":""}</button><button class="btn" data-act="insprint">Print</button><button class="btn" data-act="inscsv" title="Export to a spreadsheet file">Export</button></div>
    <p class="mut sml" style="margin:-8px 0 12px">${esc(r.d)}${from?` · ${fd(from)} – ${fd(to)}`:" · All time"}</p>`+filt+body;
}
async function openReport(k){
  const r=BYK[k]; if(!r)return;
  IS.cur=k; IS.data=null; IS.sort=null; IS.off=0;
  const rc=recent(); rc[k]=Date.now(); LSset("recent",rc);
  if((location.hash||"").slice(1)!=="insights")location.hash="insights"; else await refresh();
}
async function refresh(){
  const r=BYK[IS.cur]; IS.data=null; IS.off=0; render();
  try{ if(!IS.meta)IS.meta=await iapi("meta"); IS.data=await load(r) }catch(e){ IS.data={rows:[],cols:r.cols||[]}; fail(e) }
  if(IS.cur===r.k&&(location.hash||"").slice(1)==="insights")reportView(r);
}
function render(){ if(IS.cur&&BYK[IS.cur])reportView(BYK[IS.cur]); else listView(); }

VIEWS.insights=async()=>{
  try{ if(typeof reboot==="function")await reboot() }catch(_){}
  if(IS.cur&&BYK[IS.cur]){ if(!IS.data){ render(); await refresh(); } else render(); }
  else listView();
};

/* ---------- actions ---------- */
ACT.instab=el=>{IS.tab=el.dataset.t;LSset("tab",IS.tab);listView()};
ACT.insq=el=>{IS.q=el.value;listView()};
CHG.insq=el=>{IS.q=el.value;listView()};
ACT.insopen=el=>{openReport(el.dataset.k)};
ACT.insback=()=>{IS.cur=null;IS.data=null;listView()};
ACT.insfav=el=>{const k=el.dataset.k;let f=favs();f=f.includes(k)?f.filter(x=>x!==k):f.concat(k);LSset("favs",f);render()};
ACT.insfilt=()=>{IS.fopen=!IS.fopen;render()};
ACT.inssort=el=>{const k=el.dataset.k;IS.sort=IS.sort&&IS.sort.k===k?{k,asc:!IS.sort.asc}:{k,asc:false};IS.off=0;render()};
ACT.inspg=el=>{IS.off=Math.max(0,IS.off+Number(el.dataset.d)*PAGE);render();window.scrollTo(0,0)};
ACT.insopp=el=>{const id=el.dataset.id;if(id&&typeof openOpp==="function")openOpp(id)};
ACT.insstor=el=>{const id=el.dataset.id;if(typeof window.openStorageAccount==="function")window.openStorageAccount(id);else location.hash="storage"};
ACT.insclaim=el=>{const id=el.dataset.id;if(typeof ACT.svclaim==="function"){try{ACT.svclaim({dataset:{id}})}catch(e){location.hash="service"}}else location.hash="service"};
ACT.insgo=el=>{location.hash=el.dataset.h};
CHG.inscol=el=>{const r=BYK[IS.cur];if(!r)return;const h=hidden(r.k);if(el.checked)h.delete(el.dataset.c);else h.add(el.dataset.c);render()};
ACT.inssave=async()=>{const r=BYK[IS.cur];if(!r)return;const name=($("#ins_savename").value||"").trim();if(!name){toast("Type a name first");return}
  const s=stFor(r),list=(await loadSaved()).slice();const ex=list.findIndex(x=>x.name.toLowerCase()===name.toLowerCase());
  const item={id:ex>=0?list[ex].id:"m"+Date.now().toString(36),name,k:r.k,st:{per:s.per,from:s.from,to:s.to,df:s.df,by:s.by,rep:s.rep,source:s.source,person:s.person,rate:s.rate,sm:!!s.sm},hide:[...hidden(r.k)],sort:IS.sort,by:(typeof BOOT!=="undefined"&&BOOT&&BOOT.me&&BOOT.me.name)||"",at:iso(new Date())};
  if(ex>=0)list[ex]=item;else list.push(item);
  try{IS.saved=((await iapi("saved_set",{list}))||{}).list||list;IS.mine=item;toast("Saved to My Insights")}catch(e){fail(e)}};
ACT.insmine=async el=>{const x=(IS.saved||[]).find(y=>y.id===el.dataset.id);if(!x||!BYK[x.k])return;const r=BYK[x.k];
  IS.state[r.k]={...stFor(r),...x.st};IS.hide[r.k]=new Set(x.hide||[]);IS.mine=x;await openReport(r.k);IS.sort=x.sort||null;render()};
ACT.insminerm=async el=>{const list=(IS.saved||[]).filter(y=>y.id!==el.dataset.id);try{IS.saved=((await iapi("saved_set",{list}))||{}).list||list;listView()}catch(e){fail(e)}};
ACT.insprint=()=>{const r=BYK[IS.cur],d=IS.data;if(!r||!d)return;const cols=vis(r,d.cols),rows=sorted(d.rows,d.cols),s=stFor(r),[from,to]=range(s.per,s);
  const w=window.open("","_blank");if(!w){toast("Allow pop-ups to print");return}
  w.document.write(`<html><head><title>${esc(r.n)}</title><style>body{font:12px Arial;margin:18px}h1{font-size:18px;margin:0 0 4px}table{border-collapse:collapse;width:100%;margin-top:10px}th,td{border:1px solid #ccc;padding:4px 6px;text-align:left;font-size:11px}th{background:#eee}</style></head><body><h1>${esc(r.n)}</h1><div>Elite Furniture Moving · ${from?fd(from)+" – "+fd(to):"All time"} · ${rows.length} results</div><table><thead><tr>${cols.map(c=>"<th>"+esc(c.l)+"</th>").join("")}</tr></thead><tbody>${rows.map(x=>"<tr>"+cols.map(c=>"<td>"+(FMT[c.t]||FMT.txt)(x[c.l])+"</td>").join("")+"</tr>").join("")}</tbody></table></body></html>`);
  w.document.close();w.focus();setTimeout(()=>w.print(),300)};
CHG.insf=el=>{const r=BYK[IS.cur];if(!r)return;const s=stFor(r),f=el.dataset.f;
  if(f==="sm")s.sm=!!el.value; else s[f]=el.value;
  if(f==="per"&&el.value==="custom"){const[a,b]=range("thisMonth",s);s.from=s.from||a;s.to=s.to||b}
  saveSt(r); refresh()};
ACT.inscsv=()=>{const r=BYK[IS.cur],d=IS.data;if(!r||!d||!d.rows.length){toast("Nothing to export");return}
  const cols=vis(r,d.cols),q=v=>{const s=v==null?"":String(v);return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  const lines=[cols.map(c=>q(c.l)).join(",")].concat(sorted(d.rows,cols).map(x=>cols.map(c=>q(x[c.l])).join(",")));
  const blob=new Blob(["﻿"+lines.join("\r\n")],{type:"text/csv"});const a=document.createElement("a");
  const s=stFor(r),[from,to]=range(s.per,s);a.href=URL.createObjectURL(blob);a.download=(r.n.replace(/[^A-Za-z0-9 ]/g,"")+(from?" "+from+" to "+to:" all time")+".csv");
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)};

/* a link from anywhere in the CRM can open a report: #insights then ST.ins.cur */
window.openInsight=k=>openReport(k);
if((location.hash||"").slice(1)==="insights"&&typeof route==="function")route();
})();
