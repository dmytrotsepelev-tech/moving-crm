-- Dec 24, 2026: the customer link shows Smart Moving's own document pages (sm_doc_templates), filled in with the job's data.
-- crm_portal_tpl(token, doc) hands the page one template; a signed document keeps the exact template it was signed on.
create table if not exists public.__backup_portal_tpl_20261224 as
  select p.oid::regprocedure::text sig, pg_get_functiondef(p.oid) def, now() at from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname in ('crm_sign_doc','crm_sign_estimate','crm_signed_doc');
alter table public.__backup_portal_tpl_20261224 enable row level security;
revoke all on public.__backup_portal_tpl_20261224 from anon, authenticated;

create or replace function public.crm_sm_tpl(did text) returns jsonb language sql stable security definer set search_path to 'public' as $f$
  with m as (select case
      when did in ('binding-estimate','nonbinding-estimate','local-estimate') then '9fc9e428-764f-4b53-a673-b51300475795'
      when did in ('binding-contract','nonbinding-contract') then '7cb7e4f3-6900-480a-afc9-b5140059d5d4'
      when did in ('change-order','nonbinding-change-order') then 'f82e1861-916e-4159-94dd-b51300479e0f'
      when did = 'release-of-liability' then '18bd5b1f-5800-46e2-a6ed-b51300366e89' end as id),
  e as (select s.value->>'title' as title, (select string_agg(x.v->>'body', E'\n' order by x.n) from jsonb_array_elements(case when jsonb_typeof(s.value->'sections')='array' then s.value->'sections' else '[]'::jsonb end) with ordinality as x(v,n)) as body
          from crm_settings s, m where s.key = 'smx:doc:'||m.id)
  select case when nullif((select body from e),'') is not null then (select jsonb_build_object('id',m.id,'title',e.title,'body',e.body,'edited',true) from m, e)
    else (select jsonb_build_object('id',t.id,'title',t.title,'body',t.body,'edited',false) from sm_doc_templates t, m where t.id = m.id and coalesce(t.body,'')<>'') end
$f$;
revoke all on function public.crm_sm_tpl(text) from public, anon, authenticated;

create or replace function public.crm_portal_tpl(token uuid, doc text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
declare r record; t jsonb; s jsonb; used boolean := false;
begin
  if token is null or length(coalesce(doc,'')) > 60 then return null; end if;
  select o.id, o.payments_total, (o.signed_at is not null and o.est_total is not distinct from o.signed_total) as cur, o.signed_doc->'tpl' as etpl into r from crm_opportunities o where o.portal_token = token limit 1;
  if not found then return null; end if;
  if doc like '%-estimate' then
    if r.cur and r.etpl->>'body' is not null then s := r.etpl; end if;
  else
    select g.snapshot->'tpl' into s from crm_signatures g where g.opp_id = r.id and g.doc_id = doc and not coalesce(g.voided,false) order by g.signed_at desc limit 1;
  end if;
  if s->>'body' is not null then t := s; used := true; else t := crm_sm_tpl(doc); end if;
  if t is null then return null; end if;
  return t || jsonb_build_object('paid', coalesce(r.payments_total,0), 'used', used);
end $f$;
revoke all on function public.crm_portal_tpl(uuid,text) from public;
grant execute on function public.crm_portal_tpl(uuid,text) to anon, authenticated;

do $do$
declare f text; g text;
  procedure_missing text := 'function text changed, not patched: ';
begin
  select replace(pg_get_functiondef('public.crm_sign_doc(crm_opportunities,jsonb,text,text)'::regprocedure), chr(13), '') into f;
  g := replace(f, $a$'rendered', left(p->>'rendered', 300000)),
          left(p->>'ua',300)$a$, $a$'rendered', left(p->>'rendered', 300000)) || case when ans->>'tpl'='1' then jsonb_build_object('tpl', crm_sm_tpl(did)) else '{}'::jsonb end,
          left(p->>'ua',300)$a$);
  if g = f then raise exception '%crm_sign_doc', procedure_missing; end if; execute g;
  select replace(pg_get_functiondef('public.crm_sign_estimate(crm_opportunities,jsonb,text,text)'::regprocedure), chr(13), '') into f;
  g := replace(f, $a$signed_doc = snap || jsonb_build_object($a$, $a$signed_doc = snap || case when p->'answers'->>'tpl'='1' then jsonb_build_object('tpl', crm_sm_tpl('binding-estimate')) else '{}'::jsonb end || jsonb_build_object($a$);
  if g = f then raise exception '%crm_sign_estimate', procedure_missing; end if; execute g;
  select replace(pg_get_functiondef('public.crm_signed_doc(jsonb)'::regprocedure), chr(13), '') into f;
  g := replace(f, $a$'rendered',g.snapshot->>'rendered',$a$, $a$'rendered',g.snapshot->>'rendered','tpl',g.snapshot->'tpl'->>'body','tpl_text',case when coalesce((g.snapshot->'tpl'->>'edited')::boolean,false) then null else g.snapshot->'doc'->>'body' end,$a$);
  if g = f then raise exception '%crm_signed_doc', procedure_missing; end if; execute g;
end $do$;
