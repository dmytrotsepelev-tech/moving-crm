-- Marketing and ratings like Smart Moving (Dec 27, 2026)
-- 1. crm_reputation: the scoreboard uses the crew payroll paid, ratings and reviews are counted once, numbers per branch,
--    affiliates counted in the chosen period, lead providers read what Settings saves, full review text.
-- 2. crm_rating_jobs: one row per job number, real branch, Smart Moving's old ratings, search finds the crew shown.
-- 3. crm_service rating_save: a click on a star no longer erases the comment. The new rating's id comes back.
-- 4. crm_sales extra_save: the affiliate and the coordinator of a lead can be saved.
alter table public.crm_ratings add column if not exists job_number text;

CREATE OR REPLACE FUNCTION public.crm_reputation(action text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me public.crm_users;
  today date := (now() at time zone 'America/Los_Angeles')::date; d1 date := coalesce(nullif(p->>'from','')::date, today-89); d2 date := coalesce(nullif(p->>'to','')::date, today); res jsonb;
begin
  if claims is not null then
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list.'; end if;
  end if;
  if action <> 'get' then raise exception 'Unknown action'; end if;
  with rv as (select r.*, (r.created_at at time zone 'America/Los_Angeles')::date d from cust_reviews r),
  /* crew of every job: who payroll paid, else the dispatch list, else Smart Moving's crew list */
  mv as (select jm.job_no::text q, trim(jm.mover) crew, jm.job_date jd from crm_job_movers jm where coalesce(trim(jm.mover),'')<>'' and jm.mover !~* '^test mover'
         union select j.quote_number::text, trim(c), j.job_date from ins_jobs j, unnest(string_to_array(coalesce(j.crew_member_names,''),',')) c
           where trim(c)<>'' and not exists (select 1 from crm_job_movers jm where jm.job_no=j.quote_number::text)),
  br as (select quote_number::text q, max(branch_name) b from ins_jobs group by 1),
  /* the newest rating kept in the CRM, else Smart Moving's */
  rt as (select q, rating from (select distinct on (split_part(job_no,'-',1)) split_part(job_no,'-',1) q, rating::numeric rating from crm_ratings where job_no is not null and rating is not null order by split_part(job_no,'-',1), created_at desc) a
         union all select j.quote_number::text, round(avg(j.job_rating),2) from ins_jobs j where j.job_rating is not null and not exists (select 1 from crm_ratings c where split_part(c.job_no,'-',1)=j.quote_number::text and c.rating is not null) group by 1),
  gone as (select lower(trim(n)) k from (select m.name n, m.status st, m.terminated_on t from pay_movers m union all select m.sm_name, m.status, m.terminated_on from pay_movers m) z where n is not null group by 1 having bool_and(t is not null or coalesce(st,'') ~* 'term|inactive|former')),
  cw as (select w.days, min(mv.crew) crew, case when grouping(coalesce(br.b,'San Diego'))=1 then null else coalesce(br.b,'San Diego') end branch,
           count(distinct mv.q) filter (where rt.rating is not null and mv.jd>today-w.days) rated_jobs, count(distinct mv.q) filter (where rt.rating>=4 and mv.jd>today-w.days) job_good,
           round((sum(rt.rating) filter (where mv.jd>today-w.days))/nullif(count(rt.rating) filter (where mv.jd>today-w.days),0),2) avg_job_rating,
           coalesce(sum(rq.n),0)::int public_reviews, round(sum(rq.s)/nullif(sum(rq.n),0),2) avg_public, coalesce(sum(rq.f),0)::int five_star, coalesce(sum(rq.l),0)::int low, (lower(mv.crew) in (select k from gone)) former
         from (values (30),(90),(100000)) w(days) cross join (select q, min(crew) crew, max(jd) jd, lower(crew) lk from mv group by q, lower(crew)) mv
         left join br on br.q=mv.q left join rt on rt.q=mv.q
         left join lateral (select count(*) n, sum(rv.rating) s, count(*) filter (where rv.rating>=5) f, count(*) filter (where rv.rating<=2) l from rv where rv.quote_number::text=mv.q and rv.d>today-w.days) rq on true
         group by grouping sets ((w.days, mv.lk, lower(mv.crew)), (w.days, mv.lk, lower(mv.crew), coalesce(br.b,'San Diego')))),
  aj as (select lower(trim(j.affiliate_name)) k, null::text id, j.quote_number::text q, j.created_at_utc rec, j.booked_at_utc is not null bk, j.opportunity_status::text ~* 'lost' ls, coalesce(nullif(regexp_replace(j.total_actual_cost::text,'[^0-9.]','','g'),'')::numeric,0) rev
           from sm_all_jobs_report j where coalesce(trim(j.affiliate_name),'')<>'' and not exists (select 1 from crm_opportunities o where o.quote_number=j.quote_number and coalesce(o.extra->'affiliate'->>'id','')<>'')
         union all select null, o.extra->'affiliate'->>'id', o.quote_number::text, (o.created_at at time zone 'America/Los_Angeles')::date, o.status in ('booked','completed','closed'), o.status='lost', case when o.status in ('completed','closed') then coalesce(o.actual_total,o.est_total,0) else 0 end
           from crm_opportunities o where coalesce(o.extra->'affiliate'->>'id','')<>''),
  ag as (select k, id, count(distinct q) leads, count(distinct q) filter (where bk) booked, count(distinct q) filter (where ls) lost, round(sum(rev),2) revenue from aj where rec between d1 and d2 group by k, id)
  select jsonb_build_object('from',d1,'to',d2,
    'platforms',(select coalesce(jsonb_agg(jsonb_build_object('platform',platform,'reviews',n,'avg',av,'last30',l30,'unanswered',un,'newest',nw) order by n desc),'[]'::jsonb) from
        (select platform, count(*) n, round(avg(rating),2) av, count(*) filter (where d>today-30) l30, count(*) filter (where coalesce(reply,'')='') un, max(d) nw from rv group by platform) z),
    'stars',(select coalesce(jsonb_object_agg(s::text,n),'{}'::jsonb) from (select round(rating)::int s, count(*) n from rv where rating is not null group by 1) z),
    'months',(select coalesce(jsonb_agg(jsonb_build_object('month',to_char(m,'Mon YYYY'),'reviews',n,'avg',av,'five',f5,'low',lo) order by m desc),'[]'::jsonb) from
        (select date_trunc('month',d)::date m, count(*) n, round(avg(rating),2) av, count(*) filter (where rating>=5) f5, count(*) filter (where rating<=2) lo from rv where d>today-365 group by 1) z),
    'weeks',(select coalesce(jsonb_agg(jsonb_build_object('week',m,'reviews',n,'avg',av,'five',f5,'low',lo) order by m),'[]'::jsonb) from
        (select g::date m, count(rv.id) n, round(avg(rv.rating),2) av, count(*) filter (where rv.rating>=5) f5, count(*) filter (where rv.rating<=2) lo
           from generate_series(date_trunc('week',today::timestamp)-interval '11 weeks', date_trunc('week',today::timestamp), interval '1 week') g
           left join rv on date_trunc('week',rv.d::timestamp)=g group by 1) z),
    'reviews',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'date',d,'platform',platform,'location',location_name,'rating',rating,'reviewer',reviewer_name,'comment',left(coalesce(comment,''),6000),
          'replied',coalesce(reply,'')<>'','reply',left(coalesce(reply,''),6000),'reply_src',reply_src,'url',url,'quote',quote_number,'match',match_method,'people',case when quote_number is not null then crm_job_people(quote_number) end,'opp_id',(select o.id from crm_opportunities o where o.quote_number=rv.quote_number limit 1)) order by d desc),'[]'::jsonb)
        from rv where d between d1 and d2),
    'leads',(select coalesce(jsonb_agg(jsonb_build_object('opp_id',o.id,'quote',o.quote_number,'customer',o.customer_name,'source',o.source,'received',(o.created_at at time zone 'America/Los_Angeles')::date,'status',o.status,'amount',coalesce(o.actual_total,o.est_total)) order by o.created_at desc),'[]'::jsonb)
        from crm_opportunities o where o.source ~* 'google|yelp|gmb|repeat|referr|review|bbb|trustpilot' and (o.created_at at time zone 'America/Los_Angeles')::date between d1 and d2),
    'scoreboard',(select coalesce(jsonb_agg(to_jsonb(c)-'days'-'branch' order by c.public_reviews desc, c.rated_jobs desc, c.crew),'[]'::jsonb) from cw c where c.days=100000 and c.branch is null and (c.rated_jobs>0 or c.public_reviews>0)),
    'boards',(select coalesce(jsonb_object_agg(days::text,b),'{}'::jsonb) from (select days, jsonb_agg(to_jsonb(c)-'days'-'branch' order by c.public_reviews desc, c.rated_jobs desc, c.crew) b from cw c where c.branch is null and (c.rated_jobs>0 or c.public_reviews>0) group by days) z),
    'boards_branch',(select coalesce(jsonb_object_agg(k,b),'{}'::jsonb) from (select branch||'|'||days k, jsonb_agg(to_jsonb(c)-'days'-'branch' order by c.public_reviews desc, c.rated_jobs desc, c.crew) b from cw c where c.branch is not null and (c.rated_jobs>0 or c.public_reviews>0) group by 1) z),
    'affiliate_30',(select jsonb_build_object('leads',count(distinct q),'revenue',coalesce(round(sum(rev),2),0)) from aj where rec>today-30),
    'affiliate_ids',(select coalesce(jsonb_object_agg(id,to_jsonb(ag)-'k'-'id'),'{}'::jsonb) from ag where id is not null),
    'affiliates',(select coalesce(jsonb_agg(e.data),'[]'::jsonb) from (select data from ins_export('Affiliates') limit 600) e),
    'providers',(select coalesce(jsonb_agg(to_jsonb(z) order by z.leads desc, z.name),'[]'::jsonb) from (
        select pr.name, pr.cost, count(o.id) leads, count(o.id) filter (where o.status='bad_lead') bad,
          count(o.id) filter (where o.status<>'bad_lead' and (o.status<>'lead' or exists(select 1 from crm_activities a where a.opp_id=o.id and a.kind in ('call','email','text') and not coalesce(a.deleted,false)))) talked,
          count(o.id) filter (where o.status in ('opportunity','booked','completed','closed','cancelled') or (o.status='lost' and coalesce(o.est_total,0)>0)) interested,
          count(o.id) filter (where o.status in ('completed','closed')) completed,
          round(coalesce(sum(coalesce(o.actual_total,o.est_total)) filter (where o.status in ('completed','closed')),0),2) revenue
        from (select x->>'name' name, nullif(x->>'pricePerLead','')::numeric cost from jsonb_array_elements(coalesce(
                (select case jsonb_typeof(s.value) when 'array' then s.value else nullif(s.value->'/leads/providers','null'::jsonb) end from crm_settings s where s.key='smx:lead-providers'),
                (select r.data->'data'->'/leads/providers' from sm_reference r where r.kind='sms' and r.key='page:lead-providers'), '[]'::jsonb)) x
              where coalesce((x->>'isEnabled')::boolean,false)) pr
        left join crm_opportunities o on lower(trim(regexp_replace(o.source,'\s*\(formerly[^)]*\)','','i')))=lower(trim(regexp_replace(pr.name,'\s*\(formerly[^)]*\)','','i'))) and (o.created_at at time zone 'America/Los_Angeles')::date between d1 and d2
        group by pr.name, pr.cost) z),
    'affiliate_jobs',(select coalesce(jsonb_object_agg(k,to_jsonb(ag)-'k'-'id'),'{}'::jsonb) from ag where k is not null)) into res;
  return res;
end $function$;

CREATE OR REPLACE FUNCTION public.crm_rating_jobs(p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me public.crm_users;
  d1 date := coalesce(nullif(p->>'from','')::date, date_trunc('month',(now() at time zone 'America/Los_Angeles'))::date);
  d2 date := coalesce(nullif(p->>'to','')::date, (date_trunc('month',(now() at time zone 'America/Los_Angeles'))+interval '1 month -1 day')::date);
begin
  if claims is not null then
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list. Ask the owner to add you.'; end if;
  end if;
  /* one row per job number: a quote with several jobs has -1, -2 ... Ratings made before Dec 27 have no job number and belong to the first job.
     Without a rating of our own, Smart Moving's old rating shows (id is null). */
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.service_date desc, x.quote_number desc, x.job_no),'[]'::jsonb) from (
    select z.id, z.quote_number, z.job_no, z.customer_name, z.service_date, z.job_type, z.move_size, z.branch, z.crew_names,
      coalesce((select to_jsonb(r) from crm_ratings r where (r.opp_id=z.id or split_part(r.job_no,'-',1)=z.quote_number::text) and coalesce(r.job_number, z.first_no)=z.job_no order by r.created_at desc limit 1),
        case when z.sm_rating is not null then jsonb_build_object('id',null,'rating',round(z.sm_rating)::int,'source','Smart Moving') end) rating
    from (select o.id, o.quote_number, o.customer_name, coalesce(j.job_number, o.quote_number||'-1') job_no, coalesce(j.first_no, o.quote_number||'-1') first_no,
        case when coalesce(j.n,1)>1 then coalesce(j.job_date,o.service_date) else o.service_date end service_date, coalesce(nullif(o.service_type,''),j.job_type,'Moving') job_type, o.move_size, coalesce(j.branch_name,'San Diego') branch, j.job_rating sm_rating,
        coalesce(case when coalesce(j.n,1)>1 then nullif(j.crew_member_names,'') end, (select string_agg(distinct trim(jm.mover),', ') from crm_job_movers jm where jm.job_no=o.quote_number::text), nullif(o.crew_names,''), j.crew_member_names) crew_names
      from crm_opportunities o left join (select q.*, count(*) over (partition by q.quote_number) n, min(q.job_number) over (partition by q.quote_number) first_no from ins_jobs q) j on j.quote_number=o.quote_number
      where o.status in ('completed','closed','booked') and (o.service_date between d1 and d2 or j.job_date between d1 and d2)) z
    where z.service_date between d1 and d2 and z.service_date <= (now() at time zone 'America/Los_Angeles')::date
      and (nullif(p->>'branch','') is null or z.branch=p->>'branch')
      and (nullif(p->>'q','') is null or concat_ws(' ',z.job_no,z.customer_name,z.crew_names) ilike '%'||(p->>'q')||'%')) x);
end $function$;

do $mig$
declare f text; a text; b text;
begin
  f := replace(pg_get_functiondef('public.crm_service(text,jsonb)'::regprocedure), chr(13), '');
  a := $x$else update crm_ratings set rating=(p->>'rating')::int, comments=nullif(p->>'comments',''), crew=nullif(p->>'crew','') where id=v_id; end if;
    return jsonb_build_object('ok',true);$x$;
  b := $x$else update crm_ratings set rating=(p->>'rating')::int, comments=case when p ? 'comments' then nullif(p->>'comments','') else comments end,
      crew=coalesce(nullif(p->>'crew',''),crew) where id=v_id; end if;
    return jsonb_build_object('ok',true,'id',v_id);$x$;
  if position(a in f)=0 then raise exception 'crm_service rating_save changed, nothing applied'; end if;
  f := replace(f, a, b);
  a := $x$v_job := nullif(regexp_replace(coalesce(p->>'job_no',''),'\D','','g'),'');
    if v_job is not null then select * into o from crm_opportunities where quote_number::text=v_job limit 1; end if;
    if v_id is null then
      insert into crm_ratings(opp_id,job_no,customer_name,rating,comments,crew,source,rated_at) values (o.id,v_job,$x$;
  b := $x$v_job := nullif(regexp_replace(split_part(coalesce(p->>'job_no',''),'-',1),'\D','','g'),'');
    if v_job is not null then select * into o from crm_opportunities where quote_number::text=v_job limit 1; end if;
    if v_id is null then
      insert into crm_ratings(job_number,opp_id,job_no,customer_name,rating,comments,crew,source,rated_at) values (nullif(p->>'job_number',''),o.id,v_job,$x$;
  if position(a in f)=0 then raise exception 'crm_service rating_save insert changed, nothing applied'; end if;
  f := replace(f, a, b);
  a := $x$coalesce(nullif(p->>'source',''),'QC call'),coalesce(nullif(p->>'rated_at','')::date,current_date));$x$;
  if position(a in f)=0 then raise exception 'crm_service rating_save insert end changed, nothing applied'; end if;
  f := replace(f, a, left(a, length(a)-1) || ' returning id into v_id;');
  execute f;
  f := replace(pg_get_functiondef('public.crm_sales(text,jsonb)'::regprocedure), chr(13), '');
  a := $x$'survey','box_delivery','storage',$x$;
  if position('extra_save' in f)=0 or position(a in f)=0 then raise exception 'crm_sales extra_save changed, nothing applied'; end if;
  if position($x$'affiliate','coordinator',$x$ in f)=0 then execute replace(f, a, $x$'affiliate','coordinator',$x$ || a); end if;
end $mig$;
