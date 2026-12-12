-- Marketing tab v2: three ways to count jobs and revenue for the same report.
-- Adds 'booked' (jobs booked in the period) and 'paid' (money received in the period, from SmartMoving's
-- Payments report plus later per-job payments). Replaces the function only; deletes nothing.
-- Parsed copy of the Payments report rows (reading the report's JSON each time took about 3 seconds).
-- Filled once per imported report file; nothing is ever deleted.
create table if not exists public.crm_mkt_pay_cache (
  file_id bigint not null, row_n int not null, q int, d date, a numeric not null default 0,
  primary key (file_id, row_n));
create index if not exists crm_mkt_pay_cache_d on public.crm_mkt_pay_cache (file_id, d);
alter table public.crm_mkt_pay_cache enable row level security;
revoke all on public.crm_mkt_pay_cache from anon, authenticated;

create or replace function public.crm_marketing(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; ok boolean;
  d1 date := coalesce(nullif(p->>'from','')::date, date_trunc('month', now() at time zone 'America/Los_Angeles')::date);
  d2 date := coalesce(nullif(p->>'to','')::date, (now() at time zone 'America/Los_Angeles')::date);
  t1 timestamptz; t2 timestamptz; leads jsonb; jobs jsonb; calls jsonb; cfg jsonb; dial jsonb;
  booked jsonb; paid jsonb; rfile bigint; rmax date;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select exists(select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
      and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) into ok;
  if not ok then raise exception 'No access'; end if;
  if d2 < d1 or d2 - d1 > 400 then raise exception 'Pick up to about a year'; end if;
  t1 := (d1::timestamp) at time zone 'America/Los_Angeles';
  t2 := ((d2 + 1)::timestamp) at time zone 'America/Los_Angeles';

  -- Leads created in the period: [quote, SM source, status, estimate given 0/1, lost/bad reason, created day]
  select coalesce(jsonb_agg(jsonb_build_array(o.quote_number, coalesce(nullif(o.referral_source,''),'(none)'), o.status,
           case when coalesce(o.job_count,0) > 0 then 1 else 0 end,
           case when o.status = 30 then nullif(q.lost_reason,'') when o.status = 50 then nullif(q.bad_reason,'')
                when o.status = 20 then nullif(q.cancel_reason,'') end,
           to_char(o.created_at_utc at time zone 'America/Los_Angeles','YYYY-MM-DD')) order by o.quote_number),'[]'::jsonb)
    into leads
  from sm_opportunities o left join ins_q q on q.q = o.quote_number
  where o.created_at_utc >= t1 and o.created_at_utc < t2 and o.quote_number < 900000;

  -- Jobs that moved in the period (booked, completed or closed, service date in the period, not in the future):
  -- [quote, SM source, status, payments received, final total, move day]
  select coalesce(jsonb_agg(jsonb_build_array(o.quote_number, coalesce(nullif(o.referral_source,''),'(none)'), o.status,
           coalesce(o.payments_total,0), coalesce(o.final_total,0), to_char(o.service_date,'YYYY-MM-DD')) order by o.service_date, o.quote_number),'[]'::jsonb)
    into jobs
  from sm_opportunities o
  where o.status in (4,10,11) and o.service_date >= d1 and o.service_date <= least(d2,(now() at time zone 'America/Los_Angeles')::date)
    and o.quote_number < 900000;


  -- Jobs booked in the period (booked date from ins_q), still booked, completed or closed:
  -- [quote, SM source, status, payments received, final total, booked day]
  select coalesce(jsonb_agg(jsonb_build_array(o.quote_number, coalesce(nullif(o.referral_source,''),'(none)'), o.status,
           coalesce(o.payments_total,0), coalesce(o.final_total,0), to_char(q.booked_at,'YYYY-MM-DD')) order by q.booked_at, o.quote_number),'[]'::jsonb)
    into booked
  from sm_opportunities o join ins_q q on q.q = o.quote_number
  where o.status in (4,10,11) and q.booked_at >= d1 and q.booked_at <= d2 and o.quote_number < 900000;

  -- Money received in the period (cash, like the P&L): SmartMoving's Payments report (refunds are negative rows),
  -- then, for days after that report's last day, payments copied per job from SmartMoving and payments taken in the CRM.
  -- [quote (0 = storage or no quote), SM source, status, amount, paid day]
  select f.id into rfile from sm_report_files f where f.report = 'Payments' order by f.imported_at desc limit 1;
  if rfile is not null and not exists(select 1 from crm_mkt_pay_cache c where c.file_id = rfile) then
    insert into crm_mkt_pay_cache (file_id, row_n, q, d, a)
    select x.file_id, x.row_n,
           nullif(regexp_replace(coalesce(x.data->>'Quote',''),'\D','','g'),'')::int,
           case when x.data->>'Date' ~ '^\d{1,2}/\d{1,2}/\d{4}$' then to_date(x.data->>'Date','MM/DD/YYYY') end,
           (case when coalesce(x.data->>'Amount','') ~ '[(-]' then -1 else 1 end) *
             coalesce(nullif(regexp_replace(coalesce(x.data->>'Amount',''),'[^0-9.]','','g'),'')::numeric,0)
    from sm_report_rows x where x.file_id = rfile
    on conflict do nothing;
  end if;
  select max(c.d) into rmax from crm_mkt_pay_cache c where c.file_id = rfile;
  with r as (select c.q qn, c.d, c.a from crm_mkt_pay_cache c where c.file_id = rfile and c.d >= d1 and c.d <= d2),
  late as (
    select e.quote_number qn, ((y->>'at')::timestamptz at time zone 'America/Los_Angeles')::date d,
           coalesce(nullif(y->>'amount','')::numeric,0) - coalesce(nullif(y->>'refunded','')::numeric,0) a
    from sm_opp_extra e, jsonb_array_elements(case when jsonb_typeof(e.payments)='array' then e.payments else '[]'::jsonb end) y
    where coalesce(y->>'voided','false') <> 'true' and coalesce(y->>'at','') <> ''
    union
    select o.quote_number, (cp.paid_at at time zone 'America/Los_Angeles')::date,
           case when coalesce(cp.kind,'') ilike '%refund%' then -abs(cp.amount) else cp.amount end
    from crm_payments cp join sm_opportunities o on o.opportunity_id = cp.opp_id::text
    where not coalesce(cp.voided,false) and cp.paid_at is not null),
  allp as (
    select qn, d, a from r
    union all
    select distinct qn, d, round(a,2) from late where d > coalesce(rmax,'1900-01-01'::date) and d >= d1 and d <= d2)
  select coalesce(jsonb_agg(jsonb_build_array(coalesce(allp.qn,0),
           case when allp.qn is null then '(storage or no quote)' else coalesce(nullif(o.referral_source,''),'(none)') end,
           o.status, allp.a, to_char(allp.d,'YYYY-MM-DD')) order by allp.d, allp.qn),'[]'::jsonb)
    into paid
  from allp left join sm_opportunities o on o.quote_number = allp.qn
  where allp.a <> 0 and coalesce(allp.qn,0) < 900000;

  -- Incoming calls per company line and caller (caller as a short hash). Speed-to-lead dialer call-outs are
  -- counted apart: RingCentral logs them as inbound on the Postcard flyers line (0895) or the Dispatcher line (6372)
  -- from the lead's own phone, 3 minutes before to 15 minutes after the lead was created.
  with lp as materialized (
    select right(regexp_replace(l.phone,'\D','','g'),10) p10, o.created_at_utc c
    from sm_opp_list l join sm_opportunities o on o.quote_number = l.quote_number
    where l.phone is not null and o.created_at_utc >= t1 - interval '1 day' and o.created_at_utc < t2 + interval '1 day'),
  c as (
    select right(regexp_replace(coalesce(e.company_phone,''),'\D','','g'),4) l4,
           right(regexp_replace(coalesce(e.client_phone,''),'\D','','g'),10) cp, e.started_at
    from comm_events e
    where e.channel = 'call' and e.direction = 'Inbound' and e.started_at >= t1 and e.started_at < t2),
  d as (
    select c.l4, c.cp, (c.l4 in ('0895','6372') and exists(select 1 from lp where lp.p10 = c.cp
             and c.started_at between lp.c - interval '3 min' and lp.c + interval '15 min')) dialer from c)
  select coalesce(jsonb_agg(jsonb_build_array(l4, case when cp = '' then '' else left(md5(cp),10) end, n, r)),'[]'::jsonb) into calls
  from (select l4, cp, count(*) filter (where not dialer) n, count(*) filter (where dialer) r from d group by l4, cp) x;

  select coalesce(jsonb_object_agg(s.key, s.value),'{}'::jsonb) into cfg from crm_settings s where s.key like 'mkt:%';

  return jsonb_build_object('from', d1, 'to', d2, 'leads', leads, 'jobs', jobs, 'booked', booked, 'paid', paid, 'paid_report_to', rmax, 'calls', calls, 'cfg', cfg,
    'synced', (select max(synced_at) from sm_opportunities),
    'lines', (select coalesce(jsonb_agg(jsonb_build_array(right(regexp_replace(phone,'\D','','g'),4), label) order by label),'[]'::jsonb) from company_lines));
end $fn$;
revoke all on function public.crm_marketing(jsonb) from public, anon;
grant execute on function public.crm_marketing(jsonb) to authenticated;

-- Speed (indexes only).
create index if not exists sm_opportunities_opportunity_id_idx on public.sm_opportunities (opportunity_id);
create index if not exists sm_opportunities_synced_at_idx on public.sm_opportunities (synced_at);
create index if not exists ins_q_booked_at_idx on public.ins_q (booked_at);
create index if not exists comm_events_inbound_calls_mkt on public.comm_events (started_at) include (company_phone, client_phone)
  where channel = 'call' and direction = 'Inbound';
