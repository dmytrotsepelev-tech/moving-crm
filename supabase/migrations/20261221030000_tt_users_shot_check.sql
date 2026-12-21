-- Time Tracker: the Users page shows, per person, today's screenshots, the last screenshot, and how many
-- 10-minute blocks of today's time have no screenshot (so the admin can see who tracks without screenshots).
do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('public.tt_api(text,jsonb)'::regprocedure);
  if position('shots_today' in d) > 0 then return; end if;
  n := replace(d,
    $a$'week_secs', coalesce((select sum(secs) from tt_slot_best b where b.email=e.email and b.day>=date_trunc('week',(now() at time zone tz))::date),0)) x$a$,
    $b$'week_secs', coalesce((select sum(secs) from tt_slot_best b where b.email=e.email and b.day>=date_trunc('week',(now() at time zone tz))::date),0),
        'shots_today', (select count(*) from tt_shots s where s.email=e.email and s.deleted_at is null and coalesce(s.source,'')<>'tahometer'
                          and (s.taken_at at time zone tz)::date=(now() at time zone tz)::date),
        'last_shot', (select max(taken_at) from tt_shots s where s.email=e.email and s.deleted_at is null and coalesce(s.source,'')<>'tahometer'),
        'blocks_today', (select count(*) from tt_slots t where t.email=e.email and t.source in ('web','desktop') and t.secs>=60
                          and (t.slot at time zone tz)::date=(now() at time zone tz)::date),
        'blocks_noshot_today', (select count(*) from tt_slots t where t.email=e.email and t.source in ('web','desktop') and t.secs>=60
                          and (t.slot at time zone tz)::date=(now() at time zone tz)::date
                          and not exists(select 1 from tt_shots s where s.email=t.email and s.deleted_at is null
                                           and s.taken_at>=t.slot - interval '1 minute' and s.taken_at<t.slot + make_interval(mins=>greatest(10,coalesce(c.shot_min,10)))))) x$b$);
  if n = d then raise exception 'tt_api users block not found'; end if;
  execute n;
end $mig$;
