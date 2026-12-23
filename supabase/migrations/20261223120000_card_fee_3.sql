-- Dec 23, 2026 (Daniel): the credit card fee is 3% everywhere (was 5%).
-- One setting, crm_settings tariff.card_fee_pct, now drives the pay page, office charges, crew card links, texts and documents.
-- Charges are capped at that %, so a browser tab still open from before cannot add 5%. The internal cost estimate in profit_model (3.8%) is not the customer fee and stays.
begin;
create table if not exists __backup_card_fee_20261223 as
  select 'setting' as kind, key as id, value::text as body from crm_settings where key in ('tariff','storage','smx:customer-portal-types')
  union all select 'template', id, body from sm_doc_templates where body like '%adds a 5\% card fee%'
  union all select 'function', p.oid::regprocedure::text, pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname='public' and p.proname in ('crm_portal_pay','crm_crew','crm_stripe_charge','crm_stripe_charge_embed','crm_pay');
alter table __backup_card_fee_20261223 enable row level security;
revoke all on __backup_card_fee_20261223 from anon, authenticated;

create or replace function public.crm_fee_pct() returns numeric language sql stable security definer set search_path to 'public' as $f$
  select coalesce((select nullif(value->>'card_fee_pct','')::numeric from crm_settings where key='tariff'),3) $f$;
revoke execute on function public.crm_fee_pct() from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.crm_portal_pay(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare o crm_opportunities; tot numeric; paid numeric; bal numeric; fee numeric; base text; cus text; j jsonb; body text; amt numeric; tip numeric; tip_ok boolean; co jsonb; dp numeric; depj jsonb; dep_due boolean;
begin
  select * into o from crm_opportunities where portal_token::text = p->>'t';
  if not found then return jsonb_build_object('error','This payment link is not valid. Please call us at (619) 731-0745.'); end if;
  select value into co from crm_settings where key='company';
  tot := coalesce(o.actual_total, o.signed_total, o.est_total, 0);
  paid := coalesce(o.payments_total, 0);
  bal := greatest(0, round(tot - paid, 2));
  if o.move_type = 'Interstate' and paid < round(tot*0.5,2) then
    bal := greatest(0, round(tot*0.5 - paid, 2));
  end if;
  fee := round(bal * crm_fee_pct()/100, 2);
  -- deposit ("Reserve your spot"): same amount as the estimate portal, no card fee, payable before the move day
  select value into depj from crm_settings where key='deposits';
  dp := coalesce(nullif((o.estimate#>>'{calc,deposit}')::numeric,0), (depj->>coalesce(o.move_type,'Local'))::numeric, (depj->>'Local')::numeric, 300);
  if tot > 0 then dp := least(dp, tot); end if;
  dep_due := o.actual_total is null and paid < dp and o.status in ('lead','opportunity','booked');
  if p->>'action' = 'deposit' then
    if not dep_due then raise exception 'The deposit for this move is not due. Please call us at (619) 731-0745.'; end if;
    return jsonb_build_object('url', public.crm_stripe_reserve(o, 'Customer (pay link)'));
  end if;
  -- the tip step is skipped when the job already has a tip (like Smart Moving)
  tip_ok := not exists (select 1 from crm_payments x where x.opp_id=o.id and x.kind='tip' and not x.voided)
    and coalesce((o.extra->>'card_tips')::numeric,0) = 0
    and not exists (select 1 from sm_opp_extra x, jsonb_array_elements(case when jsonb_typeof(x.payments)='array' then x.payments else '[]'::jsonb end) e
                     where x.opportunity_id = o.sm_opportunity_id and e->>'cat'='Tip' and coalesce(e->>'voided','false')<>'true');
  if coalesce(p->>'action','get') = 'get' then
    return jsonb_build_object('job_no', o.quote_number, 'deposit', dp, 'deposit_due', dep_due, 'first_name', split_part(coalesce(o.customer_name,''),' ',1), 'move_date', o.service_date,
      'status', o.status, 'total', tot, 'paid', paid, 'balance', bal, 'fee', fee, 'fee_pct', trim_scale(crm_fee_pct()), 'final', o.actual_total is not null, 'interstate', o.move_type = 'Interstate', 'half', o.move_type = 'Interstate' and paid < round(tot*0.5,2), 'full_balance', greatest(0, round(tot - paid, 2)), 'ready', (o.actual_total is not null or o.service_date <= (now() at time zone 'America/Los_Angeles')::date),
      'tip_ok', tip_ok,
      -- the last invoice we sent, only while its total is still the job's total
      'invoice', (select jsonb_build_object('jobs',i.data->'jobs','discs',i.data->'discs','tax',i.data->'tax','fees',i.data->'fees','grand',i.data->'grand','at',i.sent_at)
                    from (select * from crm_invoices z where z.opp_id=o.id order by z.sent_at desc limit 1) i where abs(i.total-tot)<0.015),
      'open_session', exists(select 1 from crm_pay_sessions s where s.opp_id=o.id and s.status='open' and s.created_at > now()-interval '30 minutes'),
      'phone', coalesce(co->>'phone','(619) 731-0745'),
      'verify_pending', (coalesce(o.extra,'{}'::jsonb) ? 'card_unverified' and not (o.extra->'card_unverified' ? 'cleared')));
  end if;
  -- action = 'checkout'
  if o.status not in ('booked','completed','closed') then raise exception 'This move is not booked yet. Please call us at (619) 731-0745.'; end if;
  if o.actual_total is null and o.service_date > (now() at time zone 'America/Los_Angeles')::date then raise exception 'Your final bill is ready on the day of your move. Please come back to this link after the move.'; end if;
  if bal < 1 then raise exception 'There is no balance to pay on this move. Thank you!'; end if;
  amt := round(coalesce(nullif(p->>'amount','')::numeric, bal),2);
  if amt < 1 then raise exception 'The smallest payment is $1.00.'; end if;
  if amt > bal then raise exception 'The most you can pay now is $%.', to_char(bal,'FM999,999,990.00'); end if;
  tip := round(coalesce(nullif(p->>'tip','')::numeric,0),2);
  if tip <> 0 and not tip_ok then raise exception 'This move already has a tip. Thank you!'; end if;
  if tip < 0 or (tip > 0 and tip < 1) then raise exception 'The smallest tip is $1.00.'; end if;
  if tip > 5000 then raise exception 'For a tip over $5,000, please call us at (619) 731-0745.'; end if;
  fee := round((amt + tip) * crm_fee_pct()/100, 2);
  base := coalesce(nullif(co->>'portal_base',''), 'https://dmytrotsepelev-tech.github.io/moving-crm/');
  base := regexp_replace(base, '[^/]*$', '');
  cus := crm_pay_customer(o);
  body := 'custom_text[submit][message]='||urlencode(public.crm_pay_auth_line())||'&mode=payment&customer='||cus
    ||'&line_items[0][quantity]=1&line_items[0][price_data][currency]=usd&line_items[0][price_data][unit_amount]='||round(amt*100)::bigint
    ||'&line_items[0][price_data][product_data][name]='||urlencode(case when amt < bal then 'Payment - move #' when o.move_type='Interstate' and paid < round(tot*0.5,2) then '50% at pickup - move #' else 'Balance - move #' end||o.quote_number)
    ||'&line_items[1][quantity]=1&line_items[1][price_data][currency]=usd&line_items[1][price_data][unit_amount]='||round(fee*100)::bigint||'&line_items[1][price_data][product_data][name]='||urlencode('Card fee ('||trim_scale(crm_fee_pct())||'%)')
    ||case when tip>0 then '&line_items[2][quantity]=1&line_items[2][price_data][currency]=usd&line_items[2][price_data][unit_amount]='||round(tip*100)::bigint||'&line_items[2][price_data][product_data][name]='||urlencode('Tip for your crew') else '' end
    ||'&payment_intent_data[setup_future_usage]=off_session'
    ||'&payment_intent_data[description]='||urlencode('Balance, move #'||o.quote_number)
    ||'&payment_intent_data[metadata][opp_id]='||o.id||'&metadata[opp_id]='||o.id||'&metadata[kind]=payment'
    ||'&success_url='||urlencode(base||'pay.html?t='||o.portal_token||'&paid=1')||'&cancel_url='||urlencode(base||'pay.html?t='||o.portal_token);
  if amt + tip + fee >= 1000 then body := body||'&payment_method_options[card][request_three_d_secure]=any'; end if;
  j := crm_stripe_call('POST','checkout/sessions',body);
  insert into crm_pay_sessions(id,opp_id,kind,amount,fee,tip,hold,receipt,url,created_by,livemode)
  values (j->>'id',o.id,'payment',amt,fee,tip,false,coalesce(trim(o.email),'')<>'',j->>'url','Customer (pay link)',(j->>'livemode')::boolean);
  insert into crm_activities(opp_id,kind,body,created_by) values (o.id,'status','Customer opened the online balance payment: $'||to_char(amt+tip+fee,'FM999,990.00')||' (incl. '||trim_scale(crm_fee_pct())||'% card fee'||case when tip>0 then ' and a $'||to_char(tip,'FM999,990.00')||' crew tip' else '' end||')','Customer');
  return jsonb_build_object('url', j->>'url');
end $function$;

CREATE OR REPLACE FUNCTION public.crm_crew(token uuid, action text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare a public.crm_crew_access; r public.crm_opportunities; today date := (now() at time zone 'America/Los_Angeles')::date;
  k text := coalesce(p->>'kind',''); amt numeric; d jsonb := coalesce(p->'data','{}'::jsonb); lbl text; unlock_at timestamptz; pay jsonb; msg text; pth text; at_ts timestamptz; xt jsonb; prev text; fl text; nid uuid;
begin
  select * into a from crm_crew_access where crm_crew_access.token = crm_crew.token and active;
  if not found then raise exception 'This crew link is not active. Ask the office for a new link.'; end if;
  update crm_crew_access set last_seen=now() where crm_crew_access.token=a.token;

  if action='jobs' then
    return jsonb_build_object('me',a.name,'today',today,'jobs',coalesce((
      select jsonb_agg(crm_crew_job(o,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct())) order by o.service_date, o.quote_number) from crm_opportunities o
       where o.status in ('booked','completed') and o.service_date between today-1 and today+7
         and exists (select 1 from unnest(string_to_array(coalesce(o.crew_names,''),',')) c where lower(trim(c))=lower(trim(a.name)))),'[]'::jsonb));
  end if;

  if action='ping' then
    update crm_crew_access set last_seen=now(),
      last_gps=case when jsonb_typeof(p->'gps')='object' then (p->'gps')||jsonb_build_object('at',now()) else last_gps end,
      last_job=case when coalesce(p->>'id','') ~ '^[0-9a-f-]{36}$' then (p->>'id')::uuid else last_job end,
      last_screen=left(coalesce(p->>'screen',last_screen),60),
      gps_consent_at=case when (p->>'consent')::boolean then coalesce(gps_consent_at,now()) else gps_consent_at end
     where crm_crew_access.token=a.token;
    return jsonb_build_object('ok',true);
  end if;

  select * into r from crm_opportunities o where o.id=(p->>'id')::uuid and o.status in ('booked','completed') and o.service_date between today-2 and today+7
     and exists (select 1 from unnest(string_to_array(coalesce(o.crew_names,''),',')) c where lower(trim(c))=lower(trim(a.name)));
  if not found then raise exception 'This job is not on your schedule.'; end if;
  unlock_at := crm_crew_meet(r);
  if action in ('log','pay','text_customer','card_link','inv_save','valuation','crew_clock','crew_fix','crew_add','crew_remove','complete') and now() < unlock_at then
    raise exception 'This job opens at % on %.', to_char(unlock_at at time zone 'America/Los_Angeles','FMHH12:MI AM'), to_char(r.service_date,'Mon DD');
  end if;


  at_ts := greatest(least(coalesce(nullif(p->>'at','')::timestamptz, now()), now()), now()-interval '20 hours');
  xt := jsonb_strip_nulls(jsonb_build_object('op',nullif(p->>'op',''),'gps',p->'gps','queued',case when nullif(p->>'at','') is not null and (p->>'at')::timestamptz < now()-interval '2 minutes' then true end));
  if coalesce(p->>'op','')<>'' and exists (select 1 from crm_crew_log l where l.opp_id=r.id and l.data->>'op'=p->>'op') then
    return crm_crew_job(r,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct()));
  end if;
  if action='log' and k in ('inventory_done','on_the_way','arrive','load_start','load_finish','drive_start','unload_start','unload_finish','yard_arrive') and exists (select 1 from crm_crew_log l where l.opp_id=r.id and l.kind=k and not l.voided) then
    return crm_crew_job(r,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct()));
  end if;
  if action='log' then
    prev := case k when 'inventory_done' then 'clock_in' when 'on_the_way' then 'clock_in' when 'arrive' then 'clock_in' when 'load_start' then 'clock_in' when 'load_finish' then 'load_start'
      when 'drive_start' then 'load_finish' when 'unload_start' then 'drive_start' when 'unload_finish' then 'unload_start' when 'yard_arrive' then 'unload_finish' when 'clock_out' then 'unload_finish' end;
    if prev is not null and not exists (select 1 from crm_crew_log l where l.opp_id=r.id and l.kind=prev and not l.voided) then
      raise exception 'Do the steps in order. First: %', replace(prev,'_',' ');
    end if;
    if false and k='load_finish' and jsonb_array_length(coalesce(r.estimate->'rooms','[]'::jsonb))>0 and not exists (select 1 from crm_crew_log l where l.opp_id=r.id and l.kind='inv_load' and not l.voided) then
      raise exception 'Check the items loaded first (Inventory check).';
    end if;
    if false and k='unload_finish' and jsonb_array_length(coalesce(r.estimate->'rooms','[]'::jsonb))>0 and not exists (select 1 from crm_crew_log l where l.opp_id=r.id and l.kind='inv_unload' and not l.voided) then
      raise exception 'Check the items unloaded first (Inventory check).';
    end if;
  end if;

  if action='log' and k='truck_inv' and coalesce(d->>'trash','')='yes' and not exists (select 1 from crm_crew_log l where l.opp_id=r.id and l.kind='photo' and l.data->>'cat'='trash' and not l.voided) then
    raise exception 'There is trash in the truck: take a picture of it first.';
  end if;
  if action='log' and p->>'kind'='load_start' and not exists (select 1 from crm_crew_log l where l.opp_id=r.id and l.kind='signoff' and not l.voided) then
    raise exception 'The customer must sign on arrival before you start loading.';
  end if;

  if action='confirm' then
    update crm_dispatch_outbox set status='confirmed', confirmed_at=now(), reason='Confirmed in the Movers Portal'
     where lower(trim(person_name))=lower(trim(a.name)) and day=r.service_date and status in ('sent','held','failed','queued');
    if not found and not exists (select 1 from crm_dispatch_outbox where lower(trim(person_name))=lower(trim(a.name)) and day=r.service_date and status='confirmed') then
      insert into crm_dispatch_outbox(day,person_name,template,body,status,reason,created_by,confirmed_at) values (r.service_date,a.name,'crew_job_notification','Confirmed in the Movers Portal','confirmed','Confirmed in the Movers Portal',a.name,now());
    end if;
    insert into crm_crew_log(opp_id,name,kind,at,data) values (r.id,a.name,'confirm',now(),'{}'::jsonb);
    return crm_crew_job(r,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct()));
  end if;

  if action in ('crew_clock','crew_fix','crew_add','crew_remove') then
    if not crm_crew_is_lead(r, a.name) then raise exception 'Only the driver or foreman can change the crew and time clocks.'; end if;
    if action='crew_clock' then
      if coalesce(p->>'kind','') not in ('clock_in','clock_out') or coalesce(trim(p->>'who'),'')='' then raise exception 'Pick a crew member'; end if;
      unlock_at := coalesce(nullif(p->>'at','')::timestamptz, now());
      if unlock_at > now()+interval '5 minutes' or unlock_at < (r.service_date::timestamp at time zone 'America/Los_Angeles') - interval '12 hours' then raise exception 'That time is outside the job day'; end if;
      insert into crm_crew_log(opp_id,name,kind,at,data) values (r.id,left(trim(p->>'who'),80),p->>'kind',unlock_at,jsonb_build_object('by',a.name)||xt);
    elsif action='crew_fix' then
      unlock_at := nullif(p->>'at','')::timestamptz;
      if unlock_at is null or unlock_at > now()+interval '5 minutes' or unlock_at < (r.service_date::timestamp at time zone 'America/Los_Angeles') - interval '12 hours' then raise exception 'Enter a time on the job day'; end if;
      update crm_crew_log set voided=true where id=(p->>'log_id')::uuid and opp_id=r.id and kind in ('clock_in','clock_out') and not voided returning name, kind into lbl, msg;
      if lbl is null then raise exception 'That clock entry was not found'; end if;
      insert into crm_crew_log(opp_id,name,kind,at,data) values (r.id,lbl,msg,unlock_at,jsonb_build_object('by',a.name,'fixed',true));
    elsif action='crew_add' then
      lbl := left(trim(coalesce(p->>'who','')),80);
      if lbl='' then raise exception 'Type the name'; end if;
      if not exists (select 1 from unnest(string_to_array(coalesce(r.crew_names,''),',')) n where lower(trim(n))=lower(lbl)) then
        update crm_opportunities set crew_names = concat_ws(',', nullif(crew_names,''), lbl) where id=r.id returning * into r;
      end if;
      insert into crm_crew_log(opp_id,name,kind,at,data) values (r.id,a.name,'crew_add',now(),jsonb_build_object('who',lbl));
    else
      lbl := left(trim(coalesce(p->>'who','')),80);
      if lower(lbl)=lower(trim(a.name)) then raise exception 'You cannot remove yourself'; end if;
      update crm_opportunities set crew_names = (select string_agg(trim(n),',') from unnest(string_to_array(coalesce(crew_names,''),',')) n where trim(n)<>'' and lower(trim(n))<>lower(lbl)) where id=r.id returning * into r;
      insert into crm_crew_log(opp_id,name,kind,at,data) values (r.id,a.name,'crew_remove',now(),jsonb_build_object('who',lbl));
    end if;
    select * into r from crm_opportunities where id=r.id;
    return crm_crew_job(r,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct()));
  end if;

  if action='complete' then
    d := jsonb_build_object('end_at',nullif(p->>'end_at',''),'deduct_min',coalesce(nullif(p->>'deduct_min','')::numeric,0),'deduct_reason',left(coalesce(p->>'deduct_reason',''),200),
      'tip',coalesce(nullif(p->>'tip','')::numeric,0),'carry',coalesce((p->>'carry')::boolean,false),'balance',nullif(p->>'balance','')::numeric,'by',a.name,'at',now());
    if (d->>'end_at') is not null and ((d->>'end_at')::timestamptz > now()+interval '5 minutes') then raise exception 'The end time cannot be in the future'; end if;
    insert into crm_crew_log(opp_id,name,kind,at,data) values (r.id,a.name,'complete',at_ts,d||xt);
    update crm_opportunities set extra = jsonb_set(coalesce(extra,'{}'::jsonb),'{crew_complete}',d) where id=r.id returning * into r;
    if (d->>'carry')::boolean and coalesce((d->>'balance')::numeric,0) > 0 then
      begin
        perform crm_sms_to(ph, 'Job #'||r.quote_number||' completed by '||a.name||' with a balance of $'||to_char((d->>'balance')::numeric,'FM999,990.00')||' carried to the office.', 'Movers Portal', null)
          from unnest(string_to_array(coalesce((select value from sm_private_settings where name='CREW_ALERT_PHONES'),''),',')) ph where trim(ph)<>'';
      exception when others then null; end;
    end if;
    return crm_crew_job(r,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct()));
  end if;

  if action='valuation' then
    select x into pay from jsonb_array_elements(crm_crew_job(r,a.name)->'valuation'->'options') x where x->>'name' = p->>'name' limit 1;
    if pay is null then raise exception 'Pick one of the coverage options'; end if;
    if length(trim(coalesce(p->>'initials',''))) < 2 then raise exception 'The customer must type their initials'; end if;
    d := pay || jsonb_build_object('initials',left(trim(p->>'initials'),10),'signed_name',left(coalesce(p->>'signed_name',''),80),'by',a.name,'at',now(),'via','Movers Portal');
    insert into crm_crew_log(opp_id,name,kind,at,data) values (r.id,a.name,'valuation',at_ts,d||xt);
    update crm_opportunities set extra = jsonb_set(coalesce(extra,'{}'::jsonb),'{valuation_choice}',d) where id=r.id returning * into r;
    if coalesce((pay->>'price')::numeric,0) > 0 then
      begin
        perform crm_sms_to(ph, 'Job #'||r.quote_number||': customer chose '||(pay->>'name')||' ($'||(pay->>'price')||') on the Movers Portal. Add it to the final charges.', 'Movers Portal', null)
          from unnest(string_to_array(coalesce((select value from sm_private_settings where name='CREW_ALERT_PHONES'),''),',')) ph where trim(ph)<>'';
      exception when others then null; end;
    end if;
    return crm_crew_job(r,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct()));
  end if;

  if action='inv_save' then
    if coalesce(p->>'stage','') not in ('load','unload') then raise exception 'Unknown inventory stage'; end if;
    if jsonb_typeof(d->'items') is distinct from 'array' then raise exception 'No items'; end if;
    if length(d::text) > 200000 then raise exception 'Too large'; end if;
    d := jsonb_build_object('items',d->'items','extras',coalesce(d->'extras','[]'::jsonb),'note',left(coalesce(d->>'note',''),1000),
      'expected',coalesce((select sum(coalesce((x->>'exp')::numeric,0)) from jsonb_array_elements(d->'items') x),0),
      'checked',coalesce((select sum(coalesce((x->>'q')::numeric,0)) from jsonb_array_elements(d->'items') x),0),
      'damaged',coalesce((select count(*) from jsonb_array_elements(d->'items') x where jsonb_array_length(coalesce(x->'cond','[]'::jsonb))>0 or coalesce(x->>'note','')<>''),0));
    insert into crm_crew_log(opp_id,name,kind,at,data) values (r.id,a.name,'inv_'||(p->>'stage'),at_ts,d||xt);
    update crm_opportunities set extra = jsonb_set(coalesce(extra,'{}'::jsonb),'{crew_inventory}',
      coalesce(extra->'crew_inventory','{}'::jsonb) || jsonb_build_object(p->>'stage', d || jsonb_build_object('by',a.name,'at',now()))) where id=r.id;
    if p->>'stage'='unload' and ((d->>'checked')::numeric < (d->>'expected')::numeric or (d->>'damaged')::int > 0) then
      begin
        perform crm_sms_to(ph, 'Job #'||r.quote_number||' unloading check by '||a.name||': '||((d->>'expected')::numeric-(d->>'checked')::numeric)||' item(s) not checked off, '||(d->>'damaged')||' item(s) with damage notes.', 'Movers Portal', null)
          from unnest(string_to_array(coalesce((select value from sm_private_settings where name='CREW_ALERT_PHONES'),''),',')) ph where trim(ph)<>'';
      exception when others then null; end;
    end if;
    return crm_crew_job(r,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct()));
  end if;

  if action='log' then
    if k not in ('clock_in','inventory_done','on_the_way','arrive','start','load_start','load_finish','drive_start','unload_start','unload_finish','yard_arrive','clock_out',
                 'break_start','break_end','finish','note','materials','signoff','need_office','photo','video','truck_inv','release','change_order') then raise exception 'Unknown step'; end if;
    if length(d::text) > 400000 then raise exception 'Too large'; end if;
    if k='photo' then
      pth := coalesce(d->>'path','');
      if pth not like 'jobs/'||r.quote_number||'/crew/%' or pth like '%..%' then raise exception 'Bad photo path'; end if;
      update crm_opportunities set extra = jsonb_set(coalesce(extra,'{}'::jsonb),'{files}', coalesce(extra->'files','[]'::jsonb) ||
        jsonb_build_object('name',coalesce(nullif(d->>'label',''),'Crew photo')||' - '||a.name||'.jpg','path',pth,'bucket','crm-files','category','Crew','at',now(),'by',a.name)) where id=r.id;
    end if;
    if k='clock_out' then
      if not exists (select 1 from crm_crew_log where opp_id=r.id and kind='clock_in' and not voided) then raise exception 'Clock in first.'; end if;
      if coalesce((d->>'trash')::boolean,false) is not true then raise exception 'Confirm the trash is removed from the truck.'; end if;
      if (select count(distinct l.data->>'cat') from crm_crew_log l where l.opp_id=r.id and l.kind='photo' and not l.voided and l.data->>'cat' in ('truck_box')) < 1 then
        raise exception 'Take the picture of the back of the truck first (pads folded, clear, no trash).'; end if;
      if coalesce((d->>'no_damage')::boolean,false) is not true and not exists (select 1 from crm_crew_log l where l.opp_id=r.id and l.kind='photo' and not l.voided and l.data->>'cat'='damage') then
        raise exception 'Either tick "no new damage" or add a picture of the damage.'; end if;
    end if;
    insert into crm_crew_log(opp_id,name,kind,at,data) values (r.id,a.name,k,at_ts,d||xt) returning id into nid;
    fl := crm_crew_gps_flag(k, p->'gps');
    if fl is not null then
      update crm_crew_log set data=data||jsonb_build_object('flag',fl) where id=nid;
      insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'note','Movers Portal location check: '||a.name||' - '||fl, 'Movers Portal');
    end if;
    lbl := case k when 'clock_in' then 'clocked in' when 'inventory_done' then 'checked the inventory' when 'on_the_way' then 'is driving to the pick-up' when 'arrive' then 'arrived at the customer' when 'start' then 'started the job'
      when 'load_start' then 'started loading' when 'load_finish' then 'finished loading' when 'drive_start' then 'started driving to the drop-off' when 'unload_start' then 'arrived and started unloading'
      when 'unload_finish' then 'finished unloading' when 'yard_arrive' then 'arrived back at the yard'
      when 'clock_out' then 'clocked out and posted the job (trash removed'||case when coalesce((d->>'no_damage')::boolean,false) then ', no new truck damage)' else ', NEW TRUCK DAMAGE reported)' end
      when 'break_start' then 'started a break' when 'break_end' then 'ended the break' when 'finish' then 'finished the job' when 'note' then 'left a note: '||left(coalesce(d->>'text',''),400)
      when 'materials' then 'recorded materials: '||left(coalesce(d->>'text',''),400) when 'signoff' then 'collected the customer''s completion signature ('||coalesce(d->>'signed_name','')||')'
      when 'truck_inv' then 'filled the truck equipment sheet' when 'release' then 'collected a signed release of liability ('||coalesce(d->>'signed_name','')||'): '||left(coalesce(d->>'text',''),300) when 'change_order' then 'collected a signed change order ('||coalesce(d->>'signed_name','')||'): '||left(coalesce(d->>'text',''),300)||' ($'||coalesce(d->>'amount','0')||')' when 'photo' then 'added a picture: '||coalesce(d->>'label','photo') when 'video' then 'uploaded a video to Google Drive: '||left(coalesce(d->>'label','video'),200)
      else 'asks the office: '||left(coalesce(d->>'text',''),400) end;
    insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'note','Crew app: '||a.name||' '||lbl, a.name);
    if k='change_order' then
      begin
        perform crm_sms_to(ph, 'Job #'||r.quote_number||': change order signed on the Movers Portal by '||coalesce(d->>'signed_name','the customer')||': '||left(coalesce(d->>'text',''),200)||' ($'||coalesce(d->>'amount','0')||'). Add it to the final charges.', 'Movers Portal', null)
          from unnest(string_to_array(coalesce((select value from sm_private_settings where name='CREW_ALERT_PHONES'),''),',')) ph where trim(ph)<>'';
      exception when others then null; end;
    end if;
    if k='clock_out' then
      begin
        pay := crm_crew_payout(r.id);
        perform crm_sms_to(coalesce((select value from sm_private_settings where name='OWNER_PHONE'),'6199979549'), pay->>'text', 'Crew app', 'Daniel Tsepelev');
        insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'note','Crew payout summary texted to the owner: '||(pay->>'text'), 'Crew app');
      exception when others then
        insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'note','Crew payout text could not be sent: '||left(sqlerrm,200), 'Crew app');
      end;
    end if;
  elsif action='text_customer' then
    if exists (select 1 from crm_crew_log where opp_id=r.id and kind='text_customer' and not voided) then raise exception 'The customer was already texted that the crew is on the way.'; end if;
    msg := 'Hi '||split_part(coalesce(r.customer_name,'there'),' ',1)||', this is '||split_part(a.name,' ',1)||' with Elite Furniture Moving. Your crew is on the way to you now.'
      ||case when coalesce((p->>'minutes')::int,0) between 3 and 300 and at_ts > now()-interval '10 minutes' then ' Google Maps shows we are about '||(ceil((p->>'minutes')::numeric/5)*5)::int||' minutes from your home, so we will be there shortly.' else '' end
      ||' Questions? Call or text (619) 731-0745.';
    perform crm_sms_send(r, msg, a.name);
    insert into crm_crew_log(opp_id,name,kind,at,data) values (r.id,a.name,'text_customer',at_ts,jsonb_build_object('text',msg)||xt);
    insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'note','Crew app: '||a.name||' texted the customer that the crew is on the way', a.name);
  elsif action='card_link' then
    /* card payment: a Stripe payment page for the amount plus the card fee, texted to the customer; the mover can also open it on his own phone */
    amt := round((p->>'amount')::numeric,2);
    if amt is null or amt < 1 or amt > 25000 then raise exception 'Enter the amount to charge'; end if;
    if (select count(*) from crm_crew_log where opp_id=r.id and kind='card_link' and not voided and at > now()-interval '1 hour') >= 5 then raise exception 'Too many card links for this job. Call the office.'; end if;
    msg := current_setting('request.jwt.claims', true);
    perform set_config('request.jwt.claims','',true);
    pay := crm_pay('checkout', jsonb_build_object('opp_id',r.id,'amount',amt,'kind','payment','fee_pct',crm_fee_pct(),'tip_option',true,'by','Crew app: '||a.name));
    perform set_config('request.jwt.claims',coalesce(msg,''),true);
    if coalesce(pay->>'url','')='' then raise exception 'The card page could not be made. Call the office.'; end if;
    begin
      perform crm_sms_send(r, 'Elite Furniture Moving: pay your move #'||r.quote_number||' by card here ($'||to_char(amt,'FM999,990.00')||' plus the '||trim_scale(crm_fee_pct())||'% card fee): '||(pay->>'url'), a.name);
      lbl := 'texted';
    exception when others then lbl := 'not texted'; end;
    insert into crm_crew_log(opp_id,name,kind,data) values (r.id,a.name,'card_link',jsonb_build_object('amount',amt,'fee',round(amt*crm_fee_pct()/100,2),'url',pay->>'url','texted',lbl='texted'));
    insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'note','Crew app: '||a.name||' made a card payment link for $'||to_char(amt,'FM999,990.00')||' + '||trim_scale(crm_fee_pct())||'% fee ('||lbl||' to the customer)', a.name);
  elsif action='pay' then
    amt := (p->>'amount')::numeric;
    if amt is null or amt <= 0 or amt > 50000 then raise exception 'Enter the amount collected'; end if;
    if coalesce(p->>'method','') = 'card' then raise exception 'Card payments go through the card payment link. They record themselves when the card goes through.'; end if;
    if coalesce(p->>'method','') not in ('cash','check','zelle') then raise exception 'Pick how the customer paid'; end if;
    -- the office confirms crew-recorded money before it counts (voided until confirmed)
    insert into crm_payments(opp_id,amount,method,kind,paid_at,note,confirmed,voided) values (r.id,amt,p->>'method','final',today,'Crew app: collected by '||a.name||' · waiting for the office to confirm'||coalesce(' · '||nullif(p->>'note',''),''),false,true);
    insert into crm_crew_log(opp_id,name,kind,at,data) values (r.id,a.name,'payment',at_ts,jsonb_build_object('amount',amt,'method',p->>'method','note',p->>'note')||xt);
    insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'note','Crew app: '||a.name||' says they collected $'||to_char(amt,'FM999,990.00')||' ('||(p->>'method')||'). Waiting for the office to confirm the money.', a.name);
  elsif action<>'job' then
    raise exception 'Unknown action';
  end if;
  select * into r from crm_opportunities o where o.id=r.id;
  return crm_crew_job(r,a.name)||jsonb_build_object('fee_pct',trim_scale(crm_fee_pct()));
end $function$;

CREATE OR REPLACE FUNCTION public.crm_stripe_charge(r crm_opportunities, amt numeric, p_kind text, fee_pct numeric, by_name text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare site text; body text; j jsonb; fee numeric := 0; label text;
begin
  if amt is null or amt < 1 or amt > 25000 then raise exception 'Enter an amount between $1 and $25,000'; end if;
  if p_kind not in ('deposit','payment','tip') then raise exception 'Cards can be charged for a deposit, the balance or a tip'; end if;
  if coalesce(fee_pct,0) > 0 then fee := round(amt*least(fee_pct,crm_fee_pct())/100,2); end if;
  label := case p_kind when 'deposit' then 'Deposit' when 'tip' then 'Tip' else 'Payment' end;
  site := coalesce(nullif((select value->>'website' from crm_settings where key='company'),''),'https://elitefurnituremoving.com');
  body := 'custom_text[submit][message]='||urlencode(public.crm_pay_auth_line())||'&mode=payment'
    ||'&line_items[0][quantity]=1&line_items[0][price_data][currency]=usd'
    ||'&line_items[0][price_data][unit_amount]='||round(amt*100)::bigint
    ||'&line_items[0][price_data][product_data][name]='||urlencode(label||' - move #'||r.quote_number)
    ||case when fee > 0 then '&line_items[1][quantity]=1&line_items[1][price_data][currency]=usd&line_items[1][price_data][unit_amount]='||round(fee*100)::bigint
        ||'&line_items[1][price_data][product_data][name]='||urlencode('Card fee') else '' end
    ||'&metadata[opp_id]='||r.id||'&metadata[quote_number]='||r.quote_number||'&metadata[kind]='||p_kind
    ||'&payment_intent_data[metadata][opp_id]='||r.id
    ||'&payment_intent_data[description]='||urlencode(label||', move #'||r.quote_number)
    ||'&success_url='||urlencode(site||'?paid=1')||'&cancel_url='||urlencode(site)
    ||'&customer='||public.crm_pay_customer(r)||'&payment_intent_data[setup_future_usage]=off_session';
  if amt >= 1000 then body := body||'&payment_method_options[card][request_three_d_secure]=any'; end if;
  j := public.crm_stripe_call('POST','checkout/sessions',body);
  insert into crm_stripe_sessions(id,opp_id,amount,url,created_by,livemode,kind,fee) values (j->>'id', r.id, amt+fee, j->>'url', by_name, (j->>'livemode')::boolean, p_kind, fee);
  insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'status','Card payment page created: '||label||' $'||to_char(amt,'FM999,990.00')||case when fee>0 then ' + $'||to_char(fee,'FM999,990.00')||' card fee' else '' end, by_name);
  return j->>'url';
end $function$;

CREATE OR REPLACE FUNCTION public.crm_stripe_charge_embed(r crm_opportunities, amt numeric, p_kind text, fee_pct numeric, by_name text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare base text; site text; body text; j jsonb; fee numeric := 0; label text;
begin
  if amt is null or amt < 1 or amt > 25000 then raise exception 'Enter an amount between $1 and $25,000'; end if;
  if p_kind not in ('deposit','payment','tip') then raise exception 'Cards can be charged for a deposit, the balance or a tip'; end if;
  if coalesce(fee_pct,0) > 0 then fee := round(amt*least(fee_pct,crm_fee_pct())/100,2); end if;
  label := case p_kind when 'deposit' then 'Deposit' when 'tip' then 'Tip' else 'Payment' end;
  site := coalesce(nullif((select value->>'website' from crm_settings where key='company'),''),'https://elitefurnituremoving.com');
  base := coalesce(nullif((select value->>'portal_base' from crm_settings where key='company'),''),site);
  body := 'custom_text[submit][message]='||urlencode(public.crm_pay_auth_line())||'&mode=payment&ui_mode=embedded&redirect_on_completion=if_required&return_url='||urlencode(base)
    ||'&line_items[0][quantity]=1&line_items[0][price_data][currency]=usd'
    ||'&line_items[0][price_data][unit_amount]='||round(amt*100)::bigint
    ||'&line_items[0][price_data][product_data][name]='||urlencode(label||' - move #'||r.quote_number)
    ||case when fee > 0 then '&line_items[1][quantity]=1&line_items[1][price_data][currency]=usd&line_items[1][price_data][unit_amount]='||round(fee*100)::bigint
        ||'&line_items[1][price_data][product_data][name]='||urlencode('Card fee') else '' end
    ||'&metadata[opp_id]='||r.id||'&metadata[quote_number]='||r.quote_number||'&metadata[kind]='||p_kind
    ||'&payment_intent_data[metadata][opp_id]='||r.id
    ||'&payment_intent_data[description]='||urlencode(label||', move #'||r.quote_number)

    ||'&customer='||public.crm_pay_customer(r)||'&payment_intent_data[setup_future_usage]=off_session';
  if amt >= 1000 then body := body||'&payment_method_options[card][request_three_d_secure]=any'; end if;
  j := public.crm_stripe_call('POST','checkout/sessions',body);
  insert into crm_stripe_sessions(id,opp_id,amount,url,created_by,livemode,kind,fee) values (j->>'id', r.id, amt+fee, j->>'url', by_name, (j->>'livemode')::boolean, p_kind, fee);
  insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'status','Card payment page created: '||label||' $'||to_char(amt,'FM999,990.00')||case when fee>0 then ' + $'||to_char(fee,'FM999,990.00')||' card fee' else '' end, by_name);
  return j->>'client_secret';
end $function$;

CREATE OR REPLACE FUNCTION public.crm_pay(action text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
#variable_conflict use_column
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me public.crm_users; o crm_opportunities;
  amt numeric := round(nullif(p->>'amount','')::numeric,2); kind text := coalesce(nullif(p->>'kind',''),'payment'); fee numeric := 0;
  hold boolean := coalesce((p->>'hold')::boolean,false); rcpt boolean := coalesce((p->>'receipt')::boolean,false);
  cus text; body text; j jsonb; site text; label text; h crm_pay_holds; r text; cap numeric; msg text; cardlbl text;
begin
  if claims is null then me.name := coalesce(nullif(p->>'by',''),'Admin'); me.role := 'admin';
  else
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list. Ask the owner to add you.'; end if;
  end if;
  if action in ('checkout','charge_saved','cards','holds','sync','setup_card','setup_done') then
    select * into o from crm_opportunities where id=(p->>'opp_id')::uuid; if not found then raise exception 'Job not found'; end if;
  end if;
  if action in ('checkout','charge_saved') then
    if amt is null or amt < 1 or amt > 25000 then raise exception 'Enter an amount between $1 and $25,000'; end if;
    if kind not in ('deposit','payment','tip') then raise exception 'Cards can be charged for a deposit, the balance or a tip'; end if;
    if coalesce((p->>'fee_pct')::numeric,0) > 0 then fee := round(amt*least((p->>'fee_pct')::numeric,crm_fee_pct())/100,2); end if;
    if rcpt and coalesce(trim(o.email),'')='' then raise exception 'Add the customer''s email to send a receipt'; end if;
    label := case kind when 'deposit' then 'Deposit' when 'tip' then 'Tip' else 'Payment' end;
    cus := crm_pay_customer(o);
  end if;

  if action='checkout' then
    site := coalesce(nullif((select value->>'website' from crm_settings where key='company'),''),'https://elitefurnituremoving.com');
    body := 'custom_text[submit][message]='||urlencode(public.crm_pay_auth_line())||'&mode=payment&customer='||cus
      ||'&line_items[0][quantity]=1&line_items[0][price_data][currency]=usd&line_items[0][price_data][unit_amount]='||round(amt*100)::bigint
      ||'&line_items[0][price_data][product_data][name]='||urlencode(label||' - move #'||o.quote_number)
      ||case when fee>0 then '&line_items[1][quantity]=1&line_items[1][price_data][currency]=usd&line_items[1][price_data][unit_amount]='||round(fee*100)::bigint||'&line_items[1][price_data][product_data][name]='||urlencode('Card fee') else '' end
      ||case when kind='payment' and coalesce((p->>'tip_option')::boolean,false) and exists (select 1 from sm_private_settings where name='CREW_TIP_PRICE')
           then '&optional_items[0][price]='||(select value from sm_private_settings where name='CREW_TIP_PRICE')||'&optional_items[0][quantity]=20&optional_items[0][adjustable_quantity][enabled]=true&optional_items[0][adjustable_quantity][minimum]=1&optional_items[0][adjustable_quantity][maximum]=999' else '' end
      ||'&payment_intent_data[setup_future_usage]=off_session'
      ||case when hold then '&payment_intent_data[capture_method]=manual' else '' end
      ||'&payment_intent_data[description]='||urlencode(label||', move #'||o.quote_number)
      ||'&payment_intent_data[metadata][opp_id]='||o.id||'&metadata[opp_id]='||o.id||'&metadata[kind]='||kind
      ||'&success_url='||urlencode(site||'?paid=1')||'&cancel_url='||urlencode(site);
    if amt + fee >= 1000 then body := body||'&payment_method_options[card][request_three_d_secure]=any'; end if;
    j := crm_stripe_call('POST','checkout/sessions',body);
    insert into crm_pay_sessions(id,opp_id,kind,amount,fee,hold,receipt,url,created_by,livemode) values (j->>'id',o.id,kind,amt,fee,hold,rcpt,j->>'url',me.name,(j->>'livemode')::boolean);
    insert into crm_activities(opp_id,kind,body,created_by) values (o.id,'status',case when hold then 'Card pre-authorization page created: ' else 'Card payment page created: ' end||label||' $'||to_char(amt+fee,'FM999,990.00'),me.name);
    return jsonb_build_object('url',j->>'url','id',j->>'id');

  elsif action='charge_saved' then
    -- $1,000 or more: the customer confirms with their own bank through a link (saved card is offered on the page), instead of a silent charge
    if amt + fee >= 1000 and not hold then
      return public.crm_pay('checkout', p) || jsonb_build_object('status','needs_link','amount',amt+fee);
    end if;
    if not exists(select 1 from crm_pay_cards where id=p->>'card_id' and opp_id=o.id and removed_at is null) then raise exception 'That card is not on file for this job'; end if;
    begin
      j := crm_stripe_call('POST','payment_intents','amount='||round((amt+fee)*100)::bigint||'&currency=usd&customer='||cus||'&payment_method='||(p->>'card_id')
         ||'&off_session=true&confirm=true'||case when hold then '&capture_method=manual' else '' end
         ||'&description='||urlencode(label||', move #'||o.quote_number)||'&metadata[opp_id]='||o.id||'&metadata[kind]='||kind||'&expand[]=payment_method');
    exception when others then
      -- the bank said no: keep a record on the job and tell the person charging, the way Smart Moving shows a declined card
      msg := regexp_replace(sqlerrm, '^Stripe:\s*', '');
      if sqlerrm not like 'Stripe:%' then raise; end if;
      select initcap(coalesce(brand,'card'))||' •••• '||last4 into cardlbl from crm_pay_cards where id = p->>'card_id';
      insert into crm_activities(opp_id,kind,body,created_by) values (o.id,'payment','Card DECLINED: '||label||' $'||to_char(amt+fee,'FM999,990.00')||' on '||coalesce(cardlbl,'the saved card')||'. Bank answer: '||msg||' The customer was not charged.', me.name);
      return jsonb_build_object('status','declined','message',msg,'card',cardlbl,'amount',amt+fee);
    end;
    r := crm_pay_settle(o.id, j, kind, amt, fee, rcpt, me.name);
    if r not in ('paid','authorized') then raise exception 'The card was not charged (Stripe status: %). Try another card.', r; end if;
    return jsonb_build_object('status',r,'bundle',crm_opp_bundle((select x from crm_opportunities x where x.id=o.id)));

  elsif action='setup_card' then
    -- Dec 22, 2026 (Daniel): the office types the card the customer reads over the phone. The number goes from the browser straight to Stripe (card form); the CRM only gets the saved card id.
    cus := crm_pay_customer(o);
    j := crm_stripe_call('POST','setup_intents','customer='||cus||'&usage=off_session&payment_method_types[]=card&metadata[opp_id]='||o.id||'&description='||urlencode('Card typed in by '||me.name||', move #'||o.quote_number));
    return jsonb_build_object('secret',j->>'client_secret','id',j->>'id','pk',(select value#>>'{}' from crm_settings where key='stripe_pk'));

  elsif action='setup_done' then
    j := crm_stripe_call('GET','setup_intents/'||(p->>'id')||'?expand[]=payment_method');
    if j->'metadata'->>'opp_id' is distinct from o.id::text then raise exception 'That card belongs to another job'; end if;
    if j->>'status' <> 'succeeded' then raise exception 'The card was not saved (Stripe status: %)', j->>'status'; end if;
    cardlbl := crm_pay_save_card(o.id, j || jsonb_build_object('receipt_email','none'));
    insert into crm_activities(opp_id,kind,body,created_by) values (o.id,'payment','Card saved on file: '||coalesce(cardlbl,'card')||' (typed in by the office, customer on the phone)',me.name);
    return jsonb_build_object('ok',true,'card_id',j->'payment_method'->>'id','card',cardlbl);

  elsif action='cards' then
    perform crm_pay_sync_one(o.id);
    return jsonb_build_object('cards',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'brand',brand,'last4',last4,'exp',lpad(exp_month::text,2,'0')||'/'||right(exp_year::text,2),'added',created_at) order by created_at desc),'[]') from crm_pay_cards where opp_id=o.id and removed_at is null),
      'holds',(select coalesce(jsonb_agg(jsonb_build_object('id',payment_intent,'kind',kind,'amount',amount,'fee',fee,'card',card,'created_at',created_at,'expires_at',expires_at,'created_by',created_by,'status',status) order by created_at desc),'[]') from crm_pay_holds where opp_id=o.id and status='authorized'),
      'open',(select count(*) from crm_pay_sessions where opp_id=o.id and status='open'));

  elsif action='capture' then
    select * into h from crm_pay_holds where payment_intent=p->>'id' and status='authorized' for update; if not found then raise exception 'That hold is no longer open'; end if;
    cap := coalesce(amt, h.amount); if cap < 0.5 or cap > h.amount then raise exception 'Charge between $0.50 and $%', to_char(h.amount,'FM999,990.00'); end if;
    fee := case when h.amount>0 then round(h.fee*cap/h.amount,2) else 0 end;
    j := crm_stripe_call('POST','payment_intents/'||h.payment_intent||'/capture','amount_to_capture='||round((cap+fee)*100)::bigint);
    if j->>'status'<>'succeeded' then raise exception 'Stripe did not charge the hold (status %)', j->>'status'; end if;
    update crm_pay_holds set status='captured', captured_amount=cap, done_at=now(), done_by=me.name where payment_intent=h.payment_intent;
    perform crm_pay_record(h.opp_id, cap, fee, h.kind, h.card, h.payment_intent, me.name, coalesce((p->>'receipt')::boolean,h.receipt));
    return jsonb_build_object('ok',true,'bundle',crm_opp_bundle((select x from crm_opportunities x where x.id=h.opp_id)));

  elsif action='release' then
    select * into h from crm_pay_holds where payment_intent=p->>'id' and status='authorized' for update; if not found then raise exception 'That hold is no longer open'; end if;
    perform crm_stripe_call('POST','payment_intents/'||h.payment_intent||'/cancel','');
    update crm_pay_holds set status='released', done_at=now(), done_by=me.name where payment_intent=h.payment_intent;
    insert into crm_activities(opp_id,kind,body,created_by) values (h.opp_id,'payment','Card hold released, the customer was not charged ($'||to_char(h.amount+h.fee,'FM999,990.00')||')',me.name);
    return jsonb_build_object('ok',true);

  elsif action='remove_card' then
    if me.role is distinct from 'admin' then raise exception 'Only an admin can remove a card on file.'; end if;
    update crm_pay_cards set removed_at=now() where id=p->>'card_id' returning opp_id into o.id;
    begin perform crm_stripe_call('POST','payment_methods/'||(p->>'card_id')||'/detach',''); exception when others then null; end;
    insert into crm_activities(opp_id,kind,body,created_by) values (o.id,'note','Card removed from file',me.name);
    return jsonb_build_object('ok',true);

  elsif action='receipt' then
    select * into o from crm_opportunities where id=(p->>'opp_id')::uuid;
    return crm_pay_receipt(o, amt, 0, kind, p->>'card', coalesce(p->>'ref','CRM'));
  elsif action='crew_pending' then
    return jsonb_build_object('rows',(select coalesce(jsonb_agg(jsonb_build_object('id',y.id,'amount',y.amount,'method',y.method,'paid_at',y.paid_at,'note',y.note) order by y.created_at),'[]')
      from crm_payments y where y.opp_id=(p->>'opp_id')::uuid and not y.confirmed and y.voided));
  elsif action in ('confirm_crew','reject_crew') then
    declare y crm_payments; begin
      select * into y from crm_payments where id=(p->>'id')::uuid and not confirmed and voided for update;
      if not found then raise exception 'That crew payment was already handled'; end if;
      if action='confirm_crew' then
        update crm_payments set confirmed=true, voided=false, confirmed_by=me.name, confirmed_at=now(), note=replace(note,' · waiting for the office to confirm',' · confirmed by '||me.name) where id=y.id;
        update crm_opportunities set payments_total=coalesce(payments_total,0)+y.amount, updated_at=now() where id=y.opp_id;
        insert into crm_activities(opp_id,kind,body,created_by) values (y.opp_id,'payment','Office confirmed the crew''s '||y.method||' payment of $'||to_char(y.amount,'FM999,990.00'),me.name);
      else
        update crm_payments set confirmed=true, confirmed_by=me.name, confirmed_at=now(), note=replace(note,' · waiting for the office to confirm',' · NOT received (rejected by '||me.name||')') where id=y.id;
        insert into crm_activities(opp_id,kind,body,created_by) values (y.opp_id,'note','Office rejected the crew''s '||y.method||' payment of $'||to_char(y.amount,'FM999,990.00')||': money not received',me.name);
      end if;
      return jsonb_build_object('ok',true,'bundle',crm_opp_bundle((select x from crm_opportunities x where x.id=y.opp_id)));
    end;
  end if;
  if action = 'refund_card' then
    declare v_pay crm_payments; v_ref text; v_pi text; v_amt numeric := round(nullif(p->>'amount','')::numeric,2); v_rj jsonb; v_sj jsonb; v_why text := left(coalesce(p->>'reason',''),200);
    begin
      if me.role is distinct from 'admin' then raise exception 'Only an admin can refund a card payment.'; end if;
      select x.* into v_pay from crm_payments x where x.id::text = p->>'id';
      if not found then raise exception 'Payment not found'; end if;
      if coalesce(v_pay.voided,false) then raise exception 'This payment is voided.'; end if;
      if v_amt is null or v_amt <= 0 then raise exception 'Enter the amount to refund.'; end if;
      if v_amt > v_pay.amount then raise exception 'The refund cannot be more than the payment ($%).', to_char(v_pay.amount,'FM999,990.00'); end if;
      v_ref := substring(coalesce(v_pay.note,'') from '(cs_[A-Za-z0-9_]+|pi_[A-Za-z0-9_]+)');
      if v_ref is null then raise exception 'This payment was not taken by card through Stripe, so there is no card to refund.'; end if;
      if v_ref like 'cs_%' then
        v_sj := crm_stripe_call('GET','checkout/sessions/'||v_ref);
        v_pi := v_sj->>'payment_intent';
      else v_pi := v_ref; end if;
      if v_pi is null then raise exception 'Stripe has no charge for this payment.'; end if;
      v_rj := crm_stripe_call('POST','refunds','payment_intent='||v_pi||'&amount='||(round(v_amt*100))::bigint||'&reason=requested_by_customer');
      if v_rj->>'id' is null or v_rj->>'status' in ('failed','canceled') then
        raise exception 'Stripe did not refund: %', coalesce(v_rj#>>'{error,message}', v_rj->>'failure_reason', 'unknown reason');
      end if;
      insert into crm_payments(opp_id,amount,method,kind,paid_at,note)
        values (v_pay.opp_id, -v_amt, 'Credit card (Stripe)', v_pay.kind, (now() at time zone 'America/Los_Angeles')::date, 'Refund '||(v_rj->>'id')||' of '||v_ref||case when v_why<>'' then ' · '||v_why else '' end);
      insert into crm_activities(opp_id,kind,body,created_by) values (v_pay.opp_id,'payment','Refunded $'||to_char(v_amt,'FM999,990.00')||' to the card'||case when v_why<>'' then ' ('||v_why||')' else '' end||'. Ref '||(v_rj->>'id'), me.name);
      return jsonb_build_object('ok',true,'refund',v_rj->>'id','bundle',crm_opp_bundle((select x from crm_opportunities x where x.id=v_pay.opp_id)));
    end;
  end if;
  raise exception 'Unknown action %', action;
end $function$;

update crm_settings set value = value || '{"card_fee_pct":3}', updated_at=now() where key in ('tariff','storage');
update crm_settings set value = replace(value::text,'adds a 5% card fee','adds a 3% card fee')::jsonb, updated_at=now() where key='smx:customer-portal-types';
update sm_doc_templates set body = replace(body,'adds a 5% card fee','adds a 3% card fee') where body like '%adds a 5\% card fee%';
commit;
