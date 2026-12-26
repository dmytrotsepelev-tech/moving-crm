-- Hourly jobs: the "signed" and "booked" emails show the hourly rate like the estimate email, never a total.
-- Applied to the live database 2026-12-26.
do $x$
declare d text; a text := 'if kind = ''estimate'' and r.estimate->>''method'' = ''hourly''';
begin
  select replace(pg_get_functiondef('public.crm_mail_estimate(crm_opportunities,text,text)'::regprocedure),chr(13),'') into d;
  if position(a in d) > 0 then
    execute replace(d, a, 'if kind <> ''new_lead'' and r.estimate->>''method'' = ''hourly''');
  end if;
end $x$;
