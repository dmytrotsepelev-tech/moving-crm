-- Time Tracker, second comparison with Tahometer (Daniel, Dec 27 2026: one agent per Tahometer page). Tahometer is switched off on Jan 1 2027.
-- 1) offline time keeps the stretch the person entered (span_min) next to the minutes that count, so no minute can be added twice;
-- 2) time kept on a computer without internet is taken up to 30 days later, a wrong clock is reported instead of silently skipped,
--    and an idle second computer can no longer lower the minutes of the working one;
-- 3) the timers hear about new limits, projects and permissions with every beat;
-- 4) Summary sends whole weeks and totals per person, "hours" gives start and end of work, reports can be saved, finished weeks can be locked.
-- Adds columns, two tables and helper functions, removes nothing. Older timers and pages keep working with it.
alter table tracker.tt_offline add column if not exists span_min int;     -- minutes entered; minutes = what is left after the timer's own time
alter table tracker.tt_slots add column if not exists dev text;           -- which computer or browser counted it
alter table tracker.tt_cfg add column if not exists live_dev text;
create table if not exists tracker.tt_locks(week date primary key, by_name text, at timestamptz not null default now());
create table if not exists tracker.tt_reports(id bigserial primary key, email text not null, name text not null, cfg jsonb not null, at timestamptz not null default now(), unique(email,name));
alter table tracker.tt_locks enable row level security;
alter table tracker.tt_reports enable row level security;
revoke all on tracker.tt_locks, tracker.tt_reports from anon, authenticated;

create or replace function tracker.tt_locked(d date) returns boolean language sql stable set search_path to 'tracker' as $$
  select exists(select 1 from tt_locks where week=date_trunc('week',d)::date) $$;
create or replace function tracker.tt_check_lock(d date) returns void language plpgsql stable set search_path to 'tracker' as $$
begin if tt_locked(d) then raise exception 'The week of % is locked. An admin can open it on the Summary page.', to_char(date_trunc('week',d),'Mon FMDD'); end if; end $$;
-- seconds the timer already counted inside a stretch of time
create or replace function tracker.tt_clash(who text, t0 timestamptz, t1 timestamptz) returns int language sql stable set search_path to 'tracker' as $$
  select coalesce(sum(greatest(0, b.secs + extract(epoch from least(t1, b.slot+interval '10 minutes') - greatest(t0, b.slot))::int - 600)),0)::int
    from tt_slot_best b where b.email=who and b.slot < t1 and b.slot > t0 - interval '10 minutes' $$;
-- blocks that arrive late or come back: offline time over them gives up the same minutes
create or replace function tracker.tt_offline_fit(who text, l timestamptz[]) returns void language sql set search_path to 'tracker' as $$
  update tt_offline f set minutes=least(f.minutes, greatest(0, f.span_min-ceil(tt_clash(who, f.start_at, f.start_at+make_interval(mins=>f.span_min))/60.0)::int))
   where f.email=who and f.start_at is not null and f.span_min is not null
     and exists(select 1 from unnest(l) q where q < f.start_at+make_interval(mins=>f.span_min) and q+interval '10 minutes' > f.start_at) $$;
revoke all on function tracker.tt_locked(date), tracker.tt_check_lock(date), tracker.tt_clash(text,timestamptz,timestamptz), tracker.tt_offline_fit(text,timestamptz[]) from public, anon, authenticated;

create or replace function public.tt_api(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'tracker', 'public' as $function$
declare
  me public.crm_users; em text; adm boolean; r jsonb; s jsonb; uid uuid; d date; d2 date; who text; cfg tt_cfg; o tt_offline; pr text;
  t0 timestamptz; t1 timestamptz; t2 timestamptz; mins int; clash int; n int; lst timestamptz[]; oid bigint; was text; span int; late int := 0; skew int := 0; lst2 timestamptz[];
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
      'can_offline', coalesce(cfg.can_offline, true), 'can_delete', coalesce(cfg.can_delete, false), 'week_limit', cfg.week_limit, 'ver', 2,
      'used', exists(select 1 from tt_slots where email=em and source in ('web','desktop') and secs>0),   -- has worked with our timer at least once
      'has_data', exists(select 1 from tt_slots where email=em) or exists(select 1 from tt_offline where email=em),
      'projects', coalesce((select jsonb_agg(name order by name) from tt_projects where active), '[]'),
      'today_secs', coalesce((select sum(secs) from tt_slot_best where email=em and day=td), 0),
      'week_secs', tt_week(em, td),
      'slots', coalesce((select jsonb_agg(jsonb_build_object('slot',slot,'secs',secs,'active',active_secs,'kb',kb_secs,'mouse',mouse_secs,'project',project))
                from tt_slots where email=em and source=coalesce(p->>'source','web') and slot>now()-interval '3 hours'), '[]'),
      'now', now());
  end if;

  if op='beat' then
    if not coalesce(cfg.tracked, false) then raise exception 'Time tracking is not turned on for you.'; end if;
    for s in select * from jsonb_array_elements(coalesce(p->'slots','[]')) loop
      -- a computer without internet may send its time up to 30 days later; what cannot be taken is counted and told to the timer
      if (s->>'slot')::timestamptz < now()-interval '30 days' then late := late+1; continue; end if;
      if (s->>'slot')::timestamptz > now()+interval '15 minutes' then skew := skew+1; continue; end if;
      if extract(epoch from (s->>'slot')::timestamptz)::bigint % 600 <> 0 then continue; end if;
      pr := nullif(s->>'project','');
      pr := coalesce((select x.name from tt_projects x where x.name=pr or pr=any(x.aka) order by (x.name=pr) desc limit 1), pr);
      insert into tt_slots(email, slot, source, secs, active_secs, kb_secs, mouse_secs, project, dev, updated_at)
      values (em, (s->>'slot')::timestamptz, coalesce(p->>'source','web'),
              least(600, greatest(0, coalesce((s->>'secs')::int,0))),
              least(600, greatest(0, coalesce((s->>'active')::int,0))),
              least(600, greatest(0, coalesce((s->>'kb')::int,0))),
              least(600, greatest(0, coalesce((s->>'mouse')::int,0))),
              pr, nullif(p->>'dev',''), now())
      on conflict (email, slot, source) do update set
        secs=case when coalesce((p->>'exact')::boolean,false) and (tt_slots.dev is null or tt_slots.dev=excluded.dev) then excluded.secs else greatest(tt_slots.secs, excluded.secs) end,
        active_secs=case when coalesce((p->>'exact')::boolean,false) and (tt_slots.dev is null or tt_slots.dev=excluded.dev) then excluded.active_secs else greatest(tt_slots.active_secs, excluded.active_secs) end,
        kb_secs=case when coalesce((p->>'exact')::boolean,false) and (tt_slots.dev is null or tt_slots.dev=excluded.dev) then excluded.kb_secs else greatest(tt_slots.kb_secs, excluded.kb_secs) end,
        mouse_secs=case when coalesce((p->>'exact')::boolean,false) and (tt_slots.dev is null or tt_slots.dev=excluded.dev) then excluded.mouse_secs else greatest(tt_slots.mouse_secs, excluded.mouse_secs) end,
        -- '' = the person picked "No project"; a timer that sends nothing keeps what was there
        project=case when s->>'project'='' then null else coalesce(excluded.project, tt_slots.project) end,
        dev=case when excluded.secs>=tt_slots.secs then excluded.dev else tt_slots.dev end, updated_at=now();
      if (s->>'slot')::timestamptz < now()-interval '20 minutes' then lst := lst || (s->>'slot')::timestamptz; end if;
      was := pr;
    end loop;
    if lst is not null then perform tt_offline_fit(em, lst); end if;   -- late time never counts on top of offline time
    if coalesce(p->>'late','')<>'1' then   -- late = time kept on the computer while the internet was down
      update tt_cfg set live_at=case when p->>'run'='0' then null else now() end, live_project=was,
             live_dev=case when p->>'run'='0' then null else nullif(p->>'dev','') end
       where email=em and not (p->>'run'='0' and live_dev is distinct from nullif(p->>'dev','') and live_at > now()-interval '3 minutes');
    end if;
    return jsonb_build_object('ok', true, 'now', now(), 'late', late, 'skew', skew,
      'other', coalesce(cfg.live_at > now()-interval '100 seconds' and cfg.live_dev<>p->>'dev', false),   -- the same person's timer also runs elsewhere
      'shot_min', cfg.shot_min, 'can_offline', cfg.can_offline, 'can_delete', cfg.can_delete,
      'projects', coalesce((select jsonb_agg(name order by name) from tt_projects where active), '[]'),
      'proj', (select x.name from tt_projects x where x.active and (x.name=p->>'proj' or p->>'proj'=any(x.aka)) order by (x.name=p->>'proj') desc limit 1), 'week_limit', cfg.week_limit, 'week_secs', tt_week(em, td),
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
    -- the calendar shows whole weeks, so the days of the neighbouring months in its first and last week are sent too
    return (with z as (
        select email, day, secs, 0 as off from tt_slot_best where day>=date_trunc('week',d)::date and day<date_trunc('week',d2-1)::date+7 and (who is null or email=who)
        union all
        select email, day, 0, minutes*60 from tt_offline where day>=date_trunc('week',d)::date and day<date_trunc('week',d2-1)::date+7 and (who is null or email=who))
      select jsonb_build_object('month', to_char(d,'YYYY-MM'), 'grid', true,
        'days', coalesce((select jsonb_object_agg(day::text, secs) from (select day, sum(secs+off) secs from z group by day) q), '{}'),
        'off', coalesce((select jsonb_object_agg(day::text, off) from (select day, sum(off) off from z group by day having sum(off)>0) q), '{}'),
        'people', coalesce((select jsonb_agg(jsonb_build_object('email', email, 'secs', secs, 'off', off) order by secs+off desc) from (
              select email, sum(secs) secs, sum(off) off from z where day>=d and day<d2 group by email having sum(secs+off)>0) q), '[]'),
        'locks', coalesce((select jsonb_agg(week) from tt_locks where week>=date_trunc('week',d)::date and week<d2), '[]')));
  end if;

  if op='activity' then
    d := coalesce((p->>'day')::date, td);
    return jsonb_build_object('day', d, 'email', who, 'locked', tt_locked(d),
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
      'offline', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'minutes', minutes, 'span', coalesce(span_min, minutes), 'note', note, 'added_by', added_by, 'start_at', start_at,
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

  if op='hours' then     -- start and end of work: one row per person and day (the timer keeps 10-minute blocks, so times are close, not exact)
    d := (p->>'from')::date; d2 := (p->>'to')::date;
    if d2-d > 370 then raise exception 'Pick a range of one year or less'; end if;
    return coalesce((select jsonb_agg(jsonb_build_object('email', email, 'day', day, 'start', a, 'end', b, 'secs', secs, 'offline_secs', off) order by email, day) from (
        select email, day, min(a) a, max(b) b, sum(secs) secs, sum(off) off from (
          select t.email, t.day, t.secs, 0 as off,
                 -- started in the middle of a block that then ran on: count back from its end
                 case when exists(select 1 from tt_slot_best n where n.email=t.email and n.slot=t.slot+interval '10 minutes') then t.slot+make_interval(secs=>600-t.secs) else t.slot end a,
                 t.slot+make_interval(secs=>t.secs) b
            from tt_slot_best t where t.secs>0 and t.day between d and d2 and (who is null or t.email=who)
          union all
          select email, day, 0, minutes*60, start_at, start_at+make_interval(mins=>coalesce(span_min,minutes)) from tt_offline where day between d and d2 and (who is null or email=who)) z
        group by email, day) q), '[]');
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
    mins := floor((p->>'minutes')::numeric); span := mins;
    t0 := case when nullif(p->>'start','') is not null then (p->>'start')::timestamptz
               when nullif(p->>'time','') is not null then ((p->>'day')||' '||(p->>'time'))::timestamp at time zone tz end;
    d := case when t0 is not null then (t0 at time zone tz)::date else (p->>'day')::date end;
    if d is null then raise exception 'Pick a day'; end if;
    if t0 is not null and ((t0 + make_interval(mins=>mins) - interval '1 second') at time zone tz)::date<>d then
      raise exception 'That goes past midnight. Add the time after midnight as its own entry.'; end if;
    perform tt_check_lock(d); if o.id is not null then perform tt_check_lock(o.day); end if;
    if not adm and t0 is null then raise exception 'Enter the time it started'; end if;
    if not adm and nullif(trim(p->>'note'),'') is null then raise exception 'Say what you were doing'; end if;
    pr := nullif(p->>'project','');
    if pr is not null then   -- a timer that is still open may know an earlier name
      select x.name into was from tt_projects x where x.name=pr or pr=any(x.aka) order by (x.name=pr) desc limit 1;
      if was is null then raise exception 'Unknown project %', pr; end if; pr := was;
    end if;
    perform pg_advisory_xact_lock(hashtext('tt_offline:'||who));
    clash := 0;
    if t0 is not null then
      t1 := t0 + make_interval(mins=>mins);
      if t1 > now()+interval '5 minutes' then raise exception 'That time is still in the future'; end if;
      select x.start_at into t2 from tt_offline x where x.email=who and x.id is distinct from oid and x.start_at < t1
         and x.start_at + make_interval(mins=>coalesce(x.span_min,x.minutes)) > t0 limit 1;
      if t2 is not null then raise exception 'This overlaps offline time that starts at %', to_char(t2 at time zone tz,'FMHH12:MI AM'); end if;
      -- a minute is never paid twice: what the timer already counted inside this stretch is taken off
      -- (not again when only the note or the project of a saved entry changes)
      if oid is null or o.start_at is distinct from t0 or coalesce(o.span_min,o.minutes)<>mins then
        clash := tt_clash(who, t0, t1);
      else mins := o.minutes; end if;
      if clash >= 60 then mins := mins - ceil(clash/60.0)::int; end if;
      if mins < 1 then raise exception 'The timer already counted that time.'; end if;
    end if;
    if not adm and cfg.week_limit is not null and
       tt_week(em, d) - (case when o.id is not null and date_trunc('week',o.day)=date_trunc('week',d) then o.minutes*60 else 0 end) + mins*60 > cfg.week_limit*3600 then
      raise exception 'This goes over your weekly limit of % hours. Ask the office.', trim_scale(cfg.week_limit); end if;
    if oid is null then
      insert into tt_offline(email, day, minutes, note, added_by, added_email, start_at, project, span_min)
      values (who, d, mins, left(p->>'note',300), me.name, em, t0, pr, span) returning id into oid;
      insert into tt_log(email, day, by_name, by_email, what) values (who, d, me.name, em, 'added '||mins||' min of offline time');
    else
      update tt_offline set day=d, minutes=mins, note=left(p->>'note',300), start_at=t0, project=pr, span_min=span where id=oid;
      insert into tt_log(email, day, by_name, by_email, what) values (who, d, me.name, em,
        'changed offline time from '||o.minutes||' to '||mins||' min'||case when o.day<>d then ' (was on '||to_char(o.day,'Mon FMDD')||')' else '' end);
    end if;
    return jsonb_build_object('ok', true, 'id', oid, 'minutes', mins, 'already', span - mins);
  end if;

  if op='offline_remove' then
    select day into d from tt_offline where id=(p->>'id')::bigint; if d is not null then perform tt_check_lock(d); end if;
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
    for d in select distinct (q at time zone tz)::date from unnest(lst) q loop perform tt_check_lock(d); end loop;
    if op='blocks_delete' and exists(select 1 from tt_cfg c where c.email=who and c.live_at > now()-interval '3 minutes')
       and exists(select 1 from unnest(lst) q where q > now()-interval '10 minutes') then
      raise exception 'The timer is still counting the last block. Pause it, or wait until these 10 minutes are over.'; end if;
    if op='blocks_move' then
      pr := coalesce(p->>'project','');
      if pr<>'' and not exists(select 1 from tt_projects where name=pr) then raise exception 'Unknown project %', pr; end if;
      with u as (update tt_slots set project_fix=pr where email=who and slot=any(lst) and deleted_at is null
                   and coalesce(project_fix, project, '')<>pr returning slot) select array_agg(distinct slot) into lst2 from u;
    elsif op='blocks_delete' then
      with u as (update tt_slots set deleted_at=now(), deleted_by=me.name where email=who and slot=any(lst) and deleted_at is null returning slot)
        select array_agg(distinct slot) into lst2 from u;
      update tt_shots h set deleted_at=now(), block_del=true where h.email=who and h.deleted_at is null
         and exists(select 1 from unnest(lst) q where h.taken_at>=q and h.taken_at<q+interval '10 minutes');
    else
      with u as (update tt_slots set deleted_at=null, deleted_by=null where email=who and slot=any(lst) and deleted_at is not null returning slot)
        select array_agg(distinct slot) into lst2 from u;
      update tt_shots h set deleted_at=null, block_del=false where h.email=who and h.block_del
         and exists(select 1 from unnest(lst) q where h.taken_at>=q and h.taken_at<q+interval '10 minutes');
      if lst2 is not null then perform tt_offline_fit(who, lst2); end if;   -- offline time added meanwhile gives way
    end if;
    n := coalesce(array_length(lst2,1),0);   -- only what really changed is written down
    insert into tt_log(email, day, by_name, by_email, what)
    select who, (q at time zone tz)::date, me.name, em,
           case op when 'blocks_move' then 'moved ' when 'blocks_delete' then 'deleted ' else 'restored ' end||count(*)||case when count(*)=1 then ' block (' else ' blocks (' end
           ||string_agg(to_char(q at time zone tz,'FMHH12:MI AM'), ', ' order by q)||')'
           ||case when op='blocks_move' then ' to '||coalesce(nullif(pr,''),'no project') else '' end
      from unnest(lst2) q group by 2;
    return jsonb_build_object('ok', true, 'n', n);
  end if;

  if op='reports_list' then
    return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'cfg', x.cfg) order by lower(x.name)) from tt_reports x where x.email=em), '[]');
  end if;
  if op='report_save' then
    pr := left(nullif(trim(p->>'name'),''),80);
    if pr is null then raise exception 'Give the report a name'; end if;
    if jsonb_typeof(p->'cfg') is distinct from 'object' or length(p->>'cfg')>2000 then raise exception 'This report cannot be saved'; end if;
    if (select count(*) from tt_reports where email=em and name<>pr)>=50 then raise exception 'You already have 50 saved reports. Delete one first.'; end if;
    insert into tt_reports(email, name, cfg) values (em, pr, p->'cfg') on conflict (email, name) do update set cfg=excluded.cfg;
    return jsonb_build_object('ok', true);
  end if;
  if op='report_delete' then
    delete from tt_reports where id=(p->>'id')::bigint and email=em;
    return jsonb_build_object('ok', true);
  end if;

  ------------------------------------------------------------------ admin only
  if not adm then raise exception 'Only an admin can open the Time Tracker.'; end if;

  if op='week_lock' then -- a finished week: nobody can add, move or delete time in it until an admin opens it again
    d := date_trunc('week',(p->>'day')::date)::date;
    if d is null then raise exception 'Pick a week'; end if;
    if coalesce((p->>'on')::boolean,true) then
      if d+6>=td then raise exception 'This week is not over yet.'; end if;
      insert into tt_locks(week, by_name) values (d, me.name) on conflict do nothing;
    else delete from tt_locks where week=d; end if;
    insert into tt_log(email, day, by_name, by_email, what) values ('', d, me.name, em, case when coalesce((p->>'on')::boolean,true) then 'locked' else 'unlocked' end||' the week');
    return jsonb_build_object('ok', true);
  end if;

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
        'today_secs', coalesce((select sum(secs) from tt_slot_best b where b.email=e.email and b.day=td),0)
                    + coalesce((select sum(minutes)*60 from tt_offline f where f.email=e.email and f.day=td),0),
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
    if nullif(p->>'hourly_rate','')::numeric not between 0 and 1000 then raise exception 'Enter an hourly rate between 0 and 1000, or leave it empty'; end if;
    if nullif(p->>'shot_min','')::int not between 5 and 240 then raise exception 'Pick how often a screenshot is taken'; end if;
    insert into tt_log(email, by_name, by_email, what)
    select who, me.name, em, 'changed settings: '||string_agg(k||' = '||coalesce(nullif(v,''),'none'), ', ' order by k) from jsonb_each_text(p) x(k,v)
     where k in ('tracked','hourly_rate','shot_min','can_offline','can_delete','week_limit') having count(*)>0;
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
