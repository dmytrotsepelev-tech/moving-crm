-- Settings that were saved but did nothing: the switches of Customer Portal, Online Estimates and Common (deposits), and what the crew app may show.
-- crm_portal_type: adds "show" (only for a type saved with the mark crmShow) and "deposits": false. New crm_crew_prefs: read only, no private data.
do $do$
declare d text := replace(pg_get_functiondef('public.crm_portal_type(uuid)'::regprocedure), chr(13), ''); a text; b text;
begin
  if position('crmShow' in d) = 0 then
    a := $a$      'hourly', not binding)
    from t), '{}'::jsonb)$a$;
    b := $b$      'hourly', not binding)
      || case when t ? 'crmShow' then jsonb_build_object('show', jsonb_build_object(
           'rate', t->'showLaborRateInCharges', 'min', t->'showPriceForMinimum', 'sub', t->'showLineItemSubtotals',
           'docs', t->'showJobDocuments', 'pay', t->'showPayments', 'val', t->'customerPortalValuationSettings'->'allowCustomerToAddValuation')) else '{}'::jsonb end
    from t), '{}'::jsonb)
    || case when (select value->'/settings/customer-portal/common'->'depositsEnabled' from crm_settings where key = 'smx:customer-portal-common') = 'false'::jsonb
         then '{"deposits":false}'::jsonb else '{}'::jsonb end$b$;
    if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'crm_portal_type has changed, make this file again'; end if;
    execute replace(d, a, b);
  end if;
end $do$;

create or replace function public.crm_crew_prefs() returns jsonb
language sql stable security definer set search_path to 'public' as $f$
  select jsonb_strip_nulls(jsonb_build_object(
    'tips', (select value->'showTipScreen' from crm_settings where key = 'smx:crew-app-general-settings'),
    'pay', (select jsonb_object_agg(k, ok) from (
       select case x->>'paymentType' when 'Cash' then 'cash' when 'Check' then 'check' else 'zelle' end k,
              bool_or(coalesce((x->>'isActive')::boolean, true) and coalesce((x->>'crewAppEnabled')::boolean, true)) ok
       from crm_settings s, jsonb_array_elements(case when jsonb_typeof(s.value) = 'array' then s.value else '[]'::jsonb end) x
       where s.key = 'smx:payment-settings' and (x->>'paymentType' in ('Cash','Check') or lower(trim(x->>'name')) = 'zelle')
       group by 1) q)));
$f$;
revoke all on function public.crm_crew_prefs() from public;
grant execute on function public.crm_crew_prefs() to anon, authenticated, service_role;
