-- Dec 29, 2026 (Daniel: "connect everything to the inventory"): the "Fuel & Travel" line moves to the fee that fits the new volume (over 750 cu ft) when
-- the customer or the crew saves the inventory, also when the job has its own charge lines. Same rule as fuelTier() in estimate.js. Typed numbers stay.
do $do$ declare s text; t text; a text := '      elsif old is not null then sub := crm_inv_num(old->>''amount'')'; begin
  s := replace(pg_get_functiondef('public.crm_inv_rerate(crm_opportunities,jsonb)'::regprocedure), chr(13), '');
  if strpos(s, 'fuel tier') > 0 then return; end if;
  if (length(s)-length(replace(s,a,'')))/length(a) <> 1 then raise exception 'crm_inv_rerate: text not found'; end if;
  t := replace(s, a, $x$      elsif ty='PerMile' and lcl and abs(v1-v0)>0.01 and nm ~ '^Fuel & Travel \((round trip|over )' and crm_inv_opt(q->>'cost') is null and crm_inv_opt(q->>'min') is null and crm_inv_opt(q->>'miles') is null then   -- fuel tier
        mi := crm_inv_num(est->>'rt_miles'); if mi=0 then select coalesce(sum(crm_inv_num(x->>'mi')),0) into mi from jsonb_array_elements(crm_inv_arr(r.extra->'legs'->'legs')) x; end if;
        if mi>=crm_inv_num(t->>'long_miles') then per := crm_inv_num(t->>'long_rate'); mn := crm_inv_num(t->>'long_min'); lab := 'Fuel & Travel (round trip '||(t->>'long_miles')||'+ mi, $'||(t->>'long_rate')||' per mile, $'||(t->>'long_min')||' min)';
        elsif meth='guaranteed' and v1>=lg then per := crm_inv_num(t->>'big_mile_rate'); mn := crm_inv_num(t->>'big_mile_min'); lab := 'Fuel & Travel (over '||(t->>'large_threshold')||' cu ft, round trip, $'||(t->>'big_mile_rate')||' per mile, $'||(t->>'big_mile_min')||' min)';
        else per := crm_inv_num(t->>'mile_rate'); mn := crm_inv_num(t->>'mile_min'); lab := 'Fuel & Travel (round trip, $'||(t->>'mile_rate')||' per mile, $'||(t->>'mile_min')||' min)'; end if;
        if lab<>nm or old is null then
          a1 := coalesce(crm_inv_opt((regexp_match(old->>'detail','^([\d.]+) miles'))[1]),mi);
          nm := lab; ch := ch||jsonb_build_object('name',nm,'s',cs||jsonb_build_object('costPerMile',per,'minimumCost',mn));
          sub := greatest(mn,greatest(0,a1-crm_inv_num(cs->>'includedMiles'))*per); det := crm_inv_txt(round(a1,2))||' miles @ $'||to_char(per,'FM999990.00')||' per mile ($'||to_char(mn,'FM999990.00')||' min)';
        else sub := crm_inv_num(old->>'amount'); det := coalesce(old->>'detail',''); end if;
$x$||a);
  execute t;
end $do$;
