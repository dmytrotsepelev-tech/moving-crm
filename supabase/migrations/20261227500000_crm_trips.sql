/* Trips (Dispatch, Trips tab): group long distance jobs into one trip with trucks, drivers and dates. */
create table if not exists public.crm_trips(
  id uuid primary key default gen_random_uuid(), sm_id text unique, name text not null, branch text default 'San Diego', route text default '',
  capacity numeric, departure_date date, departure_hr numeric, return_date date, return_hr numeric, notes text default '',
  trucks jsonb not null default '[]', drivers jsonb not null default '[]', mileage_out numeric, mileage_in numeric,
  active boolean not null default true, deleted boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by text);
create table if not exists public.crm_trip_jobs(
  opp_id uuid primary key references public.crm_opportunities(id) on delete cascade,
  trip_id uuid not null references public.crm_trips(id) on delete cascade, sort int not null default 0, added_at timestamptz not null default now(), added_by text);
create index if not exists crm_trip_jobs_trip on public.crm_trip_jobs(trip_id);
alter table public.crm_trips enable row level security;
alter table public.crm_trip_jobs enable row level security;
revoke all on public.crm_trips, public.crm_trip_jobs from anon, authenticated;

create or replace function public.crm_trips(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare a text := coalesce(p->>'a','list'); w jsonb := crm_dispatch_who(a <> 'list'); me text := w->>'name'; tid uuid := nullif(p->>'id','')::uuid; oid uuid := nullif(p->>'opp','')::uuid; k text;
begin
  if a = 'save' then
    if coalesce(trim(p->>'name'),'') = '' then raise exception 'Give the trip a name'; end if;
    if nullif(p->>'departure_date','') is null or nullif(p->>'return_date','') is null then raise exception 'Pick the departure and return dates'; end if;
    if (p->>'return_date')::date < (p->>'departure_date')::date then raise exception 'The return date is before the departure date'; end if;
    if tid is null then
      insert into crm_trips(name) values (left(trim(p->>'name'),120)) returning id into tid;
    end if;
    update crm_trips set name=left(trim(p->>'name'),120), branch=left(coalesce(nullif(p->>'branch',''),'San Diego'),80), route=left(coalesce(p->>'route',''),200),
      capacity=nullif(p->>'capacity','')::numeric, departure_date=(p->>'departure_date')::date, departure_hr=nullif(p->>'departure_hr','')::numeric,
      return_date=(p->>'return_date')::date, return_hr=nullif(p->>'return_hr','')::numeric, notes=left(coalesce(p->>'notes',''),4000),
      trucks=case when jsonb_typeof(p->'trucks')='array' then p->'trucks' else trucks end, drivers=case when jsonb_typeof(p->'drivers')='array' then p->'drivers' else drivers end,
      mileage_out=nullif(p->>'mileage_out','')::numeric, mileage_in=nullif(p->>'mileage_in','')::numeric, updated_at=now(), updated_by=me
     where id=tid and not deleted;
    if not found then raise exception 'That trip was not found'; end if;
  elsif a = 'active' then
    update crm_trips set active=coalesce((p->>'on')::boolean,true), updated_at=now(), updated_by=me where id=tid and not deleted;
  elsif a = 'delete' then
    delete from crm_trip_jobs where trip_id=tid;
    update crm_trips set deleted=true, updated_at=now(), updated_by=me where id=tid;
  elsif a = 'assign' then
    if not exists (select 1 from crm_trips where id=tid and not deleted) then raise exception 'That trip was not found'; end if;
    insert into crm_trip_jobs(opp_id,trip_id,sort,added_by) values (oid,tid,(select coalesce(max(sort),0)+1 from crm_trip_jobs where trip_id=tid),me)
      on conflict (opp_id) do update set trip_id=excluded.trip_id, sort=excluded.sort, added_at=now(), added_by=excluded.added_by;
  elsif a = 'unassign' then
    delete from crm_trip_jobs where opp_id=oid;
  elsif a = 'order' then
    update crm_trip_jobs j set sort=x.o from (select v::uuid id, o from jsonb_array_elements_text(p->'opps') with ordinality t(v,o)) x where j.opp_id=x.id and j.trip_id=tid;
  elsif a = 'confirm' then
    k := case p->>'k' when 'pu' then 'pu_conf' when 'de' then 'de_conf' end;
    if k is null then raise exception 'Unknown date'; end if;
    update crm_opportunities set extra = coalesce(extra,'{}'::jsonb) || jsonb_build_object('spread',
        case when nullif(p->>'date','') is null then coalesce(extra->'spread','{}'::jsonb) - k else coalesce(extra->'spread','{}'::jsonb) || jsonb_build_object(k,((p->>'date')::date)::text) end)
      where id=oid;
  elsif a <> 'list' then raise exception 'Unknown action';
  end if;
  return jsonb_build_object('id',tid,'trips',(select coalesce(jsonb_agg(to_jsonb(t) - 'deleted' - 'sm_id' order by t.departure_date desc nulls last, t.created_at desc),'[]'::jsonb) from crm_trips t where not t.deleted),
    'jobs',(select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'quote',o.quote_number,'customer',o.customer_name,'status',o.status,'volume',o.volume,'date',o.service_date,'move_type',o.move_type,
        'balance',coalesce(o.actual_total,o.est_total,0)-coalesce(o.payments_total,0),'total',coalesce(o.actual_total,o.est_total),'from',concat_ws(', ',nullif(o.origin_city,''),nullif(o.extra#>>'{stops,origin,state}','')),'to',concat_ws(', ',nullif(o.dest_city,''),nullif(o.extra#>>'{stops,dest,state}','')),
        'spread',coalesce(o.extra->'spread','{}'::jsonb),'trip',j.trip_id,'sort',j.sort) order by o.service_date, o.quote_number),'[]'::jsonb)
      from crm_opportunities o left join crm_trip_jobs j on j.opp_id=o.id
      where j.opp_id is not null or (o.status='booked' and (o.move_type ~* 'inter|intra|long' or coalesce((o.extra#>>'{spread,on}')::boolean,false)))),
    'res',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'kind',r.kind,'name',r.name,'type',r.crew_type,'cap',r.attrs->'cap','trip',r.attrs->'trip','phone',r.attrs->>'phone') order by r.name),'[]'::jsonb) from crm_dispatch_resources r where r.active));
end $f$;
revoke all on function public.crm_trips(jsonb) from public, anon;
grant execute on function public.crm_trips(jsonb) to authenticated, service_role;

/* the trips Smart Moving has now, copied once */
insert into public.crm_trips(sm_id,name,branch,route,capacity,departure_date,departure_hr,return_date,return_hr,notes,drivers,active,updated_by)
select t->>'id', t->>'name', coalesce(t->>'branchName','San Diego'), coalesce(t->>'route',''), nullif(t->>'capacity','')::numeric, to_date(t->>'departureDate','YYYYMMDD'), nullif(t->>'departureTimeOfDay','')::numeric,
  to_date(t->>'returnDate','YYYYMMDD'), nullif(t->>'returnTimeOfDay','')::numeric, coalesce(t->>'notes',''),
  coalesce((select jsonb_agg(jsonb_build_object('name',d->>'driverName','phone',d->>'driverPhone')) from jsonb_array_elements(case when jsonb_typeof(t->'driverAssignments')='array' then t->'driverAssignments' else '[]'::jsonb end) d),'[]'::jsonb),
  coalesce((t->>'isActive')::boolean,true), 'Smart Moving'
from public.sm_reference s, jsonb_array_elements(s.data->'trips') t where s.kind='smd_trips' on conflict (sm_id) do nothing;
