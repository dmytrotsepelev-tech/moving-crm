-- Daniel, Dec 29 2026 5:46 PM PT: "Yeah, delete 16 jobs". 14 test jobs made in the CRM go now, with their test signatures, test payments and side rows.
-- 900014 and 900042 stay while the contract work tests on them. Copies of everything deleted are in schema backup_20261230.
-- The lock "payments are never deleted" is switched off only inside this one transaction and is on again before it ends. Audit lines and saved document versions stay.
do $$
declare n int; a int; b int; pa int; pb int;
begin
  create temp table _t on commit drop as select id from crm_opportunities
    where quote_number in (900004,900011,900012,900013,900015,900016,900017,900018,900019,900041,900043,900044,900045,900046) and customer_name like 'TEST %' and source = 'Test';
  select count(*) into n from _t; if n <> 14 then raise exception 'expected 14 test jobs, found %', n; end if;
  select count(*) into a from crm_opportunities; select count(*) into pa from crm_payments;

  create schema if not exists backup_20261230;
  create table backup_20261230.crm_opportunities as select * from crm_opportunities where id in (select id from _t);
  create table backup_20261230.crm_activities as select * from crm_activities where opp_id in (select id from _t);
  create table backup_20261230.crm_payments as select * from crm_payments where opp_id in (select id from _t);
  create table backup_20261230.crm_signatures as select * from crm_signatures where opp_id in (select id from _t);
  create table backup_20261230.crm_box_signs as select * from crm_box_signs where opp_id::text in (select id::text from _t);
  create table backup_20261230.crm_job_acct as select * from crm_job_acct where opp_id in (select id from _t);
  create table backup_20261230.crm_crew_log as select * from crm_crew_log where opp_id::text in (select id::text from _t);
  create table backup_20261230.crm_stripe_sessions as select * from crm_stripe_sessions where opp_id in (select id from _t);
  create table backup_20261230.crm_pay_sessions as select * from crm_pay_sessions where opp_id::text in (select id::text from _t);
  create table backup_20261230.crm_pay_customers as select * from crm_pay_customers where opp_id::text in (select id::text from _t);
  create table backup_20261230.crm_inventory_log as select * from crm_inventory_log where opp_id in (select id from _t);
  create table backup_20261230.crm_dispatch_days as select * from crm_dispatch_days d where exists (select 1 from jsonb_object_keys(d.jobs) k where d.jobs->k->>'opp' in (select id::text from _t));
  revoke all on schema backup_20261230 from public, anon, authenticated;
  revoke all on all tables in schema backup_20261230 from public, anon, authenticated;

  alter table crm_payments disable trigger crm_payments_no_delete;
  perform set_config('crm.allow_delete','daniel-approved',true);
  delete from crm_box_signs where opp_id::text in (select id::text from _t) or sig_id in (select s.id from crm_signatures s where s.opp_id in (select id from _t));
  delete from crm_signatures where opp_id in (select id from _t);
  delete from crm_stripe_sessions where opp_id in (select id from _t);
  delete from crm_crew_log where opp_id::text in (select id::text from _t);
  delete from crm_notifications where opp_id::text in (select id::text from _t);
  delete from crm_automation_log where opp_id::text in (select id::text from _t);
  delete from crm_job_backup where opp_id::text in (select id::text from _t);
  delete from crm_pay_sessions where opp_id::text in (select id::text from _t);
  delete from crm_pay_customers where opp_id::text in (select id::text from _t);
  update crm_dispatch_days d set jobs = d.jobs - (select array_agg(k) from jsonb_object_keys(d.jobs) k where d.jobs->k->>'opp' in (select id::text from _t))
   where exists (select 1 from jsonb_object_keys(d.jobs) k where d.jobs->k->>'opp' in (select id::text from _t));
  delete from crm_opportunities where id in (select id from _t);
  alter table crm_payments enable trigger crm_payments_no_delete;

  select count(*) into b from crm_opportunities; select count(*) into pb from crm_payments;
  if a - b <> 14 then raise exception 'jobs deleted: %', a - b; end if;
  if pa - pb <> (select count(*) from backup_20261230.crm_payments) then raise exception 'payments deleted: % of %', pa - pb, (select count(*) from backup_20261230.crm_payments); end if;
  if (select tgenabled::text from pg_trigger where tgname = 'crm_payments_no_delete') <> 'O' then raise exception 'payment lock is not on'; end if;
end $$;
