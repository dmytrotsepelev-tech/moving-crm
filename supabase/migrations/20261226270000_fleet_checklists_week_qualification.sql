/* Fleet & GPS, part 5: checklists movers fill in on their phone page (Motive's walkthroughs), each driver's week with a score,
   who is cleared to drive, timecards from the movers' clock-ins, and the truck details Motive leaves empty.
   Office: crm_fleet_team(p). Movers: crm_crew_walk(token, action, p). RLS on, no policies. Nothing here texts or emails anybody. */
create table if not exists public.crm_fleet_walk(
  id uuid primary key default gen_random_uuid(), name text not null, moment text not null default 'any' check (moment in ('start','end','any')), steps jsonb not null default '[]', who jsonb not null default '[]',
  is_on boolean not null default false, created_by text, created_at timestamptz not null default now(), updated_by text, updated_at timestamptz not null default now(), removed_at timestamptz);
create table if not exists public.crm_fleet_walk_done(
  id uuid primary key default gen_random_uuid(), op text unique, walk_id uuid not null references public.crm_fleet_walk(id), name text not null, driver text not null, truck text, day date not null, at timestamptz not null default now(),
  answers jsonb not null, problems int not null default 0, gps jsonb, seen_by text, seen_at timestamptz);
create index if not exists crm_fleet_walk_done_day on public.crm_fleet_walk_done(day);
create table if not exists public.crm_fleet_truck(
  vehicle_id bigint primary key, vin text, plate text, plate_state text, gvwr numeric, box_ft numeric, tires text, bought_on date, price numeric, insurer text, policy text, note text, updated_by text, updated_at timestamptz not null default now());
do $$ declare t text; begin
  foreach t in array array['crm_fleet_walk','crm_fleet_walk_done','crm_fleet_truck'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop; end $$;
insert into public.crm_fleet_alert_rule(kind,sort,label,hint,is_on,notify,num,unit) values ('walk_problem',14,'Problem on a checklist','A mover answered Not done on a checklist step',true,false,null,null) on conflict (kind) do nothing;
/* the two that are set up in Motive, switched off until the office turns them on */
insert into public.crm_fleet_walk(name,moment,steps,created_by) select * from (values
 ('Start of day','start','[{"t":"Truck checked (use the Truck check button)","kind":"check","need":true},{"t":"Pads, straps and dollies are on the truck","kind":"check","need":true},{"t":"Fuel is enough for the day","kind":"check","need":true},{"t":"Phone is charged and the job address is right","kind":"check","need":true},{"t":"Seat belts on, phone away while driving","kind":"check","need":true}]'::jsonb,'CRM'),
 ('End of day','end','[{"t":"Truck is empty and swept","kind":"check","need":true},{"t":"Pads folded and counted","kind":"check","need":true},{"t":"Truck is parked, locked and the keys are back","kind":"check","need":true},{"t":"Picture of the inside of the truck","kind":"photo","need":false},{"t":"Anything broken or missing","kind":"text","need":false}]'::jsonb,'CRM')) z(a,b,c,d)
 where not exists (select 1 from public.crm_fleet_walk);

/* one row per driver: miles, trips, events, and a score that starts at 100. Name null = trips nobody is marked for.
   A person marked on one trip comes before the person marked for the whole day, and Motive's own driver comes first. */
create or replace function public.crm_fleet_week(d1 date, d2 date, p_name text default null) returns jsonb language sql stable security definer set search_path to 'public' as $f$
with b as (select d1::timestamp at time zone 'America/Los_Angeles' t1, (d2+1)::timestamp at time zone 'America/Los_Angeles' t2),
r as (select r.kind, r.id, r.at, r.data, coalesce(nullif(r.driver_name,''),
      case when r.kind<>'driving_periods' then (select c.driver from crm_fleet_coach c where c.event_id=r.id) end,
      (select x.driver from crm_fleet_driver x where x.vehicle_id=r.vehicle_id and x.trip_id<>'' and r.at between x.from_ts-interval '1 second' and x.to_ts+interval '1 second' limit 1),
      (select x.driver from crm_fleet_driver x where x.vehicle_id=r.vehicle_id and x.trip_id='' and x.day=(r.at at time zone 'America/Los_Angeles')::date limit 1)) drv,
      (select c.status from crm_fleet_coach c where c.event_id=r.id) cs
    from motive_records r, b where r.kind in ('driving_periods','driver_performance_events','speeding_events') and r.at>=b.t1 and r.at<b.t2),
e as (select drv, kind, id, at, case when kind='speeding_events' then 'Speeding' else coalesce(data->'primary_behavior'->>0,data->>'type') end what, lower(coalesce(data->'metadata'->>'severity',data->>'severity','')) sev
    from r where kind<>'driving_periods' and coalesce(cs,'')<>'dismissed' and coalesce(data->>'coaching_status','')<>'dismissed' and not (kind='speeding_events' and data->>'status'='invalid')),
ev as (select drv, count(*) n, count(*) filter (where sev='high') hi, count(*) filter (where what='Speeding') sp, sum(case sev when 'high' then 8 when 'medium' then 4 else 2 end) off from e where sev<>'' group by drv),
kinds as (select drv, jsonb_object_agg(what,c) k from (select drv, what, count(*) c from e where sev<>'' group by 1,2) z group by drv),
t as (select drv, count(*) trips, round(coalesce(sum(nullif(regexp_replace(coalesce(data->>'distance',''),'[^0-9.]','','g'),'')::numeric),0),1) mi, sum(extract(epoch from (nullif(data->>'end_time','')::timestamptz-at))) secs, count(distinct (at at time zone 'America/Los_Angeles')::date) days from r where kind='driving_periods' group by drv),
n as (select drv from t union select drv from ev)
select coalesce(jsonb_agg(jsonb_build_object('name',n.drv,'miles',coalesce(t.mi,0),'trips',coalesce(t.trips,0),'days',coalesce(t.days,0),'secs',round(coalesce(t.secs,0)),'events',coalesce(ev.n,0),'high',coalesce(ev.hi,0),'speeding',coalesce(ev.sp,0),'kinds',coalesce(kinds.k,'{}'::jsonb),
   'score',case when coalesce(t.mi,0)>=10 then greatest(0,100-coalesce(ev.off,0)) end) order by n.drv),'[]'::jsonb)
from n left join t on t.drv is not distinct from n.drv left join ev on ev.drv is not distinct from n.drv left join kinds on kinds.drv is not distinct from n.drv
where p_name is null or lower(trim(n.drv))=lower(trim(p_name)) $f$;

create or replace function public.crm_fleet_steps(s jsonb) returns jsonb language sql immutable set search_path to 'public' as $f$
  select coalesce(jsonb_agg(jsonb_build_object('t',left(trim(z->>'t'),200),'kind',case when z->>'kind' in ('check','text','number','photo') then z->>'kind' else 'check' end,'need',coalesce((z->>'need')::boolean,false)) order by o),'[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(s)='array' then s else '[]'::jsonb end) with ordinality q(z,o) where nullif(trim(z->>'t'),'') is not null $f$;

create or replace function public.crm_fleet_team(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me crm_users; adm boolean; action text := p->>'action'; tz text := 'America/Los_Angeles'; today date := (now() at time zone 'America/Los_Angeles')::date; d1 date; d2 date; s jsonb; rid uuid; vid bigint := nullif(p->>'vehicle_id','')::bigint; begin
  if not crm_motive_signed_in() then raise exception 'Please sign in'; end if;
  select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email) where au.id=(claims->>'sub')::uuid and u.active limit 1; adm := me.role='admin';
  d2 := coalesce(nullif(p->>'to','')::date,today); d1 := greatest(coalesce(nullif(p->>'from','')::date,d2-6),d2-92);

  if action='walks' then
    return jsonb_build_object('walks',coalesce((select jsonb_agg(to_jsonb(w) order by w.created_at,w.name) from crm_fleet_walk w where removed_at is null),'[]'::jsonb),
      'done',coalesce((select jsonb_agg((to_jsonb(x)-'op') order by x.at desc) from (select * from crm_fleet_walk_done where day between d1 and d2 order by at desc limit 500) x),'[]'::jsonb),
      /* who was on a job that day and has not sent a checklist that is on for them */
      'missing',coalesce((select jsonb_agg(jsonb_build_object('day',z.day,'driver',z.nm,'name',z.wn) order by z.day desc,z.nm,z.wn) from (
          select distinct o.service_date as day, trim(c.nm) nm, w.name wn from crm_opportunities o cross join lateral unnest(string_to_array(coalesce(o.crew_names,''),',')) c(nm) join crm_fleet_walk w on w.is_on and w.removed_at is null and w.moment<>'any' and (w.updated_at at time zone tz)::date<=o.service_date
            and (jsonb_array_length(w.who)=0 or exists (select 1 from jsonb_array_elements_text(w.who) q where lower(q)=lower(trim(c.nm))))
          where o.service_date between greatest(d1,today-31) and least(d2,today) and o.status in ('booked','completed') and coalesce(o.extra->>'test','')<>'true' and trim(c.nm)<>''
            and not exists (select 1 from crm_fleet_walk_done x where x.walk_id=w.id and x.day=o.service_date and lower(x.driver)=lower(trim(c.nm)))) z),'[]'::jsonb));
  elsif action='walk_save' then
    if not adm then raise exception 'Only an admin can change checklists.'; end if;
    if nullif(trim(p->>'name'),'') is null then raise exception 'Give the checklist a name.'; end if;
    s := crm_fleet_steps(p->'steps'); if jsonb_array_length(s) not between 1 and 60 then raise exception 'Add at least one step.'; end if;
    if nullif(p->>'id','') is null then insert into crm_fleet_walk(name,created_by) values (left(trim(p->>'name'),80),me.name) returning id into rid; else rid := (p->>'id')::uuid; end if;
    update crm_fleet_walk set name=left(trim(p->>'name'),80), moment=coalesce(nullif(p->>'moment',''),'any'), steps=s, who=case when jsonb_typeof(p->'who')='array' then p->'who' else '[]'::jsonb end, is_on=coalesce((p->>'is_on')::boolean,false), updated_by=me.name, updated_at=now() where id=rid and removed_at is null;
    if not found then raise exception 'This checklist is gone.'; end if; return jsonb_build_object('id',rid);
  elsif action='walk_remove' then
    if not adm then raise exception 'Only an admin can change checklists.'; end if;
    update crm_fleet_walk set removed_at=now(), is_on=false, updated_by=me.name where id=(p->>'id')::uuid; return '{"ok":true}'::jsonb;
  elsif action='walk_seen' then
    update crm_fleet_walk_done set seen_by=me.name, seen_at=now() where id=(p->>'id')::uuid;
    update crm_fleet_alert set done_at=now(), done_by=me.name, note='Seen' where key='walk:'||(p->>'id') and done_at is null; return '{"ok":true}'::jsonb;

  elsif action='week' then
    return jsonb_build_object('from',d1,'to',d2,'rows',crm_fleet_week(d1,d2),'before',crm_fleet_week(d1-(d2-d1+1),d1-1));
  elsif action='timecards' then
    return coalesce((select jsonb_agg(jsonb_build_object('opp',j.opp_id,'quote',o.quote_number,'day',o.service_date,'name',c->>'name','hours',c->'hours','in',c->'clock_in','out',c->'clock_out','on',c->'still_on') order by c->>'clock_in' desc)
      from (select distinct opp_id from crm_crew_log where kind='clock_in' and not coalesce(voided,false) and at>=(d1::timestamp at time zone tz) and at<((d2+1)::timestamp at time zone tz)) j
      join crm_opportunities o on o.id=j.opp_id cross join lateral jsonb_array_elements(crm_crew_clock(j.opp_id)) c where coalesce(o.extra->>'test','')<>'true' and c->>'name' not ilike 'test mover%'),'[]'::jsonb);

  elsif action='trucks' then return coalesce((select jsonb_object_agg(vehicle_id,to_jsonb(t)) from crm_fleet_truck t),'{}'::jsonb);
  elsif action='truck_save' then
    if not exists (select 1 from motive_vehicles where id=vid) then raise exception 'Unknown truck'; end if;
    if nullif(trim(p->>'vin'),'') is not null and upper(trim(p->>'vin')) !~ '^[A-HJ-NPR-Z0-9]{17}$' then raise exception 'A VIN has 17 letters and numbers, and never I, O or Q.'; end if;
    insert into crm_fleet_truck(vehicle_id) values (vid) on conflict do nothing;
    update crm_fleet_truck set vin=nullif(upper(trim(p->>'vin')),''), plate=nullif(upper(left(trim(p->>'plate'),15)),''), plate_state=nullif(upper(left(trim(p->>'plate_state'),2)),''), gvwr=nullif(p->>'gvwr','')::numeric, box_ft=nullif(p->>'box_ft','')::numeric, tires=nullif(left(trim(p->>'tires'),60),''),
      bought_on=nullif(p->>'bought_on','')::date, price=nullif(p->>'price','')::numeric, insurer=nullif(left(trim(p->>'insurer'),120),''), policy=nullif(left(trim(p->>'policy'),80),''), note=nullif(left(trim(p->>'note'),1000),''), updated_by=me.name, updated_at=now() where vehicle_id=vid; return '{"ok":true}'::jsonb;

  elsif action='quals' then
    if not adm then raise exception 'Driver papers are for the admin only.'; end if;
    return jsonb_build_object('rule',(select value from crm_settings where key='fleet_quals'),'docs',coalesce((select jsonb_agg(jsonb_build_object('id',id,'person',person,'type',type,'expires_on',expires_on,'files',jsonb_array_length(files))) from crm_fleet_doc where owner='driver' and removed_at is null),'[]'::jsonb));
  elsif action='quals_save' then
    if not adm then raise exception 'Driver papers are for the admin only.'; end if;
    if jsonb_typeof(p->'types')<>'array' or jsonb_typeof(p->'drivers')<>'array' or length(p::text)>8000 then raise exception 'Pick at least one paper.'; end if;
    insert into crm_settings(key,value) values ('fleet_quals',jsonb_build_object('types',p->'types','drivers',p->'drivers')) on conflict (key) do update set value=excluded.value; return '{"ok":true}'::jsonb;
  end if;
  raise exception 'Unknown action';
end $f$;

create or replace function public.crm_crew_walk(token uuid, action text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare a crm_crew_access; today date := (now() at time zone 'America/Los_Angeles')::date; mon date; w crm_fleet_walk; rid uuid; f jsonb; n int; begin
  select * into a from crm_crew_access c where c.token=crm_crew_walk.token and c.active;
  if not found then raise exception 'This crew link is not active. Ask the office for a new link.'; end if;
  if action='send' then
    select id into rid from crm_fleet_walk_done where op=left(p->>'op',64); if found then return jsonb_build_object('id',rid); end if;
    select * into w from crm_fleet_walk where id=(p->>'id')::uuid and is_on and removed_at is null; if not found then raise exception 'The office changed this checklist. Go back and open it again.'; end if;
    if (select count(*) from crm_fleet_walk_done where driver=a.name and at>now()-interval '1 day')>=20 then raise exception 'Too many checklists today. Call the office.'; end if;
    if jsonb_typeof(p->'answers')<>'array' or jsonb_array_length(p->'answers')>60 or length(p::text)>40000 then raise exception 'This checklist is too long.'; end if;
    for f in select z from jsonb_path_query(p,'$.**.path') z loop if f#>>'{}' !~ '^fleet/crew/[\w./-]+$' then raise exception 'Bad picture'; end if; end loop;
    select count(*) into n from jsonb_array_elements(p->'answers') z where z->>'v'='no' and z->>'kind'='check';
    insert into crm_fleet_walk_done(op,walk_id,name,driver,truck,day,answers,problems,gps) values (left(p->>'op',64),w.id,w.name,a.name,left(p->>'truck',80),today,p->'answers',n,case when jsonb_typeof(p->'gps')='object' then p->'gps' end) returning id into rid;
    if n>0 then perform crm_fleet_alert_add('walk_problem','walk:'||rid,null,now(),w.name||': '||a.name||' has '||n||' not done',(select string_agg((z->>'t')||coalesce(' ('||nullif(z->>'note','')||')',''),'; ') from jsonb_array_elements(p->'answers') z where z->>'v'='no'),'medium'); end if;
    return jsonb_build_object('id',rid);
  elsif action<>'get' then raise exception 'Unknown action'; end if;
  mon := date_trunc('week',today)::date;
  return jsonb_build_object('today',today,'walks',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'moment',x.moment,'steps',x.steps,'done',exists (select 1 from crm_fleet_walk_done d where d.walk_id=x.id and d.day=today and d.driver=a.name)) order by x.created_at,x.name)
      from crm_fleet_walk x where x.is_on and x.removed_at is null and (jsonb_array_length(x.who)=0 or exists (select 1 from jsonb_array_elements_text(x.who) q where lower(q)=lower(a.name)))),'[]'::jsonb),
    'week',crm_fleet_week(mon,today,a.name)->0,'last',crm_fleet_week(mon-7,mon-1,a.name)->0);
end $f$;
revoke all on function public.crm_fleet_week(date,date,text), public.crm_fleet_steps(jsonb), public.crm_fleet_team(jsonb), public.crm_crew_walk(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.crm_fleet_team(jsonb) to authenticated;
grant execute on function public.crm_crew_walk(uuid,text,jsonb) to anon, authenticated;
