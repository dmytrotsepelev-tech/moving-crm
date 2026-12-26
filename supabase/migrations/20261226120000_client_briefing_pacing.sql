-- Smart Moving gaps, Dec 26 2026: customer profile (contacts, duplicates), morning briefing, revenue pacing, email attachments.
-- Everything here is additive except two small patches at the bottom (crm_api mail_send, crm_crew_job), whose old
-- versions are kept in crm_settings "__backup_smgaps_20261226".

create table if not exists public.crm_contacts(
  id uuid primary key default gen_random_uuid(),
  opp_id uuid not null references public.crm_opportunities(id) on delete cascade,
  name text not null, relation text, phone text, email text, note text,
  on_move boolean not null default false,            -- shown to the crew on the day of the move
  created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted boolean not null default false);
create index if not exists crm_contacts_opp on public.crm_contacts(opp_id) where not deleted;
alter table public.crm_contacts enable row level security;
revoke all on public.crm_contacts from anon, authenticated;

-- two customer profiles that staff said are the same person; removing the row separates them again
create table if not exists public.crm_client_links(
  a uuid not null references public.crm_opportunities(id) on delete cascade,
  b uuid not null references public.crm_opportunities(id) on delete cascade,
  created_by text, created_at timestamptz not null default now(), primary key(a,b));
create index if not exists crm_client_links_b on public.crm_client_links(b);
alter table public.crm_client_links enable row level security;
revoke all on public.crm_client_links from anon, authenticated;

-- one client's jobs without the manual links: same rule as crm_client_fanout
create or replace function public.crm_client_base(p_opp uuid) returns uuid[]
language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(o.id), array[p_opp]) from crm_opportunities r join crm_opportunities o on
      o.id = r.id
   or (r.sm_customer_id is not null and o.sm_customer_id = r.sm_customer_id)
   or ((r.sm_customer_id is null or o.sm_customer_id is null) and length(right(crm_digits(r.phone),10)) = 10
       and right(crm_digits(o.phone),10) = right(crm_digits(r.phone),10) and lower(trim(o.customer_name)) = lower(trim(r.customer_name)))
  where r.id = p_opp
$$;

create or replace function public.crm_client_ids(p_opp uuid) returns uuid[]
language plpgsql stable security definer set search_path to 'public' as $$
declare ids uuid[] := crm_client_base(p_opp); nx uuid; i int := 0;
begin
  loop
    select case when l.a = any(ids) then l.b else l.a end into nx from crm_client_links l
     where (l.a = any(ids)) <> (l.b = any(ids)) limit 1;
    exit when nx is null or i >= 20;
    ids := ids || crm_client_base(nx); i := i + 1; nx := null;
  end loop;
  return ids;
end $$;

create or replace function public.crm_client(action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare me crm_users := crm_me(); v_opp uuid := nullif(p->>'opp','')::uuid; ids uuid[]; ph text[]; em text[]; sm text[];
  r crm_opportunities; c crm_contacts; today date := (now() at time zone 'America/Los_Angeles')::date; v_other uuid;
begin
  select * into r from crm_opportunities where id = v_opp;
  if not found then raise exception 'Customer not found'; end if;
  ids := crm_client_ids(v_opp);

  if action = 'contacts' then null;
  elsif action = 'contact_save' then
    if nullif(trim(coalesce(p->>'name','')),'') is null then raise exception 'Type the contact''s name'; end if;
    if nullif(crm_digits(p->>'phone'),'') is null and nullif(trim(coalesce(p->>'email','')),'') is null then raise exception 'Add a phone number or an email'; end if;
    if nullif(crm_digits(p->>'phone'),'') is not null and length(crm_digits(p->>'phone')) < 10 then raise exception 'The phone number is too short'; end if;
    if nullif(trim(coalesce(p->>'email','')),'') is not null and trim(p->>'email') !~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[A-Za-z]{2,}$' then raise exception 'That email address is not valid'; end if;
    if nullif(p->>'id','') is not null then
      update crm_contacts set name=left(trim(p->>'name'),120), relation=nullif(left(trim(coalesce(p->>'relation','')),60),''), phone=nullif(left(trim(coalesce(p->>'phone','')),30),''),
        email=nullif(lower(left(trim(coalesce(p->>'email','')),160)),''), note=nullif(left(trim(coalesce(p->>'note','')),500),''), on_move=coalesce((p->>'on_move')::boolean,false), updated_at=now()
       where id=(p->>'id')::uuid and opp_id = any(ids) and not deleted returning * into c;
      if not found then raise exception 'This contact is not there any more'; end if;
    else
      if (select count(*) from crm_contacts where opp_id = any(ids) and not deleted) >= 20 then raise exception 'Up to 20 contacts per customer'; end if;
      insert into crm_contacts(opp_id,name,relation,phone,email,note,on_move,created_by) values (v_opp,left(trim(p->>'name'),120),nullif(left(trim(coalesce(p->>'relation','')),60),''),
        nullif(left(trim(coalesce(p->>'phone','')),30),''),nullif(lower(left(trim(coalesce(p->>'email','')),160)),''),nullif(left(trim(coalesce(p->>'note','')),500),''),coalesce((p->>'on_move')::boolean,false),me.name);
    end if;
  elsif action = 'contact_del' then
    update crm_contacts set deleted=true, updated_at=now() where id=(p->>'id')::uuid and opp_id = any(ids);
  elsif action = 'link' then
    v_other := (p->>'other')::uuid;
    if not exists (select 1 from crm_opportunities where id=v_other) then raise exception 'The other customer was not found'; end if;
    if not (v_other = any(ids)) then
      insert into crm_client_links(a,b,created_by) values (v_opp,v_other,me.name) on conflict do nothing;
      insert into crm_activities(opp_id,kind,body,created_by) select x, 'status', 'Customer profiles joined: #'||r.quote_number||' and #'||(select quote_number from crm_opportunities where id=v_other), me.name from unnest(array[v_opp,v_other]) x;
    end if;
    ids := crm_client_ids(v_opp);
  elsif action = 'unlink' then
    delete from crm_client_links where a=(p->>'a')::uuid and b=(p->>'b')::uuid and (a = any(ids) or b = any(ids));
    ids := crm_client_ids(v_opp);
  elsif action <> 'get' then raise exception 'Unknown action';
  end if;

  if action in ('contacts','contact_save','contact_del') then
    return jsonb_build_object('contacts', (select coalesce(jsonb_agg(to_jsonb(x)-'deleted' order by x.created_at),'[]') from crm_contacts x where x.opp_id = any(ids) and not x.deleted));
  end if;

  select array_agg(distinct right(crm_digits(o.phone),10)) filter (where length(crm_digits(o.phone))>=10),
         array_agg(distinct lower(trim(o.email))) filter (where o.email like '%@%.%'), array_agg(o.sm_opportunity_id) filter (where o.sm_opportunity_id is not null)
    into ph, em, sm from crm_opportunities o where o.id = any(ids);

  return jsonb_build_object('opp', v_opp, 'today', today,
   'name', r.customer_name, 'phone', r.phone, 'email', r.email,
   'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'q',o.quote_number,'st',o.status,'ls',o.lead_status,'sd',o.service_date,'tot',coalesce(o.actual_total,o.est_total),'paid',o.payments_total,
        'svc',o.service_type,'typ',o.move_type,'src',o.source,'rep',o.sales_rep,'from',concat_ws(' ',o.origin_city,o.origin_zip),'to',concat_ws(' ',o.dest_city,o.dest_zip),
        'faddr',o.origin_address,'taddr',o.dest_address,'created',o.created_at,'name',o.customer_name) order by o.created_at desc),'[]') from crm_opportunities o where o.id = any(ids)),
   'contacts', (select coalesce(jsonb_agg(to_jsonb(x)-'deleted' order by x.created_at),'[]') from crm_contacts x where x.opp_id = any(ids) and not x.deleted),
   'tickets', (select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'no',t.ticket_no,'name',t.name,'type',t.ticket_type,'st',t.status,'pr',t.priority,'who',t.assigned_to,'at',t.created_at) order by t.created_at desc),'[]') from crm_tickets t where t.opp_id = any(ids)),
   'claims', (select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'no',t.claim_no,'job',t.job_no,'type',coalesce(t.complaint_type,t.claim_type),'st',t.status,'req',t.amount_requested,'paid',t.amount_paid,'at',coalesce(t.opened_at,t.created_at::date)) order by t.created_at desc),'[]') from crm_claims t where t.opp_id = any(ids)),
   'storage', (select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'no',t.acct_no,'st',t.status,'mon',t.monthly_total,'in',t.date_in,'out',t.date_out,'wh',t.warehouse) order by t.created_at desc),'[]') from crm_storage_accounts t where t.opp_id = any(ids)),
   'ratings', (select coalesce(jsonb_agg(jsonb_build_object('r',t.rating,'c',t.comments,'src',t.source,'at',t.rated_at,'job',t.job_no) order by t.rated_at desc nulls last),'[]') from crm_ratings t where t.opp_id = any(ids)),
   'links', (select coalesce(jsonb_agg(jsonb_build_object('a',l.a,'b',l.b,'by',l.created_by,'at',l.created_at,'qa',(select quote_number from crm_opportunities where id=l.a),'qb',(select quote_number from crm_opportunities where id=l.b))),'[]') from crm_client_links l where l.a = any(ids) and l.b = any(ids)),
   'dups', (select coalesce(jsonb_agg(to_jsonb(d) order by d.sd desc nulls last),'[]') from (
        select distinct on (coalesce(o.sm_customer_id, lower(trim(o.customer_name))||right(crm_digits(o.phone),10), o.id::text)) o.id, o.quote_number q, o.customer_name as name, o.phone, o.email, o.status st, o.service_date sd,
          case when right(crm_digits(o.phone),10) = any(ph) then 'Same phone' else 'Same email' end why
        from crm_opportunities o where not (o.id = any(ids)) and (right(crm_digits(o.phone),10) = any(ph) or (em is not null and lower(trim(o.email)) = any(em)))
        order by coalesce(o.sm_customer_id, lower(trim(o.customer_name))||right(crm_digits(o.phone),10), o.id::text), o.created_at desc limit 12) d),
   'activity', (select coalesce(jsonb_agg(to_jsonb(z) order by z.at desc),'[]') from (select * from (
        (select a.created_at at, a.kind k, null::text dir, left(a.body,400) t, a.created_by who, a.opp_id opp, null::int dur from crm_activities a where a.opp_id = any(ids) and not a.deleted and a.kind <> 'task' order by a.created_at desc limit 60)
        union all
        (select e.started_at, case when e.channel='sms' then 'text' else e.channel end, lower(e.direction), left(coalesce(e.message_text,e.subject,e.result),400), e.rep_name, null, e.duration_sec from comm_events e
          where right(crm_digits(e.client_phone),10) = any(ph) order by e.started_at desc limit 60)
        union all
        (select s.at, s.kind, s.direction, left(coalesce(nullif(s.subject,'')||E'\n','')||coalesce(s.body_text,s.body,''),400), s.author, (select o.id from crm_opportunities o where o.sm_opportunity_id=s.opportunity_id limit 1), null from cust_sm_activity s
          where s.opportunity_id = any(sm) and s.kind in ('email','note','created') order by s.at desc limit 60)) u order by at desc limit 80) z));
end $$;
revoke all on function public.crm_client(text,jsonb), public.crm_client_ids(uuid), public.crm_client_base(uuid) from public, anon;
revoke all on function public.crm_client_ids(uuid), public.crm_client_base(uuid) from authenticated;
grant execute on function public.crm_client(text,jsonb) to authenticated;

-- company money pages are for the office, the same people who see Home
create or replace function public.crm_office_me() returns crm_users
language plpgsql stable security definer set search_path to 'public' as $$
declare me crm_users := crm_me();
begin
  if me.role !~* '^(admin|dispatcher|dispatch|office)$' then raise exception 'This page is for the office only'; end if;
  return me;
end $$;
revoke all on function public.crm_office_me() from public, anon, authenticated;

-- ===== revenue forecast and pacing, counted like Smart Moving: what is booked now + what last year added after the same date
create or replace function public.crm_pacing(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare me crm_users := crm_office_me(); today date := (now() at time zone 'America/Los_Angeles')::date; ly date; m0 date; sel date;
begin
  ly := (today - interval '1 year')::date; m0 := date_trunc('month', today)::date;
  sel := coalesce(date_trunc('month', nullif(p->>'month','')::date)::date, m0);
  return jsonb_build_object('today', today, 'sel', sel,
   'months', (select jsonb_agg(jsonb_build_object('m',m,'past',m < m0,'n',a.n,'amt',a.amt,'ly_n',b.n0,'ly_amt',b.a0,'ly_end_n',b.n1,'ly_end',b.a1) order by m)
      from (select (m0 + make_interval(months => g))::date m from generate_series(-3,6) g) s
      cross join lateral (select count(*) n, coalesce(sum(coalesce(actual_total,est_total)),0)::numeric(12,0) amt from crm_opportunities
          where status in ('booked','completed','closed') and service_date >= m and service_date < m + interval '1 month') a
      cross join lateral (select count(*) filter (where booked_at <= ly) n0, coalesce(sum(coalesce(actual_total,est_total)) filter (where booked_at <= ly),0)::numeric(12,0) a0,
            count(*) n1, coalesce(sum(coalesce(actual_total,est_total)),0)::numeric(12,0) a1 from crm_opportunities
          where status in ('booked','completed','closed') and service_date >= m - interval '1 year' and service_date < m - interval '11 months') b),
   'years', (select jsonb_agg(jsonb_build_object('y',y,'n',n,'amt',amt,'n_td',ntd,'amt_td',atd) order by y) from (
        select extract(year from service_date)::int y, count(*) n, coalesce(sum(coalesce(actual_total,est_total)),0)::numeric(12,0) amt,
          count(*) filter (where to_char(service_date,'MMDD') <= to_char(today,'MMDD')) ntd,
          coalesce(sum(coalesce(actual_total,est_total)) filter (where to_char(service_date,'MMDD') <= to_char(today,'MMDD')),0)::numeric(12,0) atd
        from crm_opportunities where status in ('booked','completed','closed') and service_date >= date_trunc('year',today) - interval '3 years' and service_date < date_trunc('year',today) + interval '1 year' group by 1) x),
   -- running total booked for the chosen month, by booking date; d = days from the first of the month
   'curve', (select jsonb_agg(jsonb_build_object('d',d,'ty',case when sel + d <= today then (select coalesce(sum(coalesce(actual_total,est_total)),0)::numeric(12,0) from crm_opportunities
              where status in ('booked','completed','closed') and service_date >= sel and service_date < sel + interval '1 month' and booked_at <= sel + d) end,
            'ly',(select coalesce(sum(coalesce(actual_total,est_total)),0)::numeric(12,0) from crm_opportunities
              where status in ('booked','completed','closed') and service_date >= sel - interval '1 year' and service_date < sel - interval '11 months' and booked_at <= (sel - interval '1 year')::date + d)) order by d)
        from generate_series(-60, ((sel + interval '1 month')::date - sel) - 1, 3) d));
end $$;

-- ===== morning briefing
create or replace function public.crm_briefing_data() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare today date := (now() at time zone 'America/Los_Angeles')::date; wk date; na jsonb := crm_needs_attention('{}'::jsonb);
begin
  wk := date_trunc('week', today)::date;
  return jsonb_build_object('today', today, 'now', now(),
   'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'q',o.quote_number,'cust',o.customer_name,'sd',o.service_date,'svc',coalesce(o.service_type,o.move_type),'size',o.move_size,'from',concat_ws(' ',o.origin_city,o.origin_zip),'to',concat_ws(' ',o.dest_city,o.dest_zip),
        'win',o.extra->>'arrival_window','start',b.st,'amt',coalesce(o.actual_total,o.est_total),'paid',o.payments_total,'rep',o.sales_rep,'st',o.status,
        'crew',coalesce(b.crew,nullif(trim(o.crew_names),'')),'trucks',coalesce(b.trucks,nullif(trim(o.truck_names),''))) order by o.service_date, b.st nulls last, o.quote_number),'[]')
      from crm_opportunities o left join lateral (
        select (j.value->>'st')::numeric st,
          (select string_agg(coalesce(dr.name,'?'),', ') from (select x from jsonb_array_elements_text(coalesce(s.v->'fm','[]')) x union all select x from jsonb_array_elements_text(coalesce(s.v->'dr','[]')) x union all select x from jsonb_array_elements_text(coalesce(s.v->'mb','[]')) x) q left join crm_dispatch_resources dr on dr.id::text=q.x) crew,
          (select string_agg(coalesce(dr.name,'?'),', ') from jsonb_array_elements_text(coalesce(s.v->'tr','[]')) q(x) left join crm_dispatch_resources dr on dr.id::text=q.x) trucks
        from crm_dispatch_days d cross join lateral jsonb_each(case when jsonb_typeof(d.jobs)='object' then d.jobs else '{}' end) j
        left join lateral (select x v from jsonb_array_elements(case when jsonb_typeof(d.slots)='array' then d.slots else '[]' end) x where x->>'id'=j.value->>'slot' limit 1) s on true
        where d.day=o.service_date and j.value->>'opp'=o.id::text limit 1) b on true
      where o.status in ('booked','completed','closed') and o.service_date between today and today+1),
   'week', (select jsonb_build_object('n',count(*),'amt',coalesce(sum(coalesce(actual_total,est_total)),0),'from',wk,'to',wk+6) from crm_opportunities where status in ('booked','completed','closed') and service_date between wk and wk+6),
   'unpublished', (select coalesce(jsonb_agg(jsonb_build_object('day',x.sd,'n',x.n) order by x.sd),'[]') from (select service_date sd, count(*) n from crm_opportunities where status='booked' and service_date between today and today+7 group by 1) x
        left join crm_dispatch_days d on d.day=x.sd where d.published_at is null),
   'new_leads', (select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'q',x.quote_number,'cust',x.customer_name,'sd',x.service_date,'src',x.source,'rep',x.sales_rep,'at',x.created_at) order by x.created_at desc),'[]')
        from (select * from crm_opportunities where (created_at at time zone 'America/Los_Angeles')::date >= today-1 and status in ('lead','opportunity','booked') order by created_at desc limit 40) x),
   'booked_y', (select jsonb_build_object('n',count(*),'amt',coalesce(sum(est_total),0)) from crm_opportunities where booked_at = today-1 and status in ('booked','completed','closed')),
   'due_today', (select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'q',o.quote_number,'cust',o.customer_name,'title',coalesce(a.title,a.body),'who',coalesce(a.assigned_to,o.sales_rep),'at',a.due_ts) order by a.due_ts nulls last),'[]')
        from crm_activities a join crm_opportunities o on o.id=a.opp_id where a.due_at = today and not coalesce(a.done,false) and not coalesce(a.deleted,false) and o.status not in ('lost','bad_lead','cancelled')),
   'cust_unconf', na->'cust_unconf', 'crew_unconf', na->'crew_unconf', 'no_crew', na->'no_crew', 'balance', na->'balance', 'no_deposit', na->'no_deposit', 'followups', na->'followups', 'holds', na->'holds');
end $$;
revoke all on function public.crm_briefing_data() from public, anon, authenticated;

create or replace function public.crm_briefing_html(b jsonb) returns text
language plpgsql stable security definer set search_path to 'public' as $$
declare h text; j jsonb; e text; td date := (b->>'today')::date; n0 int; amt numeric; fn text := 'https://booking.elitefurnituremoving.com/';
begin
  select count(*), coalesce(sum((x->>'amt')::numeric),0) into n0, amt from jsonb_array_elements(b->'jobs') x where (x->>'sd')::date = td;
  h := '<div style="background:#f3f5f4;padding:20px 10px;font-family:Arial,Helvetica,sans-serif;color:#1c2b22"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" cellpadding="0" cellspacing="0" style="max-width:640px;width:100%;background:#fff;border-radius:8px"><tr><td style="padding:22px 26px">'
    ||'<div style="font-size:20px;font-weight:bold">Morning Briefing</div><div style="color:#5b6b62;margin:2px 0 16px">'||to_char(td,'FMDay, FMMonth FMDD, YYYY')||'</div>'
    ||'<p style="font-size:15px;margin:0 0 14px"><b>'||n0||'</b> job'||case when n0=1 then '' else 's' end||' today, $'||to_char(amt,'FM999,999,990')||' booked for today. This week: <b>'||(b->'week'->>'n')||'</b> jobs, $'||to_char((b->'week'->>'amt')::numeric,'FM999,999,990')||'.</p>';
  for j in select x from jsonb_array_elements(b->'jobs') x loop
    e := replace(replace(coalesce(j->>'cust','(no name)'),'&','&amp;'),'<','&lt;');
    h := h||'<div style="border-top:1px solid #e3e9e5;padding:9px 0;font-size:14px"><b>'||case when (j->>'sd')::date=td then 'Today' else 'Tomorrow' end||' #'||(j->>'q')||' '||e||'</b> $'||to_char(coalesce((j->>'amt')::numeric,0),'FM999,999,990')
      ||'<br><span style="color:#5b6b62">'||replace(replace(concat_ws(' to ',nullif(j->>'from',''),nullif(j->>'to','')),'&','&amp;'),'<','&lt;')||'</span><br>'
      ||case when nullif(j->>'crew','') is null then '<span style="color:#b3261e">No crew assigned</span>' else 'Crew: '||replace(replace(j->>'crew','&','&amp;'),'<','&lt;') end
      ||case when nullif(j->>'trucks','') is null then '' else ' &middot; '||replace(replace(j->>'trucks','&','&amp;'),'<','&lt;') end||'</div>';
  end loop;
  h := h||'<div style="border-top:1px solid #e3e9e5;margin-top:6px;padding-top:12px;font-size:14px;line-height:1.8">'
    ||'Customers not confirmed (today, tomorrow): <b>'||jsonb_array_length(b->'cust_unconf')||'</b><br>'
    ||'Crew not confirmed: <b>'||jsonb_array_length(b->'crew_unconf')||'</b><br>'
    ||'Days with jobs but dispatch not published: <b>'||jsonb_array_length(b->'unpublished')||'</b><br>'
    ||'Follow-ups due today: <b>'||jsonb_array_length(b->'due_today')||'</b>, overdue: <b>'||jsonb_array_length(b->'followups')||'</b><br>'
    ||'New leads since yesterday: <b>'||jsonb_array_length(b->'new_leads')||'</b><br>'
    ||'Balances due (last 60 days): <b>'||jsonb_array_length(b->'balance')||'</b>, $'||to_char(coalesce((select sum((x->>'amt')::numeric) from jsonb_array_elements(b->'balance') x),0),'FM999,999,990')||'<br>'
    ||'Booked without a deposit (14 days): <b>'||jsonb_array_length(b->'no_deposit')||'</b></div>'
    ||'<p style="margin:18px 0 4px"><a href="'||fn||'#briefing" style="background:#1f7a3d;color:#fff;text-decoration:none;padding:10px 18px;border-radius:5px;font-size:14px">Open the briefing</a></p></td></tr></table></td></tr></table></div>';
  return h;
end $$;
revoke all on function public.crm_briefing_html(jsonb) from public, anon, authenticated;

create or replace function public.crm_briefing(action text default 'get', p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare me crm_users := crm_office_me(); s jsonb; r jsonb; em text; x text;
begin
  s := coalesce((select value from crm_settings where key='briefing'),'{"on":false,"time":"06:00","to":[]}'::jsonb);
  if action = 'get' then return crm_briefing_data() || jsonb_build_object('settings', case when me.role='admin' then s end, 'me_email', me.email);
  end if;
  if me.role <> 'admin' then raise exception 'Only an admin can change the briefing email'; end if;
  if action = 'save' then
    if jsonb_typeof(p->'to') <> 'array' or jsonb_array_length(p->'to') > 10 then raise exception 'Add up to 10 email addresses'; end if;
    for x in select jsonb_array_elements_text(p->'to') loop
      if x !~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[A-Za-z]{2,}$' then raise exception '% is not a valid email address', x; end if;
    end loop;
    if coalesce((p->>'on')::boolean,false) and jsonb_array_length(p->'to') = 0 then raise exception 'Add who gets the email'; end if;
    if coalesce(p->>'time','') !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'Choose a time'; end if;
    s := s || jsonb_build_object('on',coalesce((p->>'on')::boolean,false),'time',p->>'time','to',p->'to');
    insert into crm_settings(key,value,updated_at) values ('briefing',s,now()) on conflict (key) do update set value=excluded.value, updated_at=now();
    return s;
  elsif action = 'send_me' then
    em := me.email; if em is null then raise exception 'Your login has no email'; end if;
    r := crm_mail_call(jsonb_build_object('to',em,'subject','Morning Briefing','html',crm_briefing_html(crm_briefing_data())));
    if not coalesce((r->>'ok')::boolean,false) then raise exception 'The email was not sent: %', coalesce(r->>'error','no answer'); end if;
    return jsonb_build_object('ok',true,'to',em);
  end if;
  raise exception 'Unknown action';
end $$;

-- runs every 15 minutes; sends once a day after the chosen Pacific time, only when switched on
create or replace function public.crm_briefing_tick() returns text
language plpgsql security definer set search_path to 'public' as $$
declare s jsonb; r jsonb; la timestamp := now() at time zone 'America/Los_Angeles'; tos text;
begin
  select value into s from crm_settings where key='briefing' for update;
  if s is null or not coalesce((s->>'on')::boolean,false) then return 'off'; end if;
  if la < la::date + (s->>'time')::time or la > la::date + (s->>'time')::time + interval '3 hours' or s->>'last' = la::date::text then return 'not due'; end if;
  select string_agg(x,',') into tos from jsonb_array_elements_text(s->'to') x;
  if tos is null then return 'nobody to send to'; end if;
  r := crm_mail_call(jsonb_build_object('to',tos,'subject','Morning Briefing - '||to_char(la,'Mon FMDD'),'html',crm_briefing_html(crm_briefing_data())));
  update crm_settings set value = s || jsonb_build_object('last',la::date::text,'result',case when coalesce((r->>'ok')::boolean,false) then 'Sent' else coalesce(r->>'error','Not sent') end), updated_at=now() where key='briefing';
  return coalesce(r->>'ok','false');
end $$;
revoke all on function public.crm_briefing_tick() from public, anon, authenticated;
revoke all on function public.crm_briefing(text,jsonb), public.crm_pacing(jsonb) from public, anon;
grant execute on function public.crm_briefing(text,jsonb), public.crm_pacing(jsonb) to authenticated;
select cron.schedule('crm-briefing-email','*/15 * * * *','select public.crm_briefing_tick()');

-- ===== patches to two existing functions (text replace, stops if the anchor is not found exactly once)
do $do$
declare d text; o text; n text; k int;
begin
  select replace(pg_get_functiondef(oid),chr(13),'') into d from pg_proc where oid='public.crm_api(text,jsonb)'::regprocedure;
  insert into crm_settings(key,value,updated_at) values ('__backup_smgaps_20261226', jsonb_build_object('crm_api',d,'crm_crew_job',pg_get_functiondef('public.crm_crew_job(crm_opportunities,text)'::regprocedure)), now()) on conflict (key) do nothing;
  -- 1. files on the email: only this job's own files in crm-files
  o := E'''text'', p->>''body'')));\n      if not coalesce((j->>''ok'')::boolean,false) then raise exception ''The email was not sent: %''';
  k := (length(d)-length(replace(d,o,'')))/length(o); if k <> 1 then raise exception 'crm_api anchor 1 found % times', k; end if;
  d := replace(d,o,replace(o,'p->>''body'')));','p->>''body'', ''attachments'', case when jsonb_typeof(p->''files'')=''array'' and jsonb_array_length(p->''files'')>0 then p->''files'' end)));'));
  o := E'if length(coalesce(p->>''body'','''')) > 20000 then raise exception ''This email is too long''; end if;';
  k := (length(d)-length(replace(d,o,'')))/length(o); if k <> 1 then raise exception 'crm_api anchor 2 found % times', k; end if;
  d := replace(d,o,o||E'\n    if jsonb_typeof(p->''files'')=''array'' and (jsonb_array_length(p->''files'') > 10 or exists (select 1 from jsonb_array_elements(p->''files'') f where coalesce(f->>''path'','''') not like r.quote_number||''/%'' or f->>''path'' like ''%..%'')) then raise exception ''These files do not belong to this job''; end if;');
  o := E'||E''\\n\\n''||(p->>''body''), me.name);\n      update crm_opportunities set updated_at = now()';
  k := (length(d)-length(replace(d,o,'')))/length(o); if k <> 1 then raise exception 'crm_api anchor 3 found % times', k; end if;
  d := replace(d,o,replace(o,'||(p->>''body''), me.name)','||(p->>''body'')||coalesce(E''\n\nAttached: ''||(select string_agg(f->>''name'','', '') from jsonb_array_elements(case when jsonb_typeof(p->''files'')=''array'' then p->''files'' else ''[]''::jsonb end) f),''''), me.name)'));
  execute d;
  -- 2. contacts marked "on moving day" for the crew, once the job is unlocked
  select replace(pg_get_functiondef('public.crm_crew_job(crm_opportunities,text)'::regprocedure),chr(13),'') into d;
  o := '''phone'', case when u.open then r.phone end,';
  k := (length(d)-length(replace(d,o,'')))/length(o); if k <> 1 then raise exception 'crm_crew_job anchor found % times', k; end if;
  d := replace(d,o,o||E'\n    ''contacts'', case when u.open then (select jsonb_agg(jsonb_build_object(''name'',c.name,''relation'',c.relation,''phone'',c.phone) order by c.created_at) from crm_contacts c where c.opp_id = any(crm_client_ids(r.id)) and c.on_move and c.phone is not null and not c.deleted) end,');
  execute d;
end $do$;

-- ===== the estimate exactly as it was when it was sent (Daniel, Dec 26 2026): kept for the Sales tab
create table if not exists public.crm_estimate_sent(
  id bigint generated always as identity primary key, activity_id uuid unique, opp_id uuid not null references public.crm_opportunities(id) on delete cascade,
  at timestamptz not null default now(), kind text, total numeric, payload jsonb not null);
create index if not exists crm_estimate_sent_opp on public.crm_estimate_sent(opp_id, at desc);
alter table public.crm_estimate_sent enable row level security;
revoke all on public.crm_estimate_sent from anon, authenticated;

create or replace function public.crm_estimate_sent_keep() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare r crm_opportunities;
begin
  if new.kind in ('email','text') and (new.body like 'Estimate emailed to %' or new.body ~ '\?e=[0-9a-f-]{36}(?![0-9a-f-]|&d=)') then
    begin
      select * into r from crm_opportunities where id = new.opp_id;
      if r.estimate is not null then
        insert into crm_estimate_sent(activity_id,opp_id,at,kind,total,payload) values (new.id,r.id,new.created_at,new.kind,r.est_total,crm_portal_payload(r) - 'job_docs') on conflict (activity_id) do nothing;
      end if;
    exception when others then raise warning 'estimate copy not kept: %', sqlerrm; -- never stops the email or text itself
    end;
  end if;
  return new;
end $$;
revoke all on function public.crm_estimate_sent_keep() from public, anon, authenticated;
drop trigger if exists crm_estimate_sent_keep on public.crm_activities;
create trigger crm_estimate_sent_keep after insert on public.crm_activities for each row execute function public.crm_estimate_sent_keep();

create or replace function public.crm_estimate_shown(p jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare me crm_users := crm_me(); r crm_opportunities; s crm_estimate_sent; smd timestamptz;
begin
  select * into r from crm_opportunities where id = (p->>'opp')::uuid;
  if not found then raise exception 'Record not found'; end if;
  select * into s from crm_estimate_sent x where x.opp_id = r.id and (nullif(p->>'id','') is null or x.id = (p->>'id')::bigint) order by x.at desc limit 1;
  if s.id is null then select max(a.at) into smd from cust_sm_activity a where a.opportunity_id = r.sm_opportunity_id and a.kind='edited' and a.body like 'Quote sent to customer%'; end if;
  return jsonb_build_object('token', r.portal_token, 'viewed_at', r.viewed_at, 'signed_at', r.signed_at, 'now_total', r.est_total,
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'at',x.at,'kind',x.kind,'total',x.total,'act',x.activity_id) order by x.at desc),'[]') from crm_estimate_sent x where x.opp_id = r.id),
    'id', s.id, 'at', coalesce(s.at, r.sent_at, smd), 'kept', s.id is not null, 'sm', s.id is null and r.sent_at is null and smd is not null,
    'payload', case when s.id is not null then s.payload when r.estimate is not null and coalesce(r.sent_at, smd) is not null then crm_portal_payload(r) - 'job_docs' end);
end $$;
revoke all on function public.crm_estimate_shown(jsonb) from public, anon;
grant execute on function public.crm_estimate_shown(jsonb) to authenticated;
