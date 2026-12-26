-- Smart Reputation, Leads tab (Lead Providers) and Affiliates, as in Smart Moving. Read only.
-- providers: every enabled lead provider with leads received in the period. Price per lead: Settings, Lead Providers.
--   talked = the customer moved past "lead", or a call, email or text is logged; interested = became an opportunity.
-- affiliate_jobs: jobs per affiliate in the job report.
do $m$
declare d text; n text;
begin
  select replace(pg_get_functiondef('public.crm_reputation(text,jsonb)'::regprocedure), chr(13), '') into d;
  if d like '%affiliate_jobs%' then return; end if;
  n := replace(d, 'limit 600) e)) into res;', 'limit 600) e),
    ''providers'',(select coalesce(jsonb_agg(to_jsonb(z) order by z.leads desc, z.name),''[]''::jsonb) from (
        select pr.name, pr.cost, count(o.id) leads, count(o.id) filter (where o.status=''bad_lead'') bad,
          count(o.id) filter (where o.status<>''bad_lead'' and (o.status<>''lead'' or exists(select 1 from crm_activities a where a.opp_id=o.id and a.kind in (''call'',''email'',''text'') and not coalesce(a.deleted,false)))) talked,
          count(o.id) filter (where o.status in (''opportunity'',''booked'',''completed'',''closed'',''cancelled'') or (o.status=''lost'' and coalesce(o.est_total,0)>0)) interested,
          count(o.id) filter (where o.status in (''completed'',''closed'')) completed,
          round(coalesce(sum(coalesce(o.actual_total,o.est_total)) filter (where o.status in (''completed'',''closed'')),0),2) revenue
        from (select x->>''name'' name, nullif(x->>''pricePerLead'','''')::numeric cost from jsonb_array_elements(coalesce(
                (select s.value from crm_settings s where s.key=''smx:lead-providers'' and jsonb_typeof(s.value)=''array''),
                (select r.data->''data''->''/leads/providers'' from sm_reference r where r.kind=''sms'' and r.key=''page:lead-providers''), ''[]''::jsonb)) x
              where coalesce((x->>''isEnabled'')::boolean,false)) pr
        left join crm_opportunities o on lower(trim(o.source))=lower(trim(pr.name)) and (o.created_at at time zone ''America/Los_Angeles'')::date between d1 and d2
        group by pr.name, pr.cost) z),
    ''affiliate_jobs'',(select coalesce(jsonb_object_agg(k,to_jsonb(z)-''k''),''{}''::jsonb) from (select lower(trim(j.affiliate_name)) k, count(distinct j.quote_number) leads,
          count(distinct j.quote_number) filter (where j.booked_at_utc is not null) booked, count(distinct j.quote_number) filter (where j.opportunity_status::text ~* ''lost'') lost,
          round(coalesce(sum(nullif(regexp_replace(j.total_actual_cost::text,''[^0-9.]'','''',''g''),'''')::numeric),0),2) revenue
          from sm_all_jobs_report j where coalesce(trim(j.affiliate_name),'''')<>'''' group by 1) z)) into res;');
  if n = d then raise exception 'anchor not found'; end if;
  execute n;
end $m$;
