/* Fleet maintenance, the rest of Motive's module (Dec 26, 2026): work orders and a parts shelf.
   A work order can start from a fault code, an inspection problem or a due service. Closing it writes the service history line,
   marks the inspection problem fixed, takes used parts off the shelf and puts the truck back in service. */
create table if not exists public.crm_fleet_work(
  id uuid primary key default gen_random_uuid(), num bigint generated always as identity (start with 1001), vehicle_id bigint not null, title text not null,
  status text not null default 'open' check (status in ('open','in_progress','done','cancelled')), priority text not null default 'normal' check (priority in ('low','normal','urgent')),
  shop text, due_on date, note text, items jsonb not null default '[]', files jsonb not null default '[]', src text, src_id text, services jsonb not null default '[]',
  odometer numeric, tax numeric, service_id uuid, created_by text, created_at timestamptz not null default now(), updated_by text, updated_at timestamptz, done_at timestamptz, done_by text);
create table if not exists public.crm_fleet_part(
  id uuid primary key default gen_random_uuid(), name text not null, number text, qty numeric not null default 0, min_qty numeric, cost numeric, vendor text, place text, note text,
  created_by text, created_at timestamptz not null default now(), updated_by text, updated_at timestamptz, removed_at timestamptz);
alter table public.crm_fleet_work enable row level security;
alter table public.crm_fleet_part enable row level security;
revoke all on public.crm_fleet_work, public.crm_fleet_part from anon, authenticated;

create or replace function public.crm_fleet_work_api(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare a text := coalesce(p->>'action',''); me crm_users; adm boolean; vid bigint := nullif(p->>'vehicle_id','')::bigint; rid uuid := nullif(p->>'id','')::uuid; w crm_fleet_work; x jsonb; its jsonb; lab numeric; prt numeric; oth numeric; tn text; sid uuid;
begin
  if not crm_motive_signed_in() then raise exception 'Please sign in'; end if;
  select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email) where au.id=((nullif(current_setting('request.jwt.claims',true),'')::jsonb)->>'sub')::uuid and u.active limit 1;
  me.name := coalesce(nullif(me.name,''),me.email); adm := me.role='admin';

  if a='list' then
    return jsonb_build_object('admin',adm,'work',coalesce((select jsonb_agg(to_jsonb(q) order by q.num desc) from (select * from crm_fleet_work order by num desc limit 500) q),'[]'::jsonb),
      'parts',coalesce((select jsonb_agg(to_jsonb(q) order by lower(q.name)) from crm_fleet_part q where q.removed_at is null),'[]'::jsonb));

  elsif a='save' then
    if vid is null then raise exception 'Pick the truck.'; end if;
    if not exists (select 1 from motive_vehicles where id=vid) then raise exception 'Unknown truck'; end if;
    if nullif(trim(p->>'title'),'') is null then raise exception 'Say what needs to be done.'; end if;
    its := case when jsonb_typeof(p->'items')='array' then p->'items' else '[]'::jsonb end;
    if jsonb_array_length(its)>100 then raise exception 'Too many lines.'; end if;
    if exists (select 1 from jsonb_array_elements(its) z where coalesce(z->>'kind','') not in ('labor','part','other') or coalesce((nullif(z->>'qty',''))::numeric,1) not between 0 and 10000 or coalesce((nullif(z->>'price',''))::numeric,0) not between 0 and 100000) then raise exception 'Check the quantities and prices.'; end if;
    if coalesce(p->>'status','open') not in ('open','in_progress') then raise exception 'Use Finish or Cancel for that.'; end if;
    if rid is null then
      insert into crm_fleet_work(vehicle_id,title,status,priority,shop,due_on,note,items,files,src,src_id,services,odometer,tax,created_by)
      values (vid,left(trim(p->>'title'),200),coalesce(p->>'status','open'),coalesce(nullif(p->>'priority',''),'normal'),left(p->>'shop',120),nullif(p->>'due_on','')::date,left(p->>'note',2000),its,
        case when jsonb_typeof(p->'files')='array' then p->'files' else '[]'::jsonb end,left(p->>'src',20),left(p->>'src_id',80),case when jsonb_typeof(p->'services')='array' then p->'services' else '[]'::jsonb end,nullif(p->>'odometer','')::numeric,nullif(p->>'tax','')::numeric,me.name) returning id into rid;
    else
      update crm_fleet_work set vehicle_id=vid, title=left(trim(p->>'title'),200), status=coalesce(p->>'status',status), priority=coalesce(nullif(p->>'priority',''),priority), shop=left(p->>'shop',120), due_on=nullif(p->>'due_on','')::date,
        note=left(p->>'note',2000), items=its, files=case when jsonb_typeof(p->'files')='array' then p->'files' else files end, odometer=nullif(p->>'odometer','')::numeric, tax=nullif(p->>'tax','')::numeric, updated_by=me.name, updated_at=now()
        where id=rid and status in ('open','in_progress') returning id into rid;
      if rid is null then raise exception 'This work order is already closed.'; end if;
    end if;
    if coalesce((p->>'in_shop')::boolean,false) then
      insert into crm_fleet_avail(vehicle_id,status,note,updated_by,updated_at) values (vid,'in_shop',left(trim(p->>'title'),300),me.name,now()) on conflict (vehicle_id) do update set status='in_shop', note=excluded.note, updated_by=excluded.updated_by, updated_at=now();
    end if;
    return jsonb_build_object('ok',true,'id',rid);

  elsif a='finish' then
    /* the row lock and the status check make a second press do nothing */
    select * into w from crm_fleet_work where id=rid for update;
    if not found or w.status not in ('open','in_progress') then raise exception 'This work order is already closed.'; end if;
    select 'Truck '||number into tn from motive_vehicles where id=w.vehicle_id;
    select coalesce(sum(case when z->>'kind'='labor' then coalesce(nullif(z->>'qty','')::numeric,1)*coalesce(nullif(z->>'price','')::numeric,0) end),0), coalesce(sum(case when z->>'kind'='part' then coalesce(nullif(z->>'qty','')::numeric,1)*coalesce(nullif(z->>'price','')::numeric,0) end),0),
      coalesce(sum(case when z->>'kind'='other' then coalesce(nullif(z->>'qty','')::numeric,1)*coalesce(nullif(z->>'price','')::numeric,0) end),0) into lab,prt,oth from jsonb_array_elements(w.items) z;
    insert into crm_fleet_service(vehicle_id,truck,kind,done_on,odometer,engine_hours,cost,labor_cost,part_cost,tax,currency,work_order,note,services,files,vendor,created_by)
      values (w.vehicle_id,tn,w.title,coalesce(nullif(p->>'done_on','')::date,(now() at time zone 'America/Los_Angeles')::date),coalesce(nullif(p->>'odometer','')::numeric,w.odometer,(select round(odometer) from motive_vehicles where id=w.vehicle_id)),
        (select engine_hours from motive_vehicles where id=w.vehicle_id),lab+prt+oth+coalesce(w.tax,0),lab,prt,w.tax,'USD','WO-'||w.num,w.note,w.services,w.files,w.shop,me.name) returning id into sid;
    for x in select z from jsonb_array_elements(w.items) z where z->>'kind'='part' and nullif(z->>'part_id','') is not null loop
      update crm_fleet_part set qty=greatest(0,qty-coalesce(nullif(x->>'qty','')::numeric,1)), updated_by=me.name, updated_at=now() where id=(x->>'part_id')::uuid;
    end loop;
    if w.src='defect' and nullif(w.src_id,'') is not null then
      update crm_fleet_inspection set status='resolved', resolved_by=me.name, resolved_at=now(), resolve_note='WO-'||w.num||': '||w.title where id=w.src_id::uuid and status in ('open','unsafe');
      update crm_fleet_alert set done_at=now(), done_by=me.name, note='Fixed, WO-'||w.num where key='defect:'||w.src_id and done_at is null;
    end if;
    update crm_fleet_avail set status='in_service', note=null, updated_by=me.name, updated_at=now() where vehicle_id=w.vehicle_id and status='in_shop'
      and not exists (select 1 from crm_fleet_work o where o.vehicle_id=w.vehicle_id and o.id<>w.id and o.status='in_progress');
    update crm_fleet_work set status='done', done_at=now(), done_by=me.name, service_id=sid where id=w.id;
    return jsonb_build_object('ok',true,'service_id',sid);

  elsif a='cancel' then
    update crm_fleet_work set status='cancelled', done_at=now(), done_by=me.name where id=rid and status in ('open','in_progress'); return jsonb_build_object('ok',true);

  elsif a='part_save' then
    if nullif(trim(p->>'name'),'') is null then raise exception 'Name the part.'; end if;
    if coalesce(nullif(p->>'qty','')::numeric,0) not between 0 and 100000 then raise exception 'Check the quantity.'; end if;
    if rid is null then insert into crm_fleet_part(name,number,qty,min_qty,cost,vendor,place,note,created_by) values (left(trim(p->>'name'),120),left(p->>'number',80),coalesce(nullif(p->>'qty','')::numeric,0),nullif(p->>'min_qty','')::numeric,nullif(p->>'cost','')::numeric,left(p->>'vendor',120),left(p->>'place',120),left(p->>'note',600),me.name) returning id into rid;
    else update crm_fleet_part set name=left(trim(p->>'name'),120), number=left(p->>'number',80), qty=coalesce(nullif(p->>'qty','')::numeric,0), min_qty=nullif(p->>'min_qty','')::numeric, cost=nullif(p->>'cost','')::numeric, vendor=left(p->>'vendor',120), place=left(p->>'place',120), note=left(p->>'note',600), updated_by=me.name, updated_at=now() where id=rid and removed_at is null; end if;
    return jsonb_build_object('ok',true,'id',rid);
  elsif a='part_remove' then
    if not adm then raise exception 'Only an admin can do this.'; end if;
    update crm_fleet_part set removed_at=now(), updated_by=me.name where id=rid; return jsonb_build_object('ok',true);
  end if;
  raise exception 'Unknown action';
end $f$;
revoke all on function public.crm_fleet_work_api(jsonb) from public, anon, authenticated;
grant execute on function public.crm_fleet_work_api(jsonb) to authenticated;
