-- Customer Service Tickets: Job # shows SM's ticket job number (like 16780-1); SM tickets with no job show blank.
do $do$
declare f text; o text := $o$'Job #',t.job_no,$o$; n text := $n$'Job #',case when t.ticket_no like 'SM-%' then null else coalesce(split_part(t.ticket_no,'/',1),t.job_no) end,$n$;
begin
  f := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  if position(n in f)>0 then raise notice 'already applied'; return; end if;
  if position(o in f)=0 then raise exception 'tickets Job # not found'; end if;
  execute replace(f, o, n);
end $do$;
