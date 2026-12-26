-- Time Tracker: the parts of Tahometer the copy was missing (Daniel, Dec 26 2026).
-- 1) staff can open their own time (My Time); 2) offline time with a start time, project, edit and a per-person switch;
-- 3) 10-minute blocks can be moved to another project or deleted with their minutes ("Deleted by"), an admin can restore them;
-- 4) reports split by project; 5) weekly limits per person and per project, and who is working right now.
-- Adds columns and one table, removes nothing. The changes are written down in tracker.tt_log.
alter table tracker.tt_cfg add column if not exists can_offline boolean not null default true;   -- may add own offline time (Tahometer's default)
alter table tracker.tt_cfg add column if not exists can_delete boolean not null default false;   -- may delete own blocks
alter table tracker.tt_cfg add column if not exists week_limit numeric;                          -- hours per week, null = none
alter table tracker.tt_cfg add column if not exists live_at timestamptz;                         -- last sign of a running timer, null = paused
alter table tracker.tt_cfg add column if not exists live_project text;
alter table tracker.tt_slots add column if not exists deleted_at timestamptz;
alter table tracker.tt_slots add column if not exists deleted_by text;
alter table tracker.tt_slots add column if not exists project_fix text;                          -- project chosen afterwards; '' = no project
alter table tracker.tt_shots add column if not exists block_del boolean not null default false;  -- hidden together with its deleted block
alter table tracker.tt_offline add column if not exists start_at timestamptz;
alter table tracker.tt_offline add column if not exists project text;
alter table tracker.tt_offline add column if not exists added_email text;
alter table tracker.tt_projects add column if not exists week_limit numeric;
alter table tracker.tt_projects add column if not exists aka text[] not null default '{}';       -- earlier names, so running timers stay on the project
create table if not exists tracker.tt_log(
  id bigserial primary key, at timestamptz not null default now(), email text not null, day date, by_name text, by_email text, what text not null);
create index if not exists tt_log_email_day on tracker.tt_log(email, day);
alter table tracker.tt_log enable row level security;
revoke all on tracker.tt_log from anon, authenticated;

create or replace view tracker.tt_slot_best with (security_invoker=true) as
  select distinct on (email, slot) email, slot, source, secs, active_secs, kb_secs, mouse_secs,
         case when project_fix is null then project else nullif(project_fix,'') end as project,
         (slot at time zone 'America/Los_Angeles')::date as day
  from tracker.tt_slots where deleted_at is null order by email, slot, secs desc, updated_at desc;

-- tracked + offline seconds of the Monday-Sunday week that holds a day
create or replace function tracker.tt_week(who text, d date) returns int
language sql stable set search_path to 'tracker' as $$
  select coalesce((select sum(secs) from tt_slot_best where email=who and day>=date_trunc('week',d)::date and day<date_trunc('week',d)::date+7),0)::int
       + coalesce((select sum(minutes)*60 from tt_offline where email=who and day>=date_trunc('week',d)::date and day<date_trunc('week',d)::date+7),0)::int $$;
revoke all on function tracker.tt_week(text,date) from public, anon, authenticated;

-- a person may open the pictures of their own screen (files are kept under <email>/... and tahometer/<email>/...)
create or replace function public.tt_own_shot(path text) returns boolean
language plpgsql stable security definer set search_path to 'public' as $$
declare em text;
begin
  if nullif(current_setting('request.jwt.claims', true),'') is null then return false; end if;
  em := regexp_replace(lower((public.crm_me()).email), '[^a-z0-9_.@-]', '_', 'g');
  return em<>'' and (split_part(path,'/',1)=em or (split_part(path,'/',1)='tahometer' and split_part(path,'/',2)=em));
exception when others then return false;
end $$;
revoke all on function public.tt_own_shot(text) from public, anon;
grant execute on function public.tt_own_shot(text) to authenticated;
drop policy if exists tt_shots_select_own on storage.objects;
create policy tt_shots_select_own on storage.objects for select to authenticated using (bucket_id='tracker' and public.tt_own_shot(name));

create or replace function public.tt_api(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'tracker', 'public' as $function$
declare
  me public.crm_users; em text; adm boolean; r jsonb; s jsonb; uid uuid; d date; d2 date; who text; cfg tt_cfg; o tt_offline; pr text;
  t0 timestamptz; t1 timestamptz; t2 timestamptz; mins int; clash int; n int; lst timestamptz[]; oid bigint; was text;
  tz constant text := 'America/Los_Angeles';
  td constant date := (now() at time zone 'America/Los_Angeles')::date;
begin
  me := public.crm_me(); em := lower(me.email); adm := coalesce(me.role,'')='admin';
  uid := nullif(nullif(current_setting('request.jwt.claims', true),'')::jsonb->>'sub','')::uuid;
  select * into cfg from tt_cfg where email=em;

  ------------------------------------------------------------------ the timer (CRM page and desktop app)
  if op='state' then
    return jsonb_build_object(
      'email', em, 'name', coalesce((select x.name from tt_people x where x.email=em limit 1), me.name), 'uid', uid, 'admin', adm,
      'tracked', coalesce(cfg.tracked, false), 'shot_min', coalesce(cfg.shot_min, 10),
      'can_offline', coalesce(cfg.can_offline, true), 'can_delete', coalesce(cfg.can_delete, false), 'week_limit', cfg.week_limit,
      'has_data', exists(select 1 from tt_slots where email=em) or exists(select 1 from tt_offline where email=em),
      'projects', coalesce((select jsonb_agg(name order by name) from tt_projects where active), '[]'),
      'today_secs', coalesce((select sum(secs) from tt_slot_best where email=em and day=td), 0),
      'week_secs', tt_week(em, td),
      'slots', coalesce((select jsonb_agg(jsonb_build_object('slot',slot,'secs',secs,'active',active_secs,'kb',kb_secs,'mouse',mouse_secs))
                from tt_slots where email=em and source=coalesce(p->>'source','web') and slot>now()-interval '3 hours'), '[]'),
      'now', now());
  end if;

  if op='beat' then
    if not coalesce(cfg.tracked, false) then raise exception 'Time tracking is not turned on for you.'; end if;
    for s in select * from jsonb_array_elements(coalesce(p->'slots','[]')) loop
      if (s->>'slot')::timestamptz < now()-interval '3 days' or (s->>'slot')::timestamptz > now()+interval '15 minutes'
         or extract(epoch from (s->>'slot')::timestamptz)::bigint % 600 <> 0 then continue; end if;
      pr := nullif(s->>'project','');
      pr := coalesce((select x.name from tt_projects x where x.name=pr or pr=any(x.aka) order by (x.name=pr) desc limit 1), pr);
      insert into tt_slots(email, slot, source, secs, active_secs, kb_secs, mouse_secs, project, updated_at)
      values (em, (s->>'slot')::timestamptz, coalesce(p->>'source','web'),
              least(600, greatest(0, coalesce((s->>'secs')::int,0))),
              least(600, greatest(0, coalesce((s->>'active')::int,0))),
              least(600, greatest(0, coalesce((s->>'kb')::int,0))),
              least(600, greatest(0, coalesce((s->>'mouse')::int,0))),
              pr, now())
      on conflict (email, slot, source) do update set
        secs=case when coalesce((p->>'exact')::boolean,false) then excluded.secs else greatest(tt_slots.secs, excluded.secs) end,
        active_secs=case when coalesce((p->>'exact')::boolean,false) then excluded.active_secs else greatest(tt_slots.active_secs, excluded.active_secs) end,
        kb_secs=case when coalesce((p->>'exact')::boolean,false) then excluded.kb_secs else greatest(tt_slots.kb_secs, excluded.kb_secs) end,
        mouse_secs=case when coalesce((p->>'exact')::boolean,false) then excluded.mouse_secs else greatest(tt_slots.mouse_secs, excluded.mouse_secs) end,
        project=coalesce(excluded.project, tt_slots.project), updated_at=now();
      was := pr;
    end loop;
    if coalesce(p->>'late','')<>'1' then   -- late = time kept on the computer while the internet was down
      update tt_cfg set live_at=case when p->>'run'='0' then null else now() end, live_project=was where email=em;
    end if;
    return jsonb_build_object('ok', true, 'week_limit', cfg.week_limit, 'week_secs', tt_week(em, td),
      'today_secs', coalesce((select sum(secs) from tt_slot_best where email=em and day=td), 0));
  end if;

  if op='shot' then
    if not coalesce(cfg.tracked, false) then raise exception 'Time tracking is not turned on for you.'; end if;
    if p->>'path' like 'gdrive:%' then
      if coalesce(p->>'k','')='' or not exists(select 1 from tt_secret where k=p->>'k') then raise exception 'Bad screenshot key'; end if;
    elsif uid is null or split_part(p->>'path','/',1)<>uid::text then raise exception 'Bad screenshot path'; end if;
    insert into tt_shots(email, taken_at, path, monitor, title, source, activity)
    values (em, coalesce((p->>'taken_at')::timestamptz, now()), p->>'path', left(p->>'monitor',20), left(p->>'title',200),
            coalesce(p->>'source','web'), nullif(p->>'activity','')::int);
    return jsonb_build_object('ok', true);
  end if;

  ------------------------------------------------------------------ pages an admin opens for anyone and everybody else only for themselves
  who := case when adm then nullif(lower(p->>'email'),'') else em end;

  if op='summary' then
    d := (coalesce(p->>'month', to_char(td,'YYYY-MM'))||'-01')::date;
    d2 := (d + interval '1 month')::date;
    return jsonb_build_object('month', to_char(d,'YYYY-MM'),
      'days', coalesce((select jsonb_object_agg(day::text, secs) from (
          select day, sum(secs) secs from (
            select day, secs from tt_slot_best where day>=d and day<d2 and (who is null or email=who)
            union all
            select day, minutes*60 from tt_offline where day>=d and day<d2 and (who is null or email=who)) z group by day) q), '{}'));
  end if;

  if op='activity' then
    d := coalesce((p->>'day')::date, td);
    return jsonb_build_object('day', d, 'email', who,
      'slots', coalesce((select jsonb_agg(jsonb_build_object('slot', slot, 'secs', secs, 'active', active_secs, 'kb', kb_secs,
                 'mouse', mouse_secs, 'source', source, 'project', project) order by slot)
               from tt_slot_best where email=who and day=d), '[]'),
      'deleted', coalesce((select jsonb_agg(jsonb_build_object('slot', slot, 'secs', secs, 'by', dby) order by slot) from (
                 select slot, max(secs) secs, max(deleted_by) as dby from tt_slots
                  where email=who and deleted_at is not null and (slot at time zone tz)::date=d group by slot) z), '[]'),
      'shots', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'taken_at', taken_at, 'path', path, 'monitor', monitor,
                 'title', title, 'source', source, 'activity', activity, 'thumb', thumb) order by taken_at)
               from tt_shots where email=who and deleted_at is null
                 and (taken_at at time zone tz)::date=d), '[]'),
      'offline', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'minutes', minutes, 'note', note, 'added_by', added_by, 'start_at', start_at,
                 'project', project, 'mine', adm or (coalesce(cfg.tracked,false) and coalesce(cfg.can_offline,true) and added_email=em)) order by start_at nulls last, id)
               from tt_offline where email=who and day=d), '[]'),
      'log', coalesce((select jsonb_agg(jsonb_build_object('at', at, 'by', by_name, 'what', what) order by id) from tt_log where email=who and day=d), '[]'));
  end if;

  if op='report' then    -- one row per person, day and project
    d := (p->>'from')::date; d2 := (p->>'to')::date;
    if d2-d > 370 then raise exception 'Pick a range of one year or less'; end if;
    return coalesce((select jsonb_agg(jsonb_build_object('email', email, 'day', day, 'project', nullif(proj,''), 'secs', secs, 'active', active, 'kb', kb,
                'mouse', mouse, 'offline_secs', off) order by email, day, proj) from (
        select email, day, proj, sum(secs) secs, sum(active) active, sum(kb) kb, sum(mouse) mouse, sum(off) as off from (
          select email, day, coalesce(project,'') proj, secs, active_secs active, kb_secs kb, mouse_secs mouse, 0 as off
            from tt_slot_best where day between d and d2 and (who is null or email=who)
          union all
          select email, day, coalesce(project,''), 0, 0, 0, 0, minutes*60 from tt_offline where day between d and d2 and (who is null or email=who)) z
        group by email, day, proj) q), '[]');
  end if;

  if op in ('offline_add','offline_save') then   -- p: id (to edit), email, day + time (Pacific) or start, minutes, note, project
    oid := nullif(p->>'id','')::bigint;
    if oid is not null then
      select * into o from tt_offline where id=oid and (adm or (email=em and added_email=em));
      if not found then raise exception 'This offline time can only be changed by an admin.'; end if;
      who := o.email;
    end if;
    if not adm and not (coalesce(cfg.tracked,false) and coalesce(cfg.can_offline,true)) then raise exception 'Adding offline time is turned off for you. Ask the office.'; end if;
    if who is null then raise exception 'Pick a person'; end if;
    if nullif(p->>'minutes','') is null or (p->>'minutes')::numeric < 1 or (p->>'minutes')::numeric > 1440 then raise exception 'Enter minutes between 1 and 1440'; end if;
    mins := floor((p->>'minutes')::numeric);
    t0 := case when nullif(p->>'start','') is not null then (p->>'start')::timestamptz
               when nullif(p->>'time','') is not null then ((p->>'day')||' '||(p->>'time'))::timestamp at time zone tz end;
    d := case when t0 is not null then (t0 at time zone tz)::date else (p->>'day')::date end;
    if d is null then raise exception 'Pick a day'; end if;
    if not adm and t0 is null then raise exception 'Enter the time it started'; end if;
    if not adm and nullif(trim(p->>'note'),'') is null then raise exception 'Say what you were doing'; end if;
    pr := nullif(p->>'project','');
    if pr is not null and not exists(select 1 from tt_projects where name=pr) then raise exception 'Unknown project %', pr; end if;
    perform pg_advisory_xact_lock(hashtext('tt_offline:'||who));
    clash := 0;
    if t0 is not null then
      t1 := t0 + make_interval(mins=>mins);
      if t1 > now()+interval '5 minutes' then raise exception 'That time is still in the future'; end if;
      select x.start_at into t2 from tt_offline x where x.email=who and x.id is distinct from oid and x.start_at < t1
         and x.start_at + make_interval(mins=>x.minutes) > t0 limit 1;
      if t2 is not null then raise exception 'This overlaps offline time that starts at %', to_char(t2 at time zone tz,'FMHH12:MI AM'); end if;
      -- a minute is never paid twice: what the timer already counted inside this stretch is taken off
      -- (not again when only the note or the project of a saved entry changes)
      if oid is null or o.start_at is distinct from t0 or o.minutes<>mins then
      select coalesce(sum(greatest(0, b.secs + extract(epoch from least(t1, b.slot+interval '10 minutes') - greatest(t0, b.slot))::int - 600)),0)::int into clash
        from tt_slot_best b where b.email=who and b.slot < t1 and b.slot > t0 - interval '10 minutes';
      end if;
      if clash >= 60 then mins := mins - ceil(clash/60.0)::int; end if;
      if mins < 1 then raise exception 'The timer already counted that time.'; end if;
    end if;
    if not adm and cfg.week_limit is not null and
       tt_week(em, d) - (case when o.id is not null and date_trunc('week',o.day)=date_trunc('week',d) then o.minutes*60 else 0 end) + mins*60 > cfg.week_limit*3600 then
      raise exception 'This goes over your weekly limit of % hours. Ask the office.', trim_scale(cfg.week_limit); end if;
    if oid is null then
      insert into tt_offline(email, day, minutes, note, added_by, added_email, start_at, project)
      values (who, d, mins, left(p->>'note',300), me.name, em, t0, pr) returning id into oid;
      insert into tt_log(email, day, by_name, by_email, what) values (who, d, me.name, em, 'added '||mins||' min of offline time');
    else
      update tt_offline set day=d, minutes=mins, note=left(p->>'note',300), start_at=t0, project=pr where id=oid;
      insert into tt_log(email, day, by_name, by_email, what) values (who, d, me.name, em,
        'changed offline time from '||o.minutes||' to '||mins||' min'||case when o.day<>d then ' (was on '||to_char(o.day,'Mon FMDD')||')' else '' end);
    end if;
    return jsonb_build_object('ok', true, 'id', oid, 'minutes', mins, 'already', floor((p->>'minutes')::numeric)::int - mins);
  end if;

  if op='offline_remove' then
    delete from tt_offline where id=(p->>'id')::bigint
       and (adm or (email=em and added_email=em and coalesce(cfg.tracked,false) and coalesce(cfg.can_offline,true))) returning * into o;
    if not found then raise exception 'This offline time can only be removed by an admin.'; end if;
    insert into tt_log(email, day, by_name, by_email, what) values (o.email, o.day, me.name, em, 'removed '||o.minutes||' min of offline time'||coalesce(' ('||nullif(o.note,'')||')',''));
    return jsonb_build_object('ok', true);
  end if;

  if op in ('blocks_move','blocks_delete','blocks_restore') then   -- p.slots: starts of 10-minute blocks, all on one person
    if who is null then raise exception 'Pick a person'; end if;
    if op='blocks_restore' and not adm then raise exception 'Only an admin can bring deleted time back.'; end if;
    if op='blocks_delete' and not adm and not coalesce(cfg.can_delete,false) then raise exception 'Deleting time is turned off for you. Ask the office.'; end if;
    select array_agg(x::timestamptz) into lst from jsonb_array_elements_text(coalesce(p->'slots','[]')) x;
    if lst is null then raise exception 'Pick at least one 10-minute block'; end if;
    if op='blocks_move' then
      pr := coalesce(p->>'project','');
      if pr<>'' and not exists(select 1 from tt_projects where name=pr) then raise exception 'Unknown project %', pr; end if;
      update tt_slots set project_fix=pr where email=who and slot=any(lst) and deleted_at is null;
    elsif op='blocks_delete' then
      update tt_slots set deleted_at=now(), deleted_by=me.name where email=who and slot=any(lst) and deleted_at is null;
      update tt_shots h set deleted_at=now(), block_del=true where h.email=who and h.deleted_at is null
         and exists(select 1 from unnest(lst) q where h.taken_at>=q and h.taken_at<q+interval '10 minutes');
    else
      update tt_slots set deleted_at=null, deleted_by=null where email=who and slot=any(lst) and deleted_at is not null;
      update tt_shots h set deleted_at=null, block_del=false where h.email=who and h.block_del
         and exists(select 1 from unnest(lst) q where h.taken_at>=q and h.taken_at<q+interval '10 minutes');
    end if;
    select count(distinct slot) into n from tt_slots where email=who and slot=any(lst);
    insert into tt_log(email, day, by_name, by_email, what)
    select who, (q at time zone tz)::date, me.name, em,
           case op when 'blocks_move' then 'moved ' when 'blocks_delete' then 'deleted ' else 'restored ' end||count(*)||case when count(*)=1 then ' block (' else ' blocks (' end
           ||string_agg(to_char(q at time zone tz,'FMHH12:MI AM'), ', ' order by q)||')'
           ||case when op='blocks_move' then ' to '||coalesce(nullif(pr,''),'no project') else '' end
      from unnest(lst) q group by 2;
    return jsonb_build_object('ok', true, 'n', n);
  end if;

  ------------------------------------------------------------------ admin only
  if not adm then raise exception 'Only an admin can open the Time Tracker.'; end if;

  if op='now' then       -- who is working right now
    return coalesce((select jsonb_agg(jsonb_build_object('email', c.email,
        'name', coalesce((select x.name from tt_people x where x.email=c.email limit 1), (select u.name from crm_users u where lower(u.email)=c.email limit 1), c.email),
        'live', c.live_at > now()-interval '3 minutes', 'project', c.live_project, 'week_limit', c.week_limit, 'week_secs', tt_week(c.email, td),
        'last', (select max(updated_at) from tt_slots t where t.email=c.email and t.source in ('web','desktop')),
        'today_secs', coalesce((select sum(secs) from tt_slot_best b where b.email=c.email and b.day=td),0)
                    + coalesce((select sum(minutes)*60 from tt_offline f where f.email=c.email and f.day=td),0)) order by c.live_at desc nulls last, c.email)
      from tt_cfg c where c.tracked and exists(select 1 from crm_users u where lower(u.email)=c.email and u.active)), '[]');
  end if;

  if op='users' then
    return coalesce((select jsonb_agg(x order by x->>'name') from (
      select jsonb_build_object('email', e.email, 'name', e.name, 'role', e.role, 'active', e.active, 'demo', e.demo,
        'taho', exists(select 1 from tt_people pz where pz.email=e.email), 'tracked', coalesce(c.tracked,false), 'hourly_rate', c.hourly_rate, 'shot_min', coalesce(c.shot_min,10),
        'can_offline', coalesce(c.can_offline,true), 'can_delete', coalesce(c.can_delete,false), 'week_limit', c.week_limit,
        'live', coalesce(c.live_at > now()-interval '3 minutes', false),
        'last_seen', (select max(updated_at) from tt_slots t where t.email=e.email),
        'today_secs', coalesce((select sum(secs) from tt_slot_best b where b.email=e.email and b.day=td),0),
        'week_secs', tt_week(e.email, td),
        'shots_today', (select count(*) from tt_shots s where s.email=e.email and s.deleted_at is null and coalesce(s.source,'')<>'tahometer'
                          and (s.taken_at at time zone tz)::date=td),
        'last_shot', (select max(taken_at) from tt_shots s where s.email=e.email and s.deleted_at is null and coalesce(s.source,'')<>'tahometer'),
        'blocks_today', (select count(*) from tt_slots t where t.email=e.email and t.source in ('web','desktop') and t.secs>=60 and t.deleted_at is null
                          and (t.slot at time zone tz)::date=td),
        'blocks_noshot_today', (select count(*) from tt_slots t where t.email=e.email and t.source in ('web','desktop') and t.secs>=60 and t.deleted_at is null
                          and (t.slot at time zone tz)::date=td
                          and not exists(select 1 from tt_shots s where s.email=t.email and s.deleted_at is null
                                           and s.taken_at>=t.slot - interval '1 minute' and s.taken_at<t.slot + make_interval(mins=>greatest(10,coalesce(c.shot_min,10)))))) x
      from (select lower(u.email) email, coalesce((select pq.name from tt_people pq where pq.email=lower(u.email) limit 1), u.name) as name, u.role, u.active, false demo from crm_users u
            union all
            select pp.email, pp.name||' (Tahometer)', 'tahometer', not pp.archived, false from tt_people pp
             where not exists(select 1 from crm_users u where lower(u.email)=pp.email)
            union all
            select distinct t.email, 'Demo user (test data)', 'demo', true, true from tt_slots t
             where t.source='demo' and not exists(select 1 from crm_users u where lower(u.email)=t.email)) e
      left join tt_cfg c on c.email=e.email) q), '[]');
  end if;

  if op='user_save' then
    if not exists(select 1 from crm_users where lower(email)=who) and not exists(select 1 from tt_slots where email=who and source='demo')
       and not exists(select 1 from tt_people where email=who) then
      raise exception 'Unknown user'; end if;
    if nullif(p->>'week_limit','')::numeric not between 1 and 168 then raise exception 'Enter a weekly limit between 1 and 168 hours, or leave it empty'; end if;
    insert into tt_cfg(email, tracked, hourly_rate, shot_min, can_offline, can_delete, week_limit, updated_at)
    values (who, coalesce((p->>'tracked')::boolean,false), nullif(p->>'hourly_rate','')::numeric, coalesce(nullif(p->>'shot_min','')::int,10),
            coalesce((p->>'can_offline')::boolean,true), coalesce((p->>'can_delete')::boolean,false), nullif(p->>'week_limit','')::numeric, now())
    on conflict (email) do update set
      tracked=coalesce((p->>'tracked')::boolean, tt_cfg.tracked),
      hourly_rate=case when p ? 'hourly_rate' then nullif(p->>'hourly_rate','')::numeric else tt_cfg.hourly_rate end,
      week_limit=case when p ? 'week_limit' then nullif(p->>'week_limit','')::numeric else tt_cfg.week_limit end,
      can_offline=coalesce((p->>'can_offline')::boolean, tt_cfg.can_offline),
      can_delete=coalesce((p->>'can_delete')::boolean, tt_cfg.can_delete),
      shot_min=coalesce(nullif(p->>'shot_min','')::int, tt_cfg.shot_min), updated_at=now();
    return jsonb_build_object('ok', true);
  end if;

  if op='shot_delete' then
    update tt_shots set deleted_at=now() where id=(p->>'id')::bigint and deleted_at is null returning jsonb_build_object('path', path) into r;
    return coalesce(r, '{}');
  end if;

  if op='projects' then
    return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'active', x.active, 'week_limit', x.week_limit,
             'week_secs', coalesce((select sum(secs) from tt_slot_best b where b.project=x.name and b.day>=date_trunc('week',td)::date),0)
                        + coalesce((select sum(minutes)*60 from tt_offline f where f.project=x.name and f.day>=date_trunc('week',td)::date),0),
             'secs', coalesce((select sum(secs) from tt_slot_best b where b.project=x.name and b.day>=td-30),0)
                   + coalesce((select sum(minutes)*60 from tt_offline f where f.project=x.name and f.day>=td-30),0)) order by x.active desc, x.name)
           from tt_projects x), '[]');
  end if;

  if op='project_save' then
    pr := nullif(trim(p->>'name'),'');
    if pr is null then raise exception 'Enter a project name'; end if;
    if nullif(p->>'week_limit','')::numeric not between 1 and 10000 then raise exception 'Enter the weekly hours as a number above 0, or leave it empty'; end if;
    if nullif(p->>'id','') is not null then
      select name into was from tt_projects where id=(p->>'id')::bigint;
      if was is null then raise exception 'Unknown project'; end if;
      if exists(select 1 from tt_projects where name=pr and id<>(p->>'id')::bigint) then raise exception 'There is already a project named %', pr; end if;
      update tt_projects set name=pr, active=coalesce((p->>'active')::boolean, active),
             week_limit=case when p ? 'week_limit' then nullif(p->>'week_limit','')::numeric else week_limit end,
             aka=case when was<>pr then array_append(array_remove(aka, pr), was) else aka end where id=(p->>'id')::bigint;
      if was<>pr then   -- the time already tracked follows the new name
        update tt_slots set project=pr where project=was;
        update tt_slots set project_fix=pr where project_fix=was;
        update tt_offline set project=pr where project=was;
        update tt_cfg set live_project=pr where live_project=was;
      end if;
    else
      insert into tt_projects(name) values (pr) on conflict (name) do update set active=true;
    end if;
    return jsonb_build_object('ok', true);
  end if;

  raise exception 'Unknown time tracker action %', op;
end $function$;
revoke all on function public.tt_api(text, jsonb) from public, anon;
grant execute on function public.tt_api(text, jsonb) to authenticated;
