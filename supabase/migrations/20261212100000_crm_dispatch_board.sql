-- CRM's own editable Dispatch board (Smart Moving layout): one row per day with slots
-- (crews), their trucks and people by role (Driver / Crew Foreman / Crew Member = helpers),
-- and where each job sits. Resources (trucks, crew) start from the Smart Moving copy.
-- Crew texts made on Publish go to crm_dispatch_outbox with status 'held': nothing is sent.
create table if not exists public.crm_dispatch_days (
  day date primary key,
  slots jsonb not null default '[]'::jsonb,   -- [{id,n,no,tr[],dr[],fm[],mb[]}]
  jobs  jsonb not null default '{}'::jsonb,   -- {jobKey:{slot,st,opp,arr,cn}}
  off   jsonb not null default '{}'::jsonb,   -- {resourceId:true} out of service / unavailable this day
  notes jsonb not null default '[]'::jsonb,   -- [{t,by,at}]
  seeded_from text,
  published_at timestamptz, published_by text,
  updated_at timestamptz not null default now(), updated_by text
);
create table if not exists public.crm_dispatch_resources (
  id text primary key,
  kind text not null check (kind in ('truck','crew')),
  name text not null,
  crew_type text,                 -- Driver | Foreman | Member
  attrs jsonb not null default '{}'::jsonb,  -- trucks: cap,len,att[],cdl,trip ; crew: tags[], pay
  temp boolean not null default false,
  end_date date,
  active boolean not null default true,
  sm_id text,
  created_at timestamptz not null default now()
);
create table if not exists public.crm_dispatch_meta (
  key text primary key, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now()
);
create table if not exists public.crm_dispatch_outbox (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  day date not null,
  person_id text, person_name text,
  template text not null,
  body text not null,
  status text not null default 'held',
  reason text,
  created_by text
);
alter table public.crm_dispatch_days enable row level security;
alter table public.crm_dispatch_resources enable row level security;
alter table public.crm_dispatch_meta enable row level security;
alter table public.crm_dispatch_outbox enable row level security;

-- seed resources from the Smart Moving copy (active crew, all trucks)
insert into crm_dispatch_resources(id,kind,name,crew_type,attrs,sm_id)
select k,'crew',btrim(v->>'n'),coalesce(nullif(v->>'ty',''),'Member'),'{}'::jsonb,k
from sm_reference r, jsonb_each(r.data->'people') e(k,v)
where r.kind='smd_static' and r.key='all' and coalesce((v->>'term')::boolean,false)=false
on conflict (id) do nothing;
insert into crm_dispatch_resources(id,kind,name,attrs,sm_id)
select k,'truck',btrim(v->>'n'),jsonb_build_object('cap',v->'cap','len',v->'len','att',coalesce(v->'att','[]'::jsonb)),k
from sm_reference r, jsonb_each(r.data->'trucks') e(k,v)
where r.kind='smd_static' and r.key='all'
on conflict (id) do nothing;

-- who is calling: returns name and role, or raises
create or replace function public.crm_dispatch_who(need_write boolean)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; r record;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select u.name, u.role into r from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
      and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google') limit 1;
  if r is null then raise exception 'This account is not on the CRM user list.'; end if;
  if need_write and r.role not in ('admin','dispatch') then raise exception 'Only admins and dispatchers can change the Dispatch board.'; end if;
  return jsonb_build_object('name',r.name,'role',r.role);
end $$;
revoke all on function public.crm_dispatch_who(boolean) from public;

create or replace function public.crm_dispatch_get(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare d1 date := coalesce(nullif(p->>'from','')::date, nullif(p->>'day','')::date, (now() at time zone 'America/Los_Angeles')::date);
        d2 date := coalesce(nullif(p->>'to','')::date, d1);
begin
  perform crm_dispatch_who(false);
  return jsonb_build_object(
    'days', (select coalesce(jsonb_object_agg(day::text, to_jsonb(d) - 'day'), '{}'::jsonb) from crm_dispatch_days d where day between d1 and d2),
    'resources', (select coalesce(jsonb_agg(to_jsonb(r) order by r.kind, r.name), '[]'::jsonb) from crm_dispatch_resources r),
    'meta', (select coalesce(jsonb_object_agg(key, data), '{}'::jsonb) from crm_dispatch_meta),
    'outbox', (select coalesce(jsonb_agg(to_jsonb(o) order by o.id), '[]'::jsonb) from crm_dispatch_outbox o where day between d1 and d2));
end $$;
revoke all on function public.crm_dispatch_get(jsonb) from public;
grant execute on function public.crm_dispatch_get(jsonb) to authenticated;

-- save one day; also keeps each CRM job's crew, trucks, slot and start time in step
create or replace function public.crm_dispatch_save(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare w jsonb := crm_dispatch_who(true); dday date := (p->>'day')::date; j record; sl jsonb; nm text; tr text; cr text;
begin
  if dday is null then raise exception 'day is required'; end if;
  if length(p::text) > 1000000 then raise exception 'too large'; end if;
  insert into crm_dispatch_days(day,slots,jobs,off,notes,seeded_from,updated_at,updated_by)
  values (dday, coalesce(p->'slots','[]'), coalesce(p->'jobs','{}'), coalesce(p->'off','{}'), coalesce(p->'notes','[]'), p->>'seeded_from', now(), w->>'name')
  on conflict (day) do update set slots=excluded.slots, jobs=excluded.jobs, off=excluded.off, notes=excluded.notes,
    seeded_from=coalesce(excluded.seeded_from, crm_dispatch_days.seeded_from), updated_at=now(), updated_by=excluded.updated_by;
  for j in select key, value from jsonb_each(coalesce(p->'jobs','{}')) where nullif(value->>'opp','') is not null loop
    sl := (select s from jsonb_array_elements(coalesce(p->'slots','[]')) s where s->>'id' = j.value->>'slot' limit 1);
    if sl is null then
      update crm_opportunities set extra = (coalesce(extra,'{}'::jsonb) - 'start_hr') || jsonb_build_object('team','')
       where id::text = j.value->>'opp' and coalesce(extra->>'team','') <> '';
    else
      nm := sl->>'n';
      select string_agg(r.name, ', ' order by r.name) into tr from crm_dispatch_resources r where r.id in (select jsonb_array_elements_text(coalesce(sl->'tr','[]')));
      select string_agg(r.name, ', ' order by x.o) into cr from (
          select v, min(o) o from (select jsonb_array_elements_text(coalesce(sl->'dr','[]')) v, 1 o union all
                                   select jsonb_array_elements_text(coalesce(sl->'fm','[]')), 2 union all
                                   select jsonb_array_elements_text(coalesce(sl->'mb','[]')), 3) q group by v) x
        join crm_dispatch_resources r on r.id = x.v;
      update crm_opportunities set
        extra = coalesce(extra,'{}'::jsonb) || jsonb_build_object('team', nm, 'start_hr', coalesce(j.value->>'st','8')),
        truck_names = nullif(tr,''), crew_names = nullif(cr,'')
       where id::text = j.value->>'opp';
    end if;
  end loop;
  return jsonb_build_object('ok',true,'by',w->>'name');
end $$;
revoke all on function public.crm_dispatch_save(jsonb) from public;
grant execute on function public.crm_dispatch_save(jsonb) to authenticated;

-- Publish: marks the day published and stores each crew text as 'held' (sending is off).
create or replace function public.crm_dispatch_publish(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare w jsonb := crm_dispatch_who(true); dday date := (p->>'day')::date; m jsonb; n int := 0;
begin
  if dday is null then raise exception 'day is required'; end if;
  insert into crm_dispatch_days(day) values (dday) on conflict (day) do nothing;
  update crm_dispatch_days set published_at = case when coalesce((p->>'unpublish')::boolean,false) then null else now() end,
    published_by = case when coalesce((p->>'unpublish')::boolean,false) then null else w->>'name' end where day = dday;
  for m in select * from jsonb_array_elements(coalesce(p->'msgs','[]')) loop
    if coalesce(m->>'template','') not in ('crew_job_notification','crew_cancellation_notice') then continue; end if;
    insert into crm_dispatch_outbox(day,person_id,person_name,template,body,status,reason,created_by)
    values (dday, m->>'person_id', left(m->>'person_name',120), m->>'template', left(m->>'body',2000), 'held',
            'Sending is switched off while Smart Moving is still running', w->>'name');
    n := n + 1;
  end loop;
  return jsonb_build_object('ok',true,'held',n);
end $$;
revoke all on function public.crm_dispatch_publish(jsonb) from public;
grant execute on function public.crm_dispatch_publish(jsonb) to authenticated;

-- add or change a truck / crew member (rental truck, temp crew, out of service for good)
create or replace function public.crm_dispatch_resource_save(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare w jsonb := crm_dispatch_who(true); rid text := coalesce(nullif(p->>'id',''), 'crm-'||gen_random_uuid()::text);
begin
  if coalesce(p->>'kind','') not in ('truck','crew') then raise exception 'kind must be truck or crew'; end if;
  if nullif(btrim(p->>'name'),'') is null then raise exception 'Name is required'; end if;
  insert into crm_dispatch_resources(id,kind,name,crew_type,attrs,temp,end_date,active)
  values (rid, p->>'kind', btrim(p->>'name'), nullif(p->>'crew_type',''), coalesce(p->'attrs','{}'), coalesce((p->>'temp')::boolean,false),
          nullif(p->>'end_date','')::date, coalesce((p->>'active')::boolean,true))
  on conflict (id) do update set name=excluded.name, crew_type=coalesce(excluded.crew_type,crm_dispatch_resources.crew_type),
    attrs=crm_dispatch_resources.attrs || excluded.attrs, end_date=excluded.end_date, active=excluded.active;
  return jsonb_build_object('ok',true,'id',rid);
end $$;
revoke all on function public.crm_dispatch_resource_save(jsonb) from public;
grant execute on function public.crm_dispatch_resource_save(jsonb) to authenticated;

-- slot templates and which template each weekday uses
create or replace function public.crm_dispatch_meta_save(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare w jsonb := crm_dispatch_who(true);
begin
  if coalesce(p->>'key','') not in ('templates','weekdays','schedule','strategy') then raise exception 'unknown key'; end if;
  insert into crm_dispatch_meta(key,data,updated_at) values (p->>'key', coalesce(p->'data','{}'), now())
  on conflict (key) do update set data=excluded.data, updated_at=now();
  return jsonb_build_object('ok',true);
end $$;
revoke all on function public.crm_dispatch_meta_save(jsonb) from public;
grant execute on function public.crm_dispatch_meta_save(jsonb) to authenticated;
