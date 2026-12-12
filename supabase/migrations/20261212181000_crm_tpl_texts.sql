-- Text (SMS) templates: render the Smart Moving templates with a CRM job's data, and send a TEST copy.
-- Nothing here sends to customers, crew or staff. 'test_send' only texts the number saved by an admin in
-- crm_settings '__tpl_test_phone' (the owner's own phone), with "TEST:" in front.
-- Template text = crm_settings tpl_edit[id].sms if edited in the CRM, else Smart Moving's copy (sm_reference sms/triggers).

create or replace function public.crm_tpl_render(tid text, opp uuid, ctx jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  d jsonb; body text; o crm_opportunities; c jsonb; v jsonb; base text := 'https://booking.elitefurnituremoving.com/';
  first text; ph text; k text; missing text[];
begin
  select x into d from sm_reference, jsonb_array_elements(data->'detail') x where kind='sms' and key='triggers' and x->>'triggerId'=tid;
  if d is null then raise exception 'No template with that id'; end if;
  body := coalesce(nullif((select value->tid->>'sms' from crm_settings where key='tpl_edit'),''), d->>'smsBody', '');
  select * into o from crm_opportunities where id=opp;
  select value into c from crm_settings where key='company';
  first := coalesce(nullif(split_part(trim(coalesce(o.customer_name,'')),' ',1),''),'there');
  ph := right(regexp_replace(coalesce(o.phone,''),'\D','','g'),10);
  v := jsonb_build_object(
    'FullName', coalesce(o.customer_name,''), 'FirstName', first, 'RecipientFirstName', first,
    'LeadPhone', case when length(ph)=10 then '('||substr(ph,1,3)||') '||substr(ph,4,3)||'-'||substr(ph,7) else coalesce(o.phone,'') end,
    'ReferralSource', coalesce(o.source,''), 'EstimateNumber', coalesce(o.quote_number::text,''),
    'ServiceDate', coalesce(to_char(o.service_date,'MM/DD/YYYY'),'to be decided'),
    'ArrivalWindow', coalesce(nullif(o.extra->>'arrival_window',''),'to be confirmed'),
    'CompanyName', coalesce(c->>'name','Elite Furniture Moving'), 'CompanyPhone', coalesce(c->>'phone',''),
    'BranchDispatchLocation', coalesce(c->>'address',''),
    'CustomerPortalUrl', case when o.portal_token is null then '' else base||'?e='||o.portal_token end,
    'CustomerConfirmationUrl', case when o.portal_token is null then '' else base||'?e='||o.portal_token end,
    'SignDocumentUrl', case when o.portal_token is null then '' else base||'?e='||o.portal_token end,
    'SubmitInventoryUrl', case when o.portal_token is null then '' else base||'?i='||o.portal_token end,
    'DocumentTitle', 'Estimate',
    'JobType', trim(coalesce(o.move_type,'')||' '||coalesce(o.service_type,'')),
    'OriginAddress', coalesce(o.origin_address,''),
    'JobCountForDay', '1',
    'CalculatedArrivalTime', coalesce(substring(o.extra->>'arrival_window' from '^\s*(\d{1,2}(:\d\d)?\s*[ap]m)'),'7:30 am'),
    'DispatchNotes', coalesce(o.extra->>'dispatch_notes',''),
    'CrewArrivalDuration', '30',
    'ValuationCoverageOption', coalesce(nullif(o.estimate->>'valuation',''),'Basic coverage'),
    'AffiliateName', first
  ) || coalesce(ctx,'{}'::jsonb);
  -- longest names first so @FirstName doesn't eat @FirstNameX
  for k in select key from jsonb_each_text(v) order by length(key) desc loop
    body := replace(body, '@'||k, coalesce(v->>k,''));
  end loop;
  select array_agg(distinct m[1]) into missing from regexp_matches(body,'@([A-Z][A-Za-z]+)','g') m;
  return jsonb_build_object('id',tid,'name',d->>'triggerName','body',body,'missing',coalesce(to_jsonb(missing),'[]'::jsonb),'chars',length(body));
end $$;
revoke all on function public.crm_tpl_render(text,uuid,jsonb) from public, anon;

create or replace function public.crm_tpl(action text, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me crm_users; is_admin boolean := false;
  opp uuid := nullif(p->>'opp_id','')::uuid; tid text := p->>'id'; r jsonb; res jsonb; to10 text;
  hook text; tok text; frm text; resp extensions.http_response; j jsonb;
  ev jsonb := '{
   "804e3fae-e5f5-4bdf-bc42-84d014e81ed5":["New lead comes in","sales rep"],
   "198168fb-d56a-4cbd-88d7-05a8bfbad468":["New lead from the website form or a lead provider","customer"],
   "b7d4e2a1-9f38-4c6b-a5d0-3e8f1c2b7a94":["Confirm button on a booked job","customer"],
   "0ac02510-a430-45b9-a09d-e3527bcedf97":["Customer pays online","sales rep"],
   "0e5cff61-3733-4ca6-a2e8-f55abed03f1b":["Customer submits inventory from the link","sales rep"],
   "cfa42721-37e1-4ffe-bb24-30dad01fcb4a":["Customer signs a document","sales rep"],
   "9fd5fc98-1ce2-4c70-bb7a-982934a66a96":["Customer accepts the estimate","sales rep"],
   "c8b7f3b7-b74a-483a-9c91-1ba65ec2011c":["Request Inventory button","customer"],
   "c755e37d-e009-4acf-ad19-cb317939a87c":["Send Document button","customer"],
   "2f450d78-bb7a-4532-a168-e0cc8542c1d8":["Send Estimate button","customer"],
   "9399d8f7-0d9f-4dae-b88b-d4e118b44627":["Customer picks valuation when signing","sales rep"],
   "90db5509-d094-469e-b456-327d65b05b85":["Job marked completed","customer"],
   "28fad0c9-0f28-4722-bf24-26c97f82a4d8":["New affiliate added","affiliate"],
   "bdf57bc7-5514-40ba-8c31-27864314da64":["Dispatch day published","crew and helpers"],
   "a3f8c7e2-9b4d-4e1a-8f6c-2d5b1a9e7c3f":["Crew marks en route","customer"]}'::jsonb;
begin
  if claims is not null then
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list.'; end if;
    is_admin := me.role='admin';
  else is_admin := true; me.name := 'Admin';
  end if;
  if not is_admin then raise exception 'Only an admin can test text templates.'; end if;

  if action = 'list' then
    if opp is null then select id into opp from crm_opportunities where quote_number=900001; end if;
    select coalesce(jsonb_agg(jsonb_build_object(
        'id',l->>'id','name',l->>'name','category',l->>'categoryName',
        'sm_on',(l->>'isEnabled')::boolean and (l->>'smsEnabled')::boolean,
        'crm_on',coalesce((select (value->>(l->>'id'))::boolean from crm_settings where key='tpl_on'),false),
        'when',ev->(l->>'id')->>0,'to',ev->(l->>'id')->>1,
        'render',public.crm_tpl_render(l->>'id',opp,'{}'::jsonb)) order by (l->>'categoryOrder')::int, l->>'name'),'[]'::jsonb)
      into res
      from sm_reference, jsonb_array_elements(data->'list') l
     where kind='sms' and key='triggers' and (l->>'smsEnabled')::boolean and ev ? (l->>'id');
    res := jsonb_build_object('opp_id',opp,'test_phone_set',exists(select 1 from crm_settings where key='__tpl_test_phone'),'rows',res);

  elsif action = 'test_send' then
    select right(regexp_replace(value #>> '{}','\D','','g'),10) into to10 from crm_settings where key='__tpl_test_phone';
    if coalesce(length(to10),0) <> 10 then raise exception 'Save your own phone number as the test number first.'; end if;
    if opp is null then select id into opp from crm_opportunities where quote_number=900001; end if;
    r := public.crm_tpl_render(tid, opp, coalesce(p->'ctx','{}'::jsonb));
    select value into hook from sm_private_settings where name='RC_SMS_HOOK';
    select value into tok from sm_private_settings where name='RC_SMS_TOKEN';
    select value into frm from sm_private_settings where name='RC_SMS_FROM';
    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS','40000');
    select * into resp from extensions.http(('POST',hook,null,'application/json',
       jsonb_build_object('token',tok,'payload',jsonb_build_object('from',jsonb_build_object('phoneNumber',frm),
         'to',jsonb_build_array(jsonb_build_object('phoneNumber','+1'||to10)),'text','TEST: '||(r->>'body'))::text)::text)::extensions.http_request);
    begin j := resp.content::jsonb; exception when others then j := null; end;
    res := jsonb_build_object('name',r->>'name','sent',coalesce(j->>'id','')<>'','status',coalesce(j->>'messageStatus',j->>'status',''),
                              'http',resp.status,'error',case when coalesce(j->>'id','')='' then left(coalesce(resp.content,''),200) end,'to_last4',right(to10,4));
    insert into crm_settings(key,value) values ('__tpl_test_log', jsonb_build_array(res || jsonb_build_object('at',now(),'id',tid,'by',me.name)))
      on conflict (key) do update set value = (jsonb_build_array(excluded.value->0) || coalesce(crm_settings.value,'[]'::jsonb)) - 60, updated_at=now();
  else raise exception 'Unknown action';
  end if;
  return res;
end $$;
revoke all on function public.crm_tpl(text,jsonb) from public, anon;
grant execute on function public.crm_tpl(text,jsonb) to authenticated;
