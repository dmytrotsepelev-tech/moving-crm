-- 1. Two-step sign-in. Each office user can add a code app in My Account (Supabase's own second step). From then on every request of that person
--    needs a sign-in that passed the code: the check runs before each call to the database, so a password alone opens nothing.
--    Nobody has a second step yet, so nothing changes until a person turns it on.
create or replace function crm_private.two_step_missing() returns boolean
language plpgsql stable security definer set search_path to 'public' as $f$
declare c jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
begin
  if c is null or c->>'role' is distinct from 'authenticated' or c->>'aal' = 'aal2' then return false; end if;
  return exists(select 1 from auth.mfa_factors f where f.user_id = nullif(c->>'sub','')::uuid and f.status = 'verified');
end $f$;
revoke all on function crm_private.two_step_missing() from public;

create or replace function public.crm_gate() returns void
language plpgsql stable security definer set search_path to 'public' as $f$
begin
  if crm_private.two_step_missing() then raise exception 'Two-step code needed' using errcode = '42501'; end if;
end $f$;
revoke all on function public.crm_gate() from public;
grant execute on function public.crm_gate() to anon, authenticated, service_role;

-- files of the CRM are guarded by this function
create or replace function public.crm_is_user() returns boolean
language sql stable security definer set search_path to 'public' as $f$
  select exists(select 1 from crm_users u where u.active and lower(u.email)=lower(coalesce(auth.jwt()->>'email',''))) and not crm_private.two_step_missing();
$f$;

-- who has it on, and an admin can take it off for a person who lost the phone
create or replace function public.crm_two_step(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare me crm_users := crm_me(); em text := lower(trim(p->>'email')); n int;
begin
  if me.role is distinct from 'admin' then raise exception 'Only an admin can see this'; end if;
  if p->>'a' = 'reset' then
    if em = lower(me.email) then raise exception 'Turn off your own in My Account'; end if;
    delete from auth.mfa_factors f using auth.users u where u.id = f.user_id and lower(u.email) = em and exists(select 1 from crm_users c where lower(c.email) = em);
    get diagnostics n = row_count;
    if n = 0 then raise exception 'This person has no two-step sign-in'; end if;
  end if;
  return jsonb_build_object('on', (select coalesce(jsonb_agg(distinct lower(u.email)),'[]') from auth.mfa_factors f join auth.users u on u.id = f.user_id join crm_users c on lower(c.email) = lower(u.email) where f.status = 'verified'));
end $f$;
revoke all on function public.crm_two_step(jsonb) from public, anon;
grant execute on function public.crm_two_step(jsonb) to authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'public.crm_gate';
notify pgrst, 'reload config';

-- 2. Search by a custom field (Settings, Estimates, Custom Information Fields)
create or replace function public.crm_search_fields(p jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $f$
declare me crm_users := crm_me(); k text := p->>'key'; q text := lower(trim(coalesce(p->>'q','')));
begin
  if k not in ('items_to_assemble','glass_items','custom_field_3') then raise exception 'Unknown field'; end if;
  if q = '' then return '{"jobs":[]}'::jsonb; end if;
  return jsonb_build_object('jobs', (select coalesce(jsonb_agg(to_jsonb(t) - 'u' order by t.u desc),'[]') from (
    select o.id, o.quote_number quote, o.status, o.customer_name name, o.email, o.phone, coalesce(o.service_type,'Moving') typ, o.service_date, o.extra->>k val, o.updated_at u
      from crm_opportunities o where coalesce(o.extra->>k,'') <> ''
       and case when q ~ '^\d+$' then trim(o.extra->>k) = q or (k = 'custom_field_3' and position(q in lower(o.extra->>k)) > 0) else position(q in lower(o.extra->>k)) > 0 end
      order by o.updated_at desc limit 25) t));
end $f$;
revoke all on function public.crm_search_fields(jsonb) from public, anon;
grant execute on function public.crm_search_fields(jsonb) to authenticated, service_role;

do $m$
declare d text; a int; b int;
begin
  -- 3. A duplicated job keeps what belongs to the customer and the addresses: other phone numbers, custom fields, referral partner, miles, declared value, contacts of the job
  d := pg_get_functiondef('public.crm_sales_duplicate(uuid,text)'::regprocedure);
  if position('jsonb_build_object(''stops'',coalesce(n.extra->''stops'',''{}''),''duplicate_of'',n.quote_number)' in d) = 0 then raise exception 'crm_sales_duplicate has changed'; end if;
  d := replace(d, 'jsonb_build_object(''stops'',coalesce(n.extra->''stops'',''{}''),''duplicate_of'',n.quote_number)',
    '(select coalesce(jsonb_object_agg(e.key,e.value),''{}'') from jsonb_each(coalesce(n.extra,''{}'')) e where e.key in (''phones'',''phone_type'',''phone2'',''phone2_type'',''items_to_assemble'',''glass_items'',''custom_field_3'',''affiliate'',''referral'',''branch'',''legs'',''declared_value'',''sm_is_binding'')) || jsonb_build_object(''stops'',coalesce(n.extra->''stops'',''{}''),''duplicate_of'',n.quote_number)');
  if position('insert into crm_activities(opp_id,kind,body,created_by) values(nid,' in d) = 0 then raise exception 'crm_sales_duplicate has changed'; end if;
  d := replace(d, 'insert into crm_activities(opp_id,kind,body,created_by) values(nid,',
    'insert into crm_contacts(id,opp_id,name,relation,phone,email,note,on_move,created_by,created_at,updated_at,deleted,scope,phones,phone_type,consignee) select gen_random_uuid(),nid,c.name,c.relation,c.phone,c.email,c.note,c.on_move,p_by,now(),now(),false,c.scope,c.phones,c.phone_type,c.consignee from crm_contacts c where c.opp_id=p_id and c.scope=''job'' and not coalesce(c.deleted,false);' || chr(10) || '  insert into crm_activities(opp_id,kind,body,created_by) values(nid,');
  execute d;

  -- 4. The customer's link gets only the details its page and documents use. Before, everything not on a "leave out" list went along: survey and stop notes, holds, claims, team names.
  d := pg_get_functiondef('public.crm_portal_payload(public.crm_opportunities)'::regprocedure);
  a := position('''extra'', r.extra - ''dispatch_notes''' in d); b := position('::text[], ''sales_rep'', r.sales_rep' in d);
  if a = 0 or b < a then raise exception 'crm_portal_payload has changed'; end if;
  d := substring(d for a - 1) || '''extra'', crm_private.portal_extra(r.extra)' || substring(d from b + 8);
  create or replace function crm_private.portal_extra(x jsonb) returns jsonb language sql immutable set search_path to 'public' as $f$
    select coalesce(jsonb_object_agg(e.key, case when e.key = 'stops' and jsonb_typeof(e.value) = 'object' then
        (select coalesce(jsonb_object_agg(s.key, case jsonb_typeof(s.value) when 'object' then s.value - 'notes' - 'note' when 'array' then
           (select coalesce(jsonb_agg(case when jsonb_typeof(m.value) = 'object' then m.value - 'notes' - 'note' else m.value end order by m.ordinality),'[]') from jsonb_array_elements(s.value) with ordinality m) else s.value end),'{}') from jsonb_each(e.value) s)
        else e.value end),'{}')
      from jsonb_each(coalesce(x,'{}')) e where e.key in ('stops','legs','good_until','sm_is_binding','arrival_window','windows','declared_value','glass_items','items_to_assemble')
  $f$;
  revoke all on function crm_private.portal_extra(jsonb) from public;
  execute d;
end $m$;
