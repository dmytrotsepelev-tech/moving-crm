-- Final Charges: how many movers clocked in on the Movers Portal (Dispatch Count, "Added from Crew App"), also the ones still on the clock
create or replace function public.crm_crew_clocked(opp uuid) returns integer
language sql stable security definer set search_path to 'public' as $f$
  select count(distinct lower(btrim(name)))::int from crm_crew_log
   where opp_id = opp and kind = 'clock_in' and not coalesce(voided,false)
     and (coalesce(auth.jwt()->>'role','') <> 'authenticated' or crm_is_user());
$f$;
revoke all on function public.crm_crew_clocked(uuid) from public, anon;
grant execute on function public.crm_crew_clocked(uuid) to authenticated, service_role;

-- a weight taken out of the Final Charges window is taken off the job too (it stayed before); a call without a weight leaves it alone
do $do$
declare d text := replace(pg_get_functiondef('public.crm_acct(text,jsonb)'::regprocedure), chr(13), ''); a text := $a$when nullif(p->'final'->>'net','') is not null$a$;
begin
  if position($a$when p->'final' ? 'net'$a$ in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'job_finalize weight was not found exactly once'; end if;
  execute replace(d, a, $b$when p->'final' ? 'net'$b$);
end $do$;
