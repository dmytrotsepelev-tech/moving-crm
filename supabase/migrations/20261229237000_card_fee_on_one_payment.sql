-- Dec 29, 2026 (Daniel): a fee line for ONE card payment ("Credit card fee 3% (on the $300 card payment)") does not cover the rest of the bill,
-- so a later card payment still gets its own 3%. Only a fee line for the whole balance switches it off.
create or replace function public.crm_fee_pct_for(p_opp uuid) returns numeric language sql stable security definer set search_path to 'public' as $f$
  select case when exists (
      select 1 from crm_job_acct a, jsonb_array_elements(case when jsonb_typeof(a.final->'lines')='array' then a.final->'lines' else '[]'::jsonb end) l
       where a.opp_id = p_opp and l->>'name' ~* 'card (processing )?fee(?!.*(deposit|on the \$))' and coalesce(nullif(l->>'amount','')::numeric,0) > 0)
    then 0 else public.crm_fee_pct() end $f$;
