-- Moved jobs copied from Smart Moving kept the first estimate as their total on every screen except Accounting,
-- which reads the final bill from sm_acct_jobs. Fill the empty final bill from that same copy, now and on each sync.
-- Only empty ones, only finalized with a bill above zero, never a job finalized in the CRM. updated_at stays, so the copy goes on.
create or replace function public.crm_sm_final_bills() returns integer language plpgsql security definer set search_path = public as $f$
declare n integer;
begin
  update crm_opportunities o set actual_total = s.inv
  from (select j.quote_number, sum(nullif(j.row->>'invoiceAmount','')::numeric) inv,
          bool_and(coalesce((j.detail->>'isFinalized')::boolean, j.status = 'Closed')) fin
        from sm_acct_jobs j group by j.quote_number) s
  where s.quote_number = o.quote_number and s.fin and s.inv > 0
    and o.imported and o.actual_total is null and o.status in ('completed','closed')
    and abs(s.inv - coalesce(o.est_total,0)) > 0.005
    and not exists (select 1 from crm_job_acct a where a.opp_id = o.id and nullif(a.final->>'final_total','') is not null);
  get diagnostics n = row_count;
  return n;
end $f$;
revoke all on function public.crm_sm_final_bills() from public, anon, authenticated;

do $d$
declare s text := pg_get_functiondef('public.crm_sync_from_sm()'::regprocedure); t text;
begin
  if position('crm_sm_final_bills' in s) > 0 then return; end if;
  t := replace(s, '  perform public.crm_sm_fill_details();',
    E'  perform public.crm_sm_fill_details();\n  begin perform public.crm_sm_final_bills(); exception when others then raise warning ''crm_sm_final_bills: %'', sqlerrm; end;');
  if t = s then raise exception 'crm_sync_from_sm changed, patch not applied'; end if;
  execute t;
end $d$;

select public.crm_sm_final_bills();
