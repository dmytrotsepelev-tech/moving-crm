/* Fleet & GPS against Motive, page by page: the parts that live in the database.
   Existing functions are changed in place by exact text (pt below stops with an error if the text is not there exactly once), so work
   other people did in them stays. New columns and one new log table; nothing is deleted. Nothing here texts or emails anybody. */
create function pg_temp.pt(fn text, variadic e text[]) returns void language plpgsql as $f$
declare o oid; d text; i int; n int; begin
  select p.oid into strict o from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname=fn;
  d := replace(pg_get_functiondef(o),chr(13),'');
  for i in 1..array_length(e,1)/2 loop
    n := (length(d)-length(replace(d,e[2*i-1],'')))/length(e[2*i-1]);
    if n<>1 then raise exception '%: found % times: %',fn,n,left(e[2*i-1],90); end if;
    d := replace(d,e[2*i-1],e[2*i]);
  end loop;
  execute d; end $f$;

/* ---------- columns ---------- */
alter table crm_fleet_schedule add column if not exists start_hours numeric;
alter table crm_fleet_asset add column if not exists truck text;
alter table crm_fleet_geo add column if not exists stay_min integer check (stay_min between 5 and 1440);
alter table crm_fleet_share add column if not exists to_lat double precision, add column if not exists to_lon double precision;
alter table crm_fleet_coach add column if not exists read_at timestamptz;
alter table crm_fleet_coach drop constraint if exists crm_fleet_coach_status_check;
alter table crm_fleet_coach add constraint crm_fleet_coach_status_check check (status in ('pending_review','coachable','reviewed','coached','dismissed'));
/* a 3 minute dash cam video is bigger than 50 MB */
update storage.buckets set file_size_limit=209715200 where id='motive-media' and file_size_limit<209715200;

/* ---------- who set a truck in the shop or back in service, and when ---------- */
create table if not exists crm_fleet_avail_log(id bigint generated always as identity primary key, vehicle_id bigint not null, status text not null, note text, by text, at timestamptz not null default now());
alter table crm_fleet_avail_log enable row level security;
create or replace function crm_fleet_avail_log_trg() returns trigger language plpgsql security definer set search_path to 'public' as $f$ begin
  if tg_op='INSERT' or (new.status,new.note) is distinct from (old.status,old.note) then insert into crm_fleet_avail_log(vehicle_id,status,note,by) values (new.vehicle_id,new.status,new.note,new.updated_by); end if; return new; end $f$;
revoke all on function crm_fleet_avail_log_trg() from public, anon, authenticated;
drop trigger if exists crm_fleet_avail_log_t on crm_fleet_avail;
create trigger crm_fleet_avail_log_t after insert or update on crm_fleet_avail for each row execute function crm_fleet_avail_log_trg();
select pg_temp.pt('crm_motive_maint',
 $a$from crm_fleet_avail v),'{}'::jsonb));$a$, $a$from crm_fleet_avail v),'{}'::jsonb),
      'avail_log', coalesce((select jsonb_agg(to_jsonb(l) order by l.id desc) from (select * from crm_fleet_avail_log order by id desc limit 300) l),'[]'::jsonb));$a$,
 /* a plan by miles or engine hours starts counting from today's reading when nobody typed one */
 $a$(vehicle_id,service,every_miles,every_days,every_hours,start_on,start_miles,created_by)$a$, $a$(vehicle_id,service,every_miles,every_days,every_hours,start_on,start_miles,start_hours,created_by)$a$,
 $a$nullif(p->>'start_on','')::date, nullif(p->>'start_miles','')::numeric, who) returning id into rid;$a$,
 $a$nullif(p->>'start_on','')::date, coalesce(nullif(p->>'start_miles','')::numeric,(select round(odometer) from motive_vehicles where id=vid)), coalesce(nullif(p->>'start_hours','')::numeric,(select round(engine_hours) from motive_vehicles where id=vid)), who) returning id into rid;$a$,
 $a$start_miles=nullif(p->>'start_miles','')::numeric where id=rid$a$, $a$start_miles=coalesce(nullif(p->>'start_miles','')::numeric,start_miles), start_hours=coalesce(nullif(p->>'start_hours','')::numeric,start_hours) where id=rid$a$);
update crm_fleet_schedule s set start_miles=coalesce(s.start_miles,round(v.odometer)), start_hours=coalesce(s.start_hours,round(v.engine_hours)) from motive_vehicles v where v.id=s.vehicle_id and (s.start_miles is null or s.start_hours is null);

/* ---------- weekly score: Motive sends every speeding event with status "invalid", also the real ones, so that word is not a reason to skip it.
   Only an event somebody dismissed is skipped. A driver marked in the CRM wins over Motive's name. ---------- */
select pg_temp.pt('crm_fleet_week',
 $a$ and not (kind='speeding_events' and data->>'status'='invalid')$a$, '',
 $a$coalesce(nullif(r.driver_name,''),
      case when$a$, $a$coalesce(
      case when$a$,
 $a$x.day=(r.at at time zone 'America/Los_Angeles')::date limit 1)) drv,$a$, $a$x.day=(r.at at time zone 'America/Los_Angeles')::date limit 1),
      nullif(r.driver_name,'')) drv,$a$,
 $a$lower(coalesce(data->'metadata'->>'severity',data->>'severity','')) sev$a$, $a$case when data->>'type'='crash' or lower(coalesce(data->'metadata'->>'severity',data->>'severity',''))='critical' then 'high' else lower(coalesce(data->'metadata'->>'severity',data->>'severity','')) end sev$a$);

/* ---------- alerts ---------- */
select pg_temp.pt('crm_fleet_alert_scan',
 $a$ and coalesce(r.data->>'status','')<>'invalid'$a$, $a$ and coalesce(r.data->>'coaching_status','')<>'dismissed' and not exists (select 1 from crm_fleet_coach k where k.event_id=r.id and k.status='dismissed')$a$,
 /* every collision is its own alert */
 $a$  for x in select r.vehicle_id, (r.at at time zone tz)::date d, max(r.at) at, count(*) n, bool_or(r.data->>'type'='crash') crash$a$,
 $a$  for x in select r.id, r.vehicle_id, r.at, coalesce(v.number,'?') num, r.data->>'location' loc from motive_records r left join motive_vehicles v on v.id=r.vehicle_id where r.kind='driver_performance_events' and r.at>now()-interval '7 days' and r.data->>'type'='crash'
       and coalesce(r.data->>'coaching_status','')<>'dismissed' and not exists (select 1 from crm_fleet_coach k where k.event_id=r.id and k.status='dismissed') loop
    perform crm_fleet_alert_add('safety','crash:'||x.id,x.vehicle_id,x.at,'Truck '||x.num||': the camera noted a collision',concat_ws(', ',nullif(x.loc,''),to_char(x.at at time zone tz,'Mon FMDD, FMHH12:MI AM')),'high');
  end loop;
  /* once an alert is marked done, only what happens after that makes a new one */
  for x in select r.vehicle_id, (r.at at time zone tz)::date d, max(r.at) at, count(*) n, max(dn.at) dn, false crash$a$,
 $a$     from motive_records r left join motive_vehicles v on v.id=r.vehicle_id where r.kind='driver_performance_events' and r.at>now()-interval '7 days'
       and (r.data->>'type'='crash' or r.data->'metadata'->>'severity'='high') group by 1,2 loop$a$,
 $a$     from motive_records r left join motive_vehicles v on v.id=r.vehicle_id left join lateral (select max(a.done_at) at from crm_fleet_alert a where a.kind='safety' and a.done_at is not null and a.key like 'safety:'||r.vehicle_id||':'||(r.at at time zone tz)::date||'%') dn on true
       where r.kind='driver_performance_events' and r.at>now()-interval '7 days' and coalesce(r.data->>'type','')<>'crash' and r.data->'metadata'->>'severity' in ('high','critical')
       and coalesce(r.data->>'coaching_status','')<>'dismissed' and not exists (select 1 from crm_fleet_coach k where k.event_id=r.id and k.status='dismissed') and (dn.at is null or r.at>dn.at) group by 1,2 loop$a$,
 $a$'safety:'||x.vehicle_id||':'||x.d,x.vehicle_id$a$, $a$'safety:'||x.vehicle_id||':'||x.d||coalesce(':'||floor(extract(epoch from x.dn))::bigint,''),x.vehicle_id$a$,
 /* plans by hours count from the reading when the plan was made */
 $a$then l.engine_hours+s.every_hours end due_h$a$, $a$then coalesce(l.engine_hours,s.start_hours)+s.every_hours end due_h$a$,
 /* "due soon" and "overdue" are two alerts, so a soon that was marked done comes back when it is late */
 $a$'service:'||x.id||':'||coalesce(x.lid::text,'first'),x.vehicle_id$a$, $a$'service:'||x.id||':'||coalesce(x.lid::text,'first')||case when x.due_d<today or x.odo>=x.due_m or x.eh>=x.due_h then ':late' else '' end,x.vehicle_id$a$,
 $a$'at '||round(x.due_h)||' engine hours'),'medium');
    end if;$a$, $a$'at '||round(x.due_h)||' engine hours'),'medium');
      if x.due_d<today or x.odo>=x.due_m or x.eh>=x.due_h then update crm_fleet_alert set done_at=now(), done_by='CRM', note='Now overdue' where key='service:'||x.id||':'||coalesce(x.lid::text,'first') and done_at is null; end if;
      update crm_fleet_alert set done_at=now(), done_by='CRM', note='Service done' where kind='service_due' and done_at is null and key like 'service:'||x.id||':%' and key not like 'service:'||x.id||':'||coalesce(x.lid::text,'first')||'%';
    else update crm_fleet_alert set done_at=now(), done_by='CRM', note='Service done' where kind='service_due' and done_at is null and key like 'service:'||x.id||':%';
    end if;$a$,
 $a$'doc:'||x.id||':'||x.expires_on,x.vehicle_id$a$, $a$'doc:'||x.id||':'||x.expires_on||case when x.expires_on<today then ':late' else '' end,x.vehicle_id$a$,
 $a$'Expires '||to_char(x.expires_on,'Mon FMDD, YYYY'),case when x.expires_on<today then 'high' else 'medium' end);$a$, $a$'Expires '||to_char(x.expires_on,'Mon FMDD, YYYY'),case when x.expires_on<today then 'high' else 'medium' end);
    if x.expires_on<today then update crm_fleet_alert set done_at=now(), done_by='CRM', note='Now expired' where key='doc:'||x.id||':'||x.expires_on and done_at is null; end if;$a$,
 /* what is over closes itself */
 $a$  /* yesterday, once the day is over: who drove$a$, $a$  update crm_fleet_alert a set done_at=now(), done_by='CRM', note='Plugged in again' where a.kind='gateway' and a.done_at is null and exists (select 1 from motive_webhook_events e where e.action='vehicle_gateway_disconnect_ended' and e.payload->>'id'=substr(a.key,9));
  update crm_fleet_alert a set done_at=now(), done_by='CRM', note='The fault is gone' where a.kind='fault' and a.done_at is null and exists (select 1 from motive_faults f where f.id::text=split_part(a.key,':',2) and lower(f.status) in ('closed','inactive','resolved'));
  /* yesterday, once the day is over: who drove$a$);
select pg_temp.pt('crm_fleet_rental_scan',
 $a$'rental:'||x.id||':'||x.return_by,x.vehicle_id$a$, $a$'rental:'||x.id||':'||x.return_by||case when x.return_by<today then ':late' else '' end,x.vehicle_id$a$,
 $a$  end loop; end $a$, $a$    if x.return_by<today then update crm_fleet_alert set done_at=now(), done_by='CRM', note='Now late' where key='rental:'||x.id||':'||x.return_by and done_at is null; end if;
  end loop; end $a$);

/* ---------- office functions ---------- */
select pg_temp.pt('crm_fleet2',
 $a$'by',updated_by,'at',updated_at)) from crm_fleet_coach)$a$, $a$'by',updated_by,'at',updated_at,'read',read_at)) from crm_fleet_coach)$a$,
 /* a day is finished only when every trip on it has a name */
 $a$string_agg(distinct r.driver_name,', ') md$a$, $a$string_agg(distinct r.driver_name,', ') md,
          count(*) filter (where ud.u) un, sum(nullif(regexp_replace(coalesce(r.data->>'distance',''),'[^0-9.]','','g'),'')::numeric) filter (where ud.u) umi$a$,
 $a$from motive_records r where r.kind='driving_periods' and r.at>=(d1::timestamp at time zone tz)$a$, $a$from motive_records r cross join lateral (select coalesce(r.driver_name,'')='' and not exists (select 1 from crm_fleet_driver m where m.vehicle_id=r.vehicle_id and (m.trip_id=r.id or (m.trip_id<>'' and r.at between m.from_ts-interval '1 second' and m.to_ts+interval '1 second'))) u) ud where r.kind='driving_periods' and r.at>=(d1::timestamp at time zone tz)$a$,
 $a$'t1',t.t1,'t2',t.t2,'motive',t.md,$a$, $a$'t1',t.t1,'t2',t.t2,'motive',t.md,'un',t.un,'umi',round(coalesce(t.umi,0),1),$a$,
 $a$not in ('pending_review','reviewed','coached','dismissed')$a$, $a$not in ('pending_review','coachable','reviewed','coached','dismissed')$a$,
 /* with "clear" an emptied name or note is saved as empty */
 $a$driver=coalesce(excluded.driver,crm_fleet_coach.driver), note=coalesce(nullif(excluded.note,''),crm_fleet_coach.note),$a$,
 $a$driver=case when p->>'clear'='true' then excluded.driver else coalesce(excluded.driver,crm_fleet_coach.driver) end, note=case when p->>'clear'='true' then nullif(excluded.note,'') else coalesce(nullif(excluded.note,''),crm_fleet_coach.note) end, read_at=case when excluded.note is not distinct from crm_fleet_coach.note then crm_fleet_coach.read_at end,$a$,
 /* problems of one inspection can be fixed one by one */
 $a$    update crm_fleet_inspection set status='resolved', resolved_by=me.name$a$, $a$    if jsonb_typeof(p->'items')='array' and jsonb_array_length(p->'items')>0 then
      update crm_fleet_inspection i set defects=(select jsonb_agg(case when z.d->'fixed' is null and p->'items' @> to_jsonb((z.o-1)::int) then z.d||jsonb_build_object('fixed',jsonb_build_object('by',me.name,'at',now(),'note',left(p->>'note',600))) else z.d end order by z.o) from jsonb_array_elements(i.defects) with ordinality z(d,o))
        where id=(p->>'id')::uuid and status in ('open','unsafe') returning id into rid;
      if rid is null then raise exception 'This inspection has no open problems.'; end if;
      if exists (select 1 from crm_fleet_inspection i, jsonb_array_elements(i.defects) z where i.id=rid and z->'fixed' is null) then
        /* the truck stops being unsafe once the unsafe problem is fixed */
        update crm_fleet_inspection i set status=case when exists (select 1 from jsonb_array_elements(i.defects) z where z->'fixed' is null and z->>'severity'='major') then 'unsafe' else 'open' end where id=rid;
        return jsonb_build_object('ok',true,'left',true); end if;
      rid := null;
    end if;
    update crm_fleet_inspection set status='resolved', resolved_by=me.name$a$,
 $a$ and z.key<>'doc:'||rid||':'||coalesce(p->>'expires_on','');$a$, $a$ and z.key not like 'doc:'||rid||':'||coalesce(p->>'expires_on','')||'%';$a$);

select pg_temp.pt('crm_fleet_work_api',
 $a$odometer=nullif(p->>'odometer','')::numeric, tax=nullif(p->>'tax','')::numeric, updated_by=me.name, updated_at=now()
        where id=rid$a$, $a$odometer=nullif(p->>'odometer','')::numeric, tax=nullif(p->>'tax','')::numeric, services=case when jsonb_typeof(p->'services')='array' then p->'services' else services end, updated_by=me.name, updated_at=now()
        where id=rid$a$,
 /* the box was ticked when the form opened and somebody took the tick away */
 $a$note=excluded.note, updated_by=excluded.updated_by, updated_at=now();
    end if;$a$, $a$note=excluded.note, updated_by=excluded.updated_by, updated_at=now();
    elsif p->>'was_shop'='true' then
      update crm_fleet_avail set status='in_service', note=null, updated_by=me.name, updated_at=now() where vehicle_id=vid and status='in_shop';
    end if;$a$,
 $a$where id=rid and status in ('open','in_progress'); return jsonb_build_object('ok',true);$a$, $a$where id=rid and status in ('open','in_progress') returning * into w;
    /* the truck was in the shop for this work order only */
    update crm_fleet_avail set status='in_service', note=null, updated_by=me.name, updated_at=now() where vehicle_id=w.vehicle_id and status='in_shop' and note=left(w.title,300)
      and not exists (select 1 from crm_fleet_work o where o.vehicle_id=w.vehicle_id and o.id<>w.id and o.status='in_progress');
    return jsonb_build_object('ok',true);$a$);

select pg_temp.pt('crm_fleet3',
 $a$t2-interval '32 days')$a$, $a$t2-case when nullif(p->>'geo','') is null then interval '32 days' else interval '93 days' end)$a$,
 /* a changed alert tick alone is not sent to Motive and does not cut the geofence off from later changes there */
 $a$      update crm_fleet_geo set name=left(trim(p->>'name'),100), category=p->>'category'$a$, $a$      select (q.name,q.category,coalesce(q.address,''),coalesce(q.note,'')) is not distinct from (left(trim(p->>'name'),100),p->>'category',coalesce(left(p->>'address',300),''),coalesce(left(p->>'note',500),''))
         and (q.lat,q.lon,q.radius,q.points) is not distinct from (g.lat,g.lon,g.radius,g.points) into same from crm_fleet_geo q where q.id=g.id;
      if same then
        update crm_fleet_geo set on_enter=coalesce((p->>'on_enter')::boolean,false), on_exit=coalesce((p->>'on_exit')::boolean,false), stay_min=case when p ? 'stay_min' then nullif(p->>'stay_min','')::int else stay_min end, updated_at=now() where id=g.id;
        return jsonb_build_object('id',g.id);
      end if;
      update crm_fleet_geo set name=left(trim(p->>'name'),100), category=p->>'category'$a$,
 $a$    rid := crm_fleet_geo_push(g.id, me.name);
    return jsonb_build_object('id',g.id,'req',rid);$a$, $a$    if p ? 'stay_min' then update crm_fleet_geo set stay_min=nullif(p->>'stay_min','')::int where id=g.id; end if;
    rid := crm_fleet_geo_push(g.id, me.name);
    return jsonb_build_object('id',g.id,'req',rid);$a$,
 $a$ mu record; tok uuid;$a$, $a$ mu record; tok uuid; same boolean;$a$,
 $a$    n := (p->>'hours')::int; if n is null or n not between 1 and 72 then raise exception 'Pick how long the link works.'; end if;
    insert into crm_fleet_share(vehicle_id,until,note,by) values (vid,now()+make_interval(hours=>n),left(p->>'note',200),me.name)$a$,
 $a$    if nullif(p->>'until','') is not null then t := (p->>'until')::timestamptz; if t<now()+interval '5 minutes' or t>now()+interval '14 days' then raise exception 'Pick an end between now and 14 days from now.'; end if;
    else n := (p->>'hours')::int; if n is null or n not between 1 and 72 then raise exception 'Pick how long the link works.'; end if; t := now()+make_interval(hours=>n); end if;
    if abs(nullif(p->>'to_lat','')::float8)>85 or abs(nullif(p->>'to_lon','')::float8)>180 then raise exception 'Pick the address again.'; end if;
    insert into crm_fleet_share(vehicle_id,until,note,by,to_lat,to_lon) values (vid,t,left(p->>'note',200),me.name,nullif(p->>'to_lat','')::float8,nullif(p->>'to_lon','')::float8)$a$);
/* the customer sees about how far the truck is from the address on the link; the address itself is never sent out */
select pg_temp.pt('crm_truck_share',
 $a$'until',s.until) from$a$, $a$'until',s.until,'mi',case when s.to_lat is not null and v.last_located_at>now()-interval '15 minutes' then round((crm_fleet_m(v.last_lat,v.last_lon,s.to_lat,s.to_lon)/1609.344*1.3)::numeric,1) end) from$a$);
select pg_temp.pt('crm_fleet_geo_pull',
 $a$(crm_fleet_geo.name,crm_fleet_geo.category,crm_fleet_geo.points,crm_fleet_geo.active) is distinct from (excluded.name,excluded.category,excluded.points,excluded.active)$a$,
 $a$(crm_fleet_geo.name,crm_fleet_geo.category,crm_fleet_geo.points,crm_fleet_geo.active,crm_fleet_geo.address,crm_fleet_geo.note) is distinct from (excluded.name,excluded.category,excluded.points,excluded.active,excluded.address,excluded.note)$a$,
 $a$address=excluded.address, points$a$, $a$address=excluded.address, note=excluded.note, points$a$);
select pg_temp.pt('crm_fleet_geo_scan',
 $a$(on_enter or on_exit)$a$, $a$(on_enter or on_exit or stay_min is not null)$a$,
 $a$      if g.on_exit and$a$, $a$      if g.stay_min is not null and not x.cut and x.t_in>greatest(now()-interval '12 hours',g.updated_at) and coalesce(x.t_out,now())-x.t_in>=make_interval(mins=>g.stay_min) and not exists (select 1 from crm_fleet_alert a where a.kind='geofence' and a.vehicle_id=x.vehicle_id and a.key like 'geostay:'||g.id||':%' and abs(extract(epoch from a.at-x.t_in))<900) then
        perform crm_fleet_alert_add('geofence','geostay:'||g.id||':'||x.vehicle_id||':'||floor(extract(epoch from x.t_in)),x.vehicle_id,x.t_in,'Truck '||n||' has been at '||g.name||' for more than '||g.stay_min||' minutes','Since '||to_char(x.t_in at time zone tz,'Mon FMDD, FMHH12:MI AM'),'medium'); end if;
      if g.on_exit and$a$);

/* ---------- accidents and equipment ---------- */
select pg_temp.pt('crm_fleet_book',
 $a$    update crm_fleet_incident set status=p->>'status',$a$, $a$    /* what the first report got wrong can be corrected; the log says what it was */
    if p ? 'kind' then
      if nullif(trim(p->>'driver'),'') is null or nullif(p->>'kind','') is null or (p->>'at')::timestamptz is null or (p->>'at')::timestamptz>now()+interval '5 minutes' then raise exception 'Check the kind, the driver and the time.'; end if;
      if vid is not null then select 'Truck '||number into tn from motive_vehicles where id=vid; if tn is null then raise exception 'Unknown truck'; end if; else tn := nullif(left(trim(p->>'truck'),80),''); end if;
      if tn is null then raise exception 'Pick the truck.'; end if;
      if (i.kind,i.driver,i.truck,date_trunc('minute',i.at)) is distinct from (left(p->>'kind',40),left(trim(p->>'driver'),80),tn,date_trunc('minute',(p->>'at')::timestamptz)) then
        update crm_fleet_incident set kind=left(p->>'kind',40), driver=left(trim(p->>'driver'),80), truck=tn, vehicle_id=vid, at=(p->>'at')::timestamptz, log=log||jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Corrected. Before: '||concat_ws(', ',i.kind,i.truck,i.driver,to_char(i.at at time zone 'America/Los_Angeles','Mon FMDD, YYYY FMHH12:MI AM')))) where id=i.id;
      end if;
    end if;
    update crm_fleet_incident set status=p->>'status', drivable=coalesce((p->>'drivable')::boolean,drivable),$a$,
 $a$    tn := coalesce(tn,nullif(left(trim(p->>'person'),80),'')$a$, $a$    tn := coalesce(tn,nullif(left(trim(p->>'truck'),80),''),nullif(left(trim(p->>'person'),80),'')$a$,
 $a$(a.vehicle_id,nullif(a.person,''),nullif(a.place,'')) is distinct from (vid,$a$, $a$(a.vehicle_id,a.truck,nullif(a.person,''),nullif(a.place,'')) is distinct from (vid,nullif(left(trim(p->>'truck'),80),''),$a$,
 $a$vehicle_id=vid, person=nullif(left(trim(p->>'person'),80),'')$a$, $a$vehicle_id=vid, truck=nullif(left(trim(p->>'truck'),80),''), person=nullif(left(trim(p->>'person'),80),'')$a$);

/* ---------- team: checklists and timecards ---------- */
select pg_temp.pt('crm_fleet_team',
 /* today's end of day list is not late before 6 PM */
 $a$ and coalesce(o.extra->>'test','')<>'true' and trim(c.nm)<>''
$a$, $a$ and coalesce(o.extra->>'test','')<>'true' and trim(c.nm)<>'' and (o.service_date<today or w.moment<>'end' or (now() at time zone tz)::time>='18:00')
$a$,
 /* one row per person, job and day; somebody who has not clocked out yet is on it too */
 $a$    return coalesce((select jsonb_agg(jsonb_build_object('opp',j.opp_id,'quote',o.quote_number,'day',o.service_date,'name',c->>'name','hours',c->'hours','in',c->'clock_in','out',c->'clock_out','on',c->'still_on') order by c->>'clock_in' desc)
      from (select distinct opp_id from crm_crew_log where kind='clock_in' and not coalesce(voided,false) and at>=(d1::timestamp at time zone tz) and at<((d2+1)::timestamp at time zone tz)) j
      join crm_opportunities o on o.id=j.opp_id cross join lateral jsonb_array_elements(crm_crew_clock(j.opp_id)) c where coalesce(o.extra->>'test','')<>'true' and c->>'name' not ilike 'test mover%'),'[]'::jsonb);$a$,
 $a$    return coalesce((with e as (select opp_id, name, kind, at, lead(kind) over w nk, lead(at) over w nat from crm_crew_log where kind in ('clock_in','clock_out') and not coalesce(voided,false) and at>=((d1-1)::timestamp at time zone tz) window w as (partition by opp_id, name order by at)),
        k as (select opp_id, name, (at at time zone tz)::date d, min(at) i, max(nat) filter (where nk='clock_out') u, round((sum(extract(epoch from nat-at)) filter (where nk='clock_out')/3600.0)::numeric,2) h, bool_or(nk is null) op,
            jsonb_agg(jsonb_build_object('in',at,'out',case when nk='clock_out' then nat end) order by at) parts from e where kind='clock_in' group by 1,2,3)
      select jsonb_agg(jsonb_build_object('opp',k.opp_id,'quote',o.quote_number,'day',k.d,'name',k.name,'hours',coalesce(k.h,0),'in',k.i,'out',k.u,'on',k.op,'parts',k.parts) order by k.i desc)
      from k join crm_opportunities o on o.id=k.opp_id where k.d between d1 and d2 and coalesce(o.extra->>'test','')<>'true' and k.name not ilike 'test mover%'),'[]'::jsonb);$a$);

/* ---------- GPS vs billed hours: a truck nobody linked by hand is matched by its number ---------- */
select pg_temp.pt('crm_motive',
 $a$      select jt.*, m.vehicle_id,
        case when m.vehicle_id is null then null else count(*) over (partition by jt.day, m.vehicle_id) end shared
      from jt left join crm_fleet_truckmap m on m.resource_id=jt.res),$a$,
 $a$      select jt.*, m.vehicle_id,
        case when m.vehicle_id is null then null else count(*) over (partition by jt.day, m.vehicle_id) end shared
      from jt left join lateral (select coalesce((select t.vehicle_id from crm_fleet_truckmap t where t.resource_id=jt.res),(select v.id from crm_dispatch_resources r join motive_vehicles v on crm_fleet_truck_match(r.name,v.number) where r.id=jt.res order by v.last_located_at desc nulls last limit 1)) vehicle_id) m on true),$a$,
 $a$driver_name, left(description,120), odometer) order by located_at)$a$, $a$driver_name, left(description,120), odometer, case when fuel_pct between 0 and 100 then round(fuel_pct,1) end) order by located_at)$a$);

/* ---------- History: the road between two GPS points counts, not only the points ---------- */
select pg_temp.pt('crm_motive2',
 $a$              min(3958.8*2*asin(sqrt(power(sin(radians(l.lat-(p->>'lat')::float8)/2),2)+cos(radians((p->>'lat')::float8))*cos(radians(l.lat))*power(sin(radians(l.lon-(p->>'lon')::float8)/2),2)))) mi
            from motive_locations l
            where l.located_at between t1 and t2
              and l.lat between (p->>'lat')::float8 - coalesce(nullif(p->>'mi','')::float8,0.5)/69.0 and (p->>'lat')::float8 + coalesce(nullif(p->>'mi','')::float8,0.5)/69.0
              and 3958.8*2*asin(sqrt(power(sin(radians(l.lat-(p->>'lat')::float8)/2),2)+cos(radians((p->>'lat')::float8))*cos(radians(l.lat))*power(sin(radians(l.lon-(p->>'lon')::float8)/2),2))) <= coalesce(nullif(p->>'mi','')::float8,0.5)$a$,
 $a$              min(sqrt(power(l.x+l.k*l.dx,2)+power(l.y+l.k*l.dy,2))) mi
            from (select z.*, case when z.dx*z.dx+z.dy*z.dy>0 then least(1,greatest(0,-(z.x*z.dx+z.y*z.dy)/(z.dx*z.dx+z.dy*z.dy))) else 0 end k
              /* miles east and north of the place, and the step to the next point when that one is less than 10 minutes and 5 miles away */
              from (select q.vehicle_id, q.located_at, q.driver_name, q.x, q.y, case when q.nt-q.located_at<interval '10 minutes' and abs(q.nx-q.x)<5 and abs(q.ny-q.y)<5 then q.nx-q.x else 0 end dx, case when q.nt-q.located_at<interval '10 minutes' and abs(q.nx-q.x)<5 and abs(q.ny-q.y)<5 then q.ny-q.y else 0 end dy
                from (select o.vehicle_id, o.located_at, o.driver_name, o.x, o.y, lead(o.located_at) over w nt, lead(o.x) over w nx, lead(o.y) over w ny
                  from (select vehicle_id, located_at, driver_name, (lon-(p->>'lon')::float8)*69.172*cos(radians((p->>'lat')::float8)) x, (lat-(p->>'lat')::float8)*69.0 y from motive_locations where located_at between t1 and t2 and lat is not null and lon is not null) o window w as (partition by o.vehicle_id order by o.located_at)) q) z) l
            where sqrt(power(l.x+l.k*l.dx,2)+power(l.y+l.k*l.dy,2)) <= coalesce(nullif(p->>'mi','')::float8,0.5)$a$);

/* ---------- the movers' phone page ---------- */
/* one driver's safety events, with the same rules as the weekly score */
create or replace function crm_fleet_driver_events(p_name text, d1 date) returns jsonb language sql stable security definer set search_path to 'public' as $f$
  select coalesce(jsonb_agg(jsonb_build_object('id',z.id,'at',z.at,'what',z.what,'sev',z.sev,'over',z.ov,'truck',z.num,'coached',z.status='coached','note',case when z.status='coached' then z.note end,'by',case when z.status='coached' then z.updated_by end,'read',z.read_at) order by z.at desc),'[]'::jsonb)
  from (select r.id, r.at, case when r.kind='speeding_events' then 'Speeding' else coalesce(r.data->'primary_behavior'->>0,r.data->>'type') end what, lower(coalesce(r.data->'metadata'->>'severity',r.data->>'severity','')) sev,
      round((r.data->>'max_over_speed_in_kph')::numeric*0.621371) ov, v.number num, c.status, c.note, c.updated_by, c.read_at, r.data->>'type' ty,
      coalesce(c.driver,(select x.driver from crm_fleet_driver x where x.vehicle_id=r.vehicle_id and x.trip_id<>'' and r.at between x.from_ts-interval '1 second' and x.to_ts+interval '1 second' limit 1),
        (select x.driver from crm_fleet_driver x where x.vehicle_id=r.vehicle_id and x.trip_id='' and x.day=(r.at at time zone 'America/Los_Angeles')::date limit 1),nullif(r.driver_name,'')) drv
    from motive_records r left join crm_fleet_coach c on c.event_id=r.id left join motive_vehicles v on v.id=r.vehicle_id
    where r.kind in ('driver_performance_events','speeding_events') and r.at>=(d1::timestamp at time zone 'America/Los_Angeles') and coalesce(c.status,'')<>'dismissed' and coalesce(r.data->>'coaching_status','')<>'dismissed') z
  where lower(trim(z.drv))=lower(trim(p_name)) and (z.sev<>'' or z.ty='crash') $f$;
revoke all on function crm_fleet_driver_events(text,date) from public, anon, authenticated;
select pg_temp.pt('crm_crew_walk',
 $a$  elsif action<>'get' then raise exception 'Unknown action'; end if;$a$, $a$  elsif action='mine' then
    mon := date_trunc('week',today)::date;
    return jsonb_build_object('events',crm_fleet_driver_events(a.name,today-90),'weeks',(select jsonb_agg(jsonb_build_object('from',mon-7*k,'w',crm_fleet_week(mon-7*k,mon-7*k+6,a.name)->0) order by k desc) from generate_series(0,11) k));
  elsif action='read' then
    /* only a coached event of this driver */
    update crm_fleet_coach set read_at=now() where event_id=p->>'id' and status='coached' and read_at is null and exists (select 1 from jsonb_array_elements(crm_fleet_driver_events(a.name,today-120)) z where z->>'id'=p->>'id');
    return '{"ok":true}'::jsonb;
  elsif action<>'get' then raise exception 'Unknown action'; end if;$a$,
 $a$'last',crm_fleet_week(mon-7,mon-1,a.name)->0);$a$, $a$'last',crm_fleet_week(mon-7,mon-1,a.name)->0,'unread',(select count(*) from jsonb_array_elements(crm_fleet_driver_events(a.name,today-30)) z where z->>'coached'='true' and z->>'read' is null));$a$);
select pg_temp.pt('crm_crew_fleet',
 $a$  if action in ('inspect','fuel') then$a$, $a$  /* the truck's own papers, for a stop or an accident. Drivers' and company papers are never sent here. */
  if action='papers' then
    return coalesce((select jsonb_build_object('truck','Truck '||v.number,'ymm',trim(concat_ws(' ',v.year,v.make,v.model)),'vin',coalesce(t.vin,v.vin),'plate',nullif(concat_ws(' ',coalesce(t.plate,v.plate),t.plate_state),''),'insurer',t.insurer,'policy',t.policy,
        'docs',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'type',d.type,'number',d.number,'expires_on',d.expires_on,'files',jsonb_array_length(d.files)) order by d.type) from crm_fleet_doc d where d.owner='vehicle' and d.vehicle_id=v.id and d.removed_at is null
          and not exists (select 1 from crm_fleet_doc n where n.owner='vehicle' and n.removed_at is null and n.vehicle_id=v.id and n.type=d.type and n.expires_on>d.expires_on)),'[]'::jsonb))
      from motive_vehicles v left join crm_fleet_truck t on t.vehicle_id=v.id where v.id=nullif(p->>'vehicle_id','')::bigint),'{}'::jsonb);
  elsif action='paper' then
    /* the place of one picture; only the upload function can open it */
    return (select jsonb_build_object('path',d.files->coalesce((p->>'i')::int,0)->>'path') from crm_fleet_doc d where d.id=(p->>'id')::uuid and d.owner='vehicle' and d.removed_at is null);
  end if;
  if action in ('inspect','fuel') then$a$,
 $a$i.vehicle_id=v.id and i.status in ('open','unsafe')),'[]'::jsonb)) z$a$, $a$i.vehicle_id=v.id and i.status in ('open','unsafe') and d->'fixed' is null),'[]'::jsonb),
          'unsafe',exists (select 1 from crm_fleet_inspection i where i.vehicle_id=v.id and i.status='unsafe') or exists (select 1 from crm_fleet_avail q where q.vehicle_id=v.id and q.status='out_of_service'),
          'avail',(select jsonb_build_object('status',q.status,'note',q.note) from crm_fleet_avail q where q.vehicle_id=v.id and q.status<>'in_service')) z$a$);
select pg_temp.pt('crm_crew_papers', $a$order by coalesce(expires_on,'9999-01-01'::date) desc limit 1$a$, $a$order by expires_on desc nulls last, created_at desc limit 1$a$);
select pg_temp.pt('crm_crew_msg', $a$'by',m.by,'at',m.at) order by m.id)$a$, $a$'by',m.by,'at',m.at,'read',case when not m.from_office then m.read_at end) order by m.id)$a$);
