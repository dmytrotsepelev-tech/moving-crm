-- Fleet & GPS screens that match Motive's own app: Trips, Drivers (duty status + HOS clocks), Safety overview,
-- Idle time, IFTA miles by state, Geofences, Fuel purchases, and History "which trucks were near this place".
-- Reads motive_records (filled by motive-sync mode=extra every 30 min). Read only. Same sign-in check as crm_motive.
create or replace function public.crm_motive2(action text, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  me public.crm_users; tz text := 'America/Los_Angeles';
  today date := (now() at time zone 'America/Los_Angeles')::date;
  d1 date; d2 date; t1 timestamptz; t2 timestamptz; res jsonb;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
   where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
     and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
  if not found then raise exception 'Please sign in'; end if;
  d2 := coalesce(nullif(p->>'to','')::date, today);
  d1 := greatest(coalesce(nullif(p->>'from','')::date, d2-6), d2-92);
  t1 := d1::timestamp at time zone tz; t2 := (d2+1)::timestamp at time zone tz;

  if action='trips' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'start',r.data->>'start_time','end',r.data->>'end_time',
        'origin',r.data->>'origin','destination',r.data->>'destination','miles',nullif(regexp_replace(coalesce(r.data->>'distance',''),'[^0-9.]','','g'),'')::numeric,
        'dur',(r.data->>'duration')::numeric,'status',r.data->>'status','type',r.data->>'type','notes',r.data->>'notes',
        'vehicle_id',r.vehicle_id,'number',coalesce(v.number,r.data->'vehicle'->>'number'),'driver',r.driver_name,
        'olat',r.data->'origin_lat','olon',r.data->'origin_lon','dlat',r.data->'destination_lat','dlon',r.data->'destination_lon') order by r.at desc)
      from motive_records r left join motive_vehicles v on v.id=r.vehicle_id
      where r.kind='driving_periods' and r.at>=t1 and r.at<t2
        and (nullif(p->>'vehicle_id','') is null or r.vehicle_id=(p->>'vehicle_id')::bigint)), '[]'::jsonb);

  elsif action='trip_track' then
    return coalesce((select jsonb_agg(jsonb_build_array(extract(epoch from located_at)::bigint, lat, lon, speed) order by located_at)
      from motive_locations where vehicle_id=(p->>'vehicle_id')::bigint
       and located_at between (p->>'start')::timestamptz - interval '1 minute' and (p->>'end')::timestamptz + interval '1 minute'), '[]'::jsonb);

  elsif action='drivers' then
    with u as (select r.id, r.driver_name, r.data from motive_records r where r.kind='users' and coalesce(r.data->>'role','driver')='driver' and coalesce(r.data->>'status','active')='active'),
    a as (select r.id, r.data from motive_records r where r.kind='available_time')
    select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',u.driver_name,'company_id',u.data->>'driver_company_id',
        'duty',coalesce(a.data->>'duty_status',u.data->>'duty_status'),'eld_mode',u.data->>'eld_mode','cycle_rule',u.data->>'cycle',
        'clocks',a.data->'available_time','recap',a.data->'recap',
        'vehicle',(select v.number from motive_vehicles v where v.driver_name=u.driver_name order by v.last_located_at desc nulls last limit 1),
        'last_trip',(select jsonb_build_object('at',t.data->>'end_time','where',t.data->>'destination','number',t.data->'vehicle'->>'number')
                     from motive_records t where t.kind='driving_periods' and t.driver_name=u.driver_name order by t.at desc limit 1))
      order by u.driver_name), '[]'::jsonb) into res
    from u left join a on a.id=u.id;
    return res;

  elsif action='safety' then
    d1 := greatest(coalesce(nullif(p->>'from','')::date, d2-27), d2-92); t1 := d1::timestamp at time zone tz;
    return jsonb_build_object('from',d1,'to',d2,
      'miles',(select round(coalesce(sum(nullif(regexp_replace(coalesce(data->>'distance',''),'[^0-9.]','','g'),'')::numeric),0),1) from motive_records where kind='driving_periods' and at>=t1 and at<t2),
      'drivers',(select count(distinct driver_name) from motive_records where kind='driving_periods' and at>=t1 and at<t2 and driver_name is not null),
      'events',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'at',r.data->>'start_time','type',r.data->>'type','where',r.data->>'location',
          'number',r.data->'vehicle'->>'number','driver',r.driver_name,'intensity',r.data->>'intensity','start_speed',r.data->'start_speed','end_speed',r.data->'end_speed',
          'lat',r.data->'lat','lon',r.data->'lon','status',coalesce(r.data->>'coaching_status',r.data->>'status')) order by r.at desc)
        from motive_records r where r.kind='driver_performance_events' and r.at>=t1 and r.at<t2),'[]'::jsonb),
      'speeding',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'at',coalesce(w.payload->>'start_time',w.received_at::text),'number',coalesce(v.number,w.payload->'vehicle'->>'number'),
          'max',w.payload->'max_vehicle_speed','limit',w.payload->'min_posted_speed_limit_in_kph','where',w.payload->>'location') order by w.id desc)
        from motive_webhook_events w left join motive_vehicles v on v.id=w.vehicle_id
        where w.sig_ok and w.action like 'speeding_event%' and w.received_at>=t1 and w.received_at<t2),'[]'::jsonb),
      'weekly',coalesce((select jsonb_agg(jsonb_build_object('wk',wk,'n',n) order by wk) from (
          select date_trunc('week', (at at time zone tz))::date wk, count(*) n from motive_records
          where kind='driver_performance_events' and at >= ((d2-83)::timestamp at time zone tz) group by 1) x),'[]'::jsonb));

  elsif action='idle' then
    return jsonb_build_object(
      'by_truck',coalesce((select jsonb_agg(x order by x->>'number') from (
          select jsonb_build_object('vehicle_id',r.vehicle_id,'number',max(r.data->'vehicle'->>'number'),'events',count(*),
            'idle_sec',sum(extract(epoch from ((r.data->>'end_time')::timestamptz-(r.data->>'start_time')::timestamptz))),
            'drive_sec',(select sum((t.data->>'duration')::numeric) from motive_records t where t.kind='driving_periods' and t.vehicle_id=r.vehicle_id and t.at>=t1 and t.at<t2),
            'miles',(select sum(nullif(regexp_replace(coalesce(t.data->>'distance',''),'[^0-9.]','','g'),'')::numeric) from motive_records t where t.kind='driving_periods' and t.vehicle_id=r.vehicle_id and t.at>=t1 and t.at<t2)) x
          from motive_records r where r.kind='idle_events' and r.at>=t1 and r.at<t2 group by r.vehicle_id) q),'[]'::jsonb),
      'events',coalesce((select jsonb_agg(jsonb_build_object('at',r.data->>'start_time','end',r.data->>'end_time','number',r.data->'vehicle'->>'number','driver',r.driver_name,
          'where',r.data->>'location','end_type',r.data->>'end_type') order by r.at desc)
        from (select * from motive_records where kind='idle_events' and at>=t1 and at<t2 order by at desc limit 300) r),'[]'::jsonb));

  elsif action='ifta' then
    return coalesce((select jsonb_agg(x order by x->>'number', x->>'state') from (
        select jsonb_build_object('number',max(r.data->'vehicle'->>'number'),'state',r.data->>'jurisdiction','trips',count(*),
          'miles',round(sum((r.data->>'distance')::numeric),1)) x
        from motive_records r where r.kind='ifta_trips' and (r.data->>'date')::date between d1 and d2
        group by r.vehicle_id, r.data->>'jurisdiction') q), '[]'::jsonb);

  elsif action='fuel' then
    return coalesce((select jsonb_agg(jsonb_build_object('at',r.at,'number',r.data->'vehicle'->>'number','driver',r.driver_name,
        'gallons',coalesce(r.data->'fuel_quantity',r.data->'quantity'),'amount',coalesce(r.data->'total_cost',r.data->'amount'),
        'vendor',coalesce(r.data->>'vendor',r.data->>'merchant_name'),'where',coalesce(r.data->>'location',r.data->>'city')) order by r.at desc)
      from motive_records r where r.kind='fuel_purchases' and r.at>=t1 and r.at<t2), '[]'::jsonb);

  elsif action='geofences' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'name',trim(r.data->>'name'),'category',r.data->>'category','address',r.data->>'address',
        'status',r.data->>'status','points',r.data->'location_points','lat',r.data->'lat','lon',r.data->'lon','radius',r.data->'radius') order by r.data->>'name')
      from motive_records r where r.kind='geofences'), '[]'::jsonb);

  elsif action='near' then
    /* Motive's History tab: which trucks were within N miles of a point between two times */
    t1 := coalesce(nullif(p->>'from_ts','')::timestamptz, now()-interval '1 day'); t2 := coalesce(nullif(p->>'to_ts','')::timestamptz, now());
    if t2 - t1 > interval '7 days' then t1 := t2 - interval '7 days'; end if;
    return coalesce((select jsonb_agg(jsonb_build_object('vehicle_id',q.vehicle_id,'number',v.number,'first',q.f,'last',q.lt,'points',q.n,'closest_mi',round(q.mi::numeric,2),'driver',q.drv) order by q.f)
      from (select l.vehicle_id, min(l.located_at) f, max(l.located_at) lt, count(*) n, string_agg(distinct l.driver_name, ', ') drv,
              min(3958.8*2*asin(sqrt(power(sin(radians(l.lat-(p->>'lat')::float8)/2),2)+cos(radians((p->>'lat')::float8))*cos(radians(l.lat))*power(sin(radians(l.lon-(p->>'lon')::float8)/2),2)))) mi
            from motive_locations l
            where l.located_at between t1 and t2
              and l.lat between (p->>'lat')::float8 - coalesce(nullif(p->>'mi','')::float8,0.5)/69.0 and (p->>'lat')::float8 + coalesce(nullif(p->>'mi','')::float8,0.5)/69.0
              and 3958.8*2*asin(sqrt(power(sin(radians(l.lat-(p->>'lat')::float8)/2),2)+cos(radians((p->>'lat')::float8))*cos(radians(l.lat))*power(sin(radians(l.lon-(p->>'lon')::float8)/2),2))) <= coalesce(nullif(p->>'mi','')::float8,0.5)
            group by l.vehicle_id) q left join motive_vehicles v on v.id=q.vehicle_id), '[]'::jsonb);

  elsif action='live' then
    /* Live cards: since when each truck has been standing (last trip end or last moving GPS point) and when its current drive started */
    return coalesce((select jsonb_agg(jsonb_build_object('vehicle_id',v.id,
        'stop_since', greatest((select max((r.data->>'end_time')::timestamptz) from motive_records r where r.kind='driving_periods' and r.vehicle_id=v.id),
                               (select max(l.located_at) from motive_locations l where l.vehicle_id=v.id and l.speed>3)),
        'move_start', (select max(l.located_at) from motive_locations l where l.vehicle_id=v.id and coalesce(l.speed,0)<=3 and l.located_at < v.last_located_at)))
      from motive_vehicles v), '[]'::jsonb);

  elsif action='status' then
    return jsonb_build_object('last_extra',(select max(at) from motive_sync_log where mode like '%extra%' and ok),
      'counts',(select jsonb_object_agg(kind,n) from (select kind,count(*) n from motive_records group by kind) c));
  else
    raise exception 'Unknown action';
  end if;
end $$;
revoke all on function public.crm_motive2(text,jsonb) from public, anon;
grant execute on function public.crm_motive2(text,jsonb) to authenticated;
