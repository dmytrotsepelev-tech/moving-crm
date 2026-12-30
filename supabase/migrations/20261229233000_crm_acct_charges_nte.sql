-- Accounting charges like Smart Moving: a Not-to-Exceed caps the final bill (crm_acct job_charges and job_finalize),
-- and the open job carries its final charges (acct_final) for the Profitability tab and the invoice.
-- final.nte = the cap set in Accounting (0 = removed), else the estimate's nte. final.before_nte = the bill before the cap, only while the cap applies.
create or replace function crm_private.acct_nte(p_opp uuid, p_new jsonb, p_before numeric default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
declare
  o jsonb := coalesce((select a.final from crm_job_acct a where a.opp_id = p_opp), '{}'::jsonb);
  e text := (select x.estimate->>'nte' from crm_opportunities x where x.id = p_opp);
  n jsonb := coalesce(p_new, '{}'::jsonb);
  ft numeric := nullif(n->>'final_total','')::numeric;
  cap numeric; bef numeric;
begin
  if not n ? 'nte' and o ? 'nte' then n := n || jsonb_build_object('nte', o->'nte'); end if;
  cap := case when n ? 'nte' then nullif(n->>'nte','')::numeric when e ~ '^\d+(\.\d+)?$' then e::numeric end;
  bef := coalesce(p_before, ft);
  n := n - 'before_nte';
  if bef is null then return n; end if;
  -- finalized again with the capped total still in the box: go on from the bill before the cap, plus what changed in the charges
  if p_before is null and nullif(o->>'before_nte','') is not null and abs(ft - (o->>'final_total')::numeric) < 0.005 then
    bef := (o->>'before_nte')::numeric
      + coalesce((select sum(nullif(l->>'amount','')::numeric) from jsonb_array_elements(case when jsonb_typeof(n->'lines') = 'array' then n->'lines' else '[]'::jsonb end) l),0)
      - coalesce((select sum(nullif(l->>'amount','')::numeric) from jsonb_array_elements(case when jsonb_typeof(o->'lines') = 'array' then o->'lines' else '[]'::jsonb end) l),0);
  end if;
  if coalesce(cap,0) > 0 and bef > cap + 0.005 then
    return n || jsonb_build_object('final_total', cap, 'before_nte', bef);
  end if;
  return n || jsonb_build_object('final_total', bef);
end $f$;
revoke all on function crm_private.acct_nte(uuid, jsonb, numeric) from public, anon, authenticated;

do $do$
declare d text; r text[]; prs text[][] := array[
 -- finalize
 [$a$    v_bill := nullif(p->'final'->>'final_total','')::numeric;
$a$, $b$    p := p || jsonb_build_object('final', crm_private.acct_nte(v_id, p->'final'));
    v_bill := nullif(p->'final'->>'final_total','')::numeric;
$b$],
 -- charges: the bill before the cap comes in "before"
 [$a$      final = coalesce(final,'{}'::jsonb)
        || case when p ? 'lines' then jsonb_build_object('lines', p->'lines', 'final_total', v_bill) else '{}'::jsonb end
$a$, $b$      final = case when p ? 'lines' or p ? 'nte' then v_final else coalesce(final,'{}'::jsonb) end
$b$],
 [$a$    if (p ? 'was') and exists (select 1 from crm_acct_base(v_id) b where abs($a$, $b$    if (p ? 'nte') and coalesce(nullif(p->>'nte','')::numeric, 0) < 0 then raise exception 'Not-to-Exceed cannot be below $0.'; end if;
    if (p ? 'was') and exists (select 1 from crm_acct_base(v_id) b where abs($b$],
 [$a$    update crm_job_acct set stage = 'finalized', finalized_at = coalesce(finalized_at, now())$a$, $b$    if p ? 'lines' or p ? 'nte' then
      select coalesce(a.final,'{}'::jsonb) into v_final from crm_job_acct a where a.opp_id = v_id;
      v_bill := case when p ? 'lines' then coalesce(nullif(p->>'before','')::numeric, v_bill)
        else coalesce(nullif(v_final->>'before_nte','')::numeric, (select b.bill from crm_acct_base(v_id) b)) end;
      v_final := crm_private.acct_nte(v_id, v_final || case when p ? 'lines' then jsonb_build_object('lines', p->'lines', 'final_total', v_bill) else '{}'::jsonb end
        || case when p ? 'nte' then jsonb_build_object('nte', coalesce(nullif(p->>'nte','')::numeric, 0)) else '{}'::jsonb end, v_bill);
      v_bill := (v_final->>'final_total')::numeric;
    end if;
    update crm_job_acct set stage = 'finalized', finalized_at = coalesce(finalized_at, now())$b$],
 [$a$    if p ? 'lines' then
      update crm_opportunities set actual_total = v_bill$a$, $b$    if p ? 'lines' or p ? 'nte' then
      update crm_opportunities set actual_total = v_bill$b$],
 [$a$  v_job text; v_n int; v_bill numeric;
$a$, $b$  v_job text; v_n int; v_bill numeric; v_final jsonb;
$b$]];
begin
  d := replace(pg_get_functiondef('public.crm_acct(text,jsonb)'::regprocedure), chr(13), '');
  if position('acct_nte' in d) = 0 then
    foreach r slice 1 in array prs loop
      if (length(d) - length(replace(d, r[1], ''))) <> length(r[1]) then raise exception 'not found exactly once: %', left(r[1], 80); end if;
      d := replace(d, r[1], r[2]);
    end loop;
    execute d;
  end if;
  d := replace(pg_get_functiondef('public.crm_opp_bundle(crm_opportunities)'::regprocedure), chr(13), '');
  if position('acct_final' in d) = 0 then
    r := array[$a$    'est_rev', md5(coalesce(r.estimate::text,'')),
$a$, $b$    'est_rev', md5(coalesce(r.estimate::text,'')),
    'acct_final', (select a.final from crm_job_acct a where a.opp_id = r.id and a.stage in ('finalized','closed') and nullif(a.final->>'final_total','') is not null),
$b$];
    if (length(d) - length(replace(d, r[1], ''))) <> length(r[1]) then raise exception 'bundle: not found exactly once'; end if;
    execute replace(d, r[1], r[2]);
  end if;
end $do$;
