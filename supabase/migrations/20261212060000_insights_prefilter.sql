-- Smart Insights: pick candidate opportunities by an indexed date first,
-- so reports no longer read the whole SM copy (37 MB) on every run.
do $mig$
declare s text; ins text; i int; j int; tail text := '''OpportunityTags''));';
begin
  s := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  if position('ins_cand' in s) > 0 then return; end if;
  s := replace(s, E'  today date := (now() at time zone ''America/Los_Angeles'')::date;\n',
    E'  today date := (now() at time zone ''America/Los_Angeles'')::date;\n  ins_cand uuid[]; ins_eff text;\n');
  i := position('insert into _o select o.* from ins_opp o' in s);
  j := position(tail in substr(s, i));
  if i = 0 or j = 0 then raise exception 'insert not found'; end if;
  ins := substr(s, i, j - 1 + length(tail));
  s := overlay(s placing
    $p$ins_eff := coalesce(df, case when rpt in ('new_leads','lead_status','bad_leads','lead_src_conv') then 'received'
                when rpt='booked_bk' then 'booked' when rpt in ('canc_sum','canc_det') then 'cancel' else 'service' end);
    ins_cand := null;
    if d1 > date '1990-01-01' or d2 < date '2100-01-01' then
      if ins_eff = 'received' then
        select coalesce(array_agg(c.id),'{}') into ins_cand from crm_opportunities c
         where c.created_at >= (d1::timestamp at time zone 'America/Los_Angeles')
           and c.created_at < ((d2+1)::timestamp at time zone 'America/Los_Angeles');
      elsif ins_eff not in ('booked','lost','cancel','completed','closed','sent') then
        select coalesce(array_agg(c.id),'{}') into ins_cand from crm_opportunities c where c.service_date between d1 and d2;
      end if;
    end if;
    if ins_cand is not null then
    $p$ || replace(ins, E'from ins_opp o\n     where ', E'from ins_opp o\n     where o.id = any(ins_cand) and ')
      || E'\n    else\n    ' || ins || E'\n    end if;'
    from i for length(ins));
  execute s;
end $mig$;
