-- SmartMoving weeks run Monday to Sunday (This Week on Sat Dec 12 2026 = Dec 7-13).
do $mig$
declare d text;
begin
  d := pg_get_functiondef('public.ins_range'::regproc);
  if strpos(d, 'extract(dow from today)') = 0 then raise notice 'already applied'; return; end if;
  d := replace(d, 'extract(dow from today)::int', '(extract(isodow from today)::int-1)');
  execute d;
end $mig$;
