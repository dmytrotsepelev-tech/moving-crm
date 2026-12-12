-- Marketing tab (marketing.js), laid out like the "Marketing report <Month> 2026" Google Sheets.
-- Read-only. Any signed-in, active CRM user. Returns counts-level rows only: quote number, SmartMoving source,
-- status, estimate given, lost/bad reason, dates and totals; calls come back per line and per caller as a hash,
-- never a phone number, name or address.
-- p: {from:'YYYY-MM-DD', to:'YYYY-MM-DD'} (Pacific dates, inclusive).
-- Month settings (spend lines, source overrides, visibility numbers, notes) live in crm_settings keys 'mkt:%'
-- and are saved with the CRM's normal setting_save action.
create or replace function public.crm_marketing(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; ok boolean;
  d1 date := coalesce(nullif(p->>'from','')::date, date_trunc('month', now() at time zone 'America/Los_Angeles')::date);
  d2 date := coalesce(nullif(p->>'to','')::date, (now() at time zone 'America/Los_Angeles')::date);
  t1 timestamptz; t2 timestamptz; leads jsonb; jobs jsonb; calls jsonb; cfg jsonb; dial jsonb;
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

  -- Incoming calls per company line and caller (caller as a short hash). Speed-to-lead dialer call-outs are
  -- counted apart: RingCentral logs them as inbound on the Postcard flyers line (0895) or the Dispatcher line (6372)
  -- from the lead's own phone, 3 minutes before to 15 minutes after the lead was created.
  with lp as (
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

  return jsonb_build_object('from', d1, 'to', d2, 'leads', leads, 'jobs', jobs, 'calls', calls, 'cfg', cfg,
    'synced', (select max(synced_at) from sm_opportunities),
    'lines', (select coalesce(jsonb_agg(jsonb_build_array(right(regexp_replace(phone,'\D','','g'),4), label) order by label),'[]'::jsonb) from company_lines));
end $fn$;
revoke all on function public.crm_marketing(jsonb) from public, anon;
grant execute on function public.crm_marketing(jsonb) to authenticated;
