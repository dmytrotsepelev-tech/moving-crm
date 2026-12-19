-- Sales Person Activity Summary counted like SmartMoving (checked Dec 2026 vs SM).
-- Reads SM's own call/text/email records (cust_sm_activity API rows) instead of the stale ins_act copy:
--   calls = calls logged by the person (createdById), RingCentral = has ringCentralCallMetadata, Manual = without,
--   No Answer / Connected / Other = outbound call outcome, Inbound = callType Inbound;
--   texts/emails = outbound, sentById = the person. Person names from SM user list (sm_reference user-management).
-- # Opportunities = leads received in the period by sales person; # Booked / $ Booked = booked date in the period (estimate);
-- # Follow-ups Completed = SM "Follow-up '...' completed." events, credited to the job's sales person.
-- CRM-only jobs (not in SM) count CRM calls/texts/emails/follow-ups by CRM user. Test quotes 900000+ left out.
do $$
declare f text; i int; j int; k int; blk text; nb text;
begin
  f := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  i := strpos(f, 'rpt in (''sp_act_sum'',''sp_act_det'') then');
  if i=0 then raise exception 'sp_act block not found'; end if;
  j := i + strpos(substr(f,i), 'with a as (select * from ins_act where at >=') - 1;
  k := i + strpos(substr(f,i), 'and (f_rep is null or ppl.person=f_rep);') - 1 + length('and (f_rep is null or ppl.person=f_rep);');
  if j<i or k<j then
    if strpos(f,'sm_um as (')>0 then raise notice 'already applied'; return; end if;
    raise exception 'summary part not found';
  end if;
  nb := $q$with t as (select (d1::timestamp at time zone 'America/Los_Angeles') t1, ((d2+1)::timestamp at time zone 'America/Los_Angeles') t2),
      sm_um as (select u->>'id' id, trim(u->>'displayName') nm from sm_reference r, jsonb_array_elements(r.data->'settings/users/office') u
                where r.kind='sm_settings' and r.key='/settings/user-management'),
      a0 as (select c.kind, c.raw from cust_sm_activity c, t where c.at >= t.t1 and c.at < t.t2 and c.raw ? 'id' and c.kind in ('call','text','email')),
      a as (
        select um.nm person, a0.kind,
               case when a0.kind='call' then case when a0.raw->>'callType'='Inbound' then 'in' else 'out' end
                    when a0.raw->>'isOutbound'='true' then 'out' else 'in' end dir,
               (jsonb_typeof(a0.raw->'ringCentralCallMetadata') = 'object') rc, a0.raw->>'outcome' outcome
        from a0 join sm_um um on um.id = case when a0.kind='call' then a0.raw->>'createdById' else a0.raw->>'sentById' end
        union all
        select ca.created_by, ca.kind, 'out', false, null
        from crm_activities ca join crm_opportunities o on o.id=ca.opp_id, t
        where ca.created_at >= t.t1 and ca.created_at < t.t2 and ca.kind in ('call','text','email') and coalesce(ca.deleted,false)=false
          and ca.created_by is not null and o.quote_number < 900000
          and not exists (select 1 from sm_opportunities s where s.quote_number=o.quote_number)),
      st as (select o.rep person, count(*) bk, coalesce(sum(o.est_total),0) bk_amt
               from ins_opp o where o.booked between d1 and d2 and o.q < 900000 group by o.rep),
      qs as (select rep person, count(*) n from ins_opp where (sent_at at time zone 'America/Los_Angeles')::date between d1 and d2 and q < 900000 group by rep),
      fu as (select person, count(*) n from (
               select o.rep person from cust_sm_activity c join ins_opp o on o.q=c.quote_number, t
               where c.at >= t.t1 and c.at < t.t2 and c.kind='edited' and c.raw ? 'id'
                 and c.raw->>'description' ilike 'Follow-up %' and c.raw->>'description' ilike '% completed.'
               union all
               select ca.created_by from crm_activities ca join crm_opportunities o on o.id=ca.opp_id
               where ca.done and coalesce(ca.deleted,false)=false and ca.due_at between d1 and d2 and o.quote_number < 900000
                 and not exists (select 1 from sm_opportunities s where s.quote_number=o.quote_number)) z group by person),
      ag as (select person, count(*) filter (where kind='email' and dir='out') em,
               count(*) filter (where kind='call') calls, count(*) filter (where kind='call' and dir='out' and not rc) manual,
               count(*) filter (where kind='call' and dir='out' and rc) rcn, count(*) filter (where kind='call' and dir='out' and outcome ilike 'noanswer%') na,
               count(*) filter (where kind='call' and dir='out' and outcome ilike 'connected%') con,
               count(*) filter (where kind='call' and dir='out' and coalesce(outcome,'') not ilike 'noanswer%' and coalesce(outcome,'') not ilike 'connected%') oth,
               count(*) filter (where kind='call' and dir='in') inb, count(*) filter (where kind='text' and dir='out') tx
             from a group by person),
      oc as (select rep person, count(*) n from ins_opp where received between d1 and d2 and q < 900000 group by rep),
      ppl as (select person from ag where calls+tx+em>0 union select person from st union select person from qs union select person from oc union select person from fu)
      select jsonb_agg(jsonb_build_object('Sales Person',ppl.person,'# Booked',coalesce(st.bk,0),'# Quotes Sent',coalesce(qs.n,0),'# Opportunities',coalesce(oc.n,0),
        '# Emails',coalesce(ag.em,0),'# Total Calls',coalesce(ag.calls,0),'# Calls (Manual)',coalesce(ag.manual,0),'# Calls (RingCentral)',coalesce(ag.rcn,0),
        '# Calls - No Answer',coalesce(ag.na,0),'# Calls - Connected',coalesce(ag.con,0),'# Calls - Other',coalesce(ag.oth,0),'# Inbound Calls',coalesce(ag.inb,0),
        '# Texts Sent',coalesce(ag.tx,0),'# Follow-ups Completed',coalesce(fu.n,0),'# Auto Follow-ups Removed',0,'$ Booked',round(coalesce(st.bk_amt,0),2)) order by ppl.person) into res
      from ppl left join ag on ag.person=ppl.person left join st on st.person=ppl.person left join qs on qs.person=ppl.person left join fu on fu.person=ppl.person left join oc on oc.person=ppl.person
      where ppl.person not in ('(unassigned)','System User','API User','Note','Admin','Claude (test)') and ppl.person !~ '^(Bounced|Delivered|Opened|Sent) ' and (f_rep is null or ppl.person=f_rep);$q$;
  execute substr(f,1,j-1) || nb || substr(f,k);
end $$;
