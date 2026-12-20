-- SmartMoving Accounting archive (read-only copy of SM's Accounting: Jobs, Payroll, Account Balances, crew members).
-- Filled by tools/sm-acct-copy.js running in a signed-in SmartMoving tab (GET calls only), through crm_ingest_smacct.
create table if not exists sm_acct_jobs(
  id text primary key, opportunity_id text, job_number text, quote_number int, job_date date,
  status text, customer_name text, row jsonb, detail jsonb, synced_at timestamptz default now());
create index if not exists sm_acct_jobs_opp on sm_acct_jobs(opportunity_id);
create index if not exists sm_acct_jobs_q on sm_acct_jobs(quote_number);
create index if not exists sm_acct_jobs_d on sm_acct_jobs(job_date);
create table if not exists sm_acct_opp(
  opportunity_id text primary key, quote_number int, totals jsonb, synced_at timestamptz default now());
create table if not exists sm_acct_balances(
  opportunity_id text primary key, quote_number int, row jsonb, synced_at timestamptz default now());
create table if not exists sm_payroll_periods(
  id text primary key, description text, start_date date, end_date date, is_closed boolean,
  row jsonb, stats jsonb, depts jsonb, synced_at timestamptz default now());
create table if not exists sm_payroll_dept(
  period_id text, department text, stats jsonb, rows jsonb, synced_at timestamptz default now(),
  primary key(period_id, department));
create table if not exists sm_payroll_emp(
  period_id text, employee_id text, employee_name text, stats jsonb, rows jsonb, synced_at timestamptz default now(),
  primary key(period_id, employee_id));
create index if not exists sm_payroll_emp_e on sm_payroll_emp(employee_id);
create table if not exists sm_crew_members(
  id text primary key, display_name text, mobile text, phone text, email text, role text, crew_type text,
  department text, hire_date date, termination_date date, deactivated boolean, row jsonb, synced_at timestamptz default now());
alter table sm_acct_jobs enable row level security;
alter table sm_acct_opp enable row level security;
alter table sm_acct_balances enable row level security;
alter table sm_payroll_periods enable row level security;
alter table sm_payroll_dept enable row level security;
alter table sm_payroll_emp enable row level security;
alter table sm_crew_members enable row level security;

create or replace function sm_d8(v text) returns date language sql immutable as
$$ select case when v ~ '^\d{8}$' then to_date(v,'YYYYMMDD') when v ~ '^\d{4}-\d{2}-\d{2}' then left(v,10)::date else null end $$;

-- drops government IDs, licence data, birth dates and home addresses before anything is stored
create or replace function sm_crew_scrub(j jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(k, v),'{}'::jsonb) from jsonb_each(j) e(k,v)
  where k !~* '(license|licence|birth|dob|ssn|social|street|city|state|zip|tax|passport|background|physical|password|mfa|twofactor)'
$$;

create or replace function crm_ingest_smacct(k text, kind text, items jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare n int := 0;
begin
  if coalesce(k,'') = '' or k is distinct from (select value from sm_private_settings where name='CRM_INGEST_KEY_ACCT') then
    raise exception 'bad key'; end if;
  if kind = 'jobs' then
    insert into sm_acct_jobs(id,opportunity_id,job_number,quote_number,job_date,status,customer_name,row,synced_at)
    select r->>'id', r->>'opportunityId', r->>'jobNumber', nullif(r->>'quoteNumber','')::int, sm_d8(r->>'jobDate'),
           r->>'opportunityStatus', r->>'customerName', r, now()
    from jsonb_array_elements(items) r where coalesce(r->>'id','')<>''
    on conflict (id) do update set opportunity_id=excluded.opportunity_id, job_number=excluded.job_number, quote_number=excluded.quote_number,
      job_date=excluded.job_date, status=excluded.status, customer_name=excluded.customer_name, row=excluded.row, synced_at=now();
  elsif kind = 'oppacct' then  -- {id, q, jobs:[accounting/jobs], totals}
    insert into sm_acct_opp(opportunity_id,quote_number,totals,synced_at)
    select r->>'id', nullif(r->>'q','')::int, r->'totals', now() from jsonb_array_elements(items) r where coalesce(r->>'id','')<>''
    on conflict (opportunity_id) do update set quote_number=excluded.quote_number, totals=excluded.totals, synced_at=now();
    insert into sm_acct_jobs(id,opportunity_id,job_number,quote_number,job_date,detail,synced_at)
    select j->>'id', r->>'id', j->>'jobNumber', nullif(r->>'q','')::int, sm_d8(j->>'jobDate'), j, now()
    from jsonb_array_elements(items) r, jsonb_array_elements(case when jsonb_typeof(r->'jobs')='array' then r->'jobs' else '[]' end) j
    where coalesce(j->>'id','')<>''
    on conflict (id) do update set detail=excluded.detail, opportunity_id=coalesce(sm_acct_jobs.opportunity_id,excluded.opportunity_id),
      job_number=coalesce(sm_acct_jobs.job_number,excluded.job_number), quote_number=coalesce(sm_acct_jobs.quote_number,excluded.quote_number),
      job_date=coalesce(sm_acct_jobs.job_date,excluded.job_date), synced_at=now();
  elsif kind = 'balances' then
    insert into sm_acct_balances(opportunity_id,quote_number,row,synced_at)
    select r->>'id', nullif(r->>'quoteNumber','')::int, r, now() from jsonb_array_elements(items) r where coalesce(r->>'id','')<>''
    on conflict (opportunity_id) do update set quote_number=excluded.quote_number, row=excluded.row, synced_at=now();
  elsif kind = 'balances_reset' then  -- account balances are a live list: rows not in the newest full copy are no longer owed
    delete from sm_acct_balances where synced_at < (items->>'before')::timestamptz;
  elsif kind = 'periods' then  -- {row, stats, depts}
    insert into sm_payroll_periods(id,description,start_date,end_date,is_closed,row,stats,depts,synced_at)
    select r->'row'->>'id', r->'row'->>'description', sm_d8(r->'row'->>'startDate'), sm_d8(r->'row'->>'endDate'),
           (r->'row'->>'isClosed')::boolean, r->'row', r->'stats', r->'depts', now()
    from jsonb_array_elements(items) r where coalesce(r->'row'->>'id','')<>''
    on conflict (id) do update set description=excluded.description, start_date=excluded.start_date, end_date=excluded.end_date,
      is_closed=excluded.is_closed, row=excluded.row, stats=coalesce(excluded.stats,sm_payroll_periods.stats),
      depts=coalesce(excluded.depts,sm_payroll_periods.depts), synced_at=now();
  elsif kind = 'dept' then  -- {period, dept, stats, rows}
    insert into sm_payroll_dept(period_id,department,stats,rows,synced_at)
    select r->>'period', r->>'dept', r->'stats', r->'rows', now() from jsonb_array_elements(items) r
    on conflict (period_id,department) do update set stats=excluded.stats, rows=excluded.rows, synced_at=now();
  elsif kind = 'emp' then  -- {period, emp, name, stats, rows}
    insert into sm_payroll_emp(period_id,employee_id,employee_name,stats,rows,synced_at)
    select r->>'period', r->>'emp', r->>'name', r->'stats', r->'rows', now() from jsonb_array_elements(items) r
    on conflict (period_id,employee_id) do update set employee_name=excluded.employee_name, stats=excluded.stats, rows=excluded.rows, synced_at=now();
  elsif kind = 'crew' then
    insert into sm_crew_members(id,display_name,mobile,phone,email,role,crew_type,department,hire_date,termination_date,deactivated,row,synced_at)
    select r->>'id', r->>'displayName', coalesce(nullif(r->>'primaryMobileNumber',''),nullif(r->>'mobileNumber','')), nullif(r->>'phoneNumber',''),
           nullif(r->>'email',''), r->>'roleName', r->>'crewType', r->>'accountingDepartment',
           left(nullif(r->>'hireDate',''),10)::date, left(nullif(r->>'terminationDate',''),10)::date,
           coalesce((r->>'deactivated')::boolean,false), sm_crew_scrub(r), now()
    from jsonb_array_elements(items) r where coalesce(r->>'id','')<>''
    on conflict (id) do update set display_name=excluded.display_name, mobile=excluded.mobile, phone=excluded.phone, email=excluded.email,
      role=excluded.role, crew_type=excluded.crew_type, department=excluded.department, hire_date=excluded.hire_date,
      termination_date=excluded.termination_date, deactivated=excluded.deactivated, row=excluded.row, synced_at=now();
  else raise exception 'unknown kind %', kind; end if;
  get diagnostics n = row_count;
  insert into sm_private_settings(name,value,updated_at) values ('ACCT_LAST_COPY', now()::text, now())
    on conflict (name) do update set value=excluded.value, updated_at=now();
  return jsonb_build_object('saved', n);
end $function$;
revoke all on function crm_ingest_smacct(text,text,jsonb) from public;
grant execute on function crm_ingest_smacct(text,text,jsonb) to anon, authenticated;

insert into sm_private_settings(name,value,updated_at)
values ('CRM_INGEST_KEY_ACCT', encode(gen_random_bytes(18),'hex'), now()) on conflict (name) do nothing;
