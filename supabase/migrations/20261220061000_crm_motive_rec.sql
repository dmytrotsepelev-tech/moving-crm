-- Raw Motive records for the Motive-style screens (Safety events, Fuel, IFTA, Devices, Documents, Dispatch...).
-- Dashcam pictures/videos: Motive's list API leaves them out; its webhook sends them (links good for 7 days), so they are taken from there.
-- Read only, same sign-in check as crm_motive. Driver profiles (kind users/available_time) are not served here.
create or replace function public.crm_motive_rec(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  ok_kinds text[] := array['driving_periods','idle_events','fuel_purchases','driver_performance_events','speeding_events','vehicles','eld_devices',
    'dispatches','documents','form_entries','inspection_reports','ifta_trips','geofences','vutil_day','scorecard_4w','scorecard_wk'];
  ks text[]; t1 timestamptz; t2 timestamptz; tz text := 'America/Los_Angeles';
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  if not exists (select 1 from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) then raise exception 'Please sign in'; end if;
  ks := array(select k from jsonb_array_elements_text(coalesce(p->'kinds','[]'::jsonb)) k where k = any(ok_kinds));
  t1 := case when nullif(p->>'from','') is null then null else (p->>'from')::date::timestamp at time zone tz end;
  t2 := case when nullif(p->>'to','') is null then null else ((p->>'to')::date+1)::timestamp at time zone tz end;
  return coalesce((select jsonb_object_agg(k, coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'at',r.at,'vehicle_id',r.vehicle_id,'driver',r.driver_name,'d',case when k='driver_performance_events' then r.data || coalesce((select jsonb_build_object('camera_media',w.payload->'camera_media') from motive_webhook_events w
        where w.payload->>'id'=r.id and w.payload->'camera_media' ? 'downloadable_images' order by w.received_at desc limit 1),'{}'::jsonb) else r.data end) order by r.at desc nulls last)
      from (select * from motive_records r where r.kind=k
              and (t1 is null or r.kind in ('vehicles','eld_devices','geofences','documents','dispatches','scorecard_4w') or r.at >= t1)
              and (t2 is null or r.kind in ('vehicles','eld_devices','geofences','documents','dispatches','scorecard_4w') or r.at < t2)
            order by r.at desc nulls last limit 2000) r), '[]'::jsonb)) from unnest(ks) k), '{}'::jsonb);
end $$;
revoke all on function public.crm_motive_rec(jsonb) from public, anon;
grant execute on function public.crm_motive_rec(jsonb) to authenticated;
