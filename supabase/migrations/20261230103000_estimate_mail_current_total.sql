-- Dec 29, 2026 (Daniel: the updated price must show everywhere): estimate and booking emails written from now on show the job's current total. Sends nothing.
do $do$ declare r record; t text; n int := 0; begin
  for r in select pg_get_functiondef(oid) d from pg_proc where proname='crm_mail_estimate' loop
    t := replace(r.d, 'coalesce(r.signed_total, r.est_total, 0)', 'coalesce(r.est_total, r.signed_total, 0)');
    if t = r.d then raise exception 'crm_mail_estimate: text not found'; end if;
    execute t; n := n + 1;
  end loop;
  if n = 0 then raise exception 'crm_mail_estimate not found'; end if;
end $do$;
