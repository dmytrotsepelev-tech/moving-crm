-- Automation rules: ten more trigger events, the Apply Tasks action, and conditions picked from the lists in the editor.
-- Office side only: nothing here texts or emails anyone. A failing rule never blocks the payment, signature or claim that triggered it.

-- text helpers
create or replace function public.crm_addr_state(a text, zip text) returns text language sql immutable set search_path=public as $$
  select coalesce(upper((regexp_match(coalesce(a,''),'(?:,|\s)\s*([A-Za-z]{2}),?\s+\d{5}(?:-\d{4})?\s*(?:,?\s*USA)?\s*$'))[1]),
    case when substring(coalesce(nullif(zip,''),(regexp_match(coalesce(a,''),'(\d{5})(?:-\d{4})?\s*$'))[1]) from 1 for 5) between '90001' and '96162' then 'CA' end) $$;

-- put a task template on a job; dates count from today or from the move date, never in the past
create or replace function public.crm_auto_tasks(p_opp uuid, p_template text, p_rule text) returns int language plpgsql security definer set search_path=public as $$
declare t jsonb; k jsonb; o crm_opportunities; n int := 0; dd int; due date; today date := (now() at time zone 'America/Los_Angeles')::date; who text; mk text; tt text;
begin
  select x into t from crm_settings cs, jsonb_array_elements(case when jsonb_typeof(cs.value)='array' then cs.value else '[]'::jsonb end) x
    where cs.key='smx:workflow-automation/task-templates' and x->>'id'=p_template and not coalesce((x->>'crmDeleted')::boolean,false) limit 1;
  select * into o from crm_opportunities where id=p_opp;
  if t is null or o.id is null then return 0; end if;
  for k in select * from jsonb_array_elements(coalesce(t->'tasks','[]'::jsonb)) loop
    tt := nullif(trim(k->>'title'),''); if tt is null then continue; end if;
    dd := case when (k->>'days') ~ '^\d{1,3}$' then (k->>'days')::int else 0 end; mk := null;
    if coalesce(k->>'from','')='' or o.service_date is null then due := today+dd;
    else due := greatest(today, case when k->>'from'='before' then o.service_date-dd else o.service_date+dd end);
      mk := '('||dd||' day'||case when dd=1 then '' else 's' end||' '||(k->>'from')||' the move on '||to_char(o.service_date,'MM/DD/YYYY')||')'; end if;
    who := case coalesce(k->>'assign','sales_rep') when 'sales_rep' then o.sales_rep
      when 'move_coordinator' then coalesce(nullif(o.extra->>'coordinator',''),nullif(o.extra->>'move_coordinator',''),o.sales_rep)
      when 'cs_rep' then coalesce(nullif(o.extra->>'cs_rep',''),o.sales_rep) else k->>'assign' end;
    if exists(select 1 from crm_activities where opp_id=p_opp and kind='task' and not done and not coalesce(deleted,false) and coalesce(title,body)=tt) then continue; end if;
    insert into crm_activities(opp_id,kind,body,title,due_at,done,created_by,task_type,assigned_to,notes)
    values (p_opp,'task',tt,tt,due,false,'Automation: '||p_rule,'other',nullif(who,''),nullif(concat_ws(' ',nullif(k->>'notes',''),mk),''));
    n := n+1;
  end loop;
  if n>0 then update crm_opportunities set follow_up_at=(select min(due_at) from crm_activities where opp_id=p_opp and kind='task' and not done and not coalesce(deleted,false)) where id=p_opp; end if;
  return n;
end $$;
revoke all on function public.crm_auto_tasks(uuid,text,text) from public, anon, authenticated;

do $do$
declare s text;
begin
  -- 1. the Apply Tasks action
  s := replace(pg_get_functiondef('public.crm_auto_fire'::regproc), chr(13), '');
  if position('crm_auto_tasks' in s)=0 then
    if position($x$      elsif a->>'type'='assign' then$x$ in s)=0 then raise exception 'anchor 1 missing'; end if;
    s := replace(s, $x$      elsif a->>'type'='assign' then$x$, $x$      elsif a->>'type'='tasks' then
        n := public.crm_auto_tasks(p_opp, a->>'template', r->>'name');
        insert into crm_automation_log(opp_id,rule,event,action,note) values (p_opp,r->>'name',p_event,'tasks added',n::text);
      elsif a->>'type'='assign' then$x$);
    execute s;
  end if;
  -- 2. conditions saved by the rule editor carry the chosen name; compare it with the job
  s := replace(pg_get_functiondef('public.crm_auto_match'::regproc), chr(13), '');
  if position('OriginState' in s)=0 then
    if position($x$    elsif prop = 'MoveSize' then$x$ in s)=0 then raise exception 'anchor 2 missing'; end if;
    s := replace(s, $x$    elsif prop = 'MoveSize' then$x$, $x$    elsif prop = 'LeadStatus' and nullif(c->>'leadStatusName','') is not null then hit := lower(trim(c->>'leadStatusName')) = lower(trim(coalesce(o.lead_status,'')));
    elsif prop = 'Branch' and nullif(c->>'branchName','') is not null then hit := lower(trim(c->>'branchName')) = lower(trim(coalesce(nullif(o.extra->>'branch',''),'San Diego')));
    elsif prop = 'Tariff' and nullif(c->>'tariffId','') is not null and nullif(o.estimate->>'tariff_id','') is not null then hit := c->>'tariffId' = o.estimate->>'tariff_id';
    elsif prop = 'OpportunityStatus' and nullif(c->>'value1','') is not null then hit := lower(c->>'value1') = case o.status when 'lead' then 'new lead' when 'bad_lead' then 'lost' else o.status end;
    elsif prop in ('OriginState','DestinationState') and nullif(trim(c->>'value1'),'') is not null then
      nm := case when prop='OriginState' then crm_addr_state(o.origin_address,o.origin_zip) else crm_addr_state(o.dest_address,o.dest_zip) end;
      if nm is not null then hit := case when cop='Contains' then position(upper(trim(c->>'value1')) in nm)>0 else upper(trim(c->>'value1'))=nm end; end if;
    elsif prop = 'Customer' and nullif(trim(c->>'value1'),'') is not null then
      hit := case when cop='Contains' then position(lower(trim(c->>'value1')) in lower(coalesce(o.customer_name,'')))>0 else lower(trim(c->>'value1'))=lower(trim(coalesce(o.customer_name,''))) end;
    elsif prop = 'MoveSize' then$x$);
    -- a list condition without a saved name cannot be checked
    s := replace(s, $x$    elsif prop in ('ServiceType','JobType') then hit :=$x$, $x$    elsif prop in ('ServiceType','JobType') and coalesce(c->>'serviceType', c->>'jobType', c->>'value1', c->>'value', c->>'serviceTypeName') is not null then hit :=$x$);
    s := replace(s, $x$c->>'jobType', c->>'value1', c->>'value',''),' ','')$x$, $x$c->>'jobType', c->>'serviceTypeName', c->>'value1', c->>'value',''),' ','')$x$);
    s := replace(s, $x$    elsif prop in ('SalesPerson','AssignedTo') then$x$, $x$    elsif prop in ('SalesPerson','AssignedTo') and coalesce(c->>'salesPersonName', c->>'value1', c->>'value') is not null then$x$);
    execute s;
  end if;
  -- 3. "Reassigned to" on a follow-up step
  s := replace(pg_get_functiondef('public.crm_auto_step_task'::regproc), chr(13), '');
  if position('assigned_to' in s)=0 then
    if position('auto_rule,auto_step,due_ts)' in s)=0 or position('p_rule, p_step, due)' in s)=0 then raise exception 'anchor 3 missing'; end if;
    s := replace(s,'auto_rule,auto_step,due_ts)','auto_rule,auto_step,due_ts,assigned_to)');
    s := replace(s,'p_rule, p_step, due)','p_rule, p_step, due, nullif(s->>''reassign'',''''))');
    execute s;
  end if;
  -- 4. files added in Settings, Online Estimates reach the customer's page
  s := replace(pg_get_functiondef('public.crm_portal_type(uuid)'::regprocedure), chr(13), '');
  if position('crmAttachments' in s)=0 then
    if position($x$      'hide_dates',$x$ in s)=0 then raise exception 'anchor 4 missing'; end if;
    s := replace(s, $x$      'hide_dates',$x$, $x$      'attachments', case when jsonb_typeof(t->'crmAttachments')='array' then t->'crmAttachments' end,
      'hide_dates',$x$);
    execute s;
  end if;
end $do$;

-- fire an event without ever breaking what the person was doing
create or replace function public.crm_auto_fire_safe(p_opp uuid, p_event text) returns void language plpgsql security definer set search_path=public as $$
begin
  if p_opp is null or not exists(select 1 from crm_settings cs, jsonb_array_elements(case when jsonb_typeof(cs.value)='array' then cs.value else '[]'::jsonb end) x where cs.key='automation' and x->>'event'=p_event and coalesce((x->>'on')::boolean,false)) then return; end if;
  perform crm_auto_fire(p_opp,p_event);
exception when others then raise warning 'automation % on %: %',p_event,p_opp,sqlerrm;
end $$;
revoke all on function public.crm_auto_fire_safe(uuid,text) from public, anon, authenticated;

create or replace function public.crm_auto_more_trg() returns trigger language plpgsql security definer set search_path=public as $$
declare o crm_opportunities; tot numeric; paid numeric;
begin
  if pg_trigger_depth() > 3 then return null; end if;
  if TG_TABLE_NAME='crm_opportunities' then
    if NEW.imported and NEW.updated_at is not distinct from NEW.sm_synced_at then return null; end if;
    if OLD.sales_rep is not null and NEW.sales_rep is not null and OLD.sales_rep<>NEW.sales_rep and NEW.status in ('lead','opportunity') then perform crm_auto_fire_safe(NEW.id,'LeadReassigned'); end if;
    if NEW.status='cancelled' and OLD.status<>'cancelled' then perform crm_auto_fire_safe(NEW.id,'OpportunityCancelled'); end if;
    if OLD.viewed_at is null and NEW.viewed_at is not null then perform crm_auto_fire_safe(NEW.id,'ViewCustomerPortal'); end if;
    if OLD.signed_at is null and NEW.signed_at is not null then perform crm_auto_fire_safe(NEW.id,'EstimateSigned'); end if;
    if coalesce(OLD.extra->>'confirmed','')<>'yes' and NEW.extra->>'confirmed'='yes' then perform crm_auto_fire_safe(NEW.id,'CustomerConfirmedMove'); end if;
    if nullif(OLD.extra#>>'{survey,date}','') is null and nullif(NEW.extra#>>'{survey,date}','') is not null then perform crm_auto_fire_safe(NEW.id,'SurveyScheduled'); end if;
  elsif TG_TABLE_NAME='crm_claims' then perform crm_auto_fire_safe(NEW.opp_id,'ClaimCreated');
  elsif TG_TABLE_NAME='crm_dispatch_holds' then perform crm_auto_fire_safe(NEW.opp_id,'DispatchHoldPlaced');
  elsif TG_TABLE_NAME='crm_payments' then
    if TG_OP='UPDATE' then if OLD.confirmed is not distinct from NEW.confirmed then return null; end if; end if;
    if coalesce(NEW.voided,false) or not coalesce(NEW.confirmed,true) or coalesce(NEW.amount,0)<=0 then return null; end if;
    if NEW.kind='deposit' then perform crm_auto_fire_safe(NEW.opp_id,'DepositCompleted'); end if;
    select * into o from crm_opportunities where id=NEW.opp_id;
    tot := coalesce(nullif(o.actual_total,0),o.est_total);
    select coalesce(sum(amount),0) into paid from crm_payments where opp_id=NEW.opp_id and not coalesce(voided,false) and coalesce(confirmed,true);
    if coalesce(tot,0)>0 and paid>=tot-0.005 and paid-NEW.amount<tot-0.005 then perform crm_auto_fire_safe(NEW.opp_id,'OpportunityPaidInFull'); end if;
  end if;
  return null;
exception when others then raise warning 'automation trigger: %',sqlerrm; return null;
end $$;
drop trigger if exists crm_auto_more on public.crm_opportunities;
create trigger crm_auto_more after update of status, sales_rep, viewed_at, signed_at, extra on public.crm_opportunities for each row
  when (old.status is distinct from new.status or old.sales_rep is distinct from new.sales_rep or old.viewed_at is distinct from new.viewed_at or old.signed_at is distinct from new.signed_at or old.extra is distinct from new.extra)
  execute function public.crm_auto_more_trg();
drop trigger if exists crm_auto_more on public.crm_claims;
create trigger crm_auto_more after insert on public.crm_claims for each row when (new.opp_id is not null) execute function public.crm_auto_more_trg();
drop trigger if exists crm_auto_more on public.crm_dispatch_holds;
create trigger crm_auto_more after insert on public.crm_dispatch_holds for each row when (new.opp_id is not null) execute function public.crm_auto_more_trg();
drop trigger if exists crm_auto_more on public.crm_payments;
create trigger crm_auto_more after insert or update of confirmed on public.crm_payments for each row when (new.opp_id is not null) execute function public.crm_auto_more_trg();

-- Emails to our own team that only Smart Moving sends today: new lead, payment, inventory submitted, customer reply,
-- booked, cancelled, low review. Nothing goes to a customer. Each one waits for its switch in Settings, Email and SMS
-- Templates (crm_settings tpl_on); with the switch off nothing is even queued. Lists come from Settings, Distribution Lists.
create table if not exists public.crm_office_mail_queue(
  id bigint generated always as identity primary key, at timestamptz not null default now(),
  tid text not null, opp_id uuid, title text, body text, state text not null default 'queued');
alter table public.crm_office_mail_queue enable row level security;
revoke all on public.crm_office_mail_queue from public, anon, authenticated;
create index if not exists crm_office_mail_queue_open on public.crm_office_mail_queue(at) where state='queued';

create or replace function crm_private.office_mail_add(p_tid text, p_opp uuid, p_title text, p_body text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if coalesce((select (value->>p_tid)::boolean from crm_settings where key='tpl_on'),false)
     and not exists(select 1 from crm_office_mail_queue q where q.tid=p_tid and q.opp_id is not distinct from p_opp and q.title is not distinct from p_title and q.at>now()-interval '10 minutes') then
    insert into crm_office_mail_queue(tid,opp_id,title,body) values (p_tid,p_opp,p_title,p_body);
  end if;
end $$;
revoke all on function crm_private.office_mail_add(text,uuid,text,text) from public, anon, authenticated;

create or replace function public.crm_office_mail_notif_trg() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.kind='new_lead' then perform crm_private.office_mail_add('804e3fae-e5f5-4bdf-bc42-84d014e81ed5',new.opp_id,new.title,new.body);
  elsif new.kind='payment' then perform crm_private.office_mail_add('0ac02510-a430-45b9-a09d-e3527bcedf97',new.opp_id,new.title,new.body);
  elsif new.kind='inventory_changed' and coalesce(new.title,'') !~* '^crew' then
    perform crm_private.office_mail_add('0e5cff61-3733-4ca6-a2e8-f55abed03f1b',new.opp_id,new.title,new.body);
    perform crm_private.office_mail_add('e278377d-4455-4278-890b-e14dea90b1f2',new.opp_id,new.title,new.body);
  elsif new.kind='bad_review' then perform crm_private.office_mail_add('f57ebed7-73e6-4c3d-abef-b6c928749d47',new.opp_id,new.title,new.body);
  elsif new.kind in ('customer_text','customer_email') then perform crm_private.office_mail_add('67171109-d542-4478-8f4f-56209fa39c03',new.opp_id,new.title,new.body);
  end if;
  return null;
exception when others then return null;  -- a notice never stops the thing it is about
end $$;
revoke all on function public.crm_office_mail_notif_trg() from public, anon, authenticated;
drop trigger if exists crm_office_mail_notif on public.crm_notifications;
create trigger crm_office_mail_notif after insert on public.crm_notifications for each row execute function public.crm_office_mail_notif_trg();

create or replace function public.crm_office_mail_opp_trg() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  -- an old job that a sync corrects is not news
  if new.service_date is not null and new.service_date < current_date-1 then return null; end if;
  if new.status='booked' then perform crm_private.office_mail_add('8825f45b-029d-46cd-8d79-9c297dcf18b5',new.id,'Booked: '||coalesce(new.customer_name,'')||' #'||coalesce(new.quote_number::text,''),null);
  elsif new.status='cancelled' and old.status='booked' then perform crm_private.office_mail_add('76aee354-75d5-4f6d-a858-68c9e50389da',new.id,'Cancelled: '||coalesce(new.customer_name,'')||' #'||coalesce(new.quote_number::text,''),nullif('Reason: '||coalesce(new.extra->>'cancel_reason',''),'Reason: '));
  end if;
  return null;
exception when others then return null;
end $$;
revoke all on function public.crm_office_mail_opp_trg() from public, anon, authenticated;
drop trigger if exists crm_office_mail_opp on public.crm_opportunities;
create trigger crm_office_mail_opp after update of status on public.crm_opportunities for each row when (new.status is distinct from old.status) execute function public.crm_office_mail_opp_trg();

create or replace function public.crm_office_mail() returns integer language plpgsql security definer set search_path to 'public','extensions' as $$
declare n record; o crm_opportunities; t jsonb; e jsonb; dl jsonb; co jsonb; base text; lk text; v text; k text; subj text; html text; rcpt text[]; one text; j jsonb; bad text; ok_ int; sent int := 0;
begin
  select value into co from crm_settings where key='company';
  base := coalesce(nullif(co->>'portal_base',''),'https://booking.elitefurnituremoving.com/');
  for n in select * from crm_office_mail_queue where state='queued' order by at limit 10 for update skip locked loop
    begin
      -- switched off in the meantime, or too old to be news
      if n.at < now()-interval '1 day' or not coalesce((select (value->>n.tid)::boolean from crm_settings where key='tpl_on'),false) then
        update crm_office_mail_queue set state='off' where id=n.id; continue; end if;
      o := null; select * into o from crm_opportunities where id=n.opp_id;
      lk := case n.tid when '8825f45b-029d-46cd-8d79-9c297dcf18b5' then 'bookedAndCancelledEmailListCommaDelimited'
        when '76aee354-75d5-4f6d-a858-68c9e50389da' then 'bookedAndCancelledEmailListCommaDelimited'
        when 'e278377d-4455-4278-890b-e14dea90b1f2' then 'inventorySubmittedEmailListCommaDelimited'
        when 'f57ebed7-73e6-4c3d-abef-b6c928749d47' then 'lowReviewReceivedEmailListCommaDelimited' end;
      rcpt := '{}';
      if lk is not null or n.tid='67171109-d542-4478-8f4f-56209fa39c03' then
        lk := coalesce(lk, case when o.id is null then 'unmatchedOpportunityRepliesCommaDelimited' else 'newReplyReceivedEmailListCommaDelimited' end);
        v := null; dl := null; select value into dl from crm_settings where key='smx:distribution-lists';
        v := (jsonb_path_query_first(dl, ('$.**."'||lk||'"')::jsonpath))#>>'{}';
        if v is null then select (jsonb_path_query_first(data, ('$.**."'||lk||'"')::jsonpath))#>>'{}' into v from sm_reference where kind='sms' and key='page:distribution-lists'; end if;
        rcpt := array(select lower(trim(x)) from regexp_split_to_table(coalesce(v,''),'[,;]') x where trim(x)<>'');
      end if;
      -- the other notices, and a reply on a job, go to the job's salesperson
      if n.tid in ('804e3fae-e5f5-4bdf-bc42-84d014e81ed5','0ac02510-a430-45b9-a09d-e3527bcedf97','0e5cff61-3733-4ca6-a2e8-f55abed03f1b','67171109-d542-4478-8f4f-56209fa39c03') and o.id is not null then
        rcpt := rcpt || array(select lower(u.email) from crm_users u where u.active and lower(u.name)=lower(coalesce(o.sales_rep,'')));
      end if;
      select coalesce(array_agg(distinct x),'{}') into rcpt from unnest(rcpt) x where x ~ '^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$';
      if cardinality(rcpt)=0 then update crm_office_mail_queue set state='nobody' where id=n.id; continue; end if;

      t := null; e := null;
      select d into t from sm_reference r, jsonb_array_elements(r.data->'detail') d where r.kind='sms' and r.key='triggers' and coalesce(d->>'triggerId',d->>'id')=n.tid limit 1;
      select value->n.tid into e from crm_settings where key='tpl_edit';
      subj := coalesce(nullif(e->>'subject',''),t->>'subject','Notice');
      -- without a job there is nothing to fill the template with: the notice itself is the message
      html := case when o.id is null then '' else coalesce(nullif(e->>'body',''),t->>'emailBody','') end;
      for k,v in select * from (values
          ('@ViewOpportunityButton',''),('@TicketButton',''),
          ('@DestinationAddress',concat_ws(', ',nullif(o.dest_address,''),nullif(o.dest_city,''),nullif(o.dest_zip,''))),
          ('@OriginAddress',concat_ws(', ',nullif(o.origin_address,''),nullif(o.origin_city,''),nullif(o.origin_zip,''))),
          ('@ReferralSource',o.source),('@EstimateNumber',o.quote_number::text),('@ReviewDetails',n.body),('@CustomerPhone',o.phone),('@CustomerEmail',o.email),
          ('@ReplyPreview',n.body),('@ServiceDate',to_char(o.service_date,'MM/DD/YYYY')),('@CompanyName',co->>'name'),('@ReplyType','Text'),
          ('@LeadPhone',o.phone),('@FullName',coalesce(o.customer_name,'a customer')),('@JobType',coalesce(o.service_type,o.move_type)),('@Notes','')) z(a,b) loop
        html := replace(html,k,crm_private.html_esc(coalesce(v,''))); subj := replace(subj,k,coalesce(v,''));
      end loop;
      html := '<style>.info-table td{padding:7px 10px;border-bottom:1px solid #e6eaee;font-family:sans-serif;font-size:15px;color:#435C75}.label-col{width:130px;font-weight:bold}</style><div style="max-width:600px;margin:0 auto">'||html
        ||'<p style="text-align:center;font-family:sans-serif;font-size:14px;color:#435C75">'||crm_private.html_esc(coalesce(n.title,''))||case when coalesce(n.body,'')<>'' then '<br>'||crm_private.html_esc(n.body) else '' end||'</p>'
        ||case when o.id is null then '' else '<p style="text-align:center"><a href="'||base||'?job='||o.id||'#opp" style="background:#306eba;color:#fff;text-decoration:none;padding:12px 22px;border-radius:4px;font-family:sans-serif;font-size:15px">Open the job</a></p>' end||'</div>';
      bad := null; ok_ := 0;
      foreach one in array rcpt loop
        j := crm_mail_call(jsonb_build_object('to',one,'subject',regexp_replace(subj||case when o.id is null then '' else ': '||coalesce(o.customer_name,'')||' #'||coalesce(o.quote_number::text,'') end,'\s+',' ','g'),'html',html,'text',coalesce(n.title,'')||E'\n'||coalesce(n.body,'')));
        if coalesce((j->>'ok')::boolean,false) then ok_ := ok_+1; else bad := coalesce(j->>'error','unknown error'); end if;
      end loop;
      sent := sent+ok_;
      update crm_office_mail_queue set state = case when bad is null then 'sent' else left('failed: '||bad,200) end where id=n.id;
    exception when others then update crm_office_mail_queue set state=left('failed: '||sqlerrm,200) where id=n.id;
    end;
  end loop;
  return sent;
end $$;
revoke all on function public.crm_office_mail() from public, anon, authenticated;
select cron.schedule('crm-office-mail','* * * * *','select public.crm_office_mail()');
