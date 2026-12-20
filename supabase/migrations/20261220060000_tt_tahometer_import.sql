-- Tahometer history import (thread "Tahometer time tracking in the CRM", main chat, Dec 20 2026).
-- tt_people: Tahometer's users (also archived ones), matched to CRM users by email.
-- Imported rows use source 'tahometer'; screenshots are copied into the private bucket "tracker" under tahometer/... by the
-- edge function tt-import (only from Tahometer's own S3 host). tt_import(k, kind, items) takes the rows; key in tracker.tt_conf import_key.
create table if not exists tracker.tt_people(
  tid int primary key,          -- Tahometer user id
  email text not null,          -- lower(email) as in Tahometer (or the CRM user's email when matched)
  name text,
  archived boolean not null default false,
  first_day date, last_day date,
  updated_at timestamptz not null default now()
);
alter table tracker.tt_people enable row level security;
alter table tracker.tt_shots add column if not exists ext_id text;
alter table tracker.tt_shots add column if not exists thumb text;      -- small picture path (sb:...) for the activity grid
create unique index if not exists tt_shots_ext on tracker.tt_shots(ext_id) where ext_id is not null;
create table if not exists tracker.tt_import_days(
  tid int not null, day date not null, slots int not null default 0, shots int not null default 0,
  shots_copied int not null default 0, at timestamptz not null default now(), primary key(tid, day));
alter table tracker.tt_import_days enable row level security;
insert into tracker.tt_conf(k, v) values ('import_key', replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','')) on conflict (k) do nothing;

create or replace function public.tt_import(k text, kind text, items jsonb) returns jsonb
language plpgsql security definer set search_path to 'tracker', 'public' as $$
declare it jsonb; n int := 0;
begin
  if coalesce(k,'')='' or not exists(select 1 from tracker.tt_conf where tt_conf.k='import_key' and v=tt_import.k) then
    raise exception 'not allowed'; end if;
  if kind='people' then
    for it in select * from jsonb_array_elements(items) loop
      insert into tt_people(tid, email, name, archived, updated_at)
      values ((it->>'tid')::int, lower(it->>'email'), it->>'name', coalesce((it->>'archived')::boolean,false), now())
      on conflict (tid) do update set email=excluded.email, name=excluded.name, archived=excluded.archived, updated_at=now();
      n := n+1; end loop;
  elsif kind='slots' then
    for it in select * from jsonb_array_elements(items) loop
      insert into tt_slots(email, slot, source, secs, active_secs, kb_secs, mouse_secs, project, updated_at)
      values (lower(it->>'email'), to_timestamp(floor(extract(epoch from (it->>'slot')::timestamptz)/600)*600), 'tahometer',
              least(600,greatest(0,coalesce((it->>'secs')::int,0))), least(600,greatest(0,coalesce((it->>'active')::int,0))),
              least(600,greatest(0,coalesce((it->>'kb')::int,0))), least(600,greatest(0,coalesce((it->>'mouse')::int,0))),
              nullif(it->>'project',''), now())
      on conflict (email, slot, source) do update set secs=excluded.secs, active_secs=excluded.active_secs,
        kb_secs=excluded.kb_secs, mouse_secs=excluded.mouse_secs, project=excluded.project, updated_at=now();
      n := n+1; end loop;
  elsif kind='shots' then
    for it in select * from jsonb_array_elements(items) loop
      insert into tt_shots(email, taken_at, path, thumb, monitor, title, source, activity, ext_id)
      values (lower(it->>'email'), (it->>'taken_at')::timestamptz, it->>'path', it->>'thumb', left(it->>'monitor',20),
              left(it->>'title',200), 'tahometer', nullif(it->>'activity','')::int, it->>'ext_id')
      on conflict (ext_id) where ext_id is not null do update set path=excluded.path, thumb=coalesce(excluded.thumb, tt_shots.thumb),
        title=excluded.title, activity=excluded.activity, taken_at=excluded.taken_at;
      n := n+1; end loop;
  elsif kind='day' then
    for it in select * from jsonb_array_elements(items) loop
      insert into tt_import_days(tid, day, slots, shots, shots_copied, at)
      values ((it->>'tid')::int, (it->>'day')::date, coalesce((it->>'slots')::int,0), coalesce((it->>'shots')::int,0),
              coalesce((it->>'copied')::int,0), now())
      on conflict (tid, day) do update set slots=excluded.slots, shots=excluded.shots, shots_copied=excluded.shots_copied, at=now();
      n := n+1; end loop;
  elsif kind='status' then
    return jsonb_build_object('days', (select count(*) from tt_import_days), 'slots', (select count(*) from tt_slots where source='tahometer'),
      'shots', (select count(*) from tt_shots where source='tahometer'),
      'done', coalesce((select jsonb_object_agg(tid::text, d) from (select tid, jsonb_agg(day order by day) d from tt_import_days group by tid) q),'{}'));
  else raise exception 'unknown kind %', kind; end if;
  return jsonb_build_object('ok', true, 'n', n);
end $$;
revoke all on function public.tt_import(text, text, jsonb) from public;
grant execute on function public.tt_import(text, text, jsonb) to anon, authenticated, service_role;

create or replace function public.tt_api(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'tracker', 'public' as $$
declare
  me public.crm_users; em text; adm boolean; r jsonb; s jsonb; uid uuid; d date; d2 date; who text;
  tz constant text := 'America/Los_Angeles';
begin
  me := public.crm_me(); em := lower(me.email); adm := coalesce(me.role,'')='admin';
  uid := nullif(nullif(current_setting('request.jwt.claims', true),'')::jsonb->>'sub','')::uuid;

  ------------------------------------------------------------------ agent side (widget + desktop app)
  if op='state' then
    return jsonb_build_object(
      'email', em, 'name', me.name, 'uid', uid, 'admin', adm,
      'tracked', coalesce((select tracked from tt_cfg where email=em), false),
      'shot_min', coalesce((select shot_min from tt_cfg where email=em), 10),
      'projects', coalesce((select jsonb_agg(name order by name) from tt_projects where active), '[]'),
      'today_secs', coalesce((select sum(secs) from tt_slot_best where email=em and day=(now() at time zone tz)::date), 0),
      'slots', coalesce((select jsonb_agg(jsonb_build_object('slot',slot,'secs',secs,'active',active_secs,'kb',kb_secs,'mouse',mouse_secs))
                from tt_slots where email=em and source=coalesce(p->>'source','web') and slot>now()-interval '3 hours'), '[]'),
      'now', now());
  end if;

  if op='beat' then
    if not coalesce((select tracked from tt_cfg where email=em), false) then raise exception 'Time tracking is not turned on for you.'; end if;
    for s in select * from jsonb_array_elements(coalesce(p->'slots','[]')) loop
      if (s->>'slot')::timestamptz < now()-interval '3 days' or (s->>'slot')::timestamptz > now()+interval '15 minutes'
         or extract(epoch from (s->>'slot')::timestamptz)::bigint % 600 <> 0 then continue; end if;
      insert into tt_slots(email, slot, source, secs, active_secs, kb_secs, mouse_secs, project, updated_at)
      values (em, (s->>'slot')::timestamptz, coalesce(p->>'source','web'),
              least(600, greatest(0, coalesce((s->>'secs')::int,0))),
              least(600, greatest(0, coalesce((s->>'active')::int,0))),
              least(600, greatest(0, coalesce((s->>'kb')::int,0))),
              least(600, greatest(0, coalesce((s->>'mouse')::int,0))),
              nullif(s->>'project',''), now())
      on conflict (email, slot, source) do update set
        secs=greatest(tt_slots.secs, excluded.secs), active_secs=greatest(tt_slots.active_secs, excluded.active_secs),
        kb_secs=greatest(tt_slots.kb_secs, excluded.kb_secs), mouse_secs=greatest(tt_slots.mouse_secs, excluded.mouse_secs),
        project=coalesce(excluded.project, tt_slots.project), updated_at=now();
    end loop;
    return jsonb_build_object('ok', true,
      'today_secs', coalesce((select sum(secs) from tt_slot_best where email=em and day=(now() at time zone tz)::date), 0));
  end if;

  if op='shot' then
    if not coalesce((select tracked from tt_cfg where email=em), false) then raise exception 'Time tracking is not turned on for you.'; end if;
    -- screenshots go to Daniel's Google Drive through the tt-shot edge function (path gdrive:<file id>, signed with the shared key);
    -- the storage bucket path <uid>/... is the fallback
    if p->>'path' like 'gdrive:%' then
      if coalesce(p->>'k','')='' or not exists(select 1 from tt_secret where k=p->>'k') then raise exception 'Bad screenshot key'; end if;
    elsif uid is null or split_part(p->>'path','/',1)<>uid::text then raise exception 'Bad screenshot path'; end if;
    insert into tt_shots(email, taken_at, path, monitor, title, source, activity)
    values (em, coalesce((p->>'taken_at')::timestamptz, now()), p->>'path', left(p->>'monitor',20), left(p->>'title',200),
            coalesce(p->>'source','web'), nullif(p->>'activity','')::int);
    return jsonb_build_object('ok', true);
  end if;

  ------------------------------------------------------------------ admin side
  if not adm then raise exception 'Only an admin can open the Time Tracker.'; end if;

  if op='users' then
    return coalesce((select jsonb_agg(x order by x->>'name') from (
      select jsonb_build_object('email', e.email, 'name', e.name, 'role', e.role, 'active', e.active, 'demo', e.demo,
        'tracked', coalesce(c.tracked,false), 'hourly_rate', c.hourly_rate, 'shot_min', coalesce(c.shot_min,10),
        'last_seen', (select max(updated_at) from tt_slots t where t.email=e.email),
        'today_secs', coalesce((select sum(secs) from tt_slot_best b where b.email=e.email and b.day=(now() at time zone tz)::date),0),
        'week_secs', coalesce((select sum(secs) from tt_slot_best b where b.email=e.email and b.day>=date_trunc('week',(now() at time zone tz))::date),0)) x
      from (select lower(u.email) email, u.name, u.role, u.active, false demo from crm_users u
            union all
            select pp.email, pp.name||' (Tahometer)', 'tahometer', not pp.archived, false from tt_people pp
             where not exists(select 1 from crm_users u where lower(u.email)=pp.email)
            union all
            select distinct t.email, 'Demo user (test data)', 'demo', true, true from tt_slots t
             where t.source='demo' and not exists(select 1 from crm_users u where lower(u.email)=t.email)) e
      left join tt_cfg c on c.email=e.email) q), '[]');
  end if;

  if op='user_save' then
    who := lower(p->>'email');
    if not exists(select 1 from crm_users where lower(email)=who) and not exists(select 1 from tt_slots where email=who and source='demo')
       and not exists(select 1 from tt_people where email=who) then
      raise exception 'Unknown user'; end if;
    insert into tt_cfg(email, tracked, hourly_rate, shot_min, updated_at)
    values (who, coalesce((p->>'tracked')::boolean,false), nullif(p->>'hourly_rate','')::numeric,
            coalesce(nullif(p->>'shot_min','')::int,10), now())
    on conflict (email) do update set
      tracked=coalesce((p->>'tracked')::boolean, tt_cfg.tracked),
      hourly_rate=case when p ? 'hourly_rate' then nullif(p->>'hourly_rate','')::numeric else tt_cfg.hourly_rate end,
      shot_min=coalesce(nullif(p->>'shot_min','')::int, tt_cfg.shot_min), updated_at=now();
    return jsonb_build_object('ok', true);
  end if;

  if op='summary' then   -- month calendar: seconds per day (one user, or everyone)
    d := (coalesce(p->>'month', to_char(now() at time zone tz,'YYYY-MM'))||'-01')::date;
    d2 := (d + interval '1 month')::date;
    who := nullif(lower(p->>'email'),'');
    return jsonb_build_object('month', to_char(d,'YYYY-MM'),
      'days', coalesce((select jsonb_object_agg(day::text, secs) from (
          select day, sum(secs) secs from (
            select day, secs from tt_slot_best where day>=d and day<d2 and (who is null or email=who)
            union all
            select day, minutes*60 from tt_offline where day>=d and day<d2 and (who is null or email=who)) z group by day) q), '{}'));
  end if;

  if op='activity' then  -- one person, one day: 10-minute slots and screenshots
    d := coalesce((p->>'day')::date, (now() at time zone tz)::date); who := lower(p->>'email');
    return jsonb_build_object('day', d, 'email', who,
      'slots', coalesce((select jsonb_agg(jsonb_build_object('slot', slot, 'secs', secs, 'active', active_secs, 'kb', kb_secs,
                 'mouse', mouse_secs, 'source', source, 'project', project) order by slot)
               from tt_slot_best where email=who and day=d), '[]'),
      'shots', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'taken_at', taken_at, 'path', path, 'monitor', monitor,
                 'title', title, 'source', source, 'activity', activity, 'thumb', thumb) order by taken_at)
               from tt_shots where email=who and deleted_at is null
                 and (taken_at at time zone tz)::date=d), '[]'),
      'offline', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'minutes', minutes, 'note', note, 'added_by', added_by) order by id)
               from tt_offline where email=who and day=d), '[]'));
  end if;

  if op='report' then    -- per person per day between two dates
    d := (p->>'from')::date; d2 := (p->>'to')::date;
    if d2-d > 370 then raise exception 'Pick a range of one year or less'; end if;
    return coalesce((select jsonb_agg(jsonb_build_object('email', email, 'day', day, 'secs', secs, 'active', active, 'kb', kb, 'mouse', mouse,
                'offline_secs', off) order by email, day) from (
        select coalesce(a.email,o.email) email, coalesce(a.day,o.day) as day, coalesce(a.secs,0) secs, coalesce(a.active,0) active,
               coalesce(a.kb,0) kb, coalesce(a.mouse,0) mouse, coalesce(o.off,0) as off
        from (select email, day, sum(secs) secs, sum(active_secs) active, sum(kb_secs) kb, sum(mouse_secs) mouse
                from tt_slot_best where day between d and d2 group by email, day) a
        full join (select email, day, sum(minutes)*60 as off from tt_offline where day between d and d2 group by email, day) o
          on o.email=a.email and o.day=a.day) q), '[]');
  end if;

  if op='shot_delete' then
    update tt_shots set deleted_at=now() where id=(p->>'id')::bigint and deleted_at is null returning jsonb_build_object('path', path) into r;
    return coalesce(r, '{}');
  end if;

  if op='offline_add' then
    if coalesce((p->>'minutes')::int,0) <= 0 or (p->>'minutes')::int > 24*60 then raise exception 'Enter minutes between 1 and 1440'; end if;
    insert into tt_offline(email, day, minutes, note, added_by)
    values (lower(p->>'email'), (p->>'day')::date, (p->>'minutes')::int, left(p->>'note',300), me.name);
    return jsonb_build_object('ok', true);
  end if;

  if op='offline_remove' then
    delete from tt_offline where id=(p->>'id')::bigint;
    return jsonb_build_object('ok', true);
  end if;

  if op='projects' then
    return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'active', active,
             'secs', coalesce((select sum(secs) from tt_slot_best b where b.project=pr.name and b.day>=(now() at time zone tz)::date-30),0)) order by active desc, name)
           from tt_projects pr), '[]');
  end if;

  if op='project_save' then
    if nullif(trim(p->>'name'),'') is null then raise exception 'Enter a project name'; end if;
    if p ? 'id' and nullif(p->>'id','') is not null then
      update tt_projects set name=trim(p->>'name'), active=coalesce((p->>'active')::boolean, active) where id=(p->>'id')::bigint;
    else
      insert into tt_projects(name) values (trim(p->>'name')) on conflict (name) do update set active=true;
    end if;
    return jsonb_build_object('ok', true);
  end if;

  raise exception 'Unknown time tracker action %', op;
end $$;

revoke all on function public.tt_api(text, jsonb) from public, anon;
grant execute on function public.tt_api(text, jsonb) to authenticated;
