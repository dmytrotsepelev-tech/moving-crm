/* Crew app: middle stops and crew notes on the phone, payments only from the driver or foreman (the phone already
   hides them from helpers), and a job taken off the Dispatch board leaves the phones of the crew that had it.
   Patches the live functions by text; stops with an error if a function is not as expected. */
do $m$
declare d text; n text;
  procedure_missing constant text := 'not as expected: ';
begin
  d := replace(pg_get_functiondef('public.crm_crew_job(public.crm_opportunities,text)'::regprocedure), chr(13), '');
  if position('''mids''' in d) = 0 then
    n := replace(d, $a$'access',r.extra#>'{stops,origin}')$a$, $a$'access',case when u.open then r.extra#>'{stops,origin}' else (r.extra#>'{stops,origin}') - 'notes' - 'name' - 'unit' - 'parking' end)$a$);
    n := replace(n, $a$'access',r.extra#>'{stops,dest}'),$a$, $a$'access',case when u.open then r.extra#>'{stops,dest}' else (r.extra#>'{stops,dest}') - 'notes' - 'name' - 'unit' - 'parking' end),
    'mids', (select jsonb_agg(jsonb_build_object('address',case when u.open then coalesce(nullif(m->>'address','')||', ','')||concat_ws(' ',nullif(m->>'city',''),nullif(m->>'zip','')) else concat_ws(' ',nullif(m->>'city',''),nullif(m->>'zip','')) end,
        'type',m->>'ptype','kind',m->>'type','access',case when u.open then m else m - 'notes' - 'name' - 'unit' - 'parking' - 'address' end) order by o)
      from jsonb_array_elements(case when jsonb_typeof(r.extra#>'{stops,mid}')='array' then r.extra#>'{stops,mid}' else '[]'::jsonb end) with ordinality x(m,o)
      where coalesce(m->>'address','')||coalesce(m->>'city','')||coalesce(m->>'zip','') <> ''),
    'crew_notes', case when u.open then nullif(concat_ws(E'\n', nullif(trim(r.estimate#>>'{notes,crew}'),''),
      (select nullif(trim(j.value->>'cn'),'') from crm_dispatch_days dd, jsonb_each(case when jsonb_typeof(dd.jobs)='object' then dd.jobs else '{}'::jsonb end) j where dd.day=r.service_date and j.value->>'opp'=r.id::text limit 1)),'') end,$a$);
    if n = d or position('''mids''' in n) = 0 then raise exception '% crm_crew_job', procedure_missing; end if;
    execute n;
  end if;

  d := replace(pg_get_functiondef('public.crm_crew(uuid,text,jsonb)'::regprocedure), chr(13), '');
  if position('collects the payment' in d) = 0 then
    n := replace(d, $a$  at_ts := greatest(least(coalesce($a$, $a$  if action in ('pay','card_link') and not crm_crew_is_lead(r, a.name) then
    raise exception 'The driver or foreman collects the payment.';
  end if;
  at_ts := greatest(least(coalesce($a$);
    if n = d then raise exception '% crm_crew', procedure_missing; end if;
    execute n;
  end if;

  d := replace(pg_get_functiondef('public.crm_dispatch_save(jsonb)'::regprocedure), chr(13), '');
  if position('crew_names = case when status' in d) = 0 then
    n := replace(d, $a$jsonb_build_object('team','')
       where$a$, $a$jsonb_build_object('team',''),
        crew_names = case when status='booked' then null else crew_names end,
        truck_names = case when status='booked' then null else truck_names end
       where$a$);
    if n = d then raise exception '% crm_dispatch_save', procedure_missing; end if;
    execute n;
  end if;
end $m$;
