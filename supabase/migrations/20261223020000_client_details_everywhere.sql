-- Client name / phone / email: change it once on the job and every stored copy follows (Daniel, Dec 22, 2026).
-- crm_opportunities is the source. Copies kept in other tables (tickets, claims, storage, payroll jobs, home lists,
-- Smart Moving copies) are updated in the same save, and later Smart Moving syncs cannot bring the old values back.
-- Signed records (signed_doc, signed_name, crm_signatures, crm_box_signs) are never touched.

create table if not exists public.crm_client_edits (
  opp_id uuid primary key references public.crm_opportunities(id) on delete cascade,
  sm_customer_id text,
  name text, phone text, email text,          -- null = never changed in the CRM
  at timestamptz not null default now()
);
alter table public.crm_client_edits enable row level security;
revoke all on public.crm_client_edits from anon, authenticated;
create index if not exists crm_client_edits_cust on public.crm_client_edits(sm_customer_id);

-- carries one change to every copy; o_* = values before the change
create or replace function public.crm_client_fanout(p_opp uuid, o_name text, o_phone text, o_email text)
returns void language plpgsql security definer set search_path to 'public' as $f$
declare r crm_opportunities; ids uuid[]; sib_ids uuid[]; sibs int[]; qs int[]; who text; msg text;
  op text := right(crm_digits(o_phone),10); cn boolean; cp boolean; ce boolean;
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
begin
  select * into r from crm_opportunities where id = p_opp;
  if not found then return; end if;
  cn := r.customer_name is not null and r.customer_name is distinct from o_name;
  cp := r.phone is not null and r.phone is distinct from o_phone;
  ce := r.email is not null and r.email is distinct from o_email;
  if not (cn or cp or ce) then return; end if;

  -- the same client's other jobs: same Smart Moving customer, or (no customer id) same old phone and same old name
  select array_agg(o.id) into ids
  from crm_opportunities o
  where o.id = r.id
     or (r.sm_customer_id is not null and o.sm_customer_id = r.sm_customer_id)
     or ((r.sm_customer_id is null or o.sm_customer_id is null) and length(op) = 10
         and right(crm_digits(o.phone),10) = op and lower(trim(o.customer_name)) = lower(trim(o_name)));

  -- remember the change first, so the guards below and later syncs keep it.
  -- a job of the client that already carries a different value of its own is left alone
  insert into crm_client_edits as e (opp_id, sm_customer_id, name, phone, email, at)
  select o.id, o.sm_customer_id,
    case when cn and (o.id = r.id or o.customer_name is null or lower(trim(o.customer_name)) = lower(trim(o_name))) then r.customer_name end,
    case when cp and (o.id = r.id or o.phone is null or right(crm_digits(o.phone),10) = op) then r.phone end,
    case when ce and (o.id = r.id or o.email is null or lower(trim(o.email)) = lower(trim(o_email))) then r.email end, clock_timestamp()
  from crm_opportunities o where o.id = any(ids)
  on conflict (opp_id) do update set sm_customer_id = excluded.sm_customer_id, name = coalesce(excluded.name, e.name),
    phone = coalesce(excluded.phone, e.phone), email = coalesce(excluded.email, e.email), at = excluded.at;

  with ch as (update crm_opportunities o set
    customer_name = coalesce(e.name, o.customer_name), phone = coalesce(e.phone, o.phone), email = coalesce(e.email, o.email)
  from crm_client_edits e
  where e.opp_id = o.id and o.id = any(ids) and o.id <> r.id
    and (coalesce(e.name, o.customer_name), coalesce(e.phone, o.phone), coalesce(e.email, o.email))
        is distinct from (o.customer_name, o.phone, o.email)
    returning o.id, o.quote_number)
  select array_agg(quote_number order by quote_number), array_agg(id) into sibs, sib_ids from ch;

  select array_agg(quote_number) into qs from crm_opportunities where id = any(ids) and (id = r.id or not cn or customer_name = r.customer_name);

  -- copies that belong to a job: only where they still hold the old value (or nothing)
  if cn then
    update crm_tickets set customer_name = r.customer_name where opp_id = any(ids) and (customer_name is null or lower(trim(customer_name)) = lower(trim(o_name)));
    update crm_claims set customer_name = r.customer_name where opp_id = any(ids) and (customer_name is null or lower(trim(customer_name)) = lower(trim(o_name)));
    update crm_claim_links set customer_name = r.customer_name where opp_id = any(ids) and (customer_name is null or lower(trim(customer_name)) = lower(trim(o_name)));
    update crm_ratings set customer_name = r.customer_name where opp_id = any(ids) and (customer_name is null or lower(trim(customer_name)) = lower(trim(o_name)));
    update crm_storage_accounts set customer_name = r.customer_name where opp_id = any(ids) and lower(trim(customer_name)) = lower(trim(o_name));
    update pay_jobs set customer_name = r.customer_name where quote_number = any(qs) and lower(trim(customer_name)) = lower(trim(o_name));
  end if;
  if cp then
    update crm_tickets set customer_phone = r.phone where opp_id = any(ids) and (customer_phone is null or (length(op) = 10 and right(crm_digits(customer_phone),10) = op));
    if length(op) = 10 then
      update crm_storage_accounts s set phones = (select jsonb_agg(case when right(crm_digits(x->>'number'),10) = op then x || jsonb_build_object('number', r.phone) else x end order by n)
          from jsonb_array_elements(s.phones) with ordinality t(x,n))
      where s.opp_id = any(ids) and jsonb_typeof(s.phones) = 'array'
        and exists (select 1 from jsonb_array_elements(s.phones) x where right(crm_digits(x->>'number'),10) = op);
    end if;
  end if;
  if ce then
    update crm_tickets set customer_email = r.email where opp_id = any(ids) and (customer_email is null or lower(trim(customer_email)) = lower(trim(o_email)));
    update crm_storage_accounts set email = r.email where opp_id = any(ids) and lower(trim(email)) = lower(trim(o_email));
  end if;

  -- copies of Smart Moving's lists: the guard triggers below put the CRM values in
  update crm_home_o set cust = cust where crm_id = any(select unnest(ids)::text);
  update sm_opp_list l set name = l.name from crm_opportunities o where o.id = any(ids) and l.sm_id = o.sm_opportunity_id;
  update sm_acct_jobs j set customer_name = j.customer_name from crm_opportunities o where o.id = any(ids) and j.opportunity_id = o.sm_opportunity_id;
  update sm_acct_balances b set row = b.row from crm_opportunities o where o.id = any(ids) and b.opportunity_id = o.sm_opportunity_id;
  if r.sm_customer_id is not null then update sm_cust_list set name = name where sm_id = r.sm_customer_id; end if;

  -- one line in the job's history
  select coalesce((select u.name from crm_users u join auth.users au on lower(au.email) = lower(u.email) where au.id = nullif(claims->>'sub','')::uuid limit 1), 'System') into who;
  msg := concat_ws('; ', case when cn then 'name: '||coalesce(o_name,'(blank)')||' → '||r.customer_name end,
    case when cp then 'phone: '||coalesce(o_phone,'(blank)')||' → '||r.phone end,
    case when ce then 'email: '||coalesce(o_email,'(blank)')||' → '||r.email end);
  insert into crm_activities(opp_id, kind, body, created_by)
  values (r.id, 'status', 'Customer details changed, '||msg||coalesce('. Also changed on this client''s other jobs: #'||array_to_string(sibs[1:20], ', #'), ''), who);
  insert into crm_activities(opp_id, kind, body, created_by)
  select x, 'status', 'Customer details changed on this client''s job #'||r.quote_number||', '||msg, who from unnest(sib_ids) x;
end $f$;

-- a Smart Moving sync never puts back a value that was changed in the CRM
create or replace function public.crm_client_keep() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare e crm_client_edits;
begin
  if NEW.imported and NEW.updated_at is not distinct from NEW.sm_synced_at then
    select * into e from crm_client_edits where opp_id = NEW.id;
    if found then
      NEW.customer_name := coalesce(e.name, NEW.customer_name);
      NEW.phone := coalesce(e.phone, NEW.phone);
      NEW.email := coalesce(e.email, NEW.email);
    end if;
  end if;
  return NEW;
end $f$;
drop trigger if exists crm_client_keep on public.crm_opportunities;
create trigger crm_client_keep before update of customer_name, phone, email on public.crm_opportunities for each row
  when (OLD.customer_name is distinct from NEW.customer_name or OLD.phone is distinct from NEW.phone or OLD.email is distinct from NEW.email)
  execute function public.crm_client_keep();

create or replace function public.crm_client_changed() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  if pg_trigger_depth() > 1 then return null; end if;                                                   -- the client's other jobs, already handled
  if NEW.imported and NEW.updated_at is not distinct from NEW.sm_synced_at then return null; end if;     -- a Smart Moving sync, not an edit
  if NEW.updated_at is not distinct from OLD.updated_at then return null; end if;                        -- background fill-in, not an edit
  if OLD.customer_name is null and OLD.phone is null and OLD.email is null then return null; end if;     -- a brand new record being filled in
  begin perform crm_client_fanout(NEW.id, OLD.customer_name, OLD.phone, OLD.email);
  exception when others then raise warning 'crm_client_fanout %: %', NEW.quote_number, sqlerrm; end;   -- a problem with a copy never blocks saving the job
  return null;
end $f$;
drop trigger if exists crm_client_changed on public.crm_opportunities;
create trigger crm_client_changed after update of customer_name, phone, email on public.crm_opportunities for each row
  when (OLD.customer_name is distinct from NEW.customer_name or OLD.phone is distinct from NEW.phone or OLD.email is distinct from NEW.email)
  execute function public.crm_client_changed();

-- copies of Smart Moving's lists show the CRM's details for changed clients, also after the next copy arrives
create or replace function public.crm_client_copy() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare e crm_client_edits;
begin
  if TG_TABLE_NAME = 'crm_home_o' then
    select x.* into e from crm_client_edits x where x.opp_id::text = NEW.crm_id;
    if e.name is not null then NEW.cust := e.name; end if;
  elsif TG_TABLE_NAME = 'sm_cust_list' then
    select (select x.name from crm_client_edits x where x.sm_customer_id = NEW.sm_id and x.name is not null order by x.at desc limit 1),
           (select x.phone from crm_client_edits x where x.sm_customer_id = NEW.sm_id and x.phone is not null order by x.at desc limit 1),
           (select x.email from crm_client_edits x where x.sm_customer_id = NEW.sm_id and x.email is not null order by x.at desc limit 1)
      into e.name, e.phone, e.email;
    NEW.name := coalesce(e.name, NEW.name); NEW.phone := coalesce(e.phone, NEW.phone); NEW.email := coalesce(e.email, NEW.email);
  elsif TG_TABLE_NAME = 'sm_opp_list' then
    select x.* into e from crm_opportunities o join crm_client_edits x on x.opp_id = o.id where o.sm_opportunity_id = NEW.sm_id limit 1;
    NEW.name := coalesce(e.name, NEW.name); NEW.phone := coalesce(e.phone, NEW.phone); NEW.email := coalesce(e.email, NEW.email);
  elsif TG_TABLE_NAME = 'sm_acct_jobs' then
    select x.* into e from crm_opportunities o join crm_client_edits x on x.opp_id = o.id where o.sm_opportunity_id = NEW.opportunity_id limit 1;
    if e.name is not null then
      NEW.customer_name := e.name;
      if NEW.row ? 'customerName' then NEW.row := jsonb_set(NEW.row, '{customerName}', to_jsonb(e.name)); end if;
    end if;
  elsif TG_TABLE_NAME = 'sm_acct_balances' then
    select x.* into e from crm_opportunities o join crm_client_edits x on x.opp_id = o.id where o.sm_opportunity_id = NEW.opportunity_id limit 1;
    if e.name is not null then NEW.row := jsonb_set(NEW.row, '{customerName}', to_jsonb(e.name)); end if;
  end if;
  return NEW;
end $f$;
do $d$ declare t text; begin
  foreach t in array array['crm_home_o','sm_cust_list','sm_opp_list','sm_acct_jobs','sm_acct_balances'] loop
    execute format('drop trigger if exists crm_client_copy on public.%I', t);
    execute format('create trigger crm_client_copy before insert or update on public.%I for each row execute function public.crm_client_copy()', t);
  end loop;
end $d$;

revoke execute on function public.crm_client_fanout(uuid,text,text,text), public.crm_client_keep(), public.crm_client_changed(), public.crm_client_copy() from public, anon, authenticated;

-- Smart Insights lead events: the CRM name first (it used Smart Moving's copy first)
do $d$ declare d text; a text; b text; begin
  select replace(pg_get_functiondef(p.oid), chr(13), '') into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'crm_insights';
  a := $q$coalesce(nullif(trim(s.data->'customer'->>'name'),''), nullif(trim(o.customer_name),'')$q$;
  b := $q$coalesce(nullif(trim(o.customer_name),''), nullif(trim(s.data->'customer'->>'name'),'')$q$;
  if position(a in d) > 0 then execute replace(d, a, b); end if;
end $d$;

-- names corrected in the CRM before this existed (#17292, #17306): bring their copies in line now
do $d$ declare x record; begin
  for x in select c.id, trim(o.customer_name) old, c.phone, c.email from crm_opportunities c join sm_opportunities o on o.opportunity_id = c.sm_opportunity_id
           where c.customer_name is not null and nullif(trim(o.customer_name),'') is not null and trim(o.customer_name) <> trim(c.customer_name)
             and c.updated_at is distinct from c.sm_synced_at
             and not exists (select 1 from crm_client_edits e where e.opp_id = c.id) loop
    perform crm_client_fanout(x.id, x.old, x.phone, x.email);
  end loop;
end $d$;
