-- Crew Ratings like SM: only jobs SM's Crew Ratings report lists (its ratings start Nov 2022), with SM's subpar reasons and comments.
insert into public.sm_insight_rows(report,row_id,data)
select 'crew_ratings', j, '{}'::jsonb from unnest(string_to_array('2237-1,2165-1,2278-1,2285-1,2265-1,2177-1,2366-1,2433-1,2384-1,2392-1,2028-1,2571-1,2706-1,2772-1,2716-1,2756-1,2681-1,2805-1,2801-2,2849-1,2894-1,2885-1,2983-1,2836-1,2803-1,2996-1,2995-1,3070-1,3034-1,2999-1,3044-1,3026-1,3096-1,3150-1,3190-1,3209-1,2297-1',',')) j
on conflict (report,row_id) do nothing;
update public.sm_insight_rows set data=jsonb_build_object('subpar','Late Arrival / Departure, Unprofessional Crew','comments','The helpers just waisting the time, the used 25 years old tools  spend one hours to open the tv with brackets. Also the same to opened the bed. They talked to me one rate and charged me more than that which was too high.') where report='crew_ratings' and row_id='2237-1';
update public.sm_insight_rows set data=jsonb_build_object('subpar','Mis-quote','comments','') where report='crew_ratings' and row_id='3044-1';

do $do$
declare f text;
  o1 text := $o$when 'crew_ratings' then j.job_rating is not null and coalesce(trim(cm),'')<>''$o$;
  n1 text := $n$when 'crew_ratings' then j.job_rating is not null and coalesce(trim(cm),'')<>'' and exists(select 1 from sm_insight_rows sr where sr.report='crew_ratings' and sr.row_id=j.job_number)$n$;
  o2 text := $o$'Rating',j.job_rating,'Subpar Review Reasons',null,'Other Comments',null)$o$;
  n2 text := $n$'Rating',j.job_rating,'Subpar Review Reasons',(select nullif(sr.data->>'subpar','') from sm_insight_rows sr where sr.report='crew_ratings' and sr.row_id=j.job_number),'Other Comments',(select nullif(sr.data->>'comments','') from sm_insight_rows sr where sr.report='crew_ratings' and sr.row_id=j.job_number))$n$;
begin
  f := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  if position(n1 in f)>0 then raise notice 'already applied'; return; end if;
  if position(o1 in f)=0 or position(o2 in f)=0 then raise exception 'crew_ratings parts not found'; end if;
  execute replace(replace(f, o1, n1), o2, n2);
end $do$;
