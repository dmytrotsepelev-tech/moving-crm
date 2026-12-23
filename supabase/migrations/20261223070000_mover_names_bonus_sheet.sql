-- Customer Service thread (Dec 22, 2026): clean mover names for rankings + day-by-day bonus sheet
create table if not exists public.crm_mover_alias(raw text primary key, name text, hide boolean default false, updated_at timestamptz default now());
alter table public.crm_mover_alias enable row level security;

create or replace function public.crm_mover_name(raw text) returns text language sql stable set search_path=public as $$
  with r as (select btrim(regexp_replace(coalesce(raw,''),'\s+',' ','g')) s),
       a as (select a.name, a.hide from crm_mover_alias a, r where lower(a.raw)=lower(r.s) limit 1)
  select case
    when (select hide from a) then null
    when (select name from a) is not null then (select name from a)
    when s='' then null
    when s ~* '^(test\M|daniel\M|dmytro|temporary|contractor helper|other helper|friend$|cube moving)' then null
    when s ~* '^(jackson kentrell|kentrell jackson)' then 'Kentrell Jackson'
    when s ~* '^kamani' then 'Kamani'
    when s ~* '^sean (kent|foreman|driver)' then 'Sean Kent'
    when s ~* '^(kelsey|kesley)\M' then 'Kelsey'
    when s ~* '^adan (benitez )?garcia' then 'Adan Garcia'
    when s ~* '^richardson( foreman| helper)?$' then 'Richardson'
    else initcap(btrim(regexp_replace(s,'(\s+(helper|driver|foreman))+$','','i')))
  end from r $$;

-- rankings: one row per real person, no test/office rows
do $$ declare d text; begin
  d := pg_get_functiondef('public.crm_mover_rankings(jsonb)'::regprocedure);
  d := replace(d, 'with jm as (select * from crm_job_movers where job_date between d1 and d2)',
    'with jm as (select job_no, mover_id, crm_mover_name(mover) as mover, role, job_date, hours, src from crm_job_movers where job_date between d1 and d2 and crm_mover_name(mover) is not null)');
  if position('crm_mover_name(mover)' in d)=0 then raise exception 'rankings text not found'; end if;
  execute d;
end $$;

create or replace function public.crm_mover_sheet(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me public.crm_users;
  m1 date := date_trunc('month', coalesce(nullif(p->>'month','')::date,(now() at time zone 'America/Los_Angeles')::date))::date;
  m2 date := (date_trunc('month', coalesce(nullif(p->>'month','')::date,(now() at time zone 'America/Los_Angeles')::date)) + interval '1 month - 1 day')::date;
  gone text := '^(dorce|kelsey|kesley|samuel|sean|junior|djunior|jean|dima|sergey|richardson|kamani|matthew)\M';
begin
  if claims is not null then
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list.'; end if;
  end if;
  return (with
    hrs as (select crm_mover_name(mover) person, extract(day from job_date)::int d, sum(hours) h, bool_or(src='dispatch') est
              from crm_job_movers where job_date between m1 and m2 and crm_mover_name(mover) is not null group by 1,2),
    pts as (select crm_mover_name(name) person, extract(day from on_date)::int d, sum(points) h
              from crm_mover_points where not voided and on_date between m1 and m2 and crm_mover_name(name) is not null group by 1,2),
    cells as (select person,d,round(sum(h)*4)/4 h from (select person,d,h from hrs union all select person,d,h from pts) x group by 1,2),
    ppl as (select person from cells union select crm_mover_name(name) from crm_crew_access where active and crm_mover_name(name) is not null),
    rows as (select pp.person,
        (select coalesce(jsonb_object_agg(d,h),'{}') from cells c where c.person=pp.person) days,
        (select coalesce(round(sum(h)*4)/4,0) from hrs where hrs.person=pp.person) hours,
        (select coalesce(sum(h),0) from pts where pts.person=pp.person) extra,
        (select coalesce(bool_or(est),false) from hrs where hrs.person=pp.person) est
       from ppl pp where pp.person is not null)
    select jsonb_build_object('month',m1,'label',to_char(m1,'FMMonth YYYY'),'days',extract(day from m2)::int,
      'rows',coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object('total',r.hours+r.extra) order by r.hours+r.extra desc, r.person)
                       from rows r where not (r.person ~* gone and r.hours=0 and r.extra=0)),'[]'::jsonb)));
end $$;
grant execute on function public.crm_mover_sheet(jsonb) to authenticated;
