-- Dec 29, 2026 (Daniel): the "customer will not be present at the delivery" box is signed with a finger too (box 2), and a box that was signed
-- by accident can be taken off again while the contract is not finished. The old drawing is kept as voided.
do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('public.crm_portal_mover_sign(uuid,jsonb)'::regprocedure);
  n := replace(d, 'b not in (1,3,4,5)', 'b not in (1,2,3,4,5)');
  if n = d then raise exception 'contract_box2: piece 1'; end if; d := n;
  n := replace(d, $a$when 3 then 'Mover Signature (pre-authorized delivery)'$a$, $a$when 2 then 'Customer Signature (will not be present at the delivery)' when 3 then 'Mover Signature (pre-authorized delivery)'$a$);
  if n = d then raise exception 'contract_box2: piece 2'; end if; d := n;
  n := replace(replace(d, $a$case when b = 4 then 'Customer$a$, $a$case when b in (2,4) then 'Customer$a$), $a$  if p->>'action' = 'sign' then$a$, $a$  if p->>'action' = 'clear' then
    if done then raise exception 'The contract is finished. Please call the office to change a signature.'; end if;
    update crm_box_signs set voided = true where opp_id = r.id and doc_id = did and sig_id is null and box = (p->>'box')::int and not voided returning label into lab;
    if found then insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'status',coalesce(ttl,'Contract')||': '||lab||' removed on the customer page before the contract was finished','Customer page'); end if;
  elsif p->>'action' = 'sign' then$a$);
  if n = d or position('in (2,4)' in n) = 0 then raise exception 'contract_box2: piece 3'; end if; execute n;
end $mig$;
