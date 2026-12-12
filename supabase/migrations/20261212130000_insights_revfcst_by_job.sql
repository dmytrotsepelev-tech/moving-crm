-- Insights Revenue Forecast "By Job" (SM's second view): same revenue, but # Completed counts each
-- completed job in the month of its own job date (matches SM for Jul 2025 - Nov 2026).
do $mig$
declare d text; a int; b int; blk text; nb text;
  old_t text := '''# Completed'',count(*) filter (where status in (''completed'',''closed'')),';
  new_t text := '''# Completed'',case when f_by=''job'' then (select count(*) from ins_jobs j join _o o2 on o2.q=j.quote_number and o2.status in (''completed'',''closed'') where to_char(j.job_date,''YYYY-MM'')=min(to_char(_o.service_date,''YYYY-MM''))) else count(*) filter (where status in (''completed'',''closed'')) end,';
begin
  d := pg_get_functiondef('public.crm_insights'::regproc);
  a := strpos(d, 'rpt=''rev_fcst''');
  b := strpos(d, 'elsif rpt=''opp_move''');
  if a = 0 or b <= a then raise notice 'rev_fcst block not found'; return; end if;
  blk := substr(d, a, b - a);
  if position('f_by=''job''' in blk) > 0 then raise notice 'already applied'; return; end if;
  nb := replace(blk, old_t, new_t);
  if nb = blk then raise notice 'expression not found'; return; end if;
  execute substr(d, 1, a - 1) || nb || substr(d, b);
end
$mig$;
