-- Dec 29, 2026 (Daniel, job 17366): the contract must be the same on every phone and in the CRM, and a drawn signature must never get lost.
-- What went wrong: a second phone with the same link open saved its own, unsigned copy over the customer's signature.

-- 1) every signature that is replaced or removed from a contract in progress is kept
create table if not exists public.crm_sign_draft_hist(
  id bigint generated always as identity primary key, opp_id uuid not null references public.crm_opportunities(id) on delete cascade,
  doc_id text not null, data jsonb not null, ready_at timestamptz, started_at timestamptz, updated_at timestamptz, ip text, ua text, kept_at timestamptz not null default now(), why text);
alter table public.crm_sign_draft_hist enable row level security;
revoke all on public.crm_sign_draft_hist from anon, authenticated;
create index if not exists crm_sign_draft_hist_opp on public.crm_sign_draft_hist(opp_id, doc_id, kept_at desc);

create or replace function public.crm_sign_draft_keep() returns trigger language plpgsql security definer set search_path = public as $f$
begin
  if old.data ? 'signature' and (tg_op = 'DELETE' or (new.data->>'signature') is distinct from (old.data->>'signature')) then
    insert into crm_sign_draft_hist(opp_id, doc_id, data, ready_at, started_at, updated_at, ip, ua, why)
      select old.opp_id, old.doc_id, old.data, old.ready_at, old.started_at, old.updated_at, old.ip, old.ua, case when tg_op = 'DELETE' then 'removed' else 'replaced' end
      where exists (select 1 from crm_opportunities o where o.id = old.opp_id);
  end if;
  return null;
end $f$;
revoke all on function public.crm_sign_draft_keep() from public, anon, authenticated;
drop trigger if exists crm_sign_draft_keep on public.crm_sign_drafts;
create trigger crm_sign_draft_keep after update or delete on public.crm_sign_drafts for each row execute function public.crm_sign_draft_keep();

-- 2) a page that was only open (nobody touched it) can't change what is saved, and no page can take a signature away by not having it
create or replace function public.crm_sign_draft_save(r crm_opportunities, p jsonb) returns jsonb language plpgsql security definer set search_path = public as $f$
declare did text := nullif(p->>'doc',''); d jsonb; dt jsonb; sig text := nullif(p->>'signature',''); x crm_sign_drafts; o crm_sign_drafts; ed boolean := coalesce((p->>'edit')::boolean,false); diff boolean;
begin
  if did is null or did not like '%-contract' or did = 'storage-contract' then raise exception 'Unknown document'; end if;
  select e.doc into d from crm_settings s, jsonb_array_elements(s.value) as e(doc)
   where s.key = 'docs' and jsonb_typeof(s.value) = 'array' and e.doc->>'id' = did and coalesce(e.doc->>'stage','estimate') = 'job' and coalesce((e.doc->>'active')::boolean, true) limit 1;
  if d is null then raise exception 'This document is not available. Please contact us.'; end if;
  if r.status not in ('lead','opportunity','booked','completed') then raise exception 'This job is no longer open. Please contact us.'; end if;
  if exists (select 1 from crm_signatures g where g.opp_id = r.id and g.doc_id = did and not g.voided) then raise exception 'This document was already signed.'; end if;
  if sig is not null and (sig !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or length(sig) > 400000) then raise exception 'Please draw your signature.'; end if;
  dt := jsonb_strip_nulls(jsonb_build_object('name', left(trim(coalesce(p->>'name','')),120), 'signature', sig, 'agree', p->'agree', 'econsent', p->'econsent',
    'answers', case when jsonb_typeof(p->'answers') = 'object' and length((p->'answers')::text) <= 60000 then p->'answers' else '{}'::jsonb end,
    'shown_total', case when jsonb_typeof(p->'shown_total') = 'number' then p->'shown_total' end));
  insert into crm_sign_drafts(opp_id, doc_id, data, ip, ua) values (r.id, did, dt, crm_req_ip(), left(p->>'ua',300)) on conflict (opp_id, doc_id) do nothing returning * into x;
  if found then
    insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'status',coalesce(nullif(d->>'title',''),'Contract')||' started on the customer page, not finished. It counts only after the customer presses Finish.','Customer');
  else
    select * into o from crm_sign_drafts where opp_id = r.id and doc_id = did for update;
    if not ed then dt := o.data || case when sig is not null and not (o.data ? 'signature') then jsonb_build_object('signature', sig) else '{}'::jsonb end;
    elsif sig is null and o.data ? 'signature' then dt := dt || jsonb_build_object('signature', o.data->'signature'); end if;
    if dt is distinct from o.data then
      diff := ed and (dt - 'shown_total' - 'agree' - 'econsent') is distinct from (o.data - 'shown_total' - 'agree' - 'econsent');
      update crm_sign_drafts set ready = case when diff then null else ready end, ready_at = case when diff then null else ready_at end,
        data = dt, updated_at = now(), ip = crm_req_ip(), ua = left(p->>'ua',300) where opp_id = r.id and doc_id = did returning * into x;
    else x := o; end if;
  end if;
  return jsonb_build_object('saved_at', x.updated_at, 'started_at', x.started_at, 'ready_at', x.ready_at, 'total', crm_contract_now(r)->'total', 'rev', crm_contract_rev(r.id, did));
end $f$;

-- 3) what is saved right now, as one short text: open pages compare it and draw themselves again when another phone or the office changed something
create or replace function public.crm_contract_rev(p_opp uuid, p_doc text) returns text language sql stable security definer set search_path = public as $f$
  select md5(coalesce((select z.data::text||coalesce(z.ready_at::text,'') from crm_sign_drafts z where z.opp_id = p_opp and z.doc_id = p_doc),'')
    ||coalesce((select string_agg(b.id::text, ',' order by b.id) from crm_box_signs b where b.opp_id = p_opp and b.doc_id = p_doc and b.sig_id is null and not b.voided),''))
$f$;
revoke all on function public.crm_contract_rev(uuid, text) from public, anon, authenticated;

do $do$
declare f text := pg_get_functiondef('public.crm_portal(uuid,text,jsonb)'::regprocedure); a text := 'g.doc_id = p->>''doc'' and not g.voided));'; b text := 'g.doc_id = p->>''doc'' and not g.voided), ''rev'', public.crm_contract_rev(r.id, p->>''doc''));';
begin
  if position('crm_contract_rev' in f) = 0 then
    if position(a in f) = 0 then raise exception 'crm_portal has changed'; end if;
    execute replace(f, a, b);
  end if;
end $do$;

-- 4) the office reads the same contract in progress (read only)
create or replace function public.crm_contract_draft(p jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $f$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me crm_users; r crm_opportunities; z crm_sign_drafts; did text := nullif(p->>'doc','');
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
      and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
  if not found then raise exception 'Not allowed'; end if;
  if did is null or did not like '%-contract' or did = 'storage-contract' then raise exception 'Unknown document'; end if;
  select * into r from crm_opportunities where id = nullif(p->>'opp_id','')::uuid;
  if not found then raise exception 'Job not found'; end if;
  select * into z from crm_sign_drafts where opp_id = r.id and doc_id = did;
  return jsonb_build_object('signed', exists(select 1 from crm_signatures g where g.opp_id = r.id and g.doc_id = did and not coalesce(g.voided,false)),
    'draft', case when z.opp_id is not null then jsonb_build_object('name', z.data->>'name', 'signature', z.data->>'signature', 'answers', coalesce(z.data->'answers','{}'::jsonb), 'started_at', z.started_at, 'updated_at', z.updated_at, 'ready_at', z.ready_at) end,
    'boxes', coalesce((select jsonb_agg(jsonb_build_object('box',b.box,'label',b.label,'name',b.signed_name,'img',b.signature,'at',b.signed_at) order by b.box) from crm_box_signs b where b.opp_id = r.id and b.doc_id = did and b.sig_id is null and not b.voided),'[]'::jsonb),
    'now', crm_contract_now(r), 'rev', crm_contract_rev(r.id, did));
end $f$;
revoke all on function public.crm_contract_draft(jsonb) from public, anon;
grant execute on function public.crm_contract_draft(jsonb) to authenticated;

-- 5) the link gets the same short text together with the contract itself, so no change in between is missed
do $do$
declare f text := pg_get_functiondef('public.crm_portal(uuid,text,jsonb)'::regprocedure); a text := 'jsonb_build_object(''drafts'', coalesce(';
begin
  if position('contract_revs' in f) = 0 then
    if position(a in f) = 0 then raise exception 'crm_portal has changed'; end if;
    execute replace(f, a, 'jsonb_build_object(''contract_revs'', (select jsonb_object_agg(v, public.crm_contract_rev(r.id, v)) from unnest(array[''local-contract'',''binding-contract'',''nonbinding-contract'',''ld-contract'',''shared-contract'']) v), ''drafts'', coalesce(');
  end if;
end $do$;
