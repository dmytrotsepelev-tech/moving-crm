-- Texts from our own movers (their "C" to confirm a job, answers to the crew texts) are not customer messages: they stay out of the Inbox,
-- the unread count and Tasks "Not answered" (Daniel, Dec 29 2026). A mover's number counts when it is in pay_movers or sm_crew_members
-- and no job has it as the customer's phone. Dispatch still shows who confirmed. Nothing is deleted.
do $m$
declare d text; n text; c int;
begin
  d := pg_get_functiondef('crm_private.inbox_ev()'::regprocedure);
  if position('crewk' in d) > 0 then return; end if;
  n := replace(d, 'with e(k,inb,at,rid,s,opp,q) as materialized (',
    'with crewk as materialized (select distinct right(crm_digits(x.ph),10) k from (select phone ph from pay_movers union all select phone from sm_crew_members union all select mobile from sm_crew_members) x
      where length(crm_digits(x.ph))>=10 and not exists (select 1 from crm_opportunities o where right(crm_digits(o.phone),10)=right(crm_digits(x.ph),10))),
 e(k,inb,at,rid,s,opp,q) as materialized (');
  n := replace(n, 'and length(crm_digits(client_phone))>=10' || chr(10), 'and length(crm_digits(client_phone))>=10 and right(crm_digits(client_phone),10) not in (select k from crewk)' || chr(10));
  if n = d or position('not in (select k from crewk)' in n) = 0 then raise exception 'inbox_ev has changed'; end if;
  execute n;
  select count(*) into c from crm_private.inbox_ev() i where i.s='rc' and exists (select 1 from pay_movers p where right(crm_digits(p.phone),10)=i.k)
     and not exists (select 1 from crm_opportunities o where right(crm_digits(o.phone),10)=i.k);
  if c > 0 then raise exception 'mover texts still in the inbox: %', c; end if;
end $m$;
