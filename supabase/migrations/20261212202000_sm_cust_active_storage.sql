-- Active storage flag for the SM customer list copy (Customer Profiles > Active Storage)
alter table public.sm_cust_list add column if not exists active_storage boolean not null default false;
create or replace function public.crm_ingest_cust_storage(k text, ids jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if k is null or k <> coalesce((select value from sm_private_settings where name='CRM_INGEST_KEY_LEADS'),'-')
     or coalesce((select updated_at from sm_private_settings where name='CRM_INGEST_KEY_LEADS'), now()-interval '1 day') < now()-interval '6 hours'
  then raise exception 'bad key'; end if;
  update sm_cust_list set active_storage = (sm_id in (select jsonb_array_elements_text(ids)))
   where active_storage <> (sm_id in (select jsonb_array_elements_text(ids)));
  get diagnostics n = row_count;
  return jsonb_build_object('n', n);
end $$;
grant execute on function public.crm_ingest_cust_storage(text, jsonb) to anon, authenticated;
