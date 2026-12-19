-- Lead Status: SM shows "-- / --" for a lead with no volume/weight and leaves it out of the averages.
do $$
declare f text; i int; j int; blk text; nb text;
begin
  f := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  i := strpos(f, 'rpt=''lead_status''');
  if i=0 then raise exception 'lead_status block not found'; end if;
  j := i + strpos(substr(f,i), 'elsif rpt=''canc_sum''') - 1;
  blk := substr(f, i, j-i);
  if strpos(blk,'nullif(o.weight,0)')>0 then raise notice 'already applied'; return; end if;
  nb := replace(blk, 'coalesce(round(o.volume)::text||'' cuft'',''--'')||'' / ''||coalesce(round(o.weight)::text||'' lbs'',''--'')',
                     'coalesce(round(nullif(o.volume,0))::text||'' cuft'',''--'')||'' / ''||coalesce(round(nullif(o.weight,0))::text||'' lbs'',''--'')');
  nb := replace(nb, '''_weight'',o.weight,''_volume'',o.volume', '''_weight'',nullif(o.weight,0),''_volume'',nullif(o.volume,0)');
  if nb=blk or strpos(nb,'nullif(o.weight,0))')=0 or strpos(nb,'''_weight'',nullif')=0 then raise exception 'pattern not found'; end if;
  execute substr(f,1,i-1) || nb || substr(f,j);
end $$;
