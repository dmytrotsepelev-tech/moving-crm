-- Estimate Accuracy Summary: Average $ Over/Under (%) = total over/under / total estimated (SM's way).
do $$ declare f text := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  a text := $a$'Average $ Over/Under (%)',round(avg((coalesce(invoiced,est_total)-est_total)*100/nullif(est_total,0)),2),$a$;
  b text := $b$'Average $ Over/Under (%)',round(sum(coalesce(invoiced,est_total)-est_total)*100/nullif(sum(est_total),0),2),$b$;
begin
  if position(b in f) > 0 then raise notice 'already applied'; return; end if;
  if position(a in f) = 0 then raise exception 'not found'; end if;
  execute replace(f, a, b);
end $$;
-- Profitability Details: SM lists only jobs still in Completed status (Closed jobs drop off).
do $$ declare f text := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  a text := $a$'_expense',coalesce(wages,0)+coalesce(a_ccfee,0)) order by service_date, q) into res
    from _o where status in ('completed','closed');$a$;
  b text := $b$'_expense',coalesce(wages,0)+coalesce(a_ccfee,0)) order by service_date, q) into res
    from _o where status = 'completed';$b$;
begin
  if position(b in f) > 0 then raise notice 'already applied'; return; end if;
  if position(a in f) = 0 then raise exception 'not found'; end if;
  execute replace(f, a, b);
end $$;
