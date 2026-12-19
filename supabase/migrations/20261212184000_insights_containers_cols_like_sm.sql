-- Containers: SM's columns (capacities, Aisle/Row/Shelf). The CRM keeps one Location text, split on - or / into aisle, row, shelf.
do $do$
declare f text;
  o text := $o$'Zone',c.zone,'Location',c.location,'Status'$o$;
  n text := $n$'Volume Capacity (CUFT)',null,'Weight Capacity (LBS)',null,'Zone',c.zone,'Aisle',nullif(split_part(regexp_replace(coalesce(c.location,''),'\s*/\s*','-','g'),'-',1),''),'Row',nullif(split_part(regexp_replace(coalesce(c.location,''),'\s*/\s*','-','g'),'-',2),''),'Shelf',nullif(split_part(regexp_replace(coalesce(c.location,''),'\s*/\s*','-','g'),'-',3),''),'Status'$n$;
begin
  f := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  if position('''Volume Capacity (CUFT)''' in f)>0 then raise notice 'already applied'; return; end if;
  if position(o in f)=0 then raise exception 'containers cols not found'; end if;
  execute replace(f, o, n);
end $do$;
