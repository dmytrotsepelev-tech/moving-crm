-- Thread "Smart Moving look" (Dec 16): dispatch holds RPC + auto-release, move checklist field, night calls become leads.
-- crm_day_load (Sales chat) is NOT changed here.
alter table crm_dispatch_holds add column if not exists win text;

create or replace function public.crm_dispatch_hold(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare me public.crm_users := public.crm_me(); a text := coalesce(p->>'action','list');
  today date := (now() at time zone 'America/Los_Angeles')::date; d1 date; d2 date; o crm_opportunities; h crm_dispatch_holds; res jsonb;
begin
  if me.name is null then raise exception 'Not allowed'; end if;
  if a='add' then
    if nullif(p->>'opp_id','') is not null then select * into o from crm_opportunities where id=(p->>'opp_id')::uuid;
    elsif nullif(p->>'quote','') is not null then select * into o from crm_opportunities where quote_number::text=regexp_replace(p->>'quote','\D','','g') order by created_at desc limit 1; end if;
    if nullif(p->>'quote','') is not null and o.id is null then raise exception 'No job with that quote number'; end if;
    if nullif(p->>'day','') is null then raise exception 'Pick a day'; end if;
    insert into crm_dispatch_holds(day,opp_id,label,crews,men,hours,trucks,win,until,note,created_by)
    values ((p->>'day')::date, o.id, coalesce(nullif(p->>'label',''), case when o.id is not null then '#'||o.quote_number||' '||coalesce(o.customer_name,'') end, 'Hold'),
      greatest(1,coalesce(nullif(p->>'crews','')::int,1)), greatest(1,coalesce(nullif(p->>'men','')::int,2)), greatest(0.5,coalesce(nullif(p->>'hours','')::numeric,8)),
      greatest(0,coalesce(nullif(p->>'trucks','')::int,1)), nullif(p->>'win',''),
      coalesce(nullif(p->>'until','')::timestamptz, now()+interval '48 hours'), nullif(p->>'note',''), me.name) returning * into h;
    if h.opp_id is not null then insert into crm_activities(opp_id,kind,body,created_by) values (h.opp_id,'note','Dispatch hold on '||to_char(h.day,'Mon DD')||' until '||to_char(h.until at time zone 'America/Los_Angeles','Mon DD HH12:MI AM'),me.name); end if;
  elsif a='release' then
    update crm_dispatch_holds set released_at=now(), released_by=me.name, release_reason=coalesce(nullif(p->>'reason',''),'Released') where id=(p->>'id')::uuid and released_at is null returning * into h;
    if h.opp_id is not null then insert into crm_activities(opp_id,kind,body,created_by) values (h.opp_id,'note','Dispatch hold on '||to_char(h.day,'Mon DD')||' released',me.name); end if;
  elsif a='extend' then
    update crm_dispatch_holds set until=greatest(until,now())+make_interval(hours=>coalesce(nullif(p->>'hours','')::int,24)) where id=(p->>'id')::uuid and released_at is null returning * into h;
  end if;
  d1 := coalesce(nullif(p->>'from','')::date, today); d2 := least(coalesce(nullif(p->>'to','')::date, d1+60), d1+120);
  select coalesce(jsonb_agg(to_jsonb(x) order by x.day, x.created_at),'[]'::jsonb) into res from (
    select hh.*, o2.quote_number, o2.customer_name, o2.status opp_status, (hh.until < now()) expired
    from crm_dispatch_holds hh left join crm_opportunities o2 on o2.id=hh.opp_id
    where hh.released_at is null and hh.day between d1 and d2) x;
  return jsonb_build_object('holds',res);
end $f$;
revoke all on function public.crm_dispatch_hold(jsonb) from public, anon;
grant execute on function public.crm_dispatch_hold(jsonb) to authenticated;

create or replace function public.crm_hold_autorelease() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  if new.status is distinct from old.status and new.status in ('booked','lost','bad_lead','cancelled') then
    update crm_dispatch_holds set released_at=now(), released_by='System', release_reason='Job '||new.status
     where opp_id=new.id and released_at is null;
  end if; return new;
end $f$;
drop trigger if exists crm_hold_autorelease on crm_opportunities;
create trigger crm_hold_autorelease after update of status on crm_opportunities for each row execute function public.crm_hold_autorelease();

-- move checklist: allow extra_save key 'move_checklist'
do $d$ declare src text := pg_get_functiondef('public.crm_sales'::regproc); begin
  if position('''move_checklist''' in src)=0 then
    src := replace(src, '''declared_value'')', '''declared_value'',''move_checklist'')');
    if position('''move_checklist''' in src)=0 then raise exception 'extra_save list not found'; end if;
    execute src;
  end if; end $d$;
insert into crm_settings(key,value) values ('move_checklist_on','true'::jsonb) on conflict (key) do update set value='true'::jsonb, updated_at=now();

-- night calls become leads
create table if not exists crm_night_call_seen(event_id text primary key, opp_id uuid, action text, at timestamptz default now());
alter table crm_night_call_seen enable row level security;
revoke all on crm_night_call_seen from anon, authenticated;

create or replace function public.crm_night_call_leads() returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare e record; ph text; ex uuid; r jsonb; n_new int:=0; n_note int:=0; due date; local_ts timestamp;
begin
  for e in select c.* from comm_events c
     where c.channel ilike 'call%' and c.direction='Inbound' and c.result in ('Missed','Voicemail')
       and c.started_at > now()-interval '36 hours'
       and extract(hour from c.started_at at time zone 'America/Los_Angeles') not between 8 and 19
       and not exists (select 1 from crm_night_call_seen s where s.event_id=c.id)
     order by c.started_at loop
    ph := right(crm_digits(coalesce(e.client_phone,'')),10);
    local_ts := e.started_at at time zone 'America/Los_Angeles';
    due := case when local_ts::time >= time '20:00' then local_ts::date+1 else local_ts::date end;
    if length(ph)<>10 then
      insert into crm_night_call_seen(event_id,action) values (e.id,'skipped'); continue; end if;
    select id into ex from crm_opportunities where right(crm_digits(coalesce(phone,'')),10)=ph order by created_at desc limit 1;
    if ex is null and exists (select 1 from sm_opp_list l where right(crm_digits(coalesce(l.phone,'')),10)=ph) then
      insert into crm_night_call_seen(event_id,action) values (e.id,'sm_customer'); continue; end if;
    if ex is null then
      r := public.crm_intake_lead(jsonb_build_object('source','Night call','phone',ph,'name',nullif(e.client_name_rc,''),
            'notes','Called at '||to_char(local_ts,'HH12:MI AM Mon DD')||' after hours ('||e.result||'). Call back in the morning.'));
      ex := (r->>'id')::uuid; n_new := n_new+1;
      insert into crm_night_call_seen(event_id,opp_id,action) values (e.id,ex,'lead');
    else
      insert into crm_activities(opp_id,kind,body,created_by) values (ex,'note','After-hours call at '||to_char(local_ts,'HH12:MI AM Mon DD')||' ('||e.result||')','Night calls');
      n_note := n_note+1; insert into crm_night_call_seen(event_id,opp_id,action) values (e.id,ex,'note');
    end if;
    if ex is not null and not exists (select 1 from crm_activities where opp_id=ex and kind='task' and not coalesce(done,false) and due_at=due) then
      insert into crm_activities(opp_id,kind,task_type,title,body,due_at,due_ts,created_by)
      values (ex,'task','call','Call back: after-hours call','Missed call at '||to_char(local_ts,'HH12:MI AM')||'. Call back in the morning.',due,(due+time '08:30') at time zone 'America/Los_Angeles','Night calls');
    end if;
  end loop;
  return jsonb_build_object('new_leads',n_new,'notes',n_note);
end $f$;
revoke all on function public.crm_night_call_leads() from public, anon, authenticated;
select cron.schedule('crm-night-call-leads','*/15 * * * *','select public.crm_night_call_leads()');
