-- The customer's page data (crm_portal_payload) carries only the customer note.
-- Internal notes, dispatch notes and the CRM backup copy stay in the office. Applied to the live database 2026-12-23.
do $do$
declare f text; a text := '''extra'', r.extra,'; b text := '''estimate'', case when c.cur then coalesce(r.signed_doc->''estimate'', r.estimate) else r.estimate end,';
begin
 f := replace(pg_get_functiondef('public.crm_portal_payload(crm_opportunities)'::regprocedure), chr(13), '');
 if position(a in f)=0 or position(b in f)=0 then raise notice 'already applied'; return; end if;
 f := replace(f, a, '''extra'', r.extra - ''dispatch_notes'' - ''crm_backup'',');
 f := replace(f, b, '''estimate'', (select case when jsonb_typeof(e.v->''notes'')=''object'' then jsonb_set(e.v, ''{notes}'', jsonb_strip_nulls(jsonb_build_object(''customer'', e.v->''notes''->''customer''))) else e.v end from (select case when c.cur then coalesce(r.signed_doc->''estimate'', r.estimate) else r.estimate end as v) e),');
 execute f;
end $do$;
