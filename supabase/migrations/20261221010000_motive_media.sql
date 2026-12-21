-- Dashcam clips and pictures of Motive safety events, copied into a private bucket so the CRM can play them without Motive's site.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('motive-media', 'motive-media', false, 52428800, array['video/mp4','image/jpeg'])
on conflict (id) do nothing;


create table if not exists public.motive_media (
  event_id text not null, kind text not null, vehicle_id bigint, at timestamptz, ev_type text, ext text not null, path text not null, bytes integer,
  created_at timestamptz not null default now(), primary key (event_id, kind));
create index if not exists motive_media_vehicle_at on public.motive_media (vehicle_id, at);
alter table public.motive_media enable row level security;

-- one row: how far back the clip copy has walked
create table if not exists public.motive_media_state (
  id integer primary key default 1, cursor_day date not null, floor_day date not null, done boolean not null default false,
  copied integer not null default 0, bytes bigint not null default 0, last_error text, updated_at timestamptz not null default now());
alter table public.motive_media_state enable row level security;
insert into public.motive_media_state (id, cursor_day, floor_day) values (1, (now() at time zone 'America/Los_Angeles')::date, date '2025-05-17') on conflict (id) do nothing;

create or replace function public.crm_motive_signed_in() returns boolean language plpgsql stable security definer set search_path to 'public' as $$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then return false; end if;
  return exists (select 1 from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google'));
end $$;
revoke all on function public.crm_motive_signed_in() from public, anon;
grant execute on function public.crm_motive_signed_in() to authenticated;

-- the copied clips of some events, or of one truck's day
create or replace function public.crm_motive_clips(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare vid bigint := nullif(p->>'vehicle_id','')::bigint; d date := nullif(p->>'day','')::date; ids text[];
begin
  if not public.crm_motive_signed_in() then raise exception 'Please sign in'; end if;
  select array_agg(x) into ids from jsonb_array_elements_text(coalesce(p->'ids','[]'::jsonb)) x;
  return coalesce((select jsonb_agg(jsonb_build_object('event_id',m.event_id,'kind',m.kind,'ext',m.ext,'path',m.path,'at',m.at,'vehicle_id',m.vehicle_id,'type',m.ev_type) order by m.at)
    from public.motive_media m
    where (ids is not null and m.event_id = any(ids))
       or (ids is null and vid is not null and d is not null and m.vehicle_id = vid
           and m.at >= (d::timestamp at time zone 'America/Los_Angeles') - interval '3 hours' and m.at < ((d+1)::timestamp at time zone 'America/Los_Angeles'))), '[]'::jsonb);
end $$;
revoke all on function public.crm_motive_clips(jsonb) from public, anon;
grant execute on function public.crm_motive_clips(jsonb) to authenticated;

-- ask the sync to copy one truck's clips for a day now
create or replace function public.crm_motive_fetch_clips(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare vid bigint := nullif(p->>'vehicle_id','')::bigint; d date := nullif(p->>'day','')::date; rid bigint;
begin
  if not public.crm_motive_signed_in() then raise exception 'Please sign in'; end if;
  if vid is null or d is null or d > (now() at time zone 'America/Los_Angeles')::date or d < date '2024-01-01' then raise exception 'Pick a truck and a day'; end if;
  if not exists (select 1 from motive_records where kind='vehicles' and id=vid::text) then raise exception 'Unknown truck'; end if;
  select net.http_post(url:='https://bkymlwbzrfsqdgpiyeed.supabase.co/functions/v1/motive-sync?mode=clips&vid='||vid||'&from='||d||'&to='||d,
    body:='{}'::jsonb, headers:=jsonb_build_object('Content-Type','application/json','x-sync-token',(select value from sm_private_settings where name='MOTIVE_SYNC_TOKEN')),
    timeout_milliseconds:=120000) into rid;
  return jsonb_build_object('ok',true,'request',rid);
end $$;
revoke all on function public.crm_motive_fetch_clips(jsonb) from public, anon;
grant execute on function public.crm_motive_fetch_clips(jsonb) to authenticated;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='motive media read') then
    create policy "motive media read" on storage.objects for select to authenticated using (bucket_id = 'motive-media' and public.crm_motive_signed_in());
  end if;
end $$;
