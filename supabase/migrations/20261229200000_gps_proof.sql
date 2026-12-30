-- GPS proof of service (edge function gps-proof): which job is next, Motive's trip log and the positions for its window. Server only.
create or replace function public.crm_gps_proof_todo(p_quote integer default null) returns jsonb language sql stable security definer set search_path to 'public' as $$
  with t as (select (now() at time zone 'America/Los_Angeles')::date d),
  j as (select o.*, b.note bn, b.at bat,
      md5('1'||o.service_date||coalesce(o.truck_names,'')||coalesce(o.customer_name,'')||coalesce((select string_agg(s.k||s.q,'|' order by s.n) from crm_fleet_job_stops(o) s),'')
        ||coalesce((select string_agg(f->>'path',',' order by f->>'path') from jsonb_array_elements(case when jsonb_typeof(o.extra->'files')='array' then o.extra->'files' else '[]' end) f where f->>'category'='Motive'),'')
        ||case when o.service_date>=t.d-5 then t.d::text else '' end) h
    from crm_opportunities o cross join t left join crm_job_backup b on b.opp_id=o.id and b.kind='proof' and b.ref='proof'
    where o.status in ('booked','completed','closed') and o.service_date>=date '2025-05-18' and o.service_date<t.d and coalesce(o.customer_name,'') !~* '\mtest\M' and coalesce(o.extra->>'test','')<>'true'
      and (p_quote is null or o.quote_number=p_quote)
      -- the nightly job record draws its map first; this then replaces it
      and (p_quote is not null or o.service_date<t.d-3 or not exists (select 1 from motive_vehicles v where crm_fleet_truck_match(o.truck_names,v.number)) or exists (select 1 from crm_job_backup g where g.opp_id=o.id and g.kind='gps')))
  select jsonb_build_object('id',id,'quote',quote_number,'customer',customer_name,'date',service_date,'day0',extract(epoch from service_date::timestamp at time zone 'America/Los_Angeles')::bigint,'hash',h,
    'trucks',coalesce((select jsonb_agg(v.number) from motive_vehicles v where crm_fleet_truck_match(j.truck_names,v.number)),'[]'),
    'stops',coalesce((select jsonb_agg(jsonb_build_object('k',s.k,'q',s.q,'lat',p.lat,'lon',p.lon,'known',p.q is not null) order by s.n) from crm_opportunities o2, crm_fleet_job_stops(o2) s left join crm_fleet_place p on p.q=left(lower(trim(s.q)),300) where o2.id=j.id),'[]'),
    'shots',coalesce((select jsonb_agg(jsonb_build_object('path',f->>'path','at',f->>'at')) from jsonb_array_elements(case when jsonb_typeof(extra->'files')='array' then extra->'files' else '[]' end) f where f->>'category'='Motive' and f->>'path' is not null and coalesce(f->>'bucket','crm-files')='crm-files'),'[]'),
    'old',coalesce((select jsonb_agg(f->>'path') from jsonb_array_elements(case when jsonb_typeof(extra->'files')='array' then extra->'files' else '[]' end) f where f->>'path' like '%/record/gps-truck%'),'[]'))
  from j where p_quote is not null or bn is null or (bn like 'started %' and bat<now()-interval '3 hours') or (bn not like 'started %' and split_part(bn,' ',1)<>h) or (bn like '% none: address lookup failed' and bat<now()-interval '1 day')
  order by service_date desc, quote_number limit 1 $$;

create or replace function public.crm_gps_proof_trips(p_day date) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('v',vehicle_id,'s',s,'e',e,'d',d,'la',la,'lo',lo,'mi',mi) order by s),'[]') from (
    select distinct on (vehicle_id, at) vehicle_id, extract(epoch from at)::bigint s, extract(epoch from (data->>'end_time')::timestamptz)::bigint e, data->>'destination' d, (data->>'destination_lat')::float8 la, (data->>'destination_lon')::float8 lo,
      coalesce(substring(data->>'distance' from '[\d.]+')::numeric,0) mi
    from motive_records where kind='driving_periods' and at>=p_day::timestamp at time zone 'America/Los_Angeles' and at<(p_day+6)::timestamp at time zone 'America/Los_Angeles' and nullif(data->>'end_time','') is not null and nullif(data->>'destination_lat','') is not null
    order by vehicle_id, at, updated_at desc) x $$;

create or replace function public.crm_gps_proof_points(p_vehicle bigint, p_from bigint, p_to bigint) returns jsonb language sql stable security definer set search_path to 'public' as $$
  with p as (select lat, lon, located_at, coalesce(speed,0) sp, row_number() over (order by located_at) rn, count(*) over () n from motive_locations where vehicle_id=p_vehicle and lat is not null and abs(lat)>1 and abs(lon)>1 and located_at between to_timestamp(p_from) and to_timestamp(p_to))
  select coalesce(jsonb_agg(jsonb_build_array(round(lat::numeric,5),round(lon::numeric,5),extract(epoch from located_at)::bigint,round(sp::numeric)) order by located_at),'[]') from p where n<=4000 or rn % ceil(n/4000.0)::int=0 or rn=n $$;

revoke all on function public.crm_gps_proof_todo(integer), public.crm_gps_proof_trips(date), public.crm_gps_proof_points(bigint,bigint,bigint) from public, anon, authenticated;
grant execute on function public.crm_gps_proof_todo(integer), public.crm_gps_proof_trips(date), public.crm_gps_proof_points(bigint,bigint,bigint) to service_role;
