-- Customer emails, receipts and every document in Smart Moving's own look. Already applied to the live database on 2026-12-26.
-- Backup of the earlier functions: table __backup_mail_look_20261226 (sig, def).

CREATE OR REPLACE FUNCTION crm_private.mail_job_rows(o crm_opportunities)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select '<table style="width:100%">'||string_agg('<tr><td style="">'||a||'</td><td style="">'||crm_private.html_esc(b)||'</td></tr>','' order by i)||'</table>'
    from (values (1,'Customer',o.customer_name),(2,'Job Number',o.quote_number::text),(3,'Move Date',to_char(o.service_date,'MM/DD/YYYY')),(4,'Service Type',coalesce(o.service_type,o.move_type)),
      (5,'Origin',crm_addr_line(o.origin_address,o.origin_city,o.origin_zip)),(6,'Destination',crm_addr_line(o.dest_address,o.dest_city,o.dest_zip))) v(i,a,b) where coalesce(trim(b),'')<>'' $function$;

CREATE OR REPLACE FUNCTION crm_private.sm_mail_skin(h text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare co jsonb; nm text; ph text; ad text; b text; t text; site text := 'https://elitefurnituremoving.com'; m text[];
 cell constant text := 'font-family:sans-serif;border-top:1px solid #D5D5D5;vertical-align:middle;';
begin
  if h is null or position('sm-mail-card' in h) > 0 then return h; end if;
  -- 1. take the message out of the CRM frame it came in
  if h like '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#222"><div style="background:#15803d;%' then
    m := regexp_match(h, '^<div [^>]*><div [^>]*>[^<]*</div><div [^>]*>(.*)<p style="font-size:13px;color:#555;margin-top:18px">[^<]*</p></div></div>$');
    b := m[1];
  elsif h like '<div style="font-family:Arial,sans-serif;background:#f4f4f4;padding:20px"><div style="max-width:600px;%' then
    m := regexp_match(h, '^<div [^>]*><div [^>]*><h2 [^>]*>[^<]*</h2>(.*)<p style="font-size:12px;color:#777">[^<]*</p></div></div>$');
    b := m[1];
    t := (regexp_match(b, '^<p style="margin:0 0 16px;color:#555">([^<]*)</p>'))[1];
    if t is not null then b := regexp_replace(b, '^<p [^>]*>[^<]*</p>', ''); end if;
  elsif h like '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:20px"><h2 %' then
    m := regexp_match(h, '^<div [^>]*><h2 [^>]*>[^<]*</h2>(.*)</div>$');
    b := m[1];
  elsif h like '<div style="margin:0;padding:0;background:#eef2ef">%' then
    m := regexp_match(h, '<tr><td style="padding:30px 34px 8px">(.*)</td></tr><tr><td style="padding:14px 34px 26px">.*<td style="border-top:1px solid #e3e8e5;[^"]*">(.*)</td></tr></table></td></tr><tr><td align="center" style="padding:18px 24px;background:#14532d');
    b := m[1]||'<div style="padding-top:20px">'||m[2]||'</div>';
  elsif h like '<div style="background:#f3f5f4;padding:24px 12px;%' then
    m := regexp_match(h, '<tr><td style="padding:22px 28px;[^"]*">(.*)</td></tr><tr><td align="center" style="padding:18px 24px;background:#14532d');
    b := m[1];
  elsif h like '<style>.info-table td{%' then
    m := regexp_match(h, '^<style>[^<]*</style>(.*)$');
    b := m[1];
  else return h; end if;
  if b is null then return h; end if;
  if t is null then t := (regexp_match(b, '^<h[12][^>]*>([^<]*)</h[12]>'))[1]; if t is not null then b := regexp_replace(b, '^<h[12][^>]*>[^<]*</h[12]>', ''); end if; end if;
  -- 2. Smart Moving's info table: label on the left, value next to it, a thin line above each row (amounts stay on the right)
  b := regexp_replace(b, '<tr><td style="[^"]*?">((?:(?!</td>).)*?)</td><td style="[^"]*?text-align:right[^"]*?">((?:(?!</td>).)*?)</td></tr>',
        '<tr><td style="'||cell||'color:#728598;font-size:14px;line-height:20px;padding:13px 10px 13px 0">\1</td><td align="right" style="'||cell||'color:#435C75;font-size:16px;padding:13px 0;white-space:nowrap">\2</td></tr>', 'g');
  b := regexp_replace(b, '<tr><td style="[^"]*?">((?:(?!</td>).)*?)</td><td style="[^"]*?">((?:(?!</td>).)*?)</td></tr>',
        '<tr><td width="30%" style="'||cell||'color:#728598;font-size:14px;width:30%;padding:15px 0">\1</td><td style="'||cell||'color:#435C75;font-size:16px;padding:15px 0">\2</td></tr>', 'g');
  b := regexp_replace(b, '<tr class=["'']info-table-row["'']><td class=["'']label-col ?["''][^>]*?>', '<tr><td width="30%" style="'||cell||'color:#728598;font-size:14px;width:30%;padding:15px 0">', 'g');
  b := regexp_replace(b, '<td class=["'']data-col ?["''][^>]*?>', '<td style="'||cell||'color:#435C75;font-size:16px;padding:15px 0">', 'g');
  b := regexp_replace(b, '<table [^>]*?>(<tbody>)?(<tr><td (width="30%" )?style="font-family:sans-serif;border-top)', '<table border="0" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;width:100%;margin:20px 0;border-bottom:1px solid #D5D5D5">\1\2', 'g');
  -- 3. the button in Smart Moving's email blue, centered
  b := regexp_replace(b, '<table [^>]*?align="center"[^>]*?><tr><td align="center" bgcolor="#15803d"[^>]*?>(<a (?:(?!</a>).)*?</a>)</td></tr></table>', '<p>\1</p>', 'g');
  b := regexp_replace(b, '<p[^>]*?><a href="([^"]*?)" style="[^"]*?(?:background:#15803d|background:#306eba|display:inline-block)[^"]*?">((?:(?!</a>).)*?)</a></p>',
        '<div style="text-align:center;margin:30px 0"><a href="\1" target="_blank" style="display:inline-block;background:#146dc0;color:#ffffff;font-family:sans-serif;font-size:16px;line-height:20px;text-decoration:none;padding:15px 25px;border-radius:3px">\2</a></div>', 'g');
  b := replace(replace(replace(replace(b, 'color:#15803d', 'color:#146dc0'), 'color:#2b3530', 'color:#435C75'), 'color:#222', 'color:#435C75'), 'font-size:15px', 'font-size:16px');
  -- 4. Smart Moving's page around it
  select value into co from crm_settings where key='company';
  nm := crm_private.html_esc(coalesce(co->>'name','Elite Furniture Moving')); ph := coalesce(co->>'phone','(619) 731-0745'); ad := crm_private.html_esc(coalesce(co->>'address',''));
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title></title></head>'
    ||'<body style="margin:0;padding:0;background-color:#E0FFE0;-webkit-text-size-adjust:100%"><table width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#E0FFE0" style="background-color:#E0FFE0;border-collapse:collapse"><tr><td align="center" style="padding:0 5px">'
    ||'<table class="sm-mail-card" width="620" border="0" cellpadding="0" cellspacing="0" style="width:100%;max-width:620px;border-collapse:collapse">'
    ||'<tr><td align="center" style="padding:15px 0"><a href="'||site||'" target="_blank" style="text-decoration:none;color:#555;font-weight:bold;font-size:25px;font-family:sans-serif"><img src="'||coalesce(nullif(co->>'portal_base',''),'https://booking.elitefurnituremoving.com/')||'logo-black.png" alt="'||nm||'" height="100" style="height:100px;width:auto;border:0"></a></td></tr>'
    ||'<tr><td bgcolor="#ffffff" style="background:#ffffff;padding:30px;font-family:sans-serif;font-size:16px;line-height:25px;color:#435C75">'
    ||case when t is not null then '<div style="font-size:25px;line-height:32px;text-align:center;color:#435C75;padding-bottom:30px">'||t||'</div>' else '' end
    ||b||'</td></tr>'
    ||'<tr><td align="center" style="padding:20px 0 50px;font-family:sans-serif;font-size:12px;line-height:18px;color:#666666">'||ph||'<br>'||nm||'<br>'||ad||'<br><a href="'||site||'" style="color:#666666">Elitefurnituremoving.com</a><br>USDOT '||coalesce(co->>'usdot','3092364')||' | '||coalesce(co->>'license','CAL T-0192378')||'</td></tr>'
    ||'</table></td></tr></table></body></html>';
exception when others then return h; -- the look must never stop an email
end $function$;

CREATE OR REPLACE FUNCTION public.crm_mail_call(body jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare tok text; resp extensions.http_response;
begin
  -- customer emails go out in Smart Moving's email design (words unchanged)
  if body ? 'html' then body := jsonb_set(body,'{html}',to_jsonb(crm_private.sm_mail_skin(body->>'html'))); end if;
  select value into tok from comm_sync_state where name='cust_ingest_token';
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS','40000');
  select * into resp from extensions.http(('POST','https://bkymlwbzrfsqdgpiyeed.supabase.co/functions/v1/crm-mail',
     array[extensions.http_header('x-ingest-token',tok)],'application/json', body::text)::extensions.http_request);
  return coalesce(resp.content::jsonb, jsonb_build_object('ok',false,'error','No answer from the mail service'));
exception when others then
  return jsonb_build_object('ok',false,'error',sqlerrm);
end $function$;

CREATE OR REPLACE FUNCTION public.crm_pay_receipt(o crm_opportunities, p_amount numeric, p_fee numeric, p_kind text, p_card text, p_ref text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare co jsonb; nm text; ph text; html text; j jsonb; v_tip numeric := coalesce((select max(s.tip) from crm_pay_sessions s where s.payment_intent = p_ref),0); tot numeric := p_amount+coalesce(p_fee,0)+v_tip; paid numeric; bal numeric; first text; lbl text; ov jsonb;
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
   ||'<div style="padding:22px;border:1px solid #e5e5e5;border-top:0"><h2 style="margin:0 0 12px;font-size:19px">Payment Confirmation</h2>'
   ||'<p style="font-size:15px">'||coalesce(ov->>'html',first||',<br><br>A '||lbl||' payment in the amount of $'||to_char(p_amount,'FM999,990.00')||' was applied to the job below on '||to_char(now() at time zone 'America/Los_Angeles','MM/DD/YYYY')||'.')||'</p>'
   ||crm_private.mail_job_rows(o)
   ||'<table style="width:100%;border-collapse:collapse;font-size:15px">'
   ||'<tr><td style="padding:6px 0;border-bottom:1px solid #eee">Date</td><td style="text-align:right;border-bottom:1px solid #eee">'||to_char(now() at time zone 'America/Los_Angeles','Mon DD, YYYY')||'</td></tr>'
   ||'<tr><td style="padding:6px 0;border-bottom:1px solid #eee">'||lbl||'</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char(p_amount,'FM999,990.00')||'</td></tr>'
   ||case when coalesce(p_fee,0)>0 then '<tr><td style="padding:6px 0;border-bottom:1px solid #eee">Card fee</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char(p_fee,'FM999,990.00')||'</td></tr>' else '' end
   ||case when v_tip>0 then '<tr><td style="padding:6px 0;border-bottom:1px solid #eee">Tip for the crew</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char(v_tip,'FM999,990.00')||'</td></tr>' else '' end
   ||'<tr><td style="padding:6px 0;border-bottom:1px solid #eee"><b>Total charged</b></td><td style="text-align:right;border-bottom:1px solid #eee"><b>$'||to_char(tot,'FM999,990.00')||'</b></td></tr>'
   ||'<tr><td style="padding:6px 0;border-bottom:1px solid #eee">Paid with</td><td style="text-align:right;border-bottom:1px solid #eee">'||coalesce(p_card,'Card')||'</td></tr>'
   ||'<tr><td style="padding:6px 0">Balance remaining</td><td style="text-align:right">$'||to_char(bal,'FM999,990.00')||'</td></tr></table>'
   ||'<p style="font-size:12px;color:#777;margin-top:14px">Reference: '||coalesce(p_ref,'')||'</p>'
   ||'<p style="font-size:13px;color:#555;margin-top:18px">'||ph||' · '||nm||' · '||coalesce(co->>'address','')||' · elitefurnituremoving.com</p></div></div>';
  j := crm_mail_call(jsonb_build_object('to',o.email,'bcc',coalesce(co->>'email','info@elitefurnituremoving.com'),'subject',coalesce(ov->>'subject','Payment receipt - move #'||o.quote_number||' - '||nm),'html',html,
       'text',first||', thank you. We received your '||lower(lbl)||' of $'||to_char(tot,'FM999,990.00')||' for move #'||o.quote_number||'. Balance remaining: $'||to_char(bal,'FM999,990.00')||'. '||nm||' '||ph));
  if not coalesce((j->>'ok')::boolean,false) then raise exception '%', coalesce(j->>'error','email failed'); end if;
  insert into crm_activities(opp_id,kind,body,created_by) values (o.id,'email','Payment receipt emailed to '||o.email||' ($'||to_char(tot,'FM999,990.00')||')','Stripe');
  return j;
end $function$;

CREATE OR REPLACE FUNCTION public.crm_pay_receipt(p_opp uuid, p_pi text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare o crm_opportunities; ex jsonb; ok boolean; em text;
begin
  if p_pi is null then return null; end if;
  select * into o from crm_opportunities where id = p_opp; if not found then return null; end if;
  ex := coalesce(o.extra,'{}'::jsonb);
  if coalesce(ex->'receipts_sent','[]'::jsonb) ? p_pi then return 'sent'; end if;
  ok := not (ex ? 'card_reject')
    and (not (ex ? 'card_mismatch') or ex#>'{card_mismatch,cleared}' is not null)
    and (not (ex ? 'card_unverified') or ex#>'{card_unverified,cleared}' is not null);
  em := nullif(trim(o.email),'');
  if not ok then
    if not (coalesce(ex->'receipts_held','[]'::jsonb) ? p_pi) then
      update crm_opportunities set extra = jsonb_set(coalesce(extra,'{}'::jsonb),'{receipts_held}', coalesce(extra->'receipts_held','[]'::jsonb) || to_jsonb(p_pi)) where id = p_opp;
      insert into crm_activities(opp_id,kind,body,created_by) values (p_opp,'payment','Receipt NOT sent to the customer yet: the card is still being verified.','Stripe');
    end if;
    return 'held';
  end if;
  if em is null or em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return 'no email'; end if;
  perform crm_stripe_call('POST','payment_intents/'||p_pi,'receipt_email='||replace(replace(replace(em,'%','%25'),'+','%2B'),'@','%40'));
  update crm_opportunities set extra = jsonb_set(jsonb_set(coalesce(extra,'{}'::jsonb),'{receipts_sent}', coalesce(extra->'receipts_sent','[]'::jsonb) || to_jsonb(p_pi)),'{receipts_held}', coalesce((select jsonb_agg(v) from jsonb_array_elements(coalesce(extra->'receipts_held','[]'::jsonb)) v where v <> to_jsonb(p_pi)),'[]'::jsonb)) where id = p_opp;
  insert into crm_activities(opp_id,kind,body,created_by) values (p_opp,'payment','Stripe receipt emailed to '||em,'Stripe');
  return 'sent';
end $function$;

CREATE OR REPLACE FUNCTION public.crm_payx(action text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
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
      return jsonb_build_object('link',link,'total',tot,'paid',paid,'balance',bal,'email',o.email,'phone',o.phone,'name',o.customer_name,'quote',o.quote_number,
        'last',(select jsonb_build_object('at',i.sent_at,'via',i.via,'to',i.sent_to,'by',i.sent_by) from crm_invoices i where i.opp_id=o.id order by i.sent_at desc limit 1));
    end if;
    inv := coalesce(p->'data','{}'::jsonb); v_via := p->>'via'; v_to := trim(coalesce(p->>'to','')); msg := left(trim(coalesce(p->>'message','')),900);
    if jsonb_typeof(inv->'jobs') is distinct from 'array' or length(inv::text) > 60000 then raise exception 'The invoice could not be read. Open it once and try again.'; end if;
    if msg = '' then raise exception 'Type a message first'; end if;
    -- pay link only when the pay page asks for the same total; then its paid and balance numbers are the ones shown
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
        ||'<div style="padding:22px;border:1px solid #e5e5e5;border-top:0"><h2 style="margin:0 0 12px;font-size:19px">Here Is Your Invoice</h2>'
        ||'<p style="font-size:15px;line-height:1.5;white-space:pre-wrap">'||crm_private.html_esc(msg)||'</p>'
        ||crm_private.mail_job_rows(o)
        ||'<table style="width:100%;border-collapse:collapse;font-size:15px">'||coalesce(lines,'')
        ||coalesce((select string_agg('<tr><td style="padding:7px 0;border-bottom:1px solid #eee">'||crm_private.html_esc(left(x->>'name',80))||'</td><td style="text-align:right;border-bottom:1px solid #eee">-$'||to_char((x->>'amount')::numeric,'FM999,999,990.00')||'</td></tr>','') from jsonb_array_elements(coalesce(inv->'discs','[]'::jsonb)) x),'')
        ||case when coalesce((inv->>'tax')::numeric,0)>0 then '<tr><td style="padding:7px 0;border-bottom:1px solid #eee">Sales tax</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char((inv->>'tax')::numeric,'FM999,999,990.00')||'</td></tr>' else '' end
        ||case when coalesce((inv->>'fees')::numeric,0)>0 then '<tr><td style="padding:7px 0;border-bottom:1px solid #eee">Card fees</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char((inv->>'fees')::numeric,'FM999,999,990.00')||'</td></tr>' else '' end
        ||'<tr><td style="padding:9px 0"><b>Grand total</b></td><td style="text-align:right"><b>$'||to_char(coalesce((inv->>'grand')::numeric,0),'FM999,999,990.00')||'</b></td></tr>'
        ||case when paid<>0 then '<tr><td style="padding:4px 0">Payments</td><td style="text-align:right">-$'||to_char(paid,'FM999,999,990.00')||'</td></tr>' else '' end
        ||'<tr><td style="padding:9px 0;font-size:17px"><b>Balance due</b></td><td style="text-align:right;font-size:17px"><b>$'||to_char(bal,'FM999,999,990.00')||'</b></td></tr></table>'
        ||case when pay_ok then '<p style="margin:22px 0"><a href="'||link||'" style="background:#15803d;color:#fff;text-decoration:none;padding:13px 22px;border-radius:6px;font-weight:bold;font-size:15px">'||coalesce(crm_mail_ovr('job_invoice')->>'button_html',case when bal>=1 then 'View and pay invoice' else 'View invoice' end)||'</a></p>'
            ||'<p style="font-size:13px;color:#555">If the button does not open, copy this link: '||link||'</p>' else '' end
        ||'<p style="font-size:13px;color:#555;margin-top:18px">'||ph||' · '||nm||' · '||coalesce(co->>'address','')||' · elitefurnituremoving.com</p></div></div>';
      j := crm_mail_call(jsonb_build_object('to',v_to,'bcc',coalesce(co->>'email','info@elitefurnituremoving.com'),'subject',coalesce(crm_mail_ovr('job_invoice',jsonb_build_object('move_no',coalesce(o.quote_number::text,''),'company',nm,'customer_name',coalesce(o.customer_name,''),'first_name',coalesce(nullif(split_part(trim(coalesce(o.customer_name,'')),' ',1),''),'there'),'balance','$'||to_char(bal,'FM999,999,990.00')))->>'subject','Invoice #'||o.quote_number||' - '||nm),'html',html,
            'text',msg||E'\n\nGrand total: $'||to_char(coalesce((inv->>'grand')::numeric,0),'FM999,999,990.00')||E'\nBalance due: $'||to_char(bal,'FM999,999,990.00')||case when pay_ok then E'\n'||link else '' end||E'\n\n'||nm||' '||ph));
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
      'invoice', (select jsonb_build_object('jobs',i.data->'jobs','discs',i.data->'discs','tax',i.data->'tax','fees',i.data->'fees','grand',i.data->'grand','at',i.sent_at,
                      'sub',i.data->'sub','quote',o.quote_number,'billed',o.customer_name,'paid',paid,'bal',greatest(0,round(tot-paid,2)),'phone',coalesce(co->>'phone','(619) 731-0745'),'addr',co->>'address',
                      -- the list of payments, only while it still adds up to what is paid
                      'pays',case when abs(coalesce((i.data->>'paid')::numeric,0)-paid)<0.015 then i.data->'pays' end)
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

CREATE OR REPLACE FUNCTION public.crm_sign_estimate(r crm_opportunities, p jsonb, via text, by_user text)
 RETURNS crm_opportunities
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare sig text; snap jsonb;
begin
  if r.estimate is null then raise exception 'There is no estimate to sign yet.'; end if;
  if r.signed_at is not null and r.est_total is not distinct from r.signed_total then raise exception 'This estimate was already signed.'; end if;
  if r.status not in ('lead','opportunity','booked') then raise exception 'This estimate is no longer open. Please contact us.'; end if;
  if coalesce((p->>'agree')::boolean,false) is not true then raise exception 'Please check every box to accept the estimate.'; end if;
  if length(trim(coalesce(p->>'name',''))) < 3 then raise exception 'Please type your full name.'; end if;
  sig := p->>'signature';
  if sig is null or sig !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or length(sig) > 400000 then raise exception 'Please draw your signature.'; end if;
  if r.signed_at is not null then
    insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'status','Earlier signature replaced (was signed by '||r.signed_name||' for $'||to_char(coalesce(r.signed_total,0),'FM999,999,990.00')||' on '||to_char(r.signed_at at time zone 'America/Los_Angeles','Mon DD, YYYY HH12:MI AM')||')','System');
  end if;
  select coalesce(jsonb_object_agg(key, value),'{}'::jsonb) into snap from crm_settings where key in ('company','portal','docs','tariff','services','valuation');
  snap := jsonb_set(snap, '{docs}', coalesce(crm_docs_for(r, snap->'docs'),'[]'::jsonb));
  update crm_opportunities set signed_at=now(), signed_name=trim(p->>'name'), signature=sig,
      signed_doc = snap || case when p->'answers'->>'tpl'='1' then jsonb_build_object('tpl', crm_sm_tpl(case when jsonb_path_exists(snap->'docs','$[*] ? (@.id == "ld-estimate")') then 'ld-estimate' else 'binding-estimate' end)) else '{}'::jsonb end || jsonb_build_object('estimate', estimate, 'via', via, 'consent', coalesce((p->>'consent')::boolean,false), 'rendered', left(p->>'rendered', 300000), 'answers', case when jsonb_typeof(p->'answers')='object' and length((p->'answers')::text) < 60000 then p->'answers' end, 'ip', public.crm_req_ip(), 'sha256', encode(sha256(convert_to(coalesce(left(p->>'rendered', 300000),''),'UTF8')),'hex')),
      signed_total=est_total, signed_ua=left(p->>'ua',300), lead_status='Estimate Signed', updated_at=now()
   where id=r.id returning * into r;
  insert into crm_activities(opp_id,kind,body,created_by)
    values (r.id,'status','Estimate signed '||via||' by '||r.signed_name||' for $'||to_char(coalesce(r.signed_total,0),'FM999,999,990.00'), by_user);
  return r;
end $function$;

CREATE OR REPLACE FUNCTION public.crm_sm_tpl(did text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with m as (select case
      when did in ('binding-estimate','nonbinding-estimate','local-estimate') then '9fc9e428-764f-4b53-a673-b51300475795'
      when did in ('binding-contract','nonbinding-contract') then '7cb7e4f3-6900-480a-afc9-b5140059d5d4'
      when did in ('change-order','nonbinding-change-order') then 'f82e1861-916e-4159-94dd-b51300479e0f'
      when did = 'release-of-liability' then '18bd5b1f-5800-46e2-a6ed-b51300366e89'
      when did in ('ld-contract','shared-contract') then 'a88c1361-d5bc-49ae-9d37-b3e500650754'
      when did = 'ld-estimate' then 'f8bba386-f3cb-40a9-b24f-b4ad0022e7b0'
      when did = 'local-contract' then '8bda95f0-3aa1-4425-bc77-b3e50064f192'
      when did = 'change-order-form' then 'b1997619-1f2f-490b-bdd6-b4f50029fb2c'
      when did = 'release-of-liability-form' then '9db44ec5-e6a3-4570-bbf7-b4df016433e0'
      when did = 'full-final-compensation' then '93c03a71-a6a1-4b74-9ec3-b3020126fbd3'
      when did = 'box-delivery' then '7df60e73-5549-4cfa-8409-b46e00173466'
      when did in ('phone-estimate-waiver','delivery-acceptance') then '19e3793d-3e55-4808-b72b-b4f50025e432'
      when did = 'inventory-sheet' then '333bb31f-71f9-4df2-90eb-b417002388bf'
      when did = 'storage-contract' then 'b95d42e8-5f41-43a5-b851-b43c017c819d' end as id),
  e as (select s.value->>'title' as title, (select string_agg(x.v->>'body', E'\n' order by x.n) from jsonb_array_elements(case when jsonb_typeof(s.value->'sections')='array' then s.value->'sections' else '[]'::jsonb end) with ordinality as x(v,n)) as body
          from crm_settings s, m where s.key = 'smx:doc:'||m.id)
  select case when nullif((select body from e),'') is not null then (select jsonb_build_object('id',m.id,'title',e.title,'body',e.body,'edited',true) from m, e)
    else (select jsonb_build_object('id',t.id,'title',t.title,'body',t.body,'edited',false) from sm_doc_templates t, m where t.id = m.id and coalesce(t.body,'')<>'') end
$function$;

-- a long inventory sheet's answers no longer get dropped from the signed copy
do $x$ declare s text; begin
  s := pg_get_functiondef('crm_sign_doc(crm_opportunities,jsonb,text,text)'::regprocedure);
  execute replace(s, 'length(ans::text) > 4000', 'length(ans::text) > 60000');
end $x$;
