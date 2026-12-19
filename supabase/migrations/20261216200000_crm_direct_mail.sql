-- Marketing > Direct mail (thread "Direct mail section", direct-mail channel, Dec 16 2026).
-- crm_dm_mailers: one row per print file the Make mail pipeline made (6x11, A4, handwritten, pending A4).
--   Each change re-sums crm_mail_ledger.prepared for that day/audience/piece (the Insights "Direct Mail" report reads it).
-- crm_dm_leads: skip-traced owners (PropStream daily for pending homes; older DataZapp new-listing owners) for sales to call.
--   One row per home (addr_key). Salespeople set the call status. Read/written only through RPC crm_dm (CRM users)
--   and crm_dm_ingest (Make, key sm_private_settings 'DM_INGEST_KEY').
create table if not exists public.crm_dm_mailers(
  id bigserial primary key,
  made_on date not null,               -- day the print file was made (Pacific)
  list_date date,                      -- listing date of the homes on it
  piece text not null,                 -- '6x11 postcard' | 'A4 letter' | 'Handwritten letter' | 'Pending A4 letter'
  audience text not null,              -- 'Owners' | 'Renters' | 'Pending owners'
  source text,                         -- 'FMdata' | 'Zillow' | 'Zillow pending'
  pieces int,                          -- cards/letters in the file, when known
  status text not null default 'made', -- made | printed | mailed
  file_id text unique,                 -- Google Drive file id
  file_name text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
create table if not exists public.crm_dm_leads(
  id bigserial primary key,
  addr_key text not null unique,       -- normalized street + zip
  stage text not null default 'pending',  -- 'pending' (under contract) | 'new listing'
  owner_name text,
  address text, city text, zip text,
  phones jsonb not null default '[]',  -- [{n:'6195551234', t:'mobile'}]
  emails jsonb not null default '[]',  -- ['a@b.com']
  list_date date, pending_date date, price numeric, zpid text, agent text,
  skip_source text,                    -- 'PropStream' | 'DataZapp' | null = not skip traced yet
  skipped_on date,
  status text not null default 'New',  -- New | Called | No answer | Not interested | Booked | Wrong number | Do not call
  status_note text, status_by text, status_at timestamptz,
  history jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
create index if not exists crm_dm_leads_stage on public.crm_dm_leads(stage, coalesce(pending_date,list_date) desc);
alter table public.crm_dm_mailers enable row level security;
alter table public.crm_dm_leads enable row level security;
revoke all on public.crm_dm_mailers, public.crm_dm_leads from anon, authenticated;

create or replace function public.crm_dm_addr_key(addr text, zip text) returns text language sql immutable as $$
  select regexp_replace(lower(coalesce(addr,'')),'[^a-z0-9]','','g')||'|'||left(regexp_replace(coalesce(zip,''),'[^0-9]','','g'),5) $$;

create or replace function public.crm_dm_ledger_one(d date, aud text, src text, pc text) returns void language sql security definer set search_path to 'public' as $$
  insert into crm_mail_ledger(day,audience,piece,prepared,note,updated_at)
  select d, aud||coalesce(' · '||src,''), pc, coalesce(sum(pieces),0), 'From Marketing > Direct mail', now()
    from crm_dm_mailers m where m.made_on=d and m.audience=aud and m.source is not distinct from src and m.piece=pc
  on conflict (day,audience,piece) do update set prepared=excluded.prepared, updated_at=now() $$;
create or replace function public.crm_dm_ledger_sync() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op<>'INSERT' then perform crm_dm_ledger_one(old.made_on, old.audience, old.source, old.piece); end if;
  if tg_op<>'DELETE' then perform crm_dm_ledger_one(new.made_on, new.audience, new.source, new.piece); end if;
  return null;
end $$;
drop trigger if exists crm_dm_ledger_sync on public.crm_dm_mailers;
create trigger crm_dm_ledger_sync after insert or update or delete on public.crm_dm_mailers for each row execute function public.crm_dm_ledger_sync();

-- shared upsert used by both RPCs; keeps salesperson status, merges phones/emails
create or replace function public.crm_dm_upsert_leads(rows jsonb) returns int language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  with src as (
    select crm_dm_addr_key(r->>'address', r->>'zip') k, r from jsonb_array_elements(coalesce(rows,'[]')) r(r)
     where coalesce(r->>'address','')<>''),
  d as (select distinct on (k) k, r from src order by k)
  insert into crm_dm_leads as l(addr_key,stage,owner_name,address,city,zip,phones,emails,list_date,pending_date,price,zpid,agent,skip_source,skipped_on)
  select k, coalesce(nullif(r->>'stage',''),'pending'), nullif(r->>'owner_name',''), r->>'address', nullif(r->>'city',''), nullif(r->>'zip',''),
         coalesce((select jsonb_agg(distinct jsonb_build_object('n',right(regexp_replace(ph.v->>'n','\D','','g'),10),'t',coalesce(ph.v->>'t','')))
                     from jsonb_array_elements(case jsonb_typeof(r->'phones') when 'array' then r->'phones' else '[]' end) ph(v)
                    where length(regexp_replace(ph.v->>'n','\D','','g'))>=10),'[]'),
         coalesce((select jsonb_agg(distinct lower(trim(em.v #>> '{}'))) from jsonb_array_elements(case jsonb_typeof(r->'emails') when 'array' then r->'emails' else '[]' end) em(v)
                    where (em.v #>> '{}') ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),'[]'),
         nullif(r->>'list_date','')::date, nullif(r->>'pending_date','')::date, nullif(r->>'price','')::numeric, nullif(r->>'zpid',''), nullif(r->>'agent',''),
         nullif(r->>'skip_source',''), nullif(r->>'skipped_on','')::date
    from d
  on conflict (addr_key) do update set
    stage = case when excluded.stage='pending' then 'pending' else l.stage end,
    owner_name = coalesce(excluded.owner_name, l.owner_name),
    city = coalesce(excluded.city,l.city), zip = coalesce(excluded.zip,l.zip),
    phones = (select coalesce(jsonb_agg(distinct x.v),'[]') from jsonb_array_elements(l.phones || excluded.phones) x(v)),
    emails = (select coalesce(jsonb_agg(distinct x.v),'[]') from jsonb_array_elements(l.emails || excluded.emails) x(v)),
    list_date = coalesce(l.list_date, excluded.list_date), pending_date = coalesce(l.pending_date, excluded.pending_date),
    price = coalesce(excluded.price,l.price), zpid = coalesce(excluded.zpid,l.zpid), agent = coalesce(excluded.agent,l.agent),
    skip_source = case when excluded.skip_source='PropStream' then 'PropStream' else coalesce(l.skip_source, excluded.skip_source) end,
    skipped_on = greatest(l.skipped_on, excluded.skipped_on),
    updated_at = now();
  get diagnostics n = row_count; return n;
end $$;

create or replace function public.crm_dm_upsert_mailers(rows jsonb) returns int language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  insert into crm_dm_mailers as m(made_on,list_date,piece,audience,source,pieces,status,file_id,file_name,note)
  select (r->>'made_on')::date, nullif(r->>'list_date','')::date, r->>'piece', r->>'audience', nullif(r->>'source',''),
         nullif(r->>'pieces','')::int, coalesce(nullif(r->>'status',''),'made'), nullif(r->>'file_id',''), nullif(r->>'file_name',''), nullif(r->>'note','')
    from jsonb_array_elements(coalesce(rows,'[]')) r(r) where coalesce(r->>'made_on','')<>'' and coalesce(r->>'piece','')<>'' and coalesce(r->>'audience','')<>''
  on conflict (file_id) do update set made_on=excluded.made_on, list_date=coalesce(excluded.list_date,m.list_date), piece=excluded.piece, audience=excluded.audience,
     source=coalesce(excluded.source,m.source), pieces=coalesce(excluded.pieces,m.pieces), file_name=coalesce(excluded.file_name,m.file_name), updated_at=now();
  get diagnostics n = row_count; return n;
end $$;

-- Make: daily skip-trace results and new print files
create or replace function public.crm_dm_ingest(k text, kind text, rows jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if k is null or not exists (select 1 from sm_private_settings where name='DM_INGEST_KEY' and value=k) then raise exception 'not allowed'; end if;
  if jsonb_typeof(rows)<>'array' or jsonb_array_length(rows)>1000 then raise exception 'rows must be an array of at most 1000'; end if;
  if kind='leads' then return jsonb_build_object('ok',true,'n',crm_dm_upsert_leads(rows)); end if;
  if kind='mailers' then return jsonb_build_object('ok',true,'n',crm_dm_upsert_mailers(rows)); end if;
  raise exception 'unknown kind';
end $$;
revoke all on function public.crm_dm_ingest(text,text,jsonb) from public;
grant execute on function public.crm_dm_ingest(text,text,jsonb) to anon, authenticated;
revoke all on function public.crm_dm_upsert_leads(jsonb), public.crm_dm_upsert_mailers(jsonb), public.crm_dm_ledger_sync(), public.crm_dm_ledger_one(date,text,text,text) from public, anon, authenticated;

-- CRM page: any active CRM user (salespeople included) reads both lists and sets call status
create or replace function public.crm_dm(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me crm_users; a text := coalesce(p->>'action','list'); st text; r crm_dm_leads;
begin
  me := crm_me();
  if a='list' then
    return jsonb_build_object(
      'leads', coalesce((select jsonb_agg(to_jsonb(l) - 'addr_key' order by coalesce(l.pending_date,l.list_date) desc nulls last, l.id desc)
                 from crm_dm_leads l where (coalesce(p->>'stage','')='' or l.stage=p->>'stage')
                   and coalesce(l.pending_date,l.list_date,l.created_at::date) >= current_date - coalesce(nullif(p->>'days','')::int,60)),'[]'),
      'mailers', coalesce((select jsonb_agg(to_jsonb(m) order by m.made_on desc, m.piece, m.audience)
                 from crm_dm_mailers m where m.made_on >= current_date - coalesce(nullif(p->>'mdays','')::int,90)),'[]'),
      'waiting', (select count(*) from crm_dm_leads where stage='pending' and skip_source is null),
      'admin', me.role='admin');
  elsif a='status' then
    st := p->>'status';
    if st not in ('New','Called','No answer','Not interested','Booked','Wrong number','Do not call') then raise exception 'Unknown status'; end if;
    update crm_dm_leads set status=st, status_note=left(nullif(p->>'note',''),500), status_by=me.name, status_at=now(), updated_at=now(),
           history = history || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'status',st,'note',left(nullif(p->>'note',''),500)))
     where id=(p->>'id')::bigint returning * into r;
    if not found then raise exception 'Lead not found'; end if;
    return to_jsonb(r) - 'addr_key';
  end if;
  raise exception 'Unknown action';
end $$;
revoke all on function public.crm_dm(jsonb) from public, anon;
grant execute on function public.crm_dm(jsonb) to authenticated;

insert into sm_private_settings(name,value) select 'DM_INGEST_KEY', encode(extensions.gen_random_bytes(24),'hex')
 where not exists (select 1 from sm_private_settings where name='DM_INGEST_KEY');
