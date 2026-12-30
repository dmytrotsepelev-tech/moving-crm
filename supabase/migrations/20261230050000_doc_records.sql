-- Dec 29, 2026: a factual record page in a job's Documents (what the system's own records show). It is never a signature and never counts as one.
create table if not exists public.crm_doc_records(id uuid primary key default gen_random_uuid(), opp_id uuid not null references public.crm_opportunities(id) on delete cascade,
  title text not null, sub text, body jsonb not null, by_user text, created_at timestamptz not null default now());
alter table public.crm_doc_records enable row level security;
revoke all on public.crm_doc_records from anon, authenticated;
create index if not exists crm_doc_records_opp on public.crm_doc_records(opp_id);
do $do$
declare f text := pg_get_functiondef('public.crm_opp_bundle(crm_opportunities)'::regprocedure); a text := '''box_waiting'', (select count(*)';
begin
  if position('crm_doc_records' in f) = 0 then
    if position(a in f) = 0 then raise exception 'crm_opp_bundle has changed'; end if;
    execute replace(f, a, '''doc_records'', coalesce((select jsonb_agg(jsonb_build_object(''id'',dr.id,''title'',dr.title,''sub'',dr.sub,''body'',dr.body,''by'',dr.by_user,''at'',dr.created_at) order by dr.created_at) from crm_doc_records dr where dr.opp_id = r.id),''[]''::jsonb),
    '||a);
  end if;
end $do$;
