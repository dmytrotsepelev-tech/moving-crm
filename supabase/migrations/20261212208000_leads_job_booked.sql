-- Job Status "Booked" also matches SM rows whose computed job status is 'unknown' (SM shows them as Booked).
-- Applied live by patching crm_leads in place (same text replace as below).
do $$declare d text; o text:='where x.job_st=$10)'; n text:='where x.job_st=$10 or ($10=''Booked'' and x.job_st=''unknown''))'; begin
select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname='crm_leads';
if position(o in d)>0 then execute replace(d,o,n); end if; end$$;
