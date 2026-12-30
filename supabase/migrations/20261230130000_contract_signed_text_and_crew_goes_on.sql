-- Daniel, Dec 29: "Once they sign it, it should just send a text message to me that it's signed. They should not need to call to approve it.
-- They should be able to go to step number 4, 5, 6, so on."
-- 1) The customer's Finish on a job contract texts the number in crm_settings 'contract_signed_text_to' (once per contract).
-- 2) The Movers Portal lets the crew start the job after the customer's Finish; the admin Finish still makes the contract final.
insert into crm_settings(key, value) select 'contract_signed_text_to', to_jsonb('6199979549'::text)
  where not exists (select 1 from crm_settings where key = 'contract_signed_text_to');

do $$
declare s text; a text; b text;
begin
  s := pg_get_functiondef('public.crm_sign_ready(crm_opportunities, jsonb)'::regprocedure);
  if position('contract_signed_text_to' in s) = 0 then
    a := 'Saved, not finished: an admin presses Finish on the job.'',''Customer'');';
    if position(a in s) = 0 then raise exception 'crm_sign_ready: text not found'; end if;
    s := replace(s, a, a || '
    begin
      perform crm_sms_to((select value#>>''{}'' from crm_settings where key=''contract_signed_text_to''),
        ''Contract signed: job #''||r.quote_number||'', ''||coalesce(r.customer_name,''customer'')||coalesce('', $''||to_char(tot,''FM999,999,990.00''),'''')||''. Signed by ''||left(trim(p->>''name''),60)||''. The crew can start. To make it final, open job #''||r.quote_number||'' in the CRM and press the green Finish.'',
        ''Contract page'', ''Office'');
    exception when others then raise warning ''contract signed text: %'', sqlerrm; end;');
    execute s;
  end if;

  s := pg_get_functiondef((select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='crm_crew'));
  if position('job_contract(r)->>''ready_at''' in s) = 0 then
    b := 'and coalesce(crm_private.job_contract(r)->>''signed_at'','''')='''' then';
    if position(b in s) = 0 then raise exception 'crm_crew: text not found'; end if;
    s := replace(s, b, 'and coalesce(crm_private.job_contract(r)->>''signed_at'','''')='''' and coalesce(crm_private.job_contract(r)->>''ready_at'','''')='''' then');
    execute s;
  end if;
end $$;
