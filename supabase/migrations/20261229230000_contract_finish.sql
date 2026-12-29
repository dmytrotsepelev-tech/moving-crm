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

-- Dec 29, 2026 (Daniel): "after I sign, there's a way I can refresh it somehow, because it might be by accident signed."
-- The office clears a contract, or one box of it, so it can be signed again. Nothing is deleted: a signature is voided and stays in its table,
-- an unfinished page is moved here whole, and every clearing is written down with who, when and why.
create table if not exists public.crm_sign_clears(
  id bigint generated always as identity primary key, opp_id uuid not null references public.crm_opportunities(id) on delete cascade, doc_id text not null,
  what text not null, was text, sig_id uuid, box_ids uuid[], draft jsonb, reason text not null, by_user text not null, by_role text, at timestamptz not null default now());
create index if not exists crm_sign_clears_opp on public.crm_sign_clears(opp_id, at desc);
alter table public.crm_sign_clears enable row level security;
revoke all on public.crm_sign_clears from public, anon, authenticated;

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
  n := replace(d, $a$'doc',g.snapshot->'doc') order by$a$, $a$'doc',g.snapshot->'doc','calc',case when g.doc_id like '%-contract' and g.snapshot ? 'total_src' then coalesce(g.snapshot->'estimate_signed',g.snapshot->'estimate')->'calc' end,'started_at',g.snapshot->'started_at','total_src',g.snapshot->'total_src') order by$a$);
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
  if did like '%-contract' and did <> 'storage-contract' and via = 'online' then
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

  -- signed copy in the office: a contract signed with the Finish step always shows the charges it was signed with, plus the amount as it is now.
  -- Contracts signed before Dec 29, 2026 are answered exactly as before.
  d := pg_get_functiondef('public.crm_signed_doc(jsonb)'::regprocedure);
  n := replace(d, $a$  is_open := g.closed_at is null and g.doc_id$a$, $a$  select * into r from crm_opportunities where id = g.opp_id;
  is_open := g.closed_at is null and g.doc_id$a$);
  if n = d then raise exception '%', miss||'signed_doc 1'; end if; d := n;
  n := replace(d, $a$'total',case when is_open then g.total else coalesce((g.snapshot->>'total_closed')::numeric, g.total) end,$a$, $a$'total',case when is_open or g.snapshot ? 'total_src' then g.total else coalesce((g.snapshot->>'total_closed')::numeric, g.total) end,'now',case when g.snapshot ? 'total_src' then crm_contract_now(r) - 'calc' end,'started_at',g.snapshot->'started_at',$a$);
  if n = d then raise exception '%', miss||'signed_doc 2'; end if; d := n;
  n := replace(d, $a$'estimate',case when is_open then null else g.snapshot->'estimate' end$a$, $a$'estimate',case when g.snapshot ? 'total_src' then coalesce(g.snapshot->'estimate_signed',g.snapshot->'estimate') when is_open then null else g.snapshot->'estimate' end$a$);
  if n = d then raise exception '%', miss||'signed_doc 3'; end if; execute n;

  -- the job page: the contract's amount, and contracts that are started but not finished
  d := pg_get_functiondef('public.crm_opp_bundle(public.crm_opportunities)'::regprocedure);
  n := replace(d, $a$    'signatures', coalesce($a$, $a$    'contract_now', crm_contract_now(r),
    'contract_clears', coalesce((select jsonb_agg(jsonb_build_object('doc_id',c.doc_id,'what',c.what,'was',c.was,'reason',c.reason,'by',c.by_user,'at',c.at) order by c.at desc) from (select * from crm_sign_clears c0 where c0.opp_id = r.id order by c0.at desc limit 10) c),'[]'::jsonb),
    'box_waiting', (select count(*) from crm_box_signs x where x.opp_id = r.id and x.sig_id is null and not x.voided),
    'drafts', coalesce((select jsonb_agg(jsonb_build_object('doc_id',z.doc_id,'name',z.data->>'name','drawn',z.data ? 'signature','started_at',z.started_at,'updated_at',z.updated_at) order by z.updated_at desc) from crm_sign_drafts z where z.opp_id = r.id),'[]'::jsonb),
    'signatures', coalesce($a$);
  if n = d then raise exception '%', miss||'bundle'; end if; execute n;

  d := pg_get_functiondef('public.crm_job_pulse(uuid)'::regprocedure);
  n := replace(d, $a$b.opp_id=o.id and not b.voided))$a$, $a$b.opp_id=o.id and not b.voided), (select max(z.updated_at) from crm_sign_drafts z where z.opp_id=o.id), (select max(c.at) from crm_sign_clears c where c.opp_id=o.id))$a$);
  if n = d then raise exception '%', miss||'pulse'; end if;
  execute n;
end $mig$;


-- The office's "Clear" on the job: signed-in office users only. action 'status' answers where the contract stands; 'clear' voids.
create or replace function public.crm_contract_clear(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me crm_users; r crm_opportunities; g crm_signatures; z crm_sign_drafts;
  did text := nullif(p->>'doc',''); what text := coalesce(p->>'what',''); why text := left(trim(coalesce(p->>'reason','')),300); fin boolean; b int; ids uuid[] := '{}'; was text; ttl text; bx crm_box_signs; old jsonb;
  f constant text := 'FMMM/FMDD/YYYY FMHH12:MI AM';
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
      and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
  if not found then raise exception 'Not allowed'; end if;
  select * into r from crm_opportunities where id = nullif(p->>'opp_id','')::uuid for update;
  if not found then raise exception 'Job not found'; end if;
  if did is null then
    select x into did from (select doc_id x, signed_at t from crm_signatures where opp_id = r.id and not voided and doc_id like '%-contract' and doc_id <> 'storage-contract'
      union all select doc_id, updated_at from crm_sign_drafts where opp_id = r.id
      union all select doc_id, signed_at from crm_box_signs where opp_id = r.id and not voided and doc_id is not null
      union all select doc_id, at - interval '100 years' from crm_sign_clears where opp_id = r.id) q order by t desc limit 1;
  end if;
  if did is not null and (did not like '%-contract' or did = 'storage-contract') then raise exception 'Unknown document'; end if;
  select * into g from crm_signatures where opp_id = r.id and doc_id = did and not coalesce(voided,false) order by signed_at desc limit 1;
  fin := found;
  select * into z from crm_sign_drafts where opp_id = r.id and doc_id = did;
  select coalesce(case when fin then g.doc_title end, (select e.doc->>'title' from crm_settings s, jsonb_array_elements(s.value) as e(doc) where s.key = 'docs' and jsonb_typeof(s.value) = 'array' and e.doc->>'id' = did limit 1), 'Contract') into ttl;

  if p->>'action' = 'clear' then
    if lower(coalesce(me.role,'')) not in ('admin','dispatcher','dispatch','office') then raise exception 'Only the office (admin or dispatcher) can clear a contract.'; end if;
    if did is null then raise exception 'There is nothing to clear on this job.'; end if;
    if length(why) < 3 then raise exception 'Type the reason for clearing.'; end if;
    if fin and coalesce((p->>'confirm')::boolean,false) is not true then raise exception 'This contract is finished and signed. Confirm that you want to clear it.'; end if;
    if what = 'all' then
      select coalesce(array_agg(x.id),'{}') into ids from crm_box_signs x where x.opp_id = r.id and not x.voided and ((fin and x.sig_id = g.id) or (x.sig_id is null and x.doc_id = did));
      if not fin and z.opp_id is null and cardinality(ids) = 0 then raise exception 'There is nothing to clear on this contract.'; end if;
      update crm_box_signs set voided = true where id = any(ids);
      if fin then update crm_signatures set voided = true where id = g.id; end if;
      if z.opp_id is not null then old := z.data || jsonb_build_object('started_at', z.started_at, 'updated_at', z.updated_at, 'ip', z.ip, 'ua', z.ua); delete from crm_sign_drafts where opp_id = r.id and doc_id = did; end if;
      was := case when fin then 'the whole contract, finished and signed by '||g.signed_name||' on '||to_char(g.signed_at at time zone 'America/Los_Angeles', f)||coalesce(' for $'||to_char(g.total,'FM999,999,990.00'),'')
                  else 'the whole contract, started and not finished'||coalesce(' (started '||to_char(z.started_at at time zone 'America/Los_Angeles', f)||')','') end
             ||case when cardinality(ids) > 0 then ', with '||cardinality(ids)||' signature box'||case when cardinality(ids) = 1 then '' else 'es' end else '' end;
    elsif what = 'signature' then
      if fin then raise exception 'This contract is finished. The customer signature is the contract itself: clear the whole contract.'; end if;
      if z.opp_id is null or not (z.data ? 'signature') then raise exception 'There is no customer signature to clear.'; end if;
      old := z.data || jsonb_build_object('started_at', z.started_at, 'updated_at', z.updated_at, 'ip', z.ip, 'ua', z.ua);
      update crm_sign_drafts set data = data - 'signature', updated_at = now() where opp_id = r.id and doc_id = did;
      was := 'the customer signature'||coalesce(' drawn for '||nullif(z.data->>'name',''),'')||' (contract not finished)';
    elsif what = 'box' then
      b := (p->>'box')::int;
      select * into bx from crm_box_signs x where x.opp_id = r.id and not x.voided and x.box = b and ((fin and x.sig_id = g.id) or (x.sig_id is null and x.doc_id = did)) order by x.signed_at desc limit 1;
      if not found then raise exception 'That box is not signed.'; end if;
      update crm_box_signs set voided = true where id = bx.id; ids := array[bx.id];
      was := coalesce(nullif(bx.label,''),'Signature box '||b)||', signed by '||bx.signed_name||' on '||to_char(bx.signed_at at time zone 'America/Los_Angeles', f);
    else raise exception 'Choose what to clear.'; end if;
    insert into crm_sign_clears(opp_id,doc_id,what,was,sig_id,box_ids,draft,reason,by_user,by_role)
      values (r.id, did, what, was, case when fin and what = 'all' then g.id end, nullif(ids,'{}'), old, why, me.name, me.role);
    insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'status',ttl||': cleared by '||me.name||' so it can be signed again: '||was||'. Reason: '||why||'. The cleared record is kept.', me.name);
    begin insert into crm_audit(who, role, action, opp_id, quote_number, detail) values (me.name, me.role, 'doc_clear', r.id, r.quote_number, ttl||': '||was||'. Reason: '||why); exception when others then null; end;
    select * into g from crm_signatures where opp_id = r.id and doc_id = did and not coalesce(voided,false) order by signed_at desc limit 1; fin := found;
    select * into z from crm_sign_drafts where opp_id = r.id and doc_id = did;
  end if;

  return jsonb_build_object('doc_id', did, 'title', ttl, 'quote_number', r.quote_number, 'token', r.portal_token,
    'can_clear', lower(coalesce(me.role,'')) in ('admin','dispatcher','dispatch','office'),
    'now', crm_contract_now(r) - 'calc',
    'signature', case when fin then jsonb_build_object('id',g.id,'signed_at',g.signed_at,'signed_name',g.signed_name,'total',g.total,'closed_at',g.closed_at,'closed_by',g.closed_by,'started_at',g.snapshot->'started_at','finish',g.snapshot ? 'total_src') end,
    'draft', case when z.opp_id is not null then jsonb_build_object('started_at',z.started_at,'updated_at',z.updated_at,'name',z.data->>'name','signature',z.data ? 'signature',
        'initials',(select count(*) from jsonb_array_elements_text(case when jsonb_typeof(z.data#>'{answers,ginits}')='array' then z.data#>'{answers,ginits}' else '[]'::jsonb end) t(v) where v <> '')
                  +(select count(*) from jsonb_array_elements_text(case when jsonb_typeof(z.data#>'{answers,inits}')='array' then z.data#>'{answers,inits}' else '[]'::jsonb end) t(v) where v <> '')) end,
    'boxes', coalesce((select jsonb_agg(jsonb_build_object('box',x.box,'label',x.label,'name',x.signed_name,'at',x.signed_at,'by',x.by_user) order by x.box) from crm_box_signs x
        where x.opp_id = r.id and not x.voided and ((fin and x.sig_id = g.id) or (x.sig_id is null and x.doc_id = did))),'[]'::jsonb),
    'clears', coalesce((select jsonb_agg(jsonb_build_object('what',c.what,'was',c.was,'reason',c.reason,'by',c.by_user,'at',c.at) order by c.at desc) from crm_sign_clears c where c.opp_id = r.id and c.doc_id = did),'[]'::jsonb));
end $function$;
revoke all on function public.crm_contract_clear(jsonb) from public, anon;
grant execute on function public.crm_contract_clear(jsonb) to authenticated;
