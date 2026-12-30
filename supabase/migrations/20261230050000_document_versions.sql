-- Dec 29, 2026 (Daniel): "there are versions of the contract, every time the client inputs anything, it saves this document in the documents ...
-- document version 1, 2, and it's gonna say date and time."
-- Every change of a signable document on a job is kept as a new version: what was filled in, the signatures it had, the charges, the wording and the
-- page itself. A version is written by the database (not by the page), after each change, and can never be changed or deleted from the CRM.
-- The signature records (crm_signatures, crm_box_signs, crm_sign_drafts) are only read here. Card terms are left out: they can hold card details.
-- Big parts (page, prices, pictures) are kept once in doc_blobs, by their fingerprint.

create table if not exists crm_private.doc_blobs(sha text primary key, body jsonb not null);
create table if not exists crm_private.doc_versions(
  id bigint generated always as identity primary key,
  opp_id uuid not null, doc_id text not null, n int not null,
  at timestamptz not null default clock_timestamp(),
  title text not null, what text not null, who text not null, ua text, ip text,
  state text not null, total numeric, sig_id uuid, fp jsonb not null, data jsonb not null, sha text not null, prev_sha text,
  unique(opp_id, doc_id, n));
create table if not exists crm_private.doc_version_errors(id bigint generated always as identity primary key, at timestamptz not null default clock_timestamp(), opp_id uuid, doc_id text, err text);
alter table crm_private.doc_blobs enable row level security;
alter table crm_private.doc_versions enable row level security;
alter table crm_private.doc_version_errors enable row level security;
revoke all on crm_private.doc_blobs, crm_private.doc_versions, crm_private.doc_version_errors from public, anon, authenticated, service_role;

create or replace function crm_private.doc_versions_keep() returns trigger language plpgsql set search_path to '' as $fn$
begin raise exception 'A saved document version cannot be changed or deleted.'; end $fn$;
drop trigger if exists keep on crm_private.doc_versions;
create trigger keep before update or delete on crm_private.doc_versions for each row execute function crm_private.doc_versions_keep();
drop trigger if exists keep_all on crm_private.doc_versions;
create trigger keep_all before truncate on crm_private.doc_versions for each statement execute function crm_private.doc_versions_keep();
drop trigger if exists keep on crm_private.doc_blobs;
create trigger keep before update or delete on crm_private.doc_blobs for each row execute function crm_private.doc_versions_keep();
drop trigger if exists keep_all on crm_private.doc_blobs;
create trigger keep_all before truncate on crm_private.doc_blobs for each statement execute function crm_private.doc_versions_keep();

create or replace function crm_private.doc_blob(j jsonb) returns text language plpgsql security definer set search_path to 'public' as $fn$
declare s text;
begin
  if j is null or jsonb_typeof(j) = 'null' then return null; end if;
  s := encode(sha256(convert_to(j::text,'UTF8')),'hex');
  insert into crm_private.doc_blobs(sha, body) values (s, j) on conflict (sha) do nothing;
  return s;
end $fn$;

-- looks at the document as it stands now and keeps a version when anything on it is different from the last one.
-- p_doc = the document id, or 'estimate' for the estimate signed on the job. p_first = the text of the first version made when the log was started.
create or replace function crm_private.doc_version_make(p_opp uuid, p_doc text, p_first text default null) returns void
language plpgsql security definer set search_path to 'public' as $fn$
declare r crm_opportunities; g crm_signatures; z crm_sign_drafts; v crm_private.doc_versions; pv jsonb; pd jsonb; sd jsonb; dd jsonb; pl jsonb; cn jsonb; tp jsonb; est jsonb; ans jsonb := '{}'; bx jsonb := '[]'; bxf jsonb := '[]'; dl jsonb;
  fp jsonb; data jsonb; opp jsonb; st jsonb; con boolean; isest boolean := p_doc = 'estimate'; fin boolean := false; same boolean; dk text := p_doc; ttl text; nm text; img text; sg text; sat timestamptz; tot numeric; nt numeric; w text[] := '{}'; what text; state text;
  s_opp text; s_set text; s_tpl text; claims jsonb; hd jsonb; me text; who text; cl crm_sign_clears; x jsonb;
  m constant text := 'FM999,999,990.00';
begin
  if p_opp is null or p_doc is null or p_doc = 'payment-authorization' then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('docver'||p_opp::text, 0));
  select * into r from crm_opportunities where id = p_opp; if not found then return; end if;
  select * into v from crm_private.doc_versions where opp_id = p_opp and doc_id = p_doc order by n desc limit 1;
  pv := v.fp; pd := v.data;
  con := p_doc like '%-contract' and p_doc <> 'storage-contract';
  if isest then
    fin := r.signed_at is not null; sd := r.signed_doc;
  else
    select * into g from crm_signatures where opp_id = p_opp and doc_id = p_doc and not coalesce(voided,false) order by signed_at desc limit 1; fin := found;
    if not fin then select * into z from crm_sign_drafts where opp_id = p_opp and doc_id = p_doc; end if;
    select coalesce(jsonb_agg(jsonb_build_object('box',b.box,'label',b.label,'name',b.signed_name,'at',b.signed_at,'img',crm_private.doc_blob(to_jsonb(b.signature))) order by b.box),'[]'),
           coalesce(jsonb_agg(jsonb_build_object('id',b.id,'label',b.label,'name',b.signed_name,'box',b.box) order by b.box),'[]') into bx, bxf
      from crm_box_signs b where b.opp_id = p_opp and not b.voided and ((fin and b.sig_id = g.id) or (not fin and b.sig_id is null and b.doc_id = p_doc));
  end if;
  if not fin and z.opp_id is null and bxf = '[]'::jsonb and (v.id is null or v.state = 'cleared') then return; end if;

  cn := crm_contract_now(r); nt := (cn->>'total')::numeric;
  same := fin and v.sig_id is not distinct from g.id and (pv->>'signed_at') is not distinct from extract(epoch from case when isest then r.signed_at else g.signed_at end)::text; -- the same signed copy as in the last version

  if isest then
    if fin then
      select d->>'id' into dk from jsonb_array_elements(case when jsonb_typeof(sd->'docs') = 'array' then sd->'docs' else '[]' end) d where d->>'id' like '%-estimate' limit 1;
      dk := coalesce(dk, 'binding-estimate'); ans := coalesce(sd->'answers','{}'); nm := r.signed_name; img := r.signature; sat := r.signed_at; tot := r.signed_total; est := sd->'estimate';
    end if;
    dk := coalesce(nullif(dk,'estimate'), pd->>'key', 'binding-estimate');
  elsif fin then
    ans := coalesce(g.answers,'{}'); nm := g.signed_name; img := g.signature; sat := g.signed_at; tot := g.total; est := coalesce(g.snapshot->'estimate_signed', g.snapshot->'estimate');
  else
    ans := coalesce(z.data->'answers','{}'); nm := nullif(z.data->>'name',''); img := z.data->>'signature'; tot := nt;
  end if;
  sg := crm_private.doc_blob(to_jsonb(img));
  if not fin and sg is not null then sat := case when pd->>'sig' = sg then (pd->>'sig_at')::timestamptz else z.updated_at end; end if;

  -- the page, the prices and the job's details as they are at this moment; a signed copy keeps the ones it was signed with
  if same or (fin and not isest and v.state = 'ready') then s_opp := pd->>'opp'; s_set := pd->>'set'; end if;
  if same then s_tpl := pd->>'tpl'; end if;
  if s_opp is null or not fin then
    pl := crm_portal_payload(r);
    opp := pl - '{docs,job_docs,portal,company,tariff,services,valuation,signatures,signature,estimate,contract_now}'::text[] || jsonb_build_object('signed_total', r.signed_total);
    s_opp := crm_private.doc_blob(opp);
    st := case when isest and fin and sd ? 'company' then sd else pl end;
    s_set := crm_private.doc_blob(jsonb_build_object('company',st->'company','services',st->'services','valuation',st->'valuation','tariff',case when jsonb_typeof(st->'tariff') = 'object' then (st->'tariff') - '{wage,burden_pct,fuel_cost_mile,labor_target_pct}'::text[] end));
    if not fin then est := coalesce(pl->'estimate','{}') || jsonb_build_object('calc', cn->'calc'); end if;
  end if;
  if est is null or jsonb_typeof(est) <> 'object' then est := '{}'; end if;
  if jsonb_typeof(est->'notes') = 'object' then est := jsonb_set(est, '{notes}', jsonb_strip_nulls(jsonb_build_object('customer', est->'notes'->'customer'))); end if;

  select e.doc into dd from crm_settings s, jsonb_array_elements(case when jsonb_typeof(s.value) = 'array' then s.value else '[]' end) e(doc) where s.key = 'docs' and e.doc->>'id' = dk limit 1;
  ttl := coalesce(case when fin then nullif(g.doc_title,'') end, nullif(dd->>'title',''), v.title, 'Document');
  if s_tpl is null then
    if fin and isest then
      tp := sd->'tpl'; select d into dd from jsonb_array_elements(case when jsonb_typeof(sd->'docs') = 'array' then sd->'docs' else '[]' end) d where d->>'id' = dk limit 1;
    elsif fin then
      tp := g.snapshot->'tpl'; dd := coalesce(nullif(g.snapshot->'doc','null'), dd);
      -- signed before the page was kept with the signature: the page of that time, with the two boxes that contracts have no more
      if tp->>'body' is null and con then select jsonb_build_object('id',t.id,'title',t.title,'body',t.body,'edited',false) into tp from sm_doc_templates t where t.id::text = crm_sm_tpl(p_doc)->>'id'; end if;
    end if;
    if tp->>'body' is null then tp := crm_sm_tpl(dk); end if;
    s_tpl := crm_private.doc_blob(coalesce(tp,'{}') || jsonb_build_object('text', dd->>'body'));
  end if;
  if con then select jsonb_build_object('name',y.signed_name,'at',y.signed_at,'img',crm_private.doc_blob(to_jsonb(y.signature))) into dl from crm_signatures y where y.opp_id = p_opp and y.doc_id = 'delivery-acceptance' and not coalesce(y.voided,false) order by y.signed_at desc limit 1; end if;

  fp := jsonb_build_object('sig',sg,'sig_id',g.id,'signed_at',case when fin then extract(epoch from sat)::text end,'closed',g.closed_at is not null,'boxes',bxf,'name',nm,'agree',ans ? 'agree','inits',ans->'inits','ginits',ans->'ginits','groups',ans->'groups','opts',ans->'opts','fills',ans->'fills',
    'ready',extract(epoch from z.ready_at)::text,'total',tot,'now',case when con or isest then nt end,
    'lines',case when not fin then md5(replace(coalesce(cn#>>'{calc,lines}',''),' estimated finish','')) end,
    'job',case when not fin then jsonb_build_array(r.customer_name,r.service_date,r.origin_address,r.origin_city,r.dest_address,r.dest_city) end);
  if v.id is not null and fp = pv then return; end if;

  -- what is different from the last version, in words
  if p_first is not null then w := array[p_first];
  elsif fin and not same then
    w := array['Signed by '||coalesce(nm,'the customer')||case when tot is not null then ' for $'||to_char(tot,m) else '' end];
    if g.snapshot ? 'finished_by' then w := array['Finished by '||(g.snapshot->>'finished_by')]||w; end if;
    if con and nt is distinct from tot then w := w||('Final charges $'||to_char(nt,m)); end if;
  else
    if (pv->>'signed_at') is not null and not fin then
      select * into cl from crm_sign_clears where opp_id = p_opp and doc_id = p_doc and at >= transaction_timestamp() order by id desc limit 1;
      w := w||('Cleared'||coalesce('. Reason: '||cl.reason,' (the signed copy was reset)'));
    elsif not fin and z.opp_id is null and bxf = '[]'::jsonb then
      select * into cl from crm_sign_clears where opp_id = p_opp and doc_id = p_doc and at >= transaction_timestamp() order by id desc limit 1;
      w := w||('Cleared, nothing filled in'||coalesce('. Reason: '||cl.reason,''));
    else
      if v.id is null then w := w||'Started'::text; end if;
      if (pv->>'agree')::boolean is distinct from (fp->>'agree')::boolean and ((fp->>'agree')::boolean or v.id is not null) then w := w||case when (fp->>'agree')::boolean then 'Agree box ticked' else 'Agree box unticked' end; end if;
      if (pv->>'sig') is distinct from sg then w := w||case when pv->>'sig' is null then 'Customer signature' when sg is null then 'Customer signature removed' else 'Customer signature drawn again' end; end if;
      if coalesce(pv->'groups','[]') is distinct from coalesce(fp->'groups','[]') and jsonb_path_exists(coalesce(nullif(fp->'groups','null'),'[]'),'$[*] ? (@ >= 0)') then w := w||case when con then 'Insurance choice' else 'Choice picked' end;
      elsif coalesce(pv->'groups','[]') is distinct from coalesce(fp->'groups','[]') and v.id is not null then w := w||'Choice taken off'::text; end if;
      if coalesce(nullif(pv->'ginits','null'),'[]') is distinct from coalesce(nullif(fp->'ginits','null'),'[]') and jsonb_path_exists(coalesce(nullif(fp->'ginits','null'),'[]'),'$[*] ? (@ != "")') then w := w||('Initials '||(select string_agg(distinct t.q, ', ') from jsonb_array_elements_text(fp->'ginits') t(q) where t.q <> '')); end if;
      if coalesce(nullif(pv->'inits','null'),'[]') is distinct from coalesce(nullif(fp->'inits','null'),'[]') then w := w||'Initials'::text; end if;
      if coalesce(nullif(pv->'fills','null'),'[]') is distinct from coalesce(nullif(fp->'fills','null'),'[]') then w := w||'Blank filled in'::text; end if;
      if coalesce(nullif(pv->'opts','null'),'[]') is distinct from coalesce(nullif(fp->'opts','null'),'[]') and v.id is not null then w := w||'Check box changed'::text; end if;
      if v.id is not null and (pv->>'name') is distinct from nm then w := w||('Name: '||coalesce(nm,'empty')); end if;
      if z.ready_at is not null and (pv->>'ready') is distinct from (fp->>'ready') then w := w||'Customer pressed Finish'::text; end if;
      if (pv->>'ready') is not null and z.ready_at is null and not fin then w := w||'Changed after Finish, the customer has to press Finish again'::text; end if;
    end if;
    for x in select * from jsonb_array_elements(bxf) loop if not coalesce(pv->'boxes','[]') @> jsonb_build_array(jsonb_build_object('id',x->'id')) then w := w||(coalesce(x->>'label','Signature')||': '||coalesce(x->>'name','')); end if; end loop;
    for x in select * from jsonb_array_elements(coalesce(pv->'boxes','[]')) loop if not bxf @> jsonb_build_array(jsonb_build_object('id',x->'id')) and not (z.opp_id is null and bxf = '[]'::jsonb and not fin) then w := w||(coalesce(x->>'label','Signature')||' removed'); end if; end loop;
    if same and (pv->>'closed')::boolean is distinct from (fp->>'closed')::boolean then w := w||case when g.closed_at is not null then 'Completed by the office' else 'Opened again by the office' end; end if;
    if v.id is not null and (pv->>'now') is distinct from (fp->>'now') and (con or isest) and (same or z.opp_id is not null or bxf <> '[]'::jsonb) then w := w||('Charges changed'||case when same then ' after signing' else '' end||coalesce(' from $'||to_char((pv->>'now')::numeric,m),'')||' to $'||to_char(coalesce(nt,0),m));
    elsif not fin and v.id is not null and (pv->>'lines') is distinct from (fp->>'lines') and (z.opp_id is not null or bxf <> '[]'::jsonb) then w := w||'Charge lines changed'::text; end if;
    if not fin and v.id is not null and pv->'job' <> 'null'::jsonb and (pv->'job') is distinct from (fp->'job') then w := w||'Name, date or address changed'::text; end if;
  end if;
  what := coalesce(nullif(array_to_string(w,'. '),''),'Changed');

  state := case when fin then case when g.closed_at is not null and con then 'finished' else 'signed' end when z.ready_at is not null then 'ready' when z.opp_id is not null or bxf <> '[]'::jsonb then 'started' else 'cleared' end;

  -- who made the change: the signed-in staff member, else the page of the customer's link (also when it is open on the mover's phone)
  begin claims := nullif(current_setting('request.jwt.claims',true),'')::jsonb; hd := nullif(current_setting('request.headers',true),'')::jsonb; exception when others then null; end;
  if claims->>'role' = 'authenticated' then select u.name into me from crm_users u join auth.users au on lower(au.email) = lower(u.email) where au.id = nullif(claims->>'sub','')::uuid limit 1; end if;
  who := case when me is not null then me when hd is null then 'System' else 'Customer page' end;

  data := jsonb_build_object('doc',p_doc,'key',dk,'title',ttl,'name',nm,'answers',ans,'sig',sg,'sig_at',sat,'boxes',bx,'delivery',dl,'opp',s_opp,'set',s_set,'tpl',s_tpl,
    'est',case when same then coalesce(pd->>'est', crm_private.doc_blob(est)) else crm_private.doc_blob(est) end,'paid',case when same then pd->'paid' else to_jsonb(coalesce(r.payments_total,0)) end,
    'total',tot,'now',case when con or isest then nt end,'hours',cn->'hours','signed',fin,'closed_at',g.closed_at,'closed_by',g.closed_by,'ready_at',z.ready_at);
  insert into crm_private.doc_versions(opp_id,doc_id,n,title,what,who,ua,ip,state,total,sig_id,fp,data,sha,prev_sha)
    values (p_opp,p_doc,coalesce(v.n,0)+1,ttl,left(what,600),who,left(hd->>'user-agent',300),crm_req_ip(),state,tot,g.id,fp,data,
      encode(sha256(convert_to(coalesce(v.sha,'')||fp::text||data::text||what||who,'UTF8')),'hex'),v.sha);
end $fn$;

-- runs when the change is complete (end of the transaction), so one press of a button is one version. A problem here never blocks a signature: it is noted.
create or replace function crm_private.doc_version_trg() returns trigger language plpgsql security definer set search_path to 'public' as $fn$
declare o uuid; d text; ds text[];
begin
  if tg_table_name = 'crm_opportunities' then
    o := new.id; select array_agg(distinct doc_id) into ds from crm_private.doc_versions where opp_id = o;
    if new.signed_at is distinct from old.signed_at and not 'estimate' = any(coalesce(ds,'{}')) then ds := ds||'estimate'::text; end if;
  elsif tg_table_name = 'crm_job_acct' then
    if tg_op = 'UPDATE' and new.final is not distinct from old.final then return null; end if;
    o := new.opp_id; select array_agg(distinct doc_id) into ds from crm_private.doc_versions where opp_id = o;
  elsif tg_op = 'DELETE' then o := old.opp_id; ds := array[old.doc_id];
  elsif tg_table_name = 'crm_box_signs' then
    o := new.opp_id; d := coalesce((select g.doc_id from crm_signatures g where g.id = new.sig_id), new.doc_id); ds := array[d];
  else o := new.opp_id; ds := array[new.doc_id]; end if;
  if ds is null then return null; end if;
  foreach d in array ds loop
    begin perform crm_private.doc_version_make(o, d);
    exception when others then insert into crm_private.doc_version_errors(opp_id, doc_id, err) values (o, d, left(sqlerrm,500)); end;
  end loop;
  return null;
end $fn$;

do $do$ declare t text; begin
  foreach t in array array['crm_sign_drafts','crm_box_signs','crm_signatures','crm_job_acct'] loop
    execute format('drop trigger if exists crm_doc_versions on public.%I', t);
    execute format('create constraint trigger crm_doc_versions after insert or update%s on public.%I deferrable initially deferred for each row execute function crm_private.doc_version_trg()', case when t = 'crm_sign_drafts' then ' or delete' else '' end, t);
  end loop; end $do$;
drop trigger if exists crm_doc_versions on public.crm_opportunities;
create constraint trigger crm_doc_versions after update on public.crm_opportunities deferrable initially deferred for each row
  when (old.signed_at is distinct from new.signed_at or old.est_total is distinct from new.est_total or (old.estimate->'calc') is distinct from (new.estimate->'calc') or old.payments_total is distinct from new.payments_total
    or old.customer_name is distinct from new.customer_name or old.service_date is distinct from new.service_date or old.origin_address is distinct from new.origin_address or old.origin_city is distinct from new.origin_city
    or old.dest_address is distinct from new.dest_address or old.dest_city is distinct from new.dest_city)
  execute function crm_private.doc_version_trg();

-- the office reads the versions. {opp_id} = the list, {id} = one version with everything on it
create or replace function public.crm_doc_versions(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; v crm_private.doc_versions; d jsonb; b jsonb;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  if not exists (select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email) where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
      and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) then raise exception 'Not allowed'; end if;
  if p->>'id' is null then
    return jsonb_build_object('versions', coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'doc',x.doc_id,'n',x.n,'at',x.at,'title',x.title,'what',x.what,'who',x.who,'ua',x.ua,'ip',x.ip,'state',x.state,'total',x.total) order by x.at desc, x.id desc) from crm_private.doc_versions x where x.opp_id = nullif(p->>'opp_id','')::uuid),'[]'),
      'errors', (select count(*) from crm_private.doc_version_errors e where e.opp_id = nullif(p->>'opp_id','')::uuid));
  end if;
  select * into v from crm_private.doc_versions where id = (p->>'id')::bigint;
  if not found then raise exception 'Version not found'; end if;
  d := v.data;
  select coalesce(jsonb_object_agg(q.sha, q.body),'{}') into b from crm_private.doc_blobs q
    where q.sha in (select d->>k from unnest(array['sig','opp','set','tpl','est']) k union select x->>'img' from jsonb_array_elements(d->'boxes') x union select d->'delivery'->>'img');
  return d || jsonb_build_object('id',v.id,'n',v.n,'at',v.at,'what',v.what,'who',v.who,'ua',v.ua,'ip',v.ip,'state',v.state,'sig_id',v.sig_id,'sha',v.sha,
    'sig',b->(d->>'sig'),'opp',b->(d->>'opp'),'set',b->(d->>'set'),'tpl',b->(d->>'tpl'),'est',b->(d->>'est'),
    'boxes',(select coalesce(jsonb_agg(x || jsonb_build_object('img', b->(x->>'img'))),'[]') from jsonb_array_elements(d->'boxes') x),
    'delivery',case when jsonb_typeof(d->'delivery') = 'object' then (d->'delivery') || jsonb_build_object('img', b->(d->'delivery'->>'img')) end,
    'rendered',(select g.snapshot->>'rendered' from crm_signatures g where g.id = v.sig_id));
end $fn$;

revoke all on function crm_private.doc_versions_keep(), crm_private.doc_blob(jsonb), crm_private.doc_version_make(uuid,text,text), crm_private.doc_version_trg() from public, anon, authenticated, service_role;
revoke all on function public.crm_doc_versions(jsonb) from public, anon;
grant execute on function public.crm_doc_versions(jsonb) to authenticated;

-- the documents that are signed or filled in already: version 1 is how they stand when the log starts
do $do$ declare q record; f constant text := 'FMMM/FMDD/YYYY FMHH12:MI AM'; begin
  for q in select distinct on (o, d) o, d, t from (
      select opp_id o, doc_id d, 'Signed '||to_char(signed_at at time zone 'America/Los_Angeles', f)||' by '||signed_name||', before the version log was started' t, 1 k, signed_at s from crm_signatures where not coalesce(voided,false) and doc_id <> 'payment-authorization'
      union all select id, 'estimate', 'Signed '||to_char(signed_at at time zone 'America/Los_Angeles', f)||' by '||coalesce(signed_name,'')||', before the version log was started', 1, signed_at from crm_opportunities where signed_at is not null
      union all select opp_id, doc_id, 'Started '||to_char(started_at at time zone 'America/Los_Angeles', f)||', before the version log was started', 2, updated_at from crm_sign_drafts
      union all select opp_id, doc_id, 'Signature box signed before the version log was started', 3, signed_at from crm_box_signs where sig_id is null and not voided and doc_id is not null) a order by o, d, k, s desc loop
    if not exists (select 1 from crm_private.doc_versions where opp_id = q.o and doc_id = q.d) then perform crm_private.doc_version_make(q.o, q.d, q.t); end if;
  end loop; end $do$;
