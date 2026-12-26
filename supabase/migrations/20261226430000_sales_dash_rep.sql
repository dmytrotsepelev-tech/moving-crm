-- Sales > Dashboard for one salesperson (SmartMoving's "Salesperson:" filter). Read only.
-- Calls and texts carry no salesperson, so they count when the customer's phone is on one of that person's jobs.
create or replace function public.crm_sales_dash_rep(p jsonb)
returns jsonb language plpgsql stable security definer set search_path to 'public','extensions' as $f$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  v_rep text := nullif(p->>'rep',''); v_br text[]; today date := (now() at time zone 'America/Los_Angeles')::date;
  mo date; res jsonb; won text[] := array['booked','completed','closed'];
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  if not exists(select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) then raise exception 'No access'; end if;
  if v_rep is null then raise exception 'Pick a salesperson'; end if;
  select array_agg(x) into v_br from jsonb_array_elements_text(coalesce(p->'branches','[]'::jsonb)) x;
  mo := date_trunc('month',today)::date;
  with o as (select * from crm_opportunities where sales_rep = v_rep),
  h as (select * from crm_home_o where sp = v_rep and (v_br is null or br = any(v_br)) and sd between mo and (mo + interval '1 month - 1 day')::date),
  ph as (select distinct right(crm_digits(phone),10) d from o where length(crm_digits(phone)) >= 10),
  u as (
    select a.kind k,(a.created_at at time zone 'America/Los_Angeles')::date d from crm_activities a join o on o.id=a.opp_id
      where a.kind in ('call','text','email') and not a.deleted and a.created_at > now()-interval '31 days'
    union all
    select case c.channel when 'call' then 'call' else 'text' end,(c.started_at at time zone 'America/Los_Angeles')::date
      from comm_events c join ph on ph.d = right(crm_digits(c.client_phone),10)
      where c.direction='Outbound' and c.channel in ('call','sms') and c.started_at > now()-interval '31 days'
    union all
    select 'quote',(sent_at at time zone 'America/Los_Angeles')::date from o where sent_at > now()-interval '31 days')
  select jsonb_build_object(
    'month',(select jsonb_build_object(
        'moves_n',(select count(*) from h where st in (4,10,11)),'moves_amt',(select coalesce(sum(com),0) from h where st in (4,10,11)),
        'open_n',(select count(*) from h where st=3),'open_amt',(select coalesce(sum(est),0) from h where st=3),
        'booked_n',count(*) filter (where status=any(won) and (booked_at at time zone 'America/Los_Angeles')::date >= mo),
        'booked_amt',coalesce(sum(est_total) filter (where status=any(won) and (booked_at at time zone 'America/Los_Angeles')::date >= mo),0),
        'new_leads',count(*) filter (where status='lead' and coalesce(trim(lead_status),'') ~* '^(new lead)?$'),
        'stale',count(*) filter (where status='opportunity' and updated_at < now()-interval '7 days'),
        'accepted',count(*) filter (where signed_at is not null and status in ('lead','opportunity'))) from o),
    'followups_due',(select count(*) from crm_activities a join o on o.id=a.opp_id where a.kind='task' and not a.done and not a.deleted and a.due_at <= today),
    'actions',coalesce((select jsonb_object_agg(k,jsonb_build_array(t,w,m)) from (select k,count(*) filter (where d=today) t,count(*) filter (where d>today-7) w,count(*) filter (where d>today-30) m from u group by k) x),'{}'::jsonb),
    'revenue_30',(select jsonb_agg(jsonb_build_object('d',g::date,'amt',coalesce(s.amt,0)) order by g) from generate_series(today-29,today,interval '1 day') g
        left join (select service_date sd,sum(coalesce(actual_total,est_total)) amt from o where status=any(won) and service_date between today-29 and today group by 1) s on s.sd=g::date),
    'top_sources',coalesce((select jsonb_agg(to_jsonb(x) order by x.n desc) from (select coalesce(source,'(none)') source,count(*) n,count(*) filter (where status=any(won)) booked from o
        where (created_at at time zone 'America/Los_Angeles')::date >= mo group by 1 order by 2 desc limit 7) x),'[]'::jsonb)) into res;
  return res;
end $f$;
revoke all on function public.crm_sales_dash_rep(jsonb) from public, anon;
grant execute on function public.crm_sales_dash_rep(jsonb) to authenticated, service_role;
