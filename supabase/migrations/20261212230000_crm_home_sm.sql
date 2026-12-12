-- Home dashboard numbers counted the way SmartMoving counts them (home.js).
-- Read-only. Any signed-in, active CRM user.
-- Sources: sm_opportunities (status, branch, sales person, referral source, jobs), sm_opp_extra (job totals),
-- cust_sm_activity (lead created / quote sent / booked / cancelled / last communication), sm_sales_extra (follow-ups),
-- crm_tickets, sm_opp_list (inventory submission flag), sm_reference kind 'smh' key 'revenue_hist' (SM job revenue
-- for months before the job totals copy starts, Dec 2025 - Aug 2026).
create or replace function public.crm_home_sm(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; ok boolean;
  br text[]; td date; tk int; wk date; mo date; mo_end date; act text := coalesce(p->>'action','sum'); k text := p->>'key';
  r jsonb; hist jsonb;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select exists(select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
      and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) into ok;
  if not ok then raise exception 'No access'; end if;

  select array_agg(x) into br from jsonb_array_elements_text(coalesce(p->'branches','[]'::jsonb)) x;
  if br is not null and array_length(br,1) is null then br := null; end if;
  td := coalesce(nullif(p->>'today','')::date, (now() at time zone 'America/Los_Angeles')::date);
  tk := to_char(td,'YYYYMMDD')::int;
  wk := td - extract(dow from td)::int;            -- SM weeks start on Sunday
  mo := date_trunc('month', td)::date; mo_end := (mo + interval '1 month - 1 day')::date;

  create temp table if not exists _hs_o (q int primary key, crm_id text, st int, br text, cust text, cust_id text, sd date, svc text,
     sp text, src text, est numeric, com numeric, otype int, created timestamptz) on commit drop;
  truncate _hs_o;
  insert into _hs_o
  select s.quote_number, c.id::text, s.status, s.data->'branch'->>'name', s.data->'customer'->>'name', s.data->'customer'->>'id',
    case when s.data->>'serviceDate' ~ '^\d{8}$' then to_date(s.data->>'serviceDate','YYYYMMDD') end,
    case s.data->>'type' when '1' then 'Moving' when '3' then 'Packing' when '4' then 'Moving And Packing' when '5' then 'Load Only'
      when '6' then 'Unload Only' when '7' then 'Commercial' when '8' then 'Storage In Bound' when '9' then 'Storage Out Bound'
      when '10' then 'Inner House' when '11' then 'Junk Removal' when '12' then 'Labor Only' when '2' then 'Moving And Storage' else 'Moving' end,
    nullif(trim(s.data->'salesAssignee'->>'name'),''), nullif(s.data->>'referralSource',''),
    coalesce((s.data->'estimatedTotal'->>'subtotal')::numeric, 0),
    coalesce((e.acc->'totals'->>'actSubtotal')::numeric, (e.acc->'totals'->>'estSubtotal')::numeric, (s.data->'estimatedTotal'->>'subtotal')::numeric, 0),
    nullif(s.data->>'opportunityType','')::int,
    nullif(s.data->>'createdAtUtc','')::timestamptz
  from sm_opportunities s
  left join sm_opp_extra e on e.quote_number = s.quote_number
  left join crm_opportunities c on c.quote_number = s.quote_number
  where (br is null or s.data->'branch'->>'name' = any(br));

  -- event dates (Pacific) per opportunity
  create temp table if not exists _hs_ev (q int, k text, d date, at timestamptz) on commit drop;
  truncate _hs_ev;
  insert into _hs_ev
  select a.quote_number, 'lead', min(a.at at time zone 'America/Los_Angeles')::date, min(a.at) from cust_sm_activity a join _hs_o o on o.q=a.quote_number
    where a.kind='created' and coalesce(a.body_text,a.body) ilike '%was created from%' group by 1
  union all
  select a.quote_number, 'quote', min(a.at at time zone 'America/Los_Angeles')::date, min(a.at) from cust_sm_activity a join _hs_o o on o.q=a.quote_number
    where a.kind='edited' and coalesce(a.body_text,a.body) ilike 'Quote sent to customer%' group by 1
  union all
  select a.quote_number, 'booked', max(a.at at time zone 'America/Los_Angeles')::date, max(a.at) from cust_sm_activity a join _hs_o o on o.q=a.quote_number
    where a.kind='edited' and coalesce(a.body_text,a.body) ilike 'Status changed to Booked%' and o.st in (4,10,11) group by 1
  union all
  select a.quote_number, 'cancel', max(a.at at time zone 'America/Los_Angeles')::date, max(a.at) from cust_sm_activity a join _hs_o o on o.q=a.quote_number
    where a.kind='edited' and coalesce(a.body_text,a.body) ilike 'Status changed to Cancel%' and o.st=20 group by 1
  union all
  select a.quote_number, 'comm', max(a.at at time zone 'America/Los_Angeles')::date, max(a.at) from cust_sm_activity a join _hs_o o on o.q=a.quote_number
    where a.kind in ('call','text','email') and o.st in (0,1,3) group by 1;

  -- jobs with actual totals (finalized = invoiced)
  create temp table if not exists _hs_j (q int, jn text, d date, d2 date, fin boolean, amt numeric, typ text) on commit drop;
  truncate _hs_j;
  insert into _hs_j
  select o.q, jb->>'number', to_date(jb->>'date','YYYYMMDD'),
    case when coalesce(jb->>'end','') ~ '^\d{8}$' then to_date(jb->>'end','YYYYMMDD') end,
    coalesce((jb->>'finalized')::boolean,false),
    (select sum((c->>'total')::numeric) from jsonb_array_elements(coalesce(jb->'charges','[]')) c), jb->>'type'
  from _hs_o o join sm_opp_extra e on e.quote_number=o.q, jsonb_array_elements(coalesce(e.acc->'jobs','[]')) jb
  where jb->>'date' ~ '^\d{8}$';

  if act = 'sum' then
    select data into hist from sm_reference where kind='smh' and key='revenue_hist';
    select jsonb_build_object(
      'today', td, 'week', wk, 'month', mo,
      'moves', (select jsonb_build_object('n',count(*),'amt',coalesce(sum(com),0)) from _hs_o where st in (4,10,11) and sd between mo and mo_end),
      'jobs_today', (select count(*) from _hs_o o where st in (4,10,11) and (sd = td or exists(select 1 from _hs_j j where j.q=o.q and (j.d=td or (j.d<=td and j.d2>=td))))),
      'not_booked', (select jsonb_build_object('n',count(*),'amt',coalesce(sum(est),0)) from _hs_o where st=3 and sd between mo and mo_end),
      'act', (select jsonb_object_agg(kk, jsonb_build_array(
                 count(*) filter (where ev.k=kk and ev.d=td), count(*) filter (where ev.k=kk and ev.d>=wk), count(*) filter (where ev.k=kk and ev.d>=mo)))
              from unnest(array['lead','quote','booked','cancel']) kk left join _hs_ev ev on ev.k=kk and ev.d>=least(wk,mo)),
      'open', jsonb_build_object(
        'unassigned', (select count(*) from _hs_o where st in (0,1,3) and sp is null),
        'new_leads', (select count(*) from _hs_o where st=0),
        'accepted', (select count(*) from _hs_o o join sm_opp_extra e on e.quote_number=o.q where o.st in (1,3) and (e.info->>'signedAt' is not null or e.info->>'accepted' is not null)),
        'stale', (select count(*) from _hs_o o where st in (1,3) and (sd is null or sd>=td)
                    and not exists(select 1 from _hs_ev ev where ev.q=o.q and ev.k='comm' and ev.at > now()-interval '2 days')
                    and not exists(select 1 from sm_sales_extra x, jsonb_array_elements(coalesce(x.followups,'[]')) f where x.quote_number=o.q and coalesce((f->>'done')::int,0)=0 and (f->>'due')::timestamptz>now())),
        'tickets', (select count(*) from crm_tickets t left join _hs_o o on o.q = nullif(split_part(t.job_no,'-',1),'')::int
                    where coalesce(t.status,'') !~* 'complet' and (o.q is not null or (br is null or 'San Diego' = any(br))) and (o.q is not null or t.job_no is null or not exists(select 1 from sm_opportunities s2 where s2.quote_number = nullif(split_part(t.job_no,'-',1),'')::int))),
        'inventory', (select count(*) from sm_opp_list l where l.flags && array['inv'] and (br is null or l.branch = any(br)))),
      'leaders', (select coalesce(jsonb_agg(x order by x->>'amt' desc),'[]') from (select jsonb_build_object('name',coalesce(o.sp,'Unassigned'),'n',count(*),'amt',sum(o.com)) x
                   from _hs_o o join _hs_ev ev on ev.q=o.q and ev.k='booked' and ev.d>=mo group by o.sp) z),
      'sources', (select coalesce(jsonb_agg(x),'[]') from (select jsonb_build_object('name',coalesce(o.src,'None'),'n',count(*),'amt',sum(o.com)) x
                   from _hs_o o join _hs_ev ev on ev.q=o.q and ev.k='booked' and ev.d>=mo group by o.src order by sum(o.com) desc limit 5) z),
      'rev12', (select jsonb_agg(jsonb_build_object('ym',to_char(m,'YYYY-MM'),'amt',
                  case when m < date '2026-09-01' and hist is not null then
                    (select coalesce(sum((hist->b->>to_char(m,'YYYY-MM'))::numeric),0) from jsonb_object_keys(hist) b where br is null or b = any(br))
                  else (select coalesce(sum(amt),0) from _hs_j where fin and date_trunc('month',d)=m) end) order by m)
                from generate_series(mo - interval '12 months', mo, interval '1 month') m),
      'rev30', (select jsonb_agg(jsonb_build_object('d',dd::date,'amt',(select coalesce(sum(amt),0) from _hs_j where fin and d=dd::date))) order by dd)
                from generate_series(td - 29, td, interval '1 day') dd),
      'asof', (select max(synced_at) from sm_opportunities)
    ) into r;
    return r;
  end if;

  -- drill-down lists: rows for the pop-up tables
  if act = 'list' then
    if k = 'moves' then
      select coalesce(jsonb_agg(jsonb_build_object('q',q,'id',crm_id,'status',st,'cust',cust,'sd',sd,'jobs',(select count(*) from _hs_j j where j.q=o.q),'br',br,'amt',com) order by sd, q),'[]') into r
      from _hs_o o where st in (4,10,11) and sd between mo and mo_end;
    elsif k = 'jobs_today' then
      select coalesce(jsonb_agg(jsonb_build_object('q',o.q,'jn',coalesce(j.jn,o.q||'-1'),'id',crm_id,'status',st,'cust',cust,'svc',svc,'d',coalesce(j.d,sd),'d2',coalesce(j.d2,j.d,sd))),'[]') into r
      from _hs_o o left join _hs_j j on j.q=o.q and (j.d=td or (j.d<=td and j.d2>=td))
      where o.st in (4,10,11) and (o.sd=td or j.q is not null);
    elsif k = 'not_booked' then
      select coalesce(jsonb_agg(jsonb_build_object('q',q,'id',crm_id,'status',st,'cust',cust,'sd',sd,'jobs',greatest(1,(select count(*) from _hs_j j where j.q=o.q)),'amt',est) order by sd, q),'[]') into r
      from _hs_o o where st=3 and sd between mo and mo_end;
    elsif k = 'avg' then
      select coalesce(jsonb_agg(jsonb_build_object('q',q,'id',crm_id,'status',st,'cust',cust,'sd',sd,'amt',case when st=3 then est else com end) order by sd, q),'[]') into r
      from _hs_o o where (st in (4,10,11) or st=3) and sd between mo and mo_end;
    elsif k in ('lead','quote','booked','cancel') then
      select coalesce(jsonb_agg(jsonb_build_object('q',o.q,'id',crm_id,'status',st,'cust',cust,'svc',svc,'sd',sd,'amt',com,'at',ev.at) order by ev.at desc),'[]') into r
      from _hs_ev ev join _hs_o o on o.q=ev.q
      where ev.k=k and ev.d >= case p->>'per' when 'day' then td when 'week' then wk else mo end;
    elsif k = 'unassigned' then
      select coalesce(jsonb_agg(jsonb_build_object('q',q,'id',crm_id,'status',st,'cust',cust,'sd',sd,'br',br,'otype',otype,'src',src,'created',created) order by created desc),'[]') into r
      from _hs_o where st in (0,1,3) and sp is null;
    elsif k = 'new_leads' then
      select coalesce(jsonb_agg(jsonb_build_object('q',q,'id',crm_id,'status',st,'cust',cust,'sp',sp,'sd',sd,'br',br,'otype',otype,'src',src,'created',created) order by created desc),'[]') into r
      from _hs_o where st=0;
    elsif k = 'accepted' then
      select coalesce(jsonb_agg(jsonb_build_object('q',o.q,'id',crm_id,'status',st,'cust',cust,'svc',svc,'sd',sd,'at',coalesce(e.info->>'signedAt',e.info->>'accepted'))),'[]') into r
      from _hs_o o join sm_opp_extra e on e.quote_number=o.q where o.st in (1,3) and (e.info->>'signedAt' is not null or e.info->>'accepted' is not null);
    elsif k = 'stale' then
      select coalesce(jsonb_agg(jsonb_build_object('q',o.q,'id',crm_id,'status',st,'cust',cust,'svc',svc,'sd',sd,'at',(select max(ev.at) from _hs_ev ev where ev.q=o.q and ev.k='comm')) order by (select max(ev.at) from _hs_ev ev where ev.q=o.q and ev.k='comm') nulls first),'[]') into r
      from _hs_o o where st in (1,3) and (sd is null or sd>=td)
        and not exists(select 1 from _hs_ev ev where ev.q=o.q and ev.k='comm' and ev.at > now()-interval '2 days')
        and not exists(select 1 from sm_sales_extra x, jsonb_array_elements(coalesce(x.followups,'[]')) f where x.quote_number=o.q and coalesce((f->>'done')::int,0)=0 and (f->>'due')::timestamptz>now());
    elsif k = 'tickets' then
      select coalesce(jsonb_agg(jsonb_build_object('tid',t.id,'q',o.q,'id',o.crm_id,'jn',t.job_no,'status',t.status,'name',t.name,'cust',coalesce(t.customer_name,o.cust),'type',t.ticket_type,
               'created',t.created_at,'priority',t.priority,'assigned',t.assigned_to,'last',t.last_activity_at,'fu',t.follow_up_at) order by t.created_at desc),'[]') into r
      from crm_tickets t left join _hs_o o on o.q = nullif(split_part(t.job_no,'-',1),'')::int
      where coalesce(t.status,'') !~* 'complet' and (o.q is not null or (br is null or 'San Diego' = any(br))) and (o.q is not null or t.job_no is null or not exists(select 1 from sm_opportunities s2 where s2.quote_number = nullif(split_part(t.job_no,'-',1),'')::int));
    elsif k = 'inventory' then
      select coalesce(jsonb_agg(jsonb_build_object('q',l.quote_number,'id',c.id,'status',l.status,'cust',l.name,'svc',l.svc_type,'sd',l.service_date,'at',null) order by l.quote_number desc),'[]') into r
      from sm_opp_list l left join crm_opportunities c on c.quote_number=l.quote_number where l.flags && array['inv'] and (br is null or l.branch = any(br));
    elsif k = 'leader' or k = 'source' then
      select coalesce(jsonb_agg(jsonb_build_object('q',o.q,'id',crm_id,'status',st,'cust',cust,'svc',svc,'sd',sd,'amt',com,'at',ev.at) order by ev.at desc),'[]') into r
      from _hs_o o join _hs_ev ev on ev.q=o.q and ev.k='booked' and ev.d>=mo
      where (k='leader' and coalesce(o.sp,'Unassigned') = p->>'name') or (k='source' and coalesce(o.src,'None') = p->>'name');
    elsif k = 'rev_month' or k = 'rev_day' then
      select coalesce(jsonb_agg(jsonb_build_object('q',o.q,'id',crm_id,'jn',j.jn,'status',st,'cust',cust,'svc',coalesce(j.typ,svc),'d',j.d,'amt',j.amt) order by j.d, j.jn),'[]') into r
      from _hs_j j join _hs_o o on o.q=j.q
      where j.fin and ((k='rev_month' and date_trunc('month',j.d) = (p->>'ym'||'-01')::date) or (k='rev_day' and j.d=(p->>'d')::date));
    else
      raise exception 'Unknown list %', k;
    end if;
    return jsonb_build_object('rows', r);
  end if;
  raise exception 'Unknown action %', act;
end $fn$;
grant execute on function public.crm_home_sm(jsonb) to authenticated;
