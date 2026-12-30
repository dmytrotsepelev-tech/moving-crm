-- Text results: the template list was split up again for every text. Prepared once: 6.9 s to 2.1 s, same answer.
do $mig$
declare d text := pg_get_functiondef('public.crm_text_results(jsonb)'::regprocedure); n text; a jsonb;
begin
  a := crm_text_results('{"days":90}');
  n := replace(d, ' tp as (select', ' tp as materialized (select');
  if n = d then raise exception 'crm_text_results was not changed'; end if;
  execute n;
  if crm_text_results('{"days":90}') is distinct from a then raise exception 'the answer changed'; end if;
end $mig$;
