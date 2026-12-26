-- The third custom information field can be saved on a job (crm_sales extra_save, key custom_field_3).
do $$
declare d text; a text := '''items_to_assemble'',''glass_items'',';
begin
  select replace(pg_get_functiondef(oid),chr(13),'') into d from pg_proc where proname='crm_sales' and pronamespace='public'::regnamespace;
  if strpos(d,'''custom_field_3''')>0 then return; end if;
  if (length(d)-length(replace(d,a,'')))/length(a) <> 1 then raise exception 'anchor not found once'; end if;
  execute replace(d,a,a||'''custom_field_3'',');
end $$;

-- Field 3 is for the office only: it is left out of what the customer's link receives.
do $$
declare d text; a text := 'r.extra - ''dispatch_notes'' - ''crm_backup''';
begin
  select replace(pg_get_functiondef(oid),chr(13),'') into d from pg_proc where proname='crm_portal_payload' and pronamespace='public'::regnamespace;
  if strpos(d,'custom_field_3')>0 then return; end if;
  if (length(d)-length(replace(d,a,'')))/length(a) <> 1 then raise exception 'anchor not found once'; end if;
  execute replace(d,a,a||' - ''custom_field_3''');
end $$;
