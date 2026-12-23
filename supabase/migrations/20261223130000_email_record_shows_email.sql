-- Dec 23, 2026 (Daniel): the job record shows the email that was actually sent (subject, address and wording),
-- not only "Estimate emailed". The first line stays as it was, other code reads it.
do $$
declare d text; a text; b text;
begin
  d := replace(pg_get_functiondef('public.crm_mail_estimate(crm_opportunities,text,text)'::regprocedure), chr(13), '');
  a := $a$values (r.id,'email', logline||r.email, coalesce(by_name,'System'));$a$;
  b := $b$values (r.id,'email', logline||r.email||E'\n\nSubject: '||subj||E'\nTo: '||r.email||E'\n\nHi '||first||E',\n\n'||regexp_replace(coalesce(ov->>'text',lead),'<[^>]+>','','g')||case when btn is not null then E'\n\n'||link else '' end||E'\n\n'||nm||' '||ph, coalesce(by_name,'System'));$b$;
  if position(a in d) = 0 then raise exception 'crm_mail_estimate: anchor not found'; end if;
  execute replace(d, a, b);

  d := replace(pg_get_functiondef('public.crm_doc_send(jsonb)'::regprocedure), chr(13), '');
  a := $a$||v_title||' to '||r.email, me.name);$a$;
  b := $b$||v_title||' to '||r.email||E'\n\nSubject: '||coalesce(ov->>'subject',v_title||' - '||nm)||E'\nTo: '||r.email||E'\n\n'||v_msg||E'\n\n'||v_link||E'\n\n'||nm||' '||ph, me.name);$b$;
  if position(a in d) = 0 then raise exception 'crm_doc_send: anchor not found'; end if;
  execute replace(d, a, b);
end $$;
