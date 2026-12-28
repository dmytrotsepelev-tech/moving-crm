-- Dispatch, Monitoring: the last Crew App step of each job today. Read only.
create or replace function public.crm_dispatch_steps(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $f$
declare d date := coalesce(nullif(p->>'day','')::date, (now() at time zone 'America/Los_Angeles')::date);
begin
  perform crm_dispatch_who(false);
  return jsonb_build_object('steps', (select coalesce(jsonb_object_agg(opp_id::text, kind), '{}'::jsonb) from (
    select distinct on (opp_id) opp_id, kind from crm_crew_log
    where not coalesce(voided,false) and opp_id is not null
      and (at at time zone 'America/Los_Angeles')::date = d
      and kind in ('clock_in','on_the_way','arrive','start','load_start','load_finish','drive_start','unload_start','unload_finish','finish','signoff','complete','clock_out','break_start','break_end')
    order by opp_id, at desc) x));
end $f$;
revoke all on function public.crm_dispatch_steps(jsonb) from public, anon;
grant execute on function public.crm_dispatch_steps(jsonb) to authenticated, service_role;
