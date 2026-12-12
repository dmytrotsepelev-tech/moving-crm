-- Speed thread (Dec 12): background refreshes were taking ~10 minutes of database time per hour on a 1 GB instance,
-- pushing the CRM's data out of memory so screens loaded in 4-8 s instead of under 0.5 s. Applied with apply_migration.

-- 1) Insights "first sent" cache: refresh only quotes with a recent "Quote sent" activity (uses the index on at);
--    the full ins_sent_refresh() still runs once a night to catch old rows from the overnight backfill.
create or replace function public.ins_sent_refresh_recent() returns int
language sql security definer set search_path to 'public' as $$
  with q as (
    select distinct quote_number from cust_sm_activity
     where at > now() - interval '3 days' and body like 'Quote sent to customer%' and quote_number is not null),
  x as (
    insert into ins_sent (quote_number, fs)
      select a.quote_number, min(a.at) from cust_sm_activity a join q using (quote_number)
       where a.body like 'Quote sent to customer%' and a.at is not null group by 1
    on conflict (quote_number) do update set fs = excluded.fs where ins_sent.fs is distinct from excluded.fs
    returning 1)
  select count(*)::int from x
$$;
revoke all on function public.ins_sent_refresh_recent() from public, anon, authenticated;

-- 2) Old home cache: compute the shared "extra" part once per run instead of once per range, and redo the
--    year ranges only when they are older than 5 hours (crm_home_cached recomputes anything older than 6 h).
create or replace function public.crm_home_refresh() returns void
language plpgsql security definer set search_path to 'public' as $function$
declare t date := (now() at time zone 'America/Los_Angeles')::date; r record; j jsonb; ex jsonb;
begin
 perform crm_fill_booked_at();
 ex := crm_home_extra();
 for r in select * from (values
   (date_trunc('month',t)::date, (date_trunc('month',t)+interval '1 month - 1 day')::date, true),
   ((date_trunc('month',t)-interval '1 month')::date, (date_trunc('month',t)-interval '1 day')::date, false),
   (date_trunc('year',t)::date, (date_trunc('year',t)+interval '1 year - 1 day')::date, false),
   ((date_trunc('year',t)-interval '1 year')::date, (date_trunc('year',t)-interval '1 day')::date, false),
   ((date_trunc('month',t)-interval '11 months')::date, (date_trunc('month',t)+interval '1 month - 1 day')::date, false)) v(a,b,always) loop
  if not r.always and exists (select 1 from crm_home_cache c where c.d1=r.a and c.d2=r.b and c.at > now() - interval '5 hours') then
    continue;
  end if;
  j := crm_home_dash(r.a,r.b) || ex;
  insert into crm_home_cache(d1,d2,data,at) values (r.a,r.b,j,now()) on conflict (d1,d2) do update set data=excluded.data, at=now();
 end loop;
 delete from crm_home_cache where at < now() - interval '2 days';
end $function$;
revoke all on function public.crm_home_refresh() from public, anon, authenticated;

-- 3) Schedules: Insights sent cache every 10 min (recent only) + full nightly; old home cache every 30 min.
select cron.alter_job((select jobid from cron.job where jobname='insights-sent-refresh'), command := 'select public.ins_sent_refresh_recent()');
select cron.schedule('insights-sent-full', '40 11 * * *', 'set statement_timeout=0; select public.ins_sent_refresh()');
select cron.alter_job((select jobid from cron.job where jobname='crm-home-refresh'), schedule := '*/30 * * * *');
