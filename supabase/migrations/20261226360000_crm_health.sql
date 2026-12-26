-- System Check page (health.js): when each source of data last brought something in, card payments still unchecked after a day,
-- scheduled jobs that failed in the last 24 hours, and page errors of the last 7 days. Admins only, reads only.
create or replace function public.crm_health() returns jsonb language plpgsql stable security definer set search_path = public as $f$
declare me crm_users := crm_me(); c jsonb := '[]'::jsonb;
begin
  if me.role is distinct from 'admin' then raise exception 'Only an admin can see this page'; end if;
  -- max_h: how long a source may be quiet before that is a problem
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'at',at,'max_h',h)),'[]'::jsonb) into c from (values
    ('smartmoving',(select max(synced_at) from sm_opportunities),12),
    ('comms',(select max(synced_at) from comm_events),14),
    ('mail',(select max(synced_at) from info_mail),36),
    ('gps',(select max(updated_at) from motive_vehicles),1),
    ('marketing',(select max(updated_at) from crm_mkt_daily),36),
    ('backup',(select max(at) from crm_job_backup),72)) v(id,at,h);
  return jsonb_build_object('now',now(),'sources',c,
    'pay_stuck',(select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'q',o.quote_number,'n',o.customer_name,'amount',s.amount,'at',s.created_at) order by s.created_at),'[]'::jsonb)
       from (select opp_id,amount,created_at from crm_stripe_sessions where status='open' and created_at < now()-interval '26 hours'
             union all select opp_id,amount,created_at from crm_pay_sessions where status='open' and created_at < now()-interval '26 hours') s join crm_opportunities o on o.id=s.opp_id),
    'jobs',(select coalesce(jsonb_agg(x order by x->>'name'),'[]'::jsonb) from (select jsonb_build_object('name',j.jobname,'failed',count(*) filter (where d.status='failed'),'runs',count(*),
         'last_ok',max(d.start_time) filter (where d.status='succeeded'),'last_bad',max(d.start_time) filter (where d.status='failed'),'msg',max(left(d.return_message,200)) filter (where d.status='failed')) x
       from cron.job j join cron.job_run_details d on d.jobid=j.jobid where j.active and d.start_time > now()-interval '24 hours' group by j.jobname having count(*) filter (where d.status='failed') > 0) z),
    'errors',(select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'msg',msg,'page',page,'screen',screen,'who',who,'n',n,'first',first_at,'last',last_at) order by last_at desc),'[]'::jsonb)
       from (select * from crm_client_errors where last_at > now()-interval '7 days' order by last_at desc limit 60) e));
end $f$;
revoke all on function public.crm_health() from public, anon;
grant execute on function public.crm_health() to authenticated;
