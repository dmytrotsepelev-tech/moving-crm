-- Sales Person Activity Details: built from SM's own activity records, worded like SM.
-- Calls/texts/emails go to the user who made them; quote sent, booked, lost, bad lead and
-- follow-up events go to the opportunity's sales person (SM does the same).
do $mig$
declare d text; s int; e int; old_blk text; new_blk text;
begin
  d := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  if strpos(d, 'sp_det_ev as (') > 0 then raise notice 'already applied'; return; end if;
  s := strpos(d, 'select jsonb_agg(jsonb_build_object(''_id'',o.id,''Activity Time'',(a.at at time zone ''America/Los_Angeles''),''Details'',');
  if s = 0 then raise exception 'sp_act_det block not found'; end if;
  e := strpos(substr(d, s), 'left join crm_opportunities o on o.quote_number=a.q;');
  if e = 0 then raise exception 'sp_act_det block end not found'; end if;
  old_blk := substr(d, s, e - 1 + length('left join crm_opportunities o on o.quote_number=a.q;'));
  new_blk := $blk$with t as (select (d1::timestamp at time zone 'America/Los_Angeles') t1, ((d2+1)::timestamp at time zone 'America/Los_Angeles') t2),
      sm_um as (select u->>'id' id, trim(u->>'displayName') nm from sm_reference r, jsonb_array_elements(r.data->'settings/users/office') u
                where r.kind='sm_settings' and r.key='/settings/user-management'),
      a0 as (select distinct on (c.quote_number, c.kind, c.raw->>'id', c.raw->>'description', c.raw->>'createdAtUtc')
                    c.quote_number q, c.kind, c.at, c.raw
             from cust_sm_activity c, t where c.at >= t.t1 and c.at < t.t2 and c.raw ? 'id'
               and c.kind in ('call','text','email','edited')),
      sp_det_ev as (
        select um.nm person, a0.q, a0.at,
               case when a0.kind='call' then case when a0.raw->>'callType'='Inbound' then 'Call received from ' else 'Call made to ' end
                    when a0.kind='text' then 'Text sent to ' else 'Email sent to ' end pre
        from a0 join sm_um um on um.id = case when a0.kind='call' then a0.raw->>'createdById' else a0.raw->>'sentById' end
        where a0.kind='call' or a0.raw->>'isOutbound'='true'
        union all
        select o.rep, a0.q, a0.at,
               case when a0.raw->>'description' = 'Quote sent to customer.' then 'Quote sent to '
                    when a0.raw->>'description' like 'Status changed to Booked%' then 'Opportunity booked for '
                    when a0.raw->>'description' like 'Status changed to Lost%' then 'Opportunity marked lost for '
                    when a0.raw->>'description' like 'Status changed to Bad Lead%' then 'Opportunity marked bad for '
                    else 'Follow-up "'||substring(a0.raw->>'description' from '[Ff]ollow-up ''(.*)'' due ')||'" '
                         ||substring(a0.raw->>'description' from '(completed|created)\.$')||' for ' end
        from a0 join ins_opp o on o.q=a0.q
        where a0.kind='edited' and (a0.raw->>'description' = 'Quote sent to customer.'
               or a0.raw->>'description' ~ '^Status changed to (Booked|Lost|Bad Lead)'
               or a0.raw->>'description' ~ '[Ff]ollow-up ''.*'' due .* (completed|created)\.$')
        union all
        select ca.created_by, o.quote_number, ca.created_at,
               case ca.kind when 'call' then 'Call made to ' when 'text' then 'Text sent to ' else 'Email sent to ' end
        from crm_activities ca join crm_opportunities o on o.id=ca.opp_id, t
        where ca.created_at >= t.t1 and ca.created_at < t.t2 and ca.kind in ('call','text','email') and coalesce(ca.deleted,false)=false
          and ca.created_by is not null and o.quote_number < 900000
          and not exists (select 1 from sm_opportunities s where s.quote_number=o.quote_number))
      select jsonb_agg(jsonb_build_object('_id',o.id,'Activity Time',(ev.at at time zone 'America/Los_Angeles'),
               'Details', ev.pre||coalesce(nullif(trim(s.data->'customer'->>'name'),''), nullif(trim(o.customer_name),''), '#'||ev.q)) order by ev.at) into res
      from (select * from sp_det_ev where (nullif(p->>'person','') is null or trim(person) = trim(p->>'person')) order by at limit 3000) ev
      left join crm_opportunities o on o.quote_number=ev.q
      left join sm_opportunities s on s.quote_number=ev.q;$blk$;
  d := replace(d, old_blk, new_blk);
  execute d;
end $mig$;
