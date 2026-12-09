drop view if exists public.ins_act;
create or replace view public.ins_act_sm_src as
with u as (
  select distinct on (id) id, name from (
    select raw->>'sentById' id, raw->>'sentByDisplayName' name from public.cust_sm_activity where kind='email' and raw ? 'sentByDisplayName' and raw->>'sentByDisplayName' is not null
    union all
    select raw->>'createdById', raw->>'createdByDisplayName' from public.cust_sm_activity where kind in ('call','note') and raw->>'createdByDisplayName' is not null) z
  where id is not null order by id)
select a.quote_number q, a.at, a.kind,
  nullif(replace(trim(coalesce(
    a.raw->>'createdByDisplayName', a.raw->>'sentByDisplayName', u.name,
    case when a.kind='text' and coalesce(a.raw->>'head','') ilike 'Incoming%' then substring(a.raw->>'sub' from 'sent SMS to (.*?) \(') end,
    regexp_replace(coalesce(nullif(a.author,''), a.raw->>'sub', ''), ' (made a phone call|received a phone call|received a call|made a call|sent SMS|sent an? |sent email|replied|left a voicemail).*$', ''),
    substring(a.raw->>'head' from '^(.*?) \d{2}/\d{2}/\d{4}'))),'You','Daniel Tsepelev'),'') person,
  case
    when a.raw ? 'callType' then case when a.raw->>'callType' ilike 'in%' then 'in' else 'out' end
    when a.raw ? 'isOutbound' then case when (a.raw->>'isOutbound')::boolean then 'out' else 'in' end
    when coalesce(a.raw->>'head','') ilike 'Incoming%' or coalesce(a.raw->>'sub','') ilike '%received a phone call%' or a.direction ilike 'in%' then 'in'
    when a.kind in ('call','text','email') then 'out' end dir,
  coalesce(a.raw->'ringCentralCallMetadata' is not null and a.raw->'ringCentralCallMetadata'<>'null'::jsonb, false) or coalesce(a.raw->>'sub','') ilike '%via RingCentral%' rc,
  coalesce(a.raw->>'outcome', replace(substring(a.raw->>'body' from 'Call Outcome: ([A-Za-z ]+)'),' ','')) outcome,
  coalesce((a.raw->>'isSystemEmail')::boolean, false) or coalesce(a.raw->>'sub','') ilike 'Tracked System Email%' sys,
  trim(coalesce(nullif(a.raw->>'sub',''), case a.kind when 'call' then coalesce(a.raw->>'callType','')||' call '||coalesce(a.raw->>'customerName','')||' · '||coalesce(a.raw->>'outcome','')
     when 'text' then 'SMS '||case when (a.raw->>'isOutbound')::boolean then 'to ' else 'from ' end||coalesce(a.raw->>'toName',a.raw->>'fromName','')
     when 'email' then 'Email '||coalesce(a.raw->>'subject','')||' to '||coalesce(a.raw->>'toName','') else '' end, a.subject, '')
   || case when coalesce(a.body,a.raw->>'message',a.raw->>'description',a.raw->>'body','')<>'' then ' — '||left(coalesce(a.body,a.raw->>'message',a.raw->>'description',a.raw->>'body'),300) else '' end) details
from public.cust_sm_activity a left join u on u.id = a.raw->>'sentById'
;
create table if not exists public.ins_act_sm as select * from public.ins_act_sm_src limit 0;
alter table public.ins_act_sm enable row level security;
create index if not exists ins_act_sm_at on public.ins_act_sm(at);
create index if not exists ins_act_sm_q on public.ins_act_sm(q);
create table if not exists public.ins_status_sm as select * from public.ins_status_ev limit 0;
alter table public.ins_status_sm enable row level security;
create index if not exists ins_status_sm_q on public.ins_status_sm(q);
create index if not exists ins_status_sm_at on public.ins_status_sm(at);
create or replace view public.ins_act as
select * from public.ins_act_sm
union all
select o.quote_number, c.created_at, c.kind, c.created_by,
  case when c.kind in ('call','text','email') then case when c.body ilike 'incoming%' or c.body ilike 'inbound%' then 'in' else 'out' end end,
  false, null, false, coalesce(c.task_type||': ','')||left(coalesce(c.body,''),300)
from public.crm_activities c join public.crm_opportunities o on o.id=c.opp_id where coalesce(c.deleted,false)=false;
;
revoke all on public.ins_act, public.ins_act_sm_src from anon, authenticated;

create table if not exists public.ins_q (
  q int primary key, lost_reason text, lost_at timestamptz, bad_reason text, bad_at timestamptz, cancel_reason text, cancel_at timestamptz,
  booked_ev timestamptz, completed_ev timestamptz, closed_ev timestamptz, first_sent timestamptz, first_out timestamptz, last_comm timestamptz,
  jobs int, job_numbers text, estimator text, coordinator text, branch text, est_cost numeric, act_cost numeric, est_hours numeric, act_hours numeric,
  a_labor numeric, a_mat numeric, a_svc numeric, a_val numeric, a_tips numeric, a_tax numeric, a_disc numeric, a_trip numeric, a_truck numeric,
  a_fuel numeric, a_travel numeric, a_other numeric, a_store numeric, a_wh numeric, a_ccfee numeric, wages numeric, rate numeric,
  weight numeric, volume numeric, rt_miles numeric, crew text, trucks text, completed_at date, closed_at date, booked_at date, tbd boolean);
alter table public.ins_q enable row level security;

create or replace function public.ins_refresh() returns int language plpgsql security definer set search_path=public as $$
declare n int;
begin
  truncate public.ins_act_sm; insert into public.ins_act_sm select * from public.ins_act_sm_src;
  truncate public.ins_status_sm; insert into public.ins_status_sm select * from public.ins_status_ev;
  truncate public.ins_jobs;
  insert into public.ins_jobs select * from public.ins_jobs_src;
  truncate public.ins_q;
  insert into public.ins_q
  with ev as (
    select q,
      (array_agg(reason order by at desc) filter (where to_status='lost'))[1] lost_reason, max(at) filter (where to_status='lost') lost_at,
      (array_agg(reason order by at desc) filter (where to_status='bad lead'))[1] bad_reason, max(at) filter (where to_status='bad lead') bad_at,
      (array_agg(reason order by at desc) filter (where to_status='cancelled'))[1] cancel_reason, max(at) filter (where to_status='cancelled') cancel_at,
      min(at) filter (where to_status='booked') booked_ev, max(at) filter (where to_status='completed') completed_ev, max(at) filter (where to_status='closed') closed_ev
    from public.ins_status_sm group by q),
  ac as (
    select quote_number q,
      min(at) filter (where kind='email' and (body ilike '%Moving Estimate%' or (raw->>'sub') ilike '%estimate%' or subject ilike '%estimate%')) first_sent,
      min(at) filter (where kind in ('call','text','email') and coalesce(raw->>'sub','') not ilike 'Tracked System Email%'
                        and coalesce(raw->>'sub','') not ilike '%received%' and coalesce(raw->>'head','') not ilike 'Incoming%' and coalesce(direction,'') not ilike 'in%') first_out,
      max(at) filter (where kind in ('call','text','email')) last_comm
    from public.cust_sm_activity where quote_number is not null group by quote_number),
  jb as (
    select quote_number q, count(*) jobs, string_agg(job_number,', ' order by job_number) job_numbers,
      max(estimator_name) estimator, max(move_coordinator_name) coordinator, max(branch_name) branch,
      sum(total_estimated_cost) est_cost, sum(total_actual_cost) act_cost, sum(total_estimated_time_hours) est_hours, sum(actual_time_hours) act_hours,
      sum(coalesce(actual_labor_cost,0)) a_labor, sum(coalesce(actual_materials_cost,0)) a_mat, sum(coalesce(actual_additional_services_cost,0)) a_svc,
      sum(coalesce(actual_valuation_cost,0)) a_val, sum(coalesce(tip_amount,0)) a_tips, sum(coalesce(actual_tax_amount,0)) a_tax, sum(coalesce(actual_discount,0)) a_disc,
      sum(coalesce(actual_trip_fees_cost,0)) a_trip, sum(coalesce(truck_fees_actual_cost,0)) a_truck, sum(coalesce(actual_fuel_surcharges_cost,0)) a_fuel,
      sum(coalesce(travel_time_fees_actual_cost,0)) a_travel, sum(coalesce(actual_other_fees_cost,0)) a_other, sum(coalesce(actual_prepaid_storage_cost,0)) a_store,
      sum(coalesce(actual_warehouse_handling_cost,0)) a_wh, sum(coalesce(credit_card_fees_actual_cost,0)) a_ccfee, sum(coalesce(wages,0)) wages,
      max(coalesce(hourly_rate_billed,hourly_rate_quoted)) rate, max(weight) weight, max(volume) volume, max(round_trip_mileage) rt_miles,
      string_agg(distinct nullif(crew_member_names,''),', ') crew, string_agg(distinct nullif(truck_names,''),', ') trucks,
      max(completed_at_utc) completed_at, max(closed_at_utc) closed_at, max(booked_at_utc) booked_at,
      bool_or(lower(coalesce(move_date_is_tbd,'')) in ('true','yes','1')) tbd
    from public.ins_jobs where quote_number is not null group by quote_number),
  qs as (select q from ev union select q from ac union select q from jb)
  select qs.q, ev.lost_reason, ev.lost_at, ev.bad_reason, ev.bad_at, ev.cancel_reason, ev.cancel_at, ev.booked_ev, ev.completed_ev, ev.closed_ev,
    ac.first_sent, ac.first_out, ac.last_comm,
    jb.jobs, jb.job_numbers, jb.estimator, jb.coordinator, jb.branch, jb.est_cost, jb.act_cost, jb.est_hours, jb.act_hours,
    jb.a_labor, jb.a_mat, jb.a_svc, jb.a_val, jb.a_tips, jb.a_tax, jb.a_disc, jb.a_trip, jb.a_truck, jb.a_fuel, jb.a_travel, jb.a_other, jb.a_store, jb.a_wh, jb.a_ccfee,
    jb.wages, jb.rate, jb.weight, jb.volume, jb.rt_miles, jb.crew, jb.trucks, jb.completed_at, jb.closed_at, jb.booked_at, jb.tbd
  from qs left join ev on ev.q=qs.q left join ac on ac.q=qs.q left join jb on jb.q=qs.q
  where qs.q is not null;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.ins_refresh() from public, anon, authenticated;

drop view if exists public.ins_opp cascade;
create view public.ins_opp as
select o.id, o.quote_number q, o.status, public.ins_status_label(o.status) status_label, o.lead_status,
  coalesce(nullif(o.source,''),'(none)') source, coalesce(nullif(trim(o.sales_rep),''),'(unassigned)') rep,
  o.customer_name customer, o.phone, o.email,
  (o.created_at at time zone 'America/Los_Angeles') received_at, (o.created_at at time zone 'America/Los_Angeles')::date received,
  o.service_date, coalesce(o.booked_at, x.booked_at, (x.booked_ev at time zone 'America/Los_Angeles')::date) booked,
  coalesce(o.service_type,'Moving') service_type, coalesce(o.move_type,'Local') opp_type,
  coalesce(s.data#>>'{branch,name}', x.branch, 'San Diego') branch,
  coalesce(s.data#>>'{estimator,name}', x.estimator) estimator, coalesce(s.data#>>'{moveCoordinator,name}', x.coordinator) coordinator,
  coalesce(o.volume, x.volume) volume, coalesce((s.data->>'weight')::numeric, x.weight, o.volume*7) weight,
  coalesce(o.est_total, x.est_cost) est_total,
  case when o.status in ('completed','closed') then coalesce(o.actual_total, x.act_cost, o.est_total) else coalesce(o.actual_total, x.act_cost) end invoiced,
  coalesce(o.payments_total,0) paid,
  coalesce(o.origin_address, concat_ws(', ',o.origin_city,o.origin_zip)) origin, o.origin_zip,
  coalesce(o.dest_address, concat_ws(', ',o.dest_city,o.dest_zip)) dest, o.dest_zip,
  x.rate hourly_rate, coalesce(o.est_hours, x.est_hours) est_hours, x.act_hours,
  coalesce(least(o.sent_at, x.first_sent), o.sent_at, x.first_sent) sent_at, o.signed_at, o.follow_up_at,
  x.lost_reason, (x.lost_at at time zone 'America/Los_Angeles')::date lost_date,
  x.bad_reason, (x.bad_at at time zone 'America/Los_Angeles')::date bad_date,
  coalesce(x.cancel_reason, s.data->>'cancellationReason') cancel_reason, (x.cancel_at at time zone 'America/Los_Angeles')::date cancel_date,
  coalesce(x.completed_at,(x.completed_ev at time zone 'America/Los_Angeles')::date) completed_date,
  coalesce(x.closed_at,(x.closed_ev at time zone 'America/Los_Angeles')::date) closed_date,
  x.jobs, x.job_numbers, coalesce(nullif(o.crew_names,''),x.crew) crew, coalesce(nullif(o.truck_names,''),x.trucks) trucks, x.wages, coalesce(o.rt_miles,x.rt_miles) rt_miles, coalesce(x.tbd,false) tbd,
  x.a_labor, x.a_mat, x.a_svc, x.a_val, x.a_tips, x.a_tax, x.a_disc, x.a_trip, x.a_truck, x.a_fuel, x.a_travel, x.a_other, x.a_store, x.a_wh, x.a_ccfee,
  s.data->'payments' sm_payments, s.data->'utmFields' utm, s.data->'surveys' surveys,
  round(extract(epoch from (x.first_out - o.created_at))/60) first_contact_mins,
  (x.last_comm at time zone 'America/Los_Angeles') last_comm
from public.crm_opportunities o
left join public.ins_q x on x.q=o.quote_number
left join public.sm_opportunities s on s.quote_number=o.quote_number;
revoke all on public.ins_opp from anon, authenticated;

create or replace function public.ins_pick(o public.ins_opp, df text) returns date language sql immutable as $$
  select case coalesce(df,'service')
    when 'received' then o.received when 'booked' then o.booked when 'lost' then o.lost_date
    when 'cancel' then coalesce(o.cancel_date,o.service_date) when 'completed' then o.completed_date when 'closed' then o.closed_date
    when 'sent' then (o.sent_at at time zone 'America/Los_Angeles')::date
    else o.service_date end $$;

select public.ins_refresh();

create or replace function public.crm_insights(action text, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public','extensions' as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  me public.crm_users;
  rpt text := coalesce(p->>'report','');
  d1 date := nullif(p->>'from','')::date;
  d2 date := nullif(p->>'to','')::date;
  df text := nullif(p->>'df','');
  f_rep text := nullif(p->>'rep',''); f_src text := nullif(p->>'source','');
  f_by text := coalesce(nullif(p->>'by',''),'');
  res jsonb; won text[] := array['booked','completed','closed'];
  today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  if claims is not null then
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list. Ask the owner to add you.'; end if;
  end if;
  if d1 is null then d1 := date '1990-01-01'; end if;
  if d2 is null then d2 := date '2100-01-01'; end if;

  if action = 'meta' then
    return jsonb_build_object(
      'reps',(select jsonb_agg(distinct rep order by rep) from ins_opp where rep<>'(unassigned)' and received > today-800),
      'sources',(select jsonb_agg(distinct source order by source) from ins_opp where received > today-800),
      'exports',(select jsonb_object_agg(regexp_replace(lower(report),'[^a-z0-9]','','g'), jsonb_build_object('rows',n,'files',fl,'period',pr))
                   from (select report, sum(rows_n) n, count(*) fl, string_agg(coalesce(period,'all'),', ' order by period) pr from sm_report_files where report not like 'settings:%' group by report) x),
      'jobs_refreshed',(select max(loaded_at) from sm_all_jobs_report),
      'today',today);
  end if;

  if action = 'export' then  -- any report copied from Smart Moving, as exported
    select jsonb_build_object('rows', coalesce(jsonb_agg(e.data),'[]'::jsonb),
      'columns',(select f.columns from sm_report_files f where regexp_replace(lower(f.report),'[^a-z0-9]','','g')=regexp_replace(lower(p->>'slug'),'[^a-z0-9]','','g') order by f.id desc limit 1))
      into res
      from ins_export(p->>'slug') e
     where nullif(p->>'dkey','') is null or ins_date(e.data->>(p->>'dkey')) between d1 and d2;
    return res;
  end if;

  if action <> 'run' then raise exception 'Unknown action %', action; end if;

  /* ---------------- opportunity-based reports ---------------- */
  if rpt in ('sp_perf','opp_move','new_leads','moves_sold','lost_det','lost_sum','lead_status','canc_sum','canc_det','survey_pct',
             'booked_svc','booked_bk','bad_leads','profit_det','completed','mkt_roi','lead_src_conv','missing_dep','outstanding',
             'rev_fcst','acc_sum','job_rev','comm_det','comm_sum') then
    create temp table if not exists _o on commit drop as select * from ins_opp limit 0;
    truncate _o;
    insert into _o select o.* from ins_opp o
     where ins_pick(o, coalesce(df, case
             when rpt in ('new_leads','lead_status','bad_leads','lead_src_conv') then 'received'
             when rpt='booked_bk' then 'booked'
             when rpt in ('canc_sum','canc_det') then 'cancel'
             else 'service' end)) between d1 and d2
       and (f_rep is null or o.rep=f_rep) and (f_src is null or o.source=f_src);
  end if;

  if rpt='sp_perf' then
    select jsonb_agg(x order by x->>'Name') into res from (
      select jsonb_build_object('Name',rep,'# Leads Received',count(*),'Bad',count(*) filter (where status='bad_lead'),
        'Sent',count(*) filter (where sent_at is not null),'Pending',count(*) filter (where status in ('lead','opportunity')),
        'Booked',count(*) filter (where status = any(won)),'Lost',count(*) filter (where status='lost'),
        'Cancelled',count(*) filter (where status='cancelled'),
        'Booked Total',round(coalesce(sum(case when status='booked' then est_total when status = any(won) then coalesce(invoiced,est_total) end),0),2)) x
      from _o group by rep) t;

  elsif rpt='rev_fcst' then
    select jsonb_agg(x order by x->>'_k' desc) into res from (
      select jsonb_build_object('_k',to_char(service_date,'YYYY-MM'),'Date',to_char(service_date,'FMMM/YYYY'),
        '# Not Booked',count(*) filter (where status='opportunity'),
        'Unbooked Revenue',round(coalesce(sum(est_total) filter (where status='opportunity'),0),2),
        '# Booked',count(*) filter (where status='booked'),'Booked Revenue',round(coalesce(sum(est_total) filter (where status='booked'),0),2),
        '# Completed',count(*) filter (where status in ('completed','closed')),
        'Completed Revenue',round(coalesce(sum(coalesce(invoiced,est_total)) filter (where status in ('completed','closed')),0),2),
        'Committed Revenue',round(coalesce(sum(case when status='booked' then est_total when status in ('completed','closed') then coalesce(invoiced,est_total) end),0),2),
        'Total Taxes',round(coalesce(sum(a_tax) filter (where status = any(won)),0),2),'Total Tips',round(coalesce(sum(a_tips) filter (where status = any(won)),0),2)) x
      from _o where service_date is not null group by to_char(service_date,'YYYY-MM'), to_char(service_date,'FMMM/YYYY')) t;

  elsif rpt='opp_move' then
    select jsonb_agg(jsonb_build_object('_id',id,'Customer',customer,'Email',email,'Phone',phone,'Move Date',service_date,
      'Date First Sent',(sent_at at time zone 'America/Los_Angeles')::date,'Lead Status',lead_status,'Quote #',q,'Total Estimated Cost',est_total,
      'Service Type',service_type,'Branch',branch,'Sales Person',rep,'Estimator',estimator,'Move Coordinator',coordinator,
      'Move Date Is TBD',case when tbd then 'Yes' else 'No' end,'_weight',weight,'_volume',volume) order by service_date, customer) into res
    from _o where status='opportunity';

  elsif rpt in ('new_leads','lead_src_conv') then
    select jsonb_agg(jsonb_build_object('_id',id,'Quote #',q,'Customer Name',customer,'Customer Email',email,'Customer Phone',phone,
      'Referral Source',source,'Received At',received,'Move Date',service_date,'Origin',origin,'Destination',dest,
      'Service Type',service_type,'Estimated Amount',est_total,'Invoiced Amount',case when status in ('completed','closed') then invoiced end,
      'Estimator',estimator,'Sales Person',rep,'Booked Date',case when status = any(won) then booked end,
      'UTM Ad Group',utm->>'adGroup','UTM Campaign',utm->>'campaign','UTM Content',utm->>'content','UTM Custom Tracking',utm->>'customTracking',
      'UTM Keyword',utm->>'keyword','UTM Medium',utm->>'medium','UTM Source',utm->>'source') order by q desc) into res from _o;

  elsif rpt='moves_sold' then
    select jsonb_agg(x order by x->>'Zip Code') into res from (
      select jsonb_build_object('Zip Code',coalesce(nullif(case when f_by='destination' then dest_zip else origin_zip end,''),'(none)'),
        '# of Opportunities',count(*),'Total Amount',round(sum(coalesce(invoiced,est_total)),2),'Average Amount',round(avg(coalesce(invoiced,est_total)),2)) x
      from _o where status = any(won) group by case when f_by='destination' then dest_zip else origin_zip end) t;

  elsif rpt in ('lost_det','lost_sum') then
    if rpt='lost_sum' then
      select jsonb_agg(x order by (x->>'Count')::int desc) into res from (
        select jsonb_build_object('Reason',coalesce(lost_reason,'(no reason)'),'Count',count(*),
          'Percentage',round(count(*)*100.0/nullif(sum(count(*)) over (),0),2)) x
        from _o where status='lost' group by coalesce(lost_reason,'(no reason)')) t;
    else
      select jsonb_agg(jsonb_build_object('_id',o.id,'Quote #',o.q,'Name',o.customer,'Lost Date',o.lost_date,'Move Date',o.service_date,
        'Reason',o.lost_reason,'Est. Dollar Amount',coalesce(o.est_total,0),'Date Received',o.received_at,
        'Time to First Contact',o.first_contact_mins) order by o.service_date, o.q) into res
      from _o o where o.status='lost';
    end if;

  elsif rpt='lead_status' then
    select jsonb_agg(jsonb_build_object('_id',o.id,'Quote #',o.q,'Branch Name',o.branch,
      'Status',case when o.status='lost' then 'Lost: '||coalesce(o.lost_reason,'') when o.status='bad_lead' then 'Bad lead: '||coalesce(o.bad_reason,'')
                    when o.status='lead' then 'Lead In Progress' when o.status='cancelled' then 'Cancelled: '||coalesce(o.cancel_reason,'') else o.status_label end,
      'Lead Status',o.lead_status,'Service Type',o.service_type,'Volume/Weight',coalesce(round(o.volume)::text||' cuft','--')||' / '||coalesce(round(o.weight)::text||' lbs','--'),
      'Received At',o.received_at,'Service Date',o.service_date,'Quote Sent',(o.sent_at at time zone 'America/Los_Angeles')::date,'Sales Person',o.rep,
      'Estimator',o.estimator,'Move Coordinator',o.coordinator,'Time to Contact',o.first_contact_mins,'Last Communication',o.last_comm,
      'Referral Source',o.source,'Estimated Revenue',o.est_total,'_weight',o.weight,'_volume',o.volume) order by o.received_at desc) into res
    from _o o;

  elsif rpt='canc_sum' then
    select jsonb_agg(x order by (x->>'Count')::int desc) into res from (
      select jsonb_build_object('Reason',coalesce(cancel_reason,'(no reason)'),'Count',count(*),'Percentage',round(count(*)*100.0/nullif(sum(count(*)) over (),0),2)) x
      from _o where status='cancelled' group by coalesce(cancel_reason,'(no reason)')) t;

  elsif rpt='canc_det' then
    select jsonb_agg(jsonb_build_object('_id',id,'Quote #',q,'Name',customer,'Amount',est_total,'Reason',cancel_reason,'Cancelled Date',cancel_date,
      'Service Type',service_type,'Move Date',service_date,'Phone',phone,'Email',email) order by cancel_date desc nulls last) into res
    from _o where status='cancelled';

  elsif rpt='survey_pct' then
    select jsonb_agg(x order by x->>'_o') into res from (
      select jsonb_build_object('_o',t.o,'Type',t.n,'Total Opportunities',count(o.q),'Total Booked',count(o.q) filter (where o.status = any(won)),
        'Total Booked (%)',round(count(o.q) filter (where o.status = any(won))*100.0/nullif(count(o.q),0),2),
        'Total Booked ($)',round(coalesce(sum(coalesce(o.invoiced,o.est_total)) filter (where o.status = any(won)),0),2),
        'Avg. Job Value',round(avg(coalesce(o.invoiced,o.est_total)) filter (where o.status = any(won)),2),
        'Avg. Volume',round(avg(o.volume) filter (where o.status = any(won)),2),'Avg. Weight',round(avg(o.weight) filter (where o.status = any(won)),2)) x
      from (values (1,'On-Site Survey','onsite'),(2,'Virtual Survey','virtual'),(3,'Phone Survey','phone'),(4,'No Survey','none')) t(o,n,k)
      left join _o o on o.status not in ('lead','bad_lead') and t.k = case
          when o.surveys is null or jsonb_typeof(o.surveys)<>'array' or jsonb_array_length(o.surveys)=0 then 'none'
          when o.surveys::text ilike '%virtual%' then 'virtual' when o.surveys::text ilike '%phone%' then 'phone' else 'onsite' end
      group by t.o,t.n) z;

  elsif rpt in ('booked_svc','booked_bk','completed') then
    select jsonb_agg(jsonb_build_object('_id',id,'Quote #',q,'Status',status_label,'Customer Name',customer,'Email',email,'Phone Number',phone,
      'Branch Name',branch,'Moving From',origin,'Moving To',dest,'Service Date',service_date,'Service Type',service_type,'Weight',weight,'Volume',volume,
      'Hourly Rate',coalesce(hourly_rate,0),'Estimated Amount',est_total,'Invoiced Amount',case when status in ('completed','closed') then coalesce(invoiced,0) else 0 end,
      'Referral Source',source,'Estimator',estimator,'Sales Person',rep,'Move Coordinator',coordinator,'Booked Date',booked) order by service_date, q) into res
    from _o where status = any(case when rpt='completed' then array['completed','closed'] else won end);

  elsif rpt='bad_leads' then
    select jsonb_agg(jsonb_build_object('_id',id,'Provider',source,'Customer Name',customer,'Customer Email',email,'Customer Phone',phone,
      'Move Date',service_date,'Date Lead Received',received,'Lead Bad Reason',bad_reason) order by received desc) into res
    from _o where status='bad_lead';

  elsif rpt='profit_det' then
    select jsonb_agg(jsonb_build_object('_id',id,'Quote #',q,'Branch',branch,'Customer',customer,'Service Type',service_type,'Service Date',service_date,
      'Opportunity Type',opp_type,'Moving From',origin,'Moving To',dest,'Weight (lbs)',weight,'Estimated Amount',est_total,
      'Revenue',coalesce(invoiced,est_total),'Profit Amount',round(coalesce(invoiced,est_total)-coalesce(wages,0)-coalesce(a_ccfee,0),2),
      'Profit Percent',round((coalesce(invoiced,est_total)-coalesce(wages,0)-coalesce(a_ccfee,0))*100/nullif(coalesce(invoiced,est_total),0),2),
      'Sales Person',rep,'Estimator',estimator,'Referral Source',source,'_expense',coalesce(wages,0)+coalesce(a_ccfee,0)) order by service_date, q) into res
    from _o where status in ('completed','closed');

  elsif rpt='acc_sum' then
    select jsonb_agg(x order by x->>'Name') into res from (
      select jsonb_build_object('Name',coalesce(case f_by when 'estimator' then estimator when 'foreman' then split_part(crew,',',1) else rep end,'(none)'),
        'Total $ Over/Under',round(sum(coalesce(invoiced,est_total)-est_total),2),'Average $ Over/Under',round(avg(coalesce(invoiced,est_total)-est_total),2),
        'Average $ Over/Under (%)',round(avg((coalesce(invoiced,est_total)-est_total)*100/nullif(est_total,0)),2),
        'Total Time Over/Under',round(sum(coalesce(act_hours,0)-coalesce(est_hours,0)),2),
        'Total Time Over/Under (%)',round(sum(coalesce(act_hours,0)-coalesce(est_hours,0))*100/nullif(sum(est_hours),0),2)) x
      from _o where status in ('completed','closed') group by coalesce(case f_by when 'estimator' then estimator when 'foreman' then split_part(crew,',',1) else rep end,'(none)')) t;

  elsif rpt='mkt_roi' then
    select jsonb_agg(x order by x->>'Source') into res from (
      select jsonb_build_object('Source',source,'Potential Opportunities',count(*),'Booked',count(*) filter (where status='booked'),
        'Completed',count(*) filter (where status in ('completed','closed')),'Lost',count(*) filter (where status='lost'),
        'Cancelled',count(*) filter (where status='cancelled'),'Bad',count(*) filter (where status='bad_lead'),
        'Actual Revenue',round(coalesce(sum(coalesce(invoiced,est_total)) filter (where status in ('completed','closed')),0),2)) x
      from _o group by source) t;

  elsif rpt='missing_dep' then
    select jsonb_agg(jsonb_build_object('_id',id,'Quote #',q,'Status',status_label,'Customer',customer,'Email',email,'Branch',branch,
      'Date',service_date,'Type',service_type,'Sales Person',rep,'Booked Date',booked,'Estimated Amount',est_total) order by service_date) into res
    from _o where status='booked' and coalesce(paid,0) <= 0;

  elsif rpt='outstanding' then
    select jsonb_agg(jsonb_build_object('_id',id,'Customer Name',customer,'Quote #',q,'Service Date',service_date,'Invoice Sent At',completed_date,
      'Opportunity Total',coalesce(invoiced,est_total),'Payments',paid,'Balance',round(coalesce(invoiced,est_total)-paid,2)) order by service_date desc) into res
    from _o where status in ('completed','closed') and coalesce(invoiced,est_total)-paid > 0.01;

  elsif rpt='job_rev' then
    with c as (select
      sum(a_labor) filter (where opp_type='Local') ll, sum(a_labor) filter (where opp_type='Intrastate') il, sum(a_labor) filter (where opp_type='Interstate') xl,
      sum(a_mat) m, sum(a_svc) s, sum(a_val) v, sum(a_tips) t, sum(a_tax) tx, sum(a_disc) dsc,
      sum(coalesce(a_fuel,0)+coalesce(a_trip,0)+coalesce(a_truck,0)+coalesce(a_travel,0)) ff, sum(coalesce(a_other,0)+coalesce(a_store,0)+coalesce(a_wh,0)) oth,
      sum(coalesce(invoiced,est_total)) tot
      from _o where status in ('completed','closed')),
    fz as (select coalesce(sum(paid),0) f from ins_opp where status='cancelled' and paid>0 and coalesce(cancel_date,service_date) between d1 and d2)
    select jsonb_build_array(
      jsonb_build_object('Category','Local Labor','Amount',coalesce(ll,0)), jsonb_build_object('Category','Intrastate Labor','Amount',coalesce(il,0)),
      jsonb_build_object('Category','Interstate Labor','Amount',coalesce(xl,0)), jsonb_build_object('Category','Materials','Amount',coalesce(m,0)),
      jsonb_build_object('Category','Additional Services','Amount',coalesce(s,0)), jsonb_build_object('Category','Fuel, Trip, Truck & Travel Fees','Amount',coalesce(ff,0)),
      jsonb_build_object('Category','Other Fees & Storage','Amount',coalesce(oth,0)), jsonb_build_object('Category','Valuation','Amount',coalesce(v,0)),
      jsonb_build_object('Category','Tips','Amount',coalesce(t,0)), jsonb_build_object('Category','Deposit Forfeits (based on cancellation date)','Amount',fz.f),
      jsonb_build_object('Category','Taxes','Amount',coalesce(tx,0)), jsonb_build_object('Category','Discounts','Amount',-abs(coalesce(dsc,0))),
      jsonb_build_object('Category','Total Revenue','Amount',coalesce(tot,0)+fz.f,'_b',true),
      jsonb_build_object('Category','Net Revenue (less taxes and tips)','Amount',coalesce(tot,0)+fz.f-coalesce(tx,0)-coalesce(t,0),'_b',true))
      into res from c, fz;

  elsif rpt in ('comm_det','comm_sum') then
    -- 4% of the estimated total on completed/closed jobs, the way Smart Moving paid it (rate can be changed in the report)
    create temp table if not exists _c on commit drop as select 1 x limit 0; drop table _c;
    create temp table _c on commit drop as
      select o.*, round(coalesce(o.est_total,0)*coalesce(nullif(p->>'rate','')::numeric,4)/100,2) comm from _o o where o.status in ('completed','closed');
    if rpt='comm_det' then
      select jsonb_agg(jsonb_build_object('_id',id,'Sales Person',rep,'Branch',branch,'Job Number',coalesce(job_numbers,q||'-1'),'Service Type',service_type,
        'Date',service_date,'Drop Off Date',null,'Customer',customer,'Referral',source,'Total Estimated',est_total,'Invoiced',coalesce(invoiced,est_total),
        'Labor',a_labor,'Materials',a_mat,'Additional Services',a_svc,'Trip Fees',a_trip,'Truck Fees',a_truck,'Fuel Surcharges',a_fuel,'Travel Time Fees',a_travel,
        'Prepaid Storage',a_store,'Warehouse Handling',a_wh,'Discounts',a_disc,'Other Fees',a_other,'Valuation',a_val,'Tips',a_tips,'Taxes',a_tax,
        'Commissions',comm,'Lump Sum',0,'Deductions',0,'Net Commissions',comm) order by rep, service_date) into res from _c;
    else
      select jsonb_agg(x order by x->>'Sales Person') into res from (
        select jsonb_build_object('Sales Person',rep,'Total Estimated',round(sum(est_total),2),
          'Invoiced (Before Taxes and Tip)',round(sum(coalesce(invoiced,est_total)-coalesce(a_tax,0)-coalesce(a_tips,0)),2),
          'Total Invoiced (Including Taxes and Tip)',round(sum(coalesce(invoiced,est_total)),2),'Commission Base',round(sum(est_total),2),
          'Calculated Commissions',sum(comm),'Lump Sums',0,'Deductions',0,'Net Commissions',sum(comm)) x from _c group by rep) t;
    end if;

  /* ---------------- job-based reports ---------------- */
  elsif rpt in ('acc_det','all_jobs','mover_check','materials_check','storage_jobs','crew_ratings') then
    select jsonb_agg(r order by r->>'_d', r->>'_n') into res from (
      select case rpt
        when 'acc_det' then jsonb_build_object('Job Number',j.job_number,'Job Date',j.job_date,'Customer Name',o.customer,'Weight (lbs)',j.weight,'Volume (cuft)',j.volume,
          'Service Type',j.job_type,'Referral Source',j.referral_source,'Total Estimated',j.total_estimated_cost,'Total Billed',j.total_actual_cost,
          'Total Billed Variance',round(coalesce(j.total_actual_cost,0)-coalesce(j.total_estimated_cost,0),2),'Estimated Hours',j.total_estimated_time_hours,
          'Actual Hours',j.actual_time_hours,'Total Hours Variance',round(coalesce(j.actual_time_hours,0)-coalesce(j.total_estimated_time_hours,0),2),'Crew Members',j.crew_member_names)
        when 'all_jobs' then jsonb_build_object('Job Number',j.job_number,'Opportunity Status',j.opportunity_status,'Job Date',j.job_date,'Customer Name',o.customer,
          'Sales Person',j.sales_person_name,'Opportunity Type',j.opportunity_type,'Job Type',j.job_type,'Referral Source',j.referral_source,'Volume',j.volume,'Weight',j.weight,
          'Round Trip Mileage',j.round_trip_mileage,'Hourly Rate Billed',j.hourly_rate_billed,'Estimated Hours',j.total_estimated_time_hours,'Actual Hours',j.actual_time_hours,
          'Total Estimated Cost',j.total_estimated_cost,'Total Actual Cost',j.total_actual_cost,'Tip Amount',j.tip_amount,'Wages',j.wages,
          'Crew Member Names',j.crew_member_names,'Truck Names',j.truck_names,'Job Rating',j.job_rating)
        when 'mover_check' then jsonb_build_object('Job Date',j.job_date,'Job Number',j.job_number,'Customer Name',o.customer,'Status',j.opportunity_status,'Job Type',j.job_type,
          'Crew Members',coalesce(nullif(o2.crew_names,''),j.crew_member_names),'Trucks',coalesce(nullif(o2.truck_names,''),j.truck_names),
          '# Crew',coalesce(j.actual_number_of_crew,j.estimated_number_of_crew,o2.crew),'# Trucks',coalesce(j.actual_number_of_trucks,j.estimated_number_of_trucks,o2.trucks),'Origin',o.origin)
        when 'materials_check' then jsonb_build_object('Job Date',j.job_date,'Job Number',j.job_number,'Customer Name',o.customer,'Trucks',coalesce(nullif(o2.truck_names,''),j.truck_names),
          'Volume',j.volume,'Estimated Materials',j.estimated_materials_cost,'Materials Used',j.actual_materials_cost)
        when 'storage_jobs' then jsonb_build_object('Job Number',j.job_number,'Type',j.job_type,'Job Date',j.job_date,'Opportunity Status',j.opportunity_status,'Customer Name',o.customer,
          'Email',o.email,'Phone',o.phone,'Volume',j.volume,'Weight',j.weight,'Account',null,'Account Status',null,'# Containers',null)
        else jsonb_build_object('Crew User Name',trim(cm),'Branch',j.branch_name,'Job Number',j.job_number,'Customer',o.customer,'Job Date',j.job_date,'Service Type',j.job_type,
          'Referral Source',j.referral_source,'Rating',j.job_rating,'Subpar Review Reasons',null,'Other Comments',null)
        end || jsonb_build_object('_id',o.id,'_d',j.job_date,'_n',j.job_number) r
      from ins_jobs j left join ins_opp o on o.q=j.quote_number left join crm_opportunities o2 on o2.id=o.id
      left join lateral unnest(case when rpt='crew_ratings' then string_to_array(coalesce(j.crew_member_names,''),',') else array[null::text] end) cm on true
      where j.job_date between d1 and d2
        and (f_rep is null or o.rep=f_rep)
        and case rpt when 'acc_det' then j.opportunity_status in ('Completed','Closed')
                     when 'storage_jobs' then j.job_type ilike 'storage%'
                     when 'crew_ratings' then j.job_rating is not null and coalesce(trim(cm),'')<>''
                     when 'mover_check' then j.opportunity_status in ('Booked','Completed','Closed')
                     when 'materials_check' then j.opportunity_status in ('Booked','Completed','Closed')
                     else true end
      union all  -- ratings collected in the CRM
      select jsonb_build_object('Crew User Name',coalesce(r.crew,'(crew)'),'Branch','San Diego','Job Number',r.job_no,'Customer',r.customer_name,'Job Date',r.rated_at,
          'Service Type',null,'Referral Source',r.source,'Rating',r.rating,'Subpar Review Reasons',case when r.rating<4 then r.comments end,'Other Comments',r.comments,
          '_id',r.opp_id,'_d',r.rated_at,'_n',r.job_no)
      from crm_ratings r where rpt='crew_ratings' and r.rated_at between d1 and d2
      union all  -- jobs booked in the CRM that Smart Moving never saw
      select jsonb_build_object('Job Date',o.service_date,'Job Number',o.quote_number||'-1','Customer Name',o.customer_name,'Status',initcap(o.status),'Job Type',o.service_type,
          'Crew Members',o.crew_names,'Trucks',o.truck_names,'# Crew',o.crew,'# Trucks',o.trucks,'Origin',o.origin_address,'_id',o.id,'_d',o.service_date,'_n',o.quote_number::text)
      from crm_opportunities o where rpt='mover_check' and o.service_date between d1 and d2 and o.status in ('booked','completed','closed')
        and not exists (select 1 from ins_jobs j where j.quote_number=o.quote_number)
    ) z;

  /* ---------------- money ---------------- */
  elsif rpt in ('payments','refunds','pay_ratio') then
    create temp table if not exists _p on commit drop as select 1 x limit 0; drop table _p;
    create temp table _p on commit drop as
      select o.id, o.q, o.customer, o.branch, (pm->>'amount')::numeric amount, coalesce((pm->>'amountRefunded')::numeric,0) refunded,
        case pm->>'paymentType' when '0' then 'Cash' when '1' then 'Check' when '2' then 'Check' when '3' then 'Credit Card' else 'Other' end ptype,
        case pm->>'paymentCategory' when '0' then 'Deposit' when '1' then 'Payment' when '2' then 'Final Payment' else 'Payment' end cat,
        coalesce((pm->>'paidAtUtc')::date, case when pm->>'paymentCategory'='0' then coalesce(o.booked,o.received) else coalesce(o.completed_date,o.service_date) end) pdate,
        pm->>'takenByUser' by_user, 'Smart Moving'::text src, (pm->>'paidAtUtc') is null approx
      from ins_opp o, jsonb_array_elements(coalesce(o.sm_payments,'[]'::jsonb)) pm
      union all
      select o.id, o.quote_number, o.customer_name, 'San Diego', c.amount, 0, coalesce(initcap(c.method),'Other'), coalesce(initcap(c.kind),'Payment'),
        c.paid_at, null, 'CRM', false
      from crm_payments c join crm_opportunities o on o.id=c.opp_id where not coalesce(c.voided,false);
    if rpt='payments' then
      select jsonb_agg(jsonb_build_object('_id',id,'Quote/Account #',q,'Customer Name',customer,'Type',ptype,'Amount',amount,
        'CC Fee',case when ptype='Credit Card' then round(amount*0.032,2) end,'Check / CC #',null,'CC Conf Code',null,'Terminal ID',null,'Merchant Ref',null,
        'Date',pdate,'Branch',branch,'Custom Payment Description',case when approx then 'date estimated' end,'Payment Category',cat,'_refund',refunded) order by pdate desc, q) into res
      from _p where pdate between d1 and d2;
    elsif rpt='refunds' then
      select jsonb_agg(jsonb_build_object('_id',id,'Quote/Account #','Quote '||q,'Customer Name',customer,'Branch',branch,'Payment Type',ptype,'Payment',amount,
        'Refund',-refunded,'CC #',null,'Refund Date',pdate,'Refunded By',by_user,'Is Record Only Refund','No','Refund Reason',null) order by pdate desc) into res
      from _p where refunded>0 and pdate between d1 and d2;
    else
      select jsonb_agg(x order by (x->>'Amount')::numeric desc) into res from (
        select jsonb_build_object('Payment Type',ptype,'# Payments',count(*),'Amount',round(sum(amount),2),
          'Ratio (%)',round(sum(amount)*100/nullif(sum(sum(amount)) over (),0),2)) x from _p where pdate between d1 and d2 group by ptype) t;
    end if;

  elsif rpt in ('payroll','payroll_sum') then
    create temp table if not exists _w on commit drop as select 1 x limit 0; drop table _w;
    create temp table _w on commit drop as
      select m.name emp, m.sm_employee_id num, coalesce(m.role, m.kind) role, m.kind emp_type, l.work_date d, l.job_number, l.kind, l.hours, l.rate, l.amount, l.description
      from pay_lines l join pay_movers m on m.id=l.mover_id where l.work_date between d1 and d2;
    if rpt='payroll' then
      select jsonb_agg(jsonb_build_object('Employee',emp,'Number',num,'Branch','San Diego','Date',d,'Description',coalesce(description,job_number),
        'Invoice Subtotal Commission',case when kind ilike '%comm%' then amount end,'Hours',hours,'Hourly Rate',rate,
        'Hourly Earnings',case when kind ilike '%hour%' or kind ilike '%wage%' or (hours is not null and kind not ilike '%comm%') then amount end,
        'Tips',case when kind ilike '%tip%' then amount end,'Lump Sum Payments',case when kind ilike '%lump%' or kind ilike '%bonus%' or kind ilike '%other%' then amount end,
        'Crew Bonus',null,'Deductions',case when kind ilike '%deduct%' or amount<0 then amount end,'Total',amount) order by d, emp) into res from _w;
    else
      select jsonb_agg(x order by x->>'Name') into res from (
        select jsonb_build_object('Name',emp,'Employee #',max(num),'Employment Type',max(emp_type),'Branch','San Diego','Role',max(role),
          'Hourly Rate',max(rate),'Hours',sum(hours),'Hourly Amount',sum(amount) filter (where kind not ilike '%comm%' and kind not ilike '%tip%' and amount>0 and hours is not null),
          'Tip Amount',sum(amount) filter (where kind ilike '%tip%'),'Commission Amount',sum(amount) filter (where kind ilike '%comm%'),'Crew Bonus Amount',null,
          'Other Amount',sum(amount) filter (where hours is null and kind not ilike '%comm%' and kind not ilike '%tip%' and amount>0),
          'Deduction Amount',sum(amount) filter (where amount<0),'Total Amount',sum(amount)) x from _w group by emp) t;
    end if;

  /* ---------------- CRM-native lists ---------------- */
  elsif rpt='tickets' then
    select jsonb_agg(jsonb_build_object('_id',t.opp_id,'Job #',t.job_no,'Status',t.status,'Ticket Name',t.name,'Customer',t.customer_name,'Type',t.ticket_type,
      'Created',(t.created_at at time zone 'America/Los_Angeles'),'Priority',t.priority,'Assigned',t.assigned_to,
      'Last Activity',(t.last_activity_at at time zone 'America/Los_Angeles'),'Follow-Up',(t.follow_up_at at time zone 'America/Los_Angeles')) order by t.created_at desc) into res
    from crm_tickets t where (t.created_at at time zone 'America/Los_Angeles')::date between d1 and d2;

  elsif rpt='claims' then
    select jsonb_agg(jsonb_build_object('_id',c.opp_id,'Claim Number',c.claim_no,'Life Cycle',case when c.closed_at is null then 'Open' else 'Closed' end,'Status',c.status,
      'Customer',c.customer_name,'Complaint Type',c.claim_type,'Agency',c.paid_by,'Assigned To',null,'Claim Received Date',c.opened_at,'Acknowledge Date',null,
      'Closed Date',c.closed_at,'Days Open',coalesce(c.closed_at,today)-c.opened_at,'Items',c.items,'Weight (lbs)',null,'Claim Amount',c.amount_requested,
      'Settlement Amount',c.amount_paid,'Branch','San Diego') order by c.opened_at desc) into res
    from crm_claims c where coalesce(c.opened_at,(c.created_at at time zone 'America/Los_Angeles')::date) between d1 and d2;

  elsif rpt='tasks' then
    select jsonb_agg(jsonb_build_object('_id',o.id,'Task Name',coalesce(nullif(a.task_type,''),'Task')||': '||left(coalesce(a.body,''),120),'Status',case when a.done then 'Completed' else 'Open' end,
      'Created Date',(a.created_at at time zone 'America/Los_Angeles')::date,'Due Date',a.due_at,'Completed Date',null,'Assigned',a.created_by,'Priority',null,
      'Customer Name',o.customer_name,'Quote Number',o.quote_number,'Claim Number',null,'Type',coalesce(a.task_type,'Follow-up')) order by a.due_at desc nulls last) into res
    from crm_activities a join crm_opportunities o on o.id=a.opp_id
    where coalesce(a.deleted,false)=false and (a.kind='task' or a.due_at is not null)
      and case when df='created' then (a.created_at at time zone 'America/Los_Angeles')::date else coalesce(a.due_at,(a.created_at at time zone 'America/Los_Angeles')::date) end between d1 and d2;

  elsif rpt='employees' then
    select jsonb_agg(x order by x->>'Name') into res from (
      select jsonb_build_object('Name',m.name,'Title',m.role,'Short Name',null,'Email',null,'Phone',m.phone,'Role',coalesce(m.role,m.kind),'Employee #',m.sm_employee_id,
        'Branch','San Diego','Employment Type',m.kind,'Hire Date',null,'Termination Date',m.terminated_on,'Pay Type',case when m.hourly_rate is not null then 'Hourly' end,
        'Labor Hourly Rate',m.hourly_rate,'Pay Status',m.status,'Notes',m.notes) x from pay_movers m
      union all
      select jsonb_build_object('Name',u.name,'Title',initcap(u.role),'Email',u.email,'Role','Office User ('||u.role||')','Branch','San Diego',
        'Pay Status',case when u.active then 'Active' else 'Inactive' end) from crm_users u) t;

  elsif rpt in ('sp_act_sum','sp_act_det') then
    if rpt='sp_act_det' then
      select jsonb_agg(jsonb_build_object('_id',o.id,'Activity Time',(a.at at time zone 'America/Los_Angeles'),'Details',
          initcap(a.kind)||coalesce(' · #'||a.q,'')||' — '||a.details) order by a.at) into res
      from (select * from ins_act a where a.at >= (d1::timestamp at time zone 'America/Los_Angeles') and a.at < ((d2+1)::timestamp at time zone 'America/Los_Angeles')
              and a.kind in ('call','text','email','note','created')
              and (nullif(p->>'person','') is null or a.person = (p->>'person')) order by a.at limit 3000) a
      left join crm_opportunities o on o.quote_number=a.q;
    else
      with a as (select * from ins_act where at >= (d1::timestamp at time zone 'America/Los_Angeles') and at < ((d2+1)::timestamp at time zone 'America/Los_Angeles') and person is not null),
      st as (select o.rep person, count(*) filter (where e.to_status='booked') bk, 0 opp,
                    coalesce(sum(o.est_total) filter (where e.to_status='booked'),0) bk_amt
               from ins_status_sm e join ins_opp o on o.q=e.q where e.at >= (d1::timestamp at time zone 'America/Los_Angeles') and e.at < ((d2+1)::timestamp at time zone 'America/Los_Angeles') group by o.rep),
      qs as (select rep person, count(*) n from ins_opp where (sent_at at time zone 'America/Los_Angeles')::date between d1 and d2 group by rep),
      fu as (select created_by person, count(*) n from crm_activities where done and coalesce(deleted,false)=false and due_at between d1 and d2 group by created_by),
      ag as (select person, count(*) filter (where kind='email' and dir='out' and not sys) em,
               count(*) filter (where kind='call') calls, count(*) filter (where kind='call' and dir='out' and not rc) manual,
               count(*) filter (where kind='call' and dir='out' and rc) rcn, count(*) filter (where kind='call' and dir='out' and outcome ilike 'noanswer%') na,
               count(*) filter (where kind='call' and dir='out' and outcome ilike 'connected%') con,
               count(*) filter (where kind='call' and dir='out' and coalesce(outcome,'') not ilike 'noanswer%' and coalesce(outcome,'') not ilike 'connected%') oth,
               count(*) filter (where kind='call' and dir='in') inb, count(*) filter (where kind='text' and dir='out') tx
             from a where not sys group by person),
      oc as (select o.rep person, count(*) n from ins_act_sm a join ins_opp o on o.q=a.q where a.kind='created' and a.details ilike '%Estimate created%'
               and a.at >= (d1::timestamp at time zone 'America/Los_Angeles') and a.at < ((d2+1)::timestamp at time zone 'America/Los_Angeles') group by o.rep),
      ppl as (select person from ag where calls+tx+em>0 union select person from st union select person from qs)
      select jsonb_agg(jsonb_build_object('Sales Person',ppl.person,'# Booked',coalesce(st.bk,0),'# Quotes Sent',coalesce(qs.n,0),'# Opportunities',coalesce(oc.n,0),
        '# Emails',coalesce(ag.em,0),'# Total Calls',coalesce(ag.calls,0),'# Calls (Manual)',coalesce(ag.manual,0),'# Calls (RingCentral)',coalesce(ag.rcn,0),
        '# Calls - No Answer',coalesce(ag.na,0),'# Calls - Connected',coalesce(ag.con,0),'# Calls - Other',coalesce(ag.oth,0),'# Inbound Calls',coalesce(ag.inb,0),
        '# Texts Sent',coalesce(ag.tx,0),'# Follow-ups Completed',coalesce(fu.n,0),'# Auto Follow-ups Removed',0,'$ Booked',round(coalesce(st.bk_amt,0),2)) order by ppl.person) into res
      from ppl left join ag on ag.person=ppl.person left join st on st.person=ppl.person left join qs on qs.person=ppl.person left join fu on fu.person=ppl.person left join oc on oc.person=ppl.person
      where ppl.person not in ('(unassigned)','System User','API User','Note','Admin','Claude (test)') and ppl.person !~ '^(Bounced|Delivered|Opened|Sent) ' and (f_rep is null or ppl.person=f_rep);
    end if;

  else
    raise exception 'Unknown report %', rpt;
  end if;

  return jsonb_build_object('rows', coalesce(res,'[]'::jsonb));
end $$;
revoke all on function public.crm_insights(text,jsonb) from public, anon;
grant execute on function public.crm_insights(text,jsonb) to authenticated;
