/* Fleet & GPS, part 6: stops between trips, tank sensor (fill-ups and fast drops), fuel purchase checks, truck battery,
   drivers send their own papers from the phone page, and the Monday driving summary (off until an admin turns it on). */

/* Motive's list sends gallons burned so far (34,902) when a truck has no tank sensor, and the sync saved it as a percent. A percent is 0 to 100. */
create or replace function public.crm_fleet_pct_guard() returns trigger language plpgsql set search_path to 'public' as $$
begin if new.fuel_pct is not null and new.fuel_pct not between 0 and 100 then new.fuel_pct := null; end if; return new; end $$;
drop trigger if exists crm_fleet_pct_guard on public.motive_locations;
create trigger crm_fleet_pct_guard before insert or update on public.motive_locations for each row execute function public.crm_fleet_pct_guard();
drop trigger if exists crm_fleet_pct_guard on public.motive_vehicles;
create trigger crm_fleet_pct_guard before insert or update on public.motive_vehicles for each row execute function public.crm_fleet_pct_guard();
update public.motive_vehicles set fuel_pct=null where fuel_pct not between 0 and 100;

alter table public.crm_fleet_truck add column if not exists tank_gal numeric check (tank_gal between 5 and 400);

create table if not exists public.crm_fleet_paper(
  id uuid primary key default gen_random_uuid(), op text unique, person text not null, type text not null, number text, expires_on date, files jsonb not null default '[]',
  at timestamptz not null default now(), status text not null default 'new' check (status in ('new','ok','no')), why text, done_by text, done_at timestamptz);
alter table public.crm_fleet_paper enable row level security;
revoke all on public.crm_fleet_paper from anon, authenticated;

insert into public.crm_fleet_alert_rule(kind,sort,label,hint,is_on,notify,num,unit) values
 ('fuel_check',15,'Fuel purchase does not add up','More gallons than the tank holds, the truck was somewhere else, or two fill-ups close together',true,true,null,null),
 ('fuel_drop',16,'Tank level dropped fast','While parked, on trucks with a tank sensor. The sensor can be wrong, so look at the truck',true,true,20,'percent'),
 ('battery',17,'Truck battery is low','On trucks that report it',true,true,12,'volts'),
 ('paper_sent',18,'A driver sent a paper','From their phone page, waiting for the office',true,true,null,null)
on conflict (kind) do nothing;

/* meters between two points */
create or replace function public.crm_fleet_m(a1 float8, o1 float8, a2 float8, o2 float8) returns float8 language sql immutable set search_path to 'public' as $$
  select 6371000*2*asin(least(1,sqrt(power(sin(radians(a1-a2)/2),2)+cos(radians(a2))*cos(radians(a1))*power(sin(radians(o1-o2)/2),2)))) $$;

/* where each truck stood between two trips, and what is there: a geofence, one of that day's job addresses, or somewhere else */
create or replace function public.crm_fleet_stops(d1 date, d2 date, mins int default 10) returns jsonb language sql stable security definer set search_path to 'public' as $$
with t as (select vehicle_id v, at a, (data->>'end_time')::timestamptz e, nullif(data->>'destination','') ad, (data->>'destination_lat')::float8 la, (data->>'destination_lon')::float8 lo
    from motive_records where kind='driving_periods' and at>=(d1::timestamp at time zone 'America/Los_Angeles')-interval '1 day' and at<((d2+2)::timestamp at time zone 'America/Los_Angeles') and nullif(data->>'end_time','') is not null and (data->>'destination_lat')::float8>0),
s as (select v, e, lead(a) over (partition by v order by a) n, ad, la, lo from t),
q as (select s.*, (e at time zone 'America/Los_Angeles')::date d, (n at time zone 'America/Los_Angeles')::date nd from s),
k as (select q.*, extract(epoch from (coalesce(n,now())-e))/60 m from q where d between d1 and d2 and coalesce(n,now())-e>=make_interval(mins=>mins)),
j0 as materialized (select o.id, o.quote_number qn, o.customer_name cn, o.service_date d, z.k, z.q from crm_opportunities o cross join lateral crm_fleet_job_stops(o) z
    where o.service_date between d1-3 and d2 and o.status in ('booked','completed') and coalesce(o.extra->>'test','')<>'true'),
j as (select j0.*, p.lat, p.lon from j0 left join crm_fleet_place p on p.q=j0.q)
select coalesce(jsonb_agg(jsonb_build_object('vehicle_id',k.v,'number',w.number,'in',k.e,'out',k.n,'mins',round(k.m),'night',k.n is not null and k.nd>k.d,'address',k.ad,'lat',k.la,'lon',k.lo,'driver',dr.driver,'geo',g.name,
   'opp',jj.id,'quote',jj.qn,'customer',jj.cn,'stop',jj.k,'kind',case when g.name is not null then 'geo' when jj.id is not null then 'job' else 'other' end) order by k.e desc),'[]'::jsonb)
from k left join motive_vehicles w on w.id=k.v
 left join crm_fleet_driver dr on dr.vehicle_id=k.v and dr.trip_id='' and dr.day=k.d
 left join lateral (select f.name from crm_fleet_geo f where f.active and case when f.radius is null then crm_fleet_geo_poly(f.points) @> point(k.lo,k.la) else crm_fleet_m(k.la,k.lo,f.lat,f.lon)<=f.radius end limit 1) g on true
 /* a job of that day or the 3 days before (long moves); its address counts within 250 m, or on the same street in the same ZIP code */
 left join lateral (select j.* from j where k.d between j.d and j.d+3 and (crm_fleet_m(k.la,k.lo,j.lat,j.lon)<=250
     or (substring(k.ad from '(\d{5})\s*$')=substring(j.q from '(\d{5})\s*$') and lower(substring(k.ad from '^\s*\d+\s+(?:[NSEWnsew]\.?\s+)?([[:alnum:]]{3,})'))=lower(substring(j.q from '^\s*\d+\s+(?:[NSEWnsew]\.?\s+)?([[:alnum:]]{3,})'))))
     order by k.d-j.d, crm_fleet_m(k.la,k.lo,j.lat,j.lon) nulls last limit 1) jj on true $$;

/* tank sensor: the middle reading of every 10 minutes, so one bad reading is not a fill-up. A change counts when the next reading agrees. */
create or replace function public.crm_fleet_tank(t1 timestamptz, t2 timestamptz, drop_pct numeric default 20) returns table(v bigint, at timestamptz, since timestamptz, kind text, a numeric, b numeric, lat float8, lon float8, place text)
language sql stable security definer set search_path to 'public' as $$
with b as (select l.vehicle_id v, to_timestamp(floor(extract(epoch from located_at)/600)*600) t, percentile_cont(0.5) within group (order by l.fuel_pct::float8) f, avg(coalesce(l.speed,0)) sp,
     (array_agg(l.lat order by located_at))[1] la, (array_agg(l.lon order by located_at))[1] lo, (array_agg(l.description order by located_at))[1] ds from motive_locations l where located_at>=t1 and located_at<t2 and l.fuel_pct between 0 and 100 group by 1,2),
s as (select *, lag(f) over w pf, lag(t) over w pt, lead(f) over w n1, lead(f,2) over w n2 from b window w as (partition by b.v order by b.t))
select s.v, s.t, s.pt, case when f>pf then 'fill' else 'drop' end, round(pf::numeric), round(case when f>pf then greatest(f,n1) else least(f,n1) end::numeric), la, lo, ds from s
where (greatest(f,n1)-pf>=15 and f-pf>=10 and n1-pf>=10) or (pf-f>=drop_pct and pf-n1>=drop_pct and pf-n2>=drop_pct and sp<5 and t-pt<=interval '40 minutes') $$;

/* what does not add up in one fuel purchase */
create or replace function public.crm_fleet_fuel_flags(q crm_fleet_fuel) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r text[] := '{}'; tank numeric; x record; n int; mv int; st text; ppg numeric; begin
  select tank_gal into tank from crm_fleet_truck where vehicle_id=q.vehicle_id;
  if q.fuel_type is distinct from 'DEF' and tank is not null and q.gallons>tank*1.05 then r := r||format('%s gallons, but the tank holds %s',trim(to_char(q.gallons,'FM9990.#'),'.'),trim(to_char(tank,'FM9990.#'),'.')); end if;
  if q.gallons>0 and q.total>0 and q.fuel_type is distinct from 'DEF' then ppg := q.total/q.gallons; if ppg<2 or ppg>9 then r := r||('$'||to_char(ppg,'FM9990.00')||' a gallon is not a normal price'); end if; end if;
  if q.vehicle_id is null then return to_jsonb(r); end if;
  select z.at into x from crm_fleet_fuel z where z.vehicle_id=q.vehicle_id and z.removed_at is null and z.id<>q.id and z.fuel_type is not distinct from q.fuel_type and z.at<=q.at and z.at>q.at-interval '4 hours' and (z.at<q.at or z.created_at<q.created_at) order by z.at desc limit 1;
  if found then r := r||'Another purchase for this truck less than 4 hours before'::text; end if;
  if q.odometer is not null then select z.odometer o into x from crm_fleet_fuel z where z.vehicle_id=q.vehicle_id and z.removed_at is null and z.at<q.at and z.odometer is not null order by z.at desc limit 1;
    if found and x.o>q.odometer then r := r||format('The odometer is lower than last time (%s)',to_char(x.o,'FM999,999,999')); end if; end if;
  select count(*), count(*) filter (where coalesce(speed,0)>5) into n, mv from motive_locations where vehicle_id=q.vehicle_id and located_at between q.at-interval '20 minutes' and q.at+interval '20 minutes';
  if n>=10 and mv=n then r := r||'The truck was driving the whole time around this purchase'::text; end if;
  select substring(description from ',\s*([A-Z]{2})\s*$') into st from motive_locations where vehicle_id=q.vehicle_id and located_at between q.at-interval '6 hours' and q.at+interval '6 hours' and description is not null order by abs(extract(epoch from located_at-q.at)) limit 1;
  if st is not null and nullif(q.state,'') is not null and st<>q.state then r := r||format('Bought in %s, but the truck was in %s',q.state,st); end if;
  if q.gallons>=15 and q.fuel_type is distinct from 'DEF' then
    select min(fuel_pct) filter (where located_at<q.at) lo, max(fuel_pct) filter (where located_at>q.at) hi, count(*) filter (where located_at<q.at) c1, count(*) filter (where located_at>q.at) c2 into x from motive_locations where vehicle_id=q.vehicle_id and fuel_pct between 0 and 100 and located_at between q.at-interval '3 hours' and q.at+interval '3 hours';
    if x.c1>=5 and x.c2>=5 and x.hi-x.lo<5 then r := r||'The tank sensor did not go up'::text; end if; end if;
  return to_jsonb(r); end $$;

create or replace function public.crm_fleet_more(p jsonb default '{}') returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me crm_users; adm boolean; action text := p->>'action'; tz text := 'America/Los_Angeles'; today date := (now() at time zone 'America/Los_Angeles')::date; d1 date; d2 date; w crm_fleet_paper; rid uuid; begin
  if not crm_motive_signed_in() then raise exception 'Please sign in'; end if;
  select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email) where au.id=(claims->>'sub')::uuid and u.active limit 1; adm := coalesce(me.role='admin',false);
  d2 := least(coalesce(nullif(p->>'to','')::date,today),today); d1 := greatest(coalesce(nullif(p->>'from','')::date,d2-6),d2-45);
  if action='stops' then return crm_fleet_stops(d1,d2,least(greatest(coalesce(nullif(p->>'mins','')::int,10),3),600));
  elsif action='tank' then
    return jsonb_build_object('events',coalesce((select jsonb_agg(to_jsonb(z)||jsonb_build_object('number',v.number,'gal',case when c.tank_gal is not null then round(abs(z.b-z.a)*c.tank_gal/100) end,
          'logged',exists (select 1 from crm_fleet_fuel f where f.vehicle_id=z.v and f.removed_at is null and f.at between z.since-interval '3 hours' and z.at+interval '3 hours')) order by z.at desc)
        from crm_fleet_tank(d1::timestamp at time zone tz,(d2+1)::timestamp at time zone tz) z left join motive_vehicles v on v.id=z.v left join crm_fleet_truck c on c.vehicle_id=z.v),'[]'::jsonb),
      'flags',coalesce((select jsonb_object_agg(f.id,x.r) from crm_fleet_fuel f cross join lateral (select crm_fleet_fuel_flags(f) r) x where f.removed_at is null and f.at>=(d1::timestamp at time zone tz) and f.at<((d2+1)::timestamp at time zone tz) and jsonb_array_length(x.r)>0),'{}'::jsonb));
  elsif action='battery' then
    return coalesce((select jsonb_agg(jsonb_build_object('vehicle_id',v.id,'number',v.number,'volts',l.battery_voltage,'at',l.located_at,'low',m.lo,'low_at',m.at) order by v.number) from motive_vehicles v
      cross join lateral (select battery_voltage, located_at from motive_locations where vehicle_id=v.id and battery_voltage>0 and located_at>now()-interval '30 days' order by located_at desc limit 1) l
      cross join lateral (select battery_voltage lo, located_at at from motive_locations where vehicle_id=v.id and battery_voltage>0 and located_at>now()-interval '14 days' order by battery_voltage limit 1) m),'[]'::jsonb);
  elsif action='tank_save' then
    if not exists (select 1 from motive_vehicles where id=(p->>'vehicle_id')::bigint) then raise exception 'Unknown truck'; end if;
    if nullif(p->>'tank_gal','')::numeric not between 5 and 400 then raise exception 'The tank size must be between 5 and 400 gallons.'; end if;
    insert into crm_fleet_truck(vehicle_id,tank_gal,updated_by,updated_at) values ((p->>'vehicle_id')::bigint,nullif(p->>'tank_gal','')::numeric,me.name,now()) on conflict (vehicle_id) do update set tank_gal=excluded.tank_gal, updated_by=excluded.updated_by, updated_at=now(); return '{"ok":true}'::jsonb;
  end if;
  if action in ('papers','paper_ok','paper_no','note_get','note_save') and not adm then raise exception 'Only an admin can do this.'; end if;
  if action='papers' then return coalesce((select jsonb_agg(to_jsonb(x)-'op' order by x.at) from crm_fleet_paper x where status='new'),'[]'::jsonb);
  elsif action in ('paper_ok','paper_no') then
    select * into w from crm_fleet_paper where id=(p->>'id')::uuid for update; if not found then raise exception 'This paper is gone.'; end if;
    if w.status<>'new' then return jsonb_build_object('ok',true,'already',w.status); end if;
    if action='paper_ok' then insert into crm_fleet_doc(owner,person,type,number,expires_on,files,created_by) values ('driver',w.person,w.type,nullif(left(trim(p->>'number'),60),''),nullif(p->>'expires_on','')::date,w.files,w.person||' (phone page)') returning id into rid;
    elsif nullif(trim(p->>'why'),'') is null then raise exception 'Say what is wrong, so the driver can send it again.'; end if;
    update crm_fleet_paper set status=case action when 'paper_ok' then 'ok' else 'no' end, why=nullif(left(trim(p->>'why'),300),''), done_by=me.name, done_at=now() where id=w.id;
    update crm_fleet_alert set done_at=now(), done_by=me.name, note=case action when 'paper_ok' then 'Approved' else 'Sent back' end where key='paper:'||w.id and done_at is null; return jsonb_build_object('ok',true,'doc',rid);
  elsif action='note_get' then return coalesce((select value from crm_settings where key='fleet_weekly_note'),'{"on":false}'::jsonb);
  elsif action='note_save' then insert into crm_settings(key,value) values ('fleet_weekly_note',jsonb_build_object('on',coalesce((p->>'on')::boolean,false),'by',me.name,'at',now())) on conflict (key) do update set value=excluded.value; return '{"ok":true}'::jsonb;
  end if;
  raise exception 'Unknown action';
end $$;

/* movers' phone page: my papers. Only for people the admin put on the Cleared to drive list. */
create or replace function public.crm_crew_papers(token uuid, action text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a crm_crew_access; today date := (now() at time zone 'America/Los_Angeles')::date; r jsonb; rid uuid; f jsonb; begin
  select * into a from crm_crew_access c where c.token=crm_crew_papers.token and c.active;
  if not found then raise exception 'This crew link is not active. Ask the office for a new link.'; end if;
  select value into r from crm_settings where key='fleet_quals';
  if r is null or not exists (select 1 from jsonb_array_elements_text(r->'drivers') z where lower(trim(z))=lower(trim(a.name))) then if action='get' then return '{"papers":[]}'::jsonb; end if; raise exception 'The office did not ask you for papers.'; end if;
  if action='send' then
    select id into rid from crm_fleet_paper where op=left(p->>'op',64); if found then return jsonb_build_object('id',rid); end if;
    if nullif(p->>'op','') is null then raise exception 'Try again.'; end if;
    if not exists (select 1 from jsonb_array_elements_text(r->'types') z where z=p->>'type') then raise exception 'The office does not need this paper.'; end if;
    if jsonb_typeof(p->'files') is distinct from 'array' or jsonb_array_length(p->'files') not between 1 and 6 then raise exception 'Take a picture of the paper.'; end if;
    for f in select z from jsonb_array_elements(p->'files') z loop if coalesce(f->>'path','') !~ '^fleet/crew/[\w-]+/[\w-]+\.(jpg|png)$' then raise exception 'Bad picture'; end if; end loop;
    if nullif(p->>'expires_on','')::date < today then raise exception 'This paper has already expired. Send the new one.'; end if;
    if (select count(*) from crm_fleet_paper where person=a.name and at>now()-interval '1 day')>=15 then raise exception 'Too many papers today. Call the office.'; end if;
    update crm_fleet_paper set status='no', why='Replaced by a newer picture', done_by=a.name, done_at=now() where person=a.name and type=p->>'type' and status='new';
    update crm_fleet_alert x set done_at=now(), done_by=a.name, note='Replaced' where x.done_at is null and x.kind='paper_sent' and exists (select 1 from crm_fleet_paper q where x.key='paper:'||q.id and q.status='no');
    insert into crm_fleet_paper(op,person,type,number,expires_on,files) values (left(p->>'op',64),a.name,p->>'type',nullif(left(trim(p->>'number'),60),''),nullif(p->>'expires_on','')::date,(select jsonb_agg(jsonb_build_object('path',z->>'path','name',p->>'type')) from jsonb_array_elements(p->'files') z)) returning id into rid;
    perform crm_fleet_alert_add('paper_sent','paper:'||rid,null,now(),a.name||' sent a paper: '||(p->>'type'),'Check it in Workforce, Cleared to drive','low');
    return jsonb_build_object('id',rid);
  elsif action<>'get' then raise exception 'Unknown action'; end if;
  return jsonb_build_object('today',today,'papers',(select coalesce(jsonb_agg(jsonb_build_object('type',z.t,'expires_on',d.expires_on,'has',d.id is not null,'sent',q.at,'back',case when q.id is null then b.why end) order by z.o),'[]'::jsonb)
    from jsonb_array_elements_text(r->'types') with ordinality z(t,o)
    left join lateral (select id, expires_on, created_at from crm_fleet_doc x where owner='driver' and removed_at is null and lower(trim(person))=lower(trim(a.name)) and lower(type)=lower(z.t) order by coalesce(expires_on,'9999-01-01'::date) desc limit 1) d on true
    left join lateral (select id, at from crm_fleet_paper x where person=a.name and type=z.t and status='new' order by at desc limit 1) q on true
    left join lateral (select why from (select * from crm_fleet_paper x where person=a.name and type=z.t order by at desc limit 1) y where y.status='no' and y.at>coalesce(d.created_at,'-infinity')) b on true));
end $$;

/* Monday morning, San Diego time: last week's driving on each mover's phone page. Nothing is texted. */
create or replace function public.crm_fleet_weekly_notes() returns int language plpgsql security definer set search_path to 'public' as $$
declare l timestamp := now() at time zone 'America/Los_Angeles'; mon date; x jsonb; n int := 0; k text; begin
  if not coalesce((select (value->>'on')::boolean from crm_settings where key='fleet_weekly_note'),false) or extract(isodow from l)<>1 or extract(hour from l) not between 8 and 11 then return 0; end if;
  mon := l::date;
  for x in select z from jsonb_array_elements(crm_fleet_week(mon-7,mon-1)) z where z->>'score' is not null and exists (select 1 from crm_crew_access a where a.active and a.name=z->>'name') loop
    select string_agg(case key when 'tailgating' then 'following too close' when 'hard_corner' then 'hard turn' when 'hard_brake' then 'hard braking' when 'hard_accel' then 'hard start' when 'seat_belt_violation' then 'no seat belt' else lower(replace(key,'_',' ')) end||case when value::int>1 then ' '||value||' times' else '' end,', ' order by value::int desc) into k from jsonb_each_text(x->'kinds');
    insert into crm_fleet_msg(op,person,from_office,body,by,via) values ('week|'||mon||'|'||(x->>'name'),x->>'name',true,'Your driving last week: '||round((x->>'miles')::numeric)||' miles, score '||(x->>'score')||' out of 100. '||coalesce('The cameras noted: '||k||'.','No safety events. Great job, thank you.'),'Weekly summary','crew') on conflict (op) do nothing;
    n := n+1; end loop; return n; end $$;

create or replace function public.crm_fleet_more_scan() returns void language plpgsql security definer set search_path to 'public' as $$
declare x record; c numeric; tz text := 'America/Los_Angeles'; begin
  for x in select f.id, f.vehicle_id, f.at, coalesce('Truck '||v.number,f.truck,'A truck') who, z.r from crm_fleet_fuel f left join motive_vehicles v on v.id=f.vehicle_id cross join lateral (select crm_fleet_fuel_flags(f) r) z where f.removed_at is null and f.created_at>now()-interval '3 days' and jsonb_array_length(z.r)>0 loop
    perform crm_fleet_alert_add('fuel_check','fuelchk:'||x.id,x.vehicle_id,x.at,x.who||': a fuel purchase does not add up',(select string_agg(q,'. ') from jsonb_array_elements_text(x.r) q),'medium'); end loop;
  select greatest(coalesce(num,20),10) into c from crm_fleet_alert_rule where kind='fuel_drop';
  for x in select z.*, v.number from crm_fleet_tank(now()-interval '2 days',now(),c) z left join motive_vehicles v on v.id=z.v where z.kind='drop' loop
    perform crm_fleet_alert_add('fuel_drop','drop:'||x.v||':'||extract(epoch from x.at)::bigint,x.v,x.at,'Truck '||x.number||': the tank dropped from '||x.a||'% to '||x.b||'% while parked',concat_ws(', ',x.place,to_char(x.at at time zone tz,'Mon FMDD, FMHH12:MI AM'))||'. The sensor can be wrong, so look at the truck','medium'); end loop;
  select coalesce(num,12) into c from crm_fleet_alert_rule where kind='battery';
  for x in select l.vehicle_id v, (l.located_at at time zone tz)::date d, min(l.battery_voltage) b, max(l.located_at) at, max(v.number) num from motive_locations l join motive_vehicles v on v.id=l.vehicle_id where l.located_at>now()-interval '1 day' and l.battery_voltage>5 and l.battery_voltage<c group by 1,2 having count(*)>=3 loop
    perform crm_fleet_alert_add('battery','battery:'||x.v||':'||x.d,x.v,x.at,'Truck '||x.num||': the battery is low, '||round(x.b,1)||' volts','Charge or test it before the next job','medium'); end loop;
end $$;

revoke all on function public.crm_fleet_pct_guard(), public.crm_fleet_m(float8,float8,float8,float8), public.crm_fleet_stops(date,date,int), public.crm_fleet_tank(timestamptz,timestamptz,numeric), public.crm_fleet_fuel_flags(crm_fleet_fuel), public.crm_fleet_weekly_notes(), public.crm_fleet_more_scan() from public, anon, authenticated;
revoke all on function public.crm_fleet_more(jsonb), public.crm_crew_papers(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.crm_fleet_more(jsonb) to authenticated;
grant execute on function public.crm_crew_papers(uuid,text,jsonb) to anon, authenticated;
select cron.schedule('crm-fleet-more','7,17,27,37,47,57 * * * *','select public.crm_fleet_more_scan()');
select cron.schedule('crm-fleet-weekly-note','20 * * * 1','select public.crm_fleet_weekly_notes()');
