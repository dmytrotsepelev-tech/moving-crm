-- The tariff "Guaranteed Local - FURNITURE ONLY (no boxes)" has its own price: $2 per cu ft at every volume, 250 cu ft minimum
-- (Smart Moving, Distance Rates, Per Cubic Foot: 2 under 750 and 2 from 750). Picking it on an estimate used to change only the fee list.
-- crm_settings tariffs.cuft_rate = a tariff's own price per cu ft. Same rule in the page: tariffRate() in index.html. Change both together.
-- Order: typed rate override, tariff's own rate, lead source rate, volume steps.
do $mig$
declare d text; p text[]; pairs text[][] := array[
  ['hrate numeric;'||chr(10)||'begin', 'hrate numeric; trate numeric;'||chr(10)||'begin'],
  ['(''tariff'',''deposits'',''sources'',''sm_est'')', '(''tariff'',''tariffs'',''deposits'',''sources'',''sm_est'')'],
  ['ovr := nullif(crm_inv_num(est->>''rate_override''),0);', 'ovr := nullif(crm_inv_num(est->>''rate_override''),0);'||chr(10)||
   '  trate := (select nullif(greatest(crm_inv_num(x->>''cuft_rate''),0),0) from jsonb_array_elements(crm_inv_arr(s->''tariffs'')) x where x->>''id''=est->>''tariff_id'' limit 1);   -- the picked tariff''s own price per cu ft'],
  ['coalesce(ovr, case when v1<mincf', 'coalesce(ovr, trate, case when v1<mincf'],
  ['else case when v1>=lg then rl else rs end end;', 'else coalesce(trate, case when v1>=lg then rl else rs end) end;'],
  ['abs(a2-case when a1>=lg then rl else coalesce(src_rate,rs) end)<0.005 then a2 := case when v1>=lg then rl else coalesce(src_rate,rs) end; end if;',
   '(abs(a2-case when a1>=lg then rl else coalesce(src_rate,rs) end)<0.005 or abs(a2-trate)<0.005) then a2 := coalesce(trate, case when v1>=lg then rl else coalesce(src_rate,rs) end); end if;']];
begin
  d := replace(pg_get_functiondef('public.crm_inv_rerate(crm_opportunities,jsonb)'::regprocedure),chr(13),'');
  if position('trate' in d)=0 then
    foreach p slice 1 in array pairs loop
      p[1] := replace(p[1],chr(13),''); p[2] := replace(p[2],chr(13),'');
      if (length(d)-length(replace(d,p[1],'')))<>length(p[1]) then raise exception 'crm_inv_rerate changed, anchor not found once: %', p[1]; end if;
      d := replace(d,p[1],p[2]);
    end loop;
    execute d;
  end if;
end $mig$;

insert into crm_settings(key,value) select '__backup_tariffs_20261226', value from crm_settings where key='tariffs' on conflict (key) do nothing;
update crm_settings set value=(select jsonb_agg(case when x->>'id'='3ffdb01c-a6a2-4841-a930-b513003480ee' then x||'{"cuft_rate":2}'::jsonb else x end order by o)
  from jsonb_array_elements(value) with ordinality y(x,o)) where key='tariffs';
