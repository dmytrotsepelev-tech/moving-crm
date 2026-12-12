-- Home dashboard cache. The database reads cust_sm_activity (570 MB) very slowly from disk, so crm_home_sm
-- reads small cache tables instead. crm_home_refresh(full) fills them; pg_cron runs it every 10 minutes and only
-- looks at rows synced since the last run. Nothing is ever deleted: rows are upserted, and job rows from an older
-- copy of a job list are ignored through crm_home_o.jrun.
set local statement_timeout = '20min';

create index if not exists cust_sm_activity_home_lead on public.cust_sm_activity (quote_number, at)
  where kind='created' and coalesce(body_text,body) ilike '%was created from%';
create index if not exists cust_sm_activity_home_quote on public.cust_sm_activity (quote_number, at)
  where kind='edited' and body like 'Quote sent to customer%';
create index if not exists cust_sm_activity_home_booked on public.cust_sm_activity (quote_number, at)
  where kind='edited' and body ilike 'Status changed to Booked%';
create index if not exists cust_sm_activity_home_cancel on public.cust_sm_activity (quote_number, at)
  where kind='edited' and body ilike 'Status changed to Cancel%';
create index if not exists cust_sm_activity_home_comm on public.cust_sm_activity (quote_number, at)
  where kind in ('call','text','email');
create index if not exists cust_sm_activity_synced on public.cust_sm_activity (synced_at);

create table if not exists public.crm_home_o (q int primary key, crm_id text, st int, br text, cust text, sd date, svc text,
  sp text, src text, est numeric, com numeric, otype int, created timestamptz, jrun timestamptz, upd timestamptz, inv boolean);
alter table public.crm_home_o add column if not exists inv boolean;
create table if not exists public.crm_home_ev (q int, k text, at timestamptz, primary key (q,k));
create table if not exists public.crm_home_j (q int, jn text, d date, d2 date, fin boolean, amt numeric, typ text, run timestamptz, primary key (q,jn));
create table if not exists public.crm_home_state (k text primary key, v timestamptz);
alter table public.crm_home_o enable row level security;
alter table public.crm_home_ev enable row level security;
alter table public.crm_home_j enable row level security;
alter table public.crm_home_state enable row level security;

create or replace function public.crm_home_refresh(p_full boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare since timestamptz; ts timestamptz := now(); n_o int; n_e int := 0; n_j int; n int; w text; r record;
begin
  select v into since from crm_home_state where k='last';
  if p_full or since is null then since := '-infinity'; else since := since - interval '30 minutes'; end if;

  insert into crm_home_o (q, crm_id, st, br, cust, sd, svc, sp, src, est, com, otype, created, upd)
  select s.quote_number, c.id::text, s.status, s.data->'branch'->>'name', s.data->'customer'->>'name',
    case when s.data->>'serviceDate' ~ '^\d{8}$' then to_date(s.data->>'serviceDate','YYYYMMDD') end,
    case s.data->>'type' when '1' then 'Moving' when '3' then 'Packing' when '4' then 'Moving And Packing' when '5' then 'Load Only'
      when '6' then 'Unload Only' when '7' then 'Commercial' when '8' then 'Storage In Bound' when '9' then 'Storage Out Bound'
      when '10' then 'Inner House' when '11' then 'Junk Removal' when '12' then 'Labor Only' when '2' then 'Moving And Storage' else 'Moving' end,
    nullif(trim(s.data->'salesAssignee'->>'name'),''), nullif(s.data->>'referralSource',''),
    coalesce((s.data->'estimatedTotal'->>'subtotal')::numeric, 0),
    coalesce((e.acc->'totals'->>'actSubtotal')::numeric, (e.acc->'totals'->>'estSubtotal')::numeric, (s.data->'estimatedTotal'->>'subtotal')::numeric, 0),
    nullif(s.data->>'opportunityType','')::int, nullif(s.data->>'createdAtUtc','')::timestamptz, ts
  from sm_opportunities s
  left join sm_opp_extra e on e.quote_number = s.quote_number
  left join crm_opportunities c on c.quote_number = s.quote_number
  where since = '-infinity' or s.synced_at > since or e.synced_at > since or c.updated_at > since
  on conflict (q) do update set crm_id=excluded.crm_id, st=excluded.st, br=excluded.br, cust=excluded.cust, sd=excluded.sd, svc=excluded.svc,
    sp=excluded.sp, src=excluded.src, est=excluded.est, com=excluded.com, otype=excluded.otype, created=excluded.created, upd=excluded.upd;
  get diagnostics n_o = row_count;

  -- full run: whole history through the small partial indexes; later runs: only rows synced since the last run
  w := case when since = '-infinity' then '' else format(' and synced_at > %L', since) end;
  for r in select * from (values
      ('lead',   'min', $c$kind='created' and coalesce(body_text,body) ilike '%was created from%'$c$, 'least'),
      ('quote',  'min', $c$kind='edited' and body like 'Quote sent to customer%'$c$, 'least'),
      ('booked', 'max', $c$kind='edited' and body ilike 'Status changed to Booked%'$c$, 'greatest'),
      ('cancel', 'max', $c$kind='edited' and body ilike 'Status changed to Cancel%'$c$, 'greatest'),
      ('comm',   'max', $c$kind in ('call','text','email')$c$, 'greatest')) v(k, agg, cond, pick)
  loop
    execute format('insert into crm_home_ev (q,k,at) select quote_number, %L, %s(at) from cust_sm_activity where %s%s and quote_number is not null group by 1
      on conflict (q,k) do update set at = %s(crm_home_ev.at, excluded.at)', r.k, r.agg, r.cond, w, r.pick);
    get diagnostics n = row_count; n_e := n_e + n;
  end loop;

  insert into crm_home_j (q, jn, d, d2, fin, amt, typ, run)
  select e.quote_number, coalesce(jb->>'number', e.quote_number||'-'||ord), to_date(jb->>'date','YYYYMMDD'),
    case when coalesce(jb->>'end','') ~ '^\d{8}$' then to_date(jb->>'end','YYYYMMDD') end,
    coalesce((jb->>'finalized')::boolean,false),
    (select sum((c->>'total')::numeric) from jsonb_array_elements(coalesce(jb->'charges','[]')) c), jb->>'type', ts
  from sm_opp_extra e, jsonb_array_elements(coalesce(e.acc->'jobs','[]')) with ordinality jj(jb, ord)
  where (since = '-infinity' or e.synced_at > since) and jb->>'date' ~ '^\d{8}$'
  on conflict (q,jn) do update set d=excluded.d, d2=excluded.d2, fin=excluded.fin, amt=excluded.amt, typ=excluded.typ, run=excluded.run;
  get diagnostics n_j = row_count;
  update crm_home_o o set jrun = ts from sm_opp_extra e where e.quote_number = o.q and (since = '-infinity' or e.synced_at > since);

  -- inventory-submitted flag comes from the leads list copy (sm_opp_list); only the full run reads it
  if since = '-infinity' then
    update crm_home_o o set inv = coalesce(l.flags && array['inv'], false) from sm_opp_list l where l.quote_number = o.q
      and o.inv is distinct from coalesce(l.flags && array['inv'], false);
  end if;

  insert into crm_home_state (k,v) values ('last', ts) on conflict (k) do update set v = excluded.v;
  return jsonb_build_object('opps', n_o, 'comm', n_e, 'jobs', n_j, 'since', since);
end $fn$;
revoke all on function public.crm_home_refresh(boolean) from public, anon, authenticated;

-- Applied Dec 12 after Daniel's yes: every 10 minutes, and a full rebuild nightly at 3:10 AM Pacific (11:10 UTC)
select cron.schedule('crm-home-refresh', '*/10 * * * *', $$select public.crm_home_refresh(false)$$);
select cron.schedule('crm-home-refresh-full', '10 11 * * *', $$set statement_timeout='30min'; select public.crm_home_refresh(true)$$);
