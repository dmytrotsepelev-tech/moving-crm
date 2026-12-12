-- Insights: take volume from the SmartMoving copy first, the same way weight already does,
-- so the Volume tile matches SM (Dec 2026 Opportunities by Move Date: 24,717.92 cu ft).
do $mig$
declare d text;
begin
  d := pg_get_viewdef('public.ins_opp'::regclass);
  if position('COALESCE(o.volume, x.volume) AS volume' in d) = 0 then
    raise notice 'ins_opp volume expression not found, nothing changed';
    return;
  end if;
  d := replace(d, 'COALESCE(o.volume, x.volume) AS volume',
                  'COALESCE(((s.data ->> ''volume''::text))::numeric, o.volume, x.volume) AS volume');
  execute 'create or replace view public.ins_opp as ' || d;
end
$mig$;
