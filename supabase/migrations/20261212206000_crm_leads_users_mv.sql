-- Keep My Leads fast with SM's "User" filter: the prebuilt leads copy gets a users column (everyone SM lists the
-- opportunity under, plus the salesperson), with a GIN index. A new copy mv_crm_leads2 is built next to the old one
-- (the old one is no longer read or refreshed; it can be removed later with Daniel's OK).
-- If a CRM user reassigned the salesperson, the old SM salesperson is taken out of the list.

set local statement_timeout = 0;

do $$
declare v text;
begin
  if to_regclass('crm_private.mv_crm_leads2') is null then
    v := rtrim(pg_get_viewdef('crm_private.mv_crm_leads'::regclass), '; ');
    execute 'create materialized view crm_private.mv_crm_leads2 as
      select q.*, coalesce((select array_agg(distinct x) from unnest(
          array_remove(coalesce(s.users, ''{}''::text[]), case when q.rep is distinct from trim(s.sales_person) then trim(s.sales_person) end)
          || array[q.rep]) x where coalesce(x, '''') <> ''''), ''{}''::text[]) as users
      from (' || v || ') q left join public.sm_opp_list s on s.quote_number = q.quote';
  end if;
end $$;

create unique index if not exists mv_crm_leads2_id on crm_private.mv_crm_leads2 (id);
create index if not exists mv_crm_leads2_rep_st on crm_private.mv_crm_leads2 (rep, st);
create index if not exists mv_crm_leads2_st on crm_private.mv_crm_leads2 (st);
create index if not exists mv_crm_leads2_quote on crm_private.mv_crm_leads2 (quote);
create index if not exists mv_crm_leads2_lemail on crm_private.mv_crm_leads2 (lemail);
create index if not exists mv_crm_leads2_phone on crm_private.mv_crm_leads2 (phone_d);
create index if not exists mv_crm_leads2_users on crm_private.mv_crm_leads2 using gin (users);

create or replace function crm_private.leads_mv_refresh() returns void
language plpgsql security definer set search_path to 'public' as $function$
begin
  refresh materialized view concurrently crm_private.mv_crm_leads2;
  refresh materialized view concurrently crm_private.mv_crm_cust;
  update crm_private.leads_mv set refreshed_at = now() where id = 1;
end $function$;

-- crm_leads reads the new copy; a user's lists use the users column.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.crm_leads(text,jsonb)'::regprocedure);
  d := regexp_replace(d, 'crm_private\.mv_crm_leads\M', 'crm_private.mv_crm_leads2', 'g');
  d := replace(d, 'or rep=$2 or quote in (select quote_number from public.sm_opp_list where $2=any(users)))', 'or users @> array[$2])');
  if position('users @> array[$2]' in d) = 0 then raise exception 'crm_leads changed; patch not applied'; end if;
  execute d;
end $$;
