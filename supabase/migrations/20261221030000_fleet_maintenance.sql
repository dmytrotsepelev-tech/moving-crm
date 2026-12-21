-- Maintenance like Motive's: completed services carry Motive's service-note fields, service schedules per truck, and the truck's availability (in service / in shop / out of service) kept in the CRM.
alter table public.crm_fleet_service
  add column if not exists work_order text, add column if not exists engine_hours numeric, add column if not exists labor_cost numeric,
  add column if not exists part_cost numeric, add column if not exists tax numeric, add column if not exists currency text not null default 'USD',
  add column if not exists services jsonb not null default '[]'::jsonb, add column if not exists files jsonb not null default '[]'::jsonb;

create table if not exists public.crm_fleet_schedule (
  id uuid primary key default gen_random_uuid(), vehicle_id bigint not null, service text not null,
  every_miles numeric, every_days integer, every_hours numeric, start_on date, start_miles numeric,
  created_by text, created_at timestamptz not null default now(), removed_at timestamptz);
alter table public.crm_fleet_schedule enable row level security;

create table if not exists public.crm_fleet_avail (
  vehicle_id bigint primary key, status text not null check (status in ('in_service','in_shop','out_of_service')), note text,
  updated_by text, updated_at timestamptz not null default now());
alter table public.crm_fleet_avail enable row level security;

create or replace function public.crm_motive_maint(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  a text := coalesce(p->>'action',''); claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; who text; rid uuid; vid bigint;
begin
  if not public.crm_motive_signed_in() then raise exception 'Please sign in'; end if;
  select coalesce(nullif(u.name,''), u.email) into who from public.crm_users u join auth.users au on lower(au.email)=lower(u.email) where au.id=(claims->>'sub')::uuid limit 1;
  vid := nullif(p->>'vehicle_id','')::bigint;
  if vid is not null and not exists (select 1 from motive_records where kind='vehicles' and id=vid::text) then raise exception 'Unknown truck'; end if;

  if a='list' then
    return jsonb_build_object(
      'services', coalesce((select jsonb_agg(to_jsonb(s) order by s.done_on desc nulls last, s.created_at desc) from crm_fleet_service s where s.removed_at is null),'[]'::jsonb),
      'schedules', coalesce((select jsonb_agg(to_jsonb(s) order by s.vehicle_id, s.service) from crm_fleet_schedule s where s.removed_at is null),'[]'::jsonb),
      'avail', coalesce((select jsonb_object_agg(v.vehicle_id::text, to_jsonb(v)) from crm_fleet_avail v),'{}'::jsonb));

  elsif a='service_save' then
    if vid is null then raise exception 'Pick a vehicle.'; end if;
    if coalesce(jsonb_array_length(case when jsonb_typeof(p->'services')='array' then p->'services' else '[]'::jsonb end),0)=0 and nullif(trim(p->>'note'),'') is null
      then raise exception 'Pick a scheduled service or describe the work in Note.'; end if;
    if nullif(p->>'id','') is null then
      insert into crm_fleet_service(vehicle_id,truck,kind,done_on,odometer,engine_hours,cost,labor_cost,part_cost,tax,currency,work_order,note,services,files,vendor,created_by)
      values (vid, left(p->>'truck',80), left(coalesce(nullif(trim(p->>'kind'),''),'Service'),200), coalesce(nullif(p->>'done_on','')::date,(now() at time zone 'America/Los_Angeles')::date),
        nullif(p->>'odometer','')::numeric, nullif(p->>'engine_hours','')::numeric, nullif(p->>'cost','')::numeric, nullif(p->>'labor_cost','')::numeric,
        nullif(p->>'part_cost','')::numeric, nullif(p->>'tax','')::numeric, coalesce(nullif(p->>'currency',''),'USD'), left(p->>'work_order',120), left(p->>'note',2000),
        case when jsonb_typeof(p->'services')='array' then p->'services' else '[]'::jsonb end, case when jsonb_typeof(p->'files')='array' then p->'files' else '[]'::jsonb end,
        left(p->>'vendor',120), who) returning id into rid;
    else
      rid := (p->>'id')::uuid;
      update crm_fleet_service set vehicle_id=vid, truck=left(p->>'truck',80), kind=left(coalesce(nullif(trim(p->>'kind'),''),'Service'),200),
        done_on=coalesce(nullif(p->>'done_on','')::date,done_on), odometer=nullif(p->>'odometer','')::numeric, engine_hours=nullif(p->>'engine_hours','')::numeric,
        cost=nullif(p->>'cost','')::numeric, labor_cost=nullif(p->>'labor_cost','')::numeric, part_cost=nullif(p->>'part_cost','')::numeric, tax=nullif(p->>'tax','')::numeric,
        currency=coalesce(nullif(p->>'currency',''),'USD'), work_order=left(p->>'work_order',120), note=left(p->>'note',2000), vendor=left(p->>'vendor',120),
        services=case when jsonb_typeof(p->'services')='array' then p->'services' else services end, files=case when jsonb_typeof(p->'files')='array' then p->'files' else files end
      where id=rid and removed_at is null;
    end if;
    return jsonb_build_object('ok',true,'id',rid);

  elsif a='schedule_save' then
    if vid is null or nullif(trim(p->>'service'),'') is null then raise exception 'Pick a vehicle and name the service.'; end if;
    if nullif(p->>'every_miles','') is null and nullif(p->>'every_days','') is null and nullif(p->>'every_hours','') is null then raise exception 'Say how often: miles, days or engine hours.'; end if;
    if nullif(p->>'id','') is null then
      insert into crm_fleet_schedule(vehicle_id,service,every_miles,every_days,every_hours,start_on,start_miles,created_by)
      values (vid, left(trim(p->>'service'),120), nullif(p->>'every_miles','')::numeric, nullif(p->>'every_days','')::int, nullif(p->>'every_hours','')::numeric,
        nullif(p->>'start_on','')::date, nullif(p->>'start_miles','')::numeric, who) returning id into rid;
    else
      rid := (p->>'id')::uuid;
      update crm_fleet_schedule set vehicle_id=vid, service=left(trim(p->>'service'),120), every_miles=nullif(p->>'every_miles','')::numeric, every_days=nullif(p->>'every_days','')::int,
        every_hours=nullif(p->>'every_hours','')::numeric, start_on=nullif(p->>'start_on','')::date, start_miles=nullif(p->>'start_miles','')::numeric where id=rid and removed_at is null;
    end if;
    return jsonb_build_object('ok',true,'id',rid);

  elsif a='schedule_remove' then
    update crm_fleet_schedule set removed_at=now() where id=(p->>'id')::uuid; return jsonb_build_object('ok',true);

  elsif a='service_remove' then
    update crm_fleet_service set removed_at=now() where id=(p->>'id')::uuid; return jsonb_build_object('ok',true);

  elsif a='avail_save' then
    if vid is null or coalesce(p->>'status','') not in ('in_service','in_shop','out_of_service') then raise exception 'Pick a vehicle and a status.'; end if;
    insert into crm_fleet_avail(vehicle_id,status,note,updated_by,updated_at) values (vid,p->>'status',left(p->>'note',300),who,now())
      on conflict (vehicle_id) do update set status=excluded.status, note=excluded.note, updated_by=excluded.updated_by, updated_at=now();
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'Unknown action';
end $$;
revoke all on function public.crm_motive_maint(jsonb) from public, anon;
grant execute on function public.crm_motive_maint(jsonb) to authenticated;
