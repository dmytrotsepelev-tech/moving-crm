/* 1. The second, third ... job of an estimate on the calendar and the dispatch board, as in SmartMoving.
      They live in estimate.jobs; the calendar action only knows the first job. Read only.
   2. Trips: only the name is required, and a waiting job can be removed from the list. */
create or replace function public.crm_extra_jobs(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $f$
declare d1 date := coalesce(nullif(p->>'from','')::date,current_date); d2 date := coalesce(nullif(p->>'to','')::date,current_date+31);
begin
  perform crm_dispatch_who(false);
  return jsonb_build_object(
    'jobs',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',o.id,'xj',x.j->>'id','xn',x.n+1,'quote_number',o.quote_number,'customer_name',o.customer_name,'phone',o.phone,'status',o.status,
        'service_date',x.d,'end_date',nullif(x.j->>'end_date',''),'service_type',x.j->>'type','window',nullif(x.j->>'window',''),'trucks',nullif(x.j->>'trucks',''),'crew',nullif(x.j->>'men',''),'est_hours',nullif(x.j->>'hours',''),
        'confirmed',case when x.j->>'confirmed' in ('true','yes') then 'yes' end,'volume',o.volume,'weight',o.extra->>'weight','origin_city',o.origin_city,'dest_city',o.dest_city,'origin_address',o.origin_address,'dest_address',o.dest_address,'origin_zip',o.origin_zip,
        'move_type',o.move_type,'move_size',o.move_size,'signed_at',o.signed_at,'stage',o.extra->>'stage')) order by x.d,o.quote_number,x.n),'[]'::jsonb)
      from crm_opportunities o
      cross join lateral (select e.j, e.n, case when e.j->>'date' ~ '^\d{4}-\d\d-\d\d' then left(e.j->>'date',10)::date end d
        from jsonb_array_elements(case when jsonb_typeof(o.estimate->'jobs')='array' then o.estimate->'jobs' else '[]'::jsonb end) with ordinality e(j,n)) x
      where o.status in ('opportunity','booked','completed','closed') and x.d between d1 and d2),
    'ends',(select coalesce(jsonb_object_agg(o.id,o.extra->>'end_date'),'{}'::jsonb) from crm_opportunities o
      where o.service_date between d1 and d2 and nullif(o.extra->>'end_date','') is not null and o.status in ('opportunity','booked','completed','closed')));
end $f$;
revoke all on function public.crm_extra_jobs(jsonb) from public, anon;
grant execute on function public.crm_extra_jobs(jsonb) to authenticated, service_role;

create or replace function public.crm_trips(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare a text := coalesce(p->>'a','list'); w jsonb := crm_dispatch_who(a <> 'list'); me text := w->>'name'; tid uuid := nullif(p->>'id','')::uuid; oid uuid := nullif(p->>'opp','')::uuid; k text;
begin
  if a = 'save' then
    if coalesce(trim(p->>'name'),'') = '' then raise exception 'Give the trip a name'; end if;
    if nullif(p->>'return_date','')::date < nullif(p->>'departure_date','')::date then raise exception 'The return date is before the departure date'; end if;
    if tid is null then
      insert into crm_trips(name) values (left(trim(p->>'name'),120)) returning id into tid;
    end if;
    update crm_trips set name=left(trim(p->>'name'),120), branch=left(coalesce(nullif(p->>'branch',''),'San Diego'),80), route=left(coalesce(p->>'route',''),200),
      capacity=nullif(p->>'capacity','')::numeric, departure_date=nullif(p->>'departure_date','')::date, departure_hr=nullif(p->>'departure_hr','')::numeric,
      return_date=nullif(p->>'return_date','')::date, return_hr=nullif(p->>'return_hr','')::numeric, notes=left(coalesce(p->>'notes',''),4000),
      trucks=case when jsonb_typeof(p->'trucks')='array' then p->'trucks' else trucks end, drivers=case when jsonb_typeof(p->'drivers')='array' then p->'drivers' else drivers end,
      mileage_out=nullif(p->>'mileage_out','')::numeric, mileage_in=nullif(p->>'mileage_in','')::numeric, updated_at=now(), updated_by=me
     where id=tid and not deleted;
    if not found then raise exception 'That trip was not found'; end if;
  elsif a = 'active' then
    update crm_trips set active=coalesce((p->>'on')::boolean,true), updated_at=now(), updated_by=me where id=tid and not deleted;
  elsif a = 'delete' then
    delete from crm_trip_jobs where trip_id=tid;
    update crm_trips set deleted=true, updated_at=now(), updated_by=me where id=tid;
  elsif a = 'assign' then
    if not exists (select 1 from crm_trips where id=tid and not deleted) then raise exception 'That trip was not found'; end if;
    insert into crm_trip_jobs(opp_id,trip_id,sort,added_by) values (oid,tid,(select coalesce(max(sort),0)+1 from crm_trip_jobs where trip_id=tid),me)
      on conflict (opp_id) do update set trip_id=excluded.trip_id, sort=excluded.sort, added_at=now(), added_by=excluded.added_by;
    update crm_opportunities set extra=extra-'trip_hide' where id=oid and extra ? 'trip_hide';
  elsif a = 'hide' then
    if exists (select 1 from crm_trip_jobs where opp_id=oid) then raise exception 'Take the job off its trip first'; end if;
    update crm_opportunities set extra=coalesce(extra,'{}'::jsonb)||'{"trip_hide":true}'::jsonb where id=oid;
  elsif a = 'unassign' then
    delete from crm_trip_jobs where opp_id=oid;
  elsif a = 'order' then
    update crm_trip_jobs j set sort=x.o from (select v::uuid id, o from jsonb_array_elements_text(p->'opps') with ordinality t(v,o)) x where j.opp_id=x.id and j.trip_id=tid;
  elsif a = 'confirm' then
    k := case p->>'k' when 'pu' then 'pu_conf' when 'de' then 'de_conf' end;
    if k is null then raise exception 'Unknown date'; end if;
    update crm_opportunities set extra = coalesce(extra,'{}'::jsonb) || jsonb_build_object('spread',
        case when nullif(p->>'date','') is null then coalesce(extra->'spread','{}'::jsonb) - k else coalesce(extra->'spread','{}'::jsonb) || jsonb_build_object(k,((p->>'date')::date)::text) end)
      where id=oid;
  elsif a <> 'list' then raise exception 'Unknown action';
  end if;
  return jsonb_build_object('id',tid,'hide',true,'trips',(select coalesce(jsonb_agg(to_jsonb(t) - 'deleted' - 'sm_id' order by t.departure_date desc nulls last, t.created_at desc),'[]'::jsonb) from crm_trips t where not t.deleted),
    'jobs',(select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'quote',o.quote_number,'customer',o.customer_name,'status',o.status,'volume',o.volume,'date',o.service_date,'move_type',o.move_type,
        'balance',coalesce(o.actual_total,o.est_total,0)-coalesce(o.payments_total,0),'total',coalesce(o.actual_total,o.est_total),'from',concat_ws(', ',nullif(o.origin_city,''),nullif(o.extra#>>'{stops,origin,state}','')),'to',concat_ws(', ',nullif(o.dest_city,''),nullif(o.extra#>>'{stops,dest,state}','')),
        'spread',coalesce(o.extra->'spread','{}'::jsonb),'trip',j.trip_id,'sort',j.sort) order by o.service_date, o.quote_number),'[]'::jsonb)
      from crm_opportunities o left join crm_trip_jobs j on j.opp_id=o.id
      where j.opp_id is not null or (o.status='booked' and coalesce(o.extra->>'trip_hide','')<>'true' and (o.move_type ~* 'inter|intra|long' or coalesce((o.extra#>>'{spread,on}')::boolean,false)))),
    'res',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'kind',r.kind,'name',r.name,'type',r.crew_type,'cap',r.attrs->'cap','trip',r.attrs->'trip','phone',r.attrs->>'phone') order by r.name),'[]'::jsonb) from crm_dispatch_resources r where r.active));
end $f$;
revoke all on function public.crm_trips(jsonb) from public, anon;
grant execute on function public.crm_trips(jsonb) to authenticated, service_role;

