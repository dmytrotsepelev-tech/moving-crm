-- Storage screens like SmartMoving: dashboard rules, one container list, item details, damage, tags, oversized,
-- release requests with numbers, customer can cancel a request, account files, imports, audit with old and new values.
-- Runs after 20261227110000 (storage billing). Safe to run twice. Nothing here emails a customer or charges a card by itself.

/* ---------- columns and tables ---------- */
alter table crm_storage_containers add column if not exists warehouse text, add column if not exists x text, add column if not exists y text, add column if not exists z text;
alter table crm_storage_accounts add column if not exists files jsonb not null default '[]'::jsonb;
alter table crm_storage_items add column if not exists container_id uuid, add column if not exists tags jsonb not null default '[]'::jsonb,
  add column if not exists lot_no text, add column if not exists description text, add column if not exists weight numeric, add column if not exists zone text,
  add column if not exists packing_type text, add column if not exists notes text, add column if not exists damages jsonb not null default '[]'::jsonb,
  add column if not exists log jsonb not null default '[]'::jsonb, add column if not exists oversized jsonb, add column if not exists entered_on date,
  add column if not exists src_opp uuid, add column if not exists src_key text;
create unique index if not exists crm_storage_items_src on crm_storage_items(account_id, src_opp, src_key) where src_key is not null;
alter table crm_storage_releases add column if not exists req_no int, add column if not exists opp_id uuid, add column if not exists cancelled_by text, add column if not exists cancelled_at timestamptz;

create table if not exists crm_storage_dismiss(opp_id uuid primary key, by_name text, at timestamptz not null default now());
create table if not exists crm_storage_container_log(id bigint generated always as identity primary key, container_id uuid not null, account_id uuid not null, from_date date not null, to_date date);
create index if not exists crm_storage_container_log_c on crm_storage_container_log(container_id);
alter table crm_storage_dismiss enable row level security;
alter table crm_storage_container_log enable row level security;
revoke all on crm_storage_dismiss, crm_storage_container_log from public, anon, authenticated;

-- containers in use today start their history on the account's move-in day
insert into crm_storage_container_log(container_id, account_id, from_date)
  select c.id, c.account_id, coalesce(s.date_in, c.created_at::date, current_date) from crm_storage_containers c join crm_storage_accounts s on s.id = c.account_id
   where not exists (select 1 from crm_storage_container_log l where l.container_id = c.id and l.to_date is null);

-- number the requests that exist already
update crm_storage_releases r set req_no = z.n from (
  select id, coalesce((select max(m.req_no) from crm_storage_releases m where m.account_id = q.account_id),0) + row_number() over (partition by account_id order by created_at, id) n
    from crm_storage_releases q where req_no is null) z where z.id = r.id and r.req_no is null;

/* ---------- small helpers (not callable from the browser) ---------- */
create or replace function crm_storage_me(p jsonb) returns crm_users language plpgsql stable security definer set search_path to 'public','extensions' as $function$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me public.crm_users;
begin
  if claims is null then me.name := coalesce(nullif(p->>'by',''),'Admin'); me.role := 'admin'; return me; end if;
  if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
   where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
     and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
  if not found then raise exception 'This account is not on the CRM user list. Ask the owner to add you.'; end if;
  return me;
end $function$;

create or replace function crm_storage_audit(p_acct uuid, by_name text, msg text) returns void language sql security definer set search_path to 'public' as $function$
  update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',by_name,'text',msg)) where id = p_acct $function$;

create or replace function crm_storage_recalc(p_acct uuid) returns void language sql security definer set search_path to 'public' as $function$
  update crm_storage_accounts s set monthly_total = (select coalesce(sum((e->>'amount')::numeric),0) from jsonb_array_elements(crm_storage_lines(s)) e)
   where s.id = p_acct and s.status = 'Active' $function$;

create or replace function crm_storage_date(v text) returns date language plpgsql immutable set search_path to 'public' as $function$
begin
  if v is null or trim(v) = '' then return null; end if;
  if v ~ '^\d{8}$' then return to_date(v,'YYYYMMDD'); end if;
  if v ~ '^\d{4}-\d{2}-\d{2}' then return left(v,10)::date; end if;
  if v ~ '^\d{1,2}/\d{1,2}/\d{4}$' then return to_date(v,'MM/DD/YYYY'); end if;
  if v ~ '^\d{1,2}/\d{1,2}/\d{2}$' then return to_date(v,'MM/DD/YY'); end if;
  return null;
exception when others then return null;
end $function$;

create or replace function crm_storage_num(v text) returns numeric language plpgsql immutable set search_path to 'public' as $function$
begin
  -- "(12.50)" and "-12.50" are both minus
  return nullif(regexp_replace(coalesce(v,''),'[^0-9.]','','g'),'')::numeric * case when v ~ '^\s*\(' or v ~ '^\s*\$?\s*-' then -1 else 1 end;
exception when others then return null;
end $function$;

create or replace function crm_storage_yes(v text) returns boolean language sql immutable as $function$ select lower(trim(coalesce(v,''))) in ('y','yes','true','1','x') $function$;

-- "Aisle 1, Row 2, Shelf 3" with the names from Settings > Storage > Containers
create or replace function crm_storage_labels() returns jsonb language sql stable security definer set search_path to 'public' as $function$
  select coalesce((select value from crm_settings where key='smx:storage/container-labels' and jsonb_typeof(value)='object'),
    (select data->'data'->'/settings/storage-common' from sm_reference where kind='sms' and key='page:storage/containers' and jsonb_typeof(data->'data'->'/settings/storage-common')='object'),
    '{"xLabel":"Aisle","yLabel":"Row","zLabel":"Shelf"}'::jsonb) $function$;
create or replace function crm_storage_loc(vx text, vy text, vz text) returns text language sql stable security definer set search_path to 'public' as $function$
  select nullif(concat_ws(', ', case when coalesce(vx,'')<>'' then coalesce(l->>'xLabel','Aisle')||' '||vx end, case when coalesce(vy,'')<>'' then coalesce(l->>'yLabel','Row')||' '||vy end,
    case when coalesce(vz,'')<>'' then coalesce(l->>'zLabel','Shelf')||' '||vz end),'') from (select crm_storage_labels() l) q $function$;

-- a Settings > Storage list, with one more name added when it is missing. Returns true when it added one.
create or replace function crm_storage_cfg_add(route text, path text, item jsonb) returns boolean language plpgsql security definer set search_path to 'public' as $function$
declare raw jsonb;
begin
  if exists (select 1 from jsonb_array_elements(crm_storage_cfg_list(route,path)) x where lower(trim(x->>'name')) = lower(trim(item->>'name'))) then return false; end if;
  raw := coalesce((select case when jsonb_typeof(value)='array' then value end from crm_settings where key='smx:storage/'||route),
                  (select case when jsonb_typeof(data->'data'->path)='array' then data->'data'->path end from sm_reference where kind='sms' and key='page:storage/'||route), '[]'::jsonb);
  insert into crm_settings(key,value) values ('smx:storage/'||route, raw || jsonb_build_array(jsonb_build_object('id','crm-'||substr(md5(random()::text||clock_timestamp()::text),1,8)) || item))
    on conflict (key) do update set value = excluded.value;
  return true;
end $function$;

-- items leave storage: they leave their container (an empty container leaves the account) and their oversized fee stops
create or replace function crm_storage_items_out(p_acct uuid, ids uuid[], by_name text, d date) returns int language plpgsql security definer set search_path to 'public' as $function$
declare conts uuid[]; n int; c record;
begin
  select array_agg(distinct container_id) into conts from crm_storage_items where account_id = p_acct and id = any(ids) and status <> 'Released' and container_id is not null;
  update crm_storage_items set status='Released', released_at=coalesce(d, current_date), updated_at=now(), container_id=null, container=null, location=null, zone=null, oversized=null,
     log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',by_name,'text','Released'||coalesce(' from container '||container,'')||'.'))
   where account_id = p_acct and id = any(ids) and status <> 'Released';
  get diagnostics n = row_count;
  if n = 0 then return 0; end if;
  update crm_storage_accounts set oversized = (select coalesce(jsonb_agg(o),'[]') from jsonb_array_elements(oversized) o where o->>'item_id' is null or not ((o->>'item_id') = any(ids::text[]))) where id = p_acct;
  for c in select k.id, k.number from crm_storage_containers k where k.id = any(coalesce(conts,'{}'::uuid[])) and k.account_id = p_acct
            and not exists (select 1 from crm_storage_items i where i.container_id = k.id and i.status <> 'Released') loop
    update crm_storage_containers set account_id = null where id = c.id;
    perform crm_storage_audit(p_acct, by_name, 'Container '''||c.number||''' removed. It is empty now.');
  end loop;
  perform crm_storage_recalc(p_acct);
  return n;
end $function$;

-- put a request's items back when it is cancelled, but never an item that another open request holds
create or replace function crm_storage_release_free(p_rel uuid, by_name text) returns int language plpgsql security definer set search_path to 'public' as $function$
declare r crm_storage_releases; n int;
begin
  select * into r from crm_storage_releases where id = p_rel;
  update crm_storage_items i set status='In storage', updated_at=now(), log = i.log || jsonb_build_array(jsonb_build_object('at',now(),'by',by_name,'text','Release request '||coalesce((select acct_no from crm_storage_accounts where id=r.account_id)||'-'||r.req_no,'')||' cancelled.'))
   where i.account_id = r.account_id and i.status in ('Release requested','Scheduled','In transit')
     and (r.item_ids ? i.id::text or (r.all_items and jsonb_array_length(r.item_ids) = 0))
     and not exists (select 1 from crm_storage_releases o where o.account_id = r.account_id and o.id <> r.id and o.status in ('New','Scheduled','Moved to Opp') and o.item_ids ? i.id::text);
  get diagnostics n = row_count; return n;
end $function$;

revoke all on function crm_storage_me(jsonb), crm_storage_audit(uuid,text,text), crm_storage_recalc(uuid), crm_storage_cfg_add(text,text,jsonb), crm_storage_labels(), crm_storage_loc(text,text,text),
  crm_storage_items_out(uuid,uuid[],text,date), crm_storage_release_free(uuid,text) from public, anon, authenticated;

/* ---------- triggers ---------- */
-- request numbers: account number + a counter (S1001-1)
create or replace function crm_storage_release_no() returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if new.req_no is null then
    perform 1 from crm_storage_accounts where id = new.account_id for update;
    select coalesce(max(req_no),0)+1 into new.req_no from crm_storage_releases where account_id = new.account_id;
  end if;
  return new;
end $function$;
drop trigger if exists crm_storage_release_no on crm_storage_releases;
create trigger crm_storage_release_no before insert on crm_storage_releases for each row execute function crm_storage_release_no();

-- container history for the Occupancy chart; items never point at a container that left the account
create or replace function crm_storage_container_hist() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare today date := (now() at time zone 'America/Los_Angeles')::date; old_acc uuid := case when tg_op <> 'INSERT' then old.account_id end; new_acc uuid := case when tg_op <> 'DELETE' then new.account_id end; cid uuid := case when tg_op = 'DELETE' then old.id else new.id end;
begin
  if old_acc is distinct from new_acc then
    if old_acc is not null then
      update crm_storage_container_log set to_date = greatest(today, from_date) where container_id = cid and to_date is null;
      update crm_storage_items set container_id=null, container=null, location=null, zone=null,
        log = log || jsonb_build_array(jsonb_build_object('at',now(),'by','System','text','Container '||old.number||' left the account.')) where container_id = cid and account_id = old_acc;
    end if;
    if new_acc is not null then
      insert into crm_storage_container_log(container_id,account_id,from_date) values (cid, new_acc, least(today, coalesce((select date_in from crm_storage_accounts where id=new_acc and created_at > now() - interval '1 day'), today)));
    end if;
  elsif tg_op = 'UPDATE' and new_acc is not null and (new.number,new.location,new.zone) is distinct from (old.number,old.location,old.zone) then
    update crm_storage_items set container = new.number, location = new.location, zone = new.zone where container_id = cid and status <> 'Released';
  end if;
  return null;
end $function$;
drop trigger if exists crm_storage_container_hist on crm_storage_containers;
create trigger crm_storage_container_hist after insert or update or delete on crm_storage_containers for each row execute function crm_storage_container_hist();

-- closing an account cancels its open release requests and says so in the audit history
create or replace function crm_storage_close_requests() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare r record; n int := 0; who text := coalesce(new.audit->-1->>'by','System');
begin
  for r in select id from crm_storage_releases where account_id = new.id and status in ('New','Scheduled','Moved to Opp') loop
    update crm_storage_releases set status='Cancelled', cancelled_by=who, cancelled_at=now(), handled_by=who, handled_at=now(),
      staff_note = concat_ws(E'\n', staff_note, 'Cancelled because the storage account was closed.') where id = r.id;
    perform crm_storage_release_free(r.id, who); n := n + 1;
  end loop;
  if n > 0 then perform crm_storage_audit(new.id, who, n||' open release request'||case when n=1 then '' else 's' end||' cancelled because the account was closed.'); end if;
  return null;
end $function$;
drop trigger if exists crm_storage_close_requests on crm_storage_accounts;
create trigger crm_storage_close_requests after update of status on crm_storage_accounts for each row when (new.status = 'Closed' and old.status is distinct from 'Closed') execute function crm_storage_close_requests();

-- the audit line "Changed volume, weight" also says the old and the new value
create or replace function crm_storage_audit_values() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare k text; o jsonb; nw jsonb; t text := ''; last text; f text;
begin
  if jsonb_array_length(new.audit) <= jsonb_array_length(old.audit) then return new; end if;
  last := new.audit->-1->>'text';
  if last !~ '^Changed ' or last ~ ' to ' then return new; end if;
  o := to_jsonb(old); nw := to_jsonb(new);
  foreach k in array array['customer_name','customer_type','email','bill_address','bill_city','bill_state','bill_zip','warehouse','storage_type','date_in','est_date_out','date_out','volume','weight','pads',
     'storage_method','storage_rate','valuation_method','valuation_rate','handling_method','handling_rate','handling_units','bill_day','bill_mode','prepay','next_invoice','auto_collect','auto_send','waive_late',
     'taxable','tax_rate','card_on_file','job_no','phones','lots','oversized','recurring','one_time','discounts'] loop
    if o->k is distinct from nw->k and coalesce(o->>k,'') <> coalesce(nw->>k,'') then
      f := upper(left(replace(k,'_',' '),1))||substr(replace(k,'_',' '),2);
      t := t || case when t='' then '' else '; ' end || case
        when jsonb_typeof(coalesce(nw->k,o->k)) = 'array' and k in ('phones') then f||': '||coalesce((select string_agg(e->>'number',', ') from jsonb_array_elements(coalesce(o->k,'[]')) e),'none')||' to '||coalesce((select string_agg(e->>'number',', ') from jsonb_array_elements(coalesce(nw->k,'[]')) e),'none')
        when jsonb_typeof(coalesce(nw->k,o->k)) = 'array' then f||': '||coalesce((select string_agg(coalesce(e->>'item',e->>'number',e->>'kind',e->>'name','item'),', ') from jsonb_array_elements(coalesce(o->k,'[]')) e),'none')||' to '||coalesce((select string_agg(coalesce(e->>'item',e->>'number',e->>'kind',e->>'name','item'),', ') from jsonb_array_elements(coalesce(nw->k,'[]')) e),'none')
        when jsonb_typeof(coalesce(nw->k,o->k)) = 'boolean' then f||': '||case when (o->>k)::boolean then 'Yes' else 'No' end||' to '||case when (nw->>k)::boolean then 'Yes' else 'No' end
        else f||': '||coalesce(nullif(o->>k,''),'blank')||' to '||coalesce(nullif(nw->>k,''),'blank') end;
    end if;
  end loop;
  if t <> '' then new.audit := jsonb_set(new.audit, array[(jsonb_array_length(new.audit)-1)::text,'text'], to_jsonb('Changed '||t||'.')); end if;
  return new;
exception when others then return new;
end $function$;
drop trigger if exists crm_storage_audit_values on crm_storage_accounts;
create trigger crm_storage_audit_values before update on crm_storage_accounts for each row execute function crm_storage_audit_values();
revoke all on function crm_storage_release_no(), crm_storage_container_hist(), crm_storage_close_requests(), crm_storage_audit_values() from public, anon, authenticated;

/* ---------- screens: dashboard, settings lists, containers, account files ---------- */
create or replace function crm_storage_ui(action text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public','extensions' as $function$
#variable_conflict use_column
declare
  me public.crm_users := crm_storage_me(p); today date := (now() at time zone 'America/Los_Angeles')::date; month0 date := date_trunc('month',(now() at time zone 'America/Los_Angeles'))::date;
  v_id uuid := nullif(p->>'id','')::uuid; v_acct uuid := nullif(p->>'account_id','')::uuid; q text := nullif(trim(coalesce(p->>'q','')),'');
  res jsonb; r jsonb; c crm_storage_containers; a crm_storage_accounts; n int := 0; made int := 0; skipped jsonb := '[]'; nm text; dry boolean; whs jsonb; wh text; zn text; ty text; lab jsonb; seen text[] := '{}';
begin
  if action = 'dash' then
    with jobs as (
      select o.id, o.quote_number, o.customer_name, o.volume, o.status, o.extra->'storage_estimate' se,
             coalesce(crm_storage_date(o.extra->'storage_estimate'->>'moveInDate'), o.service_date) d,
             exists(select 1 from crm_storage_flags f where f.opp_id = o.id) flagged,
             (select acct_no from crm_storage_accounts s where s.opp_id = o.id order by s.created_at desc limit 1) acct_no,
             (select s.id from crm_storage_accounts s where s.opp_id = o.id order by s.created_at desc limit 1) account_id
        from crm_opportunities o
       where not exists (select 1 from crm_storage_dismiss x where x.opp_id = o.id)
         and ((o.id in (select opp_id from crm_storage_flags) and o.status not in ('lost','cancelled','bad_lead'))
              or (o.status in ('booked','completed') and coalesce(o.service_type,'') not ilike 'storage out%'
                  and (o.service_type ilike 'storage in%' or jsonb_typeof(o.extra->'storage_estimate') = 'object')))
    ), needs as (select * from jobs where acct_no is null and (d <= today or (d is null and flagged))
    ), ins as (select id, quote_number, customer_name, d service_date, coalesce(crm_storage_num(se->>'volume'), volume) volume, crm_storage_num(se->>'weight') weight, status, acct_no, account_id,
             coalesce(greatest(crm_storage_num(se->>'numContainers'), case when account_id is not null then (select count(*) from crm_storage_containers k where k.account_id = jobs.account_id) end),0) conts
        from jobs where id in (select id from needs) or d between today and today + 7
    ), outj as (
      select o.id, o.quote_number, o.customer_name, o.service_date d, crm_digits(o.phone) ph, lower(nullif(trim(o.email),'')) em,
             (select x.account_id from crm_storage_releases x where x.opp_id = o.id and x.status <> 'Cancelled' order by x.created_at desc limit 1) via
        from crm_opportunities o where o.service_type ilike 'storage out%' and o.status in ('booked','completed') and o.service_date between today and today + 7
    ), cand as (
      select j.id jid, s.id sid, (s.id = j.via) direct, (s.est_date_out = j.d) same_day from outj j join crm_storage_accounts s on (j.via = s.id) or (j.via is null and s.status='Active' and (
          (length(j.ph) >= 7 and exists (select 1 from jsonb_array_elements(coalesce(s.phones,'[]')) e where right(crm_digits(e->>'number'),10) = right(j.ph,10))) or (j.em is not null and lower(s.email) = j.em)))
    ), pick as (select * from cand k where k.direct or k.same_day or not exists (select 1 from cand z where z.jid = k.jid and (z.direct or z.same_day))
    ), outs as (
      select s.id, s.acct_no, coalesce(s.customer_name, j.customer_name) customer_name, j.d, jsonb_build_object('id',j.id,'quote',j.quote_number) outbound, j.id job_id,
             (select count(*) from crm_storage_containers k where k.account_id = s.id) conts,
             (select coalesce(sum(balance),0) from crm_storage_invoices i where i.account_id = s.id and i.status = 'Unpaid') bal,
             (select coalesce(jsonb_agg(jsonb_build_object('number',k.number,'type',k.ctype,'warehouse',k.warehouse,'zone',k.zone,'location',k.location) order by k.number),'[]') from crm_storage_containers k where k.account_id = s.id) containers,
             coalesce(s.oversized,'[]'::jsonb) oversized,
             (select coalesce(jsonb_agg(jsonb_build_object('no',i.item_no,'name',i.name,'qty',i.qty,'container',i.container,'location',i.location) order by i.item_no),'[]') from crm_storage_items i where i.account_id = s.id and i.status in ('Release requested','Scheduled')
                 and exists (select 1 from crm_storage_releases x where x.account_id = s.id and x.opp_id = j.id and x.item_ids ? i.id::text)) items
        from outj j left join pick on pick.jid = j.id left join crm_storage_accounts s on s.id = pick.sid
    ), months as (select generate_series(month0 - interval '6 month', month0, interval '1 month')::date m
    ), cn as (select count(*)::numeric t from crm_storage_containers)
    select jsonb_build_object(
      'requests',(select count(*) from crm_storage_releases x join crm_storage_accounts s on s.id = x.account_id where s.status='Active' and x.status in ('New','Scheduled')),
      'needs',(select count(*) from needs),
      'today_in',(select count(*) from ins where service_date = today), 'tomorrow_in',(select count(*) from ins where service_date = today + 1),
      'today_in_c',(select coalesce(sum(conts),0) from ins where service_date = today), 'tomorrow_in_c',(select coalesce(sum(conts),0) from ins where service_date = today + 1),
      'today_out',(select count(distinct job_id) from outs where d = today), 'tomorrow_out',(select count(distinct job_id) from outs where d = today + 1),
      'today_out_c',(select coalesce(sum(conts),0) from outs where d = today), 'tomorrow_out_c',(select coalesce(sum(conts),0) from outs where d = today + 1),
      'expected',(select coalesce(sum(amount),0) from crm_storage_invoices where status <> 'Void' and invoiced >= month0 and invoiced < month0 + interval '1 month')
          + (select coalesce(sum(monthly_total),0) from crm_storage_accounts where status='Active' and next_invoice < (month0 + interval '1 month')::date)
          + (select coalesce(sum(round(coalesce(crm_storage_num(e->>'units'),1)*coalesce(crm_storage_num(e->>'price'),0),2)),0) from crm_storage_accounts s, jsonb_array_elements(coalesce(s.one_time,'[]')) e where s.status='Active'),
      'revenue',(select jsonb_agg(jsonb_build_object('m',m,'v',(select coalesce(sum(amount),0) from crm_storage_invoices i where date_trunc('month',i.invoiced) = m and i.status <> 'Void')) order by m) from months),
      'occupancy',(select jsonb_agg(jsonb_build_object('m',m,'v',case when greatest((select t from cn),u) = 0 then 0 else round(100*u/greatest((select t from cn),u)) end) order by m)
          from (select m, (select count(distinct l.container_id)::numeric from crm_storage_container_log l where l.from_date < (m + interval '1 month')::date and coalesce(l.to_date,'9999-01-01') >= m) u from months) z),
      'occ_now',(select case when t = 0 then 0 else round(100*(select count(*) from crm_storage_containers where account_id is not null)/t) end from cn),
      'aging',(select jsonb_build_object('b1',coalesce(sum(balance) filter (where today - invoiced <= 30),0),'b2',coalesce(sum(balance) filter (where today - invoiced between 31 and 60),0),
          'b3',coalesce(sum(balance) filter (where today - invoiced between 61 and 90),0),'b4',coalesce(sum(balance) filter (where today - invoiced > 90),0)) from crm_storage_invoices where status='Unpaid' and balance > 0),
      'move_ins',(select coalesce(jsonb_agg(to_jsonb(ins) order by service_date nulls first, quote_number),'[]') from ins),
      'move_outs',(select coalesce(jsonb_agg(to_jsonb(outs) order by d, outbound->>'quote'),'[]') from outs)) into res;
    return res;

  elsif action = 'config' then
    return jsonb_build_object('warehouses',crm_storage_cfg_list('warehouses','/settings/warehouses'),'zones',crm_storage_cfg_list('zones','/settings/zones'),
      'types',crm_storage_cfg_list('container-types','/settings/container-types'),'oversized',crm_storage_cfg_list('oversized-items','/settings/oversized-items'),
      'discounts',crm_storage_cfg_list('storage-discounts','/settings/storage-discounts'),'tags',crm_storage_cfg_list('inventory-tags','/settings/inventory-tags'),'labels',crm_storage_labels(),
      'portal_code',coalesce((select (value->>'portal_code')::boolean from crm_settings where key='storage'),false));

  elsif action = 'containers' then
    select coalesce(jsonb_agg(to_jsonb(k) order by length(k.number), k.number),'[]') into res from (
      select k.*, s.acct_no, s.customer_name, (select count(*) from crm_storage_items i where i.container_id = k.id and i.status <> 'Released') items
        from crm_storage_containers k left join crm_storage_accounts s on s.id = k.account_id
       where (coalesce(p->>'type','') = '' or k.ctype = p->>'type') and (coalesce(p->>'view','all') = 'all' or (p->>'view' = 'empty') = (k.account_id is null))
         and (q is null or concat_ws(' ',k.number,k.ctype,k.zone,k.location,s.customer_name,s.acct_no) ilike '%'||q||'%')) k;
    return jsonb_build_object('rows',res);

  elsif action = 'container_save' then
    nm := trim(coalesce(p->>'number','')); if nm = '' then raise exception 'Number is required.'; end if;
    if nullif(p->>'ctype','') is null then raise exception 'Type is required.'; end if;
    if exists (select 1 from crm_storage_containers where lower(number) = lower(nm) and id is distinct from v_id) then raise exception 'Container number % is already used.', nm; end if;
    if v_id is null then insert into crm_storage_containers(number,ctype) values (nm,p->>'ctype') returning * into c; v_id := c.id;
    else select * into c from crm_storage_containers where id = v_id; if not found then raise exception 'This container was deleted.'; end if; end if;
    update crm_storage_containers set number=nm, ctype=p->>'ctype', warehouse=nullif(p->>'warehouse',''), zone=nullif(p->>'zone',''), x=nullif(trim(p->>'x'),''), y=nullif(trim(p->>'y'),''), z=nullif(trim(p->>'z'),''),
      location = coalesce(crm_storage_loc(nullif(trim(p->>'x'),''),nullif(trim(p->>'y'),''),nullif(trim(p->>'z'),'')), case when coalesce(c.x,c.y,c.z) is null then c.location end) where id = v_id;
    return jsonb_build_object('ok',true,'id',v_id);

  elsif action = 'container_delete' then
    delete from crm_storage_containers where id = v_id and account_id is null; if not found then raise exception 'Only empty containers can be deleted.'; end if;
    return jsonb_build_object('ok',true);

  elsif action = 'container_assign' then
    select * into c from crm_storage_containers where id = v_id for update; if not found then raise exception 'This container was deleted.'; end if;
    if v_acct is not null then
      select * into a from crm_storage_accounts where id = v_acct; if not found or a.status = 'Closed' then raise exception 'This storage account is closed.'; end if;
      if c.account_id is not null and c.account_id <> v_acct then raise exception 'Container % is already used by another account.', c.number; end if;
      if c.account_id = v_acct then return jsonb_build_object('ok',true); end if;
      update crm_storage_containers set account_id = v_acct where id = v_id; perform crm_storage_audit(v_acct, me.name, 'Container '''||c.number||''' added.');
    else
      v_acct := c.account_id; update crm_storage_containers set account_id = null where id = v_id;
      if v_acct is not null then perform crm_storage_audit(v_acct, me.name, 'Container '''||c.number||''' removed.'); end if;
    end if;
    perform crm_storage_recalc(v_acct); return jsonb_build_object('ok',true);

  elsif action = 'containers_import' then
    if me.role <> 'admin' then raise exception 'Only an admin can import containers.'; end if;
    dry := coalesce((p->>'dry_run')::boolean,false); whs := crm_storage_cfg_list('warehouses','/settings/warehouses'); lab := crm_storage_labels();
    for r in select * from jsonb_array_elements(coalesce(p->'rows','[]')) loop
      nm := trim(coalesce(r->>'number',r->>'container number','')); ty := trim(coalesce(r->>'type',r->>'container type','')); zn := trim(coalesce(r->>'zone',''));
      wh := trim(coalesce(nullif(trim(r->>'warehouse'),''), (select x->>'name' from jsonb_array_elements(whs) x order by coalesce((x->>'isDefault')::boolean,false) desc limit 1),''));
      begin
        if nm = '' then raise exception 'Number is missing'; end if;
        if ty = '' then raise exception 'Type is missing'; end if;
        if lower(nm) = any(seen) or exists (select 1 from crm_storage_containers where lower(number)=lower(nm)) then raise exception 'this number is already used'; end if;
        select x->>'name' into wh from jsonb_array_elements(whs) x where lower(trim(x->>'name')) = lower(wh); if wh is null then raise exception 'the warehouse is not in Settings'; end if;
        seen := seen || lower(nm);
        if not dry then
          perform crm_storage_cfg_add('container-types','/settings/container-types',jsonb_build_object('name',ty));
          if zn <> '' then perform crm_storage_cfg_add('zones','/settings/zones',jsonb_build_object('name',zn,'warehouseId',(select x->>'id' from jsonb_array_elements(whs) x where x->>'name' = wh limit 1))); end if;
          insert into crm_storage_containers(number,ctype,warehouse,zone,x,y,z,location) values (nm,ty,wh,nullif(zn,''),nullif(trim(coalesce(r->>'x',r->>lower(lab->>'xLabel'))),''),nullif(trim(coalesce(r->>'y',r->>lower(lab->>'yLabel'))),''),nullif(trim(coalesce(r->>'z',r->>lower(lab->>'zLabel'))),''),
            crm_storage_loc(nullif(trim(coalesce(r->>'x',r->>lower(lab->>'xLabel'))),''),nullif(trim(coalesce(r->>'y',r->>lower(lab->>'yLabel'))),''),nullif(trim(coalesce(r->>'z',r->>lower(lab->>'zLabel'))),'')));
        end if;
        made := made + 1;
      exception when others then skipped := skipped || jsonb_build_object('name',coalesce(nullif(nm,''),'(no number)'),'why',sqlerrm); end;
    end loop;
    return jsonb_build_object('created',made,'skipped',skipped,'dry_run',dry,'types',(select value from crm_settings where key='smx:storage/container-types'),'zones',(select value from crm_settings where key='smx:storage/zones'));

  elsif action = 'dismiss' then
    insert into crm_storage_dismiss(opp_id,by_name) values (v_id,me.name) on conflict do nothing; return jsonb_build_object('ok',true);
  elsif action = 'undismiss' then
    delete from crm_storage_dismiss where opp_id = v_id; return jsonb_build_object('ok',true);

  elsif action = 'file_add' then
    if coalesce(p->'file'->>'path','') not like 'storage/%' or p->'file'->>'path' like '%..%' then raise exception 'Bad file path'; end if;
    update crm_storage_accounts set files = files || jsonb_build_array(jsonb_build_object('path',p->'file'->>'path','name',left(coalesce(p->'file'->>'name','file'),200),'size',crm_storage_num(p->'file'->>'size'),'type',left(coalesce(p->'file'->>'type',''),100),'at',now(),'by',me.name)),
      audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','File added: '||left(coalesce(p->'file'->>'name','file'),200))) where id = v_id;
    if not found then raise exception 'Storage account not found'; end if;
    return jsonb_build_object('ok',true,'files',(select files from crm_storage_accounts where id = v_id));
  elsif action = 'file_remove' then
    update crm_storage_accounts set audit = audit || (select coalesce(jsonb_agg(jsonb_build_object('at',now(),'by',me.name,'text','File removed: '||(f->>'name'))),'[]') from jsonb_array_elements(files) f where f->>'path' = p->>'path'),
      files = (select coalesce(jsonb_agg(f),'[]') from jsonb_array_elements(files) f where f->>'path' is distinct from p->>'path') where id = v_id;
    return jsonb_build_object('ok',true,'files',(select files from crm_storage_accounts where id = v_id));

  elsif action = 'next_contact' then -- what the Close window and the outbound job need to know
    select * into a from crm_storage_accounts where id = v_id; if not found then raise exception 'Storage account not found'; end if;
    return jsonb_build_object('open_requests',(select count(*) from crm_storage_releases x where x.account_id = v_id and x.status in ('New','Scheduled','Moved to Opp')),
      'overdue',(select coalesce(jsonb_agg(jsonb_build_object('inv_no',i.inv_no,'due',i.due,'balance',i.balance) order by i.due),'[]') from crm_storage_invoices i where i.account_id = v_id and i.status='Unpaid' and i.balance > 0 and i.due < today));
  end if;
  raise exception 'Unknown storage action %', action;
end $function$;
revoke all on function crm_storage_ui(text,jsonb) from public, anon;
grant execute on function crm_storage_ui(text,jsonb) to authenticated, service_role;

/* ---------- inventory and release requests (old calls keep working) ---------- */
create or replace function crm_storage_inv(action text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public','extensions' as $function$
#variable_conflict use_column
declare
  me public.crm_users := crm_storage_me(p);
  today date := (now() at time zone 'America/Los_Angeles')::date;
  v_id uuid := nullif(p->>'id','')::uuid; v_item uuid := nullif(p->>'item_id','')::uuid; v_rel uuid := nullif(p->>'release_id','')::uuid; v_opp uuid := nullif(p->>'opp_id','')::uuid;
  a crm_storage_accounts; rl crm_storage_releases; i crm_storage_items; i2 crm_storage_items; c crm_storage_containers; o crm_opportunities; n int; k int; x jsonb; rm jsonb; it jsonb; ids uuid[]; co jsonb; t text; op text; key text; seen jsonb := '{}'; was text;
begin
  if action = 'items' then
    select * into a from crm_storage_accounts where id = v_id; if not found then raise exception 'Storage account not found'; end if;
    return jsonb_build_object(
      'items',(select coalesce(jsonb_agg(to_jsonb(i) order by i.item_no),'[]') from crm_storage_items i where i.account_id = v_id),
      'releases',(select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('no',a.acct_no||'-'||r.req_no,'opp',(select jsonb_build_object('id',o.id,'quote',o.quote_number,'status',o.status,'date',o.service_date) from crm_opportunities o where o.id = r.opp_id)) order by r.created_at desc),'[]') from crm_storage_releases r where r.account_id = v_id),
      'portal_token',a.portal_token,
      'job_inventory', exists(select 1 from crm_opportunities o where jsonb_typeof(o.estimate->'rooms')='array' and jsonb_array_length(o.estimate->'rooms')>0
         and (o.id = a.opp_id or (length(crm_digits(a.phones->0->>'number')) >= 7 and right(crm_digits(o.phone),10) = right(crm_digits(a.phones->0->>'number'),10)) or (coalesce(a.email,'') <> '' and lower(o.email) = lower(a.email)))));

  elsif action = 'item_save' then
    if nullif(trim(p->>'name'),'') is null then raise exception 'Enter the item name.'; end if;
    if length(coalesce(p->>'notes','')) > 500 then raise exception 'Notes can have up to 500 characters.'; end if;
    if v_item is null then
      perform 1 from crm_storage_accounts where id = v_id for update; if not found then raise exception 'Storage account not found'; end if;
      select coalesce(max(item_no),0)+1 into n from crm_storage_items where account_id = v_id;
      insert into crm_storage_items(account_id,item_no,name,created_by,entered_on,log) values (v_id,n,trim(p->>'name'),me.name,today,jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Item added.'))) returning id into v_item;
      perform crm_storage_audit(v_id, me.name, 'Item #'||n||' '||trim(p->>'name')||' added.');
    end if;
    select * into i from crm_storage_items where id = v_item for update; if not found then raise exception 'This item was removed.'; end if;
    if p ? 'container_id' and nullif(p->>'container_id','') is distinct from i.container_id::text then
      if nullif(p->>'container_id','') is not null then
        select * into c from crm_storage_containers where id = (p->>'container_id')::uuid for update; if not found then raise exception 'This container was deleted.'; end if;
        if c.account_id is not null and c.account_id <> i.account_id then raise exception 'Container % is used by another account.', c.number; end if;
        if c.account_id is null then update crm_storage_containers set account_id = i.account_id where id = c.id; perform crm_storage_audit(i.account_id, me.name, 'Container '''||c.number||''' added.'); perform crm_storage_recalc(i.account_id); end if;
      end if;
    end if;
    update crm_storage_items set name=trim(p->>'name'), room=nullif(p->>'room',''), qty=greatest(coalesce(nullif(p->>'qty','')::int,1),1), cuft=nullif(p->>'cuft','')::numeric,
      condition=coalesce(nullif(p->>'condition',''),'Good'), condition_notes=nullif(p->>'condition_notes',''),
      container_id=case when p ? 'container_id' then nullif(p->>'container_id','')::uuid else container_id end,
      container=case when p ? 'container_id' then case when nullif(p->>'container_id','') is null then nullif(p->>'container','') else coalesce(c.number,container) end when container_id is null then nullif(p->>'container','') else container end,
      location=case when p ? 'container_id' and nullif(p->>'container_id','') is not null then coalesce(c.location, case when c.id is null then location end) when container_id is null or p ? 'container_id' then nullif(p->>'location','') else location end,
      zone=case when p ? 'container_id' and nullif(p->>'container_id','') is not null then coalesce(c.zone, case when c.id is null then zone end) when p ? 'zone' then nullif(p->>'zone','') else zone end,
      tag=case when p ? 'tag' then nullif(p->>'tag','') else tag end, lot_no=case when p ? 'lot_no' then nullif(p->>'lot_no','') else lot_no end,
      description=case when p ? 'description' then nullif(p->>'description','') else description end, weight=case when p ? 'weight' then nullif(p->>'weight','')::numeric else weight end,
      packing_type=case when p ? 'packing_type' then nullif(p->>'packing_type','') else packing_type end, notes=case when p ? 'notes' then nullif(p->>'notes','') else notes end,
      tags=case when jsonb_typeof(p->'tags')='array' then p->'tags' else tags end, updated_at=now()
    where id = v_item returning * into i2;
    -- what changed, for the Activity Log and the account's audit history
    select string_agg(upper(left(z.lbl,1))||substr(z.lbl,2)||': '||coalesce(nullif(z.o,''),'blank')||' to '||coalesce(nullif(z.n,''),'blank'), '; ') into t from (values ('name',i.name,i2.name),('room',i.room,i2.room),('quantity',i.qty::text,i2.qty::text),('volume',i.cuft::text,i2.cuft::text),('weight',i.weight::text,i2.weight::text),
      ('condition',i.condition,i2.condition),('condition notes',i.condition_notes,i2.condition_notes),('container',i.container,i2.container),('location',i.location,i2.location),('zone',i.zone,i2.zone),('lot number',i.lot_no,i2.lot_no),('tag',i.tag,i2.tag),
      ('tags',(select string_agg(e,', ') from jsonb_array_elements_text(i.tags) e),(select string_agg(e,', ') from jsonb_array_elements_text(i2.tags) e)),('description',i.description,i2.description),('packing type',i.packing_type,i2.packing_type),('notes',i.notes,i2.notes)) z(lbl,o,n) where coalesce(z.o,'') <> coalesce(z.n,'');
    if t is not null and nullif(p->>'item_id','') is not null then
      update crm_storage_items set log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text',t)) where id = v_item;
      perform crm_storage_audit(i.account_id, me.name, 'Item #'||i.item_no||' '||i2.name||' changed. '||t);
    end if;
    if nullif(p->>'item_id','') is not null and nullif(p->>'status','') is not null and p->>'status' <> i.status then
      return crm_storage_inv('items_status', jsonb_build_object('id',i.account_id,'item_ids',jsonb_build_array(v_item),'status',p->>'status','by',p->>'by')) || jsonb_build_object('item_id',v_item);
    end if;
    return jsonb_build_object('ok',true,'item_id',v_item);

  elsif action = 'item_delete' then
    return crm_storage_inv('items_bulk', jsonb_build_object('id',(select account_id from crm_storage_items where id = v_item),'item_ids',jsonb_build_array(v_item),'op','remove','by',p->>'by'));

  elsif action = 'item_photos' then
    if exists (select 1 from jsonb_array_elements(coalesce(p->'photos','[]')) e where coalesce(e->>'path','') not like 'storage/%') then raise exception 'Bad photo path'; end if;
    select * into i from crm_storage_items where id = v_item; if not found then raise exception 'This item was removed.'; end if;
    n := jsonb_array_length(coalesce(p->'photos','[]')) - jsonb_array_length(i.photos);
    t := abs(n)||case when abs(n)=1 then ' photo ' else ' photos ' end||case when n >= 0 then 'added.' else 'removed.' end;
    update crm_storage_items set photos = coalesce(p->'photos','[]'), updated_at = now(), log = case when n = 0 then log else log || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text',t)) end where id = v_item;
    if n <> 0 then perform crm_storage_audit(i.account_id, me.name, 'Item #'||i.item_no||' '||i.name||': '||t); end if;
    return jsonb_build_object('ok',true);

  elsif action in ('damage_save','damage_delete') then
    select * into i from crm_storage_items where id = v_item for update; if not found then raise exception 'This item was removed.'; end if;
    if i.status <> 'In storage' then raise exception 'Damage can only be changed while the item is In Storage.'; end if;
    if action = 'damage_delete' then
      update crm_storage_items set damages = (select coalesce(jsonb_agg(d),'[]') from jsonb_array_elements(damages) d where d->>'id' is distinct from p->>'damage_id') where id = v_item; t := 'Damage deleted.';
    else
      if coalesce(jsonb_array_length(p->'types'),0) = 0 then raise exception 'Choose at least one damage type.'; end if;
      if length(coalesce(p->>'text','')) > 500 then raise exception 'The description can have up to 500 characters.'; end if;
      t := (select string_agg(e,', ') from jsonb_array_elements_text(p->'types') e);
      x := jsonb_build_object('id',coalesce(nullif(p->>'damage_id',''),substr(md5(random()::text||clock_timestamp()::text),1,10)),'types',p->'types','locations',coalesce(p->'locations','[]'),'text',nullif(trim(p->>'text'),''),'at',now(),'by',me.name);
      if nullif(p->>'damage_id','') is not null then update crm_storage_items set damages = (select coalesce(jsonb_agg(case when d->>'id' = p->>'damage_id' then x else d end),'[]') from jsonb_array_elements(damages) d) where id = v_item; t := 'Damage changed: '||t||'.';
      else update crm_storage_items set damages = damages || jsonb_build_array(x) where id = v_item; t := 'Damage added: '||t||'.'; end if;
    end if;
    update crm_storage_items set updated_at=now(), log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text',t)) where id = v_item;
    perform crm_storage_audit(i.account_id, me.name, 'Item #'||i.item_no||' '||i.name||': '||t);
    return jsonb_build_object('ok',true);

  elsif action = 'items_bulk' then
    op := p->>'op'; select * into a from crm_storage_accounts where id = v_id for update; if not found then raise exception 'Storage account not found'; end if;
    ids := array(select z.id from crm_storage_items z where z.account_id = v_id and z.id::text in (select jsonb_array_elements_text(coalesce(p->'item_ids','[]'))));
    n := coalesce(array_length(ids,1),0); if n = 0 then raise exception 'Choose at least one item.'; end if;
    if op = 'remove' then
      select string_agg('#'||item_no||' '||name,', ' order by item_no) into t from crm_storage_items where id = any(ids) and (status <> 'In storage' or exists (select 1 from crm_storage_releases r where r.account_id = v_id and r.status in ('New','Scheduled','Moved to Opp') and r.item_ids ? crm_storage_items.id::text));
      if t is not null then raise exception 'Only items that are In Storage and not on a release request can be removed: %', t; end if;
      select string_agg('#'||item_no||' '||name,', ' order by item_no) into t from crm_storage_items where id = any(ids);
      update crm_storage_accounts set oversized = (select coalesce(jsonb_agg(z),'[]') from jsonb_array_elements(oversized) z where z->>'item_id' is null or not ((z->>'item_id') = any(ids::text[]))) where id = v_id;
      delete from crm_storage_items where id = any(ids);
      perform crm_storage_recalc(v_id); perform crm_storage_audit(v_id, me.name, case when n=1 then 'Item removed: ' else n||' items removed: ' end||left(t,900));
    elsif op = 'container_set' then
      select * into c from crm_storage_containers where id = nullif(p->>'container_id','')::uuid for update; if not found then raise exception 'Choose a container.'; end if;
      if c.account_id is not null and c.account_id <> v_id then raise exception 'Container % is used by another account.', c.number; end if;
      if exists (select 1 from crm_storage_items where id = any(ids) and status = 'Released') then raise exception 'Released items cannot go in a container.'; end if;
      if c.account_id is null then update crm_storage_containers set account_id = v_id where id = c.id; perform crm_storage_audit(v_id, me.name, 'Container '''||c.number||''' added.'); perform crm_storage_recalc(v_id); end if;
      update crm_storage_items set container_id=c.id, container=c.number, location=c.location, zone=coalesce(c.zone,zone), updated_at=now(), log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Put in container '||c.number||'.')) where id = any(ids);
      perform crm_storage_audit(v_id, me.name, n||' item'||case when n=1 then '' else 's' end||' put in container '||c.number||'.');
    elsif op = 'container_clear' then
      update crm_storage_items set log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Taken out of container '||coalesce(container,'')||'.')), container_id=null, container=null, location=null, zone=null, updated_at=now() where id = any(ids) and (container_id is not null or container is not null);
      perform crm_storage_audit(v_id, me.name, n||' item'||case when n=1 then '' else 's' end||' taken out of their container.');
    elsif op in ('oversize','unoversize') then
      if op = 'oversize' and nullif(trim(p->>'name'),'') is null then raise exception 'Choose the oversized item type.'; end if;
      if op = 'oversize' and exists (select 1 from crm_storage_items where id = any(ids) and status = 'Released') then raise exception 'Released items cannot be marked as oversized.'; end if;
      update crm_storage_accounts set oversized = (select coalesce(jsonb_agg(z),'[]') from jsonb_array_elements(oversized) z where z->>'item_id' is null or not ((z->>'item_id') = any(ids::text[]))) where id = v_id;
      if op = 'oversize' then
        x := jsonb_build_object('name',trim(p->>'name'),'fee',coalesce(crm_storage_num(p->>'fee'),0),'zone',nullif(p->>'zone',''));
        update crm_storage_accounts set oversized = oversized || (select coalesce(jsonb_agg(jsonb_build_object('item',x->>'name','fee',x->'fee','qty',z.qty,'zone',coalesce(x->>'zone',z.zone,''),'item_id',z.id) order by z.item_no),'[]') from crm_storage_items z where z.id = any(ids)) where id = v_id;
        update crm_storage_items set oversized = x, zone = coalesce(x->>'zone',zone), updated_at=now(), log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Marked as oversized: '||(x->>'name')||', $'||to_char((x->>'fee')::numeric,'FM999,990.00')||' a month.')) where id = any(ids);
      else update crm_storage_items set oversized = null, updated_at=now(), log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Oversized mark removed.')) where id = any(ids) and oversized is not null; end if;
      perform crm_storage_recalc(v_id);
      perform crm_storage_audit(v_id, me.name, n||' item'||case when n=1 then '' else 's' end||case when op='oversize' then ' marked as oversized ('||(x->>'name')||').' else ' unmarked as oversized.' end||' Monthly total: $'||to_char(coalesce(a.monthly_total,0),'FM999,990.00')||' to $'||to_char((select coalesce(monthly_total,0) from crm_storage_accounts where id=v_id),'FM999,990.00')||'.');
    elsif op in ('tags_add','tags_clear') then
      if op = 'tags_add' and coalesce(jsonb_array_length(p->'tags'),0) = 0 then raise exception 'Choose at least one tag.'; end if;
      t := (select string_agg(e,', ') from jsonb_array_elements_text(coalesce(p->'tags','[]')) e);
      update crm_storage_items set tags = case when op='tags_clear' then '[]'::jsonb else tags || (select coalesce(jsonb_agg(e),'[]') from jsonb_array_elements(p->'tags') e where not tags @> jsonb_build_array(e)) end, updated_at=now(),
        log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text',case when op='tags_clear' then 'Tags cleared.' else 'Tags added: '||t||'.' end)) where id = any(ids);
      perform crm_storage_audit(v_id, me.name, case when op='tags_clear' then 'Tags cleared on ' else 'Tags '||t||' added to ' end||n||' item'||case when n=1 then '' else 's' end||'.');
    else raise exception 'Unknown choice'; end if;
    return jsonb_build_object('ok',true,'count',n);

  elsif action = 'import_list' then -- jobs of this customer that have an item list, with what is on the account already
    select * into a from crm_storage_accounts where id = v_id; if not found then raise exception 'Storage account not found'; end if;
    return jsonb_build_object('jobs',(select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'quote_number',o.quote_number,'service_type',o.service_type,'service_date',o.service_date,'status',o.status,'linked',o.id = a.opp_id,
        'items',(select coalesce(jsonb_agg(jsonb_build_object('key',l.key,'room',l.room,'name',l.name,'qty',l.qty,'cuft',l.cuft,'imported',exists(select 1 from crm_storage_items s where s.account_id = a.id and s.src_opp = o.id and s.src_key = l.key)) order by l.ord),'[]') from crm_storage_job_items(o.estimate) l)) order by (o.id = a.opp_id) desc nulls last, o.service_date desc nulls last),'[]')
      from crm_opportunities o where jsonb_typeof(o.estimate->'rooms') = 'array' and exists (select 1 from crm_storage_job_items(o.estimate))
        and (o.id = a.opp_id or (length(crm_digits(a.phones->0->>'number')) >= 7 and right(crm_digits(o.phone),10) = right(crm_digits(a.phones->0->>'number'),10)) or (coalesce(a.email,'') <> '' and lower(o.email) = lower(a.email)))));

  elsif action = 'items_import' then
    select * into a from crm_storage_accounts where id = v_id for update; if not found then raise exception 'Storage account not found'; end if;
    select * into o from crm_opportunities where id = coalesce(v_opp, a.opp_id); if not found then raise exception 'Choose a job.'; end if;
    select coalesce(max(item_no),0) into n from crm_storage_items where account_id = v_id;
    with l as (select z.*, row_number() over (order by z.ord) rn from crm_storage_job_items(o.estimate) z where (jsonb_typeof(p->'keys') is distinct from 'array' or p->'keys' ? z.key)
        and not exists (select 1 from crm_storage_items s where s.account_id = v_id and s.src_opp = o.id and s.src_key = z.key)), ins as (
      insert into crm_storage_items(account_id,item_no,name,room,qty,cuft,created_by,entered_on,src_opp,src_key,log)
        select v_id, n + l.rn, l.name, l.room, l.qty, l.cuft, me.name, coalesce(a.date_in,today), o.id, l.key, jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Imported from job '||o.quote_number||'.')) from l returning 1)
    select count(*) into k from ins;
    if k > 0 then perform crm_storage_audit(v_id, me.name, k||' item'||case when k=1 then '' else 's' end||' imported from job '||o.quote_number||'.'); end if;
    return jsonb_build_object('ok',true,'added',k,'count',(select count(*) from crm_storage_items where account_id = v_id));

  elsif action = 'items_status' then
    ids := array(select (jsonb_array_elements_text(coalesce(p->'item_ids','[]')))::uuid); t := p->>'status';
    if t not in ('In storage','Release requested','Scheduled','In transit','Released') then raise exception 'Unknown item status'; end if;
    if t = 'Released' then n := crm_storage_items_out(v_id, ids, me.name, today);
      if n > 0 then perform crm_storage_audit(v_id, me.name, n||' item'||case when n=1 then '' else 's' end||' released.'); end if;
    else
      if t = 'In storage' and exists (select 1 from crm_storage_items z join crm_storage_releases r on r.account_id = z.account_id and r.status in ('New','Scheduled','Moved to Opp') and r.item_ids ? z.id::text where z.id = any(ids) and z.account_id = v_id and z.status <> 'Released')
        then raise exception 'An item is on an open release request. Cancel the request first.'; end if;
      update crm_storage_items set log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Status: '||status||' to '||t||'.')), status = t, released_at = null, updated_at = now() where account_id = v_id and id = any(ids) and status <> t;
      get diagnostics n = row_count; if n > 0 then perform crm_storage_audit(v_id, me.name, n||' item'||case when n=1 then '' else 's' end||' set to '||t||'.'); end if;
    end if;
    return jsonb_build_object('ok',true);

  elsif action = 'release_add' then
    select * into a from crm_storage_accounts where id = v_id for update; if not found then raise exception 'Storage account not found'; end if;
    if a.status = 'Closed' then raise exception 'This storage account is closed.'; end if;
    ids := array(select z.id from crm_storage_items z where z.account_id = v_id and (coalesce((p->>'all_items')::boolean,false) and z.status = 'In storage' or z.id::text in (select jsonb_array_elements_text(coalesce(p->'item_ids','[]')))) order by z.item_no);
    select string_agg('#'||item_no||' '||name,', ' order by item_no) into t from crm_storage_items where id = any(ids) and status <> 'In storage';
    if t is not null then raise exception 'These items are already released or on another request: %', t; end if;
    if coalesce(array_length(ids,1),0) = 0 then raise exception 'Choose at least one item that is In Storage.'; end if;
    if v_opp is not null then select * into o from crm_opportunities where id = v_opp; if not found then raise exception 'Job not found'; end if; end if;
    insert into crm_storage_releases(account_id,item_ids,all_items,wanted_date,delivery,address,contact_name,contact_phone,notes,source,opp_id,job_no,status,handled_by,handled_at)
      values (v_id,to_jsonb(ids),coalesce((p->>'all_items')::boolean,false),coalesce(nullif(p->>'wanted_date','')::date,o.service_date),nullif(p->>'delivery',''),nullif(p->>'address',''),nullif(p->>'contact_name',''),nullif(p->>'contact_phone',''),nullif(p->>'notes',''),'Office',
              o.id,o.quote_number::text,case when o.id is null then 'New' else 'Moved to Opp' end,case when o.id is not null then me.name end,case when o.id is not null then now() end) returning * into rl;
    t := a.acct_no||'-'||rl.req_no;
    update crm_storage_items set status=case when o.id is null then 'Release requested' else 'Scheduled' end, updated_at=now(), log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','On release request '||t||coalesce(', job '||o.quote_number,'')||'.')) where id = any(ids);
    perform crm_storage_audit(v_id, me.name, 'Release request '||t||' created for '||array_length(ids,1)||' item'||case when array_length(ids,1)=1 then '' else 's' end||coalesce(', job '||o.quote_number,'')||'.');
    return jsonb_build_object('ok',true,'id',rl.id,'no',t);

  elsif action = 'release_save' then
    select * into rl from crm_storage_releases where id = v_rel for update; if not found then raise exception 'Release request not found'; end if;
    select * into a from crm_storage_accounts where id = rl.account_id; was := rl.status; t := coalesce(nullif(p->>'status',''),rl.status);
    if t not in ('New','Scheduled','Moved to Opp','Completed','Cancelled') then raise exception 'Unknown request status'; end if;
    if was in ('Completed','Cancelled') and t <> was then raise exception 'This request is already %.', lower(was); end if;
    if v_opp is not null then select * into o from crm_opportunities where id = v_opp; if not found then raise exception 'Job not found'; end if; if t = 'New' then t := 'Moved to Opp'; end if;
    elsif nullif(p->>'job_no','') is not null then select * into o from crm_opportunities where quote_number::text = split_part(trim(p->>'job_no'),'-',1); if not found then raise exception 'No job % found.', p->>'job_no'; end if; end if;
    update crm_storage_releases set status = t, opp_id = coalesce(o.id, case when p ? 'job_no' then null else opp_id end),
      scheduled_date = case when p ? 'scheduled_date' then nullif(p->>'scheduled_date','')::date else scheduled_date end,
      staff_note = case when p ? 'staff_note' then nullif(p->>'staff_note','') else staff_note end,
      job_no = case when o.id is not null then o.quote_number::text when p ? 'job_no' then null else job_no end,
      cancelled_by = case when t = 'Cancelled' then coalesce(cancelled_by,me.name) end, cancelled_at = case when t = 'Cancelled' then coalesce(cancelled_at,now()) end,
      handled_by = me.name, handled_at = now() where id = v_rel returning * into rl;
    ids := array(select z.id from crm_storage_items z where z.account_id = rl.account_id and (rl.item_ids ? z.id::text or (rl.all_items and jsonb_array_length(rl.item_ids) = 0)));
    if t = 'Completed' then perform crm_storage_items_out(rl.account_id, ids, me.name, coalesce(rl.scheduled_date,today));
    elsif t = 'Cancelled' and was <> 'Cancelled' then perform crm_storage_release_free(rl.id, me.name);
    elsif t in ('Scheduled','Moved to Opp') then
      update crm_storage_items set status='Scheduled', updated_at=now(), log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Scheduled'||coalesce(' for '||to_char(rl.scheduled_date,'FMMM/FMDD/YYYY'),'')||coalesce(' on job '||rl.job_no,'')||'.')) where id = any(ids) and status in ('In storage','Release requested');
    end if;
    perform crm_storage_audit(rl.account_id, me.name, 'Release request '||a.acct_no||'-'||rl.req_no||case when was <> t then ': '||was||' to '||t else ' changed' end||coalesce(' for '||to_char(rl.scheduled_date,'FMMM/FMDD/YYYY'),'')||coalesce(', job '||rl.job_no,'')||'.');
    return jsonb_build_object('ok',true);

  elsif action = 'releases' then
    return jsonb_build_object('rows',(select coalesce(jsonb_agg(to_jsonb(z) order by z.created_at desc),'[]') from (
      select r.*, s.acct_no, s.customer_name, s.phones->0->>'number' phone,
             case when r.all_items and jsonb_array_length(r.item_ids) = 0 then (select count(*) from crm_storage_items i where i.account_id = r.account_id) else jsonb_array_length(r.item_ids) end item_count
        from crm_storage_releases r join crm_storage_accounts s on s.id = r.account_id
       where coalesce(p->>'view','open') = 'all' or r.status in ('New','Scheduled')) z));

  elsif action = 'portal_email' then
    select * into a from crm_storage_accounts where id = v_id;
    if coalesce(a.email,'') = '' then raise exception 'This account has no email address.'; end if;
    if coalesce(p->>'url','') not like 'https://%' then raise exception 'Open the CRM from its web address to send the storage page link.'; end if;
    select value into co from crm_settings where key='company';
    x := crm_mail_call(jsonb_build_object('to',a.email,'bcc',coalesce(co->>'email','info@elitefurnituremoving.com'),
      'subject',coalesce(crm_mail_ovr('storage_portal',jsonb_build_object('first_name',split_part(coalesce(a.customer_name,''),' ',1),'customer_name',coalesce(a.customer_name,''),'account_no',a.acct_no,'company','Elite Furniture Moving'))->>'subject','Your storage account with Elite Furniture Moving'),
      'html','<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:20px"><h2 style="color:#15803d">Elite Furniture Moving</h2><p>Hi '||split_part(coalesce(a.customer_name,''),' ',1)||',</p><p>'||coalesce(crm_mail_ovr('storage_portal',jsonb_build_object('first_name',split_part(coalesce(a.customer_name,''),' ',1),'customer_name',coalesce(a.customer_name,''),'account_no',a.acct_no,'company','Elite Furniture Moving'))->>'html','Here is the private page for your storage account '||a.acct_no||'. You can see your stored items with photos, view and pay invoices, and ask us to bring items back.')||'</p><p style="margin:22px 0"><a href="'||(p->>'url')||'" style="background:#15803d;color:#fff;text-decoration:none;padding:13px 22px;border-radius:6px;font-weight:bold">Open my storage page</a></p><p style="font-size:13px;color:#555">Please keep this link private. Questions? Call '||coalesce(co->>'phone','(619) 731-0745')||'.</p></div>',
      'text','Your storage page: '||(p->>'url')));
    if not coalesce((x->>'ok')::boolean,false) then raise exception 'The email did not send: %', coalesce(x->>'error','unknown'); end if;
    perform crm_storage_audit(a.id, me.name, 'Storage page link emailed to '||a.email);
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'Unknown inventory action %', action;
end $function$;

-- a job's item list (estimate rooms). The key stays the same between imports, so an item is never brought in twice.
create or replace function crm_storage_job_items(est jsonb) returns table(ord int, key text, room text, name text, qty int, cuft numeric) language sql immutable set search_path to 'public' as $function$
  with l as (select row_number() over (order by r.o, i.o)::int ord, r.v->>'name' room, trim(i.v->>'n') name, greatest(round(crm_storage_num(i.v->>'q')),1)::int qty, crm_storage_num(i.v->>'c') cuft
      from jsonb_array_elements(case when jsonb_typeof(est->'rooms')='array' then est->'rooms' else '[]'::jsonb end) with ordinality r(v,o),
           jsonb_array_elements(case when jsonb_typeof(r.v->'items')='array' then r.v->'items' else '[]'::jsonb end) with ordinality i(v,o)
     where coalesce(crm_storage_num(i.v->>'q'),0) > 0 and coalesce(trim(i.v->>'n'),'') <> '')
  select ord, lower(coalesce(room,'')||'|'||name)||'|'||row_number() over (partition by lower(coalesce(room,'')), lower(name) order by ord), room, name, qty, cuft from l $function$;
revoke all on function crm_storage_job_items(jsonb), crm_storage_date(text), crm_storage_num(text), crm_storage_yes(text) from public, anon, authenticated;
revoke all on function crm_storage_inv(text,jsonb) from public, anon;
grant execute on function crm_storage_inv(text,jsonb) to authenticated, service_role;

/* ---------- the customer's storage page ---------- */
create or replace function crm_storage_portal_core(token uuid, action text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public','extensions' as $function$
#variable_conflict use_column
declare
  a crm_storage_accounts; co jsonb; today date := (now() at time zone 'America/Los_Angeles')::date; rl crm_storage_releases; show_log boolean;
  v_inv uuid := nullif(p->>'invoice_id','')::uuid; ids uuid[]; ret text := nullif(p->>'return',''); n int; names text;
begin
  select * into a from crm_storage_accounts where portal_token = token;
  if not found then raise exception 'This link is not valid. Please call us at (619) 731-0745.'; end if;
  select value into co from crm_settings where key='company';

  if action = 'get' then
    -- Settings > Customer Portal > "Show Item-Level Activity Log"
    show_log := coalesce((select (value->'/settings/customer-portal/common'->>'showInventoryItemActivityLog')::boolean from crm_settings where key='smx:customer-portal-common'),
      (select (data->'data'->'/settings/customer-portal/common'->>'showInventoryItemActivityLog')::boolean from sm_reference where kind='sms' and key='page:customer-portal-common'), false);
    return jsonb_build_object(
      'account', jsonb_build_object('acct_no',a.acct_no,'customer_name',a.customer_name,'status',a.status,'date_in',a.date_in,'monthly_total',a.monthly_total,
         'next_invoice',case when a.status='Active' then a.next_invoice end,'card_on_file',case when a.stripe_pm is not null then a.card_on_file end,
         'auto_collect',a.auto_collect,'storage_type',a.storage_type,'warehouse',a.warehouse),
      'items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'item_no',i.item_no,'name',i.name,'room',i.room,'qty',i.qty,'condition',i.condition,
                 'condition_notes',i.condition_notes,'status',i.status,'released_at',i.released_at,'photos',jsonb_array_length(i.photos),
                 'tags',i.tags,'cuft',i.cuft,'weight',i.weight,'description',i.description,'packing_type',i.packing_type,'notes',i.notes,'entered_on',coalesce(i.entered_on,i.created_at::date),
                 'damages',(select coalesce(jsonb_agg(jsonb_build_object('types',d->'types','locations',d->'locations','text',d->>'text')),'[]') from jsonb_array_elements(i.damages) d),
                 'log',case when show_log then (select coalesce(jsonb_agg(jsonb_build_object('at',l->>'at','text',l->>'text')),'[]') from jsonb_array_elements(i.log) l where l->>'text' ~ '^(Item added|Imported|Status|Released|Release request|On release|Scheduled|Put in container|Taken out|Damage|[0-9]+ photo)') end) order by i.item_no),'[]')
                 from crm_storage_items i where i.account_id = a.id),
      'invoices',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'inv_no',i.inv_no,'invoiced',i.invoiced,'due',i.due,'status',i.status,'amount',i.amount,
                 'balance',i.balance,'lines',i.lines,'period_from',i.period_from,'period_to',i.period_to,'paid_on',i.paid_on) order by i.invoiced desc, i.inv_no desc),'[]')
                 from crm_storage_invoices i where i.account_id = a.id and i.status <> 'Void'),
      'releases',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'no',a.acct_no||'-'||r.req_no,'created_at',r.created_at,'wanted_date',r.wanted_date,'delivery',r.delivery,'status',r.status,
                 'scheduled_date',r.scheduled_date,'all_items',r.all_items,'count',jsonb_array_length(r.item_ids),'item_ids',r.item_ids,'address',r.address,'notes',r.notes) order by r.created_at desc),'[]')
                 from crm_storage_releases r where r.account_id = a.id),
      'balance',(select coalesce(sum(balance),0) from crm_storage_invoices i where i.account_id = a.id and i.status='Unpaid'),
      'fee_pct',case when a.waive_card_fee then 0 else coalesce((select (value->>'card_fee_pct')::numeric from crm_settings where key='storage'),0) end,
      'company',jsonb_build_object('name',co->>'name','phone',co->>'phone','email',co->>'email','address',co->>'address'));

  elsif action = 'invoice_view' then
    update crm_storage_invoices set viewed_at = now() where id = v_inv and account_id = a.id and viewed_at is null;
    return jsonb_build_object('ok',true);

  elsif action in ('pay','card') then
    if ret is not null and not (ret like 'https://booking.elitefurnituremoving.com/%' or ret like 'https://dmytrotsepelev-tech.github.io/moving-crm/%'
         or (nullif(co->>'portal_base','') is not null and ret like (co->>'portal_base')||'%')) then ret := null; end if;
    perform set_config('crm.st_return', coalesce(ret,''), true);
    if action = 'card' then
      if a.status <> 'Active' then raise exception 'This storage account is closed.'; end if;
      return crm_storage_card_link(a.id, null, 'Customer (storage page)');
    end if;
    if v_inv is null then select id into v_inv from crm_storage_invoices where account_id = a.id and status='Unpaid' and balance > 0 order by inv_no limit 1; end if;
    if v_inv is null then raise exception 'Nothing is due right now.'; end if;
    return crm_storage_card_link(a.id, v_inv, 'Customer (storage page)');

  elsif action = 'release' then
    select * into a from crm_storage_accounts where id = a.id for update;
    if a.status <> 'Active' then raise exception 'This storage account is closed. Please call us.'; end if;
    if (select count(*) from crm_storage_releases where account_id = a.id and status in ('New','Scheduled','Moved to Opp')) >= 5 then
      raise exception 'You already have open requests. Please call us at % to change them.', coalesce(co->>'phone','(619) 731-0745'); end if;
    ids := array(select i.id from crm_storage_items i where i.account_id = a.id and i.status = 'In storage'
                  and (coalesce((p->>'all_items')::boolean,false) or i.id::text in (select jsonb_array_elements_text(coalesce(p->'item_ids','[]')))) order by i.item_no);
    if coalesce(array_length(ids,1),0) = 0 then raise exception 'Choose at least one item.'; end if;
    insert into crm_storage_releases(account_id,item_ids,all_items,wanted_date,delivery,address,contact_name,contact_phone,notes,source)
      values (a.id, to_jsonb(ids), coalesce((p->>'all_items')::boolean,false), nullif(p->>'wanted_date','')::date,
              case when p->>'delivery' in ('Pick up at warehouse','Pickup') then 'Pick up at warehouse' else 'Deliver' end,
              left(nullif(p->>'address',''),300), left(nullif(p->>'contact_name',''),120), left(nullif(p->>'contact_phone',''),40), left(nullif(p->>'notes',''),1000), 'Portal') returning * into rl;
    update crm_storage_items set status='Release requested', updated_at=now(), log = log || jsonb_build_array(jsonb_build_object('at',now(),'by','Customer','text','On release request '||a.acct_no||'-'||rl.req_no||'.')) where id = any(ids);
    select count(*), string_agg(name,', ') into n, names from crm_storage_items where id = any(ids);
    perform crm_storage_audit(a.id, 'Customer', 'Release request '||a.acct_no||'-'||rl.req_no||' made online for '||n||' item(s).');
    begin
      perform crm_mail_call(jsonb_build_object('to',coalesce(co->>'email','info@elitefurnituremoving.com'),
        'subject','Storage release request – '||a.acct_no||' '||coalesce(a.customer_name,''),
        'html','<p><b>'||coalesce(a.customer_name,'')||'</b> ('||a.acct_no||') asked to get '||n||' item(s) out of storage. Request '||a.acct_no||'-'||rl.req_no||'.</p><p>Wanted date: '||coalesce(p->>'wanted_date','not given')||'<br>How: '||rl.delivery||'<br>Address: '||coalesce(rl.address,'')||'<br>Phone: '||coalesce(rl.contact_phone,'')||'<br>Notes: '||coalesce(rl.notes,'')||'</p><p>Items: '||left(coalesce(names,''),1500)||'</p><p>Open Storage in the CRM to schedule it.</p>',
        'text',coalesce(a.customer_name,'')||' asked to release '||n||' storage item(s).'));
    exception when others then null; end;
    return jsonb_build_object('ok',true,'no',a.acct_no||'-'||rl.req_no);

  elsif action = 'release_cancel' then -- the customer, only while the office has not started on it
    select * into rl from crm_storage_releases where id = nullif(p->>'release_id','')::uuid and account_id = a.id for update;
    if not found then raise exception 'We could not find this request.'; end if;
    if rl.status = 'Cancelled' then return jsonb_build_object('ok',true); end if;
    if rl.status <> 'New' then raise exception 'We are already working on this request. Please call us at % to change it.', coalesce(co->>'phone','(619) 731-0745'); end if;
    update crm_storage_releases set status='Cancelled', cancelled_by='Customer', cancelled_at=now() where id = rl.id;
    perform crm_storage_release_free(rl.id, 'Customer');
    perform crm_storage_audit(a.id, 'Customer', 'Release request '||a.acct_no||'-'||rl.req_no||' cancelled online by the customer.');
    begin
      perform crm_mail_call(jsonb_build_object('to',coalesce(co->>'email','info@elitefurnituremoving.com'),'subject','Storage release request cancelled – '||a.acct_no||'-'||rl.req_no||' '||coalesce(a.customer_name,''),
        'html','<p><b>'||coalesce(a.customer_name,'')||'</b> cancelled storage release request '||a.acct_no||'-'||rl.req_no||' on their storage page.</p>','text',coalesce(a.customer_name,'')||' cancelled storage release request '||a.acct_no||'-'||rl.req_no||'.'));
    exception when others then null; end;
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'Unknown action';
end $function$;
revoke all on function crm_storage_portal_core(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function crm_storage_portal_core(uuid,text,jsonb) to service_role;

/* ---------- Settings > Storage -> storage screens: "Credit" is always in the discount list ---------- */
create or replace function crm_storage_sync_settings() returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare wh jsonb := crm_storage_cfg_list('warehouses','/settings/warehouses'); d jsonb; rfull jsonb; com jsonb; patch jsonb := '{}'::jsonb; l jsonb; r record;
begin
  select x into d from jsonb_array_elements(wh) x order by coalesce((x->>'isDefault')::boolean,false) desc limit 1;
  if jsonb_array_length(wh) > 0 then
    patch := patch || jsonb_build_object('warehouses',(select jsonb_agg(x->>'name' order by coalesce((x->>'isDefault')::boolean,false) desc) from jsonb_array_elements(wh) x));
  end if;
  for r in select * from (values ('zones','/settings/zones','zones'),('container-types','/settings/container-types','container_types'),('oversized-items','/settings/oversized-items','oversized_items'),('storage-discounts','/settings/storage-discounts','discounts')) t(route,path,k) loop
    l := crm_storage_names(crm_storage_cfg_list(r.route, r.path));
    if r.k = 'discounts' and not l ? 'Credit' then l := l || '["Credit"]'::jsonb; end if;
    if jsonb_array_length(l) > 0 then patch := patch || jsonb_build_object(r.k, l); end if;
  end loop;
  patch := patch || jsonb_build_object('inventory_tags', crm_storage_names(crm_storage_cfg_list('inventory-tags','/settings/inventory-tags')));
  select data into rfull from sm_reference where kind='sms' and key='storage:rates';
  patch := patch || jsonb_build_object('rate_presets', coalesce((select jsonb_agg(coalesce((select z from jsonb_array_elements(coalesce(rfull->'rates','[]'::jsonb)) z where z->>'id' = x->>'id'),'{}'::jsonb) || x)
              from jsonb_array_elements(crm_storage_cfg_list('storage-rates','/settings/storage-rates')) x),'[]'::jsonb), 'default_rate', d->>'defaultTariffId');
  if d is not null then
    patch := patch || jsonb_build_object(
      'late_fee', case when d->>'lateFeeType'='Percentage' then 0 else coalesce(nullif(d->>'lateFeeAmount','')::numeric,0) end,
      'late_fee_pct', case when d->>'lateFeeType'='Percentage' then coalesce(nullif(d->>'lateFeeAmount','')::numeric,0) else 0 end,
      'late_fee_days', coalesce(nullif(d->>'lateFeeThresholdInDays','')::int,10));
  end if;
  com := coalesce((select value from crm_settings where key='smx:storage/common'), (select data->'data'->'/settings/storage/common' from sm_reference where kind='sms' and key='page:storage/common'), '{}'::jsonb);
  patch := patch || jsonb_build_object('auto_apply', coalesce((com->>'autoApplyStoragePaymentsToNewInvoices')::boolean,false));
  if com ? 'cardFeePct' then patch := patch || jsonb_build_object('card_fee_pct', coalesce(nullif(com->>'cardFeePct','')::numeric,0)); end if;
  if com ? 'sendReceipts' then patch := patch || jsonb_build_object('send_receipts', coalesce((com->>'sendReceipts')::boolean,true)); end if;
  if com ? 'sendDeclined' then patch := patch || jsonb_build_object('send_declined', coalesce((com->>'sendDeclined')::boolean,true)); end if;
  if com ? 'portalCode' then patch := patch || jsonb_build_object('portal_code', coalesce((com->>'portalCode')::boolean,true)); end if;
  if jsonb_typeof(com->'emails')='object' then patch := patch || jsonb_build_object('emails', com->'emails'); end if;
  update crm_settings set value = value || patch where key='storage';
  return patch;
end $function$;
revoke all on function crm_storage_sync_settings() from public, anon, authenticated;
grant execute on function crm_storage_sync_settings() to service_role;
-- the list that is saved now
update crm_settings set value = jsonb_set(value,'{discounts}', (value->'discounts') || '["Credit"]'::jsonb) where key='storage' and jsonb_typeof(value->'discounts')='array' and not (value->'discounts') ? 'Credit';

/* ---------- account import with SmartMoving's columns (the earlier template still works) ---------- */
create or replace function crm_storage_import(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public','extensions' as $function$
#variable_conflict use_column
declare
  me public.crm_users := crm_storage_me(p); r jsonb; v_no text; a crm_storage_accounts; made int := 0; skipped jsonb := '[]'; today date := (now() at time zone 'America/Los_Angeles')::date;
  d_in date; d_next date; bal numeric; nm text; dry boolean := coalesce((p->>'dry_run')::boolean,false); store numeric; val numeric; bday int; phs jsonb; cs text[]; c text; k crm_storage_containers; wh text; opp record; seen text[] := '{}'; keys text[] := '{}'; em text; old_file boolean; ctype text;
begin
  if me.role <> 'admin' then raise exception 'Only an admin can import storage accounts.'; end if;
  ctype := coalesce(crm_storage_names(crm_storage_cfg_list('container-types','/settings/container-types'))->>0,'Vault');
  for r in select * from jsonb_array_elements(coalesce(p->'rows','[]')) loop
    begin
      nm := coalesce(nullif(trim(r->>'customer name'),''), nullif(trim(r->>'account name'),''), trim(coalesce(r->>'first name','')||' '||coalesce(r->>'last name','')));
      old_file := r ? 'monthly rate';
      d_in := crm_storage_date(coalesce(nullif(trim(r->>'move-in date'),''), nullif(trim(r->>'move in date'),''), r->>'start date'));
      if nm = '' then raise exception 'customer name is missing'; end if;
      if d_in is null then raise exception 'move-in date is missing or not a date'; end if;
      store := crm_storage_num(coalesce(nullif(trim(r->>'monthly storage'),''), r->>'monthly rate')); val := coalesce(crm_storage_num(r->>'monthly valuation'),0);
      if store is null then raise exception 'monthly storage is missing'; end if;
      if store < 0 or val < 0 then raise exception 'a monthly charge cannot be less than 0'; end if;
      wh := nullif(trim(r->>'warehouse'),'');
      if wh is null then wh := coalesce((select value->'warehouses'->>0 from crm_settings where key='storage'),'24/7 Secure Facility');
      elsif not old_file then
        select x->>'name' into wh from jsonb_array_elements(crm_storage_cfg_list('warehouses','/settings/warehouses')) x where lower(trim(x->>'name')) = lower(trim(r->>'warehouse'));
        if wh is null then raise exception 'warehouse % is not in Settings', r->>'warehouse'; end if;
      end if;
      cs := array(select distinct trim(x) from unnest(string_to_array(coalesce(nullif(trim(r->>'containers'),''), r->>'container number', ''),',')) x where trim(x) <> '');
      foreach c in array cs loop
        if lower(c) = any(seen) or exists (select 1 from crm_storage_containers k join crm_storage_accounts x on x.id = k.account_id where lower(k.number) = lower(c) and x.status <> 'Closed') then raise exception 'container % is already in use', c; end if;
      end loop;
      if exists (select 1 from crm_storage_accounts where lower(customer_name)=lower(nm) and date_in=d_in) or lower(nm)||d_in = any(keys) then raise exception 'already imported'; end if;
      bday := crm_storage_num(coalesce(nullif(trim(r->>'billing day of month'),''), nullif(trim(r->>'billing day'),'')))::int;
      if bday is not null and bday not between 1 and 31 then raise exception 'billing day of month must be 1 to 31'; end if;
      d_next := crm_storage_date(r->>'next bill date');
      bday := least(coalesce(bday, extract(day from coalesce(d_next,d_in))::int),28);
      -- never bill months that are already over: the next invoice is the next billing day after today
      if d_next is null or d_next <= today then d_next := crm_storage_first_bill(greatest(d_in,today),'fixed',bday); end if;
      if r->>'storage type' ~* 'perm' then null; elsif coalesce(trim(r->>'storage type'),'') <> '' and r->>'storage type' !~* '^\s*(sit|storage in transit)' then raise exception 'storage type must be SIT or Permanent'; end if;
      seen := seen || (select coalesce(array_agg(lower(x)),'{}') from unnest(cs) x); keys := keys || (lower(nm)||d_in);
      if dry then made := made + 1; continue; end if;
      em := nullif(trim(r->>'email'),'');
      select o.id, o.quote_number into opp from crm_opportunities o where em is not null and lower(o.email) = lower(em) and lower(trim(o.customer_name)) = lower(nm)
        order by (coalesce(o.service_type,'') ilike 'storage in%') desc, o.service_date desc nulls last limit 1;
      select 'S'||(coalesce(max(substring(acct_no from 2)::int),1000)+1) into v_no from crm_storage_accounts where acct_no ~ '^S\d+$';
      select coalesce(jsonb_agg(jsonb_build_object('number',crm_digits(z.v),'type',z.t) order by z.o),'[]') into phs from (values (1,'Mobile',coalesce(nullif(r->>'mobile phone',''),r->>'phone')),(2,'Home',r->>'home phone'),(3,'Other',r->>'other phone')) z(o,t,v) where crm_digits(z.v) <> '';
      insert into crm_storage_accounts(acct_no,status,customer_name,customer_type,phones,email,bill_address,bill_city,bill_state,bill_zip,opp_id,job_no,warehouse,storage_type,date_in,volume,weight,storage_method,storage_rate,valuation_method,valuation_rate,
          monthly_total,bill_day,bill_mode,prepay,next_invoice,auto_collect,auto_send,lots,imported,notes,created_by,audit)
      values (v_no,'Active',nm,case when crm_storage_yes(r->>'is commercial') then 'Commercial' else 'Residential' end,phs,em,nullif(trim(r->>'billing street'),''),nullif(trim(r->>'billing city'),''),nullif(trim(r->>'billing state'),''),nullif(trim(r->>'billing zip'),''),
          opp.id,opp.quote_number::text,wh,case when r->>'storage type' ~* 'perm' then 'Permanent' else 'SIT' end,d_in,crm_storage_num(r->>'volume'),crm_storage_num(r->>'weight'),'By Flat Rate',store,case when val > 0 then 'By Flat Rate' end,val,
          store+val,bday,'fixed',case when crm_storage_yes(r->>'is pre-pay') then 'Pre-Pay' else 'Post-Pay' end,d_next,crm_storage_yes(r->>'auto-charge'),case when old_file then true else crm_storage_yes(r->>'auto send invoice') end,
          case when nullif(trim(r->>'lot number'),'') is not null then jsonb_build_array(jsonb_build_object('number',trim(r->>'lot number'),'color',coalesce(trim(r->>'color'),''),'from',coalesce(trim(r->>'lot from'),''),'to',coalesce(trim(r->>'lot to'),''))) else '[]'::jsonb end,true,
          case when nullif(trim(r->>'notes'),'') is not null then jsonb_build_array(jsonb_build_object('by',me.name,'at',now(),'text',trim(r->>'notes'))) else '[]'::jsonb end,
          me.name, jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Account imported from file.')))
      returning * into a;
      foreach c in array cs loop
        select * into k from crm_storage_containers where lower(number)=lower(c) limit 1;
        if not found then insert into crm_storage_containers(number,ctype,warehouse,account_id) values (c,ctype,wh,a.id);
        else update crm_storage_containers set account_id=a.id where id=k.id; end if;
      end loop;
      bal := coalesce(crm_storage_num(r->>'balance due'),0);
      if bal > 0 then
        insert into crm_storage_invoices(inv_no,account_id,invoiced,due,period_from,period_to,status,amount,balance,lines)
        values (v_no||'-0001',a.id,today,today,null,null,'Unpaid',bal,bal,jsonb_build_array(jsonb_build_object('item','Opening balance (imported)','kind','other','price',bal,'units',1,'amount',bal)));
      elsif bal < 0 then -- the customer paid ahead: a credit, not a debt
        insert into crm_storage_payments(account_id,kind,description,status,paid_at,amount,unapplied,created_by) values (a.id,'Credit','Opening credit (imported)','Successful',today,-bal,-bal,me.name);
      end if;
      made := made + 1;
    exception when others then skipped := skipped || jsonb_build_object('name',coalesce(nm,''),'why',sqlerrm); end;
  end loop;
  return jsonb_build_object('created',made,'skipped',skipped,'dry_run',dry);
end $function$;
revoke all on function crm_storage_import(jsonb) from public, anon;
grant execute on function crm_storage_import(jsonb) to authenticated, service_role;

/* ---------- job page > Storage tab: lists come from our own Settings ---------- */
create or replace function crm_jobtabs(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; ok boolean; q text; oid text; st jsonb; job crm_opportunities; wh jsonb;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select exists(select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
      and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) into ok;
  if not ok then raise exception 'No access'; end if;
  q := nullif(p->>'quote','');
  oid := nullif(p->>'sm_id','');
  if oid is null and q is not null then
    select opportunity_id::text into oid from sm_opportunities where quote_number::text = q limit 1;
  end if;
  begin -- the Storage tab must never stop the other tabs from opening
    wh := crm_storage_cfg_list('warehouses','/settings/warehouses');
    st := jsonb_build_object('oversized',(select coalesce(jsonb_agg(x || jsonb_build_object('price',coalesce(x->'monthlyFee','0'::jsonb))),'[]') from jsonb_array_elements(crm_storage_cfg_list('oversized-items','/settings/oversized-items')) x),
      'discounts',crm_storage_cfg_list('storage-discounts','/settings/storage-discounts'),
      'storage_rates',coalesce((select value->'rate_presets' from crm_settings where key='storage'),'[]'::jsonb),
      'storage_containers',jsonb_build_object('total',(select count(*) from crm_storage_containers),'empty',(select count(*) from crm_storage_containers where account_id is null)));
    if jsonb_array_length(wh) > 0 then st := st || jsonb_build_object('warehouse_list',(select jsonb_agg(x order by coalesce((x->>'isDefault')::boolean,false) desc) from jsonb_array_elements(wh) x)); end if;
    if q is not null then
      select * into job from crm_opportunities where quote_number::text = q limit 1;
      st := st || jsonb_build_object('inbound',(select jsonb_build_object('quote',o.quote_number,'date',o.service_date) from crm_opportunities o
        where o.service_type ilike 'storage in%' and o.status not in ('lost','cancelled','bad_lead') and o.service_date is not null
          and (o.id = job.id or (length(crm_digits(job.phone)) >= 7 and right(crm_digits(o.phone),10) = right(crm_digits(job.phone),10)) or (coalesce(job.email,'') <> '' and lower(o.email) = lower(job.email)))
        order by (o.id = job.id) desc, o.service_date desc limit 1));
    end if;
  exception when others then st := '{}'::jsonb; end;
  return jsonb_build_object(
    'sm_id', oid,
    'files', (select data from sm_reference where kind='smj_files' and key=oid),
    'storage', (select data from sm_reference where kind='smj_storage' and key=oid),
    'claims', (select coalesce(jsonb_agg(data),'[]') from sm_reference where kind='smj_claims' and data->>'oppId'=oid),
    'warehouses', (select data from sm_reference where kind='smj_settings' and key='warehouses'),
    'settings', (select coalesce(jsonb_object_agg(key,data),'{}') from sm_reference where kind='smj_settings')
      || jsonb_build_object('move_sizes', coalesce((select data->'settings/move-sizes' from sm_reference where kind='sm_settings' and key='/settings/move-room-size'),'[]')) || coalesce(st,'{}'::jsonb)
  );
end $function$;
revoke all on function crm_jobtabs(jsonb) from public, anon;
grant execute on function crm_jobtabs(jsonb) to authenticated, service_role;
