-- Crew events: work that is not a customer job (office work, warehouse delivery), planned on the Dispatch board and shown in the Crew App.
create table if not exists public.crm_crew_events(
  id uuid primary key default gen_random_uuid(),
  day date not null, title text not null, color text, start_min int not null check (start_min between 0 and 1439),
  duration_min int not null check (duration_min between 1 and 1440), reduce_capacity boolean not null default false,
  rate numeric, notes text, crew jsonb not null default '[]', created_by text, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), deleted_at timestamptz);
create index if not exists crm_crew_events_day on public.crm_crew_events(day) where deleted_at is null;
alter table public.crm_crew_events enable row level security;
revoke all on public.crm_crew_events from anon, authenticated;

create or replace function public.crm_crew_event(p jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare a text := coalesce(p->>'action','list'); w jsonb; e crm_crew_events; d1 date; d2 date;
begin
  w := crm_dispatch_who(a <> 'list');
  if a='list' then
    d1 := coalesce(nullif(p->>'from','')::date,(now() at time zone 'America/Los_Angeles')::date); d2 := coalesce(nullif(p->>'to','')::date,d1);
    return coalesce((select jsonb_agg(to_jsonb(x)-'deleted_at' order by x.day,x.start_min,x.title) from crm_crew_events x where x.deleted_at is null and x.day between d1 and d2),'[]'::jsonb);
  elsif a='save' then
    if coalesce(trim(p->>'title'),'')='' then raise exception 'Enter a title.'; end if;
    if jsonb_typeof(coalesce(p->'crew','[]'::jsonb))<>'array' then raise exception 'The crew list is not valid.'; end if;
    if nullif(p->>'id','') is null then
      insert into crm_crew_events(day,title,color,start_min,duration_min,reduce_capacity,rate,notes,crew,created_by)
      values ((p->>'day')::date,trim(p->>'title'),p->>'color',(p->>'start_min')::int,(p->>'duration_min')::int,coalesce((p->>'reduce_capacity')::boolean,false),
        nullif(p->>'rate','')::numeric,nullif(trim(p->>'notes'),''),coalesce(p->'crew','[]'::jsonb),w->>'name') returning * into e;
    else
      update crm_crew_events set day=(p->>'day')::date,title=trim(p->>'title'),color=p->>'color',start_min=(p->>'start_min')::int,duration_min=(p->>'duration_min')::int,
        reduce_capacity=coalesce((p->>'reduce_capacity')::boolean,false),rate=nullif(p->>'rate','')::numeric,notes=nullif(trim(p->>'notes'),''),crew=coalesce(p->'crew','[]'::jsonb),updated_at=now()
      where id=(p->>'id')::uuid and deleted_at is null returning * into e;
      if e.id is null then raise exception 'This event was removed.'; end if;
    end if;
    return to_jsonb(e)-'deleted_at';
  elsif a='delete' then
    update crm_crew_events set deleted_at=now(),updated_at=now() where id=(p->>'id')::uuid and deleted_at is null;
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'unknown action';
end $$;
revoke all on function public.crm_crew_event(jsonb) from public, anon;
grant execute on function public.crm_crew_event(jsonb) to authenticated;

-- Crew App: the next 14 days of events for the person who owns the link. The pay rate is left out.
create or replace function public.crm_crew_my_events(token uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare a public.crm_crew_access; t date := (now() at time zone 'America/Los_Angeles')::date;
begin
  select * into a from crm_crew_access where crm_crew_access.token=crm_crew_my_events.token and active;
  if not found then raise exception 'This crew link is not active. Ask the office for a new link.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'day',x.day,'title',x.title,'color',x.color,'start_min',x.start_min,'duration_min',x.duration_min,'notes',x.notes) order by x.day,x.start_min)
    from crm_crew_events x where x.deleted_at is null and x.day between t and t+14
      and exists(select 1 from jsonb_array_elements(x.crew) c where lower(trim(c->>'name'))=lower(trim(a.name)))),'[]'::jsonb);
end $$;
revoke all on function public.crm_crew_my_events(uuid) from public;
grant execute on function public.crm_crew_my_events(uuid) to anon, authenticated;
