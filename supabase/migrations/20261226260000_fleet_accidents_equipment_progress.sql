/* Fleet & GPS (Dec 26, 2026): accident reports, equipment list, and the day's jobs with what each truck has really done.
   Office: crm_fleet_book(p). Movers: crm_crew_incident(token, p). RLS on, no policies. Nothing here texts or emails anybody. */
create table if not exists public.crm_fleet_incident(
  id uuid primary key default gen_random_uuid(), num int generated always as identity (start with 1), op text unique, vehicle_id bigint, truck text, at timestamptz not null, driver text not null,
  kind text not null, place text, lat double precision, lon double precision, what text not null, injury boolean not null default false, drivable boolean not null default true,
  police boolean not null default false, police_no text, other jsonb not null default '{}', witness text, damage text, files jsonb not null default '[]',
  status text not null default 'new' check (status in ('new','review','claim','closed')), claim_no text, cost numeric, log jsonb not null default '[]',
  source text not null default 'office', created_by text, created_at timestamptz not null default now(), updated_by text, updated_at timestamptz not null default now(), removed_at timestamptz);
create table if not exists public.crm_fleet_asset(
  id uuid primary key default gen_random_uuid(), kind text not null, name text not null, tag text, qty int not null default 1 check (qty between 0 and 10000), place text, vehicle_id bigint, person text,
  status text not null default 'ok' check (status in ('ok','repair','lost','retired')), value numeric, bought_on date, rented_from text, return_by date, note text, files jsonb not null default '[]',
  log jsonb not null default '[]', created_by text, created_at timestamptz not null default now(), updated_by text, updated_at timestamptz not null default now(), removed_at timestamptz);
create table if not exists public.crm_fleet_place(q text primary key, lat double precision, lon double precision, m int, at timestamptz not null default now());
do $$ declare t text; begin
  foreach t in array array['crm_fleet_incident','crm_fleet_asset','crm_fleet_place'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop; end $$;
insert into public.crm_fleet_alert_rule(kind,sort,label,hint,is_on,notify,num,unit) values
 ('incident',0,'Accident reported','A mover or the office reported an accident',true,true,null,null),
 ('rental_due',13,'Rental has to go back','A rented truck or piece of equipment is due back within this many days',true,true,2,'days') on conflict (kind) do nothing;

create or replace function public.crm_fleet_incident_add(p jsonb, p_by text, p_source text) returns uuid language plpgsql security definer set search_path to 'public' as $f$
declare rid uuid; vid bigint := nullif(p->>'vehicle_id','')::bigint; tn text; o text := nullif(left(p->>'op',64),''); t timestamptz; k text := p->>'kind'; drv text := left(coalesce(nullif(trim(p->>'driver'),''),p_by),80); begin
  if o is not null then select id into rid from crm_fleet_incident where op=o; if found then return rid; end if; end if;
  if vid is not null then select 'Truck '||number into tn from motive_vehicles where id=vid; if tn is null then raise exception 'Unknown truck'; end if;
  else tn := left(nullif(trim(p->>'truck'),''),80); if tn is null then raise exception 'Pick the truck first.'; end if; end if;
  if coalesce(k,'') not in ('Hit another vehicle','Another vehicle hit us','Hit property','Injury','Theft','Breakdown','Other') then raise exception 'Say what kind of accident it was.'; end if;
  if nullif(trim(p->>'what'),'') is null then raise exception 'Say what happened.'; end if;
  if length(p::text)>40000 then raise exception 'This report is too long.'; end if;
  t := least(coalesce(nullif(p->>'at','')::timestamptz,now()),now());
  insert into crm_fleet_incident(op,vehicle_id,truck,at,driver,kind,place,lat,lon,what,injury,drivable,police,police_no,other,witness,damage,files,source,created_by,updated_by)
  values (o,vid,tn,t,drv,k,left(p->>'place',300),nullif(p->>'lat','')::float8,nullif(p->>'lon','')::float8,left(trim(p->>'what'),4000),coalesce((p->>'injury')::boolean,false) or k='Injury',coalesce((p->>'drivable')::boolean,true),coalesce((p->>'police')::boolean,false),left(p->>'police_no',60),
    case when jsonb_typeof(p->'other')='object' then p->'other' else '{}'::jsonb end,left(p->>'witness',1000),left(p->>'damage',2000),case when jsonb_typeof(p->'files')='array' then p->'files' else '[]'::jsonb end,p_source,p_by,p_by) returning id into rid;
  perform crm_fleet_alert_add('incident','incident:'||rid,vid,t,tn||': '||lower(left(k,1))||substr(k,2)||' ('||drv||')',left(trim(p->>'what'),300)||case when coalesce((p->>'injury')::boolean,false) or k='Injury' then '. Someone may be hurt.' else '' end,'high');
  return rid;
end $f$;

/* first arrival near a point and the last time the truck left it, that day */
create or replace function public.crm_fleet_near(vid bigint, la double precision, lo double precision, m int, t1 timestamptz, t2 timestamptz) returns jsonb language sql stable security definer set search_path to 'public' as $f$
  with pt as (select located_at t, 6371000*2*asin(least(1,sqrt(power(sin(radians(l.lat-la)/2),2)+cos(radians(la))*cos(radians(l.lat))*power(sin(radians(l.lon-lo)/2),2))))<=m ins, coalesce(speed,0) sp
      from motive_locations l where vehicle_id=vid and located_at>=t1 and located_at<t2 and l.lat is not null),
  a as (select min(t) filter (where ins and sp<=3) i, max(t) filter (where ins) l from pt)
  select case when i is null then null else jsonb_build_object('in',i,'out',(select min(t) from pt where t>a.l)) end from a $f$;

/* a job's addresses in driving order, each written out in full */
create or replace function public.crm_fleet_job_stops(o crm_opportunities) returns table(n int, k text, q text) language sql stable set search_path to 'public' as $f$
  with r as (select 0 n, 'Pickup' k, o.origin_address a, o.origin_city c, o.origin_zip z, o.extra->'stops'->'origin'->>'state' s
    union all select t.i::int, case when t.m->>'type'='PickUp' then 'Pickup' else 'Drop off' end, t.m->>'address', t.m->>'city', t.m->>'zip', t.m->>'state' from jsonb_array_elements(case when jsonb_typeof(o.extra->'stops'->'mid')='array' then o.extra->'stops'->'mid' else '[]'::jsonb end) with ordinality t(m,i)
    union all select 1000, 'Delivery', o.dest_address, o.dest_city, o.dest_zip, o.extra->'stops'->'dest'->>'state')
  select n, k, case when a ~ ',.*\d{5}\s*$' then trim(a) else concat_ws(', ',nullif(trim(a),''),nullif(trim(c),''),trim(coalesce(nullif(s,''),'California')||' '||coalesce(z,''))) end from r where nullif(trim(coalesce(a,'')),'') is not null $f$;

create or replace function public.crm_fleet_book(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me crm_users; action text := p->>'action'; tz text := 'America/Los_Angeles'; rid uuid; vid bigint := nullif(p->>'vehicle_id','')::bigint;
  d date; t1 timestamptz; t2 timestamptz; i crm_fleet_incident; a crm_fleet_asset; ch text; tn text; begin
  if not crm_motive_signed_in() then raise exception 'Please sign in'; end if;
  select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email) where au.id=(claims->>'sub')::uuid and u.active limit 1;

  if action='incidents' then
    return coalesce((select jsonb_agg((to_jsonb(x)-'op') order by x.at desc) from crm_fleet_incident x where removed_at is null),'[]'::jsonb);
  elsif action='incident_add' then return jsonb_build_object('id',crm_fleet_incident_add(p,me.name,'office'));
  elsif action='incident_save' then
    select * into i from crm_fleet_incident where id=(p->>'id')::uuid and removed_at is null; if not found then raise exception 'This report is gone.'; end if;
    if coalesce(p->>'status','') not in ('new','review','claim','closed') then raise exception 'Pick a status.'; end if;
    if nullif(trim(p->>'what'),'') is null then raise exception 'Say what happened.'; end if;
    update crm_fleet_incident set status=p->>'status', what=left(trim(p->>'what'),4000), place=left(p->>'place',300), police=coalesce((p->>'police')::boolean,false), police_no=left(p->>'police_no',60), injury=coalesce((p->>'injury')::boolean,false),
      other=case when jsonb_typeof(p->'other')='object' then p->'other' else other end, witness=left(p->>'witness',1000), damage=left(p->>'damage',2000), claim_no=left(p->>'claim_no',80), cost=nullif(p->>'cost','')::numeric,
      files=case when jsonb_typeof(p->'files')='array' then p->'files' else files end, updated_by=me.name, updated_at=now(),
      log = log || case when p->>'status'<>i.status or nullif(trim(p->>'add'),'') is not null then jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text',concat_ws('. ',case when p->>'status'<>i.status then 'Marked '||case p->>'status' when 'new' then 'new' when 'review' then 'under review' when 'claim' then 'insurance claim open' else 'closed' end end,nullif(left(trim(p->>'add'),1000),'')))) else '[]'::jsonb end where id=i.id;
    return jsonb_build_object('id',i.id);
  elsif action='incident_remove' then
    if me.role is distinct from 'admin' then raise exception 'Only an admin can do this.'; end if;
    update crm_fleet_incident set removed_at=now(), updated_by=me.name where id=(p->>'id')::uuid; return '{"ok":true}'::jsonb;

  elsif action='assets' then
    return coalesce((select jsonb_agg(to_jsonb(x)||jsonb_build_object('number',v.number,'lat',v.last_lat,'lon',v.last_lon) order by x.kind,x.name) from crm_fleet_asset x left join motive_vehicles v on v.id=x.vehicle_id where x.removed_at is null),'[]'::jsonb);
  elsif action='asset_save' then
    if nullif(trim(p->>'name'),'') is null then raise exception 'Give it a name.'; end if; if nullif(trim(p->>'kind'),'') is null then raise exception 'Say what it is.'; end if;
    if coalesce(p->>'status','ok') not in ('ok','repair','lost','retired') then raise exception 'Pick a condition.'; end if;
    if vid is not null then select 'Truck '||number into tn from motive_vehicles where id=vid; if tn is null then raise exception 'Unknown truck'; end if; end if;
    tn := coalesce(tn,nullif(left(trim(p->>'person'),80),''),nullif(left(trim(p->>'place'),120),''),'Not said');
    if nullif(p->>'id','') is null then
      insert into crm_fleet_asset(kind,name,created_by) values (left(trim(p->>'kind'),40),left(trim(p->>'name'),120),me.name) returning * into a; ch := 'Added. With: '||tn;
    else select * into a from crm_fleet_asset where id=(p->>'id')::uuid and removed_at is null; if not found then raise exception 'This item is gone.'; end if;
      ch := nullif(concat_ws('. ',case when (a.vehicle_id,nullif(a.person,''),nullif(a.place,'')) is distinct from (vid,nullif(trim(p->>'person'),''),nullif(trim(p->>'place'),'')) then 'Moved to: '||tn end,
        case when a.status<>coalesce(p->>'status','ok') then 'Condition: '||case p->>'status' when 'ok' then 'good' when 'repair' then 'needs repair' when 'lost' then 'lost' else 'retired' end end, case when a.qty<>coalesce(nullif(p->>'qty','')::int,1) then 'Count '||a.qty||' to '||(p->>'qty') end),''); end if;
    update crm_fleet_asset set kind=left(trim(p->>'kind'),40), name=left(trim(p->>'name'),120), tag=left(p->>'tag',80), qty=coalesce(nullif(p->>'qty','')::int,1), vehicle_id=vid, person=nullif(left(trim(p->>'person'),80),''), place=nullif(left(trim(p->>'place'),120),''), status=coalesce(p->>'status','ok'),
      value=nullif(p->>'value','')::numeric, bought_on=nullif(p->>'bought_on','')::date, rented_from=nullif(left(trim(p->>'rented_from'),120),''), return_by=nullif(p->>'return_by','')::date, note=left(p->>'note',1000), files=case when jsonb_typeof(p->'files')='array' then p->'files' else files end,
      log=log||case when ch is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text',ch)) end, updated_by=me.name, updated_at=now() where id=a.id;
    return jsonb_build_object('id',a.id);
  elsif action='asset_remove' then update crm_fleet_asset set removed_at=now(), updated_by=me.name where id=(p->>'id')::uuid; return '{"ok":true}'::jsonb;

  elsif action='place_save' then
    /* where an address is, found once by the office's browser and kept */
    insert into crm_fleet_place(q,lat,lon,m) select left(lower(trim(z->>'q')),300),nullif(z->>'lat','')::float8,nullif(z->>'lon','')::float8,nullif(z->>'m','')::int from jsonb_array_elements(p->'rows') z where nullif(trim(z->>'q'),'') is not null and coalesce(abs((z->>'lat')::float8),0)<=90 and coalesce(abs((z->>'lon')::float8),0)<=180
      on conflict (q) do update set lat=excluded.lat, lon=excluded.lon, m=excluded.m, at=now(); return '{"ok":true}'::jsonb;
  elsif action='progress' then
    d := coalesce(nullif(p->>'day','')::date,(now() at time zone tz)::date); t1 := (d::timestamp + interval '4 hours') at time zone tz; t2 := least(now(),((d+1)::timestamp + interval '4 hours') at time zone tz);
    return jsonb_build_object('day',d,'jobs',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'quote',o.quote_number,'customer',o.customer_name,'crew',o.crew_names,'trucks',o.truck_names,'window',o.extra->>'arrival_window','start_hr',o.extra->>'start_hr','est_hours',o.est_hours,'status',o.status,'legs',o.extra->'legs'->'legs',
        'stops',(select jsonb_agg(jsonb_build_object('q',s.q,'kind',s.k,'lat',pl.lat,'lon',pl.lon,'known',pl.q is not null) order by s.n) from crm_fleet_job_stops(o) s left join crm_fleet_place pl on pl.q=left(lower(s.q),300)),
        'vehicles',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'number',v.number,'lat',v.last_lat,'lon',v.last_lon,'speed',v.last_speed,'at',v.last_located_at,
            'moved',(select min(l.located_at) from motive_locations l where l.vehicle_id=v.id and l.located_at>=t1 and l.located_at<t2 and l.speed>5),
            'stops',(select jsonb_agg(case when pl.lat is not null then crm_fleet_near(v.id,pl.lat,pl.lon,pl.m,t1,t2) end order by s.n) from crm_fleet_job_stops(o) s left join crm_fleet_place pl on pl.q=left(lower(s.q),300))) order by v.number)
          from motive_vehicles v where crm_fleet_truck_match(o.truck_names,v.number)),'[]'::jsonb)) order by nullif(o.extra->>'start_hr','')::numeric nulls last, o.quote_number)
      from crm_opportunities o where o.service_date=d and o.status in ('booked','completed') and coalesce(o.extra->>'test','')<>'true'),'[]'::jsonb));
  end if;
  raise exception 'Unknown action';
end $f$;

/* movers' phone page */
create or replace function public.crm_crew_incident(token uuid, p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare a crm_crew_access; f jsonb; begin
  select * into a from crm_crew_access c where c.token=crm_crew_incident.token and c.active;
  if not found then raise exception 'This crew link is not active. Ask the office for a new link.'; end if;
  if (select count(*) from crm_fleet_incident where created_by=a.name and created_at>now()-interval '1 day')>=10 then raise exception 'Too many reports today. Call the office.'; end if;
  for f in select z from jsonb_path_query(p,'$.**.path') z loop if f#>>'{}' !~ '^fleet/crew/[\w./-]+$' then raise exception 'Bad picture'; end if; end loop;
  return jsonb_build_object('id',crm_fleet_incident_add(p-'driver',a.name,'crew'));
end $f$;

create or replace function public.crm_fleet_rental_scan() returns void language plpgsql security definer set search_path to 'public' as $f$
declare x record; n numeric; today date := (now() at time zone 'America/Los_Angeles')::date; begin
  select num into n from crm_fleet_alert_rule where kind='rental_due' and is_on; if not found then return; end if;
  for x in select * from crm_fleet_asset where removed_at is null and return_by is not null and status<>'retired' and return_by<=today+coalesce(n,2)::int loop
    perform crm_fleet_alert_add('rental_due','rental:'||x.id||':'||x.return_by,x.vehicle_id,now(),x.name||case when x.return_by<today then ' is past its return date' else ' has to go back '||case when x.return_by=today then 'today' else to_char(x.return_by,'Mon FMDD') end end,concat_ws(', ',case when x.rented_from is not null then 'Rented from '||x.rented_from end,x.person,x.place),case when x.return_by<=today then 'high' else 'medium' end);
  end loop; end $f$;

revoke all on function public.crm_fleet_incident_add(jsonb,text,text), public.crm_fleet_near(bigint,double precision,double precision,int,timestamptz,timestamptz), public.crm_fleet_job_stops(crm_opportunities), public.crm_fleet_book(jsonb), public.crm_crew_incident(uuid,jsonb), public.crm_fleet_rental_scan() from public, anon, authenticated;
grant execute on function public.crm_fleet_book(jsonb) to authenticated;
grant execute on function public.crm_crew_incident(uuid,jsonb) to anon, authenticated;
select cron.schedule('crm-fleet-rentals','5 15 * * *','select public.crm_fleet_rental_scan()');
