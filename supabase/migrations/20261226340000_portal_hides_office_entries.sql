-- The customer page received the whole "extra" of a job, office-only entries included (crew expenses, card checks, lost reason, file list, receipts),
-- and the company's own cost numbers of the tariff. None of them is shown there.
do $do$ declare d text; a text := $a$r.extra - 'dispatch_notes' - 'crm_backup' - 'custom_field_3'$a$; t1 text := $a$then r.signed_doc->'tariff'    else s.v->'tariff' end$a$; begin
  select replace(pg_get_functiondef(oid),chr(13),'') into strict d from pg_proc where pronamespace='public'::regnamespace and proname='crm_portal_payload';
  if position('card_mismatch' in d) = 0 then
    if (length(d)-length(replace(d,a,'')))/length(a) <> 1 then raise exception 'crm_portal_payload changed, patch by hand'; end if;
    d := replace(d,a,a||$n$ - '{files,job_expenses,receipts_held,receipts_sent,card_unverified,card_mismatch,lost_at,lost_by,lost_reason,lost_note,cancel_reason,cancel_note,cancel_by,cancel_at,inv_backup,intake,intake_at,contact_checked,cust_confirm,created_as,card_tips}'::text[]$n$);
  end if;
  if position('burden_pct' in d) = 0 then
    if (length(d)-length(replace(d,t1,'')))/length(t1) <> 1 then raise exception 'crm_portal_payload tariff changed, patch by hand'; end if;
    d := replace(d,t1,$n$then (r.signed_doc->'tariff') - '{wage,burden_pct,fuel_cost_mile,labor_target_pct}'::text[] else (s.v->'tariff') - '{wage,burden_pct,fuel_cost_mile,labor_target_pct}'::text[] end$n$);
  end if;
  execute d;
end $do$;
