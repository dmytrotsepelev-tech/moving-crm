-- Role permissions on the server, matching Settings > Roles and Permissions (crm_settings roles_edit, else roles_sm).
-- crm_users.role: 'admin' = everything; 'sales' = "Sales Person"; 'dispatch' = "Dispatch"; any other value is a role name
-- (Settings > User Management saves the role name, e.g. "Dispatch" or "Customer Service").
create or replace function public.crm_role_has(rl text, perm text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  with nm as (
    select case lower(coalesce(rl,'')) when 'admin' then 'Admin' when 'sales' then 'Sales Person' when 'dispatch' then 'Dispatch' else rl end n
  ), roles as (
    select coalesce(
      (select value from crm_settings where key='roles_edit' and jsonb_typeof(value)='array'),
      (select value->'roles' from crm_settings where key='roles_sm'),
      '[]'::jsonb) v
  )
  select (select n from nm)='Admin'
      or exists(select 1 from roles, jsonb_array_elements(roles.v) r
                where lower(r->>'name')=lower((select n from nm)) and coalesce(r->'perms','[]'::jsonb) ? perm);
$$;
revoke all on function public.crm_role_has(text,text) from public, anon;
grant execute on function public.crm_role_has(text,text) to authenticated;

-- Dispatch board writes: admins, plus any role that has the Dispatch permission (was: only roles 'admin' and 'dispatch',
-- so a user saved as "Dispatch" from Settings > User Management could not change the board).
create or replace function public.crm_dispatch_who(need_write boolean)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; r record;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select u.name, u.role into r from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
      and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google') limit 1;
  if r is null then raise exception 'This account is not on the CRM user list.'; end if;
  if need_write and not (lower(r.role) in ('admin','dispatch') or public.crm_role_has(r.role,'Dispatch')) then
    raise exception 'Your role cannot change the Dispatch board.';
  end if;
  return jsonb_build_object('name',r.name,'role',r.role);
end $function$;
