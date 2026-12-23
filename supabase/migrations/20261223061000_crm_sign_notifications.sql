-- When a customer signs: a line in the flag menu, and Smart Moving's own "Estimate Accepted" / "Document Signed"
-- email to the salesperson and to the people on Settings → Distribution Lists. Staff only: nothing goes to the customer.
-- Sending waits for the next minute (cron), so signing stays fast for the customer even when the mail service is slow.

alter table public.crm_notifications add column if not exists mail_state text;   -- null = no email for this kind, 'queued', 'sent', 'off', 'failed: …'
create index if not exists crm_notifications_mailq on public.crm_notifications(at) where mail_state = 'queued';

create or replace function public.crm_notif_act()
 returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare nm text; v_kind text;
begin
  select coalesce(customer_name,'Customer')||coalesce(' #'||quote_number,'') into nm from crm_opportunities where id=new.opp_id;
  if new.body ilike 'Customer opened the estimate link%' then perform crm_notify('estimate_viewed', nm||' opened the estimate', null, new.opp_id, null, null);
  elsif new.kind='status' and new.body ~* '^Estimate signed ' then v_kind := 'estimate_signed'; perform crm_notify(v_kind, nm||' signed the estimate', new.body, new.opp_id, null, null);
  elsif new.kind='status' and new.body ~* '^.{2,120} signed [a-z ]{2,30} by ' and new.body !~* '(mover|crew|carrier)[a-z ]* signature' then v_kind := 'document_signed';
    perform crm_notify(v_kind, nm||' signed: '||substring(new.body from '(?i)^(.{2,120}?) signed '), new.body, new.opp_id, null, null);
  elsif new.body ilike 'Crew app:%waiting for the office to confirm%' then perform crm_notify('crew_payment', nm||': crew payment waiting for confirmation', new.body, new.opp_id, null, null);
  -- moved and adjusted payments are not money coming in
  elsif new.kind='payment' and new.body !~* '^Payment (moved|adjustment)' then perform crm_notify('payment', nm||': payment received', new.body, new.opp_id, null, null);
  end if;
  if v_kind is not null then
    update crm_notifications set mail_state='queued' where id = (select max(id) from crm_notifications where opp_id=new.opp_id and kind=v_kind);
  end if;
  return new;
exception when others then return new;
end $function$;

create or replace function public.crm_notify(p_kind text, p_title text, p_body text, p_opp uuid, p_ticket uuid, p_phone text)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare v_to text;
begin
  if p_kind in ('new_lead','estimate_viewed','estimate_signed','document_signed','customer_text') and p_opp is not null then
    select nullif(sales_rep,'') into v_to from crm_opportunities where id=p_opp;
  end if;
  insert into crm_notifications(kind,title,body,opp_id,ticket_id,phone,to_user) values (p_kind,p_title,left(p_body,500),p_opp,p_ticket,p_phone,v_to);
exception when others then raise warning 'crm_notify: %', sqlerrm;
end $function$;

create or replace function public.crm_sign_mail()
 returns integer language plpgsql security definer set search_path to 'public' as $function$
declare n record; o crm_opportunities; est boolean; tid text; tid2 text; t jsonb; e jsonb; dl jsonb; subj text; html text; doc text; co jsonb; base text; rcpt text[]; one text; j jsonb; sent int := 0; bad text; k text; v text; on_ jsonb;
begin
  for n in select * from crm_notifications where mail_state='queued' and at > now()-interval '1 day' order by at limit 10 for update skip locked loop
    begin
      est := n.kind='estimate_signed';
      tid  := case when est then 'ec2cbe94-f203-4fd6-a806-0834654c3ce4' else 'f7217028-a63f-46aa-a21e-25c31cc14f82' end;  -- to the distribution list
      tid2 := case when est then '9fd5fc98-1ce2-4c70-bb7a-982934a66a96' else 'cfa42721-37e1-4ffe-bb24-30dad01fcb4a' end;  -- to the salesperson
      select value into on_ from crm_settings where key='tpl_on'; on_ := coalesce(on_,'{}'::jsonb);
      select * into o from crm_opportunities where id=n.opp_id;
      rcpt := '{}';
      if coalesce((on_->>tid2)::boolean,false) then
        select coalesce(array_agg(lower(u.email)),'{}') into rcpt from crm_users u where u.active and lower(u.name)=lower(coalesce(o.sales_rep,''));
      end if;
      if coalesce((on_->>tid)::boolean,false) then
        -- a list edited in the CRM's Settings wins over the copy from Smart Moving
        select value into dl from crm_settings where key='smx:distribution-lists';
        k := case when est then 'estimateAcceptedEmailListCommaDelimited' else 'documentSignedEmailListCommaDelimited' end;
        v := (jsonb_path_query_first(dl, ('$.**."'||k||'"')::jsonpath))#>>'{}';
        if v is null then select (jsonb_path_query_first(data, ('$.**."'||k||'"')::jsonpath))#>>'{}' into v from sm_reference where kind='sms' and key='page:distribution-lists'; end if;
        rcpt := rcpt || array(select lower(trim(x)) from regexp_split_to_table(coalesce(v,''),'[,;]') x where trim(x)<>'');
      end if;
      select coalesce(array_agg(distinct x),'{}') into rcpt from unnest(rcpt) x where x ~ '^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$';
      if cardinality(rcpt)=0 then update crm_notifications set mail_state='off' where id=n.id; continue; end if;

      select d into t from sm_reference r, jsonb_array_elements(r.data->'detail') d where r.kind='sms' and r.key='triggers' and coalesce(d->>'triggerId',d->>'id')=tid limit 1;
      select value->tid into e from crm_settings where key='tpl_edit';
      select value into co from crm_settings where key='company';
      base := coalesce(nullif(co->>'portal_base',''),'https://booking.elitefurnituremoving.com/');
      doc := coalesce(substring(n.body from '(?i)^(.{2,120}?) signed '),'a document');
      subj := coalesce(nullif(e->>'subject',''),t->>'subject',case when est then 'Estimate Accepted' else 'Document Signed' end);
      html := coalesce(nullif(e->>'body',''),t->>'emailBody','<p>@FullName has completed @DocumentTitle for opportunity @EstimateNumber.</p>');
      -- longest names first, so @JobType never eats part of a longer token
      for k,v in select * from (values
          ('@DestinationAddress',concat_ws(', ',nullif(o.dest_address,''),nullif(o.dest_city,''),nullif(o.dest_zip,''))),
          ('@OriginAddress',concat_ws(', ',nullif(o.origin_address,''),nullif(o.origin_city,''),nullif(o.origin_zip,''))),
          ('@EstimateNumber',o.quote_number::text),('@DocumentTitle',doc),('@CustomerPhone',o.phone),('@CustomerEmail',o.email),
          ('@ServiceDate',to_char(o.service_date,'MM/DD/YYYY')),('@CompanyName',co->>'name'),('@FullName',o.customer_name),('@JobType',coalesce(o.service_type,o.move_type))) z(a,b) loop
        html := replace(html,k,crm_private.html_esc(coalesce(v,''))); subj := replace(subj,k,coalesce(v,''));
      end loop;
      html := '<style>.info-table td{padding:7px 10px;border-bottom:1px solid #e6eaee;font-family:sans-serif;font-size:15px;color:#435C75}.label-col{width:130px;font-weight:bold}</style><div style="max-width:600px;margin:0 auto">'||html
        ||'<p style="text-align:center;font-family:sans-serif;font-size:14px;color:#435C75">'||crm_private.html_esc(n.body)||'</p>'
        ||'<p style="text-align:center"><a href="'||base||'?job='||o.id||'#opp" style="background:#306eba;color:#fff;text-decoration:none;padding:12px 22px;border-radius:4px;font-family:sans-serif;font-size:15px">Open the job</a></p></div>';
      -- one email per person; what went out is kept even if a later address fails
      bad := null;
      foreach one in array rcpt loop
        j := crm_mail_call(jsonb_build_object('to',one,'subject',subj||': '||coalesce(o.customer_name,'')||' #'||o.quote_number,'html',html,'text',n.title||E'\n'||coalesce(n.body,'')));
        if coalesce((j->>'ok')::boolean,false) then sent := sent+1; else bad := coalesce(j->>'error','unknown error'); end if;
      end loop;
      update crm_notifications set mail_state = case when bad is null then 'sent' else left('failed: '||bad,200) end where id=n.id;
    exception when others then update crm_notifications set mail_state=left('failed: '||sqlerrm,200) where id=n.id;
    end;
  end loop;
  return sent;
end $function$;
revoke all on function public.crm_sign_mail() from public, anon, authenticated;
grant execute on function public.crm_sign_mail() to service_role;

-- switch these four staff templates on (Settings → Email and SMS Templates can switch them off again)
insert into public.crm_settings(key,value) values ('tpl_on','{}'::jsonb) on conflict (key) do nothing;
update public.crm_settings set value = '{"ec2cbe94-f203-4fd6-a806-0834654c3ce4":true,"f7217028-a63f-46aa-a21e-25c31cc14f82":true,"9fd5fc98-1ce2-4c70-bb7a-982934a66a96":true,"cfa42721-37e1-4ffe-bb24-30dad01fcb4a":true}'::jsonb || coalesce(value,'{}'::jsonb) where key='tpl_on';

select cron.schedule('crm-sign-mail','* * * * *','select public.crm_sign_mail()');

-- what an open job page checks every half minute, to show a new signature or payment without reloading
create or replace function public.crm_job_pulse(p_opp uuid)
 returns text language plpgsql stable security definer set search_path to 'public' as $function$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
begin
  if claims is not null and (coalesce(claims->>'role','') <> 'authenticated' or not exists (
      select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email) where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
        and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google'))) then raise exception 'Please sign in'; end if;
  return (select concat_ws('|', o.signed_at, (select max(g.signed_at) from crm_signatures g where g.opp_id=o.id and not g.voided), (select count(*)||':'||coalesce(sum(x.amount),0) from crm_payments x where x.opp_id=o.id and not x.voided))
    from crm_opportunities o where o.id=p_opp);
end $function$;
revoke all on function public.crm_job_pulse(uuid) from public, anon;
grant execute on function public.crm_job_pulse(uuid) to authenticated, service_role;

-- ---------- proof of what was signed ----------
-- 1) a saved signature can be cleared (voided) or its document completed by the office, but who signed, when, from where,
--    the drawing, the answers and the text they saw can never be edited
create or replace function public.crm_signatures_lock()
 returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if (new.id,new.opp_id,new.doc_id,new.doc_title,new.signed_at,new.signed_name,new.signature,new.total,new.answers,new.ua,new.ip,new.via,new.doc_hash)
     is distinct from (old.id,old.opp_id,old.doc_id,old.doc_title,old.signed_at,old.signed_name,old.signature,old.total,old.answers,old.ua,old.ip,old.via,old.doc_hash)
     or (new.snapshot->'rendered',new.snapshot->'consent',new.snapshot->'doc') is distinct from (old.snapshot->'rendered',old.snapshot->'consent',old.snapshot->'doc')
  then raise exception 'A saved signature cannot be changed.'; end if;
  return new;
end $function$;
drop trigger if exists crm_signatures_lock on public.crm_signatures;
create trigger crm_signatures_lock before update on public.crm_signatures for each row execute function public.crm_signatures_lock();

-- 2) an estimate signed again, or cleared, keeps the earlier signed copy
create table if not exists public.crm_sign_history(
  id uuid primary key default gen_random_uuid(), opp_id uuid not null, signed_at timestamptz not null, signed_name text, signature text,
  signed_doc jsonb, signed_total numeric, signed_ua text, kept_at timestamptz not null default now());
create index if not exists crm_sign_history_opp on public.crm_sign_history(opp_id, signed_at);
alter table public.crm_sign_history enable row level security;
revoke all on public.crm_sign_history from public, anon, authenticated;
create or replace function public.crm_sign_keep()
 returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  insert into crm_sign_history(opp_id,signed_at,signed_name,signature,signed_doc,signed_total,signed_ua)
  values (old.id,old.signed_at,old.signed_name,old.signature,old.signed_doc,old.signed_total,old.signed_ua);
  return new;
end $function$;
drop trigger if exists crm_sign_keep on public.crm_opportunities;
create trigger crm_sign_keep after update of signed_at on public.crm_opportunities for each row
  when (old.signed_at is not null and new.signed_at is distinct from old.signed_at) execute function public.crm_sign_keep();

-- 3) everything the Signed Documents Packet shows. The fingerprint of each saved text is worked out again here and compared.
create or replace function public.crm_sign_proof(p jsonb)
 returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; o crm_opportunities;
begin
  if claims is not null and (coalesce(claims->>'role','') <> 'authenticated' or not exists (
      select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email) where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
        and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google'))) then raise exception 'Please sign in'; end if;
  select * into o from crm_opportunities where id = nullif(p->>'opp_id','')::uuid;
  if not found then raise exception 'Job not found'; end if;
  return jsonb_build_object(
    'estimate', case when o.signed_at is not null then jsonb_build_object('at',o.signed_at,'name',o.signed_name,'total',o.signed_total,'ip',o.signed_doc->>'ip','ua',o.signed_ua,'sha',o.signed_doc->>'sha256',
        'consent',o.signed_doc->'consent','match',o.signed_doc->>'sha256' = encode(sha256(convert_to(coalesce(o.signed_doc->>'rendered',''),'UTF8')),'hex')) end,
    'consent_text', coalesce(o.signed_doc#>>'{portal,consent_text}', (select value->>'consent_text' from crm_settings where key='portal')),
    'docs', (select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'doc_id',g.doc_id,'title',g.doc_title,'at',g.signed_at,'name',g.signed_name,'total',g.total,'ip',g.ip,'ua',g.ua,'sha',g.doc_hash,'via',g.via,
        'consent',g.snapshot->'consent','estimate',coalesce(g.snapshot->'estimate_signed',g.snapshot->'estimate'),'method',g.snapshot->>'method','version',g.snapshot#>>'{doc,version}','body',case when g.doc_id='payment-authorization' then g.snapshot#>>'{doc,body}' end,
        'match',g.doc_hash = encode(sha256(convert_to(coalesce(g.snapshot->>'rendered',g.snapshot#>>'{doc,body}',''),'UTF8')),'hex')) order by g.signed_at),'[]'::jsonb)
        from crm_signatures g where g.opp_id=o.id and not coalesce(g.voided,false)),
    'earlier', (select coalesce(jsonb_agg(jsonb_build_object('at',h.signed_at,'name',h.signed_name,'total',h.signed_total) order by h.signed_at),'[]'::jsonb) from crm_sign_history h where h.opp_id=o.id),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('at',a.created_at,'body',split_part(a.body,E'\n',1)) order by a.created_at),'[]'::jsonb) from crm_activities a where a.opp_id=o.id
        and a.body ~* '^(estimate (emailed|texted|sent|signed)|customer opened|your updated moving estimate|.{2,120} signed [a-z ]+ by |payment authorization|deposit paid|card payment received|payment receipt emailed|stripe receipt emailed|signature request|status changed: .*booked)'));
end $function$;
revoke all on function public.crm_sign_proof(jsonb) from public, anon;
grant execute on function public.crm_sign_proof(jsonb) to authenticated, service_role;
