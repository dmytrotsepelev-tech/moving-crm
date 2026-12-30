-- Boxes the customer initials with a tap on the estimate: cancellation policy, waiver of the in-person estimate, valuation.
-- They are lines of the document text; signed copies carry their own text and stay as they were signed.
create table if not exists public.__backup_docs_20261230 as select key, value, now() as saved_at from public.crm_settings where key = 'docs';
alter table public.__backup_docs_20261230 enable row level security;
revoke all on public.__backup_docs_20261230 from anon, authenticated;

update public.crm_settings s set value = (
  select jsonb_agg(case
    when d->>'body' like '%[i] Shipper initials: %' then d
    when d->>'id' = 'local-estimate' then jsonb_set(d, '{body}', to_jsonb(
      regexp_replace(regexp_replace(regexp_replace(d->>'body',
        '(\nCancellation policy: [^\n]*)', E'\\1\n[i] Shipper initials: cancellation policy'),
        '(\n\[x\] Yes, I waive the right[^\n]*)', E'\\1\n[i] Shipper initials: no in-person or video estimate'),
        '(\n@ValuationDescription)', E'\\1\n[i] Shipper initials: valuation')))
    when d->>'id' in ('binding-estimate','nonbinding-estimate') then jsonb_set(d, '{body}', to_jsonb(
      regexp_replace(regexp_replace(d->>'body',
        '(\n\[x\] Yes, I waive the right[^\n]*)', E'\\1\n[i] Shipper initials: no in-person or video estimate'),
        '\n\[i\] Customer initials', E'\n[i] Shipper initials: valuation')))
    when d->>'id' = 'ld-estimate' then jsonb_set(d, '{body}', to_jsonb(
      regexp_replace(regexp_replace(d->>'body',
        '(\nAll cancellations must be sent in writing[^\n]*)', E'\\1\n[i] Shipper initials: cancellation policy'),
        '(\n@ValuationDescription)', E'\\1\n[i] Shipper initials: valuation')))
    else d end order by n)
  from jsonb_array_elements(s.value) with ordinality as t(d, n))
where s.key = 'docs';
