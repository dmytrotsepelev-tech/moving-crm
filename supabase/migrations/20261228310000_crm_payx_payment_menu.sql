-- Payment menu like SmartMoving: Refund on a cash / check / Zelle payment, Resend Receipt and Change Category.
create or replace function pg_temp.crm_patch(fn regprocedure, pairs text[]) returns void language plpgsql as $p$
declare d text := replace(pg_get_functiondef(fn), chr(13), ''); i int; a text; b text;
begin
  for i in 1 .. array_length(pairs, 1) loop
    a := replace(pairs[i][1], chr(13), ''); b := replace(pairs[i][2], chr(13), '');
    if (length(d) - length(replace(d, a, ''))) <> length(a) then
      raise exception '% part % was not found exactly once', fn, i;
    end if;
    d := replace(d, a, b);
  end loop;
  execute d;
end $p$;

select pg_temp.crm_patch('public.crm_payx(text,jsonb)'::regprocedure, array[
  array[$a$reason not in ('Credit/Debit Chargeback','E-Check Chargeback','Other')$a$,
        $b$reason not in ('Credit/Debit Chargeback','E-Check Chargeback','Other','Refund')$b$],
  array[$a$    select coalesce(-sum(x.amount),0) into used from crm_payments x$a$,
        $b$    if reason = 'Refund' and ref is not null then raise exception 'This payment was made online. Use Refund on it, so the money goes back to the card.'; end if;
    select coalesce(-sum(x.amount),0) into used from crm_payments x$b$],
  array[$a$values (pay.opp_id,-amt,pay.method,'adjustment',dt,$a$,
        $b$values (pay.opp_id,-amt,pay.method,case when reason='Refund' then 'refund' else 'adjustment' end,dt,$b$],
  array[$a$'Payment adjustment recorded: $'||to_char(amt,'FM999,999,990.00')||' ('||reason||'). No funds processed.'$a$,
        $b$case when reason='Refund' then 'Refund recorded: $'||to_char(amt,'FM999,999,990.00')||' given back ('||coalesce(pay.method,'payment')||')' else 'Payment adjustment recorded: $'||to_char(amt,'FM999,999,990.00')||' ('||reason||'). No funds processed.' end$b$],
  array[$a$  if action = 'adjust_undo' then$a$,
        $b$  ---------------------------------------------------------------- Change Category (Deposit / Balance Due) and Resend Receipt
  if action in ('category','receipt') then
    select * into pay from crm_payments where id = (p->>'id')::uuid for update;
    if not found or pay.voided then raise exception 'Payment not found'; end if;
    if pay.adj_of is not null or pay.amount <= 0 or pay.kind = 'tip' then raise exception 'Pick a payment, not a refund, an adjustment or a tip.'; end if;
    ref := substring(coalesce(pay.note,'') from '((cs_|pi_)[A-Za-z0-9_]+)');
    if action = 'category' then
      if not crm_role_has(me.role,'RefundOrDeletePayment') then raise exception 'Your role can''t change payments. An admin can turn on "Refund or Delete Payment" in Roles & Permissions.'; end if;
      if coalesce(p->>'kind','') not in ('deposit','payment') then raise exception 'Pick the category.'; end if;
      -- refunds of the same charge are matched by category, so they follow
      update crm_payments x set kind = p->>'kind' where x.id = pay.id
         or (ref is not null and x.opp_id = pay.opp_id and x.adj_of is null and x.amount < 0 and x.kind = pay.kind and x.note like '%'||ref||'%');
      update crm_opportunities set updated_at = now() where id = pay.opp_id returning * into r;
      insert into crm_activities(opp_id,kind,body,created_by) values (pay.opp_id,'payment','Payment of $'||to_char(pay.amount,'FM999,999,990.00')||' is now a '||case when p->>'kind'='deposit' then 'Deposit' else 'Balance Due payment' end, me.name);
      return jsonb_build_object('ok',true,'bundle',crm_opp_bundle(r));
    end if;
    select * into o from crm_opportunities where id = pay.opp_id;
    if o.extra ? 'card_reject' or (o.extra ? 'card_mismatch' and o.extra#>'{card_mismatch,cleared}' is null) or (o.extra ? 'card_unverified' and o.extra#>'{card_unverified,cleared}' is null) then
      raise exception 'The card on this job is still being verified, so its receipt is not sent yet.';
    end if;
    -- the receipt carries the day of the payment, not today
    perform set_config('crm.receipt_day', pay.paid_at::text, true);
    perform set_config('crm.receipt_by', coalesce(me.name,''), true);
    perform crm_pay_receipt(o, pay.amount, coalesce(replace(substring(coalesce(pay.note,'') from 'plus \$([0-9,]+\.[0-9]{2}) card fee'),',','')::numeric,0), pay.kind,
      regexp_replace(coalesce(nullif(pay.method,''),'Payment'),'\s*\((stripe|smart moving)\)','','i'), coalesce(ref,'Move #'||o.quote_number));
    return jsonb_build_object('ok',true,'to',o.email);
  end if;

  if action = 'adjust_undo' then$b$]]);

select pg_temp.crm_patch('public.crm_pay_receipt(crm_opportunities,numeric,numeric,text,text,text)'::regprocedure, array[
  array[$a$to_char(now() at time zone 'America/Los_Angeles','MM/DD/YYYY')$a$,
        $b$to_char(coalesce(nullif(current_setting('crm.receipt_day',true),'')::timestamp, now() at time zone 'America/Los_Angeles'),'MM/DD/YYYY')$b$],
  array[$a$to_char(now() at time zone 'America/Los_Angeles','Mon DD, YYYY')$a$,
        $b$to_char(coalesce(nullif(current_setting('crm.receipt_day',true),'')::timestamp, now() at time zone 'America/Los_Angeles'),'Mon DD, YYYY')$b$],
  array[$a$to_char(tot,'FM999,990.00')||')','Stripe');$a$,
        $b$to_char(tot,'FM999,990.00')||')',coalesce(nullif(current_setting('crm.receipt_by',true),''),'Stripe'));$b$]]);

