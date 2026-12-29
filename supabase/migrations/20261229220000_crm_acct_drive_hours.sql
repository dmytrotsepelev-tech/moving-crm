-- Edit Times (crm_acct job_times) also keeps the Double Drive Time of the Final Charges window
do $m$
declare d text := replace(pg_get_functiondef('public.crm_acct(text,jsonb)'::regprocedure), chr(13), ''); a text := $a$'travel_hours','deduction_list'$a$;
begin
  if position($a$'travel_hours','drive_hours'$a$ in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'job_times was not found exactly once'; end if;
  execute replace(d, a, $b$'travel_hours','drive_hours','deduction_list'$b$);
end $m$;
