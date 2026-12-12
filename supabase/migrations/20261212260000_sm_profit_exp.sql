-- Per-job profitability copied read-only from Smart Moving (Profitability tab: /opportunities/{id}/profitability/totals and /expenses).
-- Filled from a signed-in Smart Moving tab with a short-lived key in sm_private_settings 'CRM_INGEST_KEY_PROFIT'. Used by pnljob.js.
create table if not exists public.sm_profit_exp (
  opportunity_id text primary key,
  quote_number int,
  totals jsonb,        -- {revenue, expenses, profit, profitPercentage} as Smart Moving shows them
  expenses jsonb,      -- [{category, serviceType, jobNumber, claimNumber, description, isAutomatedExpense, total}]
  synced_at timestamptz not null default now()
);
create index if not exists sm_profit_exp_q on public.sm_profit_exp(quote_number);
alter table public.sm_profit_exp enable row level security;

create or replace function public.crm_ingest_profit(k text, rows jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n int := 0;
begin
  if k is null or k <> coalesce((select value from sm_private_settings where name='CRM_INGEST_KEY_PROFIT'),'-')
     or coalesce((select updated_at from sm_private_settings where name='CRM_INGEST_KEY_PROFIT'), now()-interval '1 day') < now()-interval '6 hours'
  then raise exception 'bad key'; end if;
  insert into sm_profit_exp(opportunity_id, quote_number, totals, expenses, synced_at)
  select r->>'id', nullif(r->>'q','')::int, r->'t',
    coalesce((select jsonb_agg(jsonb_build_object('category',e->>'category','serviceType',e->>'serviceType','jobNumber',e->>'jobNumber',
        'claimNumber',e->>'claimNumber','description',e->>'description','isAutomatedExpense',coalesce((e->>'isAutomatedExpense')::boolean,false),
        'total',coalesce(nullif(e->>'total','')::numeric,0)) order by e->>'category', e->>'description')
      from jsonb_array_elements(case when jsonb_typeof(r->'e')='array' then r->'e' else '[]'::jsonb end) e),'[]'::jsonb), now()
  from jsonb_array_elements(rows) r
  where coalesce(r->>'id','') <> ''
  on conflict (opportunity_id) do update set quote_number=excluded.quote_number, totals=excluded.totals, expenses=excluded.expenses, synced_at=now();
  get diagnostics n = row_count;
  return jsonb_build_object('saved', n);
end $$;
revoke all on function public.crm_ingest_profit(text, jsonb) from public;
grant execute on function public.crm_ingest_profit(text, jsonb) to anon, authenticated;
