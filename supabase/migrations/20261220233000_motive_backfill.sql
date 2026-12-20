-- Past GPS routes from Motive: progress table for the backfill (motive-sync ?mode=backfill) and an on-demand fetch for one truck-day.
create table if not exists public.motive_backfill (
  vehicle_id bigint primary key,
  cursor_day date not null,
  floor_day date not null,
  points bigint not null default 0,
  days_done int not null default 0,
  done boolean not null default false,
  last_error text,
  updated_at timestamptz not null default now()
);
alter table public.motive_backfill enable row level security;

-- Truck History asks Motive for one day's GPS route when the CRM doesn't have it yet (read-only on Motive's side). Same sign-in check as crm_motive.
create or replace function public.crm_motive_fetch_day(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  vid bigint := nullif(p->>'vehicle_id','')::bigint; d date := nullif(p->>'day','')::date; rid bigint;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  if not exists (select 1 from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) then raise exception 'Please sign in'; end if;
  if vid is null or d is null or d > (now() at time zone 'America/Los_Angeles')::date or d < date '2024-01-01' then raise exception 'Pick a truck and a day'; end if;
  if not exists (select 1 from motive_records where kind='vehicles' and id=vid::text) then raise exception 'Unknown truck'; end if;
  select net.http_post(url:='https://bkymlwbzrfsqdgpiyeed.supabase.co/functions/v1/motive-sync?mode=backfill&vid='||vid||'&from='||(d-1)||'&to='||d,
    body:='{}'::jsonb, headers:=jsonb_build_object('Content-Type','application/json','x-sync-token',(select value from sm_private_settings where name='MOTIVE_SYNC_TOKEN')),
    timeout_milliseconds:=60000) into rid;
  return jsonb_build_object('ok',true,'request',rid);
end $$;
revoke all on function public.crm_motive_fetch_day(jsonb) from public, anon;
grant execute on function public.crm_motive_fetch_day(jsonb) to authenticated;
