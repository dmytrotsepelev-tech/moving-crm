-- Office functions cannot be called at all without signing in (they already refused), and two reads now also check the CRM user list.
-- Applied 2026-12-26 as office_functions_closed_to_visitors and browser_table_grants_removed.
do $do$ declare f text; r record; d text; begin
  foreach f in array array['crm_book_check','crm_claim_photos','crm_cs_assignee','crm_cs_review','crm_cs_scorecard','crm_dispatch_get','crm_dispatch_meta_save','crm_dispatch_publish','crm_dispatch_resource_save','crm_dispatch_save','crm_dispatch_who','crm_inbox','crm_scripts','crm_mover_sheet','crm_sm_dispatch','crm_sm_dispatch_save','crm_sm_sales','crm_sales_tab','crm_leads','crm_home_sm','crm_reputation','crm_sm_in_use_set','crm_notif','crm_vmdrop'] loop
    for r in select oid::regprocedure p, has_function_privilege('authenticated',oid,'execute') a from pg_proc where pronamespace='public'::regnamespace and proname=f loop
      execute format('revoke execute on function %s from public, anon', r.p);
      if r.a then execute format('grant execute on function %s to authenticated, service_role', r.p); end if;
    end loop;
  end loop;
  d := replace(pg_get_functiondef('public.crm_crew_clock(uuid)'::regprocedure),chr(13),'');
  if position('crm_is_user' in d)=0 then
    if position($a$from p where auth.uid() is not null or current_user in ('postgres','service_role');$a$ in d)=0 then raise exception 'crm_crew_clock changed'; end if;
    execute replace(d,$a$from p where auth.uid() is not null or current_user in ('postgres','service_role');$a$,$n$from p where coalesce(auth.jwt()->>'role','')<>'authenticated' or crm_is_user();$n$);
  end if;
  d := replace(pg_get_functiondef('public.crm_mkt_daily_get(date,date)'::regprocedure),chr(13),'');
  if position('crm_is_user' in d)=0 then
    if position('where auth.uid() is not null' in d)=0 then raise exception 'crm_mkt_daily_get changed'; end if;
    execute replace(d,'where auth.uid() is not null','where auth.uid() is not null and crm_is_user()');
  end if;
end $do$;

-- The pages use functions only. Row security already returned nothing to browsers; the unused table permissions go too. service_role is not touched.
do $do$ declare r record; begin
  for r in select c.oid::regclass t from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v','m')
    and not exists(select 1 from pg_depend d where d.objid=c.oid and d.deptype='e')
    and (has_table_privilege('anon',c.oid,'select,insert,update,delete,truncate') or has_table_privilege('authenticated',c.oid,'select,insert,update,delete,truncate')) loop
    execute format('revoke all on %s from anon, authenticated', r.t);
  end loop;
end $do$;
