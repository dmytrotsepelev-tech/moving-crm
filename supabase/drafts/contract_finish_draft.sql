-- Dec 29, 2026 (Daniel): "The contract is not signed until he clicks finish. So he can change the contract until he clicks finish."
-- 1. What the customer fills in (initials, choices, name, signature) is saved as "started, not finished" (crm_sign_drafts). It is NOT a signature:
--    it is kept apart from crm_signatures, so nothing can count, show or print it as signed.
-- 2. Until Finish the contract shows the job's amount as it is now: the final charges, or the estimate while there are none.
-- 3. Finish signs the contract for the total that was on the screen. If the office changed it in between, the page is refused and shows the new one.
-- 4. A signed contract always shows the charges it was signed with. A later change shows above it as "Updated final total"; the signed record stays.
create table if not exists public.crm_sign_drafts(
  opp_id uuid not null references public.crm_opportunities(id) on delete cascade, doc_id text not null,
  data jsonb not null default '{}'::jsonb, started_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  ip text, ua text, primary key (opp_id, doc_id));
alter table public.crm_sign_drafts enable row level security;
revoke all on public.crm_sign_drafts from public, anon, authenticated;

-- When the amount of the job changed, for the "changed on" line.
create table if not exists public.crm_total_log(
  id bigint generated always as identity primary key, opp_id uuid not null references public.crm_opportunities(id) on delete cascade,
  at timestamptz not null default now(), old_total numeric, new_total numeric);
create index if not exists crm_total_log_opp on public.crm_total_log(opp_id, at desc);
alter table public.crm_total_log enable row level security;
revoke all on public.crm_total_log from public, anon, authenticated;
create or replace function public.crm_total_log_trg() returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  insert into crm_total_log(opp_id, old_total, new_total) values (new.id, old.est_total, new.est_total);
  return null;
end $function$;
revoke all on function public.crm_total_log_trg() from public, anon, authenticated;
drop trigger if exists crm_total_log on public.crm_opportunities;
create trigger crm_total_log after update of est_total on public.crm_opportunities for each row when (old.est_total is distinct from new.est_total) execute function public.crm_total_log_trg();

-- What the contract charges right now: the final charges once Accounting posted them, else the estimate.
create or replace function public.crm_contract_now(r public.crm_opportunities) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
declare f jsonb; c jsonb := coalesce(r.estimate->'calc','{}'::jsonb); tot numeric; L jsonb := '[]'::jsonb; s numeric; tm text := ''; dr numeric; x jsonb; fat timestamptz;
begin
  select a.final, a.charges_at into f, fat from crm_job_acct a where a.opp_id = r.id;
  if jsonb_typeof(f) is distinct from 'object' or jsonb_typeof(f->'final_total') is distinct from 'number' then
    return jsonb_build_object('total', r.est_total, 'calc', c, 'src', 'estimate', 'paid', r.payments_total,
      'at', (select max(l.at) from crm_total_log l where l.opp_id = r.id));
  end if;
  tot := (f->>'final_total')::numeric;
  if jsonb_typeof(f->'lines') = 'array' and jsonb_array_length(f->'lines') > 0 then
    begin
      if f->>'start_at' is not null and f->>'end_at' is not null then
        tm := to_char((f->>'start_at')::timestamptz at time zone 'America/Los_Angeles','FMHH12:MI AM')||' to '||to_char((f->>'end_at')::timestamptz at time zone 'America/Los_Angeles','FMHH12:MI AM');
        if (f->>'end_at')::timestamptz > now() then tm := tm||' estimated finish'; end if;
        dr := round(coalesce((f->>'drive_hours')::numeric,0)*60);
        if dr > 0 then tm := tm||' + '||dr||' min double drive time'; end if;
        tm := ' ('||tm||')';
      end if;
    exception when others then tm := ''; end;
    for x in select v from jsonb_array_elements(f->'lines') with ordinality t(v,n) order by n loop
      continue when coalesce((x->>'amount')::numeric,0) = 0 and coalesce(x->>'name','') = '';
      L := L || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('k','ch','label',x->>'name','amount',coalesce((x->>'amount')::numeric,0),'disc',0,
        'cat',coalesce((select e->>'cat' from jsonb_array_elements(case when jsonb_typeof(c->'lines')='array' then c->'lines' else '[]'::jsonb end) e where e->>'label' = x->>'name' limit 1),
                       case when x->>'name' ~* 'labor' then 'MovingLabor' when x->>'name' ~* 'fuel' then 'FuelSurcharges' else 'Other' end),
        'detail',case when x->>'qty' is null or x->>'rate' is null then
                   (select e->>'detail' from jsonb_array_elements(case when jsonb_typeof(c->'lines')='array' then c->'lines' else '[]'::jsonb end) e
                     where e->>'label' = x->>'name' and coalesce((e->>'amount')::numeric,0) - coalesce((e->>'disc')::numeric,0) = (x->>'amount')::numeric limit 1)
                 when x->>'name' ~* 'labor' and x->>'name' ~* 'hour' then
                   coalesce(nullif(f->>'trucks',''),'1')||' truck'||case when coalesce(nullif(f->>'trucks',''),'1') = '1' then '' else 's' end||', '||coalesce(nullif(f->>'crew','')||' movers ','')||'@ $'||to_char((x->>'rate')::numeric,'FM999,990.00')||' / hr × '||trim_scale((x->>'qty')::numeric)||' hrs'||tm
                 else trim_scale((x->>'qty')::numeric)||' @ $'||to_char((x->>'rate')::numeric,'FM999,990.00') end)));
    end loop;
  else L := case when jsonb_typeof(c->'lines') = 'array' then c->'lines' else '[]'::jsonb end; end if;
  select coalesce(sum(coalesce((e->>'amount')::numeric,0) - coalesce((e->>'disc')::numeric,0)),0) into s from jsonb_array_elements(L) e;
  if abs(tot - s) >= 0.01 then
    L := L || jsonb_build_array(jsonb_build_object('k','ch','label','Adjustment to the final charges','cat','Other','detail','','amount',tot - s,'disc',0));
  end if;
  return jsonb_build_object('total', tot, 'src', 'final', 'paid', r.payments_total, 'at', fat, 'hours', f->'billable_hours', 'calc', (c - 'range') || jsonb_build_object('lines', L, 'subtotal', tot, 'discount', 0, 'total', tot));
end $function$;
revoke all on function public.crm_contract_now(public.crm_opportunities) from public, anon, authenticated;

-- The customer's page saves what is filled in so far. Never a signature.
create or replace function public.crm_sign_draft_save(r public.crm_opportunities, p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare did text := nullif(p->>'doc',''); d jsonb; dt jsonb; sig text := nullif(p->>'signature',''); x crm_sign_drafts; isnew boolean;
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
  isnew := not exists (select 1 from crm_sign_drafts where opp_id = r.id and doc_id = did);
  insert into crm_sign_drafts(opp_id, doc_id, data, ip, ua) values (r.id, did, dt, crm_req_ip(), left(p->>'ua',300))
    on conflict (opp_id, doc_id) do update set data = excluded.data, updated_at = now(), ip = excluded.ip, ua = excluded.ua returning * into x;
  if isnew then
    insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'status',coalesce(nullif(d->>'title',''),'Contract')||' started on the customer page, not finished. It counts only after the customer presses Finish.','Customer');
  end if;
  return jsonb_build_object('saved_at', x.updated_at, 'started_at', x.started_at, 'total', crm_contract_now(r)->'total');
end $function$;
revoke all on function public.crm_sign_draft_save(public.crm_opportunities, jsonb) from public, anon, authenticated;

-- Small changes to the functions as they are in the database (each piece must be found, or nothing is applied).
do $mig$
declare d text; n text; miss constant text := 'contract_finish: piece not found in ';
begin
  -- customer page: the amount now, and for a signed contract the charges it was signed with
  d := pg_get_functiondef('public.crm_portal_payload(public.crm_opportunities)'::regprocedure);
  n := replace(d, $a$'doc',g.snapshot->'doc') order by$a$, $a$'doc',g.snapshot->'doc','calc',case when g.doc_id like '%-contract' then coalesce(g.snapshot->'estimate_signed',g.snapshot->'estimate')->'calc' end) order by$a$);
  if n = d then raise exception '%', miss||'payload 1'; end if; d := n;
  n := replace(d, $a$    'est_total', r.est_total, 'last_signed_total'$a$, $a$    'contract_now', crm_contract_now(r), 'est_total', r.est_total, 'last_signed_total'$a$);
  if n = d then raise exception '%', miss||'payload 2'; end if; execute n;

  d := pg_get_functiondef('public.crm_portal(uuid,text,jsonb)'::regprocedure);
  n := replace(d, $a$  elsif action = 'reserve' then$a$, $a$  elsif action = 'doc_save' then
    return public.crm_sign_draft_save(r, p);
  elsif action = 'doc_total' then
    return (public.crm_contract_now(r) - 'calc') || jsonb_build_object('signed', exists(select 1 from crm_signatures g where g.opp_id = r.id and g.doc_id = p->>'doc' and not g.voided));
  elsif action = 'reserve' then$a$);
  if n = d then raise exception '%', miss||'portal 1'; end if; d := n;
  n := replace(d, $a$  return public.crm_portal_payload(r) || jsonb_build_object('can_reserve',$a$, $a$  return public.crm_portal_payload(r) || jsonb_build_object('drafts', coalesce((select jsonb_agg(z.data || jsonb_build_object('doc_id',z.doc_id,'started_at',z.started_at,'updated_at',z.updated_at)) from crm_sign_drafts z where z.opp_id = r.id),'[]'::jsonb), 'can_reserve',$a$);
  if n = d then raise exception '%', miss||'portal 2'; end if; execute n;

  -- signing: the total on the screen is the total that is saved, or nothing is
  d := pg_get_functiondef('public.crm_sign_doc(public.crm_opportunities,jsonb,text,text)'::regprocedure);
  n := replace(replace(d, 'r.est_total', 'tot'), $a$'estimate', r.estimate,$a$, $a$'estimate', est,$a$);
  n := replace(n, $a$ans jsonb := coalesce(p->'answers','{}'::jsonb);$a$, $a$ans jsonb := coalesce(p->'answers','{}'::jsonb); cn jsonb; tot numeric := r.est_total; est jsonb := r.estimate; con boolean := false; st timestamptz;$a$);
  if position('cn jsonb' in n) = 0 or position($a$'estimate', est,$a$ in n) = 0 then raise exception '%', miss||'sign_doc 1'; end if; d := n;
  n := replace(d, $a$  if did is null then raise exception 'Document not found.'; end if;$a$, $a$  if did is null then raise exception 'Document not found.'; end if;
  if did like '%-contract' and did <> 'storage-contract' then
    con := true; cn := crm_contract_now(r); tot := (cn->>'total')::numeric;
    if est is not null and cn->>'src' = 'final' then est := est || jsonb_build_object('calc', cn->'calc'); end if;
    if abs(coalesce(nullif(p->>'shown_total','')::numeric, r.est_total, 0) - coalesce(tot,0)) >= 0.01 then
      raise exception 'The total was just updated to $%. Please refresh the page, check the new total and press Finish again.', to_char(coalesce(tot,0),'FM999,999,990.00');
    end if;
    select started_at into st from crm_sign_drafts where opp_id = r.id and doc_id = did;
  end if;$a$);
  if n = d then raise exception '%', miss||'sign_doc 2'; end if; d := n;
  n := replace(d, $a$'rendered', left(p->>'rendered', 300000))$a$, $a$'rendered', left(p->>'rendered', 300000)) || case when con then jsonb_strip_nulls(jsonb_build_object('started_at', st, 'hours', cn->'hours', 'total_src', cn->'src')) else '{}'::jsonb end$a$);
  if n = d then raise exception '%', miss||'sign_doc 3'; end if; d := n;
  n := replace(d, $a$  return new_id;$a$, $a$  if con then delete from crm_sign_drafts where opp_id = r.id and doc_id = did; end if;
  return new_id;$a$);
  if n = d then raise exception '%', miss||'sign_doc 4'; end if; execute n;

  -- signed copy in the office: always the charges it was signed with, plus the amount as it is now
  d := pg_get_functiondef('public.crm_signed_doc(jsonb)'::regprocedure);
  n := replace(d, $a$jsonb_build_object('estimate_signed', coalesce(snapshot->'estimate_signed', snapshot->'estimate'), 'total_signed', coalesce((snapshot->>'total_signed')::numeric, total), 'estimate', r.estimate, 'total_closed', r.est_total)$a$, $a$jsonb_build_object('total_signed', total, 'total_closed', total)$a$);
  if n = d then raise exception '%', miss||'signed_doc 1'; end if; d := n;
  n := replace(d, $a$case when r.est_total is not null then ' (job total $'||to_char(r.est_total,'FM999,999,990.00')||')' else '' end, me.name);$a$, $a$case when g.total is not null then ' (signed for $'||to_char(g.total,'FM999,999,990.00')||')' else '' end, me.name);$a$);
  if n = d then raise exception '%', miss||'signed_doc 2'; end if; d := n;
  n := replace(d, $a$  is_open := g.closed_at is null and g.doc_id$a$, $a$  select * into r from crm_opportunities where id = g.opp_id;
  is_open := g.closed_at is null and g.doc_id$a$);
  if n = d then raise exception '%', miss||'signed_doc 3'; end if; d := n;
  n := replace(d, $a$'total',case when is_open then g.total else coalesce((g.snapshot->>'total_closed')::numeric, g.total) end,$a$, $a$'total',g.total,'now',case when g.doc_id like '%-contract' and g.doc_id <> 'storage-contract' then crm_contract_now(r) end,$a$);
  if n = d then raise exception '%', miss||'signed_doc 4'; end if; d := n;
  n := replace(d, $a$'estimate',case when is_open then null else g.snapshot->'estimate' end$a$, $a$'estimate',coalesce(g.snapshot->'estimate_signed',g.snapshot->'estimate')$a$);
  if n = d then raise exception '%', miss||'signed_doc 5'; end if; execute n;

  -- the job page: the contract's amount, and contracts that are started but not finished
  d := pg_get_functiondef('public.crm_opp_bundle(public.crm_opportunities)'::regprocedure);
  n := replace(d, $a$    'signatures', coalesce($a$, $a$    'contract_now', crm_contract_now(r),
    'drafts', coalesce((select jsonb_agg(jsonb_build_object('doc_id',z.doc_id,'name',z.data->>'name','drawn',z.data ? 'signature','started_at',z.started_at,'updated_at',z.updated_at) order by z.updated_at desc) from crm_sign_drafts z where z.opp_id = r.id),'[]'::jsonb),
    'signatures', coalesce($a$);
  if n = d then raise exception '%', miss||'bundle'; end if; execute n;

  d := pg_get_functiondef('public.crm_job_pulse(uuid)'::regprocedure);
  n := replace(d, $a$b.opp_id=o.id and not b.voided))$a$, $a$b.opp_id=o.id and not b.voided), (select max(z.updated_at) from crm_sign_drafts z where z.opp_id=o.id))$a$);
  if n = d then raise exception '%', miss||'pulse'; end if;
  execute n;
end $mig$;
