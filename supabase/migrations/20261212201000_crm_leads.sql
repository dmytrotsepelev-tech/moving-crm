-- Leads list / Customer Profiles / global search for leads.js (SmartMoving layout).
-- Reads crm_opportunities (CRM, editable) joined to sm_opp_list / sm_cust_list (read-only SmartMoving copy).
create index if not exists sm_opp_list_quote on sm_opp_list(quote_number);
create index if not exists sm_cust_list_quote on sm_cust_list(cur_quote);

create or replace function public.crm_ll_status(crm text, sm text) returns text language sql immutable as $$
  select case
    when sm in ('NewLead','LeadInProgress') and crm='lead' then sm
    when sm is not null and lower(regexp_replace(sm,'([a-z])([A-Z])','\1_\2','g')) = crm then sm
    else case crm when 'lead' then 'LeadInProgress' when 'opportunity' then 'Opportunity' when 'booked' then 'Booked'
      when 'completed' then 'Completed' when 'closed' then 'Closed' when 'cancelled' then 'Cancelled'
      when 'lost' then 'Lost' when 'bad_lead' then 'BadLead' else coalesce(sm,'LeadInProgress') end end $$;

create or replace function public.crm_leads(action text, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  me crm_users; res jsonb;
  q text := nullif(trim(coalesce(p->>'q','')),''); qd text; ql text;
  pg int := greatest(coalesce((p->>'page')::int,1),1);
  sz int := least(greatest(coalesce((p->>'size')::int,50),1),200);
  v text := coalesce(nullif(p->>'view',''),'active');
  usr text := nullif(p->>'user',''); ost text := nullif(p->>'opp_status',''); lst text := nullif(p->>'lead_status','');
  src text := nullif(p->>'source',''); br text := nullif(p->>'branch','');
  srt text := coalesce(nullif(p->>'sort',''),'service_date'); dir text := case when p->>'dir'='desc' then 'desc' else 'asc' end;
  total int; ord text;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email)
   where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
     and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
  if not found then raise exception 'This account is not on the CRM user list. Ask the owner to add you.'; end if;
  if q is not null then qd := regexp_replace(q,'\D','','g'); if length(qd)<3 then qd := null; end if; ql := '%'||lower(q)||'%'; end if;

  if action = 'refs' then
    return jsonb_build_object('me', me.name,
      'users', coalesce((select jsonb_agg(x->>'name' order by x->>'name') from sm_reference r, jsonb_array_elements(r.data) x where r.kind='sml' and r.key='users'),
                        (select jsonb_agg(name order by name) from crm_users where active)),
      'lead_statuses', (select jsonb_agg(x->>'name') from sm_reference r, jsonb_array_elements(r.data) x where r.kind='sml' and r.key='lead_statuses'),
      'sources', (select jsonb_agg(x->>'name' order by lower(x->>'name')) from sm_reference r, jsonb_array_elements(r.data) x where r.kind='sml' and r.key='sources'),
      'branches', (select jsonb_agg(x->>'name' order by x->>'name') from sm_reference r, jsonb_array_elements(r.data) x where r.kind='sml' and r.key='branches'),
      'synced', (select max(synced_at) from sm_opp_list));
  end if;

  if action = 'list' then
    ord := case srt when 'quote' then 'quote' when 'opp_status' then 'st' when 'lead_status' then 'lead_status' when 'name' then 'lower(name)'
      when 'type' then 'typ' when 'move_size' then 'move_size' when 'est_rev' then 'est_rev' when 'est_profit' then 'est_profit'
      when 'created' then 'created' when 'last_contact' then 'last_comm' when 'source' then 'lower(source)' when 'branch' then 'branch'
      when 'opp_type' then 'opp_type' when 'assigned' then 'rep' when 'age' then 'created' else 'service_date' end;
    execute format($q$
      with b as (
        select o.id, o.quote_number quote,
          case when s.sm_id is null or o.updated_at > s.synced_at then crm_ll_status(o.status, s.status) else s.status end st,
          case when s.sm_id is null or o.updated_at > s.synced_at then o.lead_status else s.lead_status end lead_status, o.customer_name name,
          coalesce(s.svc_type, o.service_type, 'Moving') typ, coalesce(s.move_size, o.move_size) move_size, o.service_date,
          coalesce(s.est_revenue, o.est_total) est_rev, s.est_profit, coalesce(s.o_city,o.origin_city) o_city, coalesce(s.o_zip,o.origin_zip) o_zip,
          coalesce(s.d_city,o.dest_city) d_city, coalesce(s.d_zip,o.dest_zip) d_zip, coalesce(s.unread_text,false) ut, coalesce(s.unread_email,false) ue,
          coalesce(s.created_at,o.created_at) created, s.last_comm, case when (s.sm_id is null or (o.updated_at > s.synced_at and (o.sm_synced_at is null or o.updated_at > o.sm_synced_at + interval '2 minutes'))) then o.source else coalesce(s.source,o.source) end source, s.branch, coalesce(s.opp_type,o.move_type) opp_type,
          trim(case when (s.sm_id is null or (o.updated_at > s.synced_at and (o.sm_synced_at is null or o.updated_at > o.sm_synced_at + interval '2 minutes'))) then o.sales_rep else s.sales_person end) rep,
          coalesce(s.is_hot,false) hot, coalesce(s.flags,'{}') flags, o.phone, o.email
        from crm_opportunities o left join sm_opp_list s on s.quote_number = o.quote_number),
      f as (select * from b where (quote < 900000 or coalesce(name,'') !~* '\mtest\M') and (case $1
          when 'new' then st='NewLead' when 'hot' then st='NewLead' and hot
          when 'active' then st in ('NewLead','LeadInProgress','Opportunity')
          when 'inv' then 'inv'=any(flags) when 'acc' then 'acc'=any(flags) when 'tbd' then 'tbd'=any(flags) when 'msgs' then 'unread'=any(flags) or ut or ue
          when 'booked' then st='Booked' when 'closed' then st in ('Completed','Closed','Cancelled','Lost','BadLead')
          when 'unassigned' then st in ('NewLead','LeadInProgress','Opportunity','Booked','Completed') and coalesce(rep,'')=''
          else true end)
        and ($2 is null or $1 in ('unassigned','new','hot') or coalesce(rep,'')=trim($2))
        and ($3 is null or st=$3) and ($4 is null or coalesce(lead_status,'')=$4)
        and ($5 is null or coalesce(source,'')=$5) and ($6 is null or coalesce(branch,'')=$6)
        and ($9 is null or lower(coalesce(name,'')) like $7 or lower(coalesce(email,'')) like $7 or quote::text=$9
             or ($8 is not null and regexp_replace(coalesce(phone,''),'\D','','g') like '%%'||$8||'%%')))
      select (select count(*) from f)::int,
        (select coalesce(jsonb_agg(to_jsonb(t) - 'flags' - 'phone' - 'email'),'[]') from (select * from f order by %s %s nulls last, quote desc limit %s offset %s) t)
    $q$, ord, dir, sz, (pg-1)*sz) into total, res using v, usr, ost, lst, src, br, ql, qd, q;
    return jsonb_build_object('rows', res, 'total', total, 'page', pg, 'size', sz);
  end if;

  if action = 'customers' then
    ord := case srt when 'name' then 'lower(name)' when 'source' then 'lower(source)' when 'balance' then 'balance' when 'status' then 'st'
      when 'assigned' then 'rep' else 'created_at' end;
    if nullif(p->>'sort','') is null then dir := 'desc'; end if;
    execute format($q$
      with b as (
        select c.sm_id id, c.name, c.email, c.phone, c.source, c.created_at, c.has_storage, c.active_storage, c.balance,
          o.id::text opp_id, coalesce(o.quote_number, c.cur_quote) quote,
          case when o.id is not null then crm_ll_status(o.status, c.cur_status) else c.cur_status end st,
          coalesce(c.cur_type, case when o.id is not null then 'Moving' end) cur_type, trim(coalesce(c.cur_sales, o.sales_rep)) rep
        from sm_cust_list c left join crm_opportunities o on o.quote_number = c.cur_quote),
      f as (select * from b where (case $1 when 'opportunities' then st in ('Opportunity','Booked') when 'storage' then active_storage else true end)
        and ($3 is null or coalesce(st,'')=$3) and ($2 is null or coalesce(rep,'')=trim($2))
        and ($9 is null or lower(coalesce(name,'')) like $7 or lower(coalesce(email,'')) like $7
             or ($8 is not null and regexp_replace(coalesce(phone,''),'\D','','g') like '%%'||$8||'%%')))
      select (select count(*) from f)::int,
        (select coalesce(jsonb_agg(to_jsonb(t) - 'email' - 'phone'),'[]') from (select * from f order by %s %s nulls last, id limit %s offset %s) t)
    $q$, ord, dir, sz, (pg-1)*sz) into total, res using v, usr, ost, lst, src, br, ql, qd, q;
    return jsonb_build_object('rows', res, 'total', total, 'page', pg, 'size', sz);
  end if;

  if action = 'search' then
    if q is null then return jsonb_build_object('customers','[]'::jsonb,'jobs','[]'::jsonb,'leads','[]'::jsonb); end if;
    return jsonb_build_object(
      'customers', (select coalesce(jsonb_agg(t),'[]') from (select c.sm_id id, c.name, c.email, c.phone, o.id opp_id,
          (select count(*) from crm_opportunities x where x.status in ('lead','opportunity','booked') and (
             (c.email is not null and lower(x.email)=lower(c.email)) or (c.phone is not null and regexp_replace(x.phone,'\D','','g')=regexp_replace(c.phone,'\D','','g')))) active
        from sm_cust_list c left join crm_opportunities o on o.quote_number=c.cur_quote
        where lower(coalesce(c.name,'')) like ql or lower(coalesce(c.email,'')) like ql or (qd is not null and regexp_replace(coalesce(c.phone,''),'\D','','g') like '%'||qd||'%')
        order by c.created_at desc nulls last limit 10) t),
      'jobs', (select coalesce(jsonb_agg(t),'[]') from (select o.id, o.quote_number quote, o.status, o.customer_name name, o.email, o.phone, coalesce(o.service_type,'Moving') typ, o.service_date
        from crm_opportunities o
        where o.quote_number::text = regexp_replace(q,'-\d+$','') or lower(coalesce(o.customer_name,'')) like ql or lower(coalesce(o.email,'')) like ql
          or (qd is not null and length(qd)>=4 and regexp_replace(coalesce(o.phone,''),'\D','','g') like '%'||qd||'%')
        order by (o.quote_number::text = regexp_replace(q,'-\d+$','')) desc, o.service_date desc nulls last limit 10) t),
      'leads', (select coalesce(jsonb_agg(t),'[]') from (select o.id, o.quote_number quote, o.customer_name name, o.email, o.phone,
          o.origin_city o_city, o.origin_zip o_zip, o.dest_city d_city, o.dest_zip d_zip
        from crm_opportunities o where o.status='lead' and (lower(coalesce(o.customer_name,'')) like ql or lower(coalesce(o.email,'')) like ql
          or (qd is not null and length(qd)>=4 and regexp_replace(coalesce(o.phone,''),'\D','','g') like '%'||qd||'%'))
        order by o.created_at desc limit 10) t));
  end if;
  raise exception 'Unknown action';
end $$;
grant execute on function public.crm_leads(text,jsonb) to authenticated;
