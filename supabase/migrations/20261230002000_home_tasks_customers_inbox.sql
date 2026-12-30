-- Tasks like SmartMoving: tasks without a job, three stages in one call, editing, priority and claim on every screen, "new task assigned" notices.
alter table public.crm_activities add column if not exists is_task boolean not null default false;
alter table public.crm_activities add column if not exists done_at timestamptz;
alter table public.crm_activities alter column opp_id drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='crm_activities_opp_needed') then
    alter table public.crm_activities add constraint crm_activities_opp_needed check (opp_id is not null or (kind='task' and is_task));
  end if;
end $$;
update public.crm_activities set is_task=true where kind='task' and auto_rule is null and (priority is not null or claim_id is not null or started_at is not null) and not is_task;

create or replace function public.crm_task_done_at() returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if new.kind='task' and new.done is distinct from old.done then new.done_at := case when new.done then now() end; end if;
  return new;
end $function$;
drop trigger if exists crm_task_done_at on public.crm_activities;
create trigger crm_task_done_at before update of done on public.crm_activities for each row execute function public.crm_task_done_at();

-- a task given to somebody else shows under the flag, as in SmartMoving
create or replace function public.crm_task_assigned() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; by_name text; nm text;
begin
  if not new.is_task or new.done or coalesce(new.deleted,false) or nullif(new.assigned_to,'') is null then return new; end if;
  if tg_op='UPDATE' and new.assigned_to is not distinct from old.assigned_to then return new; end if;
  select u.name into by_name from crm_users u join auth.users au on lower(au.email)=lower(u.email) where au.id=(claims->>'sub')::uuid and u.active limit 1;
  if new.assigned_to = coalesce(by_name,new.created_by) then return new; end if;
  select coalesce(customer_name,'Customer')||coalesce(' #'||quote_number,'') into nm from crm_opportunities where id=new.opp_id;
  insert into crm_notifications(kind,title,body,opp_id,claim_id,to_user) values ('task_assigned',left(coalesce(new.title,new.body,'Task'),200),nm,new.opp_id,new.claim_id,new.assigned_to);
  return new;
exception when others then raise warning 'crm_task_assigned: %', sqlerrm; return new;
end $function$;
drop trigger if exists crm_task_assigned on public.crm_activities;
create trigger crm_task_assigned after insert or update of assigned_to on public.crm_activities for each row when (new.kind='task') execute function public.crm_task_assigned();
revoke all on function public.crm_task_assigned() from public, anon, authenticated;
revoke all on function public.crm_task_done_at() from public, anon, authenticated;

create or replace function public.crm_task_new(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare me crm_users := crm_cs_me(); v_opp uuid := nullif(p->>'opp_id','')::uuid; v_claim uuid := nullif(p->>'claim_id','')::uuid; ts timestamptz; v_id uuid;
  v_type text := lower(coalesce(nullif(p->>'type',''),'call')); v_task boolean := coalesce(p->>'kind','')='task';
begin
  if v_claim is not null then
    select coalesce(v_opp,opp_id) into v_opp from crm_claims where id=v_claim;
    if not found then raise exception 'Claim not found'; end if;
  end if;
  if v_opp is null and not v_task then raise exception 'Pick an opportunity first'; end if;
  if v_opp is not null and not exists (select 1 from crm_opportunities where id=v_opp) then raise exception 'Opportunity not found'; end if;
  if nullif(trim(coalesce(p->>'title','')),'') is null then raise exception 'Title is required'; end if;
  if nullif(p->>'due','') is null and not v_task then raise exception 'Due date is required'; end if;
  if nullif(p->>'time','') is not null and nullif(p->>'due','') is not null then ts := ((p->>'due')||' '||(p->>'time'))::timestamp at time zone 'America/Los_Angeles'; end if;
  insert into crm_activities(opp_id,kind,body,title,due_at,due_ts,task_type,assigned_to,notes,created_by,priority,claim_id,started_at,is_task)
  values (v_opp,'task',trim(p->>'title'),trim(p->>'title'),nullif(p->>'due','')::date,ts,v_type,coalesce(nullif(p->>'who',''),me.name),nullif(trim(coalesce(p->>'notes','')),''),me.name,
          nullif(p->>'priority',''),v_claim,case when coalesce((p->>'started')::boolean,false) then now() end,v_task) returning id into v_id;
  update crm_opportunities set follow_up_at=(select min(due_at) from crm_activities where opp_id=v_opp and kind='task' and not done and not deleted), updated_at=now() where id=v_opp;
  return jsonb_build_object('id',v_id,'opp_id',v_opp);
end $function$;

-- stage: new, go or done. The older call with "started" still works.
create or replace function public.crm_task_stage(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare me crm_users := crm_cs_me(); v_opp uuid; s text := nullif(p->>'stage','');
begin
  if nullif(p->>'id','') is not null then
    if s is not null and s not in ('new','go','done') then raise exception 'Unknown stage'; end if;
    update crm_activities set
        started_at = case when s='done' then started_at when s='go' or (s is null and coalesce((p->>'started')::boolean,false)) then coalesce(started_at,now()) else null end,
        done = case when s is null then done else s='done' end
     where id=(p->>'id')::uuid and kind='task' and not deleted returning opp_id into v_opp;
    if not found then raise exception 'Task not found'; end if;
    if s is not null and v_opp is not null then
      update crm_opportunities set follow_up_at=(select min(due_at) from crm_activities where opp_id=v_opp and kind='task' and not done and not deleted) where id=v_opp;
    end if;
  end if;
  return coalesce((select jsonb_agg(id) from crm_activities where kind='task' and not deleted and not done and started_at is not null),'[]'::jsonb);
end $function$;

-- change or remove one task; only the fields that are sent change
create or replace function public.crm_task_edit(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare me crm_users := crm_cs_me(); t crm_activities; old_opp uuid; d date; tm text;
begin
  select * into t from crm_activities where id=nullif(p->>'id','')::uuid and kind='task' and not deleted for update;
  if not found then raise exception 'Task not found'; end if;
  old_opp := t.opp_id;
  if coalesce((p->>'remove')::boolean,false) then
    update crm_activities set deleted=true where id=t.id;
  else
    if p ? 'title' and nullif(trim(coalesce(p->>'title','')),'') is null then raise exception 'Title is required'; end if;
    if p ? 'claim_id' then t.claim_id := nullif(p->>'claim_id','')::uuid; end if;
    if p ? 'opp_id' then t.opp_id := nullif(p->>'opp_id','')::uuid; end if;
    if t.claim_id is not null and t.opp_id is null then select opp_id into t.opp_id from crm_claims where id=t.claim_id; end if;
    if t.opp_id is null and not t.is_task then raise exception 'Pick an opportunity first'; end if;
    if t.opp_id is not null and not exists (select 1 from crm_opportunities where id=t.opp_id) then raise exception 'Opportunity not found'; end if;
    if p ? 'due' then
      d := nullif(p->>'due','')::date; tm := nullif(p->>'time','');
      if d is null and not t.is_task then raise exception 'Due date is required'; end if;
      t.due_at := d; t.due_ts := case when d is not null and tm is not null then (d::text||' '||tm)::timestamp at time zone 'America/Los_Angeles' end;
    end if;
    update crm_activities set opp_id=t.opp_id, claim_id=t.claim_id, due_at=t.due_at, due_ts=t.due_ts,
      title = case when p ? 'title' then trim(p->>'title') else title end,
      body = case when p ? 'title' then trim(p->>'title') else body end,
      task_type = case when p ? 'type' then lower(coalesce(nullif(p->>'type',''),task_type)) else task_type end,
      assigned_to = case when p ? 'who' then coalesce(nullif(p->>'who',''),assigned_to) else assigned_to end,
      notes = case when p ? 'notes' then nullif(trim(p->>'notes'),'') else notes end,
      priority = case when p ? 'priority' then nullif(nullif(p->>'priority',''),'Not Set') else priority end
    where id=t.id;
    if nullif(p->>'stage','') is not null then perform crm_task_stage(jsonb_build_object('id',t.id,'stage',p->>'stage')); end if;
  end if;
  update crm_opportunities o set follow_up_at=(select min(due_at) from crm_activities where opp_id=o.id and kind='task' and not done and not deleted), updated_at=now() where o.id in (old_opp,t.opp_id);
  return jsonb_build_object('ok',true,'id',t.id);
end $function$;
revoke all on function public.crm_task_edit(jsonb) from public, anon;
grant execute on function public.crm_task_edit(jsonb) to authenticated, service_role;

-- finishing a step again (after Mark Incomplete) must not make the next step twice
create or replace function public.crm_auto_task_trg() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare st text;
begin
  if NEW.auto_rule is not null and NEW.done and not coalesce(OLD.done,false) and not coalesce(NEW.deleted,false) then
    if exists (select 1 from crm_activities where opp_id=NEW.opp_id and auto_rule=NEW.auto_rule and auto_step=coalesce(NEW.auto_step,1)+1 and not coalesce(deleted,false) and created_at>=NEW.created_at) then return NEW; end if;
    select status into st from crm_opportunities where id=NEW.opp_id;
    if st in ('lead','opportunity') then perform crm_auto_step_task(NEW.opp_id, NEW.auto_rule, coalesce(NEW.auto_step,1)+1); end if;
  end if;
  return NEW;
end $function$;

do $patch$
declare d text; n text;
  procedure_missing constant text := 'text to change not found in ';
begin
  d := replace(pg_get_functiondef('public.crm_api'::regproc),chr(13),'');
  n := regexp_replace(d, $re$select coalesce\(jsonb_agg\(j order by da nulls last\),'\[\]'::jsonb\) into res from \(\s*select a\.due_at da, jsonb_build_object\('id',a\.id.*?order by a\.due_at nulls last limit 300\) x;$re$,
$new$select coalesce(jsonb_agg(j order by da nulls last),'[]'::jsonb) into res from (
      select a.due_at da, jsonb_build_object('id',a.id,'opp_id',a.opp_id,'body',a.body,'due_at',a.due_at,'done',a.done,'task_type',a.task_type,'created_by',a.created_by,'customer_name',o.customer_name,'quote_number',o.quote_number,'phone',o.phone,'status',o.status,'sales_rep',coalesce(nullif(a.assigned_to,''),o.sales_rep),'priority',a.priority,'claim_id',a.claim_id,'lead_status',o.lead_status,
        'title',coalesce(a.title,a.body),'due_ts',a.due_ts,'notes',a.notes,'started',a.started_at is not null,'is_task',a.is_task,'done_at',a.done_at,'claim_no',c.claim_no) j
      from crm_activities a left join crm_opportunities o on o.id=a.opp_id left join crm_claims c on c.id=a.claim_id
      where a.kind='task' and not a.deleted
        and (o.id is not null or coalesce((p->>'loose')::boolean,false))
        and (not a.done or (coalesce((p->>'all')::boolean,false) and a.id in (select z.id from crm_activities z where z.kind='task' and z.done and not z.deleted order by coalesce(z.done_at,z.due_at::timestamptz,z.created_at) desc limit 200)))
        and (nullif(p->>'rep','') is null or coalesce(nullif(a.assigned_to,''),o.sales_rep) = p->>'rep')) x;$new$);
  if n=d then raise exception '%crm_api',procedure_missing; end if;
  execute n;

  d := replace(pg_get_functiondef('public.crm_sales_tab'::regproc),chr(13),'');
  n := replace(d, $a$'who',coalesce(assigned_to,created_by),$a$, $b$'who',coalesce(nullif(assigned_to,''),(select nullif(sales_rep,'') from crm_opportunities where id=v_opp),case when auto_rule is null then created_by end),'priority',priority,'claim_id',claim_id,'claim_no',(select c.claim_no from crm_claims c where c.id=crm_activities.claim_id),'started',started_at is not null,'is_task',is_task,$b$);
  if n=d then raise exception '%crm_sales_tab',procedure_missing; end if;
  execute n;

  d := replace(pg_get_functiondef('public.crm_auto_step_task'::regproc),chr(13),'');
  n := replace(d, $a$case lower(coalesce(s->>'kind','call')) when 'cmet' then 'call' else lower(coalesce(s->>'kind','call')) end$a$, $b$lower(coalesce(s->>'kind','call'))$b$);
  if n=d then raise exception '%crm_auto_step_task',procedure_missing; end if;
  execute n;

  d := replace(pg_get_functiondef('public.crm_insights'::regproc),chr(13),'');
  n := replace(d, $a$left(coalesce(a.body,''),120), case when a.done then 'Completed' else 'Not Started' end,$a$, $b$left(coalesce(a.title,a.body,''),120), case when a.done then 'Completed' when a.started_at is not null then 'In Progress' else 'Not Started' end,$b$);
  if n=d then raise exception '%crm_insights 1',procedure_missing; end if; d := n;
  n := replace(d, $a$a.due_at::date, null::date, a.created_by, 'Not Set', o.customer_name,$a$, $b$a.due_at::date, (a.done_at at time zone 'America/Los_Angeles')::date, coalesce(nullif(a.assigned_to,''),o.sales_rep,a.created_by), coalesce(a.priority,'Not Set'), o.customer_name,$b$);
  if n=d then raise exception '%crm_insights 2',procedure_missing; end if; d := n;
  n := regexp_replace(d, $a$o\.quote_number::text, null, coalesce\(nullif\(a\.task_type,''\),'Todo'\)\s+from crm_activities a join crm_opportunities o on o\.id=a\.opp_id$a$, $b$o.quote_number::text, (select c.claim_no from crm_claims c where c.id=a.claim_id), coalesce(nullif(a.task_type,''),'Todo')
      from crm_activities a left join crm_opportunities o on o.id=a.opp_id$b$);
  if n=d then raise exception '%crm_insights 3',procedure_missing; end if;
  execute n;

  -- the flag: all overdue tasks (own ones for a salesperson), "new task assigned" only for the person it was given to
  d := replace(pg_get_functiondef('public.crm_notif'::regproc),chr(13),'');
  n := replace(d, $a$(to_user is null or to_user=me.name or me.role='admin')$a$, $b$(to_user is null or to_user=me.name or (me.role='admin' and kind<>'task_assigned'))$b$);
  if n=d then raise exception '%crm_notif 1',procedure_missing; end if; d := n;
  n := replace(d, $a$'me',me.name,$a$, $b$'me',me.name,'overdue_n',(select count(*) from crm_activities a join crm_opportunities o on o.id=a.opp_id where a.kind='task' and not a.done and not a.deleted and a.due_at < (now() at time zone 'America/Los_Angeles')::date and (me.role='admin' or coalesce(nullif(a.assigned_to,''),o.sales_rep)=me.name)),$b$);
  if n=d then raise exception '%crm_notif 2',procedure_missing; end if;
  execute n;

  d := replace(pg_get_functiondef('public.crm_notify'::regproc),chr(13),'');
  n := replace(d, $a$'document_signed','customer_text')$a$, $b$'document_signed','customer_text','payment','inventory_changed')$b$);
  if n=d then raise exception '%crm_notify',procedure_missing; end if;
  execute n;
end $patch$;

-- Home counts the work done in the CRM too, not only what was copied from Smart Moving.
-- crm_home_crm() runs at the end of crm_home_refresh(boolean) and lays the CRM's own jobs over the copied ones.
create or replace function public.crm_home_crm() returns int language plpgsql security definer set search_path to 'public' as $f$
declare n int := 0; ts timestamptz := now();
begin
  -- 1. every job the CRM knows: its status, date, salesperson and source win. Prices only while the job is open, or when the copy has none.
  with s as (
    select c.quote_number q, c.id::text cid,
      case c.status when 'lead' then case when coalesce(v.st,'NewLead')='NewLead' then 0 else 1 end when 'opportunity' then 3 when 'booked' then 4 when 'completed' then 10
        when 'closed' then 11 when 'cancelled' then 20 when 'lost' then 30 when 'bad_lead' then 50 end st,
      v.branch br, c.customer_name cust, c.service_date sd, regexp_replace(coalesce(c.service_type,'Moving'),'([a-z])([A-Z])','\1 \2','g') svc,
      nullif(trim(c.sales_rep),'') sp, nullif(c.source,'') src, c.est_total est, coalesce(c.actual_total,c.est_total) act, c.created_at created
    from crm_opportunities c left join crm_private.v_crm_leads v on v.id=c.id and c.status in ('lead','opportunity','booked')
    where c.quote_number is not null and coalesce(c.source,'')<>'Test' and coalesce(c.customer_name,'') !~* '\mtest\M'
      and c.status in ('lead','opportunity','booked','completed','closed','cancelled','lost','bad_lead'))
  insert into crm_home_o as o (q,crm_id,st,br,cust,sd,svc,sp,src,est,com,otype,created,upd,inv)
  select q,cid,st,coalesce(br,'San Diego'),cust,sd,svc,sp,src,coalesce(est,0),coalesce(act,0),0,created,ts,false from s
  on conflict (q) do update set crm_id=excluded.crm_id, st=excluded.st, cust=coalesce(excluded.cust,o.cust), sd=excluded.sd,
      sp=excluded.sp, src=coalesce(excluded.src,o.src),
      est=case when excluded.st in (0,1,3,4) and excluded.est>0 then excluded.est else o.est end,
      com=case when excluded.st in (0,1,3,4) and excluded.est>0 or coalesce(o.com,0)=0 then excluded.com else o.com end, upd=excluded.upd
   where (o.crm_id,o.st,o.sd,o.sp) is distinct from (excluded.crm_id,excluded.st,excluded.sd,excluded.sp)
      or (excluded.cust is not null and o.cust is distinct from excluded.cust) or (excluded.src is not null and o.src is distinct from excluded.src)
      or (excluded.st in (0,1,3,4) and excluded.est>0 and (o.est is distinct from excluded.est or o.com is distinct from excluded.com));
  get diagnostics n = row_count;

  -- 2. events. Leads by the time they were made (jobs made by duplicating another one are not new leads).
  insert into crm_home_ev as e (q,k,at)
  select o.q,'lead',o.created from crm_home_o o where o.created is not null
     and not exists (select 1 from crm_home_ev x where x.q=o.q and x.k='lead')
     and not exists (select 1 from cust_sm_activity a where a.quote_number=o.q and a.kind='created' and coalesce(a.body_text,a.body) ilike 'Opportunity created by duplicating%')
  on conflict do nothing;
  insert into crm_home_ev as e (q,k,at)
  select c.quote_number,'quote',c.sent_at from crm_opportunities c join crm_home_o o on o.q=c.quote_number where c.sent_at is not null
  on conflict (q,k) do update set at=least(e.at,excluded.at) where e.at>excluded.at;
  -- booked_at is a day without a time: noon keeps it on the right day
  insert into crm_home_ev as e (q,k,at)
  select c.quote_number,'booked',(c.booked_at+time '12:00') at time zone 'America/Los_Angeles' from crm_opportunities c join crm_home_o o on o.q=c.quote_number
   where c.booked_at is not null and c.status in ('booked','completed','closed')
  on conflict (q,k) do update set at=excluded.at where (e.at at time zone 'America/Los_Angeles')::date < (excluded.at at time zone 'America/Los_Angeles')::date;
  insert into crm_home_ev as e (q,k,at)
  select c.quote_number,'cancel',max(a.created_at) from crm_activities a join crm_opportunities c on c.id=a.opp_id join crm_home_o o on o.q=c.quote_number
   where a.kind='status' and a.body ilike 'Status changed%cancelled' and not coalesce(a.deleted,false) and c.status='cancelled' group by 1
  on conflict (q,k) do update set at=greatest(e.at,excluded.at) where e.at<excluded.at;
  -- the last call, text or email with the customer, for Stale Opportunities
  insert into crm_home_ev as e (q,k,at)
  select z.q,'comm',z.at from (
    select c.quote_number q, greatest(
      (select max(a.created_at) from crm_activities a where a.opp_id=c.id and a.kind in ('call','text','email') and not coalesce(a.deleted,false)),
      case when length(crm_digits(c.phone))>=10 then (select max(ce.started_at) from comm_events ce where right(crm_digits(ce.client_phone),10)=right(crm_digits(c.phone),10)) end) at
    from crm_opportunities c join crm_home_o o on o.q=c.quote_number where c.status in ('lead','opportunity')) z where z.at is not null
  on conflict (q,k) do update set at=excluded.at where e.at<excluded.at;

  -- 3. jobs finalized in our own Accounting that the Smart Moving copy does not have as finalized
    update crm_home_o o set jrun=ts from crm_job_acct a join crm_opportunities c on c.id=a.opp_id
     where o.q=c.quote_number and o.jrun is null and coalesce(a.finalized_at,a.closed_at) is not null;
    insert into crm_home_j as j (q,jn,d,d2,fin,amt,typ,run)
    select c.quote_number, c.quote_number||'-1', c.service_date, null, true, coalesce(nullif(a.final->>'final_total','')::numeric,c.actual_total), regexp_replace(coalesce(c.service_type,'Moving'),'([a-z])([A-Z])','\1 \2','g'), o.jrun
    from crm_job_acct a join crm_opportunities c on c.id=a.opp_id join crm_home_o o on o.q=c.quote_number
    where coalesce(a.finalized_at,a.closed_at) is not null and c.service_date is not null and coalesce(nullif(a.final->>'final_total','')::numeric,c.actual_total) is not null
      and not exists (select 1 from crm_home_j x where x.q=c.quote_number and x.run=o.jrun and x.fin)
    on conflict (q,jn) do update set d=excluded.d, fin=true, amt=excluded.amt, run=excluded.run;
  return n;
end $f$;
revoke all on function public.crm_home_crm() from public, anon, authenticated;

do $do$
declare d text; o text;
begin
  d := replace(pg_get_functiondef('public.crm_home_refresh(boolean)'::regprocedure), chr(13), ''); o := d;
  d := replace(d, $a$  insert into crm_home_state (k,v) values ('last', ts)$a$, $a$  perform crm_home_crm();
  insert into crm_home_state (k,v) values ('last', ts)$a$);
  if d = o then raise exception 'crm_home_refresh: anchor not found'; end if;
  execute d;

  d := replace(pg_get_functiondef('public.crm_home_sm(jsonb)'::regprocedure), chr(13), '');
  -- leaders by amount, not by the letters of the amount
  o := d; d := replace(d, $a$jsonb_agg(x order by x->>'amt' desc)$a$, $a$jsonb_agg(x order by (x->>'amt')::numeric desc nulls last)$a$); if d=o then raise exception 'leaders'; end if;
  -- signed in our own customer page counts as accepted
  o := d; d := replace(d, $a$(select count(*) from _hs_o o join sm_opp_extra e on e.quote_number=o.q where o.st in (1,3) and (e.info->>'signedAt' is not null or e.info->>'accepted' is not null))$a$,
    $a$(select count(*) from _hs_o o left join sm_opp_extra e on e.quote_number=o.q left join crm_opportunities c on c.quote_number=o.q where o.st in (1,3) and coalesce(e.info->>'signedAt',e.info->>'accepted',c.signed_at::text) is not null)$a$); if d=o then raise exception 'accepted n'; end if;
  o := d; d := replace(d, $a$'at',coalesce(e.info->>'signedAt',e.info->>'accepted'))),'[]') into r
      from _hs_o o join sm_opp_extra e on e.quote_number=o.q where o.st in (1,3) and (e.info->>'signedAt' is not null or e.info->>'accepted' is not null);$a$,
    $a$'at',coalesce(e.info->>'signedAt',e.info->>'accepted',c.signed_at::text))),'[]') into r
      from _hs_o o left join sm_opp_extra e on e.quote_number=o.q left join crm_opportunities c on c.quote_number=o.q where o.st in (1,3) and coalesce(e.info->>'signedAt',e.info->>'accepted',c.signed_at::text) is not null;$a$); if d=o then raise exception 'accepted list'; end if;
  -- an open follow-up in the CRM keeps a job from being stale (count and list)
  o := d; d := replace(d, $a$coalesce((f->>'done')::int,0)=0 and (f->>'due')::timestamptz>now())$a$,
    $a$coalesce((f->>'done')::int,0)=0 and (f->>'due')::timestamptz>now())
          and not exists(select 1 from crm_activities a where a.opp_id=o.crm_id::uuid and a.kind='task' and not coalesce(a.done,false) and not coalesce(a.deleted,false) and coalesce(a.due_ts,(a.due_at+time '23:59') at time zone 'America/Los_Angeles')>now())$a$);
  if (length(d)-length(o)) < 500 then raise exception 'stale'; end if;
  -- item lists sent from our own customer page
  o := d; d := replace(d, $a$(select count(*) from crm_home_o where inv and (v_br is null or br = any(v_br)))$a$,
    $a$(select count(*) from (select q from _hs_o o where exists(select 1 from sm_opp_list l where l.quote_number=o.q and l.flags && array['inv'])
           union select c.quote_number from crm_opportunities c join _hs_o o on o.q=c.quote_number where (c.extra->'customer_inventory'->>'saved_at')::timestamptz > coalesce((c.extra->'customer_inventory'->>'applied_at')::timestamptz,'-infinity')) z)$a$); if d=o then raise exception 'inventory n'; end if;
  o := d; d := replace(d, $a$select coalesce(jsonb_agg(jsonb_build_object('q',l.quote_number,'id',c.id,'status',l.status,'cust',l.name,'svc',l.svc_type,'sd',l.service_date,'at',null) order by l.quote_number desc),'[]') into r
      from sm_opp_list l left join crm_opportunities c on c.quote_number=l.quote_number where l.flags && array['inv'] and (v_br is null or l.branch = any(v_br));$a$,
    $a$select coalesce(jsonb_agg(jsonb_build_object('q',o.q,'id',o.crm_id,'status',o.st,'cust',o.cust,'svc',o.svc,'sd',o.sd,'at',c.extra->'customer_inventory'->>'saved_at') order by c.extra->'customer_inventory'->>'saved_at' desc nulls last, o.q desc),'[]') into r
      from _hs_o o left join crm_opportunities c on c.quote_number=o.q
      where exists(select 1 from sm_opp_list l where l.quote_number=o.q and l.flags && array['inv'])
         or (c.extra->'customer_inventory'->>'saved_at')::timestamptz > coalesce((c.extra->'customer_inventory'->>'applied_at')::timestamptz,'-infinity');$a$); if d=o then raise exception 'inventory list'; end if;
  -- revenue bars before September 2026 open the jobs behind them
  o := d; d := replace(d, $a$      from _hs_j j join _hs_o o on o.q=j.q
      where j.fin and ((v_k='rev_month'$a$, $a$      from (select q,jn,d,amt,typ,fin from _hs_j where d >= date '2026-09-01'
            union all select a.quote_number, a.job_number, a.job_date, nullif(regexp_replace(a.row->>'invoiceAmount','[^0-9.-]','','g'),'')::numeric, null, true from sm_acct_jobs a where a.job_date < date '2026-09-01') j join _hs_o o on o.q=j.q
      where j.fin and coalesce(j.amt,0)<>0 and ((v_k='rev_month'$a$); if d=o then raise exception 'rev list'; end if;
  execute d;
end $do$;
delete from public.crm_home_sm_cache;
select public.crm_home_crm();

-- Customers list from the CRM's own jobs (it was a copy that stopped on Dec 19), merged profiles as one row, live balance,
-- salesperson and storage; job contacts, primary contact, contacts from Smart Moving, and the customer's full history.
alter table public.crm_contacts add column if not exists scope text not null default 'profile';
alter table public.crm_contacts add column if not exists sm_id text;
create unique index if not exists crm_contacts_sm_id on public.crm_contacts(sm_id) where sm_id is not null;

insert into public.crm_contacts(opp_id,name,phone,email,created_by,scope,sm_id)
select o.id, left(trim(x->>'name'),120), nullif(left(trim(coalesce(x->>'phoneNumber','')),30),''), nullif(lower(left(trim(coalesce(x->>'emailAddress','')),160)),''), 'Smart Moving', 'job', x->>'id'
from sm_opportunities s join crm_opportunities o on o.quote_number=s.quote_number
cross join lateral jsonb_array_elements(case when jsonb_typeof(s.data->'contacts')='array' then s.data->'contacts' else '[]'::jsonb end) x
where nullif(trim(coalesce(x->>'name','')),'') is not null and nullif(x->>'id','') is not null
on conflict do nothing;

drop materialized view if exists crm_private.mv_crm_cust;
create materialized view crm_private.mv_crm_cust as
with recursive j as materialized (
  select o.id, o.quote_number, o.status, o.customer_name, o.email, o.phone, o.source, o.sales_rep, o.service_type, o.service_date, o.created_at, o.sm_customer_id,
    coalesce(o.actual_total,o.est_total,0) tot, coalesce(o.payments_total,0) paid,
    case when length(right(regexp_replace(coalesce(o.phone,''),'\D','','g'),10))=10 then right(regexp_replace(o.phone,'\D','','g'),10)||'|'||lower(trim(coalesce(o.customer_name,''))) end pk
  from public.crm_opportunities o where o.status not in ('lead','bad_lead') and nullif(trim(o.customer_name),'') is not null and not (o.quote_number>=900000 and coalesce(o.customer_name,'') ~* '\mtest\M')),
-- a job without a Smart Moving customer number belongs to the customer with the same name and phone
pk as (select pk, min(sm_customer_id) sm from j where pk is not null group by pk),
k as (select j.*, coalesce('s'||j.sm_customer_id, 's'||pk.sm, 'p'||j.pk, 'o'||j.id) ky from j left join pk on pk.pk=j.pk),
-- profiles that were merged on the screen
e as (select a.ky x, b.ky y from public.crm_client_links l join k a on a.id=l.a join k b on b.id=l.b where a.ky<>b.ky
      union select b.ky, a.ky from public.crm_client_links l join k a on a.id=l.a join k b on b.id=l.b where a.ky<>b.ky),
r as (select x, y from e union select r.x, e.y from r join e on e.x=r.y),
c as (select x, least(x, min(y)) g from r group by x),
m as (select k.*, coalesce(c.g,k.ky) g from k left join c on c.x=k.ky),
cur as (select distinct on (g) g, id, quote_number, status, customer_name, email, phone, sales_rep, service_type from m
        order by g, (status in ('opportunity','booked')) desc, quote_number desc nulls last, created_at desc),
agg as (select m.g, min(m.sm_customer_id) sm, (array_agg(m.id::text order by m.created_at,m.id))[1] first_id, (array_agg(m.source order by m.created_at) filter (where m.source is not null))[1] src, min(m.created_at) created,
          sum(case when m.status in ('completed','closed') or (m.status='booked' and m.service_date<(now() at time zone 'America/Los_Angeles')::date) then m.tot else 0 end) - sum(m.paid) bal,
          bool_or(s.id is not null) stor, bool_or(s.status is distinct from 'Closed' and s.id is not null) act
        from m left join lateral (select s.id, s.status from public.crm_storage_accounts s where s.opp_id=m.id order by (s.status='Closed') limit 1) s on true group by m.g),
z as (
  select coalesce(a.sm,a.first_id) id, cur.customer_name name, cur.email, cur.phone, coalesce(l.source,a.src) source, coalesce(l.created_at,a.created) created_at,
    (a.stor or coalesce(l.has_storage,false)) has_storage, a.act active_storage, case when abs(a.bal)<=1 then 0 else a.bal end balance,
    cur.id::text opp_id, cur.quote_number quote, public.crm_ll_status(cur.status,null) st, coalesce(cur.service_type,'Moving') cur_type, trim(cur.sales_rep) rep
  from agg a join cur on cur.g=a.g left join public.sm_cust_list l on l.sm_id=a.sm
  union all
  select l.sm_id, l.name, l.email, l.phone, l.source, l.created_at, l.has_storage, false, l.balance, null, l.cur_quote, l.cur_status, l.cur_type, trim(l.cur_sales)
  from public.sm_cust_list l where not exists (select 1 from public.crm_opportunities o where o.sm_customer_id=l.sm_id)
    and not exists (select 1 from public.crm_opportunities o where o.quote_number=l.cur_quote) and coalesce(l.cur_status,'') not in ('NewLead','LeadInProgress','BadLead'))
select id, name, lower(coalesce(name,'')) lname, email, lower(coalesce(email,'')) lemail, phone, nullif(regexp_replace(coalesce(phone,''),'\D','','g'),'') phone_d,
  source, created_at, has_storage, active_storage, balance, opp_id, quote, st, cur_type, nullif(rep,'') rep from z;
create unique index mv_crm_cust_id on crm_private.mv_crm_cust(id);
create index mv_crm_cust_st on crm_private.mv_crm_cust(st);
create index mv_crm_cust_created on crm_private.mv_crm_cust(created_at);

-- the history of a customer: messages, notes, changes, claims, tickets and storage of every job. rec: null, 'opps', 'claims', a job id or a claim id
create or replace function public.crm_client_log(ids uuid[], rec text, before timestamptz, lim int) returns jsonb
language sql stable security definer set search_path to 'public' as $f$
with b as (select coalesce(before,'infinity'::timestamptz) t, least(greatest(coalesce(lim,80),1),200) n),
 cl as (select ids c where rec is distinct from 'claims'),
 rid as (select case when rec ~* '^[0-9a-f-]{36}$' then rec::uuid end id),
 o as (select o.id, o.phone, o.quote_number from crm_opportunities o, rid where o.id = any(ids) and (rid.id is null or o.id=rid.id)),
 ph as (select distinct right(crm_digits(phone),10) p from o where length(crm_digits(phone))>=10),
 u as (
  (select a.created_at at, a.kind k, null::text dir, left(a.body,400) t, a.created_by who, a.opp_id opp, null::int dur, null::uuid clm from crm_activities a, b
     where a.opp_id in (select id from o) and not coalesce(a.deleted,false) and a.kind<>'task' and a.created_at<b.t and rec is distinct from 'claims' order by a.created_at desc limit (select n from b))
  union all
  (select e.started_at, case when e.channel='sms' then 'text' else e.channel end, lower(e.direction), left(coalesce(e.message_text,e.subject,e.result),400), e.rep_name, null, e.duration_sec, null from comm_events e, b
     where right(crm_digits(e.client_phone),10) in (select p from ph) and e.started_at<b.t and rec is distinct from 'claims' order by e.started_at desc limit (select n from b))
  union all
  (select s.at, case when s.kind='edited' then 'status' else s.kind end, s.direction, left(coalesce(nullif(s.subject,'')||E'\n','')||coalesce(s.body_text,s.body,''),400), s.author, o.id, null, null from cust_sm_activity s join o on o.quote_number=s.quote_number, b
     where s.kind in ('email','note','created','edited') and s.at<b.t and rec is distinct from 'claims' order by s.at desc limit (select n from b))
  union all
  select x.at, 'claim', null, x.t, x.who, c.opp_id, null, c.id from crm_claims c, rid, b, lateral (values
      (c.created_at,'Created claim '||coalesce(c.claim_no,''),c.created_by),(c.acknowledged_at,'Claim '||coalesce(c.claim_no,'')||' acknowledged',c.acknowledged_by),
      ((c.closed_at+time '12:00') at time zone 'America/Los_Angeles','Claim '||coalesce(c.claim_no,'')||' closed',null)) x(at,t,who)
    where c.opp_id = any(ids) and x.at<b.t and (rid.id is null or c.id=rid.id or c.opp_id=rid.id) and rec is distinct from 'opps'
  union all
  select t.created_at, 'ticket', null, 'Created ticket '||coalesce(t.ticket_no,'')||coalesce(': '||t.name,''), t.created_by, t.opp_id, null, null from crm_tickets t, b where t.opp_id in (select id from o) and t.created_at<b.t and rec is distinct from 'claims'
  union all
  select (x.d+time '12:00') at time zone 'America/Los_Angeles', 'storage', null, x.t, null, s.opp_id, null, null from crm_storage_accounts s, b, lateral (values
      (s.date_in,'Storage account '||coalesce(s.acct_no,'')||' opened'),(s.date_out,'Storage account '||coalesce(s.acct_no,'')||' moved out')) x(d,t)
    where s.opp_id in (select id from o) and x.d is not null and (x.d+time '12:00') at time zone 'America/Los_Angeles'<b.t and rec is distinct from 'claims')
select coalesce(jsonb_agg(to_jsonb(z) order by z.at desc),'[]') from (select * from u where at is not null order by at desc limit (select n from b)) z $f$;
revoke all on function public.crm_client_log(uuid[],text,timestamptz,int) from public, anon, authenticated;

do $do$
declare d text; o text; i int; j int;
begin
  d := replace(pg_get_functiondef((select oid from pg_proc where proname='crm_client' and pronamespace='public'::regnamespace)), chr(13), '');
  o := d; d := replace(d, $a$  if action = 'contacts' then null;$a$, $a$  if action = 'contacts' then null;
  elsif action = 'activity' then
    return jsonb_build_object('rows', crm_client_log(ids, nullif(p->>'rec',''), nullif(p->>'before','')::timestamptz, 100));$a$); if d=o then raise exception 'c1'; end if;
  -- Smart Moving asks only for the name
  o := d; d := replace(d, $a$    if nullif(crm_digits(p->>'phone'),'') is null and nullif(trim(coalesce(p->>'email','')),'') is null then raise exception 'Add a phone number or an email'; end if;
$a$, ''); if d=o then raise exception 'c2'; end if;
  o := d; d := replace(d, $a$insert into crm_contacts(opp_id,name,relation,phone,email,note,on_move,created_by) values (v_opp,$a$, $a$insert into crm_contacts(opp_id,scope,name,relation,phone,email,note,on_move,created_by) values (v_opp,case when p->>'scope'='job' then 'job' else 'profile' end,$a$); if d=o then raise exception 'c3'; end if;
  o := d; d := replace(d, $a$coalesce((p->>'on_move')::boolean,false),me.name);
$a$, $a$coalesce((p->>'on_move')::boolean,false),me.name) returning * into c;
$a$); if d=o then raise exception 'c4'; end if;
  -- the primary contact: their phone and email go on the customer's jobs, the person who was primary stays as a normal contact
  o := d; d := replace(d, $a$  elsif action = 'contact_del' then$a$, $a$    if coalesce((p->>'primary')::boolean,false) then
      if c.phone is null and c.email is null then raise exception 'The primary contact needs a phone number or an email'; end if;
      update crm_contacts set name=left(coalesce(nullif(trim(r.extra->>'primary_name'),''),r.customer_name,'Customer'),120), phone=r.phone, email=r.email, relation=null, note=null, scope='profile', on_move=false, updated_at=now() where id=c.id;
      update crm_opportunities x set extra=coalesce(x.extra,'{}'::jsonb)||jsonb_build_object('primary_name',c.name) where x.id=any(ids);
      update crm_opportunities x set phone=coalesce(c.phone,x.phone), email=coalesce(c.email,x.email), updated_at=now() where x.id=any(ids);
      insert into crm_activities(opp_id,kind,body,created_by) values (v_opp,'status','Primary contact changed to '||c.name,me.name);
    end if;
  elsif action = 'contact_del' then$a$); if d=o then raise exception 'c5'; end if;
  o := d; d := replace(d, $a$'name', r.customer_name,$a$, $a$'v2', true, 'primary', nullif(trim(r.extra->>'primary_name'),''), 'name', r.customer_name,$a$); if d=o then raise exception 'c6'; end if;
  -- finished jobs whose final amount was not copied to the job
  o := d; d := replace(d, $a$'act',o.actual_total,$a$, $a$'act',coalesce(o.actual_total,(select nullif(a.final->>'final_total','')::numeric from crm_job_acct a where a.opp_id=o.id),case when o.status in ('completed','closed') then (select sum(nullif(regexp_replace(a.row->>'invoiceAmount','[^0-9.-]','','g'),'')::numeric) from sm_acct_jobs a where a.quote_number=o.quote_number) end),$a$); if d=o then raise exception 'c7'; end if;
  i := position($a$   'activity', (select$a$ in d); j := position($a$limit 80) z));$a$ in d); if i=0 or j<i then raise exception 'c8'; end if;
  d := left(d,i-1)||$a$   'activity', crm_client_log(ids, null, null, 80));$a$||substr(d,j+length($a$limit 80) z));$a$));
  execute d;
end $do$;

-- Inbox like Smart Moving: customer emails count too, each message has its own Mark Read / Mark UnRead, opening a job does not
-- mark anything read, the coordinator sees the messages of their jobs, and the list can be asked for one salesperson.
create table if not exists public.crm_msg_read (msg_id text primary key, read boolean not null, by_name text, at timestamptz not null default now());
alter table public.crm_msg_read enable row level security;
revoke all on public.crm_msg_read from anon, authenticated;

create index if not exists cust_sm_activity_msg_at on public.cust_sm_activity(at) where kind in ('text','email');

-- every message of the last 30 days with its customer. A message is unread until somebody marks it read or answers the customer;
-- a mark on the message itself wins, until the customer is answered after it.
create or replace function crm_private.inbox_ev() returns table(k text, inb boolean, at timestamptz, rid text, sid text, s text, opp uuid, q int, unread boolean)
language sql stable security definer set search_path to 'public' as $f$
with e(k,inb,at,rid,s,opp,q) as materialized (
  select right(crm_digits(client_phone),10), direction='Inbound', started_at, id::text, 'rc', null::uuid, null::int from comm_events
   where started_at>now()-interval '30 days' and length(crm_digits(client_phone))>=10
     and ((direction='Inbound' and channel in ('sms','voicemail')) or (direction='Outbound' and channel='sms') or (direction='Outbound' and channel='call' and coalesce(duration_sec,0)>=30))
  union all
  select case when length(crm_digits(o.phone))>=10 then right(crm_digits(o.phone),10) else o.id::text end, a.direction='inbound', a.at, a.id::text, case a.kind when 'email' then 'se' else 'sm' end, o.id, a.quote_number
   from cust_sm_activity a join crm_opportunities o on o.quote_number=a.quote_number
   where a.kind in ('text','email') and a.at>now()-interval '30 days' and a.direction in ('inbound','outbound')
  union all
  select case when length(crm_digits(o.phone))>=10 then right(crm_digits(o.phone),10) else o.id::text end, true, m.at, m.id::text, 'im', o.id, o.quote_number
   from info_mail m join info_mail_link l on l.mail_id=m.id join crm_opportunities o on o.id=l.opp_id
   where m.folder='INBOX' and m.at>now()-interval '30 days'
     and not exists (select 1 from cust_sm_activity a where a.quote_number=o.quote_number and a.kind='email' and a.direction='inbound' and a.at between m.at-interval '15 minutes' and m.at+interval '15 minutes')
  union all
  select case when length(crm_digits(o.phone))>=10 then right(crm_digits(o.phone),10) else o.id::text end, false, a.created_at, a.id::text, 'ca', o.id, o.quote_number
   from crm_activities a join crm_opportunities o on o.id=a.opp_id where a.kind in ('text','email') and a.created_at>now()-interval '30 days' and not coalesce(a.deleted,false) and a.auto_rule is null),
 -- sid: the same id the job's Sales tab uses for the line. A text that came through both RingCentral and Smart Moving counts once.
 w as (select e.*, case e.s when 'rc' then 'rc:'||(to_jsonb(e.at)#>>'{}') when 'im' then 'info:'||e.rid else e.rid end sid, max(e.at) filter (where not e.inb) over (partition by e.k) last_out from e
   where not (e.s='rc' and e.inb and exists (select 1 from e d where d.k=e.k and d.s='sm' and d.inb and d.at between e.at-interval '3 minutes' and e.at+interval '3 minutes')))
select w.k, w.inb, w.at, w.rid, w.sid, w.s, w.opp, w.q,
  w.inb and case when r.read or r.at > coalesce(w.last_out,'-infinity') then not r.read
    else coalesce(w.last_out,'-infinity')<w.at and coalesce(i.read_at,'-infinity')<w.at end
from w left join crm_msg_read r on r.msg_id=w.sid left join crm_inbox_read i on i.phone=w.k $f$;
revoke all on function crm_private.inbox_ev() from public, anon, authenticated;

create or replace function public.crm_inbox_fast(action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me public.crm_users; adm boolean := true; res jsonb;
  v_rep text := nullif(trim(coalesce(p->>'rep','')),''); v_opp uuid := nullif(p->>'opp','')::uuid; v_key text := coalesce(nullif(p->>'key',''), right(crm_digits(p->>'phone'),10)); v_ph text;
begin
  if claims is not null then
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list.'; end if;
    adm := me.role='admin';
  end if;
  if action='read' then
    if coalesce(v_key,'')='' then raise exception 'Which customer?'; end if;
    insert into crm_inbox_read(phone,read_at,read_by) values (v_key, now(), me.name) on conflict (phone) do update set read_at=now(), read_by=excluded.read_by;
    delete from crm_msg_read r using crm_private.inbox_ev() i where i.k=v_key and i.sid=r.msg_id and not r.read;
  elsif action in ('read_one','unread_one') then
    if nullif(p->>'id','') is null then raise exception 'Which message?'; end if;
    insert into crm_msg_read(msg_id,read,by_name,at) values (p->>'id', action='read_one', me.name, now()) on conflict (msg_id) do update set read=excluded.read, by_name=excluded.by_name, at=now();
  elsif action not in ('list','count','read_all','state') then raise exception 'Unknown action';
  end if;

  if action='state' or v_opp is not null then select case when length(crm_digits(o.phone))>=10 then right(crm_digits(o.phone),10) else o.id::text end into v_ph from crm_opportunities o where o.id=v_opp; end if;
  if action='read_all' then
    insert into crm_inbox_read(phone,read_at,read_by) select distinct k, now(), me.name from crm_private.inbox_ev() where unread on conflict (phone) do update set read_at=now(), read_by=excluded.read_by;
    delete from crm_msg_read where not read;
  end if;
  if action='state' or (v_opp is not null and action in ('read_one','unread_one')) then
    return jsonb_build_object('unread_ids', (select coalesce(jsonb_agg(sid),'[]') from crm_private.inbox_ev() where k=v_ph and unread), 'in_ids', (select coalesce(jsonb_agg(sid),'[]') from crm_private.inbox_ev() where k=v_ph and inb));
  end if;

  with _ib as materialized (select * from crm_private.inbox_ev()),
  agg as (select k, count(*) filter (where inb) n, count(*) filter (where inb and unread) un, max(at) filter (where not inb) last_out from _ib group by k having bool_or(inb)),
  lst as (select distinct on (k) k, rid, s, at, q, opp from _ib where inb order by k, at desc),
  t as (select l.*, g.n, g.un, g.last_out>=l.at answered, o.id opp_id, o.quote_number, o.customer_name, o.sales_rep, o.status, coalesce(nullif(o.extra->>'coordinator',''),o.extra->>'move_coordinator') coord
        from lst l join agg g using (k)
        left join lateral (select o.* from crm_opportunities o where (l.k ~ '^\d{10}$' and right(crm_digits(o.phone),10)=l.k) or (l.k !~ '^\d{10}$' and o.id::text=l.k) order by o.created_at desc limit 1) o on true),
  v as (select * from t where (adm or sales_rep is null or lower(trim(sales_rep))=lower(trim(me.name)) or lower(trim(coord))=lower(trim(me.name))
            or (position(' ' in trim(sales_rep))=0 or position(' ' in trim(coalesce(me.name,'')))=0 or sales_rep like '%&%') and lower(sales_rep) like '%'||lower(split_part(me.name,' ',1))||'%')
          and (v_rep is null or lower(trim(sales_rep))=lower(v_rep) or lower(trim(coord))=lower(v_rep)))
  select jsonb_build_object('v2',true,'unread',(select coalesce(sum(un),0) from v),
    'rows', case when action='count' then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('phone',case when v.k ~ '^\d{10}$' then v.k else '' end,'key',v.k,
        'channel',case when v.s='rc' then c.channel when v.s='sm' then 'sms' else 'email' end,'at',v.at,'subject',coalesce(a.subject,m.subject),
        'text',left(coalesce(c.message_text,a.body_text,a.body,m.body,''),400),'n',v.n,'un',v.un,'name',coalesce(v.customer_name,c.client_name_rc,m.from_name),
        'line',case when v.s='rc' then 'RingCentral' when v.s='im' then 'info@' else 'Smart Moving' end,'secs',c.duration_sec,
        'opp_id',v.opp_id,'quote',v.quote_number,'rep',v.sales_rep,'status',v.status,'answered',coalesce(v.answered,false),'unread',v.un>0) order by v.un>0 desc, v.at desc)
      from v left join comm_events c on v.s='rc' and c.id=v.rid left join cust_sm_activity a on v.s in ('sm','se') and a.id=v.rid left join info_mail m on v.s='im' and m.id=v.rid),'[]'::jsonb) end) into res;
  return res;
end $f$;

-- Search: jobs and leads saved since the last list refresh are found at once, the people talked to most recently come first,
-- and a job number brings that job.
do $do$
declare d text; i int; j int; e text := $a$  raise exception 'Unknown action';
end $a$;
begin
  d := replace(pg_get_functiondef('public.crm_leads(text,jsonb)'::regprocedure), chr(13), '');
  i := position($a$    return jsonb_build_object(
      'customers', (select$a$ in d); j := position(e in d);
  if i=0 or j<i then raise exception 'search anchor'; end if;
  d := left(d,i-1)||$a$    return (with fresh as (select o.* from crm_opportunities o where o.updated_at > (select refreshed_at - interval '1 minute' from crm_private.leads_mv where id=1)
          or o.created_at > (select refreshed_at - interval '1 minute' from crm_private.leads_mv where id=1)),
      a as (select m.id, m.quote, m.ost, m.name, m.lname, m.email, m.lemail, m.phone, m.phone_d, m.typ, m.service_date, m.o_city, m.o_zip, m.d_city, m.d_zip, greatest(coalesce(m.last_comm,'-infinity'),m.crm_created) lc
            from crm_private.mv_crm_leads2 m where not exists (select 1 from fresh f where f.id=m.id)
          union all select f.id, f.quote_number, f.status, f.customer_name, lower(coalesce(f.customer_name,'')), f.email, lower(coalesce(f.email,'')), f.phone, nullif(regexp_replace(coalesce(f.phone,''),'\D','','g'),''),
            coalesce(f.service_type,'Moving'), f.service_date, f.origin_city, f.origin_zip, f.dest_city, f.dest_zip, greatest(f.created_at,f.updated_at) from fresh f),
      num as (select a.* from a where q ~ '^#?\d{3,6}(-\d+)?$' and a.quote::text = regexp_replace(ltrim(q,'#'),'-\d+$','')),
      hit as (select a.*, exists(select 1 from num where num.id=a.id) ex from a where (exists(select 1 from num) and a.id in (select id from num))
          or (not exists(select 1 from num) and (a.lname like ql or a.lemail like ql or (qd is not null and length(qd)>=4 and a.phone_d like '%'||qd||'%')))),
      cu as (select c.id, c.name, c.email, c.phone, c.opp_id, c.lemail, c.phone_d, (select max(h.lc) from a h where (c.phone_d is not null and h.phone_d=c.phone_d) or (c.lemail<>'' and h.lemail=c.lemail)) lc
          from (select * from crm_private.mv_crm_cust c where (exists(select 1 from num) and c.opp_id in (select id::text from num))
             or (not exists(select 1 from num) and (c.lname like ql or c.lemail like ql or (qd is not null and c.phone_d like '%'||qd||'%'))) order by c.created_at desc nulls last limit 60) c)
      select jsonb_build_object(
       'customers', (select coalesce(jsonb_agg(to_jsonb(t)-'lc'-'lemail'-'phone_d' order by t.lc desc nulls last),'[]') from (select cu.*, (select count(*) from a x where x.ost in ('lead','opportunity','booked')
             and ((cu.lemail<>'' and x.lemail=cu.lemail) or (cu.phone_d is not null and x.phone_d=cu.phone_d))) active from cu order by lc desc nulls last limit 10) t),
       'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'quote',t.quote,'status',t.ost,'name',t.name,'email',t.email,'phone',t.phone,'typ',t.typ,'service_date',t.service_date) order by t.lc desc),'[]')
           from (select * from hit where hit.ost<>'lead' or hit.ex order by lc desc limit 10) t),
       'leads', (select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'quote',t.quote,'name',t.name,'email',t.email,'phone',t.phone,'o_city',t.o_city,'o_zip',t.o_zip,'d_city',t.d_city,'d_zip',t.d_zip) order by t.lc desc),'[]')
           from (select * from hit where hit.ost='lead' and not hit.ex order by lc desc limit 10) t)));
  end if;
$a$||substr(d,j);
  execute d;
end $do$;

-- My Leads: the unread text and email marks and the Messages list use the same rule as the inbox
do $do$
declare d text; o text;
begin
  d := replace(pg_get_functiondef('public.crm_leads(text,jsonb)'::regprocedure), chr(13), '');
  o := d; d := replace(d, $a$with f as (select * from crm_private.v_crm_leads where not is_test and (case $1$a$,
    $a$with ib as materialized (select z.o, bool_or(z.s in ('rc','sm')) t, bool_or(z.s in ('se','im')) e from (select i.s, coalesce(i.opp,(select x.id from public.crm_opportunities x where right(public.crm_digits(x.phone),10)=i.k order by x.created_at desc limit 1)) o
          from crm_private.inbox_ev() i where i.unread) z group by 1),
       f as (select * from (select v.*, coalesce(ib.t,false) nut, coalesce(ib.e,false) nue from crm_private.v_crm_leads v left join ib on ib.o=v.id) lv where not is_test and (case $1$a$); if d=o then raise exception 'leads unread 1'; end if;
  o := d; d := replace(d, $a$'unread'=any(flags) or ut or ue$a$, $a$nut or nue$a$); if d=o then raise exception 'leads unread 2'; end if;
  o := d; d := replace(d, $a$'ut',ut,'ue',ue$a$, $a$'ut',nut,'ue',nue$a$); if d=o then raise exception 'leads unread 3'; end if;
  execute d;
end $do$;

-- My Account: each person's own mobile number and which notifications the flag shows. Only the signed-in person's own row.
create table if not exists public.crm_user_prefs (email text primary key, mobile text, off text[] not null default '{}', updated_at timestamptz not null default now());
alter table public.crm_user_prefs enable row level security;
revoke all on public.crm_user_prefs from anon, authenticated;
create or replace function public.crm_my_account(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare me public.crm_users := public.crm_me(); k text := lower(me.email); m text; r public.crm_user_prefs;
begin
  if k is not null and (p ? 'mobile' or p ? 'off') then
    if p ? 'mobile' then
      m := regexp_replace(coalesce(p->>'mobile',''),'[^0-9]','','g');
      if length(m)=11 and left(m,1)='1' then m := substr(m,2); end if;
      if m <> '' and length(m) <> 10 then raise exception 'Type the full mobile number'; end if;
    end if;
    insert into crm_user_prefs(email) values (k) on conflict (email) do nothing;
    update crm_user_prefs set mobile = case when p ? 'mobile' then nullif(m,'') else mobile end,
      off = case when jsonb_typeof(p->'off')='array' then array(select distinct left(x,30) from jsonb_array_elements_text(p->'off') x limit 40) else off end, updated_at = now() where email=k;
  end if;
  select * into r from crm_user_prefs where email=k;
  return jsonb_build_object('name',me.name,'email',me.email,'role',me.role,'mobile',r.mobile,'off',to_jsonb(coalesce(r.off,'{}'::text[])),'v2',true,'sigmax',4000);
end $function$;
revoke all on function public.crm_my_account(jsonb) from public, anon;
grant execute on function public.crm_my_account(jsonb) to authenticated, service_role;

-- Tasks of a claim carry what the Edit panel needs
create or replace function public.crm_claim_tasks(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare me crm_users := crm_cs_me();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'title',coalesce(a.title,a.body),'due',a.due_at,'ts',a.due_ts,'type',a.task_type,'priority',a.priority,'who',a.assigned_to,'done',a.done,'started',a.started_at is not null,'notes',a.notes) order by a.done,a.due_at)
    from crm_activities a where a.claim_id=(p->>'claim_id')::uuid and a.kind='task' and not a.deleted),'[]'::jsonb);
end $function$;

-- "Apply Tasks" in an automation rule: the lines of a task template become office tasks on the job. Sends nothing.
-- Same dates and people as "Apply Task Template" on the Sales tab (tasktpl.js). A line whose task is still open on the job is not added twice.
create or replace function crm_private.crm_apply_task_template(p_opp uuid, p_tpl text) returns int language plpgsql security definer set search_path to 'public' as $function$
declare o crm_opportunities; t jsonb; k jsonb; n int := 0; d int; f text; a text; who text; due date; today date := (now() at time zone 'America/Los_Angeles')::date; note text;
begin
  select * into o from crm_opportunities where id=p_opp;
  if not found then return 0; end if;
  select x into t from crm_settings s, jsonb_array_elements(case when jsonb_typeof(s.value)='array' then s.value else '[]'::jsonb end) x
    where s.key='smx:workflow-automation/task-templates' and x->>'id'=p_tpl and not coalesce((x->>'crmDeleted')::boolean,false) limit 1;
  if t is null then return 0; end if;
  for k in select * from jsonb_array_elements(coalesce(t->'tasks','[]'::jsonb)) loop
    if nullif(trim(coalesce(k->>'title','')),'') is null then continue; end if;
    f := coalesce(k->>'from',''); a := coalesce(nullif(k->>'assign',''),'sales_rep');
    d := case when f<>'on' and k->>'days' ~ '^\d{1,4}$' then (k->>'days')::int else 0 end;
    if f='on' then f := 'before'; end if;
    who := case a when 'sales_rep' then o.sales_rep when 'move_coordinator' then coalesce(nullif(o.extra->>'coordinator',''),nullif(o.extra->>'move_coordinator',''),o.sales_rep)
      when 'cs_rep' then coalesce(nullif(o.extra->>'cs_rep',''),o.sales_rep) when 'estimator' then coalesce(nullif(o.extra->>'estimator',''),o.sales_rep) else a end;
    due := greatest(today, case when f='' then today+d when o.service_date is null then today when f='before' then o.service_date-d else o.service_date+d end);
    note := nullif(concat_ws(' ', nullif(trim(coalesce(k->>'notes','')),''),
      case when f<>'' and o.service_date is not null then '('||d||' day'||case when d=1 then '' else 's' end||' '||f||' the move on '||to_char(o.service_date,'MM/DD/YYYY')||')' end),'');
    if exists (select 1 from crm_activities x where x.opp_id=p_opp and x.kind='task' and not x.done and not coalesce(x.deleted,false) and lower(trim(coalesce(x.title,x.body)))=lower(trim(k->>'title'))) then continue; end if;
    insert into crm_activities(opp_id,kind,body,title,due_at,task_type,assigned_to,notes,created_by,priority,is_task)
      values (p_opp,'task',trim(k->>'title'),trim(k->>'title'),due,coalesce(nullif(k->>'type',''),'todo'),nullif(who,''),note,'Automation',nullif(nullif(k->>'priority',''),'Not Set'),true);
    n := n+1;
  end loop;
  if n>0 then update crm_opportunities set follow_up_at=(select min(due_at) from crm_activities where opp_id=p_opp and kind='task' and not done and not deleted) where id=p_opp; end if;
  return n;
exception when others then raise warning 'crm_apply_task_template: %', sqlerrm; return 0; -- a template never stops a booking
end $function$;
revoke all on function crm_private.crm_apply_task_template(uuid,text) from public, anon, authenticated;
do $patch$
declare d text; n text; procedure_missing constant text := 'text to change not found in ';
begin
  d := replace(pg_get_functiondef('public.crm_auto_fire'::regproc),chr(13),'');
  n := replace(d, $a$      elsif a->>'type'='assign' then$a$, $b$      elsif a->>'type'='tasks' and coalesce(a->>'template','')<>'' then
        n := crm_private.crm_apply_task_template(p_opp, a->>'template');
        if n>0 then insert into crm_automation_log(opp_id,rule,event,action,note) values (p_opp,r->>'name',p_event,'tasks added',n::text); end if;
      elsif a->>'type'='assign' then$b$);
  if n=d then raise exception '%crm_auto_fire',procedure_missing; end if;
  execute n;
end $patch$;

-- Customer page: cards saved with Stripe on any of the customer's jobs (type, last four, expiry). Email signature up to 4000 characters.
do $do$
declare d text; o text;
begin
  d := replace(pg_get_functiondef((select oid from pg_proc where proname='crm_client' and pronamespace='public'::regnamespace)), chr(13), '');
  o := d; d := replace(d, $a$'v2', true, 'primary',$a$, $a$'v2', true, 'cards', (select coalesce(jsonb_agg(jsonb_build_object('brand',k.brand,'last4',k.last4,'m',k.exp_month,'y',k.exp_year,'at',k.created_at,'q',(select x.quote_number from crm_opportunities x where x.id=k.opp_id)) order by k.created_at desc),'[]'::jsonb) from crm_pay_cards k where k.opp_id=any(ids) and k.removed_at is null), 'primary',$a$); if d=o then raise exception 'e_cards'; end if;
  execute d;
  d := replace(pg_get_functiondef((select oid from pg_proc where proname='crm_my_signature' and pronamespace='public'::regnamespace)), chr(13), '');
  o := d; d := replace(d, $a$'email_sig',''),2000)$a$, $a$'email_sig',''),4000)$a$); if d=o then raise exception 'e_sig'; end if;
  execute d;
end $do$;

notify pgrst, 'reload schema';
