-- Smart Insights: "Time to Contact" counted the way SmartMoving does.
-- SM rule (checked on all 76 Dec 2026 leads, 76/76 match, avg 1h 22m = SM):
--   first contact activity by when it was logged (createdAtUtc): a call logged by a person or API user,
--   or an outbound text/email sent by a person, or SM's "Send Quote" email;
--   minutes = its activity time minus the lead's received time, rounded away from zero.
--   Automatic texts/emails (new-quote auto replies) don't count; no contact = "--".
-- CRM-only activity (crm_activities call/text/email by a user) counts only when SM has no contact for the lead
-- (so the numbers match SM while both run, and keep working once SM is gone).
create table if not exists public.ins_contact(
  q int primary key, mins int, contact_at timestamptz, updated_at timestamptz default now());
revoke all on public.ins_contact from public, anon, authenticated;

create or replace function public.ins_contact_refresh(days int default 3)
returns int language plpgsql security definer set search_path=public as $$
declare n int;
begin
  with qs as (
    select quote_number q from public.cust_sm_activity where synced_at > now()-make_interval(days=>days) and quote_number is not null
    union select quote_number from public.crm_opportunities where created_at > now()-make_interval(days=>days) and quote_number is not null
    union select o.quote_number from public.crm_activities a join public.crm_opportunities o on o.id=a.opp_id
      where a.created_at > now()-make_interval(days=>days) and a.kind in ('call','text','email')),
  rc as (select o.quote_number q, coalesce(s.created_at_utc::timestamptz, o.created_at) rcv
    from public.crm_opportunities o join qs on qs.q=o.quote_number
    left join public.sm_opportunities s on s.quote_number=o.quote_number),
  ca as (
    select a.quote_number q, (a.raw->>'activityDateTimeUtc')::timestamptz adt, (a.raw->>'createdAtUtc')::timestamptz cat, 0 src
    from public.cust_sm_activity a join qs on qs.q=a.quote_number
    where a.raw ? 'id' and a.raw->>'activityDateTimeUtc' is not null and (
      (a.kind='call' and a.raw->>'createdById' is not null)
      or (a.kind in ('text','email') and a.raw->>'isOutbound'='true'
          and (coalesce(a.raw->>'sentById','00000000-0000-0000-0000-000000000000')<>'00000000-0000-0000-0000-000000000000'
               or a.raw->>'emailType'='System:SendQuote')))
    union all
    select o.quote_number, a.created_at, a.created_at, 1
    from public.crm_activities a join public.crm_opportunities o on o.id=a.opp_id join qs on qs.q=o.quote_number
    where a.kind in ('call','text','email') and a.created_by is not null and coalesce(a.deleted,false)=false),
  f as (select distinct on (q) q, adt from ca order by q, src, cat, adt),
  c as (select rc.q, f.adt,
      case when f.adt is null then null
           else (sign(x)*ceil(abs(x)))::int end m
    from rc left join f using(q), lateral (select extract(epoch from f.adt-rc.rcv)/60 x) l)
  insert into public.ins_contact(q,mins,contact_at,updated_at)
  select q, m, adt, now() from c
  on conflict (q) do update set mins=excluded.mins, contact_at=excluded.contact_at, updated_at=now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.ins_contact_refresh(int) from public, anon, authenticated;

do $$
declare v text; a text := 'round((EXTRACT(epoch FROM (x.first_out - o.created_at)) / (60)::numeric)) AS first_contact_mins';
begin
  v := pg_get_viewdef('public.ins_opp'::regclass);
  if strpos(v,'ins_contact')>0 then raise notice 'already applied'; return; end if;
  if strpos(v,a)=0 then raise exception 'first_contact_mins expression not found'; end if;
  v := replace(v, a, '( SELECT (ic.mins)::numeric AS mins FROM ins_contact ic WHERE ic.q = o.quote_number) AS first_contact_mins');
  execute 'create or replace view public.ins_opp as ' || v;
end $$;

select cron.schedule('insights-contact-refresh','5,15,25,35,45,55 * * * *',
  'set statement_timeout=0; select public.ins_contact_refresh(1)');
