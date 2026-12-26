-- Ten views (customer phones, emails, message timeline, prices, unhappy clients) could be read by anyone who had the
-- web address and the public key that every page of the site contains: views run with the owner's rights, so the
-- row security on the tables behind them did not apply. No screen reads them directly; database functions
-- (owner's rights) and the server key (service_role) keep working.
-- Undo: grant select on <view> to anon, authenticated;
revoke all on public.client_comm_summary, public.cust_email_map, public.cust_phone_map, public.cust_timeline,
  public.ins_jobs_src, public.mc_claim_open_contacts, public.mc_unhappy_contacts, public.pricing_local2,
  public.pricing_quote2, public.pricing_size_ex, public.pay_period_balances, public.pay_stub_stage_resolved
  from anon, authenticated;

-- New tables and views start closed too. Screens go through functions, so nothing needs a direct grant.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;

-- Left over from one import in November: anyone could add rows to the jobs report.
drop policy if exists tmp_load_insert on public.sm_all_jobs_report;
revoke all on public.sm_all_jobs_report from anon, authenticated;

-- Helpers that only other database functions, scheduled jobs or the server call. They check no sign-in themselves.
revoke execute on function
  public.crm_job_people(integer), public.crm_next_quote(), public.crm_notify(text,text,text,uuid,uuid,text),
  public.crm_auto_fire(uuid,text), public.crm_auto_step_task(uuid,text,integer),
  public.crm_crew_confirm_apply(text,text,timestamptz), public.crm_daily_check(), public.crm_review_automatch(),
  public.ins_active_rep(text), public.sm_activity_dom_queue(integer), public.sm_estimate_queue(integer),
  public.crm_crew_payout(uuid), public.crm_tpl_render(text,uuid,jsonb), public.crm_mover_by_name(text),
  public.crm_mail_ovr(text,jsonb)
  from public, anon, authenticated;
grant execute on function
  public.crm_job_people(integer), public.crm_next_quote(), public.crm_notify(text,text,text,uuid,uuid,text),
  public.crm_auto_fire(uuid,text), public.crm_auto_step_task(uuid,text,integer),
  public.crm_crew_confirm_apply(text,text,timestamptz), public.crm_daily_check(), public.crm_review_automatch(),
  public.ins_active_rep(text), public.sm_activity_dom_queue(integer), public.sm_estimate_queue(integer),
  public.crm_crew_payout(uuid), public.crm_tpl_render(text,uuid,jsonb), public.crm_mover_by_name(text),
  public.crm_mail_ovr(text,jsonb)
  to service_role;

-- The same index twice on three busy tables: every save paid for both.
drop index if exists public.crm_opp_service_idx;
drop index if exists public.cust_sm_activity_quote_idx;
drop index if exists public.sm_opp_list_quote;
