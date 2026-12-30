-- Accounting: the branch filter on Jobs and Account Balances (San Diego / San Jose), like SmartMoving's.
create or replace function crm_private.job_branch(p_opp uuid) returns text language sql stable security definer set search_path to 'public' as $f$
  select replace(coalesce(nullif(o.extra->>'branch',''),
      (select r.branch_name from sm_all_jobs_report r where r.quote_number = o.quote_number and nullif(r.branch_name,'') is not null order by r.job_number limit 1), 'San Diego'), ' (National City)', '')
  from crm_opportunities o where o.id = p_opp $f$;
revoke all on function crm_private.job_branch(uuid) from public;

do $m$
declare d text := replace(pg_get_functiondef('public.crm_acct(text,jsonb)'::regprocedure), chr(13), ''); a text; b text;
begin
  a := $a$             and (coalesce(p->>'wages','') <> 'ood' or wages_ood)$a$;
  b := a || $b$
             and (coalesce(p->>'branch','') = '' or crm_private.job_branch(id) = p->>'branch')$b$;
  if length(d) - length(replace(d,a,'')) <> length(a) then raise exception 'part 1 not found once'; end if;
  d := replace(d,a,b);
  a := $a$          and (q is null or x.customer_name ilike '%'||q||'%' or x.quote_number::text = q or x.phone ilike '%'||q||'%'))$a$;
  b := $b$          and (coalesce(p->>'branch','') = '' or crm_private.job_branch(x.id) = p->>'branch')
$b$ || a;
  if length(d) - length(replace(d,a,'')) <> length(a) then raise exception 'part 2 not found once'; end if;
  d := replace(d,a,b);
  execute d;
end $m$;
