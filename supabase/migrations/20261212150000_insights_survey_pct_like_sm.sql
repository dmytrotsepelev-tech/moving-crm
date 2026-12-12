-- Insights Booking Percent by Survey Type, SM's way: counts opportunities that have an estimate
-- (lost leads without one are left out), Booked $ and Avg Job Value use the estimated amount,
-- Avg Volume / Weight are over all counted opportunities. Dec 2026: 102 / 11 / 657.39 / 4,601.75 = SM.
do $mig$
declare d text; a int; b int; blk text; nb text;
begin
  d := pg_get_functiondef('public.crm_insights'::regproc);
  a := strpos(d, 'rpt=''survey_pct''');
  b := strpos(d, 'elsif rpt in (''booked_svc''');
  if a = 0 or b <= a then raise notice 'survey_pct block not found'; return; end if;
  blk := substr(d, a, b - a);
  if position('coalesce(o.est_total,0) > 0' in blk) > 0 then raise notice 'already applied'; return; end if;
  nb := blk;
  nb := replace(nb, '''Total Booked ($)'',round(coalesce(sum(coalesce(o.invoiced,o.est_total)) filter', '''Total Booked ($)'',round(coalesce(sum(o.est_total) filter');
  nb := replace(nb, '''Avg. Job Value'',round(avg(coalesce(o.invoiced,o.est_total)) filter', '''Avg. Job Value'',round(avg(o.est_total) filter');
  nb := replace(nb, '''Avg. Volume'',round(avg(o.volume) filter (where o.status = any(won)),2)', '''Avg. Volume'',round(avg(o.volume),2)');
  nb := replace(nb, '''Avg. Weight'',round(avg(o.weight) filter (where o.status = any(won)),2)', '''Avg. Weight'',round(avg(o.weight),2)');
  nb := replace(nb, 'left join _o o on o.status not in (''lead'',''bad_lead'') and', 'left join _o o on o.status not in (''lead'',''bad_lead'') and coalesce(o.est_total,0) > 0 and');
  if nb = blk then raise notice 'nothing replaced'; return; end if;
  execute substr(d, 1, a - 1) || nb || substr(d, b);
end
$mig$;
