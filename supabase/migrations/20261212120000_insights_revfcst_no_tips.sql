-- Insights Revenue Forecast: SM's Completed and Committed Revenue leave tips out
-- (every 2025 month in the CRM was higher by exactly that month's Total Tips).
do $mig$
declare d text; a int; b int; blk text; nb text;
begin
  d := pg_get_functiondef('public.crm_insights'::regproc);
  a := strpos(d, 'rpt=''rev_fcst''');
  b := strpos(d, 'elsif rpt=''opp_move''');
  if a = 0 or b <= a then raise notice 'rev_fcst block not found'; return; end if;
  blk := substr(d, a, b - a);
  if position('coalesce(invoiced,est_total)-coalesce(a_tips,0)' in blk) > 0 then raise notice 'already applied'; return; end if;
  nb := replace(blk, 'coalesce(invoiced,est_total)', '(coalesce(invoiced,est_total)-coalesce(a_tips,0))');
  if nb = blk then raise notice 'expression not found'; return; end if;
  execute substr(d, 1, a - 1) || nb || substr(d, b);
end
$mig$;
