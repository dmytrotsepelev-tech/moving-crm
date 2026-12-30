-- Dec 29, 2026: the hourly estimate uses Smart Moving's own local estimate page (smdoc.js hourlySm).
-- crm_sm_tpl gives that page for 'local-estimate', and a signed hourly estimate stores that page with it.
-- Copies signed before keep the page stored with them. Needs smdoc.js v34 or later.
do $m$
declare d text; n text;
begin
  d := replace(pg_get_functiondef('public.crm_sm_tpl(text)'::regprocedure), chr(13), '');
  if position('1d2484de-231c-4d36-81cd-b3c20149cc06' in d) = 0 then
    n := replace(d, $a$when did in ('binding-estimate','nonbinding-estimate','local-estimate') then '9fc9e428-764f-4b53-a673-b51300475795'$a$,
      $a$when did in ('binding-estimate','nonbinding-estimate') then '9fc9e428-764f-4b53-a673-b51300475795'
      when did = 'local-estimate' then '1d2484de-231c-4d36-81cd-b3c20149cc06'$a$);
    if n = d then raise exception 'crm_sm_tpl changed'; end if;
    execute n;
  end if;
  d := replace(pg_get_functiondef('public.crm_sign_estimate(crm_opportunities,jsonb,text,text)'::regprocedure), chr(13), '');
  if position($a$'local-estimate'$a$ in d) = 0 then
    n := replace(d, $a$then 'ld-estimate' else 'binding-estimate' end$a$, $a$then 'ld-estimate' when r.estimate->>'method' = 'hourly' then 'local-estimate' else 'binding-estimate' end$a$);
    if n = d then raise exception 'crm_sign_estimate changed'; end if;
    execute n;
  end if;
end $m$;
