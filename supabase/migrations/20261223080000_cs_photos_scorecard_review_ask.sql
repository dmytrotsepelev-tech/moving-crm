-- Customer Service thread (Dec 22, 2026): job photos on claims, CS weekly scorecard, review request after QC call
alter table public.crm_qc_calls add column if not exists review_asked_at timestamptz, add column if not exists review_asked_by text;

create or replace function public.crm_cs_me() returns public.crm_users language plpgsql stable security definer set search_path=public as $$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me public.crm_users;
begin
  if claims is null then me.name := 'Office'; me.role := 'admin'; return me; end if;
  if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
   where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
     and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
  if not found then raise exception 'This account is not on the CRM user list.'; end if;
  return me;
end $$;
revoke all on function public.crm_cs_me() from public, anon;

-- every photo we have for the claim's job, grouped before / during / after
create or replace function public.crm_claim_photos(p jsonb) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare me crm_users := crm_cs_me(); c crm_claims; o crm_opportunities; smid text;
begin
  select * into c from crm_claims where id=(p->>'id')::uuid; if not found then raise exception 'Claim not found'; end if;
  select * into o from crm_opportunities where id=c.opp_id or (c.opp_id is null and quote_number::text=c.job_no) limit 1;
  select opportunity_id::text into smid from sm_opportunities where quote_number::text=coalesce(o.quote_number::text,c.job_no) limit 1;
  return jsonb_build_object('job', coalesce(o.quote_number::text,c.job_no), 'items', coalesce((
    select jsonb_agg(x order by x->>'grp', x->>'at') from (
      -- Smart Moving files copied for this job
      select jsonb_build_object('grp', case when f->>'cat' ilike '%post%' then '3 After the move' when f->>'cat' ilike '%claim%' then '3 After the move'
                                            else '1 Before the move' end,
             'name', coalesce(f->>'n','Photo'), 'url', f->>'u', 'thumb', coalesce(f->>'th',f->>'u'), 'at', f->>'at', 'by', coalesce(f->>'by','Smart Moving'), 'src','sm') x
        from sm_reference r, jsonb_array_elements(coalesce(r.data->'files','[]')) f
       where r.kind='smj_files' and r.key=smid
         and (coalesce(f->>'n','') ~* '\.(jpe?g|png|gif|heic|webp)$' or coalesce(f->>'ft','') ~* '^(jpe?g|png|gif|heic|image)$')
      union all
      -- files added in the CRM job page
      select jsonb_build_object('grp', case when f->>'category' ilike 'post%' then '3 After the move' when f->>'category' ilike 'pre%' or f->>'category' ilike 'survey%' or f->>'category' ilike 'customer%' then '1 Before the move' else '2 On the job' end,
             'name', coalesce(f->>'name','Photo'), 'path', f->>'path', 'bucket', coalesce(f->>'bucket','crm-files'), 'url', f->>'url', 'at', f->>'at', 'by', f->>'by', 'src','crm')
        from jsonb_array_elements(case when jsonb_typeof(o.extra->'files')='array' then o.extra->'files' else '[]'::jsonb end) f
       where coalesce(f->>'name',f->>'path','') ~* '\.(jpe?g|png|gif|heic|webp)$'
      union all
      -- movers' pictures from the Crew App (truck check at the yard included)
      select jsonb_build_object('grp', case when l.data->>'cat' ilike 'truck%' or l.data->>'cat' ilike '%cab%' or l.data->>'cat' ilike '%material%' then '4 Truck check at the yard' else '2 On the job' end,
             'name', coalesce(l.data->>'label', l.data->>'cat', 'Crew photo'), 'path', l.data->>'path', 'bucket','crm-files', 'at', l.at, 'by', l.name, 'src','crew')
        from crm_crew_log l where l.opp_id=o.id and l.kind='photo' and not coalesce(l.voided,false) and l.data->>'path' is not null
    ) q), '[]'::jsonb));
end $$;
grant execute on function public.crm_claim_photos(jsonb) to authenticated;

-- weekly customer service scorecard (this week Mon-today vs last week)
create or replace function public.crm_cs_scorecard(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare me crm_users := crm_cs_me(); t date := (now() at time zone 'America/Los_Angeles')::date;
  w1 date := date_trunc('week', (now() at time zone 'America/Los_Angeles'))::date; w0 date := w1 - 7;
  r jsonb := '{}'::jsonb; a date; b date; k text;
begin
  foreach k in array array['this','last'] loop
    if k='this' then a := w1; b := t; else a := w0; b := w1-1; end if;
    r := r || jsonb_build_object(k, jsonb_build_object(
      'from', a, 'to', b,
      'opened', (select count(*) from crm_tickets where created_at::date between a and b and coalesce(source,'') not like 'Duplicate%'),
      'closed', (select count(*) from crm_tickets where completed_at::date between a and b),
      'claims_opened', (select count(*) from crm_claims where opened_at between a and b),
      'ack_hours', (select round(avg(extract(epoch from (acknowledged_at - opened_at::timestamp))/3600)::numeric,1) from crm_claims where opened_at between a and b and acknowledged_at is not null),
      'claims_paid', (select coalesce(sum(amount_paid),0) from crm_claims where paid_at between a and b),
      'reviews', (select count(*) from cust_reviews where created_at::date between a and b),
      'stars', (select round(avg(rating)::numeric,2) from cust_reviews where created_at::date between a and b),
      'bad_reviews', (select count(*) from cust_reviews where created_at::date between a and b and rating<=3),
      'qc_calls', (select count(*) from crm_qc_calls where called_at::date between a and b),
      'qc_avg', (select round(avg((q1+q2+q3)/3.0)::numeric,2) from crm_qc_calls where called_at::date between a and b and q1 is not null),
      'review_asks', (select count(*) from crm_qc_calls where review_asked_at::date between a and b)));
  end loop;
  return r || jsonb_build_object('open_now', (select count(*) from crm_tickets where completed_at is null and coalesce(status,'') not in ('Completed','Closed','Resolved')),
                                 'claims_open', (select count(*) from crm_claims where closed_at is null));
end $$;
grant execute on function public.crm_cs_scorecard(jsonb) to authenticated;

-- review links + "review asked" mark (the text itself goes out through crm_sales sms_send, logged on the lead)
create or replace function public.crm_cs_review(p jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare me crm_users := crm_cs_me(); act text := coalesce(p->>'action','links');
begin
  if act='links_save' then
    if coalesce(me.role,'')<>'admin' then raise exception 'Only an admin can change the review links'; end if;
    insert into crm_settings(key,value,updated_at) values ('cs_review_links', p->'links', now())
      on conflict (key) do update set value=excluded.value, updated_at=now();
  elsif act='asked' then
    update crm_qc_calls set review_asked_at=now(), review_asked_by=coalesce(me.name,me.email,'Office') where opp_id=(p->>'opp_id')::uuid;
  end if;
  return coalesce((select value from crm_settings where key='cs_review_links'),'{}'::jsonb);
end $$;
grant execute on function public.crm_cs_review(jsonb) to authenticated;

insert into crm_settings(key,value,updated_at) values ('cs_review_links', jsonb_build_object(
  'google','https://search.google.com/local/writereview?placeid=ChIJhSLI0JdT2YAR8cFkuQ2sPc4',
  'yelp','https://www.yelp.com/biz/elite-furniture-moving-san-diego-3'), now())
on conflict (key) do nothing;
