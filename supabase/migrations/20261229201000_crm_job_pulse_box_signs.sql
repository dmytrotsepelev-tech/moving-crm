-- Applied 2026-12-29. The mover's signature box counts too, so an open job page shows it by itself.
CREATE OR REPLACE FUNCTION public.crm_job_pulse(p_opp uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
begin
  if claims is not null and (coalesce(claims->>'role','') <> 'authenticated' or not exists (
      select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email) where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
        and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google'))) then raise exception 'Please sign in'; end if;
  return (select concat_ws('|', o.signed_at, (select greatest(max(g.signed_at), (select max(b.signed_at) from crm_box_signs b where b.opp_id=o.id and not b.voided)) from crm_signatures g where g.opp_id=o.id and not g.voided), (select count(*)||':'||coalesce(sum(x.amount),0) from crm_payments x where x.opp_id=o.id and not x.voided))
    from crm_opportunities o where o.id=p_opp);
end $function$;
