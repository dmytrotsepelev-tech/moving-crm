/* Fleet & GPS, the parts of Motive the CRM did not have yet (Dec 26, 2026):
   1. who was driving each truck (Motive's unidentified trips) and coaching drivers inside the CRM
   2. truck inspections (Motive's DVIR), from the movers' page or the office
   3. fuel log with receipts
   4. truck alerts
   5. truck / driver / company documents with expiration dates
   Office reads and writes through crm_fleet2(p); movers through crm_crew_fleet(token, action, p). The tables have RLS on and no policies.
   Nothing here texts or emails anybody: alerts go to the admin's flag menu in the CRM only. */

create table if not exists public.crm_fleet_driver(
  id uuid primary key default gen_random_uuid(), vehicle_id bigint not null, day date not null, trip_id text not null default '',
  from_ts timestamptz, to_ts timestamptz, driver text not null, source text not null default 'office', updated_by text, updated_at timestamptz not null default now(),
  unique(vehicle_id, day, trip_id));
create table if not exists public.crm_fleet_coach(
  event_id text primary key, kind text, status text not null check (status in ('pending_review','reviewed','coached','dismissed')),
  driver text, note text, updated_by text, updated_at timestamptz not null default now());
create table if not exists public.crm_fleet_inspection(
  id uuid primary key default gen_random_uuid(), op text unique, vehicle_id bigint, truck text, type text not null check (type in ('pre_trip','post_trip')),
  at timestamptz not null default now(), driver text not null, odometer numeric, items jsonb not null default '[]', defects jsonb not null default '[]',
  status text not null check (status in ('satisfactory','open','unsafe','resolved')), note text, gps jsonb, source text not null default 'crew',
  resolved_by text, resolved_at timestamptz, resolve_note text, created_at timestamptz not null default now());
create index if not exists crm_fleet_inspection_at on public.crm_fleet_inspection(at desc);
create table if not exists public.crm_fleet_fuel(
  id uuid primary key default gen_random_uuid(), op text unique, vehicle_id bigint, truck text, at timestamptz not null default now(),
  gallons numeric not null check (gallons > 0), total numeric not null check (total >= 0), odometer numeric, fuel_type text, vendor text, state text, paid_with text,
  full_tank boolean not null default true, note text, files jsonb not null default '[]', driver text, source text not null default 'crew', created_by text,
  created_at timestamptz not null default now(), removed_at timestamptz, removed_by text);
create index if not exists crm_fleet_fuel_at on public.crm_fleet_fuel(at desc);
create table if not exists public.crm_fleet_alert_rule(
  kind text primary key, sort int not null, label text not null, hint text, is_on boolean not null default true, notify boolean not null default true,
  num numeric, unit text, updated_by text, updated_at timestamptz);
create table if not exists public.crm_fleet_alert(
  id bigint generated always as identity primary key, key text unique not null, kind text not null, vehicle_id bigint, at timestamptz not null default now(),
  title text not null, body text, severity text not null default 'medium', done_at timestamptz, done_by text, note text, created_at timestamptz not null default now());
create index if not exists crm_fleet_alert_open on public.crm_fleet_alert(at desc);
create table if not exists public.crm_fleet_doc(
  id uuid primary key default gen_random_uuid(), owner text not null check (owner in ('vehicle','driver','company')), vehicle_id bigint, person text,
  type text not null, number text, issued_on date, expires_on date, note text, files jsonb not null default '[]',
  created_by text, created_at timestamptz not null default now(), updated_by text, updated_at timestamptz, removed_at timestamptz, removed_by text);

do $$ declare t text; begin
  foreach t in array array['crm_fleet_driver','crm_fleet_coach','crm_fleet_inspection','crm_fleet_fuel','crm_fleet_alert_rule','crm_fleet_alert','crm_fleet_doc'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop; end $$;

insert into public.crm_fleet_alert_rule(kind,sort,label,hint,is_on,notify,num,unit) values
 ('speeding',1,'Speeding','Over the posted limit by at least this much',true,true,10,'mph over'),
 ('safety',2,'Serious safety events','Collisions and dash cam events Motive rates high severity, one alert per truck per day',true,true,null,null),
 ('after_hours',3,'Truck moving at night','Driving between midnight and this hour',true,true,5,'AM'),
 ('idle',4,'Long idling','Engine running while parked for at least this long',true,true,30,'minutes'),
 ('fault',5,'New engine fault code','A new code reported by the truck',true,true,null,null),
 ('gateway',6,'Motive device unplugged','The GPS device lost power or was unplugged and has not come back',true,true,null,null),
 ('defect',7,'Problem found in an inspection','A mover or the office reported a problem with a truck',true,true,null,null),
 ('no_driver',8,'Nobody marked as driver','A truck drove at least this far yesterday and nobody is marked as its driver',true,false,5,'miles'),
 ('no_inspection',9,'Drove without an inspection','A truck drove yesterday with no inspection that day. Turn on once the movers use the truck check',false,true,5,'miles'),
 ('service_due',10,'Service due','A scheduled service is overdue or due within 30 days or 1,000 miles',true,true,null,null),
 ('doc_expiring',11,'Document expiring','Registration, insurance, licenses and other papers expiring within this many days',true,true,30,'days')
on conflict (kind) do nothing;

/* does a list of dispatch truck names ("Truck #10(26ft+lift), Ryder Van") contain this Motive vehicle number? */
create or replace function public.crm_fleet_truck_match(names text, num text) returns boolean language sql immutable set search_path to 'public' as $f$
  select coalesce(num ~ '^\d+$' and names ~* ('#\s*' || num || '(\D|$)'), false) $f$;

create or replace function public.crm_fleet_alert_add(p_kind text, p_key text, p_vid bigint, p_at timestamptz, p_title text, p_body text, p_sev text default 'medium')
returns void language plpgsql security definer set search_path to 'public' as $f$
declare r crm_fleet_alert_rule; n int; adm text;
begin
  select * into r from crm_fleet_alert_rule where kind=p_kind;
  if not found or not r.is_on then return; end if;
  insert into crm_fleet_alert(key,kind,vehicle_id,at,title,body,severity) values (p_key,p_kind,p_vid,coalesce(p_at,now()),left(p_title,200),left(p_body,600),p_sev) on conflict (key) do nothing;
  get diagnostics n = row_count;
  if n=0 then update crm_fleet_alert set title=left(p_title,200), body=left(p_body,600) where key=p_key and done_at is null and (title,body) is distinct from (left(p_title,200),left(p_body,600)); return; end if;
  if r.notify and coalesce(p_at,now()) > now()-interval '48 hours' then
    select name into adm from crm_users where role='admin' and active and coalesce(name,'')<>'' order by created_at limit 1;
    /* always addressed to the admin, so the sales team's flag menu does not fill with truck alerts */
    if adm is not null then insert into crm_notifications(kind,title,body,to_user) values ('fleet_alert',left(p_title,200),left(p_body,500),adm); end if;
  end if;
end $f$;

create or replace function public.crm_fleet_alert_scan() returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare tz text := 'America/Los_Angeles'; today date := (now() at time zone 'America/Los_Angeles')::date; x record; c numeric; b0 bigint;
begin
  select count(*) into b0 from crm_fleet_alert;
  select num into c from crm_fleet_alert_rule where kind='speeding';
  for x in select r.id, r.vehicle_id, r.at, r.data, round((r.data->>'max_over_speed_in_kph')::numeric*0.621371) ov, round((r.data->>'max_vehicle_speed')::numeric*0.621371) mx, coalesce(v.number,'?') num
     from motive_records r left join motive_vehicles v on v.id=r.vehicle_id where r.kind='speeding_events' and r.at>now()-interval '7 days' and coalesce(r.data->>'status','')<>'invalid'
       and (r.data->>'max_over_speed_in_kph')::numeric*0.621371 >= coalesce(c,10) loop
    perform crm_fleet_alert_add('speeding','speeding:'||x.id,x.vehicle_id,x.at,'Truck '||x.num||' was speeding: '||x.mx||' mph', x.ov||' mph over the limit, '||to_char(x.at at time zone tz,'Mon FMDD, FMHH12:MI AM'),case when x.ov>=15 then 'high' else 'medium' end);
  end loop;

  for x in select r.vehicle_id, (r.at at time zone tz)::date d, max(r.at) at, count(*) n, bool_or(r.data->>'type'='crash') crash, coalesce(max(v.number),'?') num,
       string_agg(distinct case r.data->>'type' when 'crash' then 'collision' when 'tailgating' then 'close following' else replace(coalesce(r.data->>'type','event'),'_',' ') end, ', ') what
     from motive_records r left join motive_vehicles v on v.id=r.vehicle_id where r.kind='driver_performance_events' and r.at>now()-interval '7 days'
       and (r.data->>'type'='crash' or r.data->'metadata'->>'severity'='high') group by 1,2 loop
    perform crm_fleet_alert_add('safety','safety:'||x.vehicle_id||':'||x.d,x.vehicle_id,x.at,'Truck '||x.num||': '||x.n||case when x.n=1 then ' serious safety event' else ' serious safety events' end, initcap(left(x.what,1))||substr(x.what,2)||' on '||to_char(x.d,'Mon FMDD'),case when x.crash then 'high' else 'medium' end);
  end loop;

  select least(greatest(coalesce(num,5),1),12) into c from crm_fleet_alert_rule where kind='after_hours';
  for x in select l.vehicle_id, (l.located_at at time zone tz)::date d, min(l.located_at) at, max(l.located_at) t2, max(l.speed) mx, coalesce(max(v.number),'?') num
     from motive_vehicles v join motive_locations l on l.vehicle_id=v.id where l.located_at > now()-interval '3 days' and l.speed>5 and extract(hour from l.located_at at time zone tz) < c
     group by 1,2 having count(*)>=5 loop
    perform crm_fleet_alert_add('after_hours','night:'||x.vehicle_id||':'||x.d,x.vehicle_id,x.at,'Truck '||x.num||' was driving at night',to_char(x.at at time zone tz,'Mon FMDD, FMHH12:MI AM')||' to '||to_char(x.t2 at time zone tz,'FMHH12:MI AM')||', up to '||round(x.mx)||' mph','medium');
  end loop;

  select num into c from crm_fleet_alert_rule where kind='idle';
  for x in select r.id, r.vehicle_id, r.at, r.data->>'location' loc, round(extract(epoch from ((r.data->>'end_time')::timestamptz-(r.data->>'start_time')::timestamptz))/60) m, coalesce(v.number,'?') num
     from motive_records r left join motive_vehicles v on v.id=r.vehicle_id where r.kind='idle_events' and r.at>now()-interval '7 days' and r.data->>'end_time' is not null
       and extract(epoch from ((r.data->>'end_time')::timestamptz-(r.data->>'start_time')::timestamptz))/60 >= coalesce(c,30) loop
    perform crm_fleet_alert_add('idle','idle:'||x.id,x.vehicle_id,x.at,'Truck '||x.num||' idled for '||x.m||' minutes',concat_ws(', ',nullif(x.loc,''),to_char(x.at at time zone tz,'Mon FMDD, FMHH12:MI AM')),'low');
  end loop;

  for x in select f.id, f.vehicle_id, f.first_observed_at at, f.code_label, f.code, f.description, coalesce(v.number,'?') num from motive_faults f left join motive_vehicles v on v.id=f.vehicle_id
     where f.first_observed_at>now()-interval '7 days' and coalesce(lower(f.status),'open') not in ('closed','inactive','resolved') loop
    perform crm_fleet_alert_add('fault','fault:'||x.id||':'||extract(epoch from x.at)::bigint,x.vehicle_id,x.at,'Truck '||x.num||': engine fault '||coalesce(x.code_label,x.code,''),x.description,'medium');
  end loop;

  for x in select distinct on (w.vehicle_id) w.payload->>'id' pid, w.vehicle_id, w.received_at at, coalesce(v.number,w.payload->'vehicle'->>'number','?') num, w.payload->>'disconnect_location' loc
     from motive_webhook_events w left join motive_vehicles v on v.id=w.vehicle_id where w.action='vehicle_gateway_disconnected' and w.sig_ok and w.received_at>now()-interval '7 days' and w.received_at<now()-interval '30 minutes'
       and not exists (select 1 from motive_webhook_events e where e.action='vehicle_gateway_disconnect_ended' and e.payload->>'id'=w.payload->>'id')
     order by w.vehicle_id, w.received_at desc loop
    perform crm_fleet_alert_add('gateway','gateway:'||x.pid,x.vehicle_id,x.at,'Truck '||x.num||': Motive device is unplugged',concat_ws(', ',nullif(x.loc,''),'since '||to_char(x.at at time zone tz,'Mon FMDD, FMHH12:MI AM')),'medium');
  end loop;

  /* yesterday, once the day is over: who drove, and was the truck checked. Miles come from Motive's trips. */
  for x in select r.vehicle_id, sum(nullif(regexp_replace(coalesce(r.data->>'distance',''),'[^0-9.]','','g'),'')::numeric) mi, coalesce(max(v.number),'?') num, bool_or(r.driver_name is not null) has_drv
     from motive_records r left join motive_vehicles v on v.id=r.vehicle_id where r.kind='driving_periods' and (r.at at time zone tz)::date=today-1 group by 1 loop
    if not x.has_drv and x.mi >= (select coalesce(num,5) from crm_fleet_alert_rule where kind='no_driver') and not exists (select 1 from crm_fleet_driver d where d.vehicle_id=x.vehicle_id and d.day=today-1) then
      perform crm_fleet_alert_add('no_driver','nodriver:'||x.vehicle_id||':'||(today-1),x.vehicle_id,((today-1)+time '20:00') at time zone tz,'Truck '||x.num||': who was driving on '||to_char(today-1,'Mon FMDD')||'?',round(x.mi)||' miles with nobody marked as the driver','low');
    end if;
    if x.mi >= (select coalesce(num,5) from crm_fleet_alert_rule where kind='no_inspection') and not exists (select 1 from crm_fleet_inspection i where i.vehicle_id=x.vehicle_id and (i.at at time zone tz)::date=today-1) then
      perform crm_fleet_alert_add('no_inspection','noinsp:'||x.vehicle_id||':'||(today-1),x.vehicle_id,((today-1)+time '20:00') at time zone tz,'Truck '||x.num||' drove without an inspection on '||to_char(today-1,'Mon FMDD'),round(x.mi)||' miles','medium');
    end if;
  end loop;
  /* the question answers itself once a driver is marked */
  update crm_fleet_alert a set done_at=now(), done_by='CRM', note='Driver marked' where a.kind='no_driver' and a.done_at is null
     and exists (select 1 from crm_fleet_driver d where a.key='nodriver:'||d.vehicle_id||':'||d.day);

  for x in select s.id, s.vehicle_id, s.service, coalesce(v.number,'?') num, v.odometer odo, v.engine_hours eh, s.every_miles, s.every_hours, l.id lid,
       case when s.every_days is not null then coalesce(l.done_on,s.start_on,(s.created_at at time zone tz)::date)+s.every_days end due_d,
       case when s.every_miles is not null then coalesce(l.odometer,s.start_miles)+s.every_miles end due_m, case when s.every_hours is not null then l.engine_hours+s.every_hours end due_h
     from crm_fleet_schedule s left join motive_vehicles v on v.id=s.vehicle_id
     left join lateral (select f.* from crm_fleet_service f where f.vehicle_id=s.vehicle_id and f.removed_at is null
        and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(f.services)='array' then f.services else '[]'::jsonb end) z where coalesce(z->>'id',z#>>'{}')=s.id::text) order by f.done_on desc nulls last limit 1) l on true
     where s.removed_at is null loop
    if x.due_d<=today+30 or x.due_m-x.odo<=1000 or x.due_h-x.eh<=50 then
      perform crm_fleet_alert_add('service_due','service:'||x.id||':'||coalesce(x.lid::text,'first'),x.vehicle_id,now(),'Truck '||x.num||': '||x.service||case when x.due_d<today or x.odo>=x.due_m or x.eh>=x.due_h then ' is overdue' else ' is due soon' end,
        concat_ws(' or ','due '||to_char(x.due_d,'Mon FMDD, YYYY'),'at '||to_char(x.due_m,'FM999,999,999')||' miles','at '||round(x.due_h)||' engine hours'),'medium');
    end if;
  end loop;

  select num into c from crm_fleet_alert_rule where kind='doc_expiring';
  for x in select d.*, coalesce('Truck '||v.number,d.person,'Company') who from crm_fleet_doc d left join motive_vehicles v on v.id=d.vehicle_id where d.removed_at is null and d.expires_on<=today+coalesce(c,30)::int
     /* a newer paper of the same kind replaces the old one */
     and not exists (select 1 from crm_fleet_doc n where n.removed_at is null and n.owner=d.owner and n.type=d.type and n.vehicle_id is not distinct from d.vehicle_id and n.person is not distinct from d.person and n.expires_on>d.expires_on) loop
    perform crm_fleet_alert_add('doc_expiring','doc:'||x.id||':'||x.expires_on,x.vehicle_id,now(),x.who||': '||x.type||case when x.expires_on<today then ' has expired' else ' is expiring' end,'Expires '||to_char(x.expires_on,'Mon FMDD, YYYY'),case when x.expires_on<today then 'high' else 'medium' end);
  end loop;
  return jsonb_build_object('ok',true,'added',(select count(*) from crm_fleet_alert)-b0);
end $f$;

/* one inspection, from the movers' page or the office */
create or replace function public.crm_fleet_inspection_add(p jsonb, p_by text, p_source text) returns uuid language plpgsql security definer set search_path to 'public' as $f$
declare rid uuid; vid bigint := nullif(p->>'vehicle_id','')::bigint; tn text; st text; df jsonb; o text := nullif(left(p->>'op',64),''); drv text := left(coalesce(nullif(trim(p->>'driver'),''),p_by),80); t timestamptz; d0 date;
begin
  if o is not null then select id into rid from crm_fleet_inspection where op=o; if found then return rid; end if; end if;
  if vid is not null then select 'Truck '||number into tn from motive_vehicles where id=vid; if tn is null then raise exception 'Unknown truck'; end if;
  else tn := left(nullif(trim(p->>'truck'),''),80); if tn is null then raise exception 'Pick the truck first.'; end if; end if;
  if coalesce(p->>'type','') not in ('pre_trip','post_trip') then raise exception 'Say if this is before or after the trip.'; end if;
  df := case when jsonb_typeof(p->'defects')='array' then p->'defects' else '[]'::jsonb end;
  if jsonb_array_length(df)>60 or length(p::text)>60000 then raise exception 'This report is too long.'; end if;
  if exists (select 1 from jsonb_array_elements(df) z where nullif(trim(z->>'item'),'') is null or coalesce(z->>'severity','') not in ('minor','major')) then raise exception 'Mark each problem as minor or unsafe.'; end if;
  st := case when jsonb_array_length(df)=0 then 'satisfactory' when exists (select 1 from jsonb_array_elements(df) z where z->>'severity'='major') then 'unsafe' else 'open' end;
  t := least(greatest(coalesce(nullif(p->>'at','')::timestamptz,now()), now()-interval '14 days'), now()); d0 := (t at time zone 'America/Los_Angeles')::date;
  insert into crm_fleet_inspection(op,vehicle_id,truck,type,at,driver,odometer,items,defects,status,note,gps,source)
  values (o,vid,tn,p->>'type',t,drv,nullif(p->>'odometer','')::numeric,case when jsonb_typeof(p->'items')='array' then p->'items' else '[]'::jsonb end,df,st,left(p->>'note',1000),case when jsonb_typeof(p->'gps')='object' then p->'gps' end,p_source) returning id into rid;
  if vid is not null and coalesce((p->>'driving')::boolean,false) then
    /* the person who checks the truck and says "I'm driving" is its driver that day; the office's own choice is kept */
    insert into crm_fleet_driver(vehicle_id,day,driver,source,updated_by) values (vid,d0,drv,p_source,p_by)
      on conflict (vehicle_id,day,trip_id) do update set driver=excluded.driver, source=excluded.source, updated_by=excluded.updated_by, updated_at=now() where crm_fleet_driver.source<>'office';
  end if;
  if st<>'satisfactory' then
    perform crm_fleet_alert_add('defect','defect:'||rid,vid,t,tn||case when st='unsafe' then ' is reported UNSAFE to drive' else ': problem found' end,
      (select string_agg((z->>'item')||coalesce(': '||nullif(z->>'note',''),''),'; ') from jsonb_array_elements(df) z)||' ('||drv||')',case when st='unsafe' then 'high' else 'medium' end);
  end if;
  return rid;
end $f$;

create or replace function public.crm_fleet_fuel_add(p jsonb, p_by text, p_source text) returns uuid language plpgsql security definer set search_path to 'public' as $f$
declare rid uuid; vid bigint := nullif(p->>'vehicle_id','')::bigint; tn text; o text := nullif(left(p->>'op',64),''); g numeric := nullif(p->>'gallons','')::numeric; t numeric := nullif(p->>'total','')::numeric; ts timestamptz;
begin
  if vid is not null then select 'Truck '||number into tn from motive_vehicles where id=vid; if tn is null then raise exception 'Unknown truck'; end if;
  else tn := left(nullif(trim(p->>'truck'),''),80); if tn is null then raise exception 'Pick the truck first.'; end if; end if;
  if g is null or g<=0 or g>400 then raise exception 'Type how many gallons (from the receipt).'; end if;
  if t is null or t<0 or t>3000 then raise exception 'Type the total from the receipt.'; end if;
  if t>0 and t/g not between 1 and 15 then raise exception 'That is $% a gallon. Check the gallons and the total.', round(t/g,2); end if;
  ts := least(coalesce(nullif(p->>'at','')::timestamptz,now()), now()+interval '1 day');
  if nullif(p->>'id','') is not null then
    update crm_fleet_fuel set vehicle_id=vid, truck=tn, at=ts, gallons=g, total=t, odometer=nullif(p->>'odometer','')::numeric, fuel_type=left(p->>'fuel_type',20), vendor=left(p->>'vendor',120),
      state=upper(left(nullif(trim(p->>'state'),''),2)), paid_with=left(p->>'paid_with',40), full_tank=coalesce((p->>'full_tank')::boolean,true), note=left(p->>'note',600), driver=left(p->>'driver',80),
      files=case when jsonb_typeof(p->'files')='array' then p->'files' else files end where id=(p->>'id')::uuid and removed_at is null returning id into rid;
    if rid is null then raise exception 'This fuel purchase was removed.'; end if; return rid;
  end if;
  if o is not null then select id into rid from crm_fleet_fuel where op=o; if found then return rid; end if; end if;
  insert into crm_fleet_fuel(op,vehicle_id,truck,at,gallons,total,odometer,fuel_type,vendor,state,paid_with,full_tank,note,files,driver,source,created_by)
  values (o,vid,tn,ts,g,t,nullif(p->>'odometer','')::numeric,left(p->>'fuel_type',20),left(p->>'vendor',120),upper(left(nullif(trim(p->>'state'),''),2)),left(p->>'paid_with',40),coalesce((p->>'full_tank')::boolean,true),
    left(p->>'note',600),case when jsonb_typeof(p->'files')='array' then p->'files' else '[]'::jsonb end,left(coalesce(nullif(p->>'driver',''),case when p_source='crew' then p_by end),80),p_source,p_by) returning id into rid;
  return rid;
end $f$;

create or replace function public.crm_fleet2(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare
  a text := coalesce(p->>'action',''); claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me crm_users; adm boolean; tz text := 'America/Los_Angeles';
  today date := (now() at time zone 'America/Los_Angeles')::date; d1 date; d2 date; vid bigint := nullif(p->>'vehicle_id','')::bigint; rid uuid; x jsonb; res jsonb; n int;
begin
  if not crm_motive_signed_in() then raise exception 'Please sign in'; end if;
  select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email) where au.id=(claims->>'sub')::uuid and u.active limit 1;
  me.name := coalesce(nullif(me.name,''),me.email); adm := me.role='admin';
  if a in ('rule_save','scan','fuel_remove','doc_remove') and not adm then raise exception 'Only an admin can do this.'; end if;
  if vid is not null and not exists (select 1 from motive_vehicles where id=vid) then raise exception 'Unknown truck'; end if;
  d2 := coalesce(nullif(p->>'to','')::date,today); d1 := greatest(coalesce(nullif(p->>'from','')::date,d2-29),d2-370);

  if a='boot' then
    return jsonb_build_object('admin',adm,'me',me.name,
      'drivers',coalesce((select jsonb_agg(jsonb_build_object('v',vehicle_id,'day',day,'trip',trip_id,'f',from_ts,'t',to_ts,'d',driver,'src',source,'by',updated_by)) from crm_fleet_driver),'[]'::jsonb),
      'coach',coalesce((select jsonb_object_agg(event_id,jsonb_build_object('status',status,'note',note,'driver',driver,'by',updated_by,'at',updated_at)) from crm_fleet_coach),'{}'::jsonb),
      'movers',coalesce((select jsonb_agg(nm order by nm) from (select distinct trim(name) nm from crm_dispatch_resources where kind='crew' and coalesce(active,true) and name not ilike 'test mover%') q),'[]'::jsonb),
      'trucks',coalesce((select jsonb_agg(distinct r.name) from crm_dispatch_resources r where r.kind='truck' and coalesce(r.active,true) and not exists (select 1 from motive_vehicles v where crm_fleet_truck_match(r.name,v.number))),'[]'::jsonb),
      'alerts',(select count(*) from crm_fleet_alert where done_at is null),
      'docs_due',(select count(*) from crm_fleet_doc where removed_at is null and expires_on<=today+30 and (adm or owner<>'driver')));

  elsif a='driver_days' then
    /* one line per truck and day it drove: miles, who is marked, and who Dispatch had on that truck */
    d1 := greatest(d1,d2-92);
    with t as (select r.vehicle_id, (r.at at time zone tz)::date d, count(*) trips, min(r.at) t1, max((r.data->>'end_time')::timestamptz) t2,
          sum(nullif(regexp_replace(coalesce(r.data->>'distance',''),'[^0-9.]','','g'),'')::numeric) mi, string_agg(distinct r.driver_name,', ') md
        from motive_records r where r.kind='driving_periods' and r.at>=(d1::timestamp at time zone tz) and r.at<((d2+1)::timestamp at time zone tz) group by 1,2),
    c as (select t.vehicle_id, t.d, jsonb_agg(jsonb_build_object('job',o.quote_number,'opp',o.id,'crew',o.crew_names) order by o.quote_number) jobs,
          (array_agg(trim(cn.nm) order by (crm_crew_is_lead(o,trim(cn.nm))) desc, cn.ord))[1] lead
        from t join motive_vehicles v on v.id=t.vehicle_id join crm_opportunities o on o.service_date=t.d and o.status in ('booked','completed') and crm_fleet_truck_match(o.truck_names,v.number)
        cross join lateral unnest(string_to_array(o.crew_names,',')) with ordinality cn(nm,ord) where trim(cn.nm)<>'' and o.quote_number<900000 group by 1,2)
    select coalesce(jsonb_agg(jsonb_build_object('v',t.vehicle_id,'day',t.d,'trips',t.trips,'mi',round(coalesce(t.mi,0),1),'t1',t.t1,'t2',t.t2,'motive',t.md,
        'jobs',(select jsonb_agg(distinct z) from jsonb_array_elements(c.jobs) z),'lead',c.lead) order by t.d desc, t.vehicle_id),'[]'::jsonb) into res from t left join c on c.vehicle_id=t.vehicle_id and c.d=t.d;
    return res;

  elsif a='driver_save' then
    if jsonb_typeof(p->'rows')<>'array' or jsonb_array_length(p->'rows') not between 1 and 400 then raise exception 'Pick a truck and a day.'; end if;
    for x in select * from jsonb_array_elements(p->'rows') loop
      vid := (x->>'v')::bigint; if not exists (select 1 from motive_vehicles where id=vid) then raise exception 'Unknown truck'; end if;
      if nullif(trim(x->>'driver'),'') is null then delete from crm_fleet_driver where vehicle_id=vid and day=(x->>'day')::date and trip_id=coalesce(x->>'trip','');
      else insert into crm_fleet_driver(vehicle_id,day,trip_id,from_ts,to_ts,driver,source,updated_by)
        values (vid,(x->>'day')::date,coalesce(x->>'trip',''),nullif(x->>'f','')::timestamptz,nullif(x->>'t','')::timestamptz,left(trim(x->>'driver'),80),'office',me.name)
        on conflict (vehicle_id,day,trip_id) do update set driver=excluded.driver, from_ts=excluded.from_ts, to_ts=excluded.to_ts, source='office', updated_by=excluded.updated_by, updated_at=now(); end if;
    end loop;
    update crm_fleet_alert z set done_at=now(), done_by=me.name, note='Driver marked' where z.kind='no_driver' and z.done_at is null and exists (select 1 from crm_fleet_driver d where z.key='nodriver:'||d.vehicle_id||':'||d.day);
    return jsonb_build_object('ok',true);

  elsif a='coach_save' then
    if coalesce(p->>'status','') not in ('pending_review','reviewed','coached','dismissed') then raise exception 'Pick a status.'; end if;
    if jsonb_typeof(p->'ids')<>'array' or jsonb_array_length(p->'ids') not between 1 and 500 then raise exception 'Pick an event.'; end if;
    insert into crm_fleet_coach(event_id,kind,status,driver,note,updated_by) select distinct z,left(p->>'kind',40),p->>'status',left(nullif(p->>'driver',''),80),left(p->>'note',1500),me.name from jsonb_array_elements_text(p->'ids') z
      where exists (select 1 from motive_records r where r.id=z and r.kind in ('driver_performance_events','speeding_events'))
      on conflict (event_id) do update set status=excluded.status, driver=coalesce(excluded.driver,crm_fleet_coach.driver), note=coalesce(nullif(excluded.note,''),crm_fleet_coach.note), updated_by=excluded.updated_by, updated_at=now();
    get diagnostics n = row_count; return jsonb_build_object('ok',true,'n',n);

  elsif a='inspections' then
    return coalesce((select jsonb_agg(to_jsonb(i)-'op' order by i.at desc) from crm_fleet_inspection i where (i.at>=(d1::timestamp at time zone tz) and i.at<((d2+1)::timestamp at time zone tz)) or i.status in ('open','unsafe')),'[]'::jsonb);
  elsif a='inspection_save' then return jsonb_build_object('ok',true,'id',crm_fleet_inspection_add(p,me.name,'office'));
  elsif a='inspection_resolve' then
    if nullif(trim(p->>'note'),'') is null then raise exception 'Say what was fixed.'; end if;
    update crm_fleet_inspection set status='resolved', resolved_by=me.name, resolved_at=now(), resolve_note=left(p->>'note',1000) where id=(p->>'id')::uuid and status in ('open','unsafe') returning id into rid;
    if rid is null then raise exception 'This inspection has no open problems.'; end if;
    update crm_fleet_alert set done_at=now(), done_by=me.name, note='Fixed' where key='defect:'||rid and done_at is null;
    return jsonb_build_object('ok',true);

  elsif a='fuel' then
    return coalesce((select jsonb_agg(to_jsonb(q)-'op' order by q.at desc) from crm_fleet_fuel q where q.removed_at is null and q.at>=(d1::timestamp at time zone tz) and q.at<((d2+1)::timestamp at time zone tz)),'[]'::jsonb);
  elsif a='fuel_save' then return jsonb_build_object('ok',true,'id',crm_fleet_fuel_add(p,me.name,'office'));
  elsif a='fuel_remove' then update crm_fleet_fuel set removed_at=now(), removed_by=me.name where id=(p->>'id')::uuid; return jsonb_build_object('ok',true);

  elsif a='alerts' then
    return jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(q)-'key' order by q.at desc) from (select * from crm_fleet_alert where done_at is null or at>now()-interval '60 days' order by at desc limit 500) q),'[]'::jsonb),
      'rules',(select jsonb_agg(to_jsonb(r) order by r.sort) from crm_fleet_alert_rule r));
  elsif a='alert_done' then
    update crm_fleet_alert set done_at=case when coalesce((p->>'undo')::boolean,false) then null else now() end, done_by=case when coalesce((p->>'undo')::boolean,false) then null else me.name end, note=coalesce(left(nullif(p->>'note',''),600),note)
      where id in (select z::bigint from jsonb_array_elements_text(p->'ids') z);
    return jsonb_build_object('ok',true);
  elsif a='rule_save' then
    n := null; if p ? 'num' and nullif(p->>'num','') is not null and (p->>'num')::numeric not between 0 and 100000 then raise exception 'That number is out of range.'; end if;
    update crm_fleet_alert_rule set is_on=coalesce((p->>'is_on')::boolean,is_on), notify=coalesce((p->>'notify')::boolean,notify), num=case when num is null then null else coalesce(nullif(p->>'num','')::numeric,num) end, updated_by=me.name, updated_at=now() where kind=p->>'kind';
    return jsonb_build_object('ok',true);
  elsif a='scan' then return crm_fleet_alert_scan();

  elsif a='docs' then
    /* drivers' licenses and medical cards are for the admin only */
    return coalesce((select jsonb_agg(to_jsonb(d) order by d.expires_on nulls last, d.created_at desc) from crm_fleet_doc d where d.removed_at is null and (adm or d.owner<>'driver')),'[]'::jsonb);
  elsif a='doc_save' then
    if coalesce(p->>'owner','') not in ('vehicle','driver','company') or nullif(trim(p->>'type'),'') is null then raise exception 'Pick what this document is.'; end if;
    if p->>'owner'='driver' and not adm then raise exception 'Only an admin can add driver documents.'; end if;
    if p->>'owner'='vehicle' and vid is null then raise exception 'Pick the truck.'; end if;
    if p->>'owner'='driver' and nullif(trim(p->>'person'),'') is null then raise exception 'Pick the driver.'; end if;
    if nullif(p->>'id','') is null then
      insert into crm_fleet_doc(owner,vehicle_id,person,type,number,issued_on,expires_on,note,files,created_by) values (p->>'owner',case when p->>'owner'='vehicle' then vid end,case when p->>'owner'='driver' then left(trim(p->>'person'),80) end,
        left(trim(p->>'type'),80),left(p->>'number',80),nullif(p->>'issued_on','')::date,nullif(p->>'expires_on','')::date,left(p->>'note',1000),case when jsonb_typeof(p->'files')='array' then p->'files' else '[]'::jsonb end,me.name) returning id into rid;
    else
      update crm_fleet_doc set owner=p->>'owner', vehicle_id=case when p->>'owner'='vehicle' then vid end, person=case when p->>'owner'='driver' then left(trim(p->>'person'),80) end, type=left(trim(p->>'type'),80), number=left(p->>'number',80),
        issued_on=nullif(p->>'issued_on','')::date, expires_on=nullif(p->>'expires_on','')::date, note=left(p->>'note',1000), files=case when jsonb_typeof(p->'files')='array' then p->'files' else files end, updated_by=me.name, updated_at=now()
        where id=(p->>'id')::uuid and removed_at is null and (adm or owner<>'driver') returning id into rid;
      if rid is null then raise exception 'This document was removed.'; end if;
    end if;
    update crm_fleet_alert z set done_at=now(), done_by=me.name, note='New date saved' where z.kind='doc_expiring' and z.done_at is null and z.key like 'doc:'||rid||':%' and z.key<>'doc:'||rid||':'||coalesce(p->>'expires_on','');
    return jsonb_build_object('ok',true,'id',rid);
  elsif a='doc_remove' then
    update crm_fleet_doc set removed_at=now(), removed_by=me.name where id=(p->>'id')::uuid;
    update crm_fleet_alert set done_at=now(), done_by=me.name, note='Document removed' where kind='doc_expiring' and done_at is null and key like 'doc:'||(p->>'id')||':%';
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'Unknown action';
end $f$;

/* the movers' page: same private crew link as crm_crew */
create or replace function public.crm_crew_fleet(token uuid, action text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare a crm_crew_access; today date := (now() at time zone 'America/Los_Angeles')::date; q jsonb; f jsonb; rid uuid;
begin
  select * into a from crm_crew_access c where c.token=crm_crew_fleet.token and c.active;
  if not found then raise exception 'This crew link is not active. Ask the office for a new link.'; end if;
  if action in ('inspect','fuel') then
    if (select count(*) from crm_fleet_inspection where driver=a.name and created_at>now()-interval '1 day')+(select count(*) from crm_fleet_fuel where created_by=a.name and created_at>now()-interval '1 day')>=40 then raise exception 'Too many reports today. Call the office.'; end if;
    /* pictures can only be ones this page uploaded */
    for f in select z from jsonb_path_query(p,'$.**.path') z loop if f#>>'{}' !~ '^fleet/crew/[\w./-]+$' then raise exception 'Bad picture'; end if; end loop;
    q := p - 'id' - 'driver';
    if action='inspect' then rid := crm_fleet_inspection_add(q,a.name,'crew'); else rid := crm_fleet_fuel_add(q,a.name,'crew'); end if;
  elsif action<>'get' then raise exception 'Unknown action'; end if;
  return jsonb_build_object('me',a.name,'today',today,'saved',rid,
    'trucks',coalesce((select jsonb_agg(z order by z->>'mine' desc, z->>'label') from (
        select jsonb_build_object('id',v.id,'label','Truck '||v.number,'ymm',trim(concat_ws(' ',v.year,v.make,v.model)),'odo',round(v.odometer),
          'mine',exists (select 1 from crm_opportunities o where o.service_date=today and o.status in ('booked','completed') and crm_fleet_truck_match(o.truck_names,v.number) and exists (select 1 from unnest(string_to_array(coalesce(o.crew_names,''),',')) c where lower(trim(c))=lower(trim(a.name)))),
          'open',coalesce((select jsonb_agg((d->>'item')||coalesce(': '||nullif(d->>'note',''),'')) from crm_fleet_inspection i, jsonb_array_elements(i.defects) d where i.vehicle_id=v.id and i.status in ('open','unsafe')),'[]'::jsonb)) z
        from motive_vehicles v where v.last_located_at>now()-interval '120 days'
        union all select distinct jsonb_build_object('id',null,'label',r.name,'mine',false,'open','[]'::jsonb) from crm_dispatch_resources r where r.kind='truck' and coalesce(r.active,true) and not exists (select 1 from motive_vehicles v where crm_fleet_truck_match(r.name,v.number))) s),'[]'::jsonb),
    'mine',coalesce((select jsonb_agg(z order by z->>'at' desc) from (
        select jsonb_build_object('k',i.type,'truck',i.truck,'at',i.at,'status',i.status) z from crm_fleet_inspection i where i.driver=a.name and i.source='crew' and (i.at at time zone 'America/Los_Angeles')::date=today
        union all select jsonb_build_object('k','fuel','truck',u.truck,'at',u.at,'gallons',u.gallons,'total',u.total) from crm_fleet_fuel u where u.created_by=a.name and u.source='crew' and u.removed_at is null and (u.at at time zone 'America/Los_Angeles')::date=today) s),'[]'::jsonb));
end $f$;

revoke all on function public.crm_fleet_alert_add(text,text,bigint,timestamptz,text,text,text), public.crm_fleet_alert_scan(), public.crm_fleet_inspection_add(jsonb,text,text), public.crm_fleet_fuel_add(jsonb,text,text), public.crm_fleet2(jsonb), public.crm_crew_fleet(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.crm_fleet2(jsonb) to authenticated;
grant execute on function public.crm_crew_fleet(uuid,text,jsonb) to anon, authenticated;

/* every 10 minutes; the scan only adds rows to crm_fleet_alert and the admin's flag menu */
select cron.schedule('crm-fleet-alerts','*/10 * * * *','select public.crm_fleet_alert_scan()');
