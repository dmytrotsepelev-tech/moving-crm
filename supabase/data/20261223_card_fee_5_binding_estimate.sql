-- Card fee is 5% everywhere (Daniel, 2026-12-22). The Binding Estimate PDF template still said 3%.
-- Applied to the live database. The template before the change is in crm_settings '__backup_cardfee5_20261223'.
update sm_doc_templates
   set body = replace(body, 'Paying by credit card adds a 3% card fee', 'Paying by credit card adds a 5% card fee')
 where id = '9fc9e428-764f-4b53-a673-b51300475795';
