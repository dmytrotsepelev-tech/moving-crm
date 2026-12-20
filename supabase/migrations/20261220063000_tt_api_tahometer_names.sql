-- Time Tracker: people who have Tahometer history show their Tahometer name (e.g. "Emanuel Sales" instead of the shared CRM login name)
-- and a flag "taho" in tt_api('users'). Patches the live function text (applied Dec 20 2026).
do $mig$
declare d text;
begin
  d := pg_get_functiondef('public.tt_api(text,jsonb)'::regprocedure);
  if position('select lower(u.email) email, u.name, u.role' in d)=0 then raise exception 'pattern 1 not found'; end if;
  d := replace(d, 'select lower(u.email) email, u.name, u.role',
                  'select lower(u.email) email, coalesce((select pq.name from tt_people pq where pq.email=lower(u.email) limit 1), u.name) as name, u.role');
  if position('''tracked'', coalesce(c.tracked,false), ''hourly_rate''' in d)=0 then raise exception 'pattern 2 not found'; end if;
  d := replace(d, '''tracked'', coalesce(c.tracked,false), ''hourly_rate''',
                  '''taho'', exists(select 1 from tt_people pz where pz.email=e.email), ''tracked'', coalesce(c.tracked,false), ''hourly_rate''');
  execute d;
end $mig$;
