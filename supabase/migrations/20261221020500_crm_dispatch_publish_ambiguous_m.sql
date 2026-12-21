-- Publish failed with: column reference "m" is ambiguous.
-- The Dec 16 "missing person" check used table aliases m and j, which clash with the
-- plpgsql variables m and j. Renamed those aliases to mm and jj. Nothing else changes.
CREATE OR REPLACE FUNCTION public.crm_dispatch_publish(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare w jsonb := crm_dispatch_who(true); dday date := (p->>'day')::date; m jsonb; n_held int := 0; n_sent int := 0; n_fail int := 0;
  hook text; tok text; frm text; ph text; v_body text; lnk text; resp extensions.http_response; j jsonb; st text; why text;
begin
  if dday is null then raise exception 'day is required'; end if;
  insert into crm_dispatch_days(day) values (dday) on conflict (day) do nothing;
  update crm_dispatch_days set published_at = case when coalesce((p->>'unpublish')::boolean,false) then null else now() end,
    published_by = case when coalesce((p->>'unpublish')::boolean,false) then null else w->>'name' end where day = dday;
  select value into hook from sm_private_settings where name='RC_SMS_HOOK';
  select value into tok from sm_private_settings where name='RC_SMS_TOKEN';
  select value into frm from sm_private_settings where name='RC_SMS_FROM';
  for m in select * from jsonb_array_elements(coalesce(p->'msgs','[]')) loop
    if coalesce(m->>'template','') not in ('crew_job_notification','crew_cancellation_notice') then continue; end if;
    v_body := left(m->>'body',1500);
    /* Crew whose phone is saved in the CRM get the text from the CRM. Crew copied from Smart Moving have no phone here: Smart Moving still texts them, so theirs is held. */
    select right(regexp_replace(coalesce(r.attrs->>'phone',''),'\D','','g'),10) into ph from crm_dispatch_resources r where r.id = m->>'person_id';
    st := 'held'; why := 'No phone number saved in the CRM for this crew member (Smart Moving still sends its own crew texts)';
    if length(coalesce(ph,'')) = 10 and hook is not null then
      select 'https://booking.elitefurnituremoving.com/crew.html?k='||a.token into lnk from crm_crew_access a where lower(a.name)=lower(m->>'person_name') and a.active;
      if lnk is not null and m->>'template'='crew_job_notification' then v_body := v_body || E'\n\nYour jobs: ' || lnk; end if;
      if exists (select 1 from crm_dispatch_outbox o where o.day=dday and o.person_id=m->>'person_id' and o.status in ('sent','confirmed') and o.body=v_body) then
        st := 'held'; why := 'Same text was already sent to this crew member for this day';
      else
        begin
          perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS','40000');
          select * into resp from extensions.http(('POST',hook,null,'application/json',
            jsonb_build_object('token',tok,'payload',jsonb_build_object('from',jsonb_build_object('phoneNumber',frm),'to',jsonb_build_array(jsonb_build_object('phoneNumber','+1'||ph)),'text',v_body)::text)::text)::extensions.http_request);
          begin j := resp.content::jsonb; exception when others then j := null; end;
          if j is not null and coalesce(j->>'id','') <> '' then
            st := 'sent'; why := 'Texted to ('||substr(ph,1,3)||') '||substr(ph,4,3)||'-'||substr(ph,7);
            insert into comm_events(id,source,channel,direction,started_at,result,company_phone,company_line_name,client_phone,client_name_rc,rep_name,message_text,synced_at)
            values ('rc-msg:'||(j->>'id'),'ringcentral','sms','Outbound',now(),coalesce(j->>'status','Sent'),right(regexp_replace(frm,'\D','','g'),10),'Main company number',ph,m->>'person_name',w->>'name',v_body,now())
            on conflict (id) do nothing;
          else st := 'failed'; why := 'RingCentral did not accept the text';
          end if;
        exception when others then st := 'failed'; why := 'Could not reach RingCentral: '||left(sqlerrm,200);
        end;
      end if;
    end if;
    insert into crm_dispatch_outbox(day,person_id,person_name,template,body,status,reason,created_by,phone)
    values (dday, m->>'person_id', left(m->>'person_name',120), m->>'template', left(v_body,2000), st, why, w->>'name', case when st='sent' then ph end);
    if st='sent' then n_sent := n_sent+1; elsif st='failed' then n_fail := n_fail+1; else n_held := n_held+1; end if;
  end loop;
  /* Anyone on the saved board for this day who got no text in this publish is listed, so a missing person is visible on Crew Confirmation. */
  if not coalesce((p->>'unpublish')::boolean,false) then
    insert into crm_dispatch_outbox(day,person_id,person_name,template,body,status,reason,created_by,phone)
    select dday, x.id, r.name, 'crew_job_notification', '', 'held',
           'On the board, but no text was made for this person when Publish was pressed. Press Publish again to text them.', w->>'name', null
    from (select distinct v id from crm_dispatch_days dd, jsonb_array_elements(dd.slots) s, jsonb_array_elements_text(coalesce(s->'dr','[]')||coalesce(s->'fm','[]')||coalesce(s->'mb','[]')) v
          where dd.day=dday and exists (select 1 from jsonb_each(dd.jobs) jj where jj.value->>'slot' = s->>'id')) x
    join crm_dispatch_resources r on r.id = x.id
    where not exists (select 1 from jsonb_array_elements(coalesce(p->'msgs','[]')) mm where mm->>'person_id' = x.id)
      and not exists (select 1 from crm_dispatch_outbox o where o.day=dday and o.person_id=x.id and o.status in ('sent','confirmed'));
  end if;
  return jsonb_build_object('ok',true,'held',n_held,'sent',n_sent,'failed',n_fail);
end $function$;
