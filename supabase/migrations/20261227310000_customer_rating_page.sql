-- Customer rating page (rate.html), like Smart Moving's review page: stars, then a private "What went wrong?" form for low ratings
-- or the public review links. Nothing here sends anything: the office makes a link and sends it by hand.
create table if not exists public.crm_rating_links(
  token text primary key default encode(extensions.gen_random_bytes(18),'hex'),
  opp_id uuid references public.crm_opportunities(id) on delete cascade,
  job_no text, job_number text, customer_name text, created_by text,
  created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '60 days',
  opened_at timestamptz, used_at timestamptz, feedback_at timestamptz,
  rating_id uuid references public.crm_ratings(id) on delete set null, ticket_id uuid references public.crm_tickets(id) on delete set null);
create index if not exists crm_rating_links_opp on public.crm_rating_links(opp_id);
alter table public.crm_rating_links enable row level security;
revoke all on public.crm_rating_links from anon, authenticated;

-- office: the open link of a job, or a new one
create or replace function public.crm_rating_link(p jsonb) returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare me crm_users := crm_cs_me(); o crm_opportunities; l crm_rating_links; v_job text := nullif(p->>'job_number','');
begin
  select * into o from crm_opportunities where id=(p->>'opp_id')::uuid;
  if not found then raise exception 'Job not found'; end if;
  v_job := coalesce(v_job, o.quote_number||'-1');
  select * into l from crm_rating_links where opp_id=o.id and job_number=v_job and used_at is null and expires_at>now()+interval '7 days' order by created_at desc limit 1;
  if not found then
    insert into crm_rating_links(opp_id,job_no,job_number,customer_name,created_by) values (o.id,o.quote_number::text,v_job,o.customer_name,coalesce(me.name,me.email,'Office')) returning * into l;
  end if;
  return jsonb_build_object('token',l.token,'opp_id',o.id,'customer_name',o.customer_name,'first_name',split_part(coalesce(o.customer_name,''),' ',1),'phone',o.phone);
end $$;
revoke all on function public.crm_rating_link(jsonb) from public, anon;
grant execute on function public.crm_rating_link(jsonb) to authenticated, service_role;

-- customer: get, rate (once), feedback (once)
create or replace function public.crm_rate_pub(p jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
#variable_conflict use_column
declare l crm_rating_links; o crm_opportunities; r crm_ratings; s jsonb; scr jsonb; reasons jsonb; low boolean; n int; v_no text; k int; v_why text; v_txt text; v_t uuid;
begin
  select * into l from crm_rating_links where token=p->>'t' for update;
  if not found or l.expires_at<now() then return jsonb_build_object('error','This link has expired. Please call us at (619) 731-0745.'); end if;
  select * into o from crm_opportunities where id=l.opp_id;
  -- Settings, Review Settings; until it is saved in the CRM, Smart Moving's own values
  select value into s from crm_settings where key='smx:smart-reputation/review-settings';
  scr := coalesce(s->'/settings/marketing/review-screening','{"isReviewScreeningEnabled":true,"isOneStarRatingEnabled":true,"isTwoStarsRatingEnabled":true,"isThreeStarsRatingEnabled":true}');
  select coalesce(jsonb_agg(x->>'description'),'["Damaged Items","Late Arrival / Departure","Mis-quote","Unprofessional Crew"]') into reasons
    from jsonb_array_elements(case when jsonb_typeof(s->'/settings/subpar-review-reasons')='array' then s->'/settings/subpar-review-reasons' else '[]' end) x;
  if l.rating_id is not null then select * into r from crm_ratings where id=l.rating_id; end if;

  if p->>'action'='rate' and l.used_at is null then
    if coalesce(p->>'rating','') !~ '^[1-5]$' then raise exception 'Please pick 1 to 5 stars.'; end if;
    n := (p->>'rating')::int;
    insert into crm_ratings(job_number,opp_id,job_no,customer_name,rating,crew,source,rated_at)
      values (l.job_number,l.opp_id,l.job_no,l.customer_name,n,nullif(o.crew_names::text,''),'Customer',(now() at time zone 'America/Los_Angeles')::date) returning * into r;
    update crm_rating_links set used_at=now(), rating_id=r.id where token=l.token returning * into l;
  end if;

  low := r.id is not null and coalesce((scr->>'isReviewScreeningEnabled')::boolean,false)
     and coalesce((scr->>(array['isOneStarRatingEnabled','isTwoStarsRatingEnabled','isThreeStarsRatingEnabled','isFourStarsRatingEnabled','isFiveStarsRatingEnabled'])[r.rating])::boolean,false);

  -- a low rating opens a ticket right away, even when the customer closes the page before the form
  if low and l.ticket_id is null and p->>'action'='rate' then
    select count(*)+1 into k from crm_tickets where job_no=l.job_no; v_no := l.job_no||'-'||k;
    while exists(select 1 from crm_tickets where ticket_no=v_no) loop k := k+1; v_no := l.job_no||'-'||k; end loop;
    insert into crm_tickets(ticket_no,opp_id,job_no,name,customer_name,customer_phone,customer_email,customer_type,ticket_type,status,priority,assigned_to,follow_up_at,description,source,created_by)
      values (v_no,l.opp_id,l.job_no,coalesce(l.customer_name,'Customer')||' - '||r.rating||'★ rating',l.customer_name,o.phone,o.email,'Residential','Review','Not Started','High',crm_cs_assignee(),now()+interval '2 hours',
        'The customer rated job '||l.job_number||' '||r.rating||' of 5 on the rating page. Call the customer and try to resolve it.','rating page','Rating page') returning id into v_t;
    update crm_rating_links set ticket_id=v_t where token=l.token returning * into l;
    perform crm_notify('bad_review', coalesce(l.customer_name,'Customer')||' gave '||r.rating||'★', 'Job '||l.job_number||', on the rating page', l.opp_id, v_t, null);
  end if;

  if p->>'action'='feedback' and r.id is not null and l.feedback_at is null then
    v_why := nullif(left(trim(coalesce(p->>'reason','')),120),''); v_txt := nullif(left(trim(coalesce(p->>'comments','')),3000),'');
    if v_why is null and v_txt is null then raise exception 'Please pick a reason or write a few words.'; end if;
    update crm_ratings set comments=concat_ws(': ',v_why,v_txt) where id=r.id;
    if l.ticket_id is not null then
      update crm_tickets set description=description||E'\n\n'||concat_ws(E'\n','Reason: '||v_why,'"'||v_txt||'"'), last_activity_at=now() where id=l.ticket_id;
      insert into crm_ticket_notes(ticket_id,kind,body,by_name) values (l.ticket_id,'system','Customer wrote on the rating page: '||concat_ws(': ',v_why,v_txt),'Customer');
    end if;
    update crm_rating_links set feedback_at=now() where token=l.token returning * into l;
  end if;

  if l.opened_at is null then update crm_rating_links set opened_at=now() where token=l.token; end if;
  return jsonb_build_object('first_name',split_part(coalesce(l.customer_name,''),' ',1),'job_no',l.job_number,'move_date',o.service_date,
    'rating',r.rating,'low',low,'feedback',l.feedback_at is not null,'reasons',reasons,
    'links',coalesce((select value from crm_settings where key='cs_review_links'),'{}'::jsonb));
end $$;
revoke all on function public.crm_rate_pub(jsonb) from public;
grant execute on function public.crm_rate_pub(jsonb) to anon, authenticated, service_role;
