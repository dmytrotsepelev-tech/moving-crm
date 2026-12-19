-- Insights: Booked Date from SM's job data first (Pacific day, as SM shows it); the CRM's own
-- booked_at was the UTC day for 6 recent jobs (e.g. 17178 booked 11/29 PT showed 11/30).
do $mig$
declare d text; f text;
begin
  d := pg_get_viewdef('public.ins_opp'::regclass);
  if position('COALESCE(o.booked_at, x.booked_at, ' in d) > 0 then
    d := replace(d, 'COALESCE(o.booked_at, x.booked_at, ', 'COALESCE(x.booked_at, o.booked_at, ');
    execute 'create or replace view public.ins_opp as ' || d;
  else raise notice 'view expression not found'; end if;

  f := pg_get_functiondef('public.ins_cand_ids(text,date,date)'::regprocedure);
  if position('coalesce(o.booked_at, x.booked_at, ' in f) > 0 then
    execute replace(f, 'coalesce(o.booked_at, x.booked_at, ', 'coalesce(x.booked_at, o.booked_at, ');
  else raise notice 'ins_cand_ids expression not found'; end if;
end
$mig$;
