-- Dec 29, 2026 (Daniel): "press the finish can be pressed from the admin account only. It's still visible on the customer's side,
-- they can click it, but it's not gonna go through."
-- The customer's Finish saves what they filled in, with the time and the amount on the page (crm_sign_drafts.ready). It is not a signed contract.
-- An admin presses Finish on the job: only then the signed record is written, with the customer's own name, signature, answers, page text,
-- time and amount, and who finished it and when. Charges entered later are shown beside it, never as the amount the customer signed.

alter table crm_sign_drafts add column if not exists ready jsonb, add column if not exists ready_at timestamptz,
  add column if not exists ready_snap jsonb, add column if not exists ready_ip text;

-- the customer pressed Finish on the contract page
create or replace function public.crm_sign_ready(r crm_opportunities, p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $fn$
declare did text := nullif(p->>'doc',''); d jsonb; sig text := p->>'signature'; ans jsonb := coalesce(p->'answers','{}'::jsonb); cn jsonb; tot numeric; est jsonb := r.estimate; dt jsonb; first boolean;
begin
  if did is null or did not like '%-contract' or did = 'storage-contract' then raise exception 'Document not found.'; end if;
  cn := crm_contract_now(r); tot := (cn->>'total')::numeric;
  if est is not null and cn->>'src' = 'final' then est := est || jsonb_build_object('calc', cn->'calc'); end if;
  if abs(coalesce(nullif(p->>'shown_total','')::numeric, r.est_total, 0) - coalesce(tot,0)) >= 0.01 then
    raise exception 'The total was just updated to $%. Please refresh the page, check the new total and press Finish again.', to_char(coalesce(tot,0),'FM999,999,990.00');
  end if;
  select e.doc into d from crm_settings s, jsonb_array_elements(s.value) as e(doc)
   where s.key = 'docs' and jsonb_typeof(s.value) = 'array' and e.doc->>'id' = did and coalesce(e.doc->>'stage','estimate') = 'job' and coalesce((e.doc->>'active')::boolean, true) limit 1;
  if d is null then raise exception 'This document is not available. Please contact us.'; end if;
  if r.status not in ('lead','opportunity','booked','completed') then raise exception 'This job is no longer open. Please contact us.'; end if;
  if exists (select 1 from crm_signatures g where g.opp_id = r.id and g.doc_id = did and not g.voided) then raise exception 'This document was already signed.'; end if;
  if coalesce((p->>'agree')::boolean,false) is not true then raise exception 'Please tick the box to agree to this document.'; end if;
  if length(trim(coalesce(p->>'name',''))) < 3 then raise exception 'Please type your full name.'; end if;
  if sig is null or sig !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or length(sig) > 400000 then raise exception 'Please draw your signature.'; end if;
  if jsonb_typeof(ans) <> 'object' or length(ans::text) > 60000 then ans := '{}'::jsonb; end if;
  dt := jsonb_strip_nulls(jsonb_build_object('name', left(trim(p->>'name'),120), 'signature', sig, 'answers', ans, 'shown_total', tot));
  first := not exists (select 1 from crm_sign_drafts where opp_id = r.id and doc_id = did and ready is not null);
  insert into crm_sign_drafts(opp_id, doc_id, data, ip, ua, ready, ready_at, ready_snap, ready_ip)
    values (r.id, did, dt, crm_req_ip(), left(p->>'ua',300),
      jsonb_build_object('doc', did, 'name', trim(p->>'name'), 'agree', true, 'consent', coalesce((p->>'consent')::boolean,false), 'signature', sig, 'answers', ans,
                         'rendered', left(p->>'rendered', 300000), 'ua', left(p->>'ua',300), 'shown_total', tot),
      now(), jsonb_strip_nulls(cn || jsonb_build_object('estimate', est)), crm_req_ip())
    on conflict (opp_id, doc_id) do update set ready = excluded.ready, ready_at = excluded.ready_at, ready_snap = excluded.ready_snap, ready_ip = excluded.ready_ip, updated_at = now();
  if first then
    insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'status',
      coalesce(nullif(d->>'title',''),'Contract')||': the customer ('||trim(p->>'name')||') pressed Finish on the contract page'||coalesce(' at $'||to_char(tot,'FM999,999,990.00'),'')||'. Saved, not finished: an admin presses Finish on the job.','Customer');
  end if;
  return jsonb_build_object('saved', true);
end $fn$;
revoke all on function public.crm_sign_ready(crm_opportunities, jsonb) from public, anon, authenticated;

-- the admin's Finish on the job
create or replace function public.crm_contract_finish(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $fn$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me crm_users; r crm_opportunities; z crm_sign_drafts; did text := nullif(p->>'doc',''); new_id uuid; cn jsonb; ttl text; ct numeric;
  f constant text := 'FMMM/FMDD/YYYY FMHH12:MI AM';
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
      and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
  if not found then raise exception 'Not allowed'; end if;
  if lower(coalesce(me.role,'')) <> 'admin' then raise exception 'Only an admin can finish a contract.'; end if;
  select * into r from crm_opportunities where id = nullif(p->>'opp_id','')::uuid for update;
  if not found then raise exception 'Job not found'; end if;
  if did is null then select doc_id into did from crm_sign_drafts where opp_id = r.id order by updated_at desc limit 1; end if;
  select * into z from crm_sign_drafts where opp_id = r.id and doc_id = did;
  if not found or z.ready is null then
    raise exception 'The customer has not pressed Finish on the contract page yet, or changed something after pressing it. Ask them to press the green Finish button, then press Finish here.';
  end if;
  new_id := crm_sign_doc(r, z.ready || jsonb_build_object('_snap', z.ready_snap, '_at', z.ready_at, '_ip', z.ready_ip, '_by', me.name), 'online', 'Customer');
  update crm_signatures set closed_at = now(), closed_by = me.name where id = new_id;
  cn := crm_contract_now(r); ct := (z.ready_snap->>'total')::numeric;
  select doc_title into ttl from crm_signatures where id = new_id;
  insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'status',
    ttl||': finished by '||me.name||'. The customer pressed Finish on '||to_char(z.ready_at at time zone 'America/Los_Angeles', f)||coalesce(' at $'||to_char(ct,'FM999,999,990.00'),'')
    ||case when abs(coalesce((cn->>'total')::numeric,0) - coalesce(ct,0)) >= 0.01 then '. Final charges: $'||to_char((cn->>'total')::numeric,'FM999,999,990.00') else '' end||'.', me.name);
  begin insert into crm_audit(who, role, action, opp_id, quote_number, detail) values (me.name, me.role, 'doc_finish', r.id, r.quote_number, ttl||' finished; customer amount $'||coalesce(to_char(ct,'FM999,999,990.00'),'')); exception when others then null; end;
  return jsonb_build_object('id', new_id, 'total', ct, 'now', cn - 'calc');
end $fn$;
revoke all on function public.crm_contract_finish(jsonb) from public, anon;
grant execute on function public.crm_contract_finish(jsonb) to authenticated;

-- patches to the live functions, by text
do $do$
declare s text;
  procedure_missing constant text := 'contract_admin_finish: piece not found in ';
begin
  -- crm_sign_doc: a contract finished by the admin is written with the customer's own time, amount and charges
  select pg_get_functiondef(p.oid) into s from pg_proc p where proname='crm_sign_doc' and pronamespace='public'::regnamespace;
  if position('_snap' in s) = 0 then
    if position('con boolean := false; st timestamptz;' in s) = 0 or position('con := true; cn := crm_contract_now(r); tot := (cn->>''total'')::numeric;' in s) = 0
       or position('select started_at into st from crm_sign_drafts' in s) = 0
       or position('insert into crm_signatures(opp_id,doc_id,doc_title,signed_name,signature,total,answers,snapshot,ua,via,by_user,ip,doc_hash)' in s) = 0
       or position('''total_src'', cn->''src'')) else' in s) = 0 or position('via, by_user, public.crm_req_ip(),' in s) = 0
       or position('values (r.id, did, coalesce(nullif(d->>''title'',''''),''Document''), trim(p->>''name''), sig, tot, ans,' in s) = 0 then
      raise exception '%crm_sign_doc', procedure_missing; end if;
    s := replace(s, 'con boolean := false; st timestamptz;', 'con boolean := false; st timestamptz; snap jsonb; cat timestamptz;');
    s := replace(s, 'con := true; cn := crm_contract_now(r); tot := (cn->>''total'')::numeric;',
      'con := true; if jsonb_typeof(p->''_snap'') = ''object'' then snap := p->''_snap''; cat := nullif(p->>''_at'','''')::timestamptz; end if;
    cn := coalesce(snap - ''estimate'', crm_contract_now(r)); tot := (cn->>''total'')::numeric;
    if snap is not null then est := coalesce(snap->''estimate'', est); p := p || jsonb_build_object(''shown_total'', tot); end if;');
    s := replace(s, 'if est is not null and cn->>''src'' = ''final'' then', 'if snap is null and est is not null and cn->>''src'' = ''final'' then');
    s := replace(s, 'insert into crm_signatures(opp_id,doc_id,doc_title,signed_name,signature,total,answers,snapshot,ua,via,by_user,ip,doc_hash)',
      'insert into crm_signatures(signed_at,opp_id,doc_id,doc_title,signed_name,signature,total,answers,snapshot,ua,via,by_user,ip,doc_hash)');
    s := replace(s, 'values (r.id, did, coalesce(nullif(d->>''title'',''''),''Document''), trim(p->>''name''), sig, tot, ans,',
      'values (coalesce(cat, now()), r.id, did, coalesce(nullif(d->>''title'',''''),''Document''), trim(p->>''name''), sig, tot, ans,');
    s := replace(s, '''total_src'', cn->''src'')) else',
      '''total_src'', cn->''src'', ''customer_at'', cat, ''finished_at'', case when snap is not null then now() end, ''finished_by'', case when snap is not null then p->>''_by'' end)) else');
    s := replace(s, 'via, by_user, public.crm_req_ip(),', 'via, by_user, case when snap is not null then p->>''_ip'' else public.crm_req_ip() end,');
    execute s;
  end if;

  -- crm_portal: the customer's Finish on a contract saves; it never signs. Nobody outside can pass the admin's fields.
  select pg_get_functiondef(p.oid) into s from pg_proc p where proname='crm_portal' and pronamespace='public'::regnamespace;
  if position('crm_sign_ready' in s) = 0 then
    if position('perform public.crm_sign_doc(r, p, ''online'', ''Customer'');' in s) = 0
       or position('jsonb_build_object(''doc_id'',z.doc_id,''started_at'',z.started_at,''updated_at'',z.updated_at)' in s) = 0 then raise exception '%crm_portal', procedure_missing; end if;
    s := replace(s, 'perform public.crm_sign_doc(r, p, ''online'', ''Customer'');',
      'if p->>''doc'' like ''%-contract'' and p->>''doc'' <> ''storage-contract'' then perform public.crm_sign_ready(r, p);
    else perform public.crm_sign_doc(r, p - ''_snap'' - ''_at'' - ''_ip'' - ''_by'', ''online'', ''Customer''); end if;');
    s := replace(s, 'jsonb_build_object(''doc_id'',z.doc_id,''started_at'',z.started_at,''updated_at'',z.updated_at)',
      'jsonb_build_object(''doc_id'',z.doc_id,''started_at'',z.started_at,''updated_at'',z.updated_at,''ready_at'',z.ready_at)');
    execute s;
  end if;

  -- crm_sign_draft_save: a change made after the customer pressed Finish takes the press back
  select pg_get_functiondef(p.oid) into s from pg_proc p where proname='crm_sign_draft_save' and pronamespace='public'::regnamespace;
  if position('ready = case' in s) = 0 then
    if position('do update set data = excluded.data, updated_at = now(), ip = excluded.ip, ua = excluded.ua returning' in s) = 0 then raise exception '%crm_sign_draft_save', procedure_missing; end if;
    s := replace(s, 'do update set data = excluded.data, updated_at = now(), ip = excluded.ip, ua = excluded.ua returning',
      'do update set ready = case when coalesce((p->>''edit'')::boolean,false) and (excluded.data - ''shown_total'' - ''agree'' - ''econsent'') is distinct from (crm_sign_drafts.data - ''shown_total'' - ''agree'' - ''econsent'') then null else crm_sign_drafts.ready end,
        ready_at = case when coalesce((p->>''edit'')::boolean,false) and (excluded.data - ''shown_total'' - ''agree'' - ''econsent'') is distinct from (crm_sign_drafts.data - ''shown_total'' - ''agree'' - ''econsent'') then null else crm_sign_drafts.ready_at end,
        data = excluded.data, updated_at = now(), ip = excluded.ip, ua = excluded.ua returning');
    s := replace(s, '''started_at'', x.started_at,', '''started_at'', x.started_at, ''ready_at'', x.ready_at,');
    execute s;
  end if;

  -- crm_contract_clear: status says when the customer pressed Finish; clearing a signature or a box takes the press back
  select pg_get_functiondef(p.oid) into s from pg_proc p where proname='crm_contract_clear' and pronamespace='public'::regnamespace;
  if position('ready_at' in s) = 0 then
    if position('''draft'', case when z.opp_id is not null then jsonb_build_object(''started_at'',z.started_at,' in s) = 0
       or position('update crm_sign_drafts set data = data - ''signature'', updated_at = now()' in s) = 0
       or position('update crm_box_signs set voided = true where id = bx.id;' in s) = 0
       or position('''can_clear'',' in s) = 0 then raise exception '%crm_contract_clear', procedure_missing; end if;
    s := replace(s, '''draft'', case when z.opp_id is not null then jsonb_build_object(''started_at'',z.started_at,',
      '''draft'', case when z.opp_id is not null then jsonb_build_object(''ready_at'',z.ready_at,''ready_total'',z.ready_snap->''total'',''started_at'',z.started_at,');
    s := replace(s, 'update crm_sign_drafts set data = data - ''signature'', updated_at = now()', 'update crm_sign_drafts set data = data - ''signature'', ready = null, ready_at = null, ready_snap = null, updated_at = now()');
    s := replace(s, 'update crm_box_signs set voided = true where id = bx.id;', 'update crm_box_signs set voided = true where id = bx.id; update crm_sign_drafts set ready = null, ready_at = null, ready_snap = null where opp_id = r.id and doc_id = did;');
    s := replace(s, '''can_clear'',', '''can_finish'', lower(coalesce(me.role,'''')) = ''admin'', ''can_clear'',');
    execute s;
  end if;

  -- crm_opp_bundle: the job knows that the customer pressed Finish
  select pg_get_functiondef(p.oid) into s from pg_proc p where proname='crm_opp_bundle' and pronamespace='public'::regnamespace;
  if position('ready_at' in s) = 0 then
    if position('''drawn'',z.data ? ''signature'',''started_at'',z.started_at,' in s) = 0 then raise exception '%crm_opp_bundle', procedure_missing; end if;
    s := replace(s, '''drawn'',z.data ? ''signature'',''started_at'',z.started_at,', '''drawn'',z.data ? ''signature'',''ready_at'',z.ready_at,''ready_total'',z.ready_snap->''total'',''started_at'',z.started_at,');
    execute s;
  end if;
end $do$;
