-- Customer estimate page: pick the Online Estimate type the way Smart Moving does,
-- by the job's opportunity type, binding or non-binding, and pricing type (Hourly / Mileage-Rated).
-- Binding = CRM estimate method guaranteed or flat, or SM pricing method Guaranteed / Flat. Everything else is non-binding.
create or replace function public.crm_portal_type(token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with r as (
    select case when o.move_type = 'Interstate' then 'Interstate'
                when o.move_type = 'Intrastate' then 'Intrastate' else 'Local' end as ot,
           (coalesce(o.estimate->>'method','') in ('guaranteed','flat')
             or coalesce(o.pricing_method,'') in ('Guaranteed','Flat')
             or (o.estimate is not null and coalesce(o.estimate->>'method','') = '')) as binding,
           case when o.pricing_method ilike 'mileage%' then 'MileageRated' else 'Hourly' end as pt
    from crm_opportunities o where o.portal_token = token
  ), l as (
    select coalesce(
      (select value->'/settings/customer-portal-types' from crm_settings where key = 'smx:customer-portal-types'),
      (select data->'data'->'/settings/customer-portal-types' from sm_reference where kind = 'sms' and key = 'page:customer-portal-types'),
      '[]'::jsonb) as v
  ), t as (
    select e.t, r.binding
    from r, l, jsonb_array_elements(case when jsonb_typeof(l.v) = 'array' then l.v else '[]'::jsonb end) as e(t)
    where coalesce(e.t->'appliesToOpportunityTypes','[]'::jsonb) ? r.ot
      and coalesce((e.t->>'appliesToBindingJobs')::boolean, false) = r.binding
    order by (coalesce(e.t->'appliesToPricingTypes','[]'::jsonb) ? r.pt) desc
    limit 1
  )
  select coalesce((select jsonb_build_object(
      'name', t->>'name',
      'header', coalesce(t->>'headerNotes',''),
      'footer', coalesce(t->>'footerNotes',''),
      'pricing_display', t->>'pricingDisplay',
      'show_inventory', coalesce((t->>'showInventoryCard')::boolean, true),
      'show_crew', coalesce((t->>'showCrewAndTruckInfo')::boolean, true),
      'show_payments', coalesce((t->>'showPayments')::boolean, true),
      'hide_rep', coalesce((t->>'hideSalesPersonContactInfo')::boolean, false),
      'hide_dates', coalesce((t->>'hideDatesOnUnbookedJobs')::boolean, false),
      'binding', binding,
      'hourly', not binding)
    from t), '{}'::jsonb);
$$;
revoke all on function public.crm_portal_type(uuid) from public;
grant execute on function public.crm_portal_type(uuid) to anon, authenticated;
