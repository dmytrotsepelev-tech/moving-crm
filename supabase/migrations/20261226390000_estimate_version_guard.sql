-- An estimate saved from an old copy never overwrites a newer one (applied 2026-12-26).
-- crm_opp_bundle returns est_rev, the version of the estimate; crm_api save_opp refuses an estimate that was changed since est_rev.
-- Pages that do not send est_rev work as before.
do $do$ declare d text; a text; begin
  select replace(pg_get_functiondef(oid),chr(13),'') into strict d from pg_proc where pronamespace='public'::regnamespace and proname='crm_opp_bundle';
  a := $a$    'opp', (to_jsonb(r) - 'signature' - 'signed_doc')$a$;
  if position('est_rev' in d) = 0 then
    if (length(d)-length(replace(d,a,'')))/length(a) <> 1 then raise exception 'crm_opp_bundle changed'; end if;
    execute replace(d,a,$n$    'est_rev', md5(coalesce(r.estimate::text,'')),
$n$||a);
  end if;
  select replace(pg_get_functiondef('public.crm_api(text,jsonb)'::regprocedure),chr(13),'') into d;
  a := E'    r := jsonb_populate_record(r, patch);\n';
  if position('est_rev' in d) = 0 then
    if (length(d)-length(replace(d,a,'')))/length(a) <> 1 then raise exception 'crm_api changed'; end if;
    execute replace(d,a,$n$    -- the page says which version of the estimate it was working on; a newer one (customer's item list or coverage, a second window) is never overwritten
    if v_id is not null and p ? 'est_rev' and patch ? 'estimate' and md5(coalesce(r.estimate::text,'')) is distinct from p->>'est_rev' and r.estimate is distinct from patch->'estimate' then
      raise exception 'The estimate was changed by the customer or in another window after you opened it. The newest one is on the screen now. Please make your last change again.';
    end if;
$n$||a);
  end if; end $do$;
