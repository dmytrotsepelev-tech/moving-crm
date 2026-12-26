-- Movers Portal: a tap that is sent a second time while the first is still being saved waits for it, so it is stored once. (applied 2026-12-26)
do $do$ declare d text; a text; begin
  select replace(pg_get_functiondef('public.crm_crew(uuid,text,jsonb)'::regprocedure),chr(13),'') into d;
  a := $a$  if coalesce(p->>'op','')<>'' and exists (select 1 from crm_crew_log l$a$;
  if position('crew_op:' in d) = 0 then
    if (length(d)-length(replace(d,a,'')))/length(a) <> 1 then raise exception 'crm_crew changed'; end if;
    execute replace(d,a,$n$  if coalesce(p->>'op','')<>'' then perform pg_advisory_xact_lock(hashtextextended('crew_op:'||(p->>'op'),0)); end if;
$n$||a);
  end if; end $do$;
