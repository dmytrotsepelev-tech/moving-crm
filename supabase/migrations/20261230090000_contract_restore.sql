-- Dec 29, 2026 (Daniel): "make sure I could revert to the previous contract ... and then if I change some charges and haven't pressed finish,
-- I could revert to that stage as well."
-- 1. Every new version also keeps what is needed to go back to it: the estimate with its items and stairs, the final charges, and what was filled in.
-- 2. crm_contract_restore puts a contract back to a saved version. Signature records are only switched on or off (voided), never edited or copied.
--    A signed version comes back as the same signed record, with its own amount. An unfinished version comes back with the charges of that moment,
--    and is refused when those charges cannot be put back to the cent, so a signature never stands under another amount.
-- 3. A line of the final charges shows its own count on the contract ("2 @ $35.50", "2 Tape") and its own crew.

create table if not exists crm_private.doc_version_raw(version_id bigint primary key references crm_private.doc_versions(id), sha text not null, at timestamptz not null default clock_timestamp());
alter table crm_private.doc_version_raw enable row level security;
revoke all on crm_private.doc_version_raw from public, anon, authenticated, service_role;
drop trigger if exists keep on crm_private.doc_version_raw;
create trigger keep before update or delete on crm_private.doc_version_raw for each row execute function crm_private.doc_versions_keep();
drop trigger if exists keep_all on crm_private.doc_version_raw;
create trigger keep_all before truncate on crm_private.doc_version_raw for each statement execute function crm_private.doc_versions_keep();

create or replace function crm_private.doc_version_raw_add(p_version bigint) returns void language plpgsql security definer set search_path to 'public' as $fn$
declare v crm_private.doc_versions; r crm_opportunities; a crm_job_acct; z crm_sign_drafts;
begin
  select * into v from crm_private.doc_versions where id = p_version;
  if v.id is null or v.doc_id not like '%-contract' or v.doc_id = 'storage-contract' then return; end if;
  select * into r from crm_opportunities where id = v.opp_id;
  select * into a from crm_job_acct where opp_id = v.opp_id;
  select * into z from crm_sign_drafts where opp_id = v.opp_id and doc_id = v.doc_id;
  insert into crm_private.doc_version_raw(version_id, sha) values (v.id, crm_private.doc_blob(jsonb_build_object(
    'cols', jsonb_build_object('estimate',r.estimate,'est_total',r.est_total,'actual_total',r.actual_total,'volume',r.volume,'rt_miles',r.rt_miles,'crew',r.crew,'trucks',r.trucks,'est_hours',r.est_hours,'pricing_method',r.pricing_method),
    'stops', r.extra->'stops', 'acct', a.opp_id is not null, 'final', a.final, 'draft', case when z.opp_id is not null then to_jsonb(z) end))) on conflict do nothing;
end $fn$;
revoke all on function crm_private.doc_version_raw_add(bigint) from public, anon, authenticated, service_role;

-- the version writer keeps the parts above too, and says "Restored version N" when a restore made the change
do $do$ declare s text; o text; n text; begin
  s := replace(pg_get_functiondef('crm_private.doc_version_make(uuid,text,text)'::regprocedure), chr(13), '');
  if strpos(s, 'doc_version_raw_add') = 0 then
    o := $a$  what := coalesce(nullif(array_to_string(w,'. '),''),'Changed');$a$;
    n := o || $a$
  if (nullif(current_setting('crm.doc_restore',true),'')::jsonb)->>'doc' = p_doc then what := (nullif(current_setting('crm.doc_restore',true),'')::jsonb)->>'what'; end if;$a$;
    if (length(s) - length(replace(s,o,''))) <> length(o) then raise exception 'doc_version_make: text not found (1)'; end if;
    s := replace(s, o, n);
    o := $a$who,'UTF8')),'hex'),v.sha);$a$;
    n := $a$who,'UTF8')),'hex'),v.sha) returning id into v.id;
  perform crm_private.doc_version_raw_add(v.id);$a$;
    if (length(s) - length(replace(s,o,''))) <> length(o) then raise exception 'doc_version_make: text not found (2)'; end if;
    execute replace(s, o, n);
  end if;
end $do$;

-- contracts that are open now: the last version is how they stand, so it can be restored as well
do $do$ declare q record; begin
  for q in select distinct on (opp_id, doc_id) id, state from crm_private.doc_versions where doc_id like '%-contract' and doc_id <> 'storage-contract' order by opp_id, doc_id, n desc loop
    if q.state in ('started','ready') then perform crm_private.doc_version_raw_add(q.id); end if;
  end loop; end $do$;

-- the list says which versions can be restored
do $do$ declare s text; o text; begin
  s := replace(pg_get_functiondef('public.crm_doc_versions(jsonb)'::regprocedure), chr(13), '');
  if strpos(s, '''can''') = 0 then
    o := $a$'state',x.state,'total',x.total)$a$;
    if (length(s) - length(replace(s,o,''))) <> length(o) then raise exception 'crm_doc_versions: text not found'; end if;
    execute replace(s, o, $a$'state',x.state,'total',x.total,'can',x.doc_id like '%-contract' and x.doc_id <> 'storage-contract' and (x.sig_id is not null or (x.state in ('started','ready') and exists (select 1 from crm_private.doc_version_raw w where w.version_id = x.id))))$a$);
  end if;
end $do$;

create or replace function public.crm_contract_restore(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me crm_users; v crm_private.doc_versions; lv crm_private.doc_versions; r crm_opportunities; g crm_signatures; t crm_signatures; a crm_job_acct; z crm_sign_drafts;
  raw jsonb; c jsonb; cn jsonb; old jsonb; ids uuid[]; off uuid[]; why text := left(trim(coalesce(p->>'reason','')),300); adm boolean; txt text; n int; tot0 numeric;
  m constant text := 'FM999,999,990.00';
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
      and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
  if not found then raise exception 'Not allowed'; end if;
  adm := lower(coalesce(me.role,'')) = 'admin';
  if not adm and lower(coalesce(me.role,'')) not in ('dispatcher','dispatch','office') then raise exception 'Only the office (admin or dispatcher) can restore a contract.'; end if;
  select * into v from crm_private.doc_versions where id = (p->>'id')::bigint;
  if not found or v.doc_id not like '%-contract' or v.doc_id = 'storage-contract' then raise exception 'Version not found'; end if;
  if v.state = 'cleared' then raise exception 'This version is an empty contract. Use Status and clear on the Sales tab.'; end if;
  select * into r from crm_opportunities where id = v.opp_id for update;
  if not found then raise exception 'Job not found'; end if;
  if p->>'last' is not null and (select max(id) from crm_private.doc_versions where opp_id = v.opp_id and doc_id = v.doc_id) <> (p->>'last')::bigint then raise exception 'The contract was changed a moment ago. Close this window, look at the newest version, then restore again.'; end if;
  select * into g from crm_signatures where opp_id = r.id and doc_id = v.doc_id and not coalesce(voided,false) order by signed_at desc limit 1;
  select * into z from crm_sign_drafts where opp_id = r.id and doc_id = v.doc_id for update;
  if (v.sig_id is not null or g.id is not null) and not adm then raise exception 'Only an admin can restore over a signed contract, or bring one back.'; end if;
  tot0 := (crm_contract_now(r)->>'total')::numeric;
  select coalesce(array_agg((b->>'id')::uuid),'{}') into ids from jsonb_array_elements(v.fp->'boxes') b;

  if v.sig_id is not null then
    -- a signed version: the same signed record is the current one again, for its own amount. The charges of the job are not touched.
    select * into t from crm_signatures where id = v.sig_id and opp_id = r.id;
    if not found then raise exception 'The signed record of this version was not found.'; end if;
    if g.id = t.id then raise exception 'This signed contract is already the current one.'; end if;
  else
    select b.body into raw from crm_private.doc_version_raw w join crm_private.doc_blobs b on b.sha = w.sha where w.version_id = v.id;
    if raw is null then raise exception 'This version can be opened but not restored: it was saved before Restore was added.'; end if;
    if r.status not in ('lead','opportunity','booked','completed') then raise exception 'This job is closed. Reopen it first.'; end if;
  end if;

  if z.opp_id is not null then old := z.data || jsonb_build_object('started_at', z.started_at, 'updated_at', z.updated_at, 'ip', z.ip, 'ua', z.ua, 'ready_at', z.ready_at, 'ready_total', z.ready_snap->'total'); end if;
  -- what is current now is switched off, never deleted: it stays as its own version and in the list of cleared contracts
  update crm_box_signs set voided = true where opp_id = r.id and not voided and not id = any(ids) and ((g.id is not null and sig_id = g.id) or (sig_id is null and doc_id = v.doc_id));
  if g.id is not null then update crm_signatures set voided = true where id = g.id; end if;
  delete from crm_sign_drafts where opp_id = r.id and doc_id = v.doc_id;

  if v.sig_id is not null then
    update crm_signatures set voided = false, closed_at = (v.data->>'closed_at')::timestamptz, closed_by = v.data->>'closed_by' where id = t.id;
    update crm_box_signs set voided = false, sig_id = t.id where id = any(ids) and opp_id = r.id;
  else
    select * into a from crm_job_acct where opp_id = r.id for update;
    -- the charges of that moment: items, stairs, lines, and the final charges when there were any
    if (raw->'final') is distinct from coalesce(a.final,'null'::jsonb) or (raw#>'{cols,estimate}') is distinct from coalesce(r.estimate,'null'::jsonb) or (raw#>>'{cols,est_total}')::numeric is distinct from r.est_total then
      if a.closed_at is not null and a.stage = 'closed' then raise exception 'Accounting closed this job, so its charges cannot go back. Press Reopen Job in Accounting first.'; end if;
      c := raw->'cols';
      perform set_config('crm.inv_src','office',true), set_config('crm.inv_by',me.name,true);
      update crm_opportunities set
        estimate = case when jsonb_typeof(c->'estimate') = 'object' then ((c->'estimate') - 'inv_rev') || case when r.estimate ? 'inv_rev' then jsonb_build_object('inv_rev', r.estimate->'inv_rev') else '{}'::jsonb end else estimate end,
        est_total = (c->>'est_total')::numeric, actual_total = (c->>'actual_total')::numeric, volume = (c->>'volume')::numeric, rt_miles = (c->>'rt_miles')::numeric, crew = (c->>'crew')::numeric::int, trucks = (c->>'trucks')::numeric::int,
        est_hours = (c->>'est_hours')::numeric, pricing_method = c->>'pricing_method',
        extra = case when jsonb_typeof(raw->'stops') is not distinct from 'null' or raw->'stops' is null then coalesce(extra,'{}') - 'stops' else jsonb_set(coalesce(extra,'{}'),'{stops}',raw->'stops') end,
        updated_at = now() where id = r.id returning * into r;
      if a.opp_id is not null and (raw->'final') is distinct from coalesce(a.final,'null'::jsonb) then
        update crm_job_acct set final = nullif(raw->'final','null'::jsonb), charges_at = now(), updated_at = now(), updated_by = me.name where opp_id = r.id;
      end if;
    end if;
    -- the same amount and the same lines as on that version, or nothing is restored
    cn := crm_contract_now(r);
    if (cn->>'total')::numeric is distinct from v.total
       or (select jsonb_agg(jsonb_build_array(l->>'label', round(coalesce((l->>'amount')::numeric,0) - coalesce((l->>'disc')::numeric,0),2)) order by o) from jsonb_array_elements(case when jsonb_typeof(cn#>'{calc,lines}') = 'array' then cn#>'{calc,lines}' else '[]' end) with ordinality y(l,o))
          is distinct from
          (select jsonb_agg(jsonb_build_array(l->>'label', round(coalesce((l->>'amount')::numeric,0) - coalesce((l->>'disc')::numeric,0),2)) order by o) from crm_private.doc_blobs b, jsonb_array_elements(case when jsonb_typeof(b.body#>'{calc,lines}') = 'array' then b.body#>'{calc,lines}' else '[]' end) with ordinality y(l,o) where b.sha = v.data->>'est') then
      raise exception 'The charges of this version cannot be put back exactly (it was $%, it would be $%). A card deposit or a refund after it can be the reason. Nothing was changed.', to_char(v.total,m), to_char((cn->>'total')::numeric,m);
    end if;
    update crm_box_signs set voided = false, sig_id = null where id = any(ids) and opp_id = r.id;
    if jsonb_typeof(raw->'draft') = 'object' then insert into crm_sign_drafts select * from jsonb_populate_record(null::crm_sign_drafts, raw->'draft'); end if;
  end if;

  txt := 'Restored version '||v.n||case when length(why) > 0 then '. Reason: '||why else '' end;
  perform set_config('crm.doc_restore', jsonb_build_object('doc', v.doc_id, 'what', txt)::text, true);
  if g.id is not null or old is not null then
    insert into crm_sign_clears(opp_id,doc_id,what,was,sig_id,draft,reason,by_user,by_role) values (r.id, v.doc_id, 'all',
      case when g.id is not null then 'the contract signed by '||g.signed_name||' on '||to_char(g.signed_at at time zone 'America/Los_Angeles','FMMM/FMDD/YYYY FMHH12:MI AM')||coalesce(' for $'||to_char(g.total,m),'') else 'the contract as it was filled in' end,
      g.id, old, txt, me.name, me.role);
  end if;
  insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'status',v.title||': version '||v.n||' restored by '||me.name||coalesce(' ($'||to_char(v.total,m)||')','')||
    case when v.sig_id is null and tot0 is distinct from v.total then '. Charges went back from $'||to_char(tot0,m)||' to $'||to_char(v.total,m) else '' end||case when length(why) > 0 then '. Reason: '||why else '' end||'.', me.name);
  begin insert into crm_audit(who, role, action, opp_id, quote_number, detail) values (me.name, me.role, 'doc_restore', r.id, r.quote_number, v.title||': version '||v.n||'. '||why); exception when others then null; end;
  set constraints all immediate; set constraints all deferred; -- the new version is written now, with its own words
  perform set_config('crm.doc_restore','',true);
  select * into lv from crm_private.doc_versions where opp_id = r.id and doc_id = v.doc_id order by doc_versions.n desc limit 1;
  return jsonb_build_object('ok', true, 'n', v.n, 'version', lv.n, 'state', lv.state, 'total', v.total);
end $fn$;
revoke all on function public.crm_contract_restore(jsonb) from public, anon;
grant execute on function public.crm_contract_restore(jsonb) to authenticated;

-- a line of the final charges keeps its own count, category and crew on the contract
do $do$ declare s text; o text; begin
  s := replace(pg_get_functiondef('public.crm_contract_now(crm_opportunities)'::regprocedure), chr(13), '');
  if strpos(s, 'x->>''detail''') = 0 then
    o := $a$        'cat',coalesce((select$a$;
    if (length(s) - length(replace(s,o,''))) <> length(o) then raise exception 'crm_contract_now: text not found (1)'; end if;
    s := replace(s, o, $a$        'cat',coalesce(nullif(x->>'cat',''),(select$a$);
    o := $a$        'detail',case when x->>'qty' is null or x->>'rate' is null then
                   (select$a$;
    if (length(s) - length(replace(s,o,''))) <> length(o) then raise exception 'crm_contract_now: text not found (2)'; end if;
    s := replace(s, o, $a$        'detail',case when nullif(x->>'detail','') is not null and not (x->>'name' ~* 'labor' and x->>'name' ~* 'hour') then x->>'detail'
                 when x->>'qty' is null or x->>'rate' is null then
                   (select$a$);
    o := $a$coalesce(nullif(f->>'trucks',''),'1')||' truck'||case when coalesce(nullif(f->>'trucks',''),'1') = '1' then '' else 's' end||', '||coalesce(nullif(f->>'crew','')||' movers ','')$a$;
    if (length(s) - length(replace(s,o,''))) <> length(o) then raise exception 'crm_contract_now: text not found (3)'; end if;
    s := replace(s, o, $a$coalesce(nullif(x->>'trucks',''),nullif(f->>'trucks',''),'1')||' truck'||case when coalesce(nullif(x->>'trucks',''),nullif(f->>'trucks',''),'1') = '1' then '' else 's' end||', '||coalesce(coalesce(nullif(x->>'crew',''),nullif(f->>'crew',''))||' movers ','')$a$);
    execute s;
  end if;
end $do$;

-- the customer pressed Finish and then the charges changed (one more wardrobe box): their page shows the green Finish again with the new total.
-- One tap saves the contract for it. The signatures stay, and nothing on the page says that it changed. Without that tap the saved amount stays the old one.
do $do$ declare s text; o text; begin
  s := replace(pg_get_functiondef('public.crm_portal(uuid,text,jsonb)'::regprocedure), chr(13), '');
  if strpos(s, 'z.ready_snap->>''total''') = 0 then
    o := $a$'updated_at',z.updated_at,'ready_at',z.ready_at))$a$;
    if (length(s) - length(replace(s,o,''))) <> length(o) then raise exception 'crm_portal: text not found'; end if;
    execute replace(s, o, $a$'updated_at',z.updated_at,'ready_at',case when abs(coalesce((z.ready_snap->>'total')::numeric,0) - coalesce((public.crm_contract_now(r)->>'total')::numeric,0)) < 0.01 then z.ready_at end))$a$);
  end if;
end $do$;
