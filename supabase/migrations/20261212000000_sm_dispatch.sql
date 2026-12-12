-- Smart Moving dispatch copy: an ingest door with its own short-lived key,
-- and a reader for signed-in CRM users. Data lives in sm_reference (kind smd_*).
create or replace function public.crm_ingest_dispatch(k text, kind text, key text, data jsonb)
returns text language plpgsql security definer set search_path to 'public' as $$
declare v text;
begin
  select value into v from sm_private_settings where name = 'CRM_INGEST_KEY_DISPATCH';
  if v is null or split_part(v,'|',1) is distinct from k or split_part(v,'|',2)::timestamptz < now() then
    raise exception 'not allowed';
  end if;
  if kind not like 'smd\_%' then raise exception 'kind must start with smd_'; end if;
  if length(key) > 200 or length(data::text) > 4000000 then raise exception 'too large'; end if;
  insert into sm_reference(kind, key, data) values (kind, key, data)
  on conflict on constraint sm_reference_pkey do update set data = excluded.data, fetched_at = now();
  return 'ok';
end $$;
revoke all on function public.crm_ingest_dispatch(text,text,text,jsonb) from public;
grant execute on function public.crm_ingest_dispatch(text,text,text,jsonb) to anon, authenticated;

create or replace function public.crm_sm_dispatch(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  d1 text := coalesce(nullif(p->>'from',''), to_char(now() at time zone 'America/Los_Angeles','YYYYMMDD'));
  d2 text := coalesce(nullif(p->>'to',''), d1);
  ok boolean;
begin
  if claims is not null then
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select exists(select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email)
      where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
        and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) into ok;
    if not ok then raise exception 'This account is not on the CRM user list.'; end if;
  end if;
  d1 := replace(d1,'-',''); d2 := replace(d2,'-','');
  return jsonb_build_object(
    'days', (select coalesce(jsonb_object_agg(key, data), '{}'::jsonb) from sm_reference
              where kind = 'smd_day' and key between d1 and d2 and coalesce((p->>'summary_only')::boolean,false) = false),
    'summary', (select coalesce(jsonb_agg(e order by (e->>'date')), '[]'::jsonb) from sm_reference r, jsonb_array_elements(r.data->'summary') e
              where r.kind = 'smd_range' and (e->>'date') between d1 and d2),
    'capacity', (select coalesce(jsonb_agg(e), '[]'::jsonb) from sm_reference r, jsonb_array_elements(case when jsonb_typeof(r.data->'capacity')='array' then r.data->'capacity' else '[]'::jsonb end) e
              where r.kind = 'smd_range' and coalesce(e->>'date', '') between d1 and d2),
    'static', (select data from sm_reference where kind = 'smd_static' and key = 'all'),
    'trips', (select data from sm_reference where kind = 'smd_trips' and key = 'all'),
    'synced_at', (select max(fetched_at) from sm_reference where kind like 'smd\_%'));
end $$;
revoke all on function public.crm_sm_dispatch(jsonb) from public;
grant execute on function public.crm_sm_dispatch(jsonb) to authenticated;

-- Signed-in CRM admins save the dispatch copy (read from Smart Moving in their own browser).
create or replace function public.crm_sm_dispatch_save(kind text, key text, data jsonb)
returns text language plpgsql security definer set search_path to 'public' as $$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; ok boolean;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select exists(select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active and u.role = 'admin'
      and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) into ok;
  if not ok then raise exception 'Only CRM admins can save the Smart Moving dispatch copy.'; end if;
  if kind not like 'smd\_%' then raise exception 'kind must start with smd_'; end if;
  if length(key) > 200 or length(data::text) > 4000000 then raise exception 'too large'; end if;
  insert into sm_reference(kind, key, data) values (kind, key, data)
  on conflict on constraint sm_reference_pkey do update set data = excluded.data, fetched_at = now();
  return 'ok';
end $$;
revoke all on function public.crm_sm_dispatch_save(text,text,jsonb) from public;
grant execute on function public.crm_sm_dispatch_save(text,text,jsonb) to authenticated;
