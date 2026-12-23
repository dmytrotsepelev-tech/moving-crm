-- Dec 23, 2026 (Daniel): customers see the 5% card fee as a 5% cash discount.
-- The price in the CRM stays the cash price. The regular price is what a card pays: cash price / (1 - 5%).
-- Switch: crm_settings tariff.cash_discount_pct (0 or missing = the old "card fee" wording and math everywhere).
-- Estimates signed before tariff.cash_discount_from keep the terms they were signed with.
begin;

create table if not exists __backup_cash_discount_20261223 as
  select 'setting' as kind, key as id, value::text as body from crm_settings where key in ('docs','tariff','smx:customer-portal-types')
  union all select 'template', id, body from sm_doc_templates
  union all select 'function', p.oid::regprocedure::text, pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname='public' and p.proname in ('crm_portal_pay','crm_stripe_charge','crm_stripe_charge_embed','crm_pay','crm_pay_receipt','crm_payx','crm_mail_estimate','crm_crew','crm_storage_card_link','crm_storage_charge','crm_storage_pay_mail','crm_storage_portal_core');
alter table __backup_cash_discount_20261223 enable row level security;
revoke all on __backup_cash_discount_20261223 from anon, authenticated;

-- the cash discount % a job's customer sees; call with null for "today's setting"
create or replace function public.crm_cash_disc(o crm_opportunities) returns numeric language sql stable security definer set search_path to 'public' as $f$
  select case when (o).signed_at is not null and (t.v->>'cash_discount_from') is not null and (o).signed_at < (t.v->>'cash_discount_from')::timestamptz
                and abs(coalesce((o).signed_total,0)-coalesce((o).est_total,0)) < 0.005 then 0
         when coalesce((t.v->>'cash_discount_pct')::numeric,0) between 0.01 and 49 then (t.v->>'cash_discount_pct')::numeric else 0 end
  from (select (select value from crm_settings where key='tariff') v) t $f$;
-- the card fee on an amount. With a cash discount it is the difference up to the regular price, so the customer's page and the charge always match
create or replace function public.crm_card_fee(disc numeric, amt numeric, pct numeric) returns numeric language sql immutable set search_path to 'public' as $f$
  select case when coalesce(pct,0) <= 0 then 0 when coalesce(disc,0) > 0 then round(amt/(1-disc/100),2)-amt else round(amt*pct/100,2) end $f$;
revoke execute on function public.crm_cash_disc(crm_opportunities), public.crm_card_fee(numeric,numeric,numeric) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.crm_portal_pay(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare o crm_opportunities; tot numeric; paid numeric; bal numeric; fee numeric; base text; cus text; j jsonb; body text; amt numeric; tip numeric; tip_ok boolean; co jsonb; dp numeric; depj jsonb; dep_due boolean; disc numeric; camt numeric; cmax numeric;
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
  disc := crm_cash_disc(o); -- customers see the 5% card fee as a 5% cash discount off the regular price
  fee := crm_card_fee(disc, bal, 5);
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
      'status', o.status, 'total', tot, 'paid', paid, 'balance', bal, 'fee', fee, 'cash_disc', disc, 'final', o.actual_total is not null, 'interstate', o.move_type = 'Interstate', 'half', o.move_type = 'Interstate' and paid < round(tot*0.5,2), 'full_balance', greatest(0, round(tot - paid, 2)), 'ready', (o.actual_total is not null or o.service_date <= (now() at time zone 'America/Los_Angeles')::date),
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
  if disc > 0 and nullif(p->>'card_amount','') is not null then
    -- the customer typed the amount to charge on the card, at the regular price; the cash-price part of it comes off the balance
    camt := round((p->>'card_amount')::numeric,2); cmax := bal + fee;
    if camt < 1 then raise exception 'The smallest payment is $1.00.'; end if;
    if camt > cmax then raise exception 'The most you can pay by card now is $%.', to_char(cmax,'FM999,999,990.00'); end if;
    amt := case when camt = cmax then bal else least(bal, round(camt*(1-disc/100),2)) end;
  end if;
  if amt < 1 and camt is null then raise exception 'The smallest payment is $1.00.'; end if;
  if amt > bal then raise exception 'The most you can pay now is $%.', to_char(bal,'FM999,999,990.00'); end if;
  tip := round(coalesce(nullif(p->>'tip','')::numeric,0),2);
  if tip <> 0 and not tip_ok then raise exception 'This move already has a tip. Thank you!'; end if;
  if tip < 0 or (tip > 0 and tip < 1) then raise exception 'The smallest tip is $1.00.'; end if;
  if tip > 5000 then raise exception 'For a tip over $5,000, please call us at (619) 731-0745.'; end if;
  -- a tip is not a price: with the cash discount wording no card fee is added to it
  fee := case when camt is not null then camt - amt when disc > 0 then crm_card_fee(disc, amt, 5) else round((amt + tip) * 0.05, 2) end;
  base := coalesce(nullif(co->>'portal_base',''), 'https://dmytrotsepelev-tech.github.io/moving-crm/');
  base := regexp_replace(base, '[^/]*$', '');
  cus := crm_pay_customer(o);
  body := 'custom_text[submit][message]='||urlencode(public.crm_pay_auth_line())||'&mode=payment&customer='||cus
    ||'&line_items[0][quantity]=1&line_items[0][price_data][currency]=usd&line_items[0][price_data][unit_amount]='||round((amt + case when disc > 0 then fee else 0 end)*100)::bigint
    ||'&line_items[0][price_data][product_data][name]='||urlencode(case when amt < bal then 'Payment - move #' when o.move_type='Interstate' and paid < round(tot*0.5,2) then '50% at pickup - move #' else 'Balance - move #' end||o.quote_number||case when disc > 0 then ' (regular price)' else '' end)
    ||case when disc > 0 then '' else '&line_items[1][quantity]=1&line_items[1][price_data][currency]=usd&line_items[1][price_data][unit_amount]='||round(fee*100)::bigint||'&line_items[1][price_data][product_data][name]='||urlencode('Card fee (5%)') end
    ||case when tip>0 then replace('&line_items[2][quantity]=1&line_items[2][price_data][currency]=usd&line_items[2][price_data][unit_amount]='||round(tip*100)::bigint||'&line_items[2][price_data][product_data][name]=', '[2]', case when disc > 0 then '[1]' else '[2]' end)||urlencode('Tip for your crew') else '' end
    ||'&payment_intent_data[setup_future_usage]=off_session'
    ||'&payment_intent_data[description]='||urlencode('Balance, move #'||o.quote_number)
    ||'&payment_intent_data[metadata][opp_id]='||o.id||'&metadata[opp_id]='||o.id||'&metadata[kind]=payment'
    ||'&success_url='||urlencode(base||'pay.html?t='||o.portal_token||'&paid=1')||'&cancel_url='||urlencode(base||'pay.html?t='||o.portal_token);
  if amt + tip + fee >= 1000 then body := body||'&payment_method_options[card][request_three_d_secure]=any'; end if;
  j := crm_stripe_call('POST','checkout/sessions',body);
  insert into crm_pay_sessions(id,opp_id,kind,amount,fee,tip,hold,receipt,url,created_by,livemode)
  values (j->>'id',o.id,'payment',amt,fee,tip,false,coalesce(trim(o.email),'')<>'',j->>'url','Customer (pay link)',(j->>'livemode')::boolean);
  insert into crm_activities(opp_id,kind,body,created_by) values (o.id,'status','Customer opened the online balance payment: $'||to_char(amt+tip+fee,'FM999,990.00')||' (incl. 5% card fee'||case when tip>0 then ' and a $'||to_char(tip,'FM999,990.00')||' crew tip' else '' end||')','Customer');
  return jsonb_build_object('url', j->>'url');
end $function$;

CREATE OR REPLACE FUNCTION public.crm_stripe_charge(r crm_opportunities, amt numeric, p_kind text, fee_pct numeric, by_name text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare site text; body text; j jsonb; fee numeric := 0; label text; disc numeric := 0;
begin
  if amt is null or amt < 1 or amt > 25000 then raise exception 'Enter an amount between $1 and $25,000'; end if;
  if p_kind not in ('deposit','payment','tip') then raise exception 'Cards can be charged for a deposit, the balance or a tip'; end if;
  if coalesce(fee_pct,0) > 0 then disc := crm_cash_disc(r); fee := crm_card_fee(disc, amt, least(fee_pct,10)); end if;
  label := case p_kind when 'deposit' then 'Deposit' when 'tip' then 'Tip' else 'Payment' end;
  site := coalesce(nullif((select value->>'website' from crm_settings where key='company'),''),'https://elitefurnituremoving.com');
  body := 'custom_text[submit][message]='||urlencode(public.crm_pay_auth_line())||'&mode=payment'
    ||'&line_items[0][quantity]=1&line_items[0][price_data][currency]=usd'
    ||'&line_items[0][price_data][unit_amount]='||round((amt + case when disc > 0 then fee else 0 end)*100)::bigint
    ||'&line_items[0][price_data][product_data][name]='||urlencode(label||' - move #'||r.quote_number||case when disc > 0 and fee > 0 then ' (regular price)' else '' end)
    ||case when fee > 0 and disc = 0 then '&line_items[1][quantity]=1&line_items[1][price_data][currency]=usd&line_items[1][price_data][unit_amount]='||round(fee*100)::bigint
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
declare base text; site text; body text; j jsonb; fee numeric := 0; label text; disc numeric := 0;
begin
  if amt is null or amt < 1 or amt > 25000 then raise exception 'Enter an amount between $1 and $25,000'; end if;
  if p_kind not in ('deposit','payment','tip') then raise exception 'Cards can be charged for a deposit, the balance or a tip'; end if;
  if coalesce(fee_pct,0) > 0 then disc := crm_cash_disc(r); fee := crm_card_fee(disc, amt, least(fee_pct,10)); end if;
  label := case p_kind when 'deposit' then 'Deposit' when 'tip' then 'Tip' else 'Payment' end;
  site := coalesce(nullif((select value->>'website' from crm_settings where key='company'),''),'https://elitefurnituremoving.com');
  base := coalesce(nullif((select value->>'portal_base' from crm_settings where key='company'),''),site);
  body := 'custom_text[submit][message]='||urlencode(public.crm_pay_auth_line())||'&mode=payment&ui_mode=embedded&redirect_on_completion=if_required&return_url='||urlencode(base)
    ||'&line_items[0][quantity]=1&line_items[0][price_data][currency]=usd'
    ||'&line_items[0][price_data][unit_amount]='||round((amt + case when disc > 0 then fee else 0 end)*100)::bigint
    ||'&line_items[0][price_data][product_data][name]='||urlencode(label||' - move #'||r.quote_number||case when disc > 0 and fee > 0 then ' (regular price)' else '' end)
    ||case when fee > 0 and disc = 0 then '&line_items[1][quantity]=1&line_items[1][price_data][currency]=usd&line_items[1][price_data][unit_amount]='||round(fee*100)::bigint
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
  cus text; body text; j jsonb; site text; label text; h crm_pay_holds; r text; cap numeric; msg text; cardlbl text; disc numeric := 0;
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
    if coalesce((p->>'fee_pct')::numeric,0) > 0 then disc := crm_cash_disc(o); fee := crm_card_fee(disc, amt, least((p->>'fee_pct')::numeric,10)); end if;
    if rcpt and coalesce(trim(o.email),'')='' then raise exception 'Add the customer''s email to send a receipt'; end if;
    label := case kind when 'deposit' then 'Deposit' when 'tip' then 'Tip' else 'Payment' end;
    cus := crm_pay_customer(o);
  end if;

  if action='checkout' then
    site := coalesce(nullif((select value->>'website' from crm_settings where key='company'),''),'https://elitefurnituremoving.com');
    body := 'custom_text[submit][message]='||urlencode(public.crm_pay_auth_line())||'&mode=payment&customer='||cus
      ||'&line_items[0][quantity]=1&line_items[0][price_data][currency]=usd&line_items[0][price_data][unit_amount]='||round((amt + case when disc > 0 then fee else 0 end)*100)::bigint
      ||'&line_items[0][price_data][product_data][name]='||urlencode(label||' - move #'||o.quote_number||case when disc > 0 and fee > 0 then ' (regular price)' else '' end)
      ||case when fee>0 and disc=0 then '&line_items[1][quantity]=1&line_items[1][price_data][currency]=usd&line_items[1][price_data][unit_amount]='||round(fee*100)::bigint||'&line_items[1][price_data][product_data][name]='||urlencode('Card fee') else '' end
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

CREATE OR REPLACE FUNCTION public.crm_pay_receipt(o crm_opportunities, p_amount numeric, p_fee numeric, p_kind text, p_card text, p_ref text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare co jsonb; nm text; ph text; html text; j jsonb; v_tip numeric := coalesce((select max(s.tip) from crm_pay_sessions s where s.payment_intent = p_ref),0); tot numeric := p_amount+coalesce(p_fee,0)+v_tip; paid numeric; bal numeric; first text; lbl text; ov jsonb; disc numeric := crm_cash_disc(o); rp boolean := crm_cash_disc(o) > 0 and coalesce(p_fee,0) > 0;
begin
  if coalesce(trim(o.email),'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'This customer has no valid email address'; end if;
  select value into co from crm_settings where key='company';
  nm := coalesce(co->>'name','Elite Furniture Moving'); ph := coalesce(co->>'phone','(619) 731-0745');
  first := coalesce(nullif(split_part(trim(coalesce(o.customer_name,'')),' ',1),''),'there');
  paid := coalesce(o.payments_total,0); bal := greatest(0, coalesce(o.actual_total,o.signed_total,o.est_total,0) - paid);
  lbl := case p_kind when 'deposit' then 'Deposit' when 'tip' then 'Tip' else 'Payment' end;
  ov := crm_mail_ovr('pay_receipt', jsonb_build_object('first_name',first,'customer_name',coalesce(o.customer_name,''),'company',nm,'phone',ph,'move_no',coalesce(o.quote_number::text,''),
      'amount','$'||to_char(tot,'FM999,990.00'),'balance','$'||to_char(bal,'FM999,990.00'),'payment_type',lower(lbl)));
  html := '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#222"><div style="background:#15803d;color:#fff;padding:16px 22px;font-size:18px;font-weight:bold">'||nm||'</div>'
   ||'<div style="padding:22px;border:1px solid #e5e5e5;border-top:0"><h2 style="margin:0 0 12px;font-size:19px">Payment receipt · Move #'||o.quote_number||'</h2>'
   ||'<p style="font-size:15px">'||coalesce(ov->>'html',first||', thank you. We received your payment.')||'</p>'
   ||'<table style="width:100%;border-collapse:collapse;font-size:15px">'
   ||'<tr><td style="padding:6px 0;border-bottom:1px solid #eee">Date</td><td style="text-align:right;border-bottom:1px solid #eee">'||to_char(now() at time zone 'America/Los_Angeles','Mon DD, YYYY')||'</td></tr>'
   ||'<tr><td style="padding:6px 0;border-bottom:1px solid #eee">'||lbl||case when rp then ' (regular price)' else '' end||'</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char(p_amount+case when rp then p_fee else 0 end,'FM999,990.00')||'</td></tr>'
   ||case when coalesce(p_fee,0)>0 and not rp then '<tr><td style="padding:6px 0;border-bottom:1px solid #eee">Card fee</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char(p_fee,'FM999,990.00')||'</td></tr>' else '' end
   ||case when v_tip>0 then '<tr><td style="padding:6px 0;border-bottom:1px solid #eee">Tip for the crew</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char(v_tip,'FM999,990.00')||'</td></tr>' else '' end
   ||'<tr><td style="padding:6px 0;border-bottom:1px solid #eee"><b>Total charged</b></td><td style="text-align:right;border-bottom:1px solid #eee"><b>$'||to_char(tot,'FM999,990.00')||'</b></td></tr>'
   ||'<tr><td style="padding:6px 0;border-bottom:1px solid #eee">Paid with</td><td style="text-align:right;border-bottom:1px solid #eee">'||coalesce(p_card,'Card')||'</td></tr>'
   ||case when rp then '<tr><td style="padding:6px 0;border-bottom:1px solid #eee">Taken off your cash price</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char(p_amount,'FM999,990.00')||'</td></tr>' else '' end
   ||'<tr><td style="padding:6px 0">Balance remaining'||case when disc>0 and bal>0 then ' (cash price)' else '' end||'</td><td style="text-align:right">$'||to_char(bal,'FM999,990.00')||'</td></tr>'
   ||case when disc>0 and bal>0 then '<tr><td style="padding:6px 0;color:#555;font-size:13px">Regular price of the balance, when paid by card</td><td style="text-align:right;color:#555;font-size:13px">$'||to_char(bal+crm_card_fee(disc,bal,5),'FM999,990.00')||'</td></tr>' else '' end||'</table>'
   ||'<p style="font-size:12px;color:#777;margin-top:14px">Reference: '||coalesce(p_ref,'')||'</p>'
   ||'<p style="font-size:13px;color:#555;margin-top:18px">'||ph||' · '||nm||' · '||coalesce(co->>'address','')||' · elitefurnituremoving.com</p></div></div>';
  j := crm_mail_call(jsonb_build_object('to',o.email,'bcc',coalesce(co->>'email','info@elitefurnituremoving.com'),'subject',coalesce(ov->>'subject','Payment receipt - move #'||o.quote_number||' - '||nm),'html',html,
       'text',first||', thank you. We received your '||lower(lbl)||' of $'||to_char(tot,'FM999,990.00')||' for move #'||o.quote_number||'. Balance remaining: $'||to_char(bal,'FM999,990.00')||case when disc>0 and bal>0 then ' cash price ($'||to_char(bal+crm_card_fee(disc,bal,5),'FM999,990.00')||' regular price by card)' else '' end||'. '||nm||' '||ph));
  if not coalesce((j->>'ok')::boolean,false) then raise exception '%', coalesce(j->>'error','email failed'); end if;
  insert into crm_activities(opp_id,kind,body,created_by) values (o.id,'email','Payment receipt emailed to '||o.email||' ($'||to_char(tot,'FM999,990.00')||')','Stripe');
  return j;
end $function$;

CREATE OR REPLACE FUNCTION public.crm_payx(action text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
disc numeric := 0;   claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  me public.crm_users;
  o crm_opportunities; d crm_opportunities; r crm_opportunities; pay crm_payments; a crm_payments;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  q text; dg text; ref text; amt numeric; used numeric; lft numeric; counted numeric; tips numeric; dt date; reason text; notes text;
  co jsonb; base text; link text; tot numeric; paid numeric; bal numeric; nm text; ph text; html text; msg text; lines text; inv jsonb; j jsonb; v_to text; v_via text; pay_ok boolean; ids uuid[];
begin
  if claims is null then me.name := 'Admin'; me.role := 'admin';
  else
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list. Ask the owner to add you.'; end if;
  end if;

  ---------------------------------------------------------------- Move Payment
  if action in ('move_find','move') and not crm_role_has(me.role,'MovePayment') then
    raise exception 'Your role can''t move payments. An admin can turn on "Move Payment" in Roles & Permissions.';
  end if;

  if action = 'move_find' then
    q := trim(coalesce(p->>'q','')); dg := regexp_replace(q,'\D','','g');
    if length(q) < 2 then return '[]'::jsonb; end if;
    return coalesce((select jsonb_agg(to_jsonb(x)) from (
      select c.id, c.quote_number, c.customer_name, c.service_date, c.status, coalesce(c.actual_total,c.signed_total,c.est_total,0) total, coalesce(c.payments_total,0) paid
        from crm_opportunities c
       where c.id::text is distinct from p->>'not'
         and (c.quote_number::text = ltrim(split_part(q,'-',1),'#')
           or c.customer_name ilike '%'||replace(replace(replace(q,'\','\\'),'%','\%'),'_','\_')||'%'
           or (length(dg) >= 7 and regexp_replace(coalesce(c.phone,''),'\D','','g') like '%'||dg||'%'))
       order by (c.quote_number::text = ltrim(split_part(q,'-',1),'#')) desc, c.service_date desc nulls last limit 12) x), '[]'::jsonb);
  end if;

  if action = 'move' then
    select * into pay from crm_payments where id = (p->>'id')::uuid for update;
    if not found or pay.voided then raise exception 'Payment not found'; end if;
    if pay.adj_of is not null or pay.amount < 0 then raise exception 'Move the original payment, not the refund or adjustment.'; end if;
    if pay.opp_id = (p->>'to')::uuid then raise exception 'The payment is already on that job.'; end if;
    perform 1 from crm_opportunities where id in (pay.opp_id,(p->>'to')::uuid) order by id for update;
    select * into o from crm_opportunities where id = pay.opp_id;
    select * into d from crm_opportunities where id = (p->>'to')::uuid;
    if not found then raise exception 'Pick the job to move the payment to.'; end if;
    ref := substring(coalesce(pay.note,'') from '((cs_|pi_)[A-Za-z0-9_]+)');
    if ref is not null and (exists (select 1 from crm_payments x where x.opp_id = pay.opp_id and not x.voided and x.amount < 0 and x.note like '%'||ref||'%')
        or exists (select 1 from crm_private.pay_card_cache k where k.pay_id = pay.id and coalesce(k.refunded,0) > 0)) then
      raise exception 'A card payment that was refunded, fully or partly, can''t be moved.';
    end if;
    -- one card charge can hold a payment and a crew tip: both go together, with any adjustment under them
    select array_agg(x.id), coalesce(sum(x.amount) filter (where not t.tip),0), coalesce(sum(x.amount) filter (where t.tip),0) into ids, counted, tips
      from crm_payments x left join crm_payments y on y.id = x.adj_of
      cross join lateral (select crm_private.is_card_tip(x) or coalesce(crm_private.is_card_tip(y),false) tip) t
     where x.opp_id = o.id and not x.voided and (x.id = pay.id or x.adj_of = pay.id
        or (ref is not null and (x.note like '%'||ref||'%' or y.note like '%'||ref||'%')));
    update crm_payments set opp_id = d.id where id = any(ids);
    update crm_opportunities set payments_total = coalesce(payments_total,0) - counted, updated_at = now(),
       extra = case when tips <> 0 then jsonb_set(coalesce(extra,'{}'::jsonb),'{card_tips}',to_jsonb(greatest(0,coalesce((extra->>'card_tips')::numeric,0)-tips))) else extra end
     where id = o.id returning * into r;
    update crm_opportunities set payments_total = coalesce(payments_total,0) + counted, updated_at = now(),
       extra = case when tips <> 0 then jsonb_set(coalesce(extra,'{}'::jsonb),'{card_tips}',to_jsonb(coalesce((extra->>'card_tips')::numeric,0)+tips)) else extra end
     where id = d.id;
    insert into crm_activities(opp_id,kind,body,created_by) values
      (o.id,'payment','Payment moved: $'||to_char(counted+tips,'FM999,999,990.00')||' went to #'||d.quote_number||' '||coalesce(d.customer_name,''), me.name),
      (d.id,'payment','Payment moved here: $'||to_char(counted+tips,'FM999,999,990.00')||' came from #'||o.quote_number||' '||coalesce(o.customer_name,''), me.name);
    return jsonb_build_object('ok',true,'moved',counted+tips,'to',d.quote_number,'bundle',crm_opp_bundle(r));
  end if;

  ---------------------------------------------------------------- Payment Adjustment (chargeback): no money moves
  if action in ('adjust','adjust_undo') and not crm_role_has(me.role,'RefundOrDeletePayment') then
    raise exception 'Your role can''t adjust payments. An admin can turn on "Refund or Delete Payment" in Roles & Permissions.';
  end if;

  if action = 'adjust' then
    select * into pay from crm_payments where id = (p->>'id')::uuid for update;
    if not found or pay.voided then raise exception 'Payment not found'; end if;
    if pay.adj_of is not null or pay.amount <= 0 then raise exception 'Only a payment can be adjusted.'; end if;
    amt := round(nullif(p->>'amount','')::numeric,2); dt := nullif(p->>'date','')::date;
    reason := coalesce(p->>'reason',''); notes := left(trim(coalesce(p->>'notes','')),400);
    if reason not in ('Credit/Debit Chargeback','E-Check Chargeback','Other') then raise exception 'Pick the reason.'; end if;
    if dt is null then raise exception 'Pick the adjustment date.'; end if;
    if dt > today then raise exception 'The adjustment date can''t be in the future.'; end if;
    ref := substring(coalesce(pay.note,'') from '((cs_|pi_)[A-Za-z0-9_]+)');
    select coalesce(-sum(x.amount),0) into used from crm_payments x
     where x.opp_id = pay.opp_id and not x.voided and x.amount < 0
       and (x.adj_of = pay.id or (ref is not null and x.adj_of is null and x.kind = pay.kind and x.note like '%'||ref||'%'));
    lft := pay.amount - used;
    if lft <= 0 then raise exception 'This payment is already fully refunded or adjusted.'; end if;
    if amt is null or amt <= 0 then raise exception 'Enter the amount.'; end if;
    if amt > lft then raise exception 'The adjustment can''t be more than $%.', to_char(lft,'FM999,999,990.00'); end if;
    insert into crm_payments(opp_id,amount,method,kind,paid_at,note,adj_of)
      values (pay.opp_id,-amt,pay.method,'adjustment',dt,reason||case when notes<>'' then ' · '||regexp_replace(notes,'(cs_|pi_|re_|pyr_)','','g') else '' end,pay.id);
    if crm_private.is_card_tip(pay) then
      update crm_opportunities set extra = jsonb_set(coalesce(extra,'{}'::jsonb),'{card_tips}',to_jsonb(greatest(0,coalesce((extra->>'card_tips')::numeric,0)-amt))), updated_at=now() where id=pay.opp_id returning * into r;
    else
      update crm_opportunities set payments_total = coalesce(payments_total,0) - amt, updated_at=now() where id=pay.opp_id returning * into r;
    end if;
    insert into crm_activities(opp_id,kind,body,created_by) values (pay.opp_id,'payment','Payment adjustment recorded: $'||to_char(amt,'FM999,999,990.00')||' ('||reason||'). No funds processed.', me.name);
    return jsonb_build_object('ok',true,'bundle',crm_opp_bundle(r));
  end if;

  if action = 'adjust_undo' then
    update crm_payments set voided = true where id = (p->>'id')::uuid and adj_of is not null and not voided returning * into a;
    if not found then raise exception 'Adjustment not found'; end if;
    select * into pay from crm_payments where id = a.adj_of;
    if crm_private.is_card_tip(pay) then
      update crm_opportunities set extra = jsonb_set(coalesce(extra,'{}'::jsonb),'{card_tips}',to_jsonb(coalesce((extra->>'card_tips')::numeric,0)-a.amount)), updated_at=now() where id=a.opp_id returning * into r;
    else
      update crm_opportunities set payments_total = coalesce(payments_total,0) - a.amount, updated_at=now() where id=a.opp_id returning * into r;
    end if;
    insert into crm_activities(opp_id,kind,body,created_by) values (a.opp_id,'payment','Payment adjustment deleted: $'||to_char(-a.amount,'FM999,999,990.00')||' counts as paid again', me.name);
    return jsonb_build_object('ok',true,'bundle',crm_opp_bundle(r));
  end if;

  ---------------------------------------------------------------- the rest work on one job
  select * into o from crm_opportunities where id = (p->>'opp_id')::uuid;
  if not found then raise exception 'Job not found'; end if;

  if action = 'sig_requested' then
    if coalesce(p->>'doc_id','') = '' then raise exception 'Document not found'; end if;
    update crm_opportunities set updated_at = now(), extra = jsonb_set(coalesce(extra,'{}'::jsonb),'{sig_req}', coalesce(extra->'sig_req','{}'::jsonb)
        || jsonb_build_object(left(p->>'doc_id',80), jsonb_build_object('at',now(),'by',me.name,'via',left(coalesce(p->>'via',''),40),
             'n', coalesce((extra#>>array['sig_req',left(p->>'doc_id',80),'n'])::int,0)+1)))
     where id = o.id returning * into r;
    return crm_opp_bundle(r);
  end if;

  if action in ('invoice_info','invoice_send') then
    select value into co from crm_settings where key='company';
    base := regexp_replace(coalesce(nullif(co->>'portal_base',''),'https://booking.elitefurnituremoving.com/'),'[^/]*$','');
    link := base||'pay.html?t='||o.portal_token;
    -- the same numbers the customer's pay page uses
    tot := coalesce(o.actual_total,o.signed_total,o.est_total,0); paid := coalesce(o.payments_total,0); bal := greatest(0,round(tot-paid,2));
    if action = 'invoice_info' then
      return jsonb_build_object('link',link,'total',tot,'paid',paid,'balance',bal,'cash_disc',crm_cash_disc(o),'email',o.email,'phone',o.phone,'name',o.customer_name,'quote',o.quote_number,
        'last',(select jsonb_build_object('at',i.sent_at,'via',i.via,'to',i.sent_to,'by',i.sent_by) from crm_invoices i where i.opp_id=o.id order by i.sent_at desc limit 1));
    end if;
    inv := coalesce(p->'data','{}'::jsonb); v_via := p->>'via'; v_to := trim(coalesce(p->>'to','')); msg := left(trim(coalesce(p->>'message','')),900);
    if jsonb_typeof(inv->'jobs') is distinct from 'array' or length(inv::text) > 60000 then raise exception 'The invoice could not be read. Open it once and try again.'; end if;
    if msg = '' then raise exception 'Type a message first'; end if;
    -- pay link only when the pay page asks for the same total; then its paid and balance numbers are the ones shown
    disc := crm_cash_disc(o); -- 5% cash discount wording
    pay_ok := abs(coalesce((inv->>'grand')::numeric,0) - tot) < 0.015;
    if not pay_ok then paid := coalesce((inv->>'paid')::numeric,0); bal := greatest(0,coalesce((inv->>'bal')::numeric,0)); end if;
    nm := coalesce(co->>'name','Elite Furniture Moving'); ph := coalesce(co->>'phone','(619) 731-0745');
    if v_via = 'text' then
      if length(regexp_replace(v_to,'\D','','g')) not in (10,11) then raise exception 'Enter a valid phone number'; end if;
      if not pay_ok and position('pay.html' in msg) > 0 then raise exception 'Finalize the job first. The pay page shows a different total than this invoice.'; end if;
      r := o; r.phone := v_to;
      perform crm_sms_send(r, msg, me.name);
    elsif v_via = 'email' then
      if v_to !~ '^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$' then raise exception 'Enter a valid email address'; end if;
      select string_agg('<tr><td style="padding:7px 0;border-bottom:1px solid #eee">'||crm_private.html_esc(left(l->>'name',120))||case when coalesce(l->>'rate','')<>'' then '<br><span style="color:#777;font-size:13px">'||crm_private.html_esc(left(l->>'rate',160))||'</span>' else '' end
          ||'</td><td style="text-align:right;border-bottom:1px solid #eee;vertical-align:top">$'||to_char(coalesce((l->>'total')::numeric,0),'FM999,999,990.00')||'</td></tr>','' order by jn, ln) into lines
        from jsonb_array_elements(inv->'jobs') with ordinality jx(jb,jn), jsonb_array_elements(coalesce(jb->'lines','[]'::jsonb)) with ordinality lx(l,ln);
      html := '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#222"><div style="background:#15803d;color:#fff;padding:16px 22px;font-size:18px;font-weight:bold">'||nm||'</div>'
        ||'<div style="padding:22px;border:1px solid #e5e5e5;border-top:0"><h2 style="margin:0 0 12px;font-size:19px">Invoice #'||o.quote_number||'</h2>'
        ||'<p style="font-size:15px;line-height:1.5;white-space:pre-wrap">'||crm_private.html_esc(msg)||'</p>'
        ||'<table style="width:100%;border-collapse:collapse;font-size:15px">'||coalesce(lines,'')
        ||coalesce((select string_agg('<tr><td style="padding:7px 0;border-bottom:1px solid #eee">'||crm_private.html_esc(left(x->>'name',80))||'</td><td style="text-align:right;border-bottom:1px solid #eee">-$'||to_char((x->>'amount')::numeric,'FM999,999,990.00')||'</td></tr>','') from jsonb_array_elements(coalesce(inv->'discs','[]'::jsonb)) x),'')
        ||case when coalesce((inv->>'tax')::numeric,0)>0 then '<tr><td style="padding:7px 0;border-bottom:1px solid #eee">Sales tax</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char((inv->>'tax')::numeric,'FM999,999,990.00')||'</td></tr>' else '' end
        ||case when coalesce((inv->>'fees')::numeric,0)>0 then '<tr><td style="padding:7px 0;border-bottom:1px solid #eee">'||case when disc>0 then 'Card payments at the regular price' else 'Card fees' end||'</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char((inv->>'fees')::numeric,'FM999,999,990.00')||'</td></tr>' else '' end
        ||'<tr><td style="padding:9px 0"><b>Grand total'||case when disc>0 and coalesce((inv->>'fees')::numeric,0)=0 then ' (cash price)' else '' end||'</b></td><td style="text-align:right"><b>$'||to_char(coalesce((inv->>'grand')::numeric,0),'FM999,999,990.00')||'</b></td></tr>'
        ||case when paid<>0 then '<tr><td style="padding:4px 0">Payments</td><td style="text-align:right">-$'||to_char(paid,'FM999,999,990.00')||'</td></tr>' else '' end
        ||'<tr><td style="padding:9px 0;font-size:17px"><b>Balance due'||case when disc>0 and bal>0 then ' (cash price)' else '' end||'</b></td><td style="text-align:right;font-size:17px"><b>$'||to_char(bal,'FM999,999,990.00')||'</b></td></tr>'
        ||case when disc>0 and bal>0 then '<tr><td style="padding:4px 0;color:#555;font-size:14px">Regular price of this balance, when paid by card. Pay by cash, Zelle or check and the '||trim_scale(disc)||'% cash discount is yours.</td><td style="text-align:right;color:#555;font-size:14px;vertical-align:top">$'||to_char(bal+crm_card_fee(disc,bal,5),'FM999,999,990.00')||'</td></tr>' else '' end||'</table>'
        ||case when pay_ok then '<p style="margin:22px 0"><a href="'||link||'" style="background:#15803d;color:#fff;text-decoration:none;padding:13px 22px;border-radius:6px;font-weight:bold;font-size:15px">'||coalesce(crm_mail_ovr('job_invoice')->>'button_html',case when bal>=1 then 'View and pay invoice' else 'View invoice' end)||'</a></p>'
            ||'<p style="font-size:13px;color:#555">If the button does not open, copy this link: '||link||'</p>' else '' end
        ||'<p style="font-size:13px;color:#555;margin-top:18px">'||ph||' · '||nm||' · '||coalesce(co->>'address','')||' · elitefurnituremoving.com</p></div></div>';
      j := crm_mail_call(jsonb_build_object('to',v_to,'bcc',coalesce(co->>'email','info@elitefurnituremoving.com'),'subject',coalesce(crm_mail_ovr('job_invoice',jsonb_build_object('move_no',coalesce(o.quote_number::text,''),'company',nm,'customer_name',coalesce(o.customer_name,''),'first_name',coalesce(nullif(split_part(trim(coalesce(o.customer_name,'')),' ',1),''),'there'),'balance','$'||to_char(bal,'FM999,999,990.00')))->>'subject','Invoice #'||o.quote_number||' - '||nm),'html',html,
            'text',msg||E'\n\nGrand total: $'||to_char(coalesce((inv->>'grand')::numeric,0),'FM999,999,990.00')||E'\nBalance due: $'||to_char(bal,'FM999,999,990.00')||case when disc>0 and bal>0 then ' cash price ($'||to_char(bal+crm_card_fee(disc,bal,5),'FM999,999,990.00')||' regular price by card)' else '' end||case when pay_ok then E'\n'||link else '' end||E'\n\n'||nm||' '||ph));
      if not coalesce((j->>'ok')::boolean,false) then raise exception 'Email was not sent: %', coalesce(j->>'error','unknown error'); end if;
    else raise exception 'Pick text or email';
    end if;
    insert into crm_invoices(opp_id,total,data,via,sent_to,sent_by) values (o.id,coalesce((inv->>'grand')::numeric,0),inv,v_via,v_to,me.name);
    insert into crm_job_acct(opp_id,invoiced_at) values (o.id,now()) on conflict (opp_id) do update set invoiced_at = now();
    insert into crm_activities(opp_id,kind,body,created_by) values (o.id,case when v_via='email' then 'email' else 'note' end,'Invoice sent by '||v_via||' to '||v_to||' ($'||to_char(coalesce((inv->>'grand')::numeric,0),'FM999,999,990.00')||')', me.name);
    return jsonb_build_object('ok',true,'invoiced_at',now(),'to',v_to);
  end if;

  raise exception 'Unknown action %', action;
end $function$;

CREATE OR REPLACE FUNCTION public.crm_mail_estimate(r crm_opportunities, by_name text, kind text DEFAULT 'estimate'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare hr text; hrate text; hmen text; hfuel numeric; co jsonb; au jsonb; link text; subj text; head text; lead text; btn text; html text; first text; j jsonb; total text; nm text; ph text; rows text; logline text; ov jsonb; disc numeric := crm_cash_disc(r); cur text; reg text;
begin
  if coalesce(trim(r.email),'') = '' or r.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return jsonb_build_object('ok',false,'error','This lead has no valid email address');
  end if;
  select value into co from crm_settings where key='company';
  select value into au from crm_settings where key='auto_msgs';
  -- automatic customer emails wait while Smart Moving is still the system talking to customers (Daniel's switch)
  if by_name = 'System' and coalesce((select value #>> '{}' from crm_settings where key='sm_in_use'),'true') <> 'false' then
    return jsonb_build_object('ok',false,'error','held: Smart Moving is still in use');
  end if;
  if kind in ('new_lead','signed','confirmed') and by_name = 'System' and not coalesce((au->>kind)::boolean,false) then
    return jsonb_build_object('ok',false,'error','switched off');
  end if;
  nm := coalesce(co->>'name','Elite Furniture Moving'); ph := coalesce(co->>'phone','(619) 731-0745');
  link := coalesce(co->>'portal_base','') || '?e=' || r.portal_token;
  first := coalesce(nullif(split_part(trim(coalesce(r.customer_name,'')),' ',1),''),'there');
  total := '$'||to_char(coalesce(r.signed_total, r.est_total, 0),'FM999,990.00'); cur := total;
  -- both prices: the cash price and the regular price a card pays
  if disc > 0 then
    reg := '$'||to_char(coalesce(r.signed_total, r.est_total, 0)+crm_card_fee(disc,coalesce(r.signed_total, r.est_total, 0),5),'FM999,990.00');
    total := total||' cash price ('||reg||' regular price)';
  end if;
  -- Dec 22, 2026 (Daniel): hourly local estimates show the hourly rate, never a total
  if kind = 'estimate' and r.estimate->>'method' = 'hourly' and coalesce(r.move_type,'') !~* '(inter|intra|long)' then
    select substring(l->>'detail' from '\$([0-9,.]+)\s*/\s*hr'), substring(l->>'detail' from '([0-9]+)\s*crew')
      into hrate, hmen from jsonb_array_elements(coalesce(r.estimate->'calc'->'lines','[]'::jsonb)) l
      where l->>'cat' = 'MovingLabor' or l->>'label' ~* '(labor|hourly)' limit 1;
    select coalesce(sum((l->>'amount')::numeric),0) into hfuel from jsonb_array_elements(coalesce(r.estimate->'calc'->'lines','[]'::jsonb)) l
      where l->>'cat' = 'FuelSurcharge' or l->>'label' ~* 'fuel';
    hrate := coalesce(hrate, r.estimate->>'hourly_rate');
    if hrate is not null then
      hr := '$'||hrate||'/hr for '||coalesce(hmen, r.estimate->'calc'->>'men','2')||' movers, 3-hour minimum, plus a one-time fuel fee of $'||to_char(hfuel,'FM999,990.00');
      cur := hr;
      if disc > 0 then
        reg := '$'||to_char(replace(hrate,',','')::numeric+crm_card_fee(disc,replace(hrate,',','')::numeric,5),'FM999,990.00')||'/hr';
        hr := hr||' (cash prices, regular rate '||reg||')';
      end if;
    end if;
  end if;
  if kind = 'new_lead' then
    subj := 'Your Moving Quote Request'; head := 'Your Moving Quote Request'; btn := null;
    lead := 'Thank you for thinking of us for your upcoming move. A relocation specialist will contact you ASAP to provide a complimentary quote based on the information you''ve submitted below. Feel free to call us at '||ph||' with any questions. Let''s get moving!';
    logline := 'Automatic email "Your Moving Quote Request" sent to ';
  elsif kind = 'signed' then
    subj := 'Download Your Moving Estimate'; head := 'Download Your Moving Estimate'; btn := 'View or download your estimate';
    lead := 'Thanks for choosing '||nm||'! You can click the button below to view and download a finalized copy of your signed moving estimate. To lock in your date, place your deposit on the same page with "Reserve your spot". If you have any questions or concerns please contact us at '||ph||' or send an email to '||coalesce(co->>'email','info@elitefurnituremoving.com')||'.';
    logline := 'Automatic email "Download Your Moving Estimate" sent to ';
  elsif kind = 'confirmed' then
    subj := 'Your upcoming move has been booked'; head := 'Your Move Is Booked'; btn := 'View your signed agreement';
    lead := 'We received your deposit and your move has been booked for the date listed below. A copy of your signed agreement is at the button below; you can save it as a PDF with the Download PDF button. If you need to reschedule or have any other questions please contact us at '||ph||' or send an email to '||coalesce(co->>'email','info@elitefurnituremoving.com')||'.';
    logline := 'Automatic email "Your upcoming move has been booked" sent to ';
  else
    subj := 'Your Moving Estimate'; head := 'Your Moving Estimate'; btn := 'View and sign your estimate';
    lead := 'Thank you for considering '||nm||'. Your '||case when hr is not null then 'hourly estimate is ready: '||hr else 'estimate is ready: '||total end||'. You can review the price, inventory and terms, sign online and reserve your spot at the button below. If you have any questions please contact us at '||ph||'.';
    logline := 'Estimate emailed to ';
  end if;
  ov := crm_mail_ovr('est_'||kind, jsonb_build_object('first_name',first,'customer_name',coalesce(r.customer_name,''),'company',nm,'phone',ph,
      'email',coalesce(co->>'email','info@elitefurnituremoving.com'),'move_no',coalesce(r.quote_number::text,''),
      'move_date',coalesce(to_char(r.service_date,'FMMM/FMDD/YYYY'),'to be scheduled'),'total',coalesce(hr,total)));
  subj := coalesce(ov->>'subject',subj); head := coalesce(ov->>'heading_html',head); lead := coalesce(ov->>'html',lead);
  if btn is not null then btn := coalesce(ov->>'button_html',btn); end if;
  rows := '';
  if kind <> 'estimate' or true then
    rows := '<table style="border-collapse:collapse;width:100%;margin:14px 0;font-size:14px">'
      ||'<tr><td style="padding:7px 10px;border:1px solid #e5e5e5;color:#555;width:38%">Customer</td><td style="padding:7px 10px;border:1px solid #e5e5e5">'||coalesce(r.customer_name,'')||'</td></tr>'
      ||'<tr><td style="padding:7px 10px;border:1px solid #e5e5e5;color:#555">Move Date</td><td style="padding:7px 10px;border:1px solid #e5e5e5">'||coalesce(to_char(r.service_date,'FMMM/FMDD/YYYY'),'--')||'</td></tr>'
      ||'<tr><td style="padding:7px 10px;border:1px solid #e5e5e5;color:#555">Origin</td><td style="padding:7px 10px;border:1px solid #e5e5e5">'||coalesce(nullif(crm_addr_line(r.origin_address,r.origin_city,r.origin_zip),''),'--')||'</td></tr>'
      ||'<tr><td style="padding:7px 10px;border:1px solid #e5e5e5;color:#555">Destination</td><td style="padding:7px 10px;border:1px solid #e5e5e5">'||coalesce(nullif(crm_addr_line(r.dest_address,r.dest_city,r.dest_zip),''),'--')||'</td></tr></table>';
  end if;
  rows := '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0;border:1px solid #e3e8e5;border-radius:10px;border-collapse:separate;overflow:hidden;font-size:14px">'
      ||'<tr><td style="padding:11px 16px;background:#f5f8f6;color:#5b6660;width:34%;border-bottom:1px solid #e3e8e5">Customer</td><td style="padding:11px 16px;border-bottom:1px solid #e3e8e5;color:#16201a"><b>'||coalesce(r.customer_name,'')||'</b></td></tr>'
      ||'<tr><td style="padding:11px 16px;background:#f5f8f6;color:#5b6660;border-bottom:1px solid #e3e8e5">Move date</td><td style="padding:11px 16px;border-bottom:1px solid #e3e8e5;color:#16201a">'||coalesce(to_char(r.service_date,'FMDay, FMMonth FMDD, YYYY'),'To be scheduled')||'</td></tr>'
      ||'<tr><td style="padding:11px 16px;background:#f5f8f6;color:#5b6660;border-bottom:1px solid #e3e8e5">Moving from</td><td style="padding:11px 16px;border-bottom:1px solid #e3e8e5;color:#16201a">'||coalesce(nullif(crm_addr_line(r.origin_address,r.origin_city,r.origin_zip),''),'--')||'</td></tr>'
      ||'<tr><td style="padding:11px 16px;background:#f5f8f6;color:#5b6660'||case when kind='new_lead' then '' else ';border-bottom:1px solid #e3e8e5' end||'">Moving to</td><td style="padding:11px 16px;color:#16201a'||case when kind='new_lead' then '' else ';border-bottom:1px solid #e3e8e5' end||'">'||coalesce(nullif(crm_addr_line(r.dest_address,r.dest_city,r.dest_zip),''),'--')||'</td></tr>'
      ||case when kind='new_lead' then '' else '<tr><td style="padding:11px 16px;background:#f5f8f6;color:#5b6660">'||case when hr is not null then 'Hourly rate' when kind='estimate' then 'Estimate total' else 'Total' end||'</td><td style="padding:11px 16px;color:#16201a;font-size:16px"><b>'||cur||case when reg is not null then ' cash price' else '' end||'</b>'||case when reg is not null then '<div style="font-size:13px;color:#5b6660;margin-top:4px">Regular price when you pay by card: '||reg||'. Cash, Zelle and check get the '||trim_scale(disc)||'% cash discount.</div>' else '' end||'</td></tr>' end
      ||'</table>';
  html := '<div style="margin:0;padding:0;background:#eef2ef">'
    ||'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2ef"><tr><td align="center" style="padding:28px 12px">'
    ||'<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;background:#ffffff;border-radius:14px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#16201a">'
    ||'<tr><td align="center" style="padding:26px 24px 18px;background:#ffffff"><img src="'||coalesce(co->>'portal_base','')||'logo.png" alt="'||nm||'" height="84" style="height:84px;border:0;display:block;margin:0 auto"></td></tr>'
    ||'<tr><td style="height:4px;line-height:4px;font-size:0;background:#15803d">&nbsp;</td></tr>'
    ||'<tr><td style="padding:30px 34px 8px">'
    ||'<h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;color:#14532d">'||head||'</h1>'
    ||'<p style="margin:0 0 12px;font-size:16px;line-height:1.6">Hi '||first||',</p>'
    ||'<p style="margin:0;font-size:15px;line-height:1.7;color:#2b3530">'||lead||'</p>'
    ||rows
    ||case when btn is not null then
        '<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:6px auto 22px"><tr><td align="center" bgcolor="#15803d" style="border-radius:8px"><a href="'||link||'" style="display:inline-block;padding:15px 34px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:8px">'||btn||'</a></td></tr></table>'
        ||'<p style="margin:0 0 6px;font-size:12px;line-height:1.6;color:#7b8580;text-align:center">Button not working? Open this link:</p>'
        ||'<p style="margin:0 0 8px;font-size:12px;line-height:1.6;text-align:center;word-break:break-all"><a href="'||link||'" style="color:#15803d">'||link||'</a></p>'
      else '' end
    ||'</td></tr>'
    ||'<tr><td style="padding:14px 34px 26px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:1px solid #e3e8e5;padding-top:18px;font-size:14px;line-height:1.7;color:#2b3530">Questions? Call or text us at <a href="tel:'||regexp_replace(ph,'[^0-9+]','','g')||'" style="color:#15803d;font-weight:bold;text-decoration:none">'||ph||'</a> or reply to this email.<br>Thank you,<br><b>'||nm||'</b></td></tr></table></td></tr>'
    ||'<tr><td align="center" style="padding:18px 24px;background:#14532d;color:#d7e8dc;font-size:12px;line-height:1.7">'||nm||'<br>'||coalesce(co->>'address','')||'<br><a href="https://elitefurnituremoving.com" style="color:#ffffff">elitefurnituremoving.com</a> &nbsp;|&nbsp; '||ph||'<br>USDOT '||coalesce(co->>'usdot','3092364')||' &nbsp;|&nbsp; '||coalesce(co->>'license','CAL T-0192378')||'</td></tr>'
    ||'</table></td></tr></table></div>';
  j := public.crm_mail_call(jsonb_build_object('to',r.email,'bcc',coalesce(co->>'email','info@elitefurnituremoving.com'),'subject',subj,'html',html,
        'text', 'Hi '||first||E',\n\n'||coalesce(ov->>'text',lead)||case when btn is not null then E'\n\n'||link else '' end||E'\n\n'||nm||' '||ph));
  if coalesce((j->>'ok')::boolean,false) then
    insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'email', logline||r.email, coalesce(by_name,'System'));
    if kind = 'estimate' then update crm_opportunities set sent_at = now(), updated_at=now() where id=r.id; end if;
  end if;
  return j;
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
      select jsonb_agg(crm_crew_job(o,a.name)||jsonb_build_object('cash_disc',crm_cash_disc(o)) order by o.service_date, o.quote_number) from crm_opportunities o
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
    return crm_crew_job(r,a.name)||jsonb_build_object('cash_disc',crm_cash_disc(r));
  end if;
  if action='log' and k in ('inventory_done','on_the_way','arrive','load_start','load_finish','drive_start','unload_start','unload_finish','yard_arrive') and exists (select 1 from crm_crew_log l where l.opp_id=r.id and l.kind=k and not l.voided) then
    return crm_crew_job(r,a.name)||jsonb_build_object('cash_disc',crm_cash_disc(r));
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
    return crm_crew_job(r,a.name)||jsonb_build_object('cash_disc',crm_cash_disc(r));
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
    return crm_crew_job(r,a.name)||jsonb_build_object('cash_disc',crm_cash_disc(r));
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
    return crm_crew_job(r,a.name)||jsonb_build_object('cash_disc',crm_cash_disc(r));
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
    return crm_crew_job(r,a.name)||jsonb_build_object('cash_disc',crm_cash_disc(r));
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
    return crm_crew_job(r,a.name)||jsonb_build_object('cash_disc',crm_cash_disc(r));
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
    /* card payment: a Stripe payment page for the amount plus the 5% card fee, texted to the customer; the mover can also open it on his own phone */
    amt := round((p->>'amount')::numeric,2);
    if amt is null or amt < 1 or amt > 25000 then raise exception 'Enter the amount to charge'; end if;
    if (select count(*) from crm_crew_log where opp_id=r.id and kind='card_link' and not voided and at > now()-interval '1 hour') >= 5 then raise exception 'Too many card links for this job. Call the office.'; end if;
    msg := current_setting('request.jwt.claims', true);
    perform set_config('request.jwt.claims','',true);
    pay := crm_pay('checkout', jsonb_build_object('opp_id',r.id,'amount',amt,'kind','payment','fee_pct',5,'tip_option',true,'by','Crew app: '||a.name));
    perform set_config('request.jwt.claims',coalesce(msg,''),true);
    if coalesce(pay->>'url','')='' then raise exception 'The card page could not be made. Call the office.'; end if;
    begin
      perform crm_sms_send(r, 'Elite Furniture Moving: pay your move #'||r.quote_number||' by card here ('||case when crm_cash_disc(r)>0 then '$'||to_char(amt+crm_card_fee(crm_cash_disc(r),amt,5),'FM999,990.00')||' regular price' else '$'||to_char(amt,'FM999,990.00')||' plus the 5% card fee' end||'): '||(pay->>'url'), a.name);
      lbl := 'texted';
    exception when others then lbl := 'not texted'; end;
    insert into crm_crew_log(opp_id,name,kind,data) values (r.id,a.name,'card_link',jsonb_build_object('amount',amt,'fee',crm_card_fee(crm_cash_disc(r),amt,5),'url',pay->>'url','texted',lbl='texted'));
    insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'note','Crew app: '||a.name||' made a card payment link for $'||to_char(amt,'FM999,990.00')||' + 5% fee ('||lbl||' to the customer)', a.name);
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
  return crm_crew_job(r,a.name)||jsonb_build_object('cash_disc',crm_cash_disc(r));
end $function$;

CREATE OR REPLACE FUNCTION public.crm_storage_card_link(p_id uuid, p_inv uuid, by_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare cd boolean := false; fee numeric := 0; pct numeric := coalesce((select (value->>'card_fee_pct')::numeric from crm_settings where key='storage'),0); a crm_storage_accounts; i crm_storage_invoices; cus text; site text; body text; j jsonb;
begin
  select * into a from crm_storage_accounts where id = p_id; if not found then raise exception 'Storage account not found'; end if;
  cus := crm_storage_stripe_customer(a.id);
  site := coalesce(nullif((select value->>'website' from crm_settings where key='company'),''),'https://elitefurnituremoving.com');
  if p_inv is null then
    body := 'mode=setup&customer='||cus||'&currency=usd&payment_method_types[0]=card'
      ||'&metadata[storage_account_id]='||a.id||'&setup_intent_data[metadata][storage_account_id]='||a.id
      ||'&setup_intent_data[description]='||urlencode('Card on file for storage account '||a.acct_no)
      ||'&success_url='||urlencode(coalesce(nullif(current_setting('crm.st_return',true),''),site||'?card=saved'))||'&cancel_url='||urlencode(coalesce(nullif(current_setting('crm.st_return',true),''),site));
  else
    select * into i from crm_storage_invoices where id = p_inv and account_id = a.id;
    if not found or i.balance <= 0 then raise exception 'This invoice has nothing left to pay.'; end if;
    fee := crm_card_fee(case when crm_cash_disc(null)>0 then pct else 0 end, i.balance, pct); cd := crm_cash_disc(null)>0 and fee>0;
    body := 'mode=payment&customer='||cus||'&payment_method_types[0]=card'
      ||'&line_items[0][quantity]=1&line_items[0][price_data][currency]=usd'
      ||'&line_items[0][price_data][unit_amount]='||round((i.balance+case when cd then fee else 0 end)*100)::bigint
      ||'&line_items[0][price_data][product_data][name]='||urlencode('Storage invoice '||i.inv_no||case when cd then ' (regular price)' else '' end)
      ||case when fee > 0 and not cd then '&line_items[1][quantity]=1&line_items[1][price_data][currency]=usd&line_items[1][price_data][unit_amount]='||round(fee*100)::bigint
           ||'&line_items[1][price_data][product_data][name]='||urlencode('Credit card fee ('||pct||'%)') else '' end
      ||'&payment_intent_data[setup_future_usage]=off_session'
      ||'&payment_intent_data[description]='||urlencode('Storage invoice '||i.inv_no||' ('||a.acct_no||')')
      ||'&payment_intent_data[metadata][storage_account_id]='||a.id||'&payment_intent_data[metadata][invoice]='||i.inv_no
      ||'&metadata[storage_account_id]='||a.id
      ||'&success_url='||urlencode(coalesce(nullif(current_setting('crm.st_return',true),''),site||'?paid=1'))||'&cancel_url='||urlencode(coalesce(nullif(current_setting('crm.st_return',true),''),site));
  end if;
  j := crm_stripe_call('POST','checkout/sessions',body);
  insert into crm_storage_stripe(id,account_id,invoice_id,kind,amount,fee,url,livemode,created_by)
    values (j->>'id', a.id, p_inv, case when p_inv is null then 'setup' else 'pay' end, i.balance, fee, j->>'url', (j->>'livemode')::boolean, by_name);
  update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',by_name,'text',
     case when p_inv is null then 'Secure card form opened (Stripe).' else 'Card payment link for '||i.inv_no||' created (Stripe).' end)) where id = a.id;
  return jsonb_build_object('id',j->>'id','url',j->>'url','livemode',(j->>'livemode')::boolean);
end $function$;

CREATE OR REPLACE FUNCTION public.crm_storage_charge(p_acct uuid, p_inv uuid, by_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare a crm_storage_accounts; amt numeric; fee numeric; pct numeric := coalesce((select (value->>'card_fee_pct')::numeric from crm_settings where key='storage'),0); j jsonb; descr text; err text;
begin
  select * into a from crm_storage_accounts where id = p_acct;
  if a.stripe_pm is null or a.stripe_customer is null then raise exception 'No card is saved through Stripe for this account yet. Use "Add card" first.'; end if;
  if p_inv is not null then select balance, 'Storage invoice '||inv_no into amt, descr from crm_storage_invoices where id = p_inv and account_id = a.id and status='Unpaid';
  else select coalesce(sum(balance),0), 'Storage account '||a.acct_no||' balance' into amt, descr from crm_storage_invoices where account_id = a.id and status='Unpaid'; end if;
  if coalesce(amt,0) < 0.5 then raise exception 'Nothing to charge.'; end if;
  fee := crm_card_fee(case when crm_cash_disc(null)>0 then pct else 0 end, amt, pct);
  begin
    j := crm_stripe_call('POST','payment_intents','amount='||round((amt+fee)*100)::bigint||'&currency=usd&customer='||a.stripe_customer||'&payment_method='||a.stripe_pm
          ||'&off_session=true&confirm=true&description='||urlencode(descr||case when fee>0 and crm_cash_disc(null)>0 then ' (regular price)' when fee>0 then ' + '||pct||'% card fee' else '' end)||'&metadata[storage_account_id]='||a.id);
  exception when others then
    err := sqlerrm;
    insert into crm_storage_payments(account_id,invoice_id,kind,description,status,amount,unapplied,created_by)
      values (a.id,p_inv,'Payment','Credit Card - '||coalesce(a.card_on_file,'card')||' · '||err,'Failed',amt,0,by_name);
    update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',by_name,'text','Card charge of $'||amt||' failed: '||err)) where id = a.id;
    return jsonb_build_object('ok',false,'error',err);
  end;
  if j->>'status' <> 'succeeded' then
    insert into crm_storage_payments(account_id,invoice_id,kind,description,status,amount,unapplied,created_by)
      values (a.id,p_inv,'Payment','Credit Card - '||coalesce(a.card_on_file,'card')||' · '||(j->>'id')||' ('||(j->>'status')||')','Failed',amt,0,by_name);
    return jsonb_build_object('ok',false,'error','Stripe says: '||(j->>'status'));
  end if;
  insert into crm_storage_payments(account_id,invoice_id,kind,description,status,amount,unapplied,created_by)
    values (a.id,p_inv,'Payment','Credit Card - '||coalesce(a.card_on_file,'card')||' · '||(j->>'id'),'Successful',amt,crm_storage_apply(a.id,amt,p_inv),by_name);
  update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',by_name,'text','Card charged $'||to_char(amt+fee,'FM999,990.00')||case when fee>0 then ' ($'||to_char(amt,'FM999,990.00')||' + $'||to_char(fee,'FM999,990.00')||' card fee)' else '' end||' ('||(j->>'id')||')')) where id = a.id;
  return jsonb_build_object('ok',true,'amount',amt+fee,'fee',fee,'id',j->>'id','livemode',(j->>'livemode')::boolean);
end $function$;

CREATE OR REPLACE FUNCTION public.crm_storage_pay_mail()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a crm_storage_accounts; co jsonb; st jsonb; i crm_storage_invoices; html text; body text; url text; t jsonb; vars jsonb;
begin
  begin
    if new.kind <> 'Payment' then return new; end if;
    select value into st from crm_settings where key='storage';
    select * into a from crm_storage_accounts where id = new.account_id;
    if coalesce(a.email,'') = '' then return new; end if;
    select value into co from crm_settings where key='company';
    select * into i from crm_storage_invoices where id = new.invoice_id;
    url := crm_storage_portal_url(a.id);
    vars := jsonb_build_object('first_name',split_part(coalesce(a.customer_name,''),' ',1),'account_no',a.acct_no,'invoice_no',coalesce(i.inv_no,''),
        'amount','$'||to_char(new.amount+coalesce(new.fee,0),'FM999,999,990.00'),'due_date',coalesce(to_char(i.due,'FMMM/FMDD/YYYY'),''),
        'company',coalesce(co->>'name','Elite Furniture Moving'),'phone',coalesce(co->>'phone','(619) 731-0745'));
    if new.status = 'Successful' and new.description ~ 'pi_[A-Za-z0-9]+' and coalesce((st->>'send_receipts')::boolean,true) then
      t := crm_storage_tpl('receipt', vars);
      body := '<p>'||(t->>'html')||'</p><table style="width:100%;border-collapse:collapse;font-size:14px">'
        ||'<tr><td style="padding:6px 8px;border-bottom:1px solid #eee">Storage'||coalesce(' – invoice '||i.inv_no,'')||'</td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">$'||to_char(new.amount,'FM999,999,990.00')||'</td></tr>'
        ||case when coalesce(new.fee,0)>0 then '<tr><td style="padding:6px 8px;border-bottom:1px solid #eee">'||case when crm_cash_disc(null)>0 then 'Regular price (paid by card)' else 'Credit card fee' end||'</td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">$'||to_char(new.fee,'FM999,999,990.00')||'</td></tr>' else '' end
        ||'<tr><td style="padding:8px;font-weight:bold">Paid '||to_char((now() at time zone 'America/Los_Angeles')::date,'FMMM/FMDD/YYYY')||'</td><td style="padding:8px;text-align:right;font-weight:bold">$'||to_char(new.amount+coalesce(new.fee,0),'FM999,999,990.00')||'</td></tr></table>'
        ||'<p style="margin-top:16px">See your invoices and items any time: <a href="'||url||'">your storage page</a>.</p>';
    elsif new.status = 'Failed' and new.created_by = 'Auto-collection' and coalesce((st->>'send_declined')::boolean,true) then
      t := crm_storage_tpl('declined', vars || jsonb_build_object('amount','$'||to_char(new.amount,'FM999,999,990.00')));
      body := '<p>'||(t->>'html')||'</p><p style="font-size:16px"><b>Amount due: $'||to_char(new.amount,'FM999,999,990.00')||'</b></p>'
        ||'<p><a href="'||url||'" style="background:#15803d;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Pay or update your card</a></p>'
        ||'<p>Or call us at '||coalesce(co->>'phone','(619) 731-0745')||'.</p>';
    else return new; end if;
    html := '<div style="font-family:Arial,sans-serif;background:#f4f4f4;padding:20px"><div style="max-width:600px;margin:auto;background:#fff;padding:24px;border:1px solid #e5e5e5">'
      ||'<h2 style="margin:0 0 6px;color:#15803d">'||coalesce(co->>'name','Elite Furniture Moving')||'</h2>'||body
      ||'<p style="font-size:12px;color:#777">'||coalesce(co->>'name','')||' · '||coalesce(co->>'address','')||' · '||coalesce(co->>'phone','')||'</p></div></div>';
    perform crm_mail_call(jsonb_build_object('to',a.email,'bcc',coalesce(co->>'email','info@elitefurnituremoving.com'),'subject',t->>'subject','html',html,'text',t->>'text'));
    update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by','System','text',case when new.status='Failed' then 'Card declined notice' else 'Payment receipt' end||' emailed to '||a.email)) where id = a.id;
  exception when others then null; end;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.crm_storage_portal_core(token uuid, action text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
#variable_conflict use_column
declare
  a crm_storage_accounts; co jsonb; today date := (now() at time zone 'America/Los_Angeles')::date;
  v_inv uuid := nullif(p->>'invoice_id','')::uuid; ids uuid[]; ret text := nullif(p->>'return',''); n int; names text;
begin
  select * into a from crm_storage_accounts where portal_token = token;
  if not found then raise exception 'This link is not valid. Please call us at (619) 731-0745.'; end if;
  select value into co from crm_settings where key='company';

  if action = 'get' then
    return jsonb_build_object(
      'account', jsonb_build_object('acct_no',a.acct_no,'customer_name',a.customer_name,'status',a.status,'date_in',a.date_in,'monthly_total',a.monthly_total,
         'next_invoice',case when a.status='Active' then a.next_invoice end,'card_on_file',case when a.stripe_pm is not null then a.card_on_file end,
         'auto_collect',a.auto_collect,'storage_type',a.storage_type,'warehouse',a.warehouse),
      'items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'item_no',i.item_no,'name',i.name,'room',i.room,'qty',i.qty,'condition',i.condition,
                 'condition_notes',i.condition_notes,'status',i.status,'released_at',i.released_at,'photos',jsonb_array_length(i.photos)) order by i.item_no),'[]')
                 from crm_storage_items i where i.account_id = a.id),
      'invoices',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'inv_no',i.inv_no,'invoiced',i.invoiced,'due',i.due,'status',i.status,'amount',i.amount,
                 'balance',i.balance,'lines',i.lines,'period_from',i.period_from,'period_to',i.period_to,'paid_on',i.paid_on) order by i.invoiced desc, i.inv_no desc),'[]')
                 from crm_storage_invoices i where i.account_id = a.id and i.status <> 'Void'),
      'releases',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'created_at',r.created_at,'wanted_date',r.wanted_date,'delivery',r.delivery,'status',r.status,
                 'scheduled_date',r.scheduled_date,'all_items',r.all_items,'count',jsonb_array_length(r.item_ids)) order by r.created_at desc),'[]')
                 from crm_storage_releases r where r.account_id = a.id),
      'balance',(select coalesce(sum(balance),0) from crm_storage_invoices i where i.account_id = a.id and i.status='Unpaid'),
      'cash_disc',crm_cash_disc(null)>0,'fee_pct',coalesce((select (value->>'card_fee_pct')::numeric from crm_settings where key='storage'),0),
      'company',jsonb_build_object('name',co->>'name','phone',co->>'phone','email',co->>'email','address',co->>'address'));

  elsif action = 'invoice_view' then
    update crm_storage_invoices set viewed_at = now() where id = v_inv and account_id = a.id and viewed_at is null;
    return jsonb_build_object('ok',true);

  elsif action in ('pay','card') then
    if ret is not null and not (ret like 'https://booking.elitefurnituremoving.com/%' or ret like 'https://dmytrotsepelev-tech.github.io/moving-crm/%'
         or (nullif(co->>'portal_base','') is not null and ret like (co->>'portal_base')||'%')) then ret := null; end if;
    perform set_config('crm.st_return', coalesce(ret,''), true);
    if action = 'card' then
      if a.status <> 'Active' then raise exception 'This storage account is closed.'; end if;
      return crm_storage_card_link(a.id, null, 'Customer (storage page)');
    end if;
    if v_inv is null then select id into v_inv from crm_storage_invoices where account_id = a.id and status='Unpaid' and balance > 0 order by inv_no limit 1; end if;
    if v_inv is null then raise exception 'Nothing is due right now.'; end if;
    return crm_storage_card_link(a.id, v_inv, 'Customer (storage page)');

  elsif action = 'release' then
    if a.status <> 'Active' then raise exception 'This storage account is closed. Please call us.'; end if;
    if (select count(*) from crm_storage_releases where account_id = a.id and status in ('New','Scheduled')) >= 5 then
      raise exception 'You already have open requests. Please call us at % to change them.', coalesce(co->>'phone','(619) 731-0745'); end if;
    ids := array(select i.id from crm_storage_items i where i.account_id = a.id and i.status = 'In storage'
                  and i.id::text in (select jsonb_array_elements_text(coalesce(p->'item_ids','[]'))));
    if not coalesce((p->>'all_items')::boolean,false) and coalesce(array_length(ids,1),0) = 0 then raise exception 'Choose at least one item.'; end if;
    insert into crm_storage_releases(account_id,item_ids,all_items,wanted_date,delivery,address,contact_name,contact_phone,notes,source)
      values (a.id, to_jsonb(coalesce(ids,'{}'::uuid[])), coalesce((p->>'all_items')::boolean,false), nullif(p->>'wanted_date','')::date,
              case when p->>'delivery' = 'Pick up at warehouse' then 'Pick up at warehouse' else 'Deliver' end,
              left(nullif(p->>'address',''),300), left(nullif(p->>'contact_name',''),120), left(nullif(p->>'contact_phone',''),40), left(nullif(p->>'notes',''),1000), 'Portal');
    update crm_storage_items set status='Release requested', updated_at=now() where account_id = a.id and status='In storage'
       and (coalesce((p->>'all_items')::boolean,false) or id = any(ids));
    select count(*), string_agg(name,', ') into n, names from crm_storage_items where account_id = a.id and (coalesce((p->>'all_items')::boolean,false) or id = any(ids));
    update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by','Customer','text','Release requested online for '||n||' item(s).')) where id = a.id;
    begin
      perform crm_mail_call(jsonb_build_object('to',coalesce(co->>'email','info@elitefurnituremoving.com'),
        'subject','Storage release request – '||a.acct_no||' '||coalesce(a.customer_name,''),
        'html','<p><b>'||coalesce(a.customer_name,'')||'</b> ('||a.acct_no||') asked to get '||n||' item(s) out of storage.</p><p>Wanted date: '||coalesce(p->>'wanted_date','not given')||'<br>How: '||coalesce(p->>'delivery','Deliver')||'<br>Address: '||coalesce(left(p->>'address',300),'')||'<br>Phone: '||coalesce(left(p->>'contact_phone',40),'')||'<br>Notes: '||coalesce(left(p->>'notes',1000),'')||'</p><p>Items: '||left(coalesce(names,''),1500)||'</p><p>Open Storage in the CRM to schedule it.</p>',
        'text',coalesce(a.customer_name,'')||' asked to release '||n||' storage item(s).'));
    exception when others then null; end;
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'Unknown action';
end $function$;

-- document texts: one sentence (@CardPriceTerms) says both prices; the CRM fills it in with the job's own numbers
create or replace function pg_temp.cd_text(s text) returns text language sql as $f$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(s,
    'Card fee:((</strong>)?) your (binding price|hourly rate|price) is the cash price\. Paying by credit card adds a (@CardFeePercent|5%) card fee\.', 'Cash discount:\1 @CardPriceTerms', 'g'),
    '(due before the start of the job at the origin\. )Your (binding price|hourly rate|price) is the cash price\. Paying by credit card adds a (@CardFeePercent|5%) card fee\.', '\1@CardPriceShort', 'g'),
    'Your (binding price|hourly rate|price) is the cash price\. Paying by credit card adds a (@CardFeePercent|5%) card fee\.', '@CardPriceTerms', 'g'),
    'can be charged on the card at a higher rate to cover processing fees\.', '@CardRestTerms. @CardPriceTerms', 'g'),
    '(or a cashier.s check before unloading\.)', '\1 @CardPriceTerms', 'g'),
    '(Payment methods accepted: Cash, Debit, or Credit card\.)', '\1 @CardPriceTerms', 'g'),
    '(other part will be charged to the card\.)(&nbsp;</strong>)', '\1 @CardPriceTerms\2', 'g') $f$;
update crm_settings s set value = (select jsonb_agg(case when d ? 'body' then jsonb_set(d,'{body}',to_jsonb(pg_temp.cd_text(d->>'body'))) else d end order by n) from jsonb_array_elements(s.value) with ordinality x(d,n)), updated_at=now()
 where key='docs';
update sm_doc_templates set body = pg_temp.cd_text(body) where body is distinct from pg_temp.cd_text(body);
update crm_settings set value = regexp_replace(value::text,'Your (binding price|hourly rate) is the cash price\. Paying by credit card adds a 5% card fee\.','@CardPriceShort','g')::jsonb, updated_at=now()
 where key='smx:customer-portal-types';
-- turn it on
update crm_settings set value = value || jsonb_build_object('cash_discount_pct',5,'cash_discount_from',now()), updated_at=now() where key='tariff';
do $chk$ begin
  if exists (select 1 from crm_settings where key='docs' and value::text ~* 'adds a (@CardFeePercent|5%) card fee|higher rate to cover')
  or exists (select 1 from sm_doc_templates where body ~* 'adds a (@CardFeePercent|5%) card fee|higher rate to cover') then raise exception 'old card fee wording is left in a document'; end if;
end $chk$;
commit;
