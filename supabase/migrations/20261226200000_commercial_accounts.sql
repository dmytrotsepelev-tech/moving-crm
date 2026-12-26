-- Commercial accounts (Dec 26, 2026): one page per company that books many moves, like Smart Moving's accounts.
-- A job belongs to at most one account. Nothing on the job itself is changed; no message is sent from here.
create table if not exists public.crm_accounts(
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text,
  contact text, phone text, email text,
  billing_address text,
  terms_days int not null default 0 check (terms_days between 0 and 120),
  po_required boolean not null default false,
  rep text, note text,
  people jsonb not null default '[]',
  archived boolean not null default false,
  created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create unique index if not exists crm_accounts_name on public.crm_accounts(lower(name)) where not archived;
create table if not exists public.crm_account_jobs(
  opp_id uuid primary key references public.crm_opportunities(id) on delete cascade,
  account_id uuid not null references public.crm_accounts(id) on delete cascade,
  po text, added_by text, added_at timestamptz not null default now());
create index if not exists crm_account_jobs_acc on public.crm_account_jobs(account_id);
alter table public.crm_accounts enable row level security;
alter table public.crm_account_jobs enable row level security;
revoke all on public.crm_accounts, public.crm_account_jobs from anon, authenticated;

create or replace function public.crm_accounts(action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare me crm_users := crm_me(); a crm_accounts; v_id uuid := nullif(p->>'id','')::uuid; v_opp uuid := nullif(p->>'opp','')::uuid; n int; q text; dg text;
  today date := (now() at time zone 'America/Los_Angeles')::date; won text[] := array['booked','completed','closed'];
begin
  if action = 'for_opp' then
    return jsonb_build_object(
      'account', (select jsonb_build_object('id',c.id,'name',c.name,'terms',c.terms_days,'po_required',c.po_required,'po',j.po,'contact',c.contact,'phone',c.phone,'email',c.email)
                    from crm_account_jobs j join crm_accounts c on c.id=j.account_id where j.opp_id=v_opp),
      'names', (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) order by lower(name)),'[]') from crm_accounts where not archived));

  elsif action = 'list' then
    return jsonb_build_object('admin', me.role='admin', 'rows', (select coalesce(jsonb_agg(to_jsonb(z) order by lower(z.name)),'[]') from (
      select c.id, c.name, c.kind, c.contact, c.phone, c.email, c.terms_days, c.rep, c.archived,
        count(o.id) jobs, count(o.id) filter (where o.status='booked' and o.service_date>=today) upcoming, max(o.service_date) filter (where o.status = any(won)) last_move,
        coalesce(sum(coalesce(o.actual_total,o.est_total)) filter (where o.status = any(won)),0) revenue,
        coalesce(sum(greatest(coalesce(o.actual_total,o.est_total)-coalesce(o.payments_total,0),0)) filter (where o.status in ('completed','closed')),0) balance,
        coalesce(sum(greatest(coalesce(o.actual_total,o.est_total)-coalesce(o.payments_total,0),0)) filter (where o.status in ('completed','closed') and o.service_date + c.terms_days < today),0) overdue
      from crm_accounts c left join crm_account_jobs j on j.account_id=c.id left join crm_opportunities o on o.id=j.opp_id
      where c.archived = coalesce((p->>'archived')::boolean,false) group by c.id) z));

  elsif action = 'save' then
    q := left(trim(coalesce(p->>'name','')),120);
    if q = '' then raise exception 'Type the company name'; end if;
    if nullif(trim(coalesce(p->>'email','')),'') is not null and trim(p->>'email') !~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[A-Za-z]{2,}$' then raise exception 'That email address is not valid'; end if;
    if exists (select 1 from crm_accounts where lower(name)=lower(q) and not archived and id is distinct from v_id) then raise exception 'There is already an account with this name'; end if;
    if coalesce(p->>'terms','0') !~ '^\d{1,3}$' or coalesce(p->>'terms','0')::int > 120 then raise exception 'Choose the payment terms'; end if;
    if v_id is null then insert into crm_accounts(name,created_by) values (q,me.name) returning id into v_id; end if;
    update crm_accounts set name=q, kind=nullif(left(trim(coalesce(p->>'kind','')),60),''), contact=nullif(left(trim(coalesce(p->>'contact','')),120),''), phone=nullif(left(trim(coalesce(p->>'phone','')),30),''),
      email=nullif(lower(left(trim(coalesce(p->>'email','')),160)),''), billing_address=nullif(left(trim(coalesce(p->>'billing_address','')),300),''), terms_days=coalesce(nullif(p->>'terms',''),'0')::int,
      po_required=coalesce((p->>'po_required')::boolean,false), rep=nullif(left(trim(coalesce(p->>'rep','')),80),''), note=nullif(left(trim(coalesce(p->>'note','')),2000),''), updated_at=now()
     where id=v_id returning * into a;
    if not found then raise exception 'This account is not there any more'; end if;
    if v_opp is not null then perform crm_accounts('link', jsonb_build_object('id',v_id,'opps',jsonb_build_array(v_opp))); end if;

  elsif action = 'archive' then
    if me.role <> 'admin' then raise exception 'Only an admin can archive an account'; end if;
    update crm_accounts set archived=coalesce((p->>'on')::boolean,true), updated_at=now() where id=v_id;

  elsif action = 'find' then
    q := trim(coalesce(p->>'q','')); dg := crm_digits(q);
    if length(q) < 3 then return jsonb_build_object('rows','[]'::jsonb); end if;
    return jsonb_build_object('rows', (select coalesce(jsonb_agg(to_jsonb(z)),'[]') from (
      select o.id, o.quote_number q, o.customer_name as name, o.phone, o.status st, o.service_date sd, coalesce(o.actual_total,o.est_total) tot, c.name acc, (j.account_id is not distinct from v_id and v_id is not null) mine
      from crm_opportunities o left join crm_account_jobs j on j.opp_id=o.id left join crm_accounts c on c.id=j.account_id
      where strpos(lower(coalesce(o.customer_name,'')),lower(q))>0 or strpos(lower(coalesce(o.email,'')),lower(q))>0 or (q ~ '^#?\d{3,7}$' and o.quote_number::text=dg) or (length(dg)>=7 and strpos(crm_digits(o.phone),dg)>0)
      order by o.service_date desc nulls last, o.created_at desc limit 60) z));

  elsif action = 'link' then
    if not exists (select 1 from crm_accounts where id=v_id and not archived) then raise exception 'Choose the account'; end if;
    if jsonb_typeof(p->'opps') is distinct from 'array' or jsonb_array_length(p->'opps') not between 1 and 100 then raise exception 'Choose at least one job'; end if;
    insert into crm_account_jobs(opp_id,account_id,po,added_by)
      select o.id, v_id, nullif(left(trim(coalesce(p->>'po','')),60),''), me.name from crm_opportunities o where o.id in (select x::uuid from jsonb_array_elements_text(p->'opps') x)
      on conflict (opp_id) do update set account_id=excluded.account_id, po=coalesce(excluded.po, case when crm_account_jobs.account_id=excluded.account_id then crm_account_jobs.po end), added_by=excluded.added_by, added_at=now();
    get diagnostics n = row_count;
    if n = 0 then raise exception 'The job was not found'; end if;

  elsif action = 'po' then
    update crm_account_jobs set po=nullif(left(trim(coalesce(p->>'po','')),60),'') where opp_id=v_opp returning account_id into v_id;

  elsif action = 'unlink' then
    delete from crm_account_jobs where opp_id=v_opp returning account_id into v_id;

  elsif action = 'people' then
    if jsonb_typeof(p->'people') is distinct from 'array' or jsonb_array_length(p->'people') > 30 then raise exception 'Up to 30 contacts per account'; end if;
    update crm_accounts set updated_at=now(), people=(select coalesce(jsonb_agg(jsonb_build_object('name',left(trim(x->>'name'),120),'role',left(trim(coalesce(x->>'role','')),60),'phone',left(trim(coalesce(x->>'phone','')),30),'email',lower(left(trim(coalesce(x->>'email','')),160)))),'[]')
      from jsonb_array_elements(p->'people') x where trim(coalesce(x->>'name',''))<>'') where id=v_id;

  elsif action <> 'get' then raise exception 'Unknown action';
  end if;

  select * into a from crm_accounts where id=v_id;
  if not found then if action in ('unlink','po') then return '{}'::jsonb; end if; raise exception 'This account is not there any more'; end if;
  return jsonb_build_object('admin', me.role='admin', 'today', today, 'account', to_jsonb(a),
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'q',o.quote_number,'name',o.customer_name,'st',o.status,'sd',o.service_date,'tot',coalesce(o.actual_total,o.est_total),'paid',o.payments_total,'po',j.po,'rep',o.sales_rep,
        'from',concat_ws(' ',o.origin_city,o.origin_zip),'to',concat_ws(' ',o.dest_city,o.dest_zip)) order by o.service_date desc nulls last, o.quote_number desc),'[]')
      from crm_account_jobs j join crm_opportunities o on o.id=j.opp_id where j.account_id=a.id));
end $$;
revoke all on function public.crm_accounts(text,jsonb) from public, anon;
grant execute on function public.crm_accounts(text,jsonb) to authenticated, service_role;
