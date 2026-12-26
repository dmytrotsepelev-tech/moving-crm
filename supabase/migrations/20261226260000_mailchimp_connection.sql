-- Mailchimp connection (Dec 26, 2026). The CRM keeps a daily copy of the Mailchimp list, its automatic series and its emails,
-- and can add people or change their SM_ tags. Adding and tagging are OFF until an admin switches them on.
-- Mailchimp is reached by Edge Function mc-sync (through Make, which holds the Mailchimp sign-in).
create table if not exists public.crm_mc_archived(email text primary key, last_changed timestamptz, synced_at timestamptz not null default now());
create table if not exists public.crm_mc_push(email text primary key, tag text not null, opp_id uuid, at timestamptz not null default now(), sent boolean not null default false);
create table if not exists public.crm_mc_log(id bigint generated always as identity primary key, at timestamptz not null default now(), by_name text, kind text not null, n int not null default 0, detail text);
create table if not exists public.crm_mc_state(id int primary key default 1 check (id=1), add_on boolean not null default false, push_on boolean not null default false, push_since timestamptz,
  stats jsonb, journeys jsonb, emails jsonb, copied_at timestamptz, full_at timestamptz, archived_at timestamptz, error text);
insert into public.crm_mc_state(id) values (1) on conflict do nothing;
alter table public.crm_mc_archived enable row level security;
alter table public.crm_mc_push enable row level security;
alter table public.crm_mc_log enable row level security;
alter table public.crm_mc_state enable row level security;
revoke all on public.crm_mc_archived, public.crm_mc_push, public.crm_mc_log, public.crm_mc_state from anon, authenticated;

-- One word per job status, the same tags Smart Moving puts on a contact
create or replace function public.crm_mc_tag(s text) returns text language sql immutable set search_path to 'public' as $$
  select case s when 'lead' then 'SM_LEAD' when 'opportunity' then 'SM_OPPORTUNITY' when 'booked' then 'SM_BOOKED' when 'completed' then 'SM_COMPLETED' when 'closed' then 'SM_COMPLETED'
    when 'cancelled' then 'SM_CANCELLED' when 'lost' then 'SM_LOST' when 'bad_lead' then 'SM_BADLEAD' end $$;

-- What the CRM page shows, and the two switches
create or replace function public.crm_mailchimp_api(action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare me crm_users := crm_me(); k text := p->>'key'; v boolean := coalesce((p->>'on')::boolean,false);
begin
  if me.role is distinct from 'admin' then raise exception 'Only an admin can open the Mailchimp page'; end if;
  if action='switch' then
    if k='add' then update crm_mc_state set add_on=v where id=1;
    elsif k='push' then
      if v and not (select push_on from crm_mc_state where id=1) then
        -- start from today: everyone already in the CRM is marked as done, so only later changes are sent
        insert into crm_mc_push(email,tag,opp_id) select distinct on (em) em, crm_mc_tag(status), id from (select lower(trim(email)) em, status, id, created_at from crm_opportunities where trim(email) like '%_@_%.__%') x
          where crm_mc_tag(status) is not null order by em, created_at desc on conflict (email) do update set tag=excluded.tag, opp_id=excluded.opp_id, at=now(), sent=false;
        update crm_mc_state set push_since=now() where id=1;
      end if;
      update crm_mc_state set push_on=v where id=1;
    else raise exception 'Unknown switch'; end if;
    insert into crm_mc_log(by_name,kind,detail) values (me.name,'switch',k||' '||case when v then 'on' else 'off' end);
  elsif action<>'get' then raise exception 'Unknown action'; end if;
  return (select jsonb_build_object('add_on',add_on,'push_on',push_on,'push_since',push_since,'stats',stats,'journeys',journeys,'emails',emails,'copied_at',copied_at,'archived_at',archived_at,'error',error) from crm_mc_state where id=1)
    || jsonb_build_object('list',(select jsonb_object_agg(status,n) from (select status, count(*) n from crm_mailchimp group by 1) z), 'archived',(select count(*) from crm_mc_archived),
      'log',(select coalesce(jsonb_agg(to_jsonb(l) order by l.at desc),'[]') from (select at,by_name,kind,n,detail from crm_mc_log order by at desc limit 15) l));
end $$;
revoke all on function public.crm_mailchimp_api(text,jsonb) from public, anon;
grant execute on function public.crm_mailchimp_api(text,jsonb) to authenticated, service_role;

-- Saves one page of the copy. Only the Edge Function may call it.
create or replace function public.crm_mc_save(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; t timestamptz := coalesce((p->>'at')::timestamptz, now());
begin
  if p->>'kind'='members' then
    insert into crm_mailchimp(email,status,list_name,tags,member_rating,opens,clicks,last_changed,synced_at)
      select distinct on (lower(trim(m->>'e'))) lower(trim(m->>'e')), m->>'s', 'Elite Furniture Moving', m->'t', (m->>'r')::int, (m->>'o')::int, (m->>'c')::int, nullif(m->>'l','')::timestamptz, t from jsonb_array_elements(p->'rows') m where m->>'s' in ('subscribed','unsubscribed','cleaned','pending','transactional')
      on conflict (email) do update set status=excluded.status, tags=excluded.tags, member_rating=excluded.member_rating, opens=coalesce(excluded.opens,crm_mailchimp.opens), clicks=coalesce(excluded.clicks,crm_mailchimp.clicks), last_changed=excluded.last_changed, synced_at=excluded.synced_at;
    get diagnostics n = row_count;
    delete from crm_mc_archived a using jsonb_array_elements(p->'rows') m where a.email=lower(trim(m->>'e'));
  elsif p->>'kind'='archived' then
    insert into crm_mc_archived(email,last_changed,synced_at) select distinct on (lower(trim(m->>'e'))) lower(trim(m->>'e')), nullif(m->>'l','')::timestamptz, t from jsonb_array_elements(p->'rows') m where coalesce(m->>'e','')<>''
      on conflict (email) do update set last_changed=excluded.last_changed, synced_at=excluded.synced_at;
    get diagnostics n = row_count;
    delete from crm_mailchimp c using jsonb_array_elements(p->'rows') m where c.email=lower(trim(m->>'e')) and (c.last_changed is null or c.last_changed<=nullif(m->>'l','')::timestamptz);
  elsif p->>'kind'='full_done' then
    -- a complete copy was just read: whoever was not in it is no longer on the list
    if (select count(*) from crm_mailchimp where synced_at>=t) < (p->>'expect')::int*0.98 then raise exception 'The copy from Mailchimp is not complete'; end if;
    delete from crm_mailchimp where synced_at<t; get diagnostics n = row_count;
    update crm_mc_state set full_at=t where id=1;
  end if;
  return jsonb_build_object('n',n);
end $$;

-- Who to tag next: the latest job of each person, when its status changed since the switch was turned on. Never someone who unsubscribed, bounced or was archived.
create or replace function public.crm_mc_push_next() returns jsonb language sql security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(to_jsonb(z)),'[]') from (
    select l.em email, l.tag, l.id, l.customer_name as name, l.phone, l.service_date dt, l.branch, l.service_type svc, (c.email is not null) known, (select jsonb_agg(x) from jsonb_array_elements_text(case when jsonb_typeof(c.tags)='array' then c.tags else '[]' end) x where x like 'SM\_%' and x<>l.tag) old
    from (select distinct on (em) * from (select lower(trim(o.email)) em, crm_mc_tag(o.status) tag, o.id, o.customer_name, o.phone, o.service_date, o.extra->>'branch' branch, o.service_type, o.created_at from crm_opportunities o where trim(o.email) ~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[A-Za-z]{2,}$') x order by em, created_at desc) l
    left join crm_mc_push d on d.email=l.em left join crm_mailchimp c on c.email=l.em
    where l.tag is not null and (d.email is null or d.tag<>l.tag) and (select push_on from crm_mc_state where id=1)
      and coalesce(c.status,'subscribed')='subscribed' and not exists (select 1 from crm_mc_archived a where a.email=l.em) and not exists (select 1 from mc_unhappy_contacts u where u.email=l.em)
    order by l.created_at desc limit 60) z $$;
revoke all on function public.crm_mc_save(jsonb), public.crm_mc_push_next() from public, anon, authenticated;
grant execute on function public.crm_mc_save(jsonb), public.crm_mc_push_next() to service_role;

-- Last check before adding people: a CRM customer, unknown to Mailchimp in every way, and not unhappy
create or replace function public.crm_mc_add_ok(emails text[]) returns table(email text, name text, phone text) language sql stable security definer set search_path to 'public' as $$
  select distinct on (lower(trim(o.email))) lower(trim(o.email)), o.customer_name, o.phone from crm_opportunities o where lower(trim(o.email))=any(emails)
    and not exists (select 1 from crm_mailchimp m where m.email=lower(trim(o.email))) and not exists (select 1 from crm_mc_archived a where a.email=lower(trim(o.email)))
    and not exists (select 1 from mc_unhappy_contacts u where u.email=lower(trim(o.email)))
    order by lower(trim(o.email)), o.created_at desc $$;
revoke all on function public.crm_mc_add_ok(text[]) from public, anon, authenticated;
grant execute on function public.crm_mc_add_ok(text[]) to service_role;

-- Email lists: know who is on the list now, who was archived, and always leave out people who unsubscribed, bounced or are unhappy
create or replace function public.crm_audience(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare me crm_users := crm_me(); today date := (now() at time zone 'America/Los_Angeles')::date; res jsonb;
  g text := coalesce(p->>'group','past'); d1 date := nullif(p->>'from','')::date; d2 date := nullif(p->>'to','')::date; v_mc text := coalesce(p->>'mc','any');
  src text := nullif(p->>'source',''); sz text := nullif(p->>'size',''); cty text := nullif(lower(trim(coalesce(p->>'city',''))),''); amt numeric := coalesce(nullif(p->>'min','')::numeric,0);
  lim int := case when coalesce((p->>'all')::boolean,false) then 20000 else 25 end;
begin
  if me.role is distinct from 'admin' then raise exception 'Only an admin can make email lists'; end if;
  if g not in ('past','unbooked','cancelled') then raise exception 'Choose who to include'; end if;
  with o as (select lower(trim(email)) em, x.* from crm_opportunities x where trim(x.email) ~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[A-Za-z]{2,}$'),
  per as (select em,
      bool_or(status in ('completed','closed')) moved, bool_or(status='cancelled') canc,
      bool_or(status in ('lead','opportunity') and (service_date is null or service_date >= today - 14) and created_at > now() - interval '120 days') working,
      bool_or(status='booked') booked,
      bool_and(status='bad_lead') bad,
      count(*) filter (where status in ('completed','closed')) moves from o group by em),
  last as (select distinct on (o.em) o.* from o join per on per.em=o.em
      where case g when 'past' then o.status in ('completed','closed') when 'cancelled' then o.status='cancelled' else o.status not in ('bad_lead','cancelled') end
      order by o.em, coalesce(o.service_date,o.created_at::date) desc, o.created_at desc),
  pick as (select l.em, l.id, l.quote_number q, l.customer_name as name, l.phone, coalesce(l.service_date,(l.created_at at time zone 'America/Los_Angeles')::date) dt, l.source, l.move_size size,
        case when g='past' then coalesce(l.dest_city,l.origin_city) else l.origin_city end city, coalesce(l.actual_total,l.est_total) total, per.moves,
        case when m.status='subscribed' then 'in' when m.email is not null then 'gone' when a.email is not null then 'arch' else 'out' end st, (u.email is not null) unhappy
      from last l join per on per.em=l.em left join crm_mailchimp m on m.email=l.em left join crm_mc_archived a on a.email=l.em left join mc_unhappy_contacts u on u.email=l.em
      where not per.booked and not per.working and not per.bad
        and case g when 'past' then per.moved when 'cancelled' then per.canc and not per.moved else not per.moved and not per.canc end),
  f0 as (select * from pick where (d1 is null or dt>=d1) and (d2 is null or dt<=d2) and (src is null or source=src) and (sz is null or size=sz)
        and (cty is null or strpos(lower(coalesce(city,'')),cty)>0) and coalesce(total,0)>=amt),
  f as (select *, st='in' mc, (v_mc not in ('in','out','arch') or st=v_mc) mc_ok from f0 where st<>'gone' and not unhappy)
  select jsonb_build_object('total',(select count(*) from f), 'in_mc',(select count(*) from f where mc), 'arch',(select count(*) from f where st='arch'), 'new',(select count(*) from f where st='out'), 'left_out',(select count(*) from f0 where st='gone' or unhappy), 'today', today,
    'count',(select count(*) from f where mc_ok), 'rows',(select coalesce(jsonb_agg(to_jsonb(z)-'mc_ok'-'unhappy' order by z.dt desc nulls last),'[]') from (select * from f where mc_ok order by dt desc nulls last limit lim) z),
    'sources',(select coalesce(jsonb_agg(s order by s),'[]') from (select distinct source s from pick where source is not null) y),
    'sizes',(select coalesce(jsonb_agg(s order by s),'[]') from (select distinct size s from pick where size is not null) y),
    'add_on',(select add_on from crm_mc_state where id=1), 'contacts',(select count(*) from crm_mailchimp where status in ('subscribed','unsubscribed')),
    'synced',(select coalesce((select copied_at from crm_mc_state where id=1),(select max(synced_at) from crm_mailchimp)))) into res;
  return res;
end $$;
revoke all on function public.crm_audience(jsonb) from public, anon;
grant execute on function public.crm_audience(jsonb) to authenticated, service_role;

-- Timers: a light copy each morning (full on Sundays), and the status tags every 15 minutes while that switch is on
select cron.schedule('mc-copy','40 12 * * *',$c$ select net.http_post(url:='https://bkymlwbzrfsqdgpiyeed.supabase.co/functions/v1/mc-sync?do=copy&mode='||case when extract(dow from now())=0 then 'full' else 'light' end, body:='{}'::jsonb, headers:=jsonb_build_object('Content-Type','application/json','x-sync-token',(select value from public.sm_private_settings where name='MC_SYNC_TOKEN')), timeout_milliseconds:=140000) $c$);
select cron.schedule('mc-push','3,18,33,48 * * * *',$c$ select net.http_post(url:='https://bkymlwbzrfsqdgpiyeed.supabase.co/functions/v1/mc-sync?do=push', body:='{}'::jsonb, headers:=jsonb_build_object('Content-Type','application/json','x-sync-token',(select value from public.sm_private_settings where name='MC_SYNC_TOKEN')), timeout_milliseconds:=140000) from public.crm_mc_state where push_on $c$);

-- Background checks through Checkr. The key is pasted under Settings, Integrations and never leaves the server (Edge Function checkr).
-- Ordering costs money and Checkr emails the person, so it is OFF until an admin switches it on.
create table if not exists public.crm_checkr(id int primary key default 1 check (id=1), order_on boolean not null default false);
insert into public.crm_checkr(id) values (1) on conflict do nothing;
create table if not exists public.crm_bg_checks(id uuid primary key default gen_random_uuid(), crew_id text not null, crew_name text not null, package text, candidate_id text, invitation_id text unique, report_id text, state text not null default 'invited',
  result text, invite_url text, ordered_by text, ordered_at timestamptz not null default now(), completed_at timestamptz, updated_at timestamptz not null default now());
create index if not exists crm_bg_checks_crew on public.crm_bg_checks(crew_id, ordered_at desc);
alter table public.crm_checkr enable row level security;
alter table public.crm_bg_checks enable row level security;
revoke all on public.crm_checkr, public.crm_bg_checks from anon, authenticated;
