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
  v_br text[]; td date; tk int; wk date; mo date; mo_end date; act text := coalesce(p->>'action','sum'); v_k text := p->>'key';
  r jsonb; hist jsonb;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select exists(select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
      and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) into ok;
  if not ok then raise exception 'No access'; end if;

  select array_agg(x) into v_br from jsonb_array_elements_text(coalesce(p->'branches','[]'::jsonb)) x;
  if v_br is not null and array_length(v_br,1) is null then v_br := null; end if;
  td := coalesce(nullif(p->>'today','')::date, (now() at time zone 'America/Los_Angeles')::date);
  tk := to_char(td,'YYYYMMDD')::int;
  wk := td - extract(dow from td)::int;            -- SM weeks start on Sunday
  mo := date_trunc('month', td)::date; mo_end := (mo + interval '1 month - 1 day')::date;

  -- read the small cache tables that crm_home_refresh keeps (see 20261212233000_crm_home_cache.sql)
  create temp table if not exists _hs_o (q int primary key, crm_id text, st int, br text, cust text, sd date, svc text,
     sp text, src text, est numeric, com numeric, otype int, created timestamptz) on commit drop;
  truncate _hs_o;
  insert into _hs_o select q, crm_id, st, br, cust, sd, svc, sp, src, est, com, otype, created
  from crm_home_o where (v_br is null or br = any(v_br));

  create temp table if not exists _hs_ev (q int, k text, d date, at timestamptz) on commit drop;
  truncate _hs_ev;
  insert into _hs_ev
  select e.q, e.k, (e.at at time zone 'America/Los_Angeles')::date, e.at
  from crm_home_ev e join _hs_o o on o.q=e.q
  where (e.k<>'booked' or o.st in (4,10,11)) and (e.k<>'cancel' or o.st=20) and (e.k<>'comm' or o.st in (0,1,3));

  create temp table if not exists _hs_j (q int, jn text, d date, d2 date, fin boolean, amt numeric, typ text) on commit drop;
  truncate _hs_j;
  insert into _hs_j select j.q, j.jn, j.d, j.d2, j.fin, j.amt, j.typ
  from crm_home_j j join crm_home_o c on c.q=j.q and j.run=c.jrun join _hs_o o on o.q=j.q;
  analyze _hs_o; analyze _hs_ev; analyze _hs_j;

  if act = 'sum' then
    select data into hist from sm_reference where kind='smh' and key='revenue_hist';
    select jsonb_build_object(
      'today', td, 'week', wk, 'month', mo,
      'moves', (select jsonb_build_object('n',count(*),'amt',coalesce(sum(com),0)) from _hs_o where st in (4,10,11) and sd between mo and mo_end),
      'jobs_today', (select count(*) from _hs_o o where st in (4,10,11) and (sd = td or exists(select 1 from _hs_j j where j.q=o.q and (j.d=td or (j.d<=td and j.d2>=td))))),
      'not_booked', (select jsonb_build_object('n',count(*),'amt',coalesce(sum(est),0)) from _hs_o where st=3 and sd between mo and mo_end),
      'act', (select jsonb_object_agg(kk, a) from (select kk, jsonb_build_array(
                 count(ev.q) filter (where ev.d=td), count(ev.q) filter (where ev.d>=wk), count(ev.q) filter (where ev.d>=mo)) a
              from unnest(array['lead','quote','booked','cancel']) kk left join _hs_ev ev on ev.k=kk and ev.d>=least(wk,mo) group by kk) za),
      'open', jsonb_build_object(
        'unassigned', (select count(*) from _hs_o where st in (0,1,3) and sp is null),
        'new_leads', (select count(*) from _hs_o where st=0),
        'accepted', (select count(*) from _hs_o o join sm_opp_extra e on e.quote_number=o.q where o.st in (1,3) and (e.info->>'signedAt' is not null or e.info->>'accepted' is not null)),
        'stale', (select count(*) from _hs_o o where st in (1,3) and (sd is null or sd>=td)
                    and not exists(select 1 from _hs_ev ev where ev.q=o.q and ev.k='comm' and ev.at > now()-interval '2 days')
                    and not exists(select 1 from sm_sales_extra x, jsonb_array_elements(coalesce(x.followups,'[]')) f where x.quote_number=o.q and coalesce((f->>'done')::int,0)=0 and (f->>'due')::timestamptz>now())),
        'tickets', (select count(*) from crm_tickets t left join _hs_o o on o.q = nullif(split_part(t.job_no,'-',1),'')::int
                    where coalesce(t.status,'') !~* 'complet' and t.source = 'Smart Moving' and o.q is not null),
        'inventory', (select count(*) from crm_home_o where inv and (v_br is null or br = any(v_br)))),
      'leaders', (select coalesce(jsonb_agg(x order by x->>'amt' desc),'[]') from (select jsonb_build_object('name',coalesce(o.sp,'Unassigned'),'n',count(*),'amt',sum(o.com)) x
                   from _hs_o o join _hs_ev ev on ev.q=o.q and ev.k='booked' and ev.d>=mo group by o.sp) z),
      'sources', (select coalesce(jsonb_agg(x),'[]') from (select jsonb_build_object('name',coalesce(o.src,'None'),'n',count(*),'amt',sum(o.com)) x
                   from _hs_o o join _hs_ev ev on ev.q=o.q and ev.k='booked' and ev.d>=mo group by o.src order by sum(o.com) desc limit 5) z),
      'rev12', (select jsonb_agg(jsonb_build_object('ym',to_char(m,'YYYY-MM'),'amt',
                  case when m < date '2026-09-01' and hist is not null then
                    (select coalesce(sum((hist->b->>to_char(m,'YYYY-MM'))::numeric),0) from jsonb_object_keys(hist) b where v_br is null or b = any(v_br))
                  else (select coalesce(sum(amt),0) from _hs_j where fin and date_trunc('month',d)=m) end) order by m)
                from generate_series(mo - interval '12 months', mo, interval '1 month') m),
      'rev30', (select jsonb_agg(jsonb_build_object('d',dd::date,'amt',(select coalesce(sum(amt),0) from _hs_j where fin and d=dd::date)) order by dd)
                from generate_series(td - 29, td, interval '1 day') dd),
      'asof', (select v from crm_home_state where k='last')
    ) into r;
    return r;
  end if;

  -- drill-down lists: rows for the pop-up tables
  if act = 'list' then
    if v_k = 'moves' then
      select coalesce(jsonb_agg(jsonb_build_object('q',q,'id',crm_id,'status',st,'cust',cust,'sd',sd,'jobs',(select count(*) from _hs_j j where j.q=o.q),'br',br,'amt',com) order by sd, q),'[]') into r
      from _hs_o o where st in (4,10,11) and sd between mo and mo_end;
    elsif v_k = 'jobs_today' then
      select coalesce(jsonb_agg(jsonb_build_object('q',o.q,'jn',coalesce(j.jn,o.q||'-1'),'id',crm_id,'status',st,'cust',cust,'svc',svc,'d',coalesce(j.d,sd),'d2',coalesce(j.d2,j.d,sd))),'[]') into r
      from _hs_o o left join _hs_j j on j.q=o.q and (j.d=td or (j.d<=td and j.d2>=td))
      where o.st in (4,10,11) and (o.sd=td or j.q is not null);
    elsif v_k = 'not_booked' then
      select coalesce(jsonb_agg(jsonb_build_object('q',q,'id',crm_id,'status',st,'cust',cust,'sd',sd,'jobs',greatest(1,(select count(*) from _hs_j j where j.q=o.q)),'amt',est) order by sd, q),'[]') into r
      from _hs_o o where st=3 and sd between mo and mo_end;
    elsif v_k = 'avg' then
      select coalesce(jsonb_agg(jsonb_build_object('q',q,'id',crm_id,'status',st,'cust',cust,'sd',sd,'amt',case when st=3 then est else com end) order by sd, q),'[]') into r
      from _hs_o o where (st in (4,10,11) or st=3) and sd between mo and mo_end;
    elsif v_k in ('lead','quote','booked','cancel') then
      select coalesce(jsonb_agg(jsonb_build_object('q',o.q,'id',crm_id,'status',st,'cust',cust,'svc',svc,'sd',sd,'amt',com,'at',ev.at) order by ev.at desc),'[]') into r
      from _hs_ev ev join _hs_o o on o.q=ev.q
      where ev.k=v_k and ev.d >= case p->>'per' when 'day' then td when 'week' then wk else mo end;
    elsif v_k = 'unassigned' then
      select coalesce(jsonb_agg(jsonb_build_object('q',q,'id',crm_id,'status',st,'cust',cust,'sd',sd,'br',br,'otype',otype,'src',src,'created',created) order by created desc),'[]') into r
      from _hs_o where st in (0,1,3) and sp is null;
    elsif v_k = 'new_leads' then
      select coalesce(jsonb_agg(jsonb_build_object('q',q,'id',crm_id,'status',st,'cust',cust,'sp',sp,'sd',sd,'br',br,'otype',otype,'src',src,'created',created) order by created desc),'[]') into r
      from _hs_o where st=0;
    elsif v_k = 'accepted' then
      select coalesce(jsonb_agg(jsonb_build_object('q',o.q,'id',crm_id,'status',st,'cust',cust,'svc',svc,'sd',sd,'at',coalesce(e.info->>'signedAt',e.info->>'accepted'))),'[]') into r
      from _hs_o o join sm_opp_extra e on e.quote_number=o.q where o.st in (1,3) and (e.info->>'signedAt' is not null or e.info->>'accepted' is not null);
    elsif v_k = 'stale' then
      select coalesce(jsonb_agg(jsonb_build_object('q',o.q,'id',crm_id,'status',st,'cust',cust,'svc',svc,'sd',sd,'at',(select max(ev.at) from _hs_ev ev where ev.q=o.q and ev.k='comm')) order by (select max(ev.at) from _hs_ev ev where ev.q=o.q and ev.k='comm') nulls first),'[]') into r
      from _hs_o o where st in (1,3) and (sd is null or sd>=td)
        and not exists(select 1 from _hs_ev ev where ev.q=o.q and ev.k='comm' and ev.at > now()-interval '2 days')
        and not exists(select 1 from sm_sales_extra x, jsonb_array_elements(coalesce(x.followups,'[]')) f where x.quote_number=o.q and coalesce((f->>'done')::int,0)=0 and (f->>'due')::timestamptz>now());
    elsif v_k = 'tickets' then
      select coalesce(jsonb_agg(jsonb_build_object('tid',t.id,'q',o.q,'id',o.crm_id,'jn',t.job_no,'status',t.status,'name',t.name,'cust',coalesce(t.customer_name,o.cust),'type',t.ticket_type,
               'created',t.created_at,'priority',t.priority,'assigned',t.assigned_to,'last',t.last_activity_at,'fu',t.follow_up_at) order by t.created_at desc),'[]') into r
      from crm_tickets t left join _hs_o o on o.q = nullif(split_part(t.job_no,'-',1),'')::int
      where coalesce(t.status,'') !~* 'complet' and t.source = 'Smart Moving' and o.q is not null;
    elsif v_k = 'inventory' then
      select coalesce(jsonb_agg(jsonb_build_object('q',l.quote_number,'id',c.id,'status',l.status,'cust',l.name,'svc',l.svc_type,'sd',l.service_date,'at',null) order by l.quote_number desc),'[]') into r
      from sm_opp_list l left join crm_opportunities c on c.quote_number=l.quote_number where l.flags && array['inv'] and (v_br is null or l.branch = any(v_br));
    elsif v_k = 'leader' or v_k = 'source' then
      select coalesce(jsonb_agg(jsonb_build_object('q',o.q,'id',crm_id,'status',st,'cust',cust,'svc',svc,'sd',sd,'amt',com,'at',ev.at) order by ev.at desc),'[]') into r
      from _hs_o o join _hs_ev ev on ev.q=o.q and ev.k='booked' and ev.d>=mo
      where (v_k='leader' and coalesce(o.sp,'Unassigned') = p->>'name') or (v_k='source' and coalesce(o.src,'None') = p->>'name');
    elsif v_k = 'rev_month' or v_k = 'rev_day' then
      select coalesce(jsonb_agg(jsonb_build_object('q',o.q,'id',crm_id,'jn',j.jn,'status',st,'cust',cust,'svc',coalesce(j.typ,svc),'d',j.d,'amt',j.amt) order by j.d, j.jn),'[]') into r
      from _hs_j j join _hs_o o on o.q=j.q
      where j.fin and ((v_k='rev_month' and date_trunc('month',j.d) = (p->>'ym'||'-01')::date) or (v_k='rev_day' and j.d=(p->>'d')::date));
    else
      raise exception 'Unknown list %', v_k;
    end if;
    return jsonb_build_object('rows', r);
  end if;
  raise exception 'Unknown action %', act;
end $fn$;
grant execute on function public.crm_home_sm(jsonb) to authenticated;
