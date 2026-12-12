-- Insights: keep lost / bad / cancel reasons and status dates current.
-- ins_q was only rebuilt by hand (ins_refresh), so leads lost in the last days had no reason
-- (Dec 2026 Lost Summary: 10 "(no reason)" rows vs SM). This updates only quotes whose status
-- changed recently, upserting into ins_q; it never deletes or truncates anything.
create or replace function public.ins_q_status_refresh(days int default 3)
returns int language plpgsql security definer set search_path to 'public' as $f$
declare n int;
begin
  with chg as (select distinct q from public.ins_status_ev where at > now() - make_interval(days => days) and q is not null),
  ev as (
    select e.q,
      (array_agg(e.reason order by e.at desc) filter (where e.to_status='lost'))[1] lost_reason, max(e.at) filter (where e.to_status='lost') lost_at,
      (array_agg(e.reason order by e.at desc) filter (where e.to_status='bad lead'))[1] bad_reason, max(e.at) filter (where e.to_status='bad lead') bad_at,
      (array_agg(e.reason order by e.at desc) filter (where e.to_status='cancelled'))[1] cancel_reason, max(e.at) filter (where e.to_status='cancelled') cancel_at,
      min(e.at) filter (where e.to_status='booked') booked_ev, max(e.at) filter (where e.to_status='completed') completed_ev, max(e.at) filter (where e.to_status='closed') closed_ev
    from public.ins_status_ev e where e.q in (select q from chg) group by e.q)
  insert into public.ins_q(q, lost_reason, lost_at, bad_reason, bad_at, cancel_reason, cancel_at, booked_ev, completed_ev, closed_ev)
  select q, lost_reason, lost_at, bad_reason, bad_at, cancel_reason, cancel_at, booked_ev, completed_ev, closed_ev from ev
  on conflict (q) do update set
    lost_reason   = coalesce(excluded.lost_reason, public.ins_q.lost_reason),
    lost_at       = coalesce(excluded.lost_at, public.ins_q.lost_at),
    bad_reason    = coalesce(excluded.bad_reason, public.ins_q.bad_reason),
    bad_at        = coalesce(excluded.bad_at, public.ins_q.bad_at),
    cancel_reason = coalesce(excluded.cancel_reason, public.ins_q.cancel_reason),
    cancel_at     = coalesce(excluded.cancel_at, public.ins_q.cancel_at),
    booked_ev     = coalesce(public.ins_q.booked_ev, excluded.booked_ev),
    completed_ev  = coalesce(excluded.completed_ev, public.ins_q.completed_ev),
    closed_ev     = coalesce(excluded.closed_ev, public.ins_q.closed_ev);
  get diagnostics n = row_count;
  return n;
end $f$;
revoke all on function public.ins_q_status_refresh(int) from public, anon, authenticated;

select cron.schedule('insights-status-refresh', '3,13,23,33,43,53 * * * *',
  $c$set statement_timeout=0; select public.ins_q_status_refresh(3)$c$);
