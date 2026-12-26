-- save_opp: a page may send extra_set (changed entries) and extra_del (removed entries) in place of the whole "extra" of a job.
-- They are applied to the row as it is now (it is locked), so entries added meanwhile by the crew, the customer or a sync stay.
-- Pages that still send patch.extra work as before.
do $do$ declare d text; a text := E'    r := jsonb_populate_record(r, patch);\n'; begin
  select replace(pg_get_functiondef('public.crm_api(text,jsonb)'::regprocedure),chr(13),'') into d;
  if position('extra_set' in d) = 0 then
    if (length(d)-length(replace(d,a,'')))/length(a) <> 1 then raise exception 'crm_api changed, patch by hand'; end if;
    execute replace(d,a,a||$n$    if v_id is not null and jsonb_typeof(p->'extra_set') = 'object' then
      r.extra := (coalesce(r.extra,'{}'::jsonb) - coalesce((select array_agg(x) from jsonb_array_elements_text(case when jsonb_typeof(p->'extra_del')='array' then p->'extra_del' else '[]'::jsonb end) x),'{}'::text[])) || (p->'extra_set');
    end if;
$n$);
  end if; end $do$;
-- Read-only numbers that any signed-in account could ask for are now for CRM users only.
revoke execute on function public.crm_day_load(date,uuid,jsonb) from public, anon, authenticated;
revoke execute on function public.crm_days_load(date,date) from public, anon, authenticated;
