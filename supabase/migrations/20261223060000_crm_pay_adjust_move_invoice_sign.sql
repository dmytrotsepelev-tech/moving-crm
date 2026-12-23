-- Payments, invoices and signature requests, the way Smart Moving works:
--  1. Move Payment (role permission MovePayment)
--  2. Payment Adjustment / chargeback (role permission RefundOrDeletePayment)
--  3. Customer pay page: edit the amount, add a crew tip (the card fee covers payment + tip)
--  4. Send Invoice by email or text, with Invoice Sent At recorded only when it was sent
--  5. "Signature Requested" status on documents

-- Nothing here sends, charges or refunds by itself.

alter table public.crm_payments add column if not exists adj_of uuid references public.crm_payments(id);
create index if not exists crm_payments_adj_of on public.crm_payments(adj_of) where adj_of is not null;
alter table public.crm_pay_sessions add column if not exists tip numeric not null default 0;

create table if not exists public.crm_invoices (
  id uuid primary key default gen_random_uuid(),
  opp_id uuid not null references public.crm_opportunities(id) on delete cascade,
  total numeric not null,
  data jsonb not null default '{}'::jsonb,
  via text not null,
  sent_to text not null,
  sent_by text,
  sent_at timestamptz not null default now()
);
create index if not exists crm_invoices_opp on public.crm_invoices(opp_id, sent_at desc);
alter table public.crm_invoices enable row level security;
revoke all on public.crm_invoices from anon, authenticated;

-- a payment with a chargeback under it can't be voided first: the job's paid total would go wrong
create or replace function crm_private.payment_void_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  if new.voided and not old.voided and exists (select 1 from crm_payments a where a.adj_of = new.id and not a.voided) then
    raise exception 'Delete the payment adjustment on this payment first.';
  end if;
  return new;
end $function$;
drop trigger if exists crm_payments_void_guard on public.crm_payments;
create trigger crm_payments_void_guard before update of voided on public.crm_payments
  for each row execute function crm_private.payment_void_guard();

-- a new signature ends the open request for that document
create or replace function crm_private.signature_clears_request() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  update crm_opportunities set extra = extra #- array['sig_req', new.doc_id]
   where id = new.opp_id and coalesce(extra->'sig_req','{}'::jsonb) ? new.doc_id;
  return new;
end $function$;
drop trigger if exists crm_signatures_clear_request on public.crm_signatures;
create trigger crm_signatures_clear_request after insert on public.crm_signatures
  for each row execute function crm_private.signature_clears_request();

-- a crew tip paid on the customer's card page: kept out of the job's paid total by crm_pay_tip
create or replace function crm_private.is_card_tip(x public.crm_payments) returns boolean
language sql immutable as $function$ select x.kind = 'tip' and coalesce(x.note,'') like 'Tip for the crew, added by the customer%' $function$;
create or replace function crm_private.html_esc(t text) returns text
language sql immutable as $function$ select replace(replace(replace(replace(coalesce(t,''),'&','&amp;'),'<','&lt;'),'>','&gt;'),'"','&quot;') $function$;

create or replace function public.crm_payx(action text, p jsonb default '{}'::jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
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
        ||'<div style="padding:22px;border:1px solid #e5e5e5;border-top:0"><h2 style="margin:0 0 12px;font-size:19px">Invoice #'||o.quote_number||'</h2>'
        ||'<p style="font-size:15px;line-height:1.5;white-space:pre-wrap">'||crm_private.html_esc(msg)||'</p>'
        ||'<table style="width:100%;border-collapse:collapse;font-size:15px">'||coalesce(lines,'')
        ||coalesce((select string_agg('<tr><td style="padding:7px 0;border-bottom:1px solid #eee">'||crm_private.html_esc(left(x->>'name',80))||'</td><td style="text-align:right;border-bottom:1px solid #eee">-$'||to_char((x->>'amount')::numeric,'FM999,999,990.00')||'</td></tr>','') from jsonb_array_elements(coalesce(inv->'discs','[]'::jsonb)) x),'')
        ||case when coalesce((inv->>'tax')::numeric,0)>0 then '<tr><td style="padding:7px 0;border-bottom:1px solid #eee">Sales tax</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char((inv->>'tax')::numeric,'FM999,999,990.00')||'</td></tr>' else '' end
        ||case when coalesce((inv->>'fees')::numeric,0)>0 then '<tr><td style="padding:7px 0;border-bottom:1px solid #eee">Card fees</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char((inv->>'fees')::numeric,'FM999,999,990.00')||'</td></tr>' else '' end
        ||'<tr><td style="padding:9px 0"><b>Grand total</b></td><td style="text-align:right"><b>$'||to_char(coalesce((inv->>'grand')::numeric,0),'FM999,999,990.00')||'</b></td></tr>'
        ||case when paid<>0 then '<tr><td style="padding:4px 0">Payments</td><td style="text-align:right">-$'||to_char(paid,'FM999,999,990.00')||'</td></tr>' else '' end
        ||'<tr><td style="padding:9px 0;font-size:17px"><b>Balance due</b></td><td style="text-align:right;font-size:17px"><b>$'||to_char(bal,'FM999,999,990.00')||'</b></td></tr></table>'
        ||case when pay_ok then '<p style="margin:22px 0"><a href="'||link||'" style="background:#15803d;color:#fff;text-decoration:none;padding:13px 22px;border-radius:6px;font-weight:bold;font-size:15px">'||case when bal>=1 then 'View and pay invoice' else 'View invoice' end||'</a></p>'
            ||'<p style="font-size:13px;color:#555">If the button does not open, copy this link: '||link||'</p>' else '' end
        ||'<p style="font-size:13px;color:#555;margin-top:18px">'||ph||' · '||nm||' · '||coalesce(co->>'address','')||' · elitefurnituremoving.com</p></div></div>';
      j := crm_mail_call(jsonb_build_object('to',v_to,'bcc',coalesce(co->>'email','info@elitefurnituremoving.com'),'subject','Invoice #'||o.quote_number||' - '||nm,'html',html,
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

revoke all on function public.crm_payx(text,jsonb) from public, anon;
grant execute on function public.crm_payx(text,jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------- customer pay page
create or replace function public.crm_portal_pay(p jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $function$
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
  fee := round(bal * 0.05, 2);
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
      'status', o.status, 'total', tot, 'paid', paid, 'balance', bal, 'fee', fee, 'final', o.actual_total is not null, 'interstate', o.move_type = 'Interstate', 'half', o.move_type = 'Interstate' and paid < round(tot*0.5,2), 'full_balance', greatest(0, round(tot - paid, 2)), 'ready', (o.actual_total is not null or o.service_date <= (now() at time zone 'America/Los_Angeles')::date),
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
  fee := round((amt + tip) * 0.05, 2);
  base := coalesce(nullif(co->>'portal_base',''), 'https://dmytrotsepelev-tech.github.io/moving-crm/');
  base := regexp_replace(base, '[^/]*$', '');
  cus := crm_pay_customer(o);
  body := 'custom_text[submit][message]='||urlencode(public.crm_pay_auth_line())||'&mode=payment&customer='||cus
    ||'&line_items[0][quantity]=1&line_items[0][price_data][currency]=usd&line_items[0][price_data][unit_amount]='||round(amt*100)::bigint
    ||'&line_items[0][price_data][product_data][name]='||urlencode(case when amt < bal then 'Payment - move #' when o.move_type='Interstate' and paid < round(tot*0.5,2) then '50% at pickup - move #' else 'Balance - move #' end||o.quote_number)
    ||'&line_items[1][quantity]=1&line_items[1][price_data][currency]=usd&line_items[1][price_data][unit_amount]='||round(fee*100)::bigint||'&line_items[1][price_data][product_data][name]='||urlencode('Card fee (5%)')
    ||case when tip>0 then '&line_items[2][quantity]=1&line_items[2][price_data][currency]=usd&line_items[2][price_data][unit_amount]='||round(tip*100)::bigint||'&line_items[2][price_data][product_data][name]='||urlencode('Tip for your crew') else '' end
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

-- the minute-by-minute check now also records the crew tip (before, only opening the job did), and the receipt email can see it
create or replace function public.crm_pay_sync()
 returns integer language plpgsql security definer set search_path to 'public' as $function$
declare s record; j jsonb; pi jsonb; n int := 0; r text;
begin
  if not exists (select 1 from sm_private_settings where name='STRIPE_SECRET_KEY') then return 0; end if;
  for s in select * from crm_pay_sessions where status='open' and created_at > now()-interval '2 days' order by created_at for update skip locked loop
    begin
      j := crm_stripe_call('GET','checkout/sessions/'||s.id||'?expand[]=payment_intent.payment_method');
      if j->>'status'='complete' then
        pi := j->'payment_intent';
        update crm_pay_sessions set payment_intent=pi->>'id' where id=s.id;
        r := crm_pay_settle(s.opp_id, pi, s.kind, s.amount, s.fee, s.receipt, 'Stripe');
        update crm_pay_sessions set status=r where id=s.id; n:=n+1;
        if r='paid' then begin perform crm_pay_tip(s.opp_id, j, s.amount, s.fee); exception when others then null; end; end if;
      elsif j->>'status'='expired' then update crm_pay_sessions set status='expired' where id=s.id; end if;
    exception when others then null; end;
  end loop;
  update crm_pay_sessions set status='expired' where status='open' and created_at <= now()-interval '2 days';
  update crm_pay_holds set status='expired' where status='authorized' and expires_at < now();
  return n;
end $function$;

create or replace function public.crm_pay_sync_one(p_opp uuid)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare s record; j jsonb; r text;
begin
  for s in select * from crm_pay_sessions where opp_id=p_opp and status='open' and created_at > now()-interval '2 days' for update skip locked loop
    begin
      j := crm_stripe_call('GET','checkout/sessions/'||s.id||'?expand[]=payment_intent.payment_method');
      if j->>'status'='complete' then
        update crm_pay_sessions set payment_intent=j#>>'{payment_intent,id}' where id=s.id;
        r := crm_pay_settle(s.opp_id, j->'payment_intent', s.kind, s.amount, s.fee, s.receipt, 'Stripe');
        update crm_pay_sessions set status=r where id=s.id and status='open';
        if r='paid' then begin perform crm_pay_tip(s.opp_id, j, s.amount, s.fee); exception when others then null; end; end if;
      elsif j->>'status'='expired' then update crm_pay_sessions set status='expired' where id=s.id; end if;
    exception when others then null; end;
  end loop;
end $function$;

-- receipt email: show the tip, so "Total charged" is what the card was really charged
do $do$
declare f text; a1 text := 'tot numeric := p_amount+coalesce(p_fee,0);'; a2 text := $q$||'<tr><td style="padding:6px 0;border-bottom:1px solid #eee"><b>Total charged</b>$q$;
begin
  select replace(pg_get_functiondef(oid),chr(13),'') into f from pg_proc where proname='crm_pay_receipt' and pronamespace='public'::regnamespace and pronargs=6;
  if position('v_tip' in f) > 0 then return; end if;
  if position(a1 in f)=0 or position(a2 in f)=0 then raise exception 'crm_pay_receipt changed; update this migration'; end if;
  f := replace(f, a1, $r$v_tip numeric := coalesce((select max(s.tip) from crm_pay_sessions s where s.payment_intent = p_ref),0); tot numeric := p_amount+coalesce(p_fee,0)+v_tip;$r$);
  f := replace(f, a2, $r$||case when v_tip>0 then '<tr><td style="padding:6px 0;border-bottom:1px solid #eee">Tip for the crew</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char(v_tip,'FM999,990.00')||'</td></tr>' else '' end
   $r$||a2);
  execute f;
end $do$;
