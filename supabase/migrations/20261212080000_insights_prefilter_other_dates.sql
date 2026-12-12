-- Smart Insights: candidate pick for Booked / Lost / Cancel / Completed / Closed / Sent dates
-- without reading the large SM copy (same date rules as the ins_opp view).
create or replace function public.ins_cand_ids(eff text, d1 date, d2 date) returns uuid[]
language sql stable security definer set search_path = public, extensions as $f$
 select coalesce(array_agg(o.id),'{}') from crm_opportunities o
  left join (select c.opp_id,
       max(c.created_at) filter (where c.body ~* '→ *lost$') lost_at,
       max(c.created_at) filter (where c.body ~* '→ *cancelled$') cancel_at,
       min(c.created_at) filter (where c.body ~* '→ *booked$') booked_at
     from crm_activities c where c.kind='status' and coalesce(c.deleted,false)=false group by c.opp_id) lv on lv.opp_id=o.id
  left join ins_q x on x.q=o.quote_number
  left join ins_sent qs on qs.quote_number=o.quote_number
 where (case coalesce(eff,'service')
   when 'received' then (o.created_at at time zone 'America/Los_Angeles')::date
   when 'booked' then coalesce(o.booked_at, x.booked_at, (coalesce(x.booked_ev, lv.booked_at) at time zone 'America/Los_Angeles')::date)
   when 'lost' then (greatest(lv.lost_at, x.lost_at) at time zone 'America/Los_Angeles')::date
   when 'cancel' then coalesce((greatest(lv.cancel_at, x.cancel_at) at time zone 'America/Los_Angeles')::date, o.service_date)
   when 'completed' then coalesce(x.completed_at, (x.completed_ev at time zone 'America/Los_Angeles')::date)
   when 'closed' then coalesce(x.closed_at, (x.closed_ev at time zone 'America/Los_Angeles')::date)
   when 'sent' then (coalesce(least(o.sent_at, qs.fs), o.sent_at, qs.fs) at time zone 'America/Los_Angeles')::date
   else o.service_date end) between d1 and d2
$f$;
revoke all on function public.ins_cand_ids(text,date,date) from public, anon, authenticated;

do $mig$
declare s text; old text := $o$      elsif ins_eff not in ('booked','lost','cancel','completed','closed','sent') then
        select coalesce(array_agg(c.id),'{}') into ins_cand from crm_opportunities c where c.service_date between d1 and d2;
      end if;$o$;
begin
  s := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  if position('ins_cand_ids' in s) > 0 then return; end if;
  if position(old in s) = 0 then raise exception 'prefilter block not found'; end if;
  s := replace(s, old, $n$      elsif ins_eff not in ('booked','lost','cancel','completed','closed','sent') then
        select coalesce(array_agg(c.id),'{}') into ins_cand from crm_opportunities c where c.service_date between d1 and d2;
      else
        ins_cand := ins_cand_ids(ins_eff, d1, d2);
      end if;$n$);
  execute s;
end $mig$;
