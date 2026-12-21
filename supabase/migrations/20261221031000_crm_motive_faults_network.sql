-- crm_motive 'faults' also returns Motive's network (OBDII / J1939), severity and occurrence count, for the Maintenance truck panel.
do $mig$
declare d text := pg_get_functiondef('public.crm_motive'::regproc);
  o text := $o$(to_jsonb(f) - 'raw') || jsonb_build_object('number', v.number)$o$;
  n text := $n$(to_jsonb(f) - 'raw') || jsonb_build_object('number', v.number, 'network', f.raw->>'network', 'severity', f.raw->>'dtc_severity', 'occ', f.raw->>'occurrence_count')$n$;
begin
  if position(o in d) = 0 then return; end if;
  execute replace(d, o, n);
end $mig$;
