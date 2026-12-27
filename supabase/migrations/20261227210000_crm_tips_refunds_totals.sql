-- A tip recorded by hand is the crew's money: it no longer lowers what the customer owes (card tips already worked this way).
-- A refund recorded by hand always lowers what was paid, whichever sign was typed. SmartMoving's own invoice date shows in Account Balances.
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

create or replace function crm_private.is_card_tip(x crm_payments) returns boolean language sql immutable as
$function$ select x.kind = 'tip' $function$;

select pg_temp.crm_patch('public.crm_api(text,jsonb)'::regprocedure, array[
  array[$a$    if v_amt is null or v_amt = 0 then raise exception 'Enter a payment amount'; end if;
$a$, $a$    if v_amt is null or v_amt = 0 then raise exception 'Enter a payment amount'; end if;
    if p->>'kind' = 'refund' then v_amt := -abs(v_amt); end if;
$a$],
  array[$a$    update crm_opportunities set payments_total = payments_total + v_amt, updated_at=now() where id=v_opp returning * into r;$a$,
        $a$    if p->>'kind' = 'tip' then
      update crm_opportunities set extra = jsonb_set(coalesce(extra,'{}'::jsonb),'{card_tips}',to_jsonb(greatest(0,coalesce((extra->>'card_tips')::numeric,0)+v_amt))), updated_at=now() where id=v_opp returning * into r;
    else
      update crm_opportunities set payments_total = payments_total + v_amt, updated_at=now() where id=v_opp returning * into r;
    end if;$a$],
  array[$a$    update crm_opportunities set payments_total = payments_total - v_amt, updated_at=now() where id=v_opp returning * into r;$a$,
        $a$    if exists (select 1 from crm_payments x where x.id = v_id and x.kind = 'tip') then
      update crm_opportunities set extra = jsonb_set(coalesce(extra,'{}'::jsonb),'{card_tips}',to_jsonb(greatest(0,coalesce((extra->>'card_tips')::numeric,0)-v_amt))), updated_at=now() where id=v_opp returning * into r;
    else
      update crm_opportunities set payments_total = payments_total - v_amt, updated_at=now() where id=v_opp returning * into r;
    end if;$a$]]);

select pg_temp.crm_patch('public.crm_acct_base(uuid,date,date)'::regprocedure, array[
  array[$a$b.a_fin, b.a_inv,$a$, $a$b.a_fin, greatest(b.a_inv, (select max(nullif(x.row->>'invoiceSentAtUtc','')::timestamptz) from sm_acct_balances x where x.quote_number = b.quote_number)),$a$]]);
