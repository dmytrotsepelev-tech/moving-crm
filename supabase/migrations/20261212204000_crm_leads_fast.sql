-- Fast leads lists: the joined CRM + Smart Moving list rows are kept in two materialized views
-- (schema crm_private, not reachable through the API), refreshed every 5 minutes by pg_cron and
-- right after a bulk change (action 'refresh', at most every 15 seconds). crm_leads reads only them.
create schema if not exists crm_private;

create materialized view if not exists crm_private.mv_crm_leads as
select o.id, o.quote_number quote, o.status ost,
  case when s.sm_id is null or o.updated_at > s.synced_at then crm_ll_status(o.status, s.status) else s.status end st,
  case when s.sm_id is null or o.updated_at > s.synced_at then o.lead_status else s.lead_status end lead_status,
  o.customer_name name, lower(coalesce(o.customer_name,'')) lname, o.email, lower(coalesce(o.email,'')) lemail,
  o.phone, nullif(regexp_replace(coalesce(o.phone,''),'\D','','g'),'') phone_d,
  coalesce(s.svc_type, o.service_type, 'Moving') typ, coalesce(s.move_size, o.move_size) move_size, o.service_date,
  coalesce(s.est_revenue, o.est_total) est_rev, s.est_profit,
  coalesce(s.o_city,o.origin_city) o_city, coalesce(s.o_zip,o.origin_zip) o_zip, coalesce(s.d_city,o.dest_city) d_city, coalesce(s.d_zip,o.dest_zip) d_zip,
  coalesce(s.unread_text,false) ut, coalesce(s.unread_email,false) ue,
  coalesce(s.created_at,o.created_at) created, o.created_at crm_created, s.last_comm,
  case when (s.sm_id is null or (o.updated_at > s.synced_at and (o.sm_synced_at is null or o.updated_at > o.sm_synced_at + interval '2 minutes')))
    then o.source else coalesce(s.source,o.source) end source,
  s.branch, coalesce(s.opp_type,o.move_type) opp_type,
  trim(case when (s.sm_id is null or (o.updated_at > s.synced_at and (o.sm_synced_at is null or o.updated_at > o.sm_synced_at + interval '2 minutes')))
    then o.sales_rep else s.sales_person end) rep,
  coalesce(s.is_hot,false) hot, coalesce(s.flags,'{}') flags,
  (o.quote_number >= 900000 and coalesce(o.customer_name,'') ~* '\mtest\M') is_test
from crm_opportunities o left join sm_opp_list s on s.quote_number = o.quote_number;
create unique index if not exists mv_crm_leads_id on crm_private.mv_crm_leads(id);
create index if not exists mv_crm_leads_rep_st on crm_private.mv_crm_leads(rep, st);
create index if not exists mv_crm_leads_st on crm_private.mv_crm_leads(st);
create index if not exists mv_crm_leads_quote on crm_private.mv_crm_leads(quote);
create index if not exists mv_crm_leads_lemail on crm_private.mv_crm_leads(lemail);
create index if not exists mv_crm_leads_phone on crm_private.mv_crm_leads(phone_d);

create materialized view if not exists crm_private.mv_crm_cust as
select c.sm_id id, c.name, lower(coalesce(c.name,'')) lname, c.email, lower(coalesce(c.email,'')) lemail,
  c.phone, nullif(regexp_replace(coalesce(c.phone,''),'\D','','g'),'') phone_d,
  c.source, c.created_at, c.has_storage, c.active_storage, c.balance,
  o.id::text opp_id, coalesce(o.quote_number, c.cur_quote) quote,
  case when o.id is not null then crm_ll_status(o.status, c.cur_status) else c.cur_status end st,
  coalesce(c.cur_type, case when o.id is not null then 'Moving' end) cur_type, trim(coalesce(c.cur_sales, o.sales_rep)) rep
from sm_cust_list c left join crm_opportunities o on o.quote_number = c.cur_quote;
create unique index if not exists mv_crm_cust_id on crm_private.mv_crm_cust(id);
create index if not exists mv_crm_cust_st on crm_private.mv_crm_cust(st);
create index if not exists mv_crm_cust_created on crm_private.mv_crm_cust(created_at);

create table if not exists crm_private.leads_mv(id int primary key, refreshed_at timestamptz);
insert into crm_private.leads_mv values (1, now()) on conflict (id) do nothing;

create or replace function crm_private.leads_mv_refresh() returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  refresh materialized view concurrently crm_private.mv_crm_leads;
  refresh materialized view concurrently crm_private.mv_crm_cust;
  update crm_private.leads_mv set refreshed_at = now() where id = 1;
end $$;

select cron.schedule('crm-leads-mv', '*/5 * * * *', 'set statement_timeout=0; select crm_private.leads_mv_refresh()');

create or replace function public.crm_leads(action text, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  me crm_users; res jsonb;
  q text := nullif(trim(coalesce(p->>'q','')),''); qd text; ql text;
  pg int := greatest(coalesce((p->>'page')::int,1),1);
  sz int := least(greatest(coalesce((p->>'size')::int,50),1),200);
  v text := coalesce(nullif(p->>'view',''),'active');
  usr text := nullif(trim(coalesce(p->>'user','')),''); ost text := nullif(p->>'opp_status',''); lst text := nullif(p->>'lead_status','');
  src text := nullif(p->>'source',''); br text := nullif(p->>'branch','');
  srt text := coalesce(nullif(p->>'sort',''),'service_date'); dir text := case when p->>'dir'='desc' then 'desc' else 'asc' end;
  total int; ord text; last timestamptz;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email)
   where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
     and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
  if not found then raise exception 'This account is not on the CRM user list. Ask the owner to add you.'; end if;
  if q is not null then qd := regexp_replace(q,'\D','','g'); if length(qd)<3 then qd := null; end if; ql := '%'||lower(q)||'%'; end if;

  if action = 'refresh' then
    select refreshed_at into last from crm_private.leads_mv where id = 1;
    if last is null or last < now() - interval '15 seconds' then
      perform crm_private.leads_mv_refresh();
    end if;
    return jsonb_build_object('ok', true);
  end if;

  if action = 'refs' then
    return jsonb_build_object('me', me.name,
      'users', coalesce((select jsonb_agg(distinct trim(x->>'name')) from sm_reference r, jsonb_array_elements(r.data) x where r.kind='sml' and r.key='users'),
                        (select jsonb_agg(name order by name) from crm_users where active)),
      'lead_statuses', (select jsonb_agg(x->>'name') from sm_reference r, jsonb_array_elements(r.data) x where r.kind='sml' and r.key='lead_statuses'),
      'sources', (select jsonb_agg(x->>'name' order by lower(x->>'name')) from sm_reference r, jsonb_array_elements(r.data) x where r.kind='sml' and r.key='sources'),
      'branches', (select jsonb_agg(x->>'name' order by x->>'name') from sm_reference r, jsonb_array_elements(r.data) x where r.kind='sml' and r.key='branches'),
      'synced', (select max(fetched_at) from sm_reference where kind='sml'),
      'refreshed', (select refreshed_at from crm_private.leads_mv where id = 1));
  end if;

  if action = 'list' then
    ord := case srt when 'quote' then 'quote' when 'opp_status' then 'st' when 'lead_status' then 'lead_status' when 'name' then 'lname'
      when 'type' then 'typ' when 'move_size' then 'move_size' when 'est_rev' then 'est_rev' when 'est_profit' then 'est_profit'
      when 'created' then 'created' when 'last_contact' then 'last_comm' when 'source' then 'lower(source)' when 'branch' then 'branch'
      when 'opp_type' then 'opp_type' when 'assigned' then 'rep' when 'age' then 'created' else 'service_date' end;
    execute format($q$
      with f as (select * from crm_private.mv_crm_leads where not is_test and (case $1
          when 'new' then st='NewLead' when 'hot' then st='NewLead' and hot
          when 'active' then st in ('NewLead','LeadInProgress','Opportunity')
          when 'inv' then 'inv'=any(flags) when 'acc' then 'acc'=any(flags) when 'tbd' then 'tbd'=any(flags) when 'msgs' then 'unread'=any(flags) or ut or ue
          when 'booked' then st='Booked' when 'closed' then st in ('Completed','Closed','Cancelled','Lost','BadLead')
          when 'unassigned' then st in ('NewLead','LeadInProgress','Opportunity','Booked','Completed') and coalesce(rep,'')=''
          else true end)
        and ($2 is null or $1 in ('unassigned','new','hot') or rep=$2)
        and ($3 is null or st=$3) and ($4 is null or coalesce(lead_status,'')=$4)
        and ($5 is null or coalesce(source,'')=$5) and ($6 is null or coalesce(branch,'')=$6)
        and ($9 is null or lname like $7 or lemail like $7 or quote::text=$9 or ($8 is not null and phone_d like '%%'||$8||'%%')))
      select (select count(*) from f)::int,
        (select coalesce(jsonb_agg(jsonb_build_object('id',id,'quote',quote,'st',st,'lead_status',lead_status,'name',name,'typ',typ,'move_size',move_size,
           'service_date',service_date,'est_rev',est_rev,'est_profit',est_profit,'o_city',o_city,'o_zip',o_zip,'d_city',d_city,'d_zip',d_zip,'ut',ut,'ue',ue,
           'created',created,'last_comm',last_comm,'source',source,'branch',branch,'opp_type',opp_type,'rep',rep)),'[]')
         from (select * from f order by %s %s nulls last, quote desc limit %s offset %s) t)
    $q$, ord, dir, sz, (pg-1)*sz) into total, res using v, usr, ost, lst, src, br, ql, qd, q;
    return jsonb_build_object('rows', res, 'total', total, 'page', pg, 'size', sz);
  end if;

  if action = 'customers' then
    ord := case srt when 'name' then 'lname' when 'source' then 'lower(source)' when 'balance' then 'balance' when 'status' then 'st'
      when 'assigned' then 'rep' else 'created_at' end;
    if nullif(p->>'sort','') is null then dir := 'desc'; end if;
    execute format($q$
      with f as (select * from crm_private.mv_crm_cust where (case $1 when 'opportunities' then st in ('Opportunity','Booked') when 'storage' then active_storage else true end)
        and ($3 is null or coalesce(st,'')=$3) and ($2 is null or rep=$2)
        and ($9 is null or lname like $7 or lemail like $7 or ($8 is not null and phone_d like '%%'||$8||'%%')))
      select (select count(*) from f)::int,
        (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'source',source,'created_at',created_at,'has_storage',has_storage,'active_storage',active_storage,
           'balance',balance,'opp_id',opp_id,'quote',quote,'st',st,'cur_type',cur_type,'rep',rep)),'[]')
         from (select * from f order by %s %s nulls last, id limit %s offset %s) t)
    $q$, ord, dir, sz, (pg-1)*sz) into total, res using v, usr, ost, lst, src, br, ql, qd, q;
    return jsonb_build_object('rows', res, 'total', total, 'page', pg, 'size', sz);
  end if;

  if action = 'search' then
    if q is null then return jsonb_build_object('customers','[]'::jsonb,'jobs','[]'::jsonb,'leads','[]'::jsonb); end if;
    return jsonb_build_object(
      'customers', (select coalesce(jsonb_agg(t),'[]') from (select c.id, c.name, c.email, c.phone, c.opp_id,
          (select count(*) from crm_private.mv_crm_leads x where x.ost in ('lead','opportunity','booked')
             and ((c.lemail <> '' and x.lemail = c.lemail) or (c.phone_d is not null and x.phone_d = c.phone_d))) active
        from crm_private.mv_crm_cust c
        where c.lname like ql or c.lemail like ql or (qd is not null and c.phone_d like '%'||qd||'%')
        order by c.created_at desc nulls last limit 10) t),
      'jobs', (select coalesce(jsonb_agg(t),'[]') from (select o.id, o.quote, o.ost status, o.name, o.email, o.phone, o.typ, o.service_date
        from crm_private.mv_crm_leads o
        where o.quote::text = regexp_replace(q,'-\d+$','') or o.lname like ql or o.lemail like ql
          or (qd is not null and length(qd)>=4 and o.phone_d like '%'||qd||'%')
        order by (o.quote::text = regexp_replace(q,'-\d+$','')) desc, o.service_date desc nulls last limit 10) t),
      'leads', (select coalesce(jsonb_agg(t),'[]') from (select o.id, o.quote, o.name, o.email, o.phone, o.o_city, o.o_zip, o.d_city, o.d_zip
        from crm_private.mv_crm_leads o where o.ost='lead' and (o.lname like ql or o.lemail like ql
          or (qd is not null and length(qd)>=4 and o.phone_d like '%'||qd||'%'))
        order by o.crm_created desc limit 10) t));
  end if;
  raise exception 'Unknown action';
end $$;
grant execute on function public.crm_leads(text, jsonb) to authenticated;
