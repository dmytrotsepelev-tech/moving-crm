-- Optional hourly refresh of the Smart Moving leads/customers list copy (OFF by default).
-- It turns on only when BOTH exist: crm_settings key 'leads_hourly' = true, and a key in
-- sm_private_settings 'CRM_INGEST_KEY_LEADS_HOURLY'. Neither is created here.
-- The refresher is tools/sm-leads-sync.js run with window.__leadsHourly = true in a signed-in Smart Moving tab
-- (GET requests only in Smart Moving). Turning 'leads_hourly' off stops it at its next run.
create or replace function public.crm_ll_key_ok(k text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select k is not null and (
    (k = (select value from sm_private_settings where name='CRM_INGEST_KEY_LEADS')
      and (select updated_at from sm_private_settings where name='CRM_INGEST_KEY_LEADS') > now()-interval '6 hours')
    or (k = (select value from sm_private_settings where name='CRM_INGEST_KEY_LEADS_HOURLY')
      and coalesce((select value from crm_settings where key='leads_hourly'),'false'::jsonb) = 'true'::jsonb))
$$;

-- Lets the refresher ask whether it is still switched on (answers false for a wrong key).
create or replace function public.crm_ll_hourly(k text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('on', crm_ll_key_ok(k) and k = (select value from sm_private_settings where name='CRM_INGEST_KEY_LEADS_HOURLY'),
    'synced', (select max(synced_at) from sm_opp_list))
$$;
grant execute on function public.crm_ll_hourly(text) to anon, authenticated;

-- Both ingest functions use the shared key check.
do $$
declare f text; d text; old text :=
$o$  if k is null or k <> coalesce((select value from sm_private_settings where name='CRM_INGEST_KEY_LEADS'),'-')
     or coalesce((select updated_at from sm_private_settings where name='CRM_INGEST_KEY_LEADS'), now()-interval '1 day') < now()-interval '6 hours'
  then raise exception 'bad key'; end if;$o$;
begin
  foreach f in array array['public.crm_ingest_leads(text,text,jsonb,jsonb,text)','public.crm_ingest_cust_storage(text,jsonb)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position(old in d) > 0 then
      execute replace(d, old, '  if not crm_ll_key_ok(k) then raise exception ''bad key''; end if;');
    elsif position('crm_ll_key_ok(k)' in d) = 0 then
      raise exception '% key check changed; patch not applied', f;
    end if;
  end loop;
end $$;
