-- Smart Reputation: reviews per week (Week / Month switch) and the crew scoreboard for 30 days, 90 days and all time,
-- with a mark for people who no longer work here. Read only. Patches crm_reputation in place, nothing else in it changes.
do $mig$
declare d text := replace(pg_get_functiondef('public.crm_reputation(text,jsonb)'::regprocedure), chr(13), ''); a text;
begin
  if position('''boards''' in d) > 0 then return; end if;
  a := $a$'reviews',(select coalesce(jsonb_agg(jsonb_build_object('id',id$a$;
  if position(a in d) = 0 then raise exception 'anchor 1 not found'; end if;
  d := replace(d, a, $n$'weeks',(select coalesce(jsonb_agg(jsonb_build_object('week',m,'reviews',n,'avg',av,'five',f5,'low',lo) order by m),'[]'::jsonb) from
        (select g::date m, count(rv.id) n, round(avg(rv.rating),2) av, count(*) filter (where rv.rating>=5) f5, count(*) filter (where rv.rating<=2) lo
           from generate_series(date_trunc('week',today::timestamp)-interval '11 weeks', date_trunc('week',today::timestamp), interval '1 week') g
           left join rv on date_trunc('week',rv.d::timestamp)=g group by 1) z),
    $n$ || a);
  a := $a$'affiliates',(select$a$;
  if position(a in d) = 0 then raise exception 'anchor 2 not found'; end if;
  d := replace(d, a, $n$'boards',(select coalesce(jsonb_object_agg(days::text,b),'{}'::jsonb) from (select days, jsonb_agg(to_jsonb(y)-'days' order by y.public_reviews desc, y.rated_jobs desc, y.crew) b from (
          select w.days, jr.crew, count(distinct jr.q) filter (where jr.jrating is not null and jr.jd>today-w.days) rated_jobs,
            round(avg(jr.jrating) filter (where jr.jd>today-w.days),2) avg_job_rating, count(distinct jr.q) filter (where jr.jrating>=4 and jr.jd>today-w.days) job_good,
            count(distinct rv.id) filter (where rv.d>today-w.days) public_reviews, round(avg(rv.rating) filter (where rv.d>today-w.days),2) avg_public,
            count(distinct rv.id) filter (where rv.rating>=5 and rv.d>today-w.days) five_star, count(distinct rv.id) filter (where rv.rating<=2 and rv.d>today-w.days) low,
            exists(select 1 from pay_movers m where (m.terminated_on is not null or m.status ~* 'term|inactive|former') and lower(jr.crew) in (lower(m.name),lower(m.sm_name))) former
          from (values (30),(90),(100000)) w(days) cross join (select j.quote_number q, trim(c) crew, j.job_date jd, j.job_rating jrating
                 from ins_jobs j, unnest(string_to_array(coalesce(j.crew_member_names,''),',')) c where trim(c)<>'') jr
          left join rv on rv.quote_number=jr.q group by w.days, jr.crew) y where y.rated_jobs>0 or y.public_reviews>0 group by days) z),
    $n$ || a);
  execute d;
end $mig$;
