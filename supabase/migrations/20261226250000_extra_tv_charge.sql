-- Daniel, Dec 26 2026: the first TV is free, each additional TV over 50 inches is $50. The CRM had no TV charge before.
insert into crm_settings(key,value) select '__backup_extra_tv_20261226', jsonb_object_agg(key,value) from crm_settings
  where key in ('services','tariffs','docs','smx:customer-portal-types') on conflict (key) do nothing;

-- quick list: "Add charge" and the Extra Services list on the customer's documents
update crm_settings set value=to_jsonb(regexp_replace(value#>>'{}','(Mirror Box and Bubble Wrap[^\n]*)',E'\\1\nAdditional TV over 50 inches - TV Box and Wrap (each, first TV free) | 50'))
  where key='services' and value#>>'{}' !~ 'Additional TV over 50';

-- the charge on every tariff
update crm_settings set value=(select jsonb_agg(case when exists(select 1 from jsonb_array_elements(x->'fees') f where f->>'name' ~ 'Additional TV over 50') then x
    else jsonb_set(x,'{fees}',coalesce(x->'fees','[]'::jsonb)||'[{"s":{"amount":50},"id":"crm-extra-tv","cat":"AdditionalServices","name":"Additional TV over 50 inches - TV Box and Wrap (each, first TV free)","type":"FlatFee","per_truck":false}]'::jsonb) end order by o)
  from jsonb_array_elements(value) with ordinality y(x,o)) where key='tariffs';

-- document sentences
update crm_settings set value=(select jsonb_agg(case when d->>'body' ~ 'dditional TV over 50' then d
    when d->>'id' in ('binding-estimate','nonbinding-estimate') then jsonb_set(d,'{body}',to_jsonb(replace(d->>'body','billed at $50 per item. Pianos','billed at $50 per item. The first TV is free; each additional TV over 50 inches is $50. Pianos')))
    when d->>'id' in ('binding-contract','nonbinding-contract') then jsonb_set(d,'{body}',to_jsonb(replace(d->>'body','must be packed in a mirror box with bubble wrap, billed at $50 per item.','must be packed in a mirror box with bubble wrap, billed at $50 per item. The first TV is free; each additional TV over 50 inches is $50.')))
    when d->>'id' in ('change-order','nonbinding-change-order') then jsonb_set(d,'{body}',to_jsonb(replace(d->>'body','one TV box for one TV, and wardrobe boxes.','one TV box for one TV, and wardrobe boxes. Each additional TV over 50 inches is $50.')))
    else d end order by o) from jsonb_array_elements(value) with ordinality y(d,o)) where key='docs';

-- customer page, hourly estimates: list of extra services
update crm_settings set value=replace(value::text,'<li>Mirror box and bubble wrap for marble, glass or mirror: $50 each</li>','<li>Mirror box and bubble wrap for marble, glass or mirror: $50 each</li><li>Additional TV over 50 inches, box and wrap (first TV free): $50 each</li>')::jsonb
  where key='smx:customer-portal-types' and value::text !~ 'Additional TV over 50';
