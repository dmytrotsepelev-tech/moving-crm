-- Claims and tickets like SmartMoving (Dec 27, 2026).
-- Safe to run twice. Nothing here emails, texts or charges anybody: the emails go out only when a person presses Send in the CRM.
-- The old screens keep working with this, and the new screens fall back when this is not in yet.

-- ---------------------------------------------------------------- columns
alter table public.crm_claims add column if not exists agency text;
alter table public.crm_claims add column if not exists contact_name text;
alter table public.crm_claims add column if not exists contact_phone text;
alter table public.crm_claims add column if not exists contact_email text;
-- separate notes with author and time: [{id,text,by,at}]. The old "notes" text stays and is shown as the first note.
alter table public.crm_claims add column if not exists note_list jsonb not null default '[]'::jsonb;

-- the lifecycle only follows the dates now, so every old claim with the status Closed needs its closed date
update public.crm_claims set closed_at = (coalesce(updated_at,created_at) at time zone 'America/Los_Angeles')::date
 where status='Closed' and closed_at is null;

-- ---------------------------------------------------------------- helpers
create or replace function public.crm_claim_today() returns date language sql stable set search_path to 'public'
as $$ select (now() at time zone 'America/Los_Angeles')::date $$;

-- the entry marked Default in one of the Settings > Claims lists (statuses, complaint-types, commodities, settlement-types)
create or replace function public.crm_claim_default(p_list text) returns text language sql stable security definer set search_path to 'public'
as $$
  with l as (
    select 1 src, value v from crm_settings where key='smx:claims/'||p_list and jsonb_typeof(value)='array'
    union all
    select 2, data->'data'->('/settings/claims/'||p_list) from sm_reference where kind='sms' and key='page:claims/'||p_list and jsonb_typeof(data->'data'->('/settings/claims/'||p_list))='array'
  ), e as (
    select src, trim(x->>'name') n, coalesce(x->>'isDefault','')='true' d, x->>'sortOrder' s
      from l, jsonb_array_elements(l.v) x
     where nullif(trim(x->>'name'),'') is not null and nullif(x->>'deletedAtUtc','') is null and coalesce(x->>'crmDeleted','')<>'true' and coalesce(x->>'isActive','')<>'false'
  )
  select coalesce((select n from e where d order by src limit 1),
    case p_list when 'statuses' then 'Not Started' when 'complaint-types' then 'Customer Complaint' when 'commodities' then 'HHG' else 'Insurance' end) $$;

-- Settings > Claims > General Settings, or SmartMoving's copy until that page is saved here
create or replace function public.crm_claim_general() returns jsonb language sql stable security definer set search_path to 'public'
as $$
  select coalesce((select data->'data'->'/settings/claims/general-settings' from sm_reference where kind='sms' and key='page:claims/general-settings'),'{}'::jsonb)
      || coalesce((select value from crm_settings where key='smx:claims/general-settings' and jsonb_typeof(value)='object'),'{}'::jsonb) $$;

-- the claims numbers count from January 1 of this year, or from the Claims Start Date when that is later
create or replace function public.crm_claim_from() returns date language plpgsql stable security definer set search_path to 'public'
as $$
declare s text := regexp_replace(left(coalesce(crm_claim_general()->>'claimsMetricsStartDate',''),10),'\D','','g'); d date;
begin
  begin if length(s)=8 then d := to_date(s,'YYYYMMDD'); end if; exception when others then d := null; end;
  return greatest(date_trunc('year',crm_claim_today())::date, d);
end $$;

-- who a new claim goes to: Default Claim Assignee, else the job's salesperson, else whoever takes the service tickets
create or replace function public.crm_claim_person(p_rep text) returns text language plpgsql stable security definer set search_path to 'public'
as $$
declare v_id text := nullif(crm_claim_general()->>'defaultClaimAssigneeId',''); n text; r text;
begin
  if v_id is not null then
    n := case when v_id like 'crm:%' then substr(v_id,5)
              else (select x->>'name' from sm_reference s, jsonb_array_elements(case when jsonb_typeof(s.data->'data'->'/select-lists/office-users')='array' then s.data->'data'->'/select-lists/office-users' else '[]'::jsonb end) x
                     where s.kind='sms' and s.key='page:claims/general-settings' and x->>'id'=v_id limit 1) end;
    select u.name into r from crm_users u where u.active and lower(trim(u.name))=lower(trim(n)) limit 1;
  end if;
  if r is null then select u.name into r from crm_users u where u.active and lower(trim(u.name))=lower(trim(p_rep)) limit 1; end if;
  return coalesce(r, crm_cs_assignee());
end $$;

-- the valuation the customer booked with, in the words the claim page uses
create or replace function public.crm_claim_valuation(o public.crm_opportunities) returns jsonb language plpgsql stable set search_path to 'public'
as $$
declare v text := coalesce(nullif(o.extra->'valuation_choice'->>'name',''), nullif(o.estimate->'calc'->>'valuation',''), nullif(o.estimate->>'valuation',''), nullif(o.extra->>'valuation',''), ''); d text;
begin
  d := coalesce(o.extra->'valuation_choice'->>'ded', o.extra->'valuation_choice'->>'deductible', substring(v from '\$ ?([0-9][0-9,]*) deductible'));
  d := nullif(regexp_replace(coalesce(d,''),'[^0-9.]','','g'),'');
  return jsonb_build_object('valuation', case when v ~* 'full|replacement|declared' then 'Full Value Protection' else '$0.60 per lb' end,
                            'deductible', case when d ~ '^[0-9]+(\.[0-9]+)?$' then d::numeric end);
end $$;

-- next free claim number of a job
create or replace function public.crm_claim_next_no(p_job text) returns text language plpgsql volatile security definer set search_path to 'public'
as $$
declare b text := 'C'||coalesce(p_job,to_char(now() at time zone 'America/Los_Angeles','YYMMDDHH24MI'))||'-0'; n int;
begin
  perform pg_advisory_xact_lock(hashtext('crm_claim_no'), hashtext(b));
  select count(*)+1 into n from crm_claims where job_no is not distinct from p_job and p_job is not null;
  n := greatest(coalesce(n,1),1);
  while exists(select 1 from crm_claims where claim_no=b||n) loop n := n+1; end loop;
  return b||n;
end $$;

-- a text to a number, or nothing when it is not one
create or replace function public.crm_claim_num(v text) returns numeric language sql immutable set search_path to 'public'
as $$ select case when regexp_replace(coalesce(v,''),'[$, ]','','g') ~ '^-?[0-9]+(\.[0-9]*)?$' then regexp_replace(v,'[$, ]','','g')::numeric end $$;

-- what was paid on a claim inside a period: the claim's own Paid amount, or its paid items when that box is empty
create or replace function public.crm_claim_paid(c public.crm_claims, p_from date) returns numeric language sql stable set search_path to 'public'
as $$
  select case when c.amount_paid is not null then case when p_from is null or coalesce(c.paid_at,c.closed_at,c.opened_at) >= p_from then c.amount_paid else 0 end
   else coalesce((select sum(crm_claim_num(i->>'settled')) from jsonb_array_elements(case when jsonb_typeof(c.item_list)='array' then c.item_list else '[]'::jsonb end) i
                   where i->>'paid'='true' and (p_from is null or coalesce(case when i->>'paid_at' ~ '^\d{4}-\d\d-\d\d$' then (i->>'paid_at')::date end,c.paid_at,c.closed_at,c.opened_at) >= p_from)),0) end $$;

create or replace function public.crm_claim_cycle(c public.crm_claims) returns text language sql immutable set search_path to 'public'
as $$ select case when c.closed_at is not null then 'Closed' when c.acknowledged_at is not null then 'Open' else 'New' end $$;

-- one line in the claim's history. The same person changing the same thing again within 10 minutes keeps one line.
create or replace function public.crm_claim_log(p_log jsonb, p_by text, p_what text) returns jsonb language sql stable set search_path to 'public'
as $$
  select case when p_what like 'Changed: %' and p_log->-1->>'what'=p_what and p_log->-1->>'by'=p_by and (p_log->-1->>'at')::timestamptz > now()-interval '10 minutes'
              then jsonb_set(p_log, array[(jsonb_array_length(p_log)-1)::text,'at'], to_jsonb(now()))
              else coalesce(p_log,'[]'::jsonb) || jsonb_build_array(jsonb_build_object('at',now(),'by',p_by,'what',p_what)) end $$;

revoke all on function public.crm_claim_today(), public.crm_claim_default(text), public.crm_claim_general(), public.crm_claim_from(), public.crm_claim_person(text),
  public.crm_claim_valuation(public.crm_opportunities), public.crm_claim_next_no(text), public.crm_claim_num(text), public.crm_claim_paid(public.crm_claims,date),
  public.crm_claim_cycle(public.crm_claims), public.crm_claim_log(jsonb,text,text) from public, anon, authenticated;

-- ---------------------------------------------------------------- claims, used by the office
CREATE OR REPLACE FUNCTION public.crm_claims_api(action text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me public.crm_users;
  v_id uuid := nullif(p->>'id','')::uuid; c public.crm_claims; v_job text; o public.crm_opportunities; d12 date; res jsonb;
  td date := crm_claim_today(); d0 date := crm_claim_from(); v_new boolean := false; v_what text; v_st text; v_i int; v_items jsonb; v_it jsonb; v_val jsonb;
  f_opp uuid := nullif(p->>'opp_id','')::uuid; f_job text := nullif(regexp_replace(coalesce(p->>'job_no',''),'\D','','g'),''); a public.crm_activities;
begin
  d12 := td - 365;
  if claims is null then me.name := coalesce(nullif(p->>'by',''),'Admin'); me.role := 'admin';
  else
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list. Ask the owner to add you.'; end if;
  end if;

  if action='list' then
    return jsonb_build_object(
      'kpi', case when f_opp is null and f_job is null then (select jsonb_build_object(
          -- SmartMoving's rules: this calendar year, from the Claims Start Date
          'from', d0,
          'open', (select count(*) from crm_claims where closed_at is null),
          'claims', (select count(*) from crm_claims where opened_at >= d0),
          'jobs', (select count(*) from crm_opportunities where status in ('completed','closed') and service_date >= d0 and service_date<=td),
          'paid', (select coalesce(sum(crm_claim_paid(x,d0)),0) from crm_claims x),
          'premium', coalesce(crm_claim_num(crm_claim_general()->>'annualInsurancePremiumAmount'),0),
          'valuation_sold', (with s as materialized (select quote_number q, sum(coalesce(nullif(actual_valuation_cost,0),estimated_valuation_cost,0)) v from sm_all_jobs_report where quote_number is not null group by 1)
              select coalesce(sum(greatest(coalesce(s.v,0),coalesce(e.v,0))),0) from crm_opportunities j left join s on s.q=j.quote_number
                left join lateral (select sum(crm_claim_num(x->>'amount')) v from jsonb_array_elements(case when jsonb_typeof(j.estimate->'calc'->'lines')='array' then j.estimate->'calc'->'lines' else '[]'::jsonb end) x
                                    where x->>'cat'='Valuation' or x->>'k'='val') e on true
               where j.status in ('booked','completed','closed') and j.service_date >= d0 and j.service_date < (d0 + interval '1 year')),
          -- our own numbers, under More numbers
          'claims_12m', (select count(*) from crm_claims where opened_at >= d12),
          'jobs_12m', (select count(*) from crm_opportunities where status in ('completed','closed') and service_date >= d12 and service_date<=td),
          'revenue_12m', (select coalesce(sum(coalesce(actual_total,est_total)),0) from crm_opportunities where status in ('completed','closed') and service_date >= d12 and service_date<=td),
          'paid_12m', (select coalesce(sum(amount_paid),0) from crm_claims where coalesce(paid_at,closed_at,opened_at) >= d12),
          'paid_all', (select coalesce(sum(amount_paid),0) from crm_claims),
          'valuation_open', (select coalesce(sum((i->>'weight')::numeric * 0.60 * coalesce(nullif(i->>'qty','')::numeric,1)),0) from crm_claims, jsonb_array_elements(item_list) i
                              where closed_at is null and coalesce(i->>'weight','') ~ '^[0-9.]+$'),
          'requested_open', (select coalesce(sum(coalesce(amount_requested,(select sum(crm_claim_num(i->>'amount')) from jsonb_array_elements(item_list) i))),0) from crm_claims where closed_at is null),
          'unacknowledged', (select count(*) from crm_claims where closed_at is null and acknowledged_at is null))) end,
      'users', (select jsonb_agg(distinct name) from crm_users where active),
      'rows', (select coalesce(jsonb_agg(x order by x.opened_at desc nulls last, x.claim_no desc),'[]') from (
         select c.id, c.claim_no, c.job_no, c.opp_id, c.ticket_id, c.customer_name, c.claim_type, c.complaint_type, c.status, c.assigned_to, c.agency,
           c.opened_at, c.closed_at, c.due_date, c.acknowledged_at, c.acknowledged_by, c.updated_at, c.approval->>'status' approval, c.amount_requested, c.amount_offered, c.amount_paid, c.paid_by,
           crm_claim_cycle(c) lifecycle,
           (coalesce(c.closed_at,td) - c.opened_at) days_open, jsonb_array_length(c.item_list) items,
           (select sum(crm_claim_num(i->>'amount')*coalesce(crm_claim_num(i->>'qty'),1)) from jsonb_array_elements(c.item_list) i) items_amount,
           (select sum(crm_claim_num(i->>'settled')) from jsonb_array_elements(c.item_list) i) items_settled,
           (select ticket_no from crm_tickets t where t.id=c.ticket_id) ticket_no,
           case when f_opp is not null or f_job is not null then c.files end files
         from crm_claims c
        where (f_opp is null and f_job is null) or c.opp_id=f_opp or split_part(c.job_no,'-',1)=f_job) x));

  elsif action='get' then
    select * into c from crm_claims where id=v_id; if not found then raise exception 'Claim not found'; end if;
    return to_jsonb(c) || jsonb_build_object(
      'lifecycle', crm_claim_cycle(c),
      'days_open', coalesce(c.closed_at,td) - c.opened_at, 'is_admin', me.role='admin',
      'ticket', (select jsonb_build_object('id',t.id,'ticket_no',t.ticket_no,'name',t.name,'description',t.description,'status',t.status) from crm_tickets t where t.id=c.ticket_id),
      'opp', (select jsonb_build_object('id',o.id,'quote_number',o.quote_number,'customer_name',o.customer_name,'phone',o.phone,'email',o.email,'service_date',o.service_date,'move_type',o.move_type,'total',coalesce(o.actual_total,o.est_total),
               'sales_rep',o.sales_rep,
               'crew', coalesce((select string_agg(distinct jm.mover,', ') from crm_job_movers jm where jm.job_no=o.quote_number::text), o.crew_names)) from crm_opportunities o where o.id=c.opp_id),
      'users', (select jsonb_agg(distinct name) from crm_users where active));

  elsif action='save' then
    v_st := nullif(p->>'status','');
    if v_id is null then
      v_new := true;
      v_job := f_job;
      if f_opp is not null then select * into o from crm_opportunities where id=f_opp; v_job := coalesce(o.quote_number::text,v_job);
      elsif v_job is not null then select * into o from crm_opportunities where quote_number::text=v_job limit 1; end if;
      if o.id is null and nullif(trim(p->>'customer_name'),'') is null then raise exception 'Pick the customer and the job first'; end if;
      v_val := crm_claim_valuation(o);
      insert into crm_claims(claim_no, ticket_id, opp_id, job_no, customer_name, created_by, opened_at, status, complaint_type, agency, assigned_to, valuation, deductible, contact_name, contact_phone, contact_email)
      values (coalesce(nullif(p->>'claim_no',''), crm_claim_next_no(v_job)),
              nullif(p->>'ticket_id','')::uuid, o.id, v_job, coalesce(nullif(p->>'customer_name',''),o.customer_name), me.name, td, crm_claim_default('statuses'),
              crm_claim_default('complaint-types'), 'Unregulated', crm_claim_person(o.sales_rep),
              case when o.id is not null then v_val->>'valuation' end, (v_val->>'deductible')::numeric, coalesce(o.customer_name,nullif(p->>'customer_name','')), o.phone, o.email)
      returning * into c;
      v_id := c.id;
      if v_st in ('New','Closed') then v_st := null; end if;
    else
      select * into c from crm_claims where id=v_id for update; if not found then raise exception 'Claim not found'; end if;
      if v_st='Closed' then
        -- "Closed" is a lifecycle, not a status. The old page sends it to close, and sends it again when it reopens.
        if c.status='Closed' and c.closed_at is not null and p ? 'closed_at' and nullif(p->>'closed_at','') is null then v_st := crm_claim_default('statuses');
        else
          if not (c.status='Closed' and p ? 'closed_at') then p := p || jsonb_build_object('closed_at', coalesce(nullif(p->>'closed_at',''), c.closed_at::text, td::text)); end if;
          v_st := null;
        end if;
      elsif v_st is null and c.status='Closed' and p ? 'closed_at' and nullif(p->>'closed_at','') is null then v_st := crm_claim_default('statuses');
      end if;
    end if;
    v_what := coalesce(nullif(p->>'log',''), case when v_new then 'Claim created' else 'Claim updated' end);
    update crm_claims set
      customer_name = coalesce(nullif(p->>'customer_name',''),customer_name),
      claim_type = coalesce(nullif(p->>'claim_type',''),claim_type), complaint_type = coalesce(nullif(p->>'complaint_type',''),complaint_type),
      status = coalesce(v_st,status),
      -- a blank person on a NEW claim means "nobody picked", so the default stays
      assigned_to = case when p ? 'assigned_to' and not (v_new and nullif(p->>'assigned_to','') is null) then nullif(p->>'assigned_to','') else assigned_to end,
      agency = case when p ? 'agency' then nullif(p->>'agency','') else agency end,
      contact_name = case when p ? 'contact_name' then nullif(trim(p->>'contact_name'),'') else contact_name end,
      contact_phone = case when p ? 'contact_phone' then nullif(trim(p->>'contact_phone'),'') else contact_phone end,
      contact_email = case when p ? 'contact_email' then nullif(trim(p->>'contact_email'),'') else contact_email end,
      valuation = case when p ? 'valuation' and not (v_new and nullif(p->>'valuation','') is null) then nullif(p->>'valuation','') else valuation end,
      deductible = case when p ? 'deductible' and not (v_new and nullif(p->>'deductible','') is null) then nullif(p->>'deductible','')::numeric else deductible end,
      items = case when p ? 'items' then nullif(p->>'items','') else items end,
      item_list = case when jsonb_typeof(p->'item_list')='array' then p->'item_list' else item_list end,
      amount_requested = case when p ? 'amount_requested' then nullif(p->>'amount_requested','')::numeric else amount_requested end,
      amount_offered = case when p ? 'amount_offered' then nullif(p->>'amount_offered','')::numeric else amount_offered end,
      amount_paid = case when p ? 'amount_paid' then nullif(p->>'amount_paid','')::numeric else amount_paid end,
      paid_by = case when p ? 'paid_by' then nullif(p->>'paid_by','') else paid_by end,
      settlement_type = case when p ? 'settlement_type' then nullif(p->>'settlement_type','') else settlement_type end,
      paid_at = case when p ? 'paid_at' then nullif(p->>'paid_at','')::date else paid_at end,
      opened_at = coalesce(nullif(p->>'opened_at','')::date, opened_at),
      due_date = case when p ? 'due_date' then nullif(p->>'due_date','')::date else due_date end,
      acknowledged_at = case when p ? 'acknowledged_at' then case when nullif(p->>'acknowledged_at','') is null then null
                             when (acknowledged_at at time zone 'America/Los_Angeles')::date = left(p->>'acknowledged_at',10)::date then acknowledged_at
                             else (left(p->>'acknowledged_at',10)||' 12:00')::timestamp at time zone 'America/Los_Angeles' end else acknowledged_at end,
      acknowledged_by = case when p ? 'acknowledged_at' then case when nullif(p->>'acknowledged_at','') is null then null else coalesce(acknowledged_by,me.name) end else acknowledged_by end,
      closed_at = case when p ? 'closed_at' then nullif(p->>'closed_at','')::date else closed_at end,
      notes = case when p ? 'notes' then nullif(p->>'notes','') else notes end,
      log = crm_claim_log(log, me.name, v_what),
      updated_at = now()
    where id=v_id returning * into c;
    if c.ticket_id is not null then
      update crm_tickets set last_activity_at=now() where id=c.ticket_id;
      if coalesce(p->>'quiet','')<>'true' then
        insert into crm_ticket_notes(ticket_id,kind,body,by_name) values (c.ticket_id,'system','Claim '||c.claim_no||': '||v_what,me.name);
      end if;
    end if;
    return jsonb_build_object('id',c.id,'claim_no',c.claim_no,'status',c.status,'lifecycle',crm_claim_cycle(c),'log',c.log->-1);

  elsif action='ack' then
    update crm_claims set acknowledged_at=coalesce(acknowledged_at,now()), acknowledged_by=coalesce(acknowledged_by,me.name), due_date=coalesce(due_date, td+30), updated_at=now(),
      log = case when acknowledged_at is null then crm_claim_log(log, me.name, 'Claim acknowledged') else log end
    where id=v_id returning * into c;
    if not found then raise exception 'Claim not found'; end if;
    if c.ticket_id is not null then insert into crm_ticket_notes(ticket_id,kind,body,by_name) values (c.ticket_id,'system','Claim '||c.claim_no||' acknowledged',me.name); end if;
    return jsonb_build_object('id',c.id);

  -- one item of the claim: add (no i), change (i, was, item) or delete (i, was, item null). "was" keeps two people from writing over each other.
  elsif action='item' then
    select * into c from crm_claims where id=v_id for update; if not found then raise exception 'Claim not found'; end if;
    v_items := case when jsonb_typeof(c.item_list)='array' then c.item_list else '[]'::jsonb end;
    v_it := case when jsonb_typeof(p->'item')='object' then p->'item' end;
    if nullif(p->>'i','') is null then
      if v_it is null or nullif(trim(v_it->>'item'),'') is null then raise exception 'Write the item first'; end if;
      v_items := v_items || jsonb_build_array(v_it); v_what := 'Item added: '||left(v_it->>'item',80);
    else
      v_i := (p->>'i')::int;
      if v_items->v_i is distinct from p->'was' then
        select n-1 into v_i from jsonb_array_elements(v_items) with ordinality q(e,n) where e=p->'was' limit 1;
        if v_i is null then raise exception 'Somebody else changed this item. Open the claim again and try once more.'; end if;
      end if;
      if v_it is null then v_what := 'Item deleted: '||left(coalesce(v_items->v_i->>'item',''),80); v_items := v_items - v_i;
      else
        if nullif(trim(v_it->>'item'),'') is null then raise exception 'Write the item first'; end if;
        v_items := jsonb_set(v_items, array[v_i::text], (v_items->v_i) || v_it); v_what := 'Item changed: '||left(v_it->>'item',80);
      end if;
    end if;
    update crm_claims set item_list=v_items, items=(select nullif(string_agg(e->>'item',', '),'') from jsonb_array_elements(v_items) e), log=crm_claim_log(log,me.name,v_what), updated_at=now() where id=c.id returning * into c;
    return jsonb_build_object('id',c.id,'item_list',c.item_list,'log',c.log->-1);

  elsif action='note_add' then
    if nullif(trim(p->>'text'),'') is null then raise exception 'Write a note first'; end if;
    update crm_claims set note_list = note_list || jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'text',left(trim(p->>'text'),6000),'by',me.name,'at',now())), updated_at=now()
     where id=v_id returning * into c;
    if not found then raise exception 'Claim not found'; end if;
    return jsonb_build_object('id',c.id,'note_list',c.note_list);

  -- the filled-in text is made in the browser, this only hands out the template
  elsif action='mail_tpl' then
    v_what := case p->>'kind' when 'ack' then 'Claim Acknowledgement' when 'close' then 'Claim Closure' when 'form' then 'Claim Form' end;
    if v_what is null then raise exception 'Unknown template'; end if;
    select jsonb_build_object('id',x->>'triggerId','name',v_what,
        'subject',coalesce((select nullif(value->(x->>'triggerId')->>'subject','') from crm_settings where key='tpl_edit'), x->>'subject'),
        'html',coalesce((select nullif(value->(x->>'triggerId')->>'body','') from crm_settings where key='tpl_edit'), x->>'emailBody'),
        'enabled',coalesce((select (value->>(x->>'triggerId'))::boolean from crm_settings where key='tpl_on' and value ? (x->>'triggerId')), true)) into res
      from sm_reference s, jsonb_array_elements(case when jsonb_typeof(s.data->'detail')='array' then s.data->'detail' else '[]'::jsonb end) x
     where s.kind='sms' and s.key='triggers' and trim(x->>'triggerName')=v_what limit 1;
    if v_id is not null then select * into c from crm_claims where id=v_id; end if;
    return coalesce(res, jsonb_build_object('name',v_what,'subject',null,'html',null,'enabled',true))
      || jsonb_build_object('assignee', (select jsonb_build_object('name',u.name,'email',u.email) from crm_users u where u.active and u.name=c.assigned_to limit 1));

  -- keeps the text of an email that a person sent from the claim, for the audit log
  elsif action='mailed' then
    update crm_claims set log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'what',left(coalesce(nullif(p->>'name',''),'Email'),60)||' emailed to '||left(coalesce(p->>'to',''),200),
        'mail',jsonb_build_object('kind',p->>'kind','to',left(p->>'to',200),'subject',left(p->>'subject',300),'body',left(p->>'body',8000)))), updated_at=now() where id=v_id returning * into c;
    if not found then raise exception 'Claim not found'; end if;
    if c.ticket_id is not null then insert into crm_ticket_notes(ticket_id,kind,body,by_name) values (c.ticket_id,'system','Claim '||c.claim_no||': '||left(coalesce(nullif(p->>'name',''),'Email'),60)||' emailed to the customer',me.name); end if;
    return jsonb_build_object('id',c.id);

  -- change a task of this claim
  elsif action='task_save' then
    select * into a from crm_activities where id=nullif(p->>'task_id','')::uuid and claim_id=v_id and kind='task' and not deleted for update;
    if not found then raise exception 'Task not found'; end if;
    if nullif(trim(p->>'title'),'') is null or nullif(p->>'due','') is null then raise exception 'A task needs a title and a due date'; end if;
    update crm_activities set title=left(trim(p->>'title'),300), body=case when body is null or body=title then left(trim(p->>'title'),300) else body end, notes=nullif(p->>'notes',''), due_at=(p->>'due')::date,
      due_ts=case when nullif(p->>'time','') is not null then ((p->>'due')||' '||(p->>'time'))::timestamp at time zone 'America/Los_Angeles' end,
      task_type=coalesce(nullif(p->>'type',''),task_type), priority=nullif(p->>'priority',''), assigned_to=coalesce(nullif(p->>'who',''),assigned_to),
      started_at=case when p->>'started'='true' then coalesce(started_at,now()) else null end where id=a.id;
    update crm_opportunities set follow_up_at=(select min(due_at) from crm_activities where opp_id=a.opp_id and kind='task' and not done and not deleted) where id=a.opp_id;
    return jsonb_build_object('id',a.id);

  elsif action='delete' then
    if me.role<>'admin' then raise exception 'Only an admin can delete a claim'; end if;
    select * into c from crm_claims where id=v_id for update; if not found then raise exception 'Claim not found'; end if;
    if crm_claim_paid(c,null)>0 then raise exception 'Money was paid on this claim, so it stays. Close it instead.'; end if;
    -- the whole claim is written to the audit first, so it can be brought back
    insert into crm_audit(at,who,role,action,opp_id,quote_number,detail) values (now(),me.name,me.role,'claim_deleted',c.opp_id,case when split_part(c.job_no,'-',1) ~ '^\d{1,9}$' then split_part(c.job_no,'-',1)::int end,'Claim '||c.claim_no||' deleted. '||to_jsonb(c)::text);
    if c.ticket_id is not null then insert into crm_ticket_notes(ticket_id,kind,body,by_name) values (c.ticket_id,'system','Claim '||c.claim_no||' deleted',me.name); end if;
    update crm_activities set claim_id=null where claim_id=c.id;
    update crm_claim_links set expires_at=least(expires_at,now()) where claim_id=c.id;
    update crm_notifications set claim_id=null where claim_id=c.id;
    delete from crm_claims where id=c.id;
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'Unknown action %', action;
end $function$;

-- ---------------------------------------------------------------- links for customers
CREATE OR REPLACE FUNCTION public.crm_claim_link_make(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me public.crm_users; o public.crm_opportunities; c public.crm_claims;
  v_tok text := replace(replace(rtrim(encode(extensions.gen_random_bytes(18),'base64'),'='),'+','-'),'/','_'); v_job text; v_kind text := coalesce(nullif(p->>'kind',''),'form');
begin
  if claims is null then me.name := 'Admin'; me.role := 'admin';
  else
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list. Ask the owner to add you.'; end if;
  end if;
  -- the job page used to ask for "claim", which made a form nobody could send
  if v_kind='claim' then v_kind := 'form'; end if;
  if v_kind not in ('form','release') then raise exception 'Unknown kind of link'; end if;
  if nullif(p->>'claim_id','') is not null then select * into c from crm_claims where id=(p->>'claim_id')::uuid; if not found then raise exception 'Claim not found'; end if; end if;
  v_job := coalesce(nullif(regexp_replace(coalesce(p->>'job_no',''),'\D','','g'),''), c.job_no);
  if nullif(p->>'opp_id','') is not null then select * into o from crm_opportunities where id=(p->>'opp_id')::uuid;
  elsif c.opp_id is not null then select * into o from crm_opportunities where id=c.opp_id;
  elsif v_job is not null then select * into o from crm_opportunities where quote_number::text=v_job limit 1; end if;
  if o.id is null and c.id is null then raise exception 'No job with that number'; end if;
  if v_kind='release' and c.id is null then raise exception 'Open the claim first'; end if;
  -- a form link always starts a new claim, so it never carries a claim id until the customer sends it
  insert into crm_claim_links(token,kind,opp_id,job_no,claim_id,ticket_id,customer_name,created_by,data)
  values (v_tok, v_kind, o.id, coalesce(o.quote_number::text,v_job), case when v_kind='release' then c.id end, case when v_kind='release' then c.ticket_id end, coalesce(c.customer_name,o.customer_name), me.name, coalesce(p->'data','{}'::jsonb));
  if c.id is not null then update crm_claims set log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'what',case when v_kind='release' then 'Settlement agreement link made' else 'Claim form link made' end)) where id=c.id; end if;
  return jsonb_build_object('token',v_tok,'phone',o.phone,'opp_id',o.id,'customer_name',coalesce(c.customer_name,o.customer_name),'first_name',split_part(coalesce(c.customer_name,o.customer_name,''),' ',1));
end $function$;

CREATE OR REPLACE FUNCTION public.crm_claim_upload_ok(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select split_part(p_name,'/',1)='claim-form' and exists(select 1 from crm_claim_links l where l.token=split_part(p_name,'/',2) and l.expires_at>now()
     and (l.kind='form' or l.kind in ('mover','portal'))) $function$;

CREATE OR REPLACE FUNCTION public.crm_claim_form_get(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l public.crm_claim_links; o public.crm_opportunities; c public.crm_claims; co jsonb;
begin
  select * into l from crm_claim_links where token=p->>'t';
  if not found or l.expires_at<now() then return jsonb_build_object('error','This link has expired. Please call us at (619) 731-0745 and we will send you a new one.'); end if;
  update crm_claim_links set opened_at=coalesce(opened_at,now()) where token=l.token;
  select * into o from crm_opportunities where id=l.opp_id;
  if l.claim_id is not null then select * into c from crm_claims where id=l.claim_id; end if;
  co := case when jsonb_typeof(l.data->'contact')='object' then l.data->'contact' else jsonb_build_object('name',coalesce(l.customer_name,o.customer_name),'phone',o.phone,'email',o.email) end;
  return jsonb_build_object('kind',l.kind,'job_no',l.job_no,'first_name',split_part(coalesce(l.customer_name,''),' ',1),'move_date',o.service_date,
    'done', l.used_at is not null)
   || case when l.kind='form' then jsonb_build_object('status_page', l.used_at is not null and c.id is not null,
        'customer_name',l.customer_name,
        'contact', case when l.used_at is null then jsonb_build_object('name',co->>'name','phone',co->>'phone','email',co->>'email') end,
        'commodity', crm_claim_default('commodities'),
        'commodities', (select coalesce(jsonb_agg(n),'[]') from (
            select trim(x->>'name') n from jsonb_array_elements(coalesce(
                (select value from crm_settings where key='smx:claims/commodities' and jsonb_typeof(value)='array' and jsonb_array_length(value)>0),
                (select data->'data'->'/settings/claims/commodities' from sm_reference where kind='sms' and key='page:claims/commodities' and jsonb_typeof(data->'data'->'/settings/claims/commodities')='array'),'[]')) with ordinality q(x,k)
             where nullif(trim(x->>'name'),'') is not null and nullif(x->>'deletedAtUtc','') is null and coalesce(x->>'crmDeleted','')<>'true' and coalesce(x->>'isActive','')<>'false' order by k) z)) else '{}'::jsonb end
   || jsonb_build_object('claim', case when l.kind='release' then jsonb_build_object('claim_no',c.claim_no,'customer_name',c.customer_name,'amount',coalesce(nullif(l.data->>'amount','')::numeric,c.amount_offered,c.amount_paid),
        'settlement_type',coalesce(l.data->>'settlement_type',c.settlement_type),'items',(select coalesce(jsonb_agg(jsonb_build_object('item',i->>'item','damage',i->>'damage','settlement',i->>'settlement')),'[]') from jsonb_array_elements(c.item_list) i),
        'terms',l.data->>'terms','signed_name',l.data->>'signed_name','signed_at',l.used_at) end);
end $function$;

CREATE OR REPLACE FUNCTION public.crm_claim_form_submit(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare l public.crm_claim_links; o public.crm_opportunities; t public.crm_tickets; c public.crm_claims; v_items jsonb; v_files jsonb; v_no text; v_n int; v_desc text; v_total numeric;
  v_com text := crm_claim_default('commodities'); v_who text; v_val jsonb; v_td date := crm_claim_today();
begin
  select * into l from crm_claim_links where token=p->>'t' for update;
  if not found or l.expires_at<now() or l.kind<>'form' then raise exception 'This link has expired. Please call us at (619) 731-0745.'; end if;
  if l.used_at is not null then raise exception 'We already have your claim. We will be in touch soon.'; end if;
  select * into o from crm_opportunities where id=l.opp_id;
  -- 'Household Goods' is what the page sent before it had the list from Settings
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('commodity',left(coalesce(nullif(nullif(trim(i->>'commodity'),''),'Household Goods'),v_com),60),'item',left(i->>'item',120),'qty',greatest(1,least(99,coalesce(crm_claim_num(i->>'qty')::int,1)))
      ,'damage',left(i->>'damage',500),'acquired',case when i->>'acquired' ~ '^\d{4}-\d\d(-\d\d)?$' then i->>'acquired' end))
      ||jsonb_build_object('amount',crm_claim_num(regexp_replace(coalesce(i->>'amount',''),'[^0-9.]','','g')),'weight',null,'crew','','settlement','','settled',null,'paid',false) order by k),'[]')
    into v_items from (select i,k from jsonb_array_elements(coalesce(p->'items','[]')) with ordinality q(i,k) order by k limit 40) x where coalesce(i->>'item','')<>'';
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('name',left(f->>'name',120),'path',f->>'path','size',(f->>'size')::bigint,'at',now(),'by','Customer','item',nullif(left(f->>'item',120),''))) order by k),'[]')
    into v_files from (select f,k from jsonb_array_elements(coalesce(p->'files','[]')) with ordinality q(f,k) order by k limit 30) x where f->>'path' like 'claim-form/'||l.token||'/%';
  select sum((i->>'amount')::numeric*(i->>'qty')::int) into v_total from jsonb_array_elements(v_items) i where i->>'amount' is not null;
  v_who := crm_claim_person(o.sales_rep); v_val := crm_claim_valuation(o);
  v_desc := 'Submitted by the customer online.'||chr(10)||coalesce('Name: '||nullif(left(p->>'name',100),'')||chr(10),'')||coalesce('Phone: '||nullif(left(p->>'phone',30),'')||chr(10),'')||coalesce('Email: '||nullif(left(p->>'email',120),'')||chr(10),'')
    ||coalesce('Property damage: '||nullif(left(p->>'property',1000),'')||chr(10),'')||coalesce(chr(10)||nullif(left(p->>'story',4000),''),'')
    ||chr(10)||coalesce((select string_agg('- '||(i->>'item')||' x'||(i->>'qty')||': '||coalesce(i->>'damage','')||coalesce(' ($'||(i->>'amount')||')','')||coalesce(', acquired '||(i->>'acquired'),''),chr(10)) from jsonb_array_elements(v_items) i),'');
  select count(*)+1 into v_n from crm_tickets where job_no=l.job_no; v_no := coalesce(l.job_no,'WEB')||'-'||v_n;
  while exists(select 1 from crm_tickets where ticket_no=v_no) loop v_n:=v_n+1; v_no := coalesce(l.job_no,'WEB')||'-'||v_n; end loop;
  insert into crm_tickets(ticket_no,opp_id,job_no,name,customer_name,customer_phone,customer_email,customer_type,ticket_type,status,priority,assigned_to,description,source,created_by,follow_up_at,files)
  values (v_no,o.id,l.job_no,coalesce(l.customer_name,p->>'name','Customer')||' - Online claim form',coalesce(nullif(left(p->>'name',100),''),l.customer_name),coalesce(nullif(left(p->>'phone',30),''),o.phone),coalesce(nullif(left(p->>'email',120),''),o.email),
     'Residential','Claim','Not Started','High',v_who,v_desc,'claim form','Customer',now()+interval '1 day',v_files)
  returning * into t;
  insert into crm_ticket_notes(ticket_id,kind,body,by_name) values (t.id,'system','Customer sent the online claim form with '||jsonb_array_length(v_items)||' item(s) and '||jsonb_array_length(v_files)||' photo(s)','Customer');
  insert into crm_claims(claim_no,ticket_id,opp_id,job_no,customer_name,claim_type,status,items,item_list,amount_requested,opened_at,notes,files,created_by,complaint_type,valuation,deductible,log,assigned_to,agency,contact_name,contact_phone,contact_email)
  values (crm_claim_next_no(l.job_no), t.id, o.id, l.job_no, coalesce(l.customer_name,t.customer_name),
     case when nullif(p->>'property','') is not null and jsonb_array_length(v_items)=0 then 'Property Damage' else 'Damage' end,crm_claim_default('statuses'),
     (select string_agg(i->>'item',', ') from jsonb_array_elements(v_items) i), v_items, v_total, v_td,
     nullif(concat_ws(chr(10)||chr(10),nullif(left(p->>'story',4000),''),'Property damage: '||nullif(left(p->>'property',1000),'')),''), v_files, 'Customer (online form)',
     crm_claim_default('complaint-types'), v_val->>'valuation', (v_val->>'deductible')::numeric,
     jsonb_build_array(jsonb_build_object('at',now(),'by','Customer','what','Claim sent by the customer online')||case when p->>'confirmed'='true' then jsonb_build_object('confirmed',true) else '{}'::jsonb end),
     v_who,'Unregulated',t.customer_name,t.customer_phone,t.customer_email)
  returning * into c;
  -- the same link shows how the claim is going from now on
  update crm_claim_links set used_at=now(), ticket_id=t.id, claim_id=c.id, expires_at=greatest(expires_at,now()+interval '180 days') where token=l.token;
  -- the bell already rang for everybody (crm_notif_ticket). This names the person who has the claim and links the claim.
  update crm_notifications set claim_id=c.id, to_user=coalesce(to_user,v_who) where ticket_id=t.id and kind='claim_form' and claim_id is null;
  return jsonb_build_object('ok',true,'claim_no',c.claim_no);
end $function$;

CREATE OR REPLACE FUNCTION public.crm_claim_pub(action text, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare l crm_claim_links; c crm_claims; o crm_opportunities; v_files jsonb; n int; who text; k text; shown boolean;
begin
  -- a claim form that was sent works as the customer's claim page
  select * into l from crm_claim_links where token=p->>'t' and (kind in ('mover','portal') or (kind='form' and used_at is not null and claim_id is not null));
  if not found or l.expires_at<now() then return jsonb_build_object('error','This link has expired. Please call us at (619) 731-0745.'); end if;
  k := case l.kind when 'form' then 'portal' else l.kind end;
  select * into c from crm_claims where id=l.claim_id;
  if not found then return jsonb_build_object('error','This link has expired. Please call us at (619) 731-0745.'); end if;
  select * into o from crm_opportunities where id=c.opp_id;
  if action='get' then
    update crm_claim_links set opened_at=coalesce(opened_at,now()) where token=l.token;
    if k='mover' then
      return jsonb_build_object('kind','mover','claim_no',c.claim_no,'job_no',c.job_no,'move_date',o.service_date,'customer',split_part(coalesce(c.customer_name,''),' ',1),
        'from_city',o.origin_city,'to_city',o.dest_city,
        'items',(select coalesce(jsonb_agg(jsonb_build_object('item',i->>'item','damage',i->>'damage')),'[]') from jsonb_array_elements(c.item_list) i),
        'sent',(select count(*) from jsonb_array_elements(c.mover_side)));
    end if;
    -- what we decided on an item is only shown once an offer was made, or the claim is paid or closed. Until then the customer sees TBD.
    shown := c.closed_at is not null or c.status in ('Offer Made','Settled') or coalesce(c.amount_paid,0)>0;
    return jsonb_build_object('kind','portal','claim_no',c.claim_no,'job_no',c.job_no,'move_date',o.service_date,'first_name',split_part(coalesce(c.customer_name,''),' ',1),
      'customer_name',c.customer_name,'assigned_to',c.assigned_to,'lifecycle',crm_claim_cycle(c),
      'received',c.opened_at,'acknowledged',c.acknowledged_at,'status',c.status,
      'stage', case when c.status in ('Settled') or coalesce(c.amount_paid,0)>0 then 4 when c.status='Denied' then 5 when c.closed_at is not null then 4
                    when c.status='Offer Made' then 3 when c.acknowledged_at is not null or c.status not in ('New','Not Started',crm_claim_default('statuses')) then 2 else 1 end,
      'waiting_on_you', c.status='Waiting for information' and c.closed_at is null,
      'offer', case when c.status in ('Offer Made','Settled') then c.amount_offered end, 'settlement_type', case when shown then c.settlement_type end,
      'items',(select coalesce(jsonb_agg(jsonb_build_object('item',i->>'item','qty',i->>'qty','damage',i->>'damage','commodity',i->>'commodity','amount',i->'amount',
                 'settlement',case when shown or i->>'paid'='true' then i->>'settlement' end,'settled',case when shown or i->>'paid'='true' then i->'settled' end)),'[]') from jsonb_array_elements(c.item_list) i),
      'files',(select coalesce(jsonb_agg(jsonb_build_object('name',f->>'name','at',f->>'at') order by f->>'at'),'[]') from jsonb_array_elements(coalesce(c.files,'[]')) f where f->>'by'='Customer'),
      'docs',(select coalesce(jsonb_agg(jsonb_build_object('token',r.token,'signed_at',r.used_at,'amount',coalesce(nullif(r.data->>'amount','')::numeric,c.amount_offered)) order by r.created_at desc),'[]')
                from crm_claim_links r where r.claim_id=c.id and r.kind='release' and r.expires_at>now()));
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('name',left(f->>'name',120),'path',f->>'path','size',(f->>'size')::bigint,'at',now(),'by',case k when 'mover' then 'Mover: '||left(coalesce(nullif(p->>'name',''),'crew'),60) else 'Customer' end)),'[]')
    into v_files from (select f from jsonb_array_elements(coalesce(p->'files','[]')) f limit 30) x where f->>'path' like 'claim-form/'||l.token||'/%';
  n := jsonb_array_length(v_files);
  if action='mover_submit' and k='mover' then
    who := left(coalesce(nullif(trim(p->>'name'),''),'Mover'),60);
    if coalesce(trim(p->>'text'),'')='' then raise exception 'Please write what happened.'; end if;
    update crm_claims set mover_side = mover_side || jsonb_build_array(jsonb_build_object('name',who,'text',left(p->>'text',6000),'at',now(),'photos',n)),
      files = coalesce(files,'[]'::jsonb) || v_files, updated_at=now(),
      log = log || jsonb_build_array(jsonb_build_object('at',now(),'by',who,'what','Mover''s side of the story received'||case when n>0 then ' with '||n||' photo(s)' else '' end)) where id=c.id;
    update crm_claim_links set used_at=now() where token=l.token;
    insert into crm_notifications(kind,title,body,opp_id,claim_id) values ('mover_side','Mover''s side received on claim '||c.claim_no, who||': '||left(p->>'text',200), c.opp_id, c.id);
    return jsonb_build_object('ok',true);
  elsif action='portal_add' and k='portal' then
    if n=0 and coalesce(trim(p->>'note'),'')='' then raise exception 'Add a photo or a note first.'; end if;
    update crm_claims set files = coalesce(files,'[]'::jsonb) || v_files, updated_at=now(),
      status = case when status='Waiting for information' then 'In Progress' else status end,
      log = log || jsonb_build_array(jsonb_build_object('at',now(),'by','Customer','what','Customer added '||n||' photo(s) on the claim page'||coalesce(': '||nullif(left(trim(p->>'note'),2000),''),''))) where id=c.id;
    if c.ticket_id is not null then
      update crm_tickets set last_activity_at=now() where id=c.ticket_id;
      insert into crm_ticket_notes(ticket_id,kind,body,by_name) values (c.ticket_id,'system','Customer added '||n||' photo(s) on the claim page'||coalesce(': '||nullif(left(trim(p->>'note'),2000),''),''),'Customer');
    end if;
    insert into crm_notifications(kind,title,body,opp_id,claim_id) values ('claim_form','Customer added to claim '||c.claim_no, concat_ws(' · ', c.customer_name, n||' photo(s)', nullif(left(trim(p->>'note'),200),'')), c.opp_id, c.id);
    return jsonb_build_object('ok',true,'n',n);
  end if;
  raise exception 'Unknown action';
end $function$;

-- tasks of a claim: also the notes, so a task can be opened and changed
CREATE OR REPLACE FUNCTION public.crm_claim_tasks(p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me crm_users := crm_cs_me();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'title',coalesce(a.title,a.body),'due',a.due_at,'ts',a.due_ts,'type',a.task_type,'priority',a.priority,'who',a.assigned_to,'done',a.done,'started',a.started_at is not null,'notes',a.notes) order by a.done,a.due_at,a.due_ts nulls last)
    from crm_activities a where a.claim_id=(p->>'claim_id')::uuid and a.kind='task' and not a.deleted),'[]'::jsonb);
end $function$;

-- ---------------------------------------------------------------- small changes inside bigger functions
-- Each one is changed in the text that is live, so nothing else in it moves. Running it again finds nothing left to change.
do $do$
declare r record; d text; n text;
begin
  for r in select * from (values
    ('crm_service','ticket number that is already taken',
     'select count(*)+1 into n from crm_tickets where job_no = v_job;',
     'select count(*)+1 into n from crm_tickets where job_no = v_job;'||chr(10)||'      while v_job is not null and exists(select 1 from crm_tickets where ticket_no=v_job||''-''||n) loop n := n+1; end loop;',
     'loop n := n+1; end loop;'),
    ('crm_service','a job can be put on a saved ticket: find it',
     'old_status := t.status;',
     'old_status := t.status; v_job := nullif(regexp_replace(coalesce(p->>''job_no'',''''),''\D'','''',''g''),'''');'||chr(10)||'      if v_job is not null then select * into o from crm_opportunities where quote_number::text=v_job limit 1; if not found then raise exception ''Job % was not found'', v_job; end if; end if;',
     'Job % was not found'),
    ('crm_service','a job can be put on a saved ticket: keep it',
     'nullif(p->>''description'','''') else description end,',
     'nullif(p->>''description'','''') else description end,'||chr(10)||'        opp_id=case when v_job is not null then o.id when p->>''job_clear''=''true'' then null else opp_id end, job_no=case when v_job is null and p->>''job_clear''=''true'' then null else coalesce(v_job,job_no) end,',
     '''job_clear''=''true'''),
    ('crm_claim_x','an approved offer moves SmartMoving''s first statuses too',
     '''New'',''Waiting for information'',''In Progress'',''Negotiation'') then ''Offer Made''',
     '''New'',''Not Started'',''Determination of Responsibility'',''Waiting for information'',''In Progress'',''Negotiation'') then ''Offer Made''',
     '''Determination of Responsibility'''),
    ('crm_cs_counts','claims are done when they have a closed date',
     'c.status not in (''Settled'',''Denied'',''Closed'') and (c.due_date < current_date',
     'c.closed_at is null and c.status not in (''Settled'',''Denied'',''Closed'') and (c.due_date < (now() at time zone ''America/Los_Angeles'')::date',
     'c.closed_at is null'),
    ('crm_cs_scan','claims are done when they have a closed date',
     'c.status not in (''Settled'',''Denied'',''Closed'') and (c.due_date < current_date',
     'c.closed_at is null and c.status not in (''Settled'',''Denied'',''Closed'') and (c.due_date < (now() at time zone ''America/Los_Angeles'')::date',
     'c.closed_at is null')) v(fn,why,old,new,mark)
  loop
    select pg_get_functiondef(oid) into d from pg_proc where proname=r.fn and pronamespace='public'::regnamespace;
    if d is null or strpos(d,r.mark)>0 then continue; end if;
    n := replace(d,r.old,r.new);
    if n=d then raise warning '% was not changed (%): the text is not there', r.fn, r.why; continue; end if;
    execute n;
  end loop;
end $do$;

-- ---------------------------------------------------------------- who may call what (the same as before)
revoke all on function public.crm_claims_api(text,jsonb), public.crm_claim_link_make(jsonb), public.crm_claim_tasks(jsonb) from public, anon;
grant execute on function public.crm_claims_api(text,jsonb), public.crm_claim_link_make(jsonb), public.crm_claim_tasks(jsonb) to authenticated, service_role;
grant execute on function public.crm_claim_form_get(jsonb), public.crm_claim_form_submit(jsonb), public.crm_claim_upload_ok(text), public.crm_claim_pub(text,jsonb) to anon, authenticated;
