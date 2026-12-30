-- Movers see a job only after Publish (Daniel, 2026-12-27).
-- Publish keeps a snapshot of who is on each job of that day. The crew app shows a mover only the jobs
-- they were on at the last Publish, so a later change on the board needs Publish again.
-- A job the crew already started, or a completed one, always stays visible.
alter table public.crm_dispatch_days add column if not exists published_crew jsonb;

create or replace function public.crm_dispatch_crew_snapshot(d date) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_object_agg(o.id::text, (select coalesce(jsonb_agg(distinct lower(trim(c))),'[]'::jsonb)
      from unnest(string_to_array(o.crew_names,',')) c where trim(c)<>'')),'{}'::jsonb)
  from crm_opportunities o where o.service_date=d and o.status in ('booked','completed') and coalesce(trim(o.crew_names),'')<>''
$$;

create or replace function public.crm_dispatch_published_trg() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  new.published_crew := case when new.published_at is null then null else crm_dispatch_crew_snapshot(new.day) end;
  return new;
end $$;
drop trigger if exists crm_dispatch_published on public.crm_dispatch_days;
create trigger crm_dispatch_published before update of published_at on public.crm_dispatch_days
  for each row execute function public.crm_dispatch_published_trg();

update public.crm_dispatch_days set published_crew = public.crm_dispatch_crew_snapshot(day) where published_at is not null and published_crew is null;

create or replace function public.crm_crew_can_see(o public.crm_opportunities, who text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select o.status='completed'
    or exists (select 1 from crm_dispatch_days d where d.day=o.service_date and d.published_at is not null
                 and coalesce(d.published_crew->(o.id::text),'[]'::jsonb) ? lower(trim(who)))
    or exists (select 1 from crm_crew_log l where l.opp_id=o.id and not l.voided and l.kind<>'confirm')
$$;

revoke all on function public.crm_dispatch_crew_snapshot(date), public.crm_dispatch_published_trg(), public.crm_crew_can_see(public.crm_opportunities,text) from public, anon, authenticated;
grant execute on function public.crm_dispatch_crew_snapshot(date), public.crm_dispatch_published_trg(), public.crm_crew_can_see(public.crm_opportunities,text) to service_role;

-- the two places where the crew app picks jobs
do $do$
declare s text; n text; a1 text := 'where o.status in (''booked'',''completed'') and o.service_date between today-1 and today+7';
  a2 text := 'and o.status in (''booked'',''completed'') and o.service_date between today-2 and today+7';
begin
  select replace(pg_get_functiondef('public.crm_crew(uuid,text,jsonb)'::regprocedure),chr(13),'') into s;
  if s like '%crm_crew_can_see%' then return; end if;
  if strpos(s,a1)=0 or strpos(s,a2)=0 then raise exception 'crm_crew changed: job filters not found'; end if;
  n := replace(replace(s,a1,a1||' and crm_crew_can_see(o,a.name)'),a2,a2||' and crm_crew_can_see(o,a.name)');
  execute n;
end $do$;
