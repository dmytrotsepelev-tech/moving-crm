-- Dec 29, 2026: the payment link, invoice and receipts ask for the same amount as the contract. Before the final bill they used the total of the
-- signed ESTIMATE first, so an item or volume added after signing was on the contract but not on the link (17353: $492.50 against $555.00).
-- Order now: final bill, the estimate's total as it is now, the signed total. The deposit card fee is added as before.
do $do$ declare f text; s text; t text; begin
  foreach f in array array['public.crm_portal_pay(jsonb)','public.crm_payx(text,jsonb)','public.crm_pay_receipt(crm_opportunities,numeric,numeric,text,text,text)'] loop
    s := replace(pg_get_functiondef(f::regprocedure), chr(13), '');
    t := regexp_replace(s, 'coalesce\(([oc])\.actual_total, ?\1\.signed_total, ?\1\.est_total', 'coalesce(\1.actual_total,\1.est_total,\1.signed_total', 'g');
    if t = s and strpos(s, '.actual_total,o.est_total,o.signed_total') = 0 then raise exception '%: text not found', f; end if;
    if t <> s then execute t; end if;
  end loop;
end $do$;
