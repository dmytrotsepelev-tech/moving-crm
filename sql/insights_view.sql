drop view if exists public.ins_opp cascade;
create view public.ins_opp as
select o.id, o.quote_number q, o.status, public.ins_status_label(o.status) status_label, o.lead_status,
  coalesce(nullif(o.source,''),'(none)') source, coalesce(nullif(trim(o.sales_rep),''),'(unassigned)') rep,
  o.customer_name customer, o.phone, o.email,
  (o.created_at at time zone 'America/Los_Angeles') received_at, (o.created_at at time zone 'America/Los_Angeles')::date received,
  o.service_date, coalesce(o.booked_at, x.booked_at, (coalesce(x.booked_ev, lv.booked_at) at time zone 'America/Los_Angeles')::date) booked,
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
  coalesce(o.extra->>'lost_reason', x.lost_reason) lost_reason, (greatest(lv.lost_at, x.lost_at) at time zone 'America/Los_Angeles')::date lost_date,
  coalesce(o.extra->>'bad_reason', x.bad_reason) bad_reason, (greatest(lv.bad_at, x.bad_at) at time zone 'America/Los_Angeles')::date bad_date,
  coalesce(o.extra->>'cancel_reason', x.cancel_reason, s.data->>'cancellationReason') cancel_reason, (greatest(lv.cancel_at, x.cancel_at) at time zone 'America/Los_Angeles')::date cancel_date,
  coalesce(x.completed_at,(x.completed_ev at time zone 'America/Los_Angeles')::date) completed_date,
  coalesce(x.closed_at,(x.closed_ev at time zone 'America/Los_Angeles')::date) closed_date,
  x.jobs, x.job_numbers, coalesce(nullif(o.crew_names,''),x.crew) crew, coalesce(nullif(o.truck_names,''),x.trucks) trucks, x.wages, coalesce(o.rt_miles,x.rt_miles) rt_miles, coalesce(x.tbd,false) tbd,
  x.a_labor, x.a_mat, x.a_svc, x.a_val, x.a_tips, x.a_tax, x.a_disc, x.a_trip, x.a_truck, x.a_fuel, x.a_travel, x.a_other, x.a_store, x.a_wh, x.a_ccfee,
  s.data->'payments' sm_payments, s.data->'utmFields' utm, s.data->'surveys' surveys,
  round(extract(epoch from (x.first_out - o.created_at))/60) first_contact_mins,
  (x.last_comm at time zone 'America/Los_Angeles') last_comm
from public.crm_opportunities o
left join (select c.opp_id,
    max(c.created_at) filter (where c.body ~* '→ *lost$') lost_at, max(c.created_at) filter (where c.body ~* '→ *bad_lead$') bad_at,
    max(c.created_at) filter (where c.body ~* '→ *cancelled$') cancel_at, min(c.created_at) filter (where c.body ~* '→ *booked$') booked_at
  from public.crm_activities c where c.kind='status' and coalesce(c.deleted,false)=false group by c.opp_id) lv on lv.opp_id=o.id
left join public.ins_q x on x.q=o.quote_number
left join public.sm_opportunities s on s.quote_number=o.quote_number;
revoke all on public.ins_opp from anon, authenticated;

create or replace function public.ins_pick(o public.ins_opp, df text) returns date language sql immutable as $$
  select case coalesce(df,'service')
    when 'received' then o.received when 'booked' then o.booked when 'lost' then o.lost_date
    when 'cancel' then coalesce(o.cancel_date,o.service_date) when 'completed' then o.completed_date when 'closed' then o.closed_date
    when 'sent' then (o.sent_at at time zone 'America/Los_Angeles')::date
    else o.service_date end $$;


create or replace function public.ins_pick(o public.ins_opp, df text) returns date language sql immutable as $$
  select case coalesce(df,'service')
    when 'received' then o.received when 'booked' then o.booked when 'lost' then o.lost_date
    when 'cancel' then coalesce(o.cancel_date,o.service_date) when 'completed' then o.completed_date when 'closed' then o.closed_date
    when 'sent' then (o.sent_at at time zone 'America/Los_Angeles')::date
    else o.service_date end $$;
