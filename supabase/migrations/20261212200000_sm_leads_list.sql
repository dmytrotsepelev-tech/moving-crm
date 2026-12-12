-- Leads/opportunities list + customer list copy from Smart Moving (read-only copy), used by leads.js
create table if not exists public.sm_opp_list (
  sm_id text primary key,
  quote_number int,
  status text,              -- Smart Moving status: NewLead, LeadInProgress, Opportunity, Booked, Completed, Closed, Cancelled, Lost, BadLead
  lead_status text,
  sales_person text,
  source text,
  branch text,
  opp_type text,            -- Local / Intrastate / Interstate
  svc_type text,            -- Moving, Load Only ...
  move_size text,
  service_date date,
  est_revenue numeric,
  est_profit numeric,       -- percent
  created_at timestamptz,
  last_comm timestamptz,
  is_hot boolean,
  unread_text boolean, unread_email boolean,
  flags text[] not null default '{}',   -- inv (inventory submitted), acc (accepted not booked), tbd (move date TBD), unread
  name text, phone text, email text,
  o_city text, o_zip text, d_city text, d_zip text,
  synced_at timestamptz not null default now()
);
create index if not exists sm_opp_list_q on public.sm_opp_list(quote_number);
create index if not exists sm_opp_list_status on public.sm_opp_list(status);

create table if not exists public.sm_cust_list (
  sm_id text primary key,
  name text, email text, phone text,
  source text,
  created_at timestamptz,
  has_storage boolean,
  balance numeric,
  cur_opp_id text, cur_quote int, cur_type text, cur_status text, cur_sales text,
  synced_at timestamptz not null default now()
);
create index if not exists sm_cust_list_status on public.sm_cust_list(cur_status);

alter table public.sm_opp_list enable row level security;
alter table public.sm_cust_list enable row level security;

-- ingest (called from a signed-in Smart Moving tab with a short-lived key in sm_private_settings 'CRM_INGEST_KEY_LEADS')
create or replace function public.crm_ingest_leads(k text, kind text, rows jsonb, ref jsonb default null, run text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare n int := 0;
begin
  if k is null or k <> coalesce((select value from sm_private_settings where name='CRM_INGEST_KEY_LEADS'),'-')
     or coalesce((select updated_at from sm_private_settings where name='CRM_INGEST_KEY_LEADS'), now()-interval '1 day') < now()-interval '6 hours'
  then raise exception 'bad key'; end if;
  if ref is not null then
    insert into sm_reference(kind,key,data,fetched_at) select 'sml', e.key, e.value, now() from jsonb_each(ref) e
    on conflict (kind,key) do update set data=excluded.data, fetched_at=now();
  end if;
  if crm_ingest_leads.kind = 'opp' then
    insert into sm_opp_list(sm_id,quote_number,status,lead_status,sales_person,source,branch,opp_type,svc_type,move_size,service_date,est_revenue,est_profit,created_at,last_comm,is_hot,unread_text,unread_email,name,phone,email,o_city,o_zip,d_city,d_zip,synced_at)
    select r->>'id',(r->>'quoteNumber')::int,r->>'status',r->>'leadStatusName',r->>'salesPersonDisplayName',coalesce(r->>'referralSourceName',r->>'referralSource'),r->>'branchName',r->>'opportunityType',r->>'type',r->>'moveSizeName',
      case when nullif(r->>'serviceDate','') ~ '^\d{8}$' then to_date(r->>'serviceDate','YYYYMMDD') end,
      nullif(r->>'estimatedRevenue','')::numeric, nullif(r->>'estimatedProfit','')::numeric,
      nullif(r->>'createdAtUtc','')::timestamptz, nullif(r->>'lastCommunicationUtc','')::timestamptz, coalesce((r->>'isHot')::boolean,false),
      coalesce((r->>'hasUnreadTextMessage')::boolean,false), coalesce((r->>'hasUnreadEmail')::boolean,false),
      r#>>'{leadInfo,name}', r#>>'{leadInfo,phoneNumber}', r#>>'{leadInfo,emailAddress}',
      r#>>'{leadInfo,originCity}', r#>>'{leadInfo,originZip}', r#>>'{leadInfo,destinationCity}', r#>>'{leadInfo,destinationZip}', now()
    from jsonb_array_elements(rows) r
    on conflict (sm_id) do update set quote_number=excluded.quote_number,status=excluded.status,lead_status=excluded.lead_status,sales_person=excluded.sales_person,source=excluded.source,branch=excluded.branch,
      opp_type=excluded.opp_type,svc_type=excluded.svc_type,move_size=excluded.move_size,service_date=excluded.service_date,est_revenue=excluded.est_revenue,est_profit=excluded.est_profit,created_at=excluded.created_at,
      last_comm=excluded.last_comm,is_hot=excluded.is_hot,unread_text=excluded.unread_text,unread_email=excluded.unread_email,name=excluded.name,phone=excluded.phone,email=excluded.email,
      o_city=excluded.o_city,o_zip=excluded.o_zip,d_city=excluded.d_city,d_zip=excluded.d_zip,synced_at=now();
    get diagnostics n = row_count;
  elsif crm_ingest_leads.kind = 'flags' then
    -- rows: {"flag":"inv","ids":[...]} ; replaces that flag everywhere
    update sm_opp_list set flags = array_remove(flags, rows->>'flag') where rows->>'flag' = any(flags);
    update sm_opp_list set flags = array_append(flags, rows->>'flag')
      where sm_id in (select jsonb_array_elements_text(rows->'ids')) and not (rows->>'flag' = any(flags));
    get diagnostics n = row_count;
  elsif crm_ingest_leads.kind = 'cust' then
    insert into sm_cust_list(sm_id,name,email,phone,source,created_at,has_storage,balance,cur_opp_id,cur_quote,cur_type,cur_status,cur_sales,synced_at)
    select r->>'id',r->>'name',r->>'emailAddress',r->>'phoneNumber',r->>'initialReferralSource',nullif(r->>'createdAtUtc','')::timestamptz,coalesce((r->>'hasStorageAccount')::boolean,false),
      nullif(r->>'balance','')::numeric, r#>>'{currentOpportunity,id}', nullif(r#>>'{currentOpportunity,quoteNumber}','')::int, r#>>'{currentOpportunity,type}', r#>>'{currentOpportunity,status}',
      r#>>'{currentOpportunity,salesPersonDisplayName}', now()
    from jsonb_array_elements(rows) r
    on conflict (sm_id) do update set name=excluded.name,email=excluded.email,phone=excluded.phone,source=excluded.source,created_at=excluded.created_at,has_storage=excluded.has_storage,balance=excluded.balance,
      cur_opp_id=excluded.cur_opp_id,cur_quote=excluded.cur_quote,cur_type=excluded.cur_type,cur_status=excluded.cur_status,cur_sales=excluded.cur_sales,synced_at=now();
    get diagnostics n = row_count;
  end if;
  return jsonb_build_object('n',n);
end $$;
revoke all on function public.crm_ingest_leads(text,text,jsonb,jsonb,text) from public;
grant execute on function public.crm_ingest_leads(text,text,jsonb,jsonb,text) to anon, authenticated;
