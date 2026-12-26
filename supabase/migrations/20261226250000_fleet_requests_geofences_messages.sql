/* Fleet & GPS, more of Motive inside the CRM (Dec 26, 2026):
   1. dash cam videos and live pictures asked for from the CRM (crm_fleet_motive_req, sent by the edge function motive-act)
   2. geofences: add, change, switch off, visits worked out from the trucks' own GPS points, arrive/leave alerts
   3. messages between the office and the movers' phone page, or to the Motive Driver app
   4. a live location link for one truck with an end time (track.html)
   Office: crm_fleet3(p). Movers: crm_crew_msg(token, action, p). Public link: crm_truck_share(token). RLS on, no policies. */
create table if not exists public.crm_fleet_motive_req(
  id uuid primary key default gen_random_uuid(), op text unique, kind text not null check (kind in ('timeline','video','image','geo_add','geo_edit','message')),
  vehicle_id bigint, p jsonb not null default '{}', status text not null default 'queued' check (status in ('queued','working','waiting','done','failed')),
  result jsonb not null default '{}', error text, note text, by text, at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists crm_fleet_motive_req_at on public.crm_fleet_motive_req(at desc);
create table if not exists public.crm_fleet_geo(
  id uuid primary key default gen_random_uuid(), motive_id bigint unique, name text not null, category text not null default 'Uncategorized', address text, note text,
  points jsonb, lat double precision, lon double precision, radius int, active boolean not null default true, on_enter boolean not null default false, on_exit boolean not null default false,
  edited boolean not null default false, updated_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (points is not null or (lat is not null and lon is not null and radius is not null)));
create table if not exists public.crm_fleet_msg(
  id bigint generated always as identity primary key, op text unique, person text not null, from_office boolean not null, body text not null, by text,
  at timestamptz not null default now(), read_at timestamptz, via text not null default 'crew' check (via in ('crew','motive')), req uuid);
create index if not exists crm_fleet_msg_p on public.crm_fleet_msg(person, at desc);
create table if not exists public.crm_fleet_share(
  token uuid primary key default gen_random_uuid(), vehicle_id bigint not null, until timestamptz not null, note text, by text, created_at timestamptz not null default now(),
  stopped_at timestamptz, opens int not null default 0, last_open timestamptz);
do $$ declare t text; begin
  foreach t in array array['crm_fleet_motive_req','crm_fleet_geo','crm_fleet_msg','crm_fleet_share'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop; end $$;
insert into public.crm_fleet_alert_rule(kind,sort,label,hint,is_on,notify,num,unit) values
 ('geofence',12,'Geofence arrivals and departures','Only for geofences where you ticked arrive or leave',true,true,null,null) on conflict (kind) do nothing;

/* asks the edge function to send one saved request to Motive */
create or replace function public.crm_fleet_motive_send(p_kind text, p_vid bigint, p jsonb, p_by text, p_op text default null, p_note text default null) returns uuid
language plpgsql security definer set search_path to 'public' as $f$
declare rid uuid; begin
  insert into crm_fleet_motive_req(op,kind,vehicle_id,p,by,note) values (nullif(left(p_op,64),''),p_kind,p_vid,p,p_by,left(p_note,300)) on conflict (op) do nothing returning id into rid;
  if rid is null then select id into rid from crm_fleet_motive_req where op=left(p_op,64); return rid; end if;
  perform net.http_post(url:='https://bkymlwbzrfsqdgpiyeed.supabase.co/functions/v1/motive-act', body:=jsonb_build_object('id',rid),
    headers:=jsonb_build_object('Content-Type','application/json','x-sync-token',(select value from sm_private_settings where name='MOTIVE_SYNC_TOKEN')), timeout_milliseconds:=100000);
  return rid; end $f$;
create or replace function public.crm_fleet_motive_tick() returns void language plpgsql security definer set search_path to 'public' as $f$
begin
  if exists (select 1 from crm_fleet_motive_req where status in ('queued','working','waiting') and at>now()-interval '8 days') then
    perform net.http_post(url:='https://bkymlwbzrfsqdgpiyeed.supabase.co/functions/v1/motive-act', body:='{"tick":true}'::jsonb,
      headers:=jsonb_build_object('Content-Type','application/json','x-sync-token',(select value from sm_private_settings where name='MOTIVE_SYNC_TOKEN')), timeout_milliseconds:=140000);
  end if; end $f$;

/* geofences made in Motive show up in the CRM too; ones changed in the CRM keep the CRM's version */
create or replace function public.crm_fleet_geo_pull() returns void language sql security definer set search_path to 'public' as $f$
  insert into crm_fleet_geo(motive_id,name,category,address,note,points,active,updated_by)
  select r.id::bigint, coalesce(nullif(trim(r.data->>'name'),''),'Geofence'), coalesce(r.data->>'category','Uncategorized'), r.data->>'address', r.data->>'description', r.data->'location_points', coalesce(r.data->>'status','active')='active','Motive'
    from motive_records r where r.kind='geofences' and r.id ~ '^\d+$' and jsonb_typeof(r.data->'location_points')='array' and jsonb_array_length(r.data->'location_points')>2
  on conflict (motive_id) do update set name=excluded.name, category=excluded.category, address=excluded.address, points=excluded.points, active=excluded.active, updated_at=now()
    where not crm_fleet_geo.edited and (crm_fleet_geo.name,crm_fleet_geo.category,crm_fleet_geo.points,crm_fleet_geo.active) is distinct from (excluded.name,excluded.category,excluded.points,excluded.active) $f$;

create or replace function public.crm_fleet_geo_poly(pts jsonb) returns polygon language sql immutable set search_path to 'public' as $f$
  select ('('||string_agg('('||(z->>'lon')||','||(z->>'lat')||')',',' order by o)||')')::polygon from jsonb_array_elements(pts) with ordinality t(z,o) $f$;

/* when each truck was inside a geofence, from its GPS points. Short GPS jumps out of the fence (under 4 minutes) don't split a visit. */
create or replace function public.crm_fleet_geo_visits(gid uuid, t1 timestamptz, t2 timestamptz) returns table(vehicle_id bigint, t_in timestamptz, t_out timestamptz, cut boolean)
language plpgsql stable security definer set search_path to 'public' as $f$
declare g crm_fleet_geo; pol polygon; begin
  select * into g from crm_fleet_geo where id=gid; if not found then return; end if;
  if g.radius is null then pol := crm_fleet_geo_poly(g.points); end if;
  return query with pt as (
      select l.vehicle_id v, l.located_at t, case when pol is not null then pol @> point(l.lon,l.lat)
          else 6371000*2*asin(least(1,sqrt(power(sin(radians(l.lat-g.lat)/2),2)+cos(radians(g.lat))*cos(radians(l.lat))*power(sin(radians(l.lon-g.lon)/2),2)))) <= g.radius end ins
        from motive_locations l where l.located_at>=t1 and l.located_at<t2 and l.lat is not null and l.lon is not null),
    s as (select v,t,ins, lag(ins) over w pi, lead(t) over w nt from pt window w as (partition by v order by t)),
    r as (select v,t,ins,nt, sum(case when ins is distinct from pi then 1 else 0 end) over (partition by v order by t) k, pi from s),
    i as (select v, min(t) a, max(t) lt, max(nt) nx, bool_or(nt is null) op, bool_or(pi is null) c from r where ins group by v,k),
    m as (select *, case when a - lag(coalesce(nx,lt)) over (partition by v order by a) < interval '4 minutes' then 0 else 1 end nw from i),
    q as (select *, sum(nw) over (partition by v order by a) g2 from m)
    select q.v, min(q.a), case when bool_or(q.op) then null else max(q.nx) end, bool_or(q.c) from q group by q.v,q.g2
    having bool_or(q.op) or max(q.nx)-min(q.a) >= interval '2 minutes';
end $f$;

create or replace function public.crm_fleet_geo_scan() returns void language plpgsql security definer set search_path to 'public' as $f$
declare g crm_fleet_geo; x record; n text; tz text := 'America/Los_Angeles'; begin
  perform crm_fleet_geo_pull();
  if not exists (select 1 from crm_fleet_alert_rule where kind='geofence' and is_on) then return; end if;
  for g in select * from crm_fleet_geo where active and (on_enter or on_exit) loop
    for x in select * from crm_fleet_geo_visits(g.id, now()-interval '14 hours', now()) loop
      select number into n from motive_vehicles where id=x.vehicle_id;
      /* the same arrival can move by a few minutes when Motive's detailed points come in, so look for one close by first */
      if g.on_enter and not x.cut and x.t_in>greatest(now()-interval '3 hours',g.updated_at) and not exists (select 1 from crm_fleet_alert a where a.kind='geofence' and a.vehicle_id=x.vehicle_id and a.key like 'geoin:'||g.id||':%' and abs(extract(epoch from a.at-x.t_in))<900) then
        perform crm_fleet_alert_add('geofence','geoin:'||g.id||':'||x.vehicle_id||':'||floor(extract(epoch from x.t_in)),x.vehicle_id,x.t_in,'Truck '||n||' arrived at '||g.name,to_char(x.t_in at time zone tz,'Mon FMDD, FMHH12:MI AM'),'low'); end if;
      if g.on_exit and x.t_out is not null and x.t_out>greatest(now()-interval '3 hours',g.updated_at) and x.t_out<now()-interval '4 minutes' and not exists (select 1 from crm_fleet_alert a where a.kind='geofence' and a.vehicle_id=x.vehicle_id and a.key like 'geoout:'||g.id||':%' and abs(extract(epoch from a.at-x.t_out))<900) then
        perform crm_fleet_alert_add('geofence','geoout:'||g.id||':'||x.vehicle_id||':'||floor(extract(epoch from x.t_out)),x.vehicle_id,x.t_out,'Truck '||n||' left '||g.name,to_char(x.t_out at time zone tz,'Mon FMDD, FMHH12:MI AM')||case when x.cut then '' else ', after '||round(extract(epoch from x.t_out-x.t_in)/60)||' minutes' end,'low'); end if;
    end loop; end loop; end $f$;

create or replace function public.crm_fleet3(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me crm_users; action text := p->>'action'; tz text := 'America/Los_Angeles';
  rid uuid; vid bigint; vn text; g crm_fleet_geo; t timestamptz; n int; who text; t1 timestamptz; t2 timestamptz; pts jsonb; b text; mu record; tok uuid;
begin
  if not crm_motive_signed_in() then raise exception 'Please sign in'; end if;
  select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email) where au.id=(claims->>'sub')::uuid and u.active limit 1;
  if action in ('video','image','geo_save','geo_active') and me.role is distinct from 'admin' then raise exception 'Only an admin can do this.'; end if;
  if nullif(p->>'vehicle_id','') is not null then vid := (p->>'vehicle_id')::bigint; select number into vn from motive_vehicles where id=vid; if vn is null then raise exception 'Unknown truck'; end if; end if;

  if action='boot' then
    return jsonb_build_object('unread',(select count(*) from crm_fleet_msg where not from_office and read_at is null));

  /* ---- dash cam ---- */
  elsif action='timeline' then
    if vid is null then raise exception 'Pick the truck.'; end if;
    select id into rid from crm_fleet_motive_req where kind='timeline' and vehicle_id=vid and at>now()-interval '10 minutes' and status<>'failed' order by at desc limit 1;
    return jsonb_build_object('id',coalesce(rid, crm_fleet_motive_send('timeline',vid,jsonb_build_object('number',vn),me.name)));
  elsif action='video' then
    if vid is null then raise exception 'Pick the truck.'; end if;
    begin t := ((p->>'day')||' '||(p->>'time'))::timestamp at time zone tz; exception when others then raise exception 'Pick the day and time.'; end;
    if t is null then raise exception 'Pick the day and time.'; end if;
    if t > now()-interval '2 minutes' then raise exception 'Pick a time that has already passed.'; end if;
    if t < now()-interval '60 days' then raise exception 'That is too long ago. The camera has recorded over it.'; end if;
    n := coalesce(nullif(p->>'minutes','')::int,1); if n not between 1 and 3 then raise exception 'Motive gives 1, 2 or 3 minutes at a time.'; end if;
    if jsonb_typeof(p->'cameras') is distinct from 'array' or jsonb_array_length(p->'cameras')=0 or exists (select 1 from jsonb_array_elements_text(p->'cameras') z where z not in ('front_facing','driver_facing')) then raise exception 'Pick a camera.'; end if;
    return jsonb_build_object('id',crm_fleet_motive_send('video',vid,jsonb_build_object('number',vn,'start',to_char(t at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'minutes',n,'cameras',p->'cameras'),me.name,p->>'op',p->>'note'));
  elsif action='image' then
    if vid is null then raise exception 'Pick the truck.'; end if;
    if coalesce(p->>'position','') not in ('front_facing','driver_facing') then raise exception 'Pick a camera.'; end if;
    if (select count(*) from crm_fleet_motive_req where kind='image' and at>now()-interval '10 minutes')>=10 then raise exception 'That is a lot of pictures. Wait a few minutes.'; end if;
    return jsonb_build_object('id',crm_fleet_motive_send('image',vid,jsonb_build_object('position',p->>'position'),me.name,p->>'op',p->>'note'));
  elsif action='req' then
    return (select to_jsonb(r)-'op' from crm_fleet_motive_req r where id=(p->>'id')::uuid);
  elsif action='requests' then
    return coalesce((select jsonb_agg((to_jsonb(r)-'op')||jsonb_build_object('number',v.number) order by r.at desc) from (select * from crm_fleet_motive_req where kind in ('video','image') order by at desc limit 200) r left join motive_vehicles v on v.id=r.vehicle_id),'[]'::jsonb);

  /* ---- geofences ---- */
  elsif action='geo' then
    perform crm_fleet_geo_pull();
    return coalesce((select jsonb_agg(to_jsonb(q) || jsonb_build_object(
        'push',(select jsonb_build_object('status',r.status,'error',r.error) from crm_fleet_motive_req r where r.kind in ('geo_add','geo_edit') and r.p->>'geo_id'=q.id::text order by r.at desc limit 1),
        'here',coalesce((select jsonb_agg(v.number order by v.number) from motive_vehicles v where v.last_located_at>now()-interval '7 days' and case when q.radius is null then crm_fleet_geo_poly(q.points) @> point(v.last_lon,v.last_lat)
           else 6371000*2*asin(least(1,sqrt(power(sin(radians(v.last_lat-q.lat)/2),2)+cos(radians(q.lat))*cos(radians(v.last_lat))*power(sin(radians(v.last_lon-q.lon)/2),2))))<=q.radius end),'[]'::jsonb)) order by q.active desc, q.name) from crm_fleet_geo q),'[]'::jsonb);
  elsif action='geo_visits' then
    t2 := least(((coalesce(nullif(p->>'to','')::date,(now() at time zone tz)::date)+1)::timestamp at time zone tz), now()); t1 := greatest((coalesce(nullif(p->>'from','')::date,(t2 at time zone tz)::date-6))::timestamp at time zone tz, t2-interval '32 days');
    return coalesce((select jsonb_agg(jsonb_build_object('geo',f.id,'name',f.name,'vehicle_id',z.vehicle_id,'number',v.number,'in',case when z.cut then null else z.t_in end,'first',z.t_in,'out',z.t_out,'driver',d.driver) order by z.t_in desc)
      from crm_fleet_geo f cross join lateral crm_fleet_geo_visits(f.id,t1,t2) z left join motive_vehicles v on v.id=z.vehicle_id
        left join crm_fleet_driver d on d.vehicle_id=z.vehicle_id and d.trip_id='' and d.day=(z.t_in at time zone tz)::date
      where f.active and (nullif(p->>'geo','') is null or f.id=(p->>'geo')::uuid)),'[]'::jsonb);
  elsif action='geo_save' then
    if nullif(trim(p->>'name'),'') is null then raise exception 'Give the geofence a name.'; end if;
    if p->>'category' not in ('Uncategorized','Fuel Station','Job Site','Maintenance Facility','Receiver / Consignee','Restricted Location','Shipper','Shipper / Receiver','Terminal / Yard','Truck Stop / Rest Area','Weigh Station / Scale') then raise exception 'Pick a type.'; end if;
    if nullif(p->>'id','') is not null then select * into g from crm_fleet_geo where id=(p->>'id')::uuid; if not found then raise exception 'This geofence is gone.'; end if; end if;
    if p->>'radius' is not null then
      if (p->>'radius')::int not between 30 and 50000 then raise exception 'The size must be between 100 feet and 30 miles.'; end if;
      if abs((p->>'lat')::float8)>85 or abs((p->>'lon')::float8)>180 then raise exception 'Pick the place on the map.'; end if;
      g.lat := (p->>'lat')::float8; g.lon := (p->>'lon')::float8; g.radius := (p->>'radius')::int; g.points := null;
    elsif g.id is null then raise exception 'Pick the place on the map.'; end if;
    if g.id is null then
      insert into crm_fleet_geo(name,category,address,note,lat,lon,radius,on_enter,on_exit,edited,updated_by) values (left(trim(p->>'name'),100),p->>'category',left(p->>'address',300),left(p->>'note',500),g.lat,g.lon,g.radius,coalesce((p->>'on_enter')::boolean,false),coalesce((p->>'on_exit')::boolean,false),true,me.name) returning * into g;
    else
      update crm_fleet_geo set name=left(trim(p->>'name'),100), category=p->>'category', address=left(p->>'address',300), note=left(p->>'note',500), lat=g.lat, lon=g.lon, radius=g.radius, points=g.points, on_enter=coalesce((p->>'on_enter')::boolean,false), on_exit=coalesce((p->>'on_exit')::boolean,false), edited=true, updated_by=me.name, updated_at=now() where id=g.id returning * into g;
    end if;
    rid := crm_fleet_geo_push(g.id, me.name);
    return jsonb_build_object('id',g.id,'req',rid);
  elsif action='geo_active' then
    update crm_fleet_geo set active=(p->>'on')::boolean, edited=true, updated_by=me.name, updated_at=now() where id=(p->>'id')::uuid returning * into g;
    if g.id is null then raise exception 'This geofence is gone.'; end if;
    return jsonb_build_object('id',g.id,'req',crm_fleet_geo_push(g.id, me.name));

  /* ---- messages ---- */
  elsif action='people' then
    return coalesce((select jsonb_agg(z order by z->>'last' desc nulls last, z->>'name') from (
      select jsonb_build_object('name',a.name,'via','crew','seen',a.last_seen,'last',m.at,'body',m.body,'mine',m.from_office,'unread',(select count(*) from crm_fleet_msg u where u.person=a.name and u.via='crew' and not u.from_office and u.read_at is null)) z
        from crm_crew_access a left join lateral (select * from crm_fleet_msg m where m.person=a.name and m.via='crew' order by at desc limit 1) m on true where a.active
      union all select jsonb_build_object('name',r.driver_name,'via','motive','last',m.at,'body',m.body,'mine',true,'unread',0)
        from motive_records r left join lateral (select * from crm_fleet_msg m where m.person=r.driver_name and m.via='motive' order by at desc limit 1) m on true
        where r.kind='users' and r.data->>'role'='driver' and coalesce(r.data->>'status','active')='active') s),'[]'::jsonb);
  elsif action='thread' then
    if p->>'via'='crew' then update crm_fleet_msg set read_at=now() where person=p->>'person' and via='crew' and not from_office and read_at is null; end if;
    return coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'out',m.from_office,'body',m.body,'by',m.by,'at',m.at,'read',m.read_at,'status',r.status,'error',r.error) order by m.id) from (select * from crm_fleet_msg where person=p->>'person' and via=p->>'via' order by id desc limit 200) m left join crm_fleet_motive_req r on r.id=m.req),'[]'::jsonb);
  elsif action='send' then
    b := nullif(trim(p->>'body'),''); if b is null then raise exception 'Type a message.'; end if; if length(b)>1000 then raise exception 'Keep it under 1,000 letters.'; end if;
    if jsonb_typeof(p->'people') is distinct from 'array' or jsonb_array_length(p->'people') not between 1 and 60 then raise exception 'Pick who gets it.'; end if;
    if nullif(p->>'op','') is null then raise exception 'Try again.'; end if;
    n := 0;
    for mu in select z->>'name' nm, z->>'via' via from jsonb_array_elements(p->'people') z loop
      continue when exists (select 1 from crm_fleet_msg where op=left(p->>'op',40)||'|'||mu.via||'|'||mu.nm);
      rid := null;
      if mu.via='motive' then
        select r.id into who from motive_records r where r.kind='users' and r.driver_name=mu.nm and r.data->>'role'='driver' and coalesce(r.data->>'status','active')='active' limit 1;
        if who is null then raise exception '% is not in Motive.', mu.nm; end if;
        rid := crm_fleet_motive_send('message',null,jsonb_build_object('recipient_id',who::bigint,'body',b,'sender_id',(select id from motive_records where kind='users' and data->>'role' in ('admin','fleet_admin') limit 1)),me.name);
      elsif not exists (select 1 from crm_crew_access where name=mu.nm and active) then raise exception '% has no active phone page.', mu.nm; end if;
      insert into crm_fleet_msg(op,person,from_office,body,by,via,req) values (left(p->>'op',40)||'|'||mu.via||'|'||mu.nm,mu.nm,true,b,me.name,mu.via,rid); n := n+1;
    end loop;
    return jsonb_build_object('sent',n);

  /* ---- live location link ---- */
  elsif action='share' then
    if vid is null then raise exception 'Pick the truck.'; end if;
    n := (p->>'hours')::int; if n is null or n not between 1 and 72 then raise exception 'Pick how long the link works.'; end if;
    insert into crm_fleet_share(vehicle_id,until,note,by) values (vid,now()+make_interval(hours=>n),left(p->>'note',200),me.name) returning token into tok;
    return jsonb_build_object('token',tok);
  elsif action='share_stop' then update crm_fleet_share set stopped_at=now() where token=(p->>'token')::uuid and stopped_at is null; return '{"ok":true}'::jsonb;
  elsif action='shares' then
    return coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('number',v.number,'live',s.stopped_at is null and s.until>now()) order by s.created_at desc) from (select * from crm_fleet_share order by created_at desc limit 50) s left join motive_vehicles v on v.id=s.vehicle_id),'[]'::jsonb);
  end if;
  raise exception 'Unknown action';
end $f$;

/* sends a geofence as it is now to Motive. A circle becomes a 32-corner shape when Motive already has it, because Motive's edit takes corners only. */
create or replace function public.crm_fleet_geo_push(gid uuid, p_by text) returns uuid language plpgsql security definer set search_path to 'public' as $f$
declare g crm_fleet_geo; pts jsonb; begin
  select * into g from crm_fleet_geo where id=gid;
  if g.motive_id is null then
    if not g.active then return null; end if;
    return crm_fleet_motive_send('geo_add',null,jsonb_build_object('geo_id',g.id,'name',g.name,'category',g.category,'address',coalesce(g.address,''),'radius',g.radius,'lat',g.lat,'lon',g.lon,'note',g.note),p_by);
  end if;
  pts := g.points;
  if g.radius is not null then select jsonb_agg(jsonb_build_object('lat',round((g.lat+(g.radius*cos(2*pi()*(k%32)/32)/111320.0))::numeric,7),'lon',round((g.lon+(g.radius*sin(2*pi()*(k%32)/32)/(111320.0*cos(radians(g.lat)))))::numeric,7)) order by k) into pts from generate_series(0,32) k; end if;
  return crm_fleet_motive_send('geo_edit',null,jsonb_build_object('geo_id',g.id,'motive_id',g.motive_id,'name',g.name,'category',g.category,'address',coalesce(g.address,''),'status',case when g.active then 'active' else 'deactivated' end,'points',pts,'note',g.note),p_by);
end $f$;

/* movers' phone page: read and answer the office's messages */
create or replace function public.crm_crew_msg(token uuid, action text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare a crm_crew_access; b text; adm text; n int; begin
  select * into a from crm_crew_access c where c.token=crm_crew_msg.token and c.active;
  if not found then raise exception 'This crew link is not active. Ask the office for a new link.'; end if;
  if action='send' then
    b := nullif(trim(p->>'body'),''); if b is null then raise exception 'Type a message.'; end if; if length(b)>1000 then raise exception 'Keep it under 1,000 letters.'; end if;
    if (select count(*) from crm_fleet_msg where person=a.name and not from_office and at>now()-interval '1 hour')>=40 then raise exception 'Too many messages. Call the office.'; end if;
    insert into crm_fleet_msg(op,person,from_office,body,by) values ('c|'||a.token||'|'||left(coalesce(p->>'op',gen_random_uuid()::text),60),a.name,false,b,a.name) on conflict (op) do nothing;
    get diagnostics n = row_count;
    select name into adm from crm_users where role='admin' and active and coalesce(name,'')<>'' order by created_at limit 1;
    if n>0 and adm is not null then insert into crm_notifications(kind,title,body,to_user) values ('fleet_msg','Message from '||a.name,left(b,500),adm); end if;
  elsif action='read' then update crm_fleet_msg set read_at=now() where person=a.name and via='crew' and from_office and read_at is null and id<=(p->>'upto')::bigint;
  elsif action<>'get' then raise exception 'Unknown action'; end if;
  return jsonb_build_object('unread',(select count(*) from crm_fleet_msg where person=a.name and via='crew' and from_office and read_at is null),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'out',not m.from_office,'body',m.body,'by',m.by,'at',m.at) order by m.id) from (select * from crm_fleet_msg where person=a.name and via='crew' and at>now()-interval '60 days' order by id desc limit 100) m),'[]'::jsonb));
end $f$;

/* the public page: only this truck's place, only until the link ends. No customer, driver or other truck. */
create or replace function public.crm_truck_share(token uuid) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare s crm_fleet_share; begin
  select * into s from crm_fleet_share x where x.token=crm_truck_share.token;
  if not found or s.stopped_at is not null or s.until<=now() then return jsonb_build_object('ended',true); end if;
  update crm_fleet_share x set opens=x.opens+1, last_open=now() where x.token=s.token and (x.last_open is null or x.last_open<now()-interval '10 minutes');
  return (select jsonb_build_object('truck',v.number,'lat',v.last_lat,'lon',v.last_lon,'speed',round(coalesce(v.last_speed,0)),'at',v.last_located_at,'until',s.until) from motive_vehicles v where v.id=s.vehicle_id);
end $f$;

revoke all on function public.crm_fleet_motive_send(text,bigint,jsonb,text,text,text), public.crm_fleet_motive_tick(), public.crm_fleet_geo_pull(), public.crm_fleet_geo_poly(jsonb), public.crm_fleet_geo_visits(uuid,timestamptz,timestamptz), public.crm_fleet_geo_scan(), public.crm_fleet_geo_push(uuid,text), public.crm_fleet3(jsonb), public.crm_crew_msg(uuid,text,jsonb), public.crm_truck_share(uuid) from public, anon, authenticated;
grant execute on function public.crm_fleet3(jsonb) to authenticated;
grant execute on function public.crm_crew_msg(uuid,text,jsonb), public.crm_truck_share(uuid) to anon, authenticated;
select cron.schedule('crm-fleet-motive-act','*/2 * * * *','select public.crm_fleet_motive_tick()');
select cron.schedule('crm-fleet-geo','3,13,23,33,43,53 * * * *','select public.crm_fleet_geo_scan()');
