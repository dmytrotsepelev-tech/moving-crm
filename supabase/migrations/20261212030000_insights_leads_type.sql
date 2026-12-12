-- Lost Leads & Opportunities: SmartMoving's "All / Lead / Opportunity" header choice (p.lt).
-- SM counts a lost "Lead" as one that never had a priced estimate; checked on SM all-time lost list
-- (200 of 200 Lead rows had $0 estimate, 199 of 200 Opportunity rows had one). We also treat a sent quote as an Opportunity.
do $$
declare d text := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
begin
  if position('p->>''lt''' in d) = 0 then
    d := replace(d, 'and ins_fmatch(o.branch, p->''f''->''Branch'')',
      'and ins_fmatch(o.branch, p->''f''->''Branch'')
       and (coalesce(p->>''lt'',''All'') = ''All'' or ((p->>''lt'' = ''Lead'') = (coalesce(o.est_total,0) = 0 and o.sent_at is null)))');
    if position('p->>''lt''' in d) = 0 then raise exception 'crm_insights text changed; patch not applied'; end if;
    execute d;
  end if;
end $$;

-- Leave CRM-made test quotes (quote numbers 900000 and up whose customer name has the word "test") out of opportunity reports.
-- SmartMoving's own old test quotes stay in, because SM counts them too.
do $$
declare d text := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
begin
  d := replace(d, ' and coalesce(o.customer,'''') !~* ''^\s*test\M''', '');
  if position('o.q < 900000 or' in d) = 0 then
    d := replace(d, 'and ins_fmatch(o.branch, p->''f''->''Branch'')',
      'and ins_fmatch(o.branch, p->''f''->''Branch'') and (o.q < 900000 or coalesce(o.customer,'''') !~* ''\mtest\M'')');
    if position('o.q < 900000 or' in d) = 0 then raise exception 'crm_insights text changed; patch not applied'; end if;
  end if;
  execute d;
end $$;
