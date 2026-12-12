-- Marketing ROI: Smart Moving's "Booked" counts every won opportunity (booked + completed + closed).
do $$ declare f text := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  a text := $a$select jsonb_build_object('Source',source,'Potential Opportunities',count(*),'Booked',count(*) filter (where status='booked'),$a$;
  b text := $b$select jsonb_build_object('Source',source,'Potential Opportunities',count(*),'Booked',count(*) filter (where status = any(won)),$b$;
begin
  if position(b in f) > 0 then raise notice 'already applied'; return; end if;
  if position(a in f) = 0 then raise exception 'not found'; end if;
  execute replace(f, a, b);
end $$;
