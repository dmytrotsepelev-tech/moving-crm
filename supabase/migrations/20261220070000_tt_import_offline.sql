-- Time Tracker: Tahometer offline time (manual entries like "Lunch time") is imported too.
alter table tracker.tt_offline add column if not exists ext_id text;
create unique index if not exists tt_offline_ext_id on tracker.tt_offline(ext_id) where ext_id is not null;

CREATE OR REPLACE FUNCTION public.tt_import(k text, kind text, items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'tracker', 'public'
AS $function$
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
  elsif kind='offline' then
    for it in select * from jsonb_array_elements(items) loop
      insert into tt_offline(email, day, minutes, note, added_by, ext_id)
      values (lower(it->>'email'), (it->>'day')::date, greatest(1, least(1440, (it->>'minutes')::int)), left(it->>'note',300), 'Tahometer', it->>'ext_id')
      on conflict (ext_id) where ext_id is not null do update set day=excluded.day, minutes=excluded.minutes, note=excluded.note;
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
end $function$;
