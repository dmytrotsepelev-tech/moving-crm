-- Settings, Email and SMS Templates:
-- 1. "Send Test Email" sends the template with sample values to the signed-in admin's OWN address only.
-- 2. The crew's "Text: we are on the way" uses the words saved for "Crew En Route Notification". Nothing saved = same text as before.
create or replace function public.crm_tpl_mail_test(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me crm_users; j jsonb; l jsonb;
  s text := left(trim(regexp_replace(coalesce(p->>'subject',''),'[\r\n]+',' ','g')),200); h text := coalesce(p->>'html','');
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email)
   where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
     and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
  if not found then raise exception 'This account is not on the CRM user list.'; end if;
  if me.role <> 'admin' then raise exception 'Only an admin can send a test email.'; end if;
  if trim(h)='' then raise exception 'This template has no email text.'; end if;
  if length(h) > 300000 then raise exception 'This email is too long.'; end if;
  select value into l from crm_settings where key='__tpl_mail_test_log' for update;
  if (select count(*) from jsonb_array_elements(coalesce(l,'[]'::jsonb)) x where (x->>'at')::timestamptz > now()-interval '1 hour') >= 20 then
    raise exception 'Twenty test emails went out in the last hour. Try again later.'; end if;
  j := crm_mail_call(jsonb_build_object('to',me.email,'subject','TEST: '||coalesce(nullif(s,''),'(no subject)'),'html',h,'text','Test of an email template from the CRM.'));
  if not coalesce((j->>'ok')::boolean,false) then raise exception 'The test email was not sent: %', coalesce(j->>'error','unknown error'); end if;
  insert into crm_settings(key,value) values ('__tpl_mail_test_log', jsonb_build_array(jsonb_build_object('at',now(),'id',left(p->>'id',60),'by',me.name)))
    on conflict (key) do update set value=(jsonb_build_array(excluded.value->0)||coalesce(crm_settings.value,'[]'::jsonb))-60, updated_at=now();
  return jsonb_build_object('ok',true,'to',me.email);
end $f$;
revoke all on function public.crm_tpl_mail_test(jsonb) from public, anon;
grant execute on function public.crm_tpl_mail_test(jsonb) to authenticated;

do $do$
declare d text; a text := $a$||' Questions? Call or text (619) 731-0745.';$a$; b text := $b$    perform crm_sms_send(r, msg, a.name);$b$; seg text; pos int; n text;
begin
  select replace(pg_get_functiondef(p.oid),chr(13),'') into d from pg_proc p where p.pronamespace='public'::regnamespace and p.proname='crm_crew';
  if position('Crew En Route Notification' in d) > 0 then return; end if;
  pos := position('Your crew is on the way to you now.' in d);
  if pos = 0 or (length(d)-length(replace(d,'Your crew is on the way to you now.','')))/35 <> 1 then raise exception 'anchor 1'; end if;
  seg := substr(d,pos,900);
  if position(a||E'\n'||b in seg) = 0 then raise exception 'anchor 2'; end if;
  n := a||E'\n'||$n$    declare et jsonb; begin  -- the words saved in Settings for "Crew En Route Notification"; minutes only when they are really known
      if exists (select 1 from crm_settings s where s.key='tpl_edit' and nullif(trim(s.value->'a3f8c7e2-9b4d-4e1a-8f6c-2d5b1a9e7c3f'->>'sms'),'') is not null
          and (s.value->'a3f8c7e2-9b4d-4e1a-8f6c-2d5b1a9e7c3f'->>'sms' !~ '@CrewArrivalDuration' or (coalesce((p->>'minutes')::int,0) between 3 and 300 and at_ts > now()-interval '10 minutes'))) then
        et := crm_tpl_render('a3f8c7e2-9b4d-4e1a-8f6c-2d5b1a9e7c3f', r.id, jsonb_build_object('CrewArrivalDuration',(ceil(coalesce((p->>'minutes')::numeric,0)/5)*5)::int));
        if jsonb_array_length(et->'missing')=0 and trim(et->>'body')<>'' then msg := et->>'body'; end if;
      end if;
    end;
$n$||b;
  d := left(d,pos-1)||replace(seg,a||E'\n'||b,n)||substr(d,pos+900);
  execute d;
end $do$;
