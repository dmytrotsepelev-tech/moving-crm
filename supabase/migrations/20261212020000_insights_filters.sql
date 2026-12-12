-- Smart Insights filters drawer: "Is Any Of" / "Not Any Of" lists for Branch, Referral Source, Sales Person,
-- Estimator, Service Type, Opportunity Tags and Affiliate on every opportunity-based report (p.f = {Type:{m:'any'|'not', v:[...]}}),
-- and the option lists for them in the 'meta' answer.
create or replace function public.ins_fmatch(v text, f jsonb) returns boolean
language sql immutable as $$
  select case
    when f is null or jsonb_typeof(f->'v') <> 'array' or jsonb_array_length(f->'v') = 0 then true
    when coalesce(f->>'m','any') = 'not' then not coalesce(v = any(array(select jsonb_array_elements_text(f->'v'))), false)
    else coalesce(v = any(array(select jsonb_array_elements_text(f->'v'))), false) end
$$;
create or replace function public.ins_fmatch_any(v text[], f jsonb) returns boolean
language sql immutable as $$
  select case
    when f is null or jsonb_typeof(f->'v') <> 'array' or jsonb_array_length(f->'v') = 0 then true
    when coalesce(f->>'m','any') = 'not' then not coalesce(v && array(select jsonb_array_elements_text(f->'v')), false)
    else coalesce(v && array(select jsonb_array_elements_text(f->'v')), false) end
$$;

do $$
declare d text := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
begin
  if position('ins_fmatch' in d) = 0 then
    d := replace(d, 'and (f_rep is null or o.rep=f_rep) and (f_src is null or o.source=f_src);',
      'and (f_rep is null or o.rep=f_rep) and (f_src is null or o.source=f_src)
       and ins_fmatch(o.rep, p->''f''->''SalesPerson'') and ins_fmatch(o.source, p->''f''->''ReferralSource'')
       and ins_fmatch(o.estimator, p->''f''->''Estimator'') and ins_fmatch(o.service_type, p->''f''->''ServiceType'')
       and ins_fmatch(o.branch, p->''f''->''Branch'')
       and (p->''f''->''Affiliate'' is null or ins_fmatch((select s.data->>''affiliateName'' from sm_opportunities s where s.quote_number=o.q), p->''f''->''Affiliate''))
       and (p->''f''->''OpportunityTags'' is null or ins_fmatch_any((select array(select jsonb_array_elements_text(coalesce(c.extra->''tags'',''[]''::jsonb))) from crm_opportunities c where c.id=o.id), p->''f''->''OpportunityTags''));');
    d := replace(d, '''today'',today);',
      '''today'',today,
      ''estimators'',(select jsonb_agg(distinct estimator order by estimator) from ins_opp where estimator is not null and received > today-800),
      ''branches'',(select jsonb_agg(distinct branch order by branch) from ins_opp where branch is not null),
      ''service_types'',(select jsonb_agg(distinct service_type order by service_type) from ins_opp where service_type is not null),
      ''affiliates'',(select jsonb_agg(distinct data->>''affiliateName'' order by data->>''affiliateName'') from sm_opportunities where coalesce(data->>''affiliateName'','''')<>''''),
      ''tags'',coalesce((select jsonb_agg(distinct t order by t) from crm_opportunities c, jsonb_array_elements_text(case when jsonb_typeof(c.extra->''tags'')=''array'' then c.extra->''tags'' else ''[]''::jsonb end) t),''[]''::jsonb)
        || ''["Piano Move","Repeat Customer","VIP"]''::jsonb);');
    if position('ins_fmatch' in d) = 0 or position('''estimators''' in d) = 0 then raise exception 'crm_insights text changed; patch not applied'; end if;
    execute d;
  end if;
end $$;
