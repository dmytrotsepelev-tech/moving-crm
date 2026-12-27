-- Storage billing like Smart Moving, and safe with money. Safe to run twice. Creates, changes and sends nothing for the existing accounts.
--  * every account keeps "billed through" (the last day already on an invoice), so no day is skipped or billed twice
--  * payments and credits remember which invoice they paid (crm_storage_applied), so a void or a refund can put the money back
--  * discounts follow their Settings rule; credits come after discounts; tax can follow the warehouse's taxed charge types
--  * Invoice Now for single charges, a final invoice, editing an unpaid invoice, applying or deleting a credit
--  * the nightly run saves each account on its own; Stripe gets an Idempotency-Key and lost answers are looked up before charging again
--  * payment reminders exist but stay OFF until an admin turns them on (Settings > Storage > Common)

alter table public.crm_storage_accounts add column if not exists billed_through date;
alter table public.crm_storage_accounts add column if not exists waive_card_fee boolean not null default false;
alter table public.crm_storage_invoices add column if not exists kind text;                    -- monthly (or empty) | charges | final
alter table public.crm_storage_invoices add column if not exists used jsonb;                   -- what this invoice took from the account, given back on void
alter table public.crm_storage_invoices add column if not exists todo jsonb;                   -- {"charge":true,"send":true}: still to be done by the billing run
alter table public.crm_storage_invoices add column if not exists reminders int not null default 0;
alter table public.crm_storage_invoices add column if not exists reminded_on date;

create table if not exists public.crm_storage_applied (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.crm_storage_payments(id) on delete cascade,
  invoice_id uuid not null references public.crm_storage_invoices(id) on delete cascade,
  amount numeric not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (payment_id, invoice_id));
create index if not exists crm_storage_applied_inv on public.crm_storage_applied(invoice_id);
alter table public.crm_storage_applied enable row level security;
revoke all on public.crm_storage_applied from public, anon, authenticated;

/* ---------- Stripe call with an Idempotency-Key. The old three-part call is untouched. ---------- */
create or replace function public.crm_stripe_call(meth text, path text, body text, idem text)
 returns jsonb language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
declare k text; resp extensions.http_response; j jsonb;
begin
  if coalesce(idem,'') = '' then return crm_stripe_call(meth, path, body); end if;
  select value into k from sm_private_settings where name='STRIPE_SECRET_KEY';
  if k is null then raise exception 'Stripe is not connected yet. An admin can add the key in Settings → Payments (Stripe).'; end if;
  resp := extensions.http((meth, 'https://api.stripe.com/v1/'||path, array[extensions.http_header('Authorization','Bearer '||k), extensions.http_header('Idempotency-Key',left(idem,200))],
          'application/x-www-form-urlencoded', coalesce(body,''))::extensions.http_request);
  j := resp.content::jsonb;
  if resp.status >= 300 then raise exception 'Stripe: %', coalesce(j#>>'{error,message}', 'error '||resp.status); end if;
  return j;
end $function$;

/* ---------- billing days ---------- */
create or replace function public.crm_storage_anchor(a public.crm_storage_accounts)
 returns int language sql immutable set search_path to 'public'
as $function$
  select least(greatest(case when a.bill_mode = 'anniversary' then extract(day from a.date_in)::int else coalesce(a.bill_day, extract(day from a.date_in)::int) end, 1), 31) $function$;

/* the first billing day after d; day 31 means the last day of a shorter month, and comes back to 31 afterwards */
create or replace function public.crm_storage_day_after(d date, anchor int)
 returns date language plpgsql immutable set search_path to 'public'
as $function$
declare m date := date_trunc('month', d)::date; r date; anc int := coalesce(anchor,1);
begin
  if d is null then return null; end if;
  for n in 0..1 loop
    r := m + least(anc, extract(day from (m + interval '1 month - 1 day'))::int) - 1;
    if r > d then return r; end if;
    m := (m + interval '1 month')::date;
  end loop;
  return r;
end $function$;

/* the last day already billed. Accounts from before this change have no stored day: it is read from their invoices or their next invoice date. */
create or replace function public.crm_storage_billed_to(a public.crm_storage_accounts)
 returns date language plpgsql stable security definer set search_path to 'public'
as $function$
declare d date; p date; anc int := crm_storage_anchor(a); today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  if a.billed_through is not null then return a.billed_through; end if;
  select max(period_to) into d from crm_storage_invoices where account_id = a.id and status <> 'Void' and coalesce(kind,'monthly') <> 'charges';
  if d is not null then return d; end if;
  if a.next_invoice is not null then
    if a.prepay = 'Pre-Pay' then return a.next_invoice - 1; end if;
    p := date_trunc('month', a.next_invoice)::date;
    p := p + least(anc, extract(day from (p + interval '1 month - 1 day'))::int) - 1;
    if p >= a.next_invoice then
      p := (date_trunc('month', a.next_invoice) - interval '1 month')::date;
      p := p + least(anc, extract(day from (p + interval '1 month - 1 day'))::int) - 1;
    end if;
    return greatest(p, coalesce(a.date_in, p)) - 1;
  end if;
  return coalesce(a.date_in, today) - 1;
end $function$;

/* Pre-Pay is billed on the first day of the period, Post-Pay on the billing day after it */
create or replace function public.crm_storage_next_date(a public.crm_storage_accounts, billed date)
 returns date language sql stable security definer set search_path to 'public'
as $function$
  select case when a.prepay = 'Pre-Pay' then billed + 1 else crm_storage_day_after(billed + 1, crm_storage_anchor(a)) end $function$;

/* ---------- discounts and tax ---------- */
create or replace function public.crm_storage_disc_rule(nm text)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare x jsonb; rec boolean; r jsonb;
begin
  if coalesce(nm,'') in ('','Credit') then return null; end if;
  select z into x from jsonb_array_elements(crm_storage_cfg_list('storage-discounts','/settings/storage-discounts')) z where lower(trim(z->>'name')) = lower(trim(nm)) limit 1;
  if x is null then
    if nm = 'First Month 50% off' then return jsonb_build_object('type','pct','amount',0.5,'scope','storage','first',true,'months',1); end if;
    return null;
  end if;
  rec := x->>'storageDiscountType' = 'Recurring';
  r := jsonb_build_object('type',case when x->>'discountAmountType' = 'Fixed' then 'fixed' else 'pct' end,
    'amount',coalesce(nullif(x->>'amount','')::numeric,0),
    'scope',case when x->>'discountAppliesTo' = 'MonthlyRecurringStorageOnly' then 'storage' else 'all' end,
    'months',case when not rec then 1 when coalesce((x->>'runPerpetually')::boolean,false) or coalesce(nullif(x->>'occurrences','')::int,0) <= 0 then null else (x->>'occurrences')::int end);
  /* this one always came off the storage, valuation and oversized lines of the first invoice only; kept that way */
  if nm = 'First Month 50% off' then r := r || '{"scope":"storage","first":true,"months":1}'::jsonb; end if;
  return r;
end $function$;

/* gives every discount on an account its rule, so a later change in Settings does not change this customer */
create or replace function public.crm_storage_disc_fill(l jsonb)
 returns jsonb language sql stable security definer set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(case when d ? 'rule' or d->>'kind' = 'Credit' or r is null then d
           else d || jsonb_build_object('rule',r) || case when r->>'months' is not null then jsonb_build_object('left',(r->>'months')::int) else '{}'::jsonb end end order by i),'[]')
    from jsonb_array_elements(case when jsonb_typeof(l) = 'array' then l else '[]'::jsonb end) with ordinality t(d,i), lateral (select crm_storage_disc_rule(d->>'kind') r) q $function$;

create or replace function public.crm_storage_warehouse_tax(p_warehouse text)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare w text; t jsonb;
begin
  select x->>'id' into w from jsonb_array_elements(crm_storage_cfg_list('warehouses','/settings/warehouses')) x
   order by (lower(trim(x->>'name')) = lower(trim(coalesce(p_warehouse,'')))) desc nulls last, coalesce((x->>'isDefault')::boolean,false) desc limit 1;
  if w is null then return '{"rate":0,"types":[]}'::jsonb; end if;
  t := coalesce((select value->w from crm_settings where key = 'smx:storage/warehouse-tax'), (select data->'warehouseTax'->w from sm_reference where kind='sms' and key='storage:rates'), '{}'::jsonb);
  return jsonb_build_object('rate',coalesce(nullif(t->>'salesTaxRate','')::numeric,0),'types',coalesce(t->'taxedCharges','[]'::jsonb));
end $function$;

/* Not taxable: none. A rate on the account: every charge at that rate, as before. Otherwise the warehouse rate on the charge types ticked in Settings. */
create or replace function public.crm_storage_tax_rule(a public.crm_storage_accounts)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not coalesce(a.taxable,false) then return '{"rate":0,"types":[]}'::jsonb; end if;
  if coalesce(a.tax_rate,0) > 0 then return jsonb_build_object('rate',a.tax_rate,'all',true,'types','[]'::jsonb); end if;
  return crm_storage_warehouse_tax(a.warehouse);
end $function$;

create or replace function public.crm_storage_taxed(tr jsonb, p_kind text, p_item text, p_type text)
 returns boolean language sql immutable set search_path to 'public'
as $function$
  select coalesce((tr->>'rate')::numeric,0) > 0 and (coalesce((tr->>'all')::boolean,false) or (tr->'types') ? (case
     when p_kind = 'late_fee' then 'Late Fee'
     when p_kind = 'storage' and p_item like 'Oversized:%' then 'OS Item'
     when p_kind = 'storage' then case when p_item like '%Valuation' then 'Valuation ' else 'Monthly ' end || case when p_type ilike 'perm%' then 'Perm' else 'SIT' end
     when p_item in ('Hourly Labor','Monthly Perm','Monthly SIT','Valuation Perm','Valuation SIT','Vault Access','Warehouse Handling') then p_item
     else 'Custom' end)) $function$;

/* ---------- works out an invoice without saving anything ----------
   periods: [{"f":date,"t":date}] of storage days (none for a charges-only invoice). A whole billing month is full price; other periods are days/30. */
create or replace function public.crm_storage_calc(a public.crm_storage_accounts, periods jsonb, one_time jsonb, with_discounts boolean)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare base jsonb := crm_storage_lines(a); tr jsonb := crm_storage_tax_rule(a); rate numeric := coalesce((tr->>'rate')::numeric,0); anc int := crm_storage_anchor(a);
  lines jsonb := '[]'; per jsonb; xv jsonb; d jsonb; r jsonb; f date; t date; days int; part boolean; many boolean := jsonb_array_length(periods) > 1;
  sub numeric; gross numeric; stor numeric; room numeric; stor_room numeric; amt numeric; tx numeric; tb numeric; bs numeric; taxable numeric; tax numeric := 0; disc numeric := 0; credit numeric := 0;
  keep jsonb := '[]'; took jsonb := '[]'; first boolean; lft int; prorated boolean := false;
begin
  first := not exists (select 1 from crm_storage_invoices where account_id = a.id and status <> 'Void' and coalesce(kind,'monthly') <> 'charges');
  for per in select * from jsonb_array_elements(periods) loop
    f := (per->>'f')::date; t := (per->>'t')::date; days := t - f + 1;
    part := days < 30 and not (crm_storage_day_after(f - 1, anc) = f and crm_storage_day_after(f, anc) = t + 1);
    prorated := prorated or part;
    for xv in select * from jsonb_array_elements(base) loop
      if part then xv := xv || jsonb_build_object('amount',round((xv->>'amount')::numeric*days/30,2)); end if;
      if part or many then xv := xv || jsonb_build_object('note',to_char(f,'Mon FMDD')||' to '||to_char(t,'Mon FMDD')); end if;
      lines := lines || jsonb_build_array(xv);
    end loop;
  end loop;
  for xv in select * from jsonb_array_elements(coalesce(one_time,'[]')) loop
    lines := lines || jsonb_build_array(xv || jsonb_build_object('amount',round(coalesce((xv->>'units')::numeric,1)*coalesce((xv->>'price')::numeric,0),2),'kind','one_time'));
  end loop;
  if rate > 0 then
    select coalesce(jsonb_agg(case when crm_storage_taxed(tr, x->>'kind', x->>'item', a.storage_type) then x || '{"tx":true}'::jsonb else x end order by i),'[]') into lines from jsonb_array_elements(lines) with ordinality z(x,i);
  end if;
  select coalesce(sum((x->>'amount')::numeric),0), coalesce(sum((x->>'amount')::numeric) filter (where x->>'kind'='storage'),0),
         coalesce(sum((x->>'amount')::numeric) filter (where (x->>'tx')::boolean),0) into sub, stor, taxable from jsonb_array_elements(lines) x;
  gross := sub; room := greatest(sub,0); stor_room := greatest(stor,0);
  if with_discounts then
    /* discounts first, whatever order they were added in */
    for d in select x from jsonb_array_elements(a.discounts) with ordinality z(x,i) where x->>'kind' is distinct from 'Credit' order by i loop
      r := coalesce(d->'rule', crm_storage_disc_rule(d->>'kind'));
      if r is null or (coalesce((r->>'first')::boolean,false) and not first) then keep := keep || jsonb_build_array(d); continue; end if;
      bs := case when r->>'scope' = 'storage' then stor else gross end;
      amt := case when r->>'type' = 'fixed' then (r->>'amount')::numeric else round(bs*(r->>'amount')::numeric,2) end;
      amt := least(greatest(amt,0), room, case when r->>'scope' = 'storage' then stor_room else room end);
      if amt <= 0 then keep := keep || jsonb_build_array(d); continue; end if;
      room := room - amt; stor_room := least(stor_room - case when r->>'scope' = 'storage' then amt else 0 end, room); disc := disc + amt;
      select coalesce(sum((x->>'amount')::numeric),0) into tb from jsonb_array_elements(lines) x where (x->>'tx')::boolean and (r->>'scope' = 'all' or x->>'kind' = 'storage') and x->>'kind' <> 'discount';
      tx := case when bs > 0 then round(amt*tb/bs,2) else 0 end; taxable := taxable - tx;
      lines := lines || jsonb_build_array(jsonb_build_object('item',d->>'kind','units',1,'price',-amt,'amount',-amt,'kind','discount') || case when tx <> 0 then jsonb_build_object('txa',-tx) else '{}'::jsonb end);
      took := took || jsonb_build_array(jsonb_build_object('kind',d->>'kind','rule',r));
      if r->>'months' is not null then
        lft := coalesce((d->>'left')::int,(r->>'months')::int) - 1;
        if lft > 0 then keep := keep || jsonb_build_array(d || jsonb_build_object('rule',r,'left',lft)); end if;
      else keep := keep || jsonb_build_array(d || jsonb_build_object('rule',r)); end if;
    end loop;
    /* then credits: only what fits is used, the rest stays for the next invoice */
    for d in select x from jsonb_array_elements(a.discounts) with ordinality z(x,i) where x->>'kind' = 'Credit' order by i loop
      amt := least(coalesce((d->>'amount')::numeric,0), room);
      if amt > 0 then
        tx := case when room > 0 then round(amt*greatest(taxable,0)/room,2) else 0 end; taxable := taxable - tx;
        room := room - amt; credit := credit + amt;
        lines := lines || jsonb_build_array(jsonb_build_object('item','Credit','units',1,'price',-amt,'amount',-amt,'kind','discount') || case when tx <> 0 then jsonb_build_object('txa',-tx) else '{}'::jsonb end);
        took := took || jsonb_build_array(jsonb_build_object('kind','Credit','amount',amt));
      end if;
      if coalesce((d->>'amount')::numeric,0) > greatest(amt,0) then keep := keep || jsonb_build_array(d || jsonb_build_object('amount',(d->>'amount')::numeric - greatest(amt,0))); end if;
    end loop;
  else keep := a.discounts; end if;
  if rate > 0 then
    tax := round(greatest(taxable,0)*rate/100,2);
    if tax > 0 then lines := lines || jsonb_build_array(jsonb_build_object('item','Tax ('||trim(to_char(rate,'FM990.999'),'.')||'%)','units',1,'price',tax,'amount',tax,'kind','tax','rate',rate)); end if;
  end if;
  return jsonb_build_object('lines',lines,'sub',sub,'disc',disc,'credit',credit,'tax',tax,'total',round(sub-disc-credit+tax,2),'keep',keep,'took',took,'prorated',prorated,'first',first);
end $function$;

/* saves an invoice from crm_storage_calc. The number is the next free one, even after a void or an import. */
create or replace function public.crm_storage_put(p_acct uuid, c jsonb, p_kind text, p_date date, p_from date, p_to date, p_used jsonb, by_name text)
 returns public.crm_storage_invoices language plpgsql security definer set search_path to 'public'
as $function$
declare no text := (select acct_no from crm_storage_accounts where id = p_acct); n int; tot numeric := (c->>'total')::numeric; inv crm_storage_invoices; today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  select greatest(count(*), coalesce(max(substring(inv_no from '-(\d{1,8})$')::int),0)) + 1 into n from crm_storage_invoices where account_id = p_acct;
  while exists (select 1 from crm_storage_invoices where inv_no = no||'-'||lpad(n::text,4,'0')) loop n := n + 1; end loop;
  insert into crm_storage_invoices(inv_no,account_id,invoiced,due,period_from,period_to,status,amount,balance,lines,kind,used,paid_on)
    /* the days to pay count from the day the invoice is really made, so a late-made invoice is not overdue at once */
    values (no||'-'||lpad(n::text,4,'0'), p_acct, p_date, greatest(p_date,today) + 10, p_from, p_to,
            case when tot <= 0 then 'Paid' else 'Unpaid' end, tot, greatest(tot,0), c->'lines', p_kind, p_used, case when tot <= 0 then p_date end)
    returning * into inv;
  update crm_storage_accounts set updated_at = now(),
    audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',by_name,'text',case p_kind when 'final' then 'Final invoice ' else 'Invoice ' end||inv.inv_no||' created for $'||to_char(tot,'FM999,999,990.00')))
   where id = p_acct;
  return inv;
end $function$;

/* ---------- the monthly invoice ---------- */
create or replace function public.crm_storage_bill_core(p_id uuid, by_name text DEFAULT 'System'::text, force_now boolean DEFAULT false)
 returns jsonb language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
declare a crm_storage_accounts; bt date; pf date; pt date; c jsonb; inv crm_storage_invoices; today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  select * into a from crm_storage_accounts where id = p_id for update;
  if not found or a.status <> 'Active' then return null; end if;
  if not force_now and (a.next_invoice is null or a.next_invoice > today) then return null; end if; /* somebody else has just billed it */
  bt := crm_storage_billed_to(a);
  pf := bt + 1; pt := crm_storage_day_after(pf, crm_storage_anchor(a)) - 1;
  c := crm_storage_calc(a, jsonb_build_array(jsonb_build_object('f',pf,'t',pt)), a.one_time, true);
  inv := crm_storage_put(a.id, c, 'monthly', case when force_now then today else a.next_invoice end, pf, pt, jsonb_build_object('billed_through',bt,'one_time',a.one_time,'discounts',c->'took'), by_name);
  update crm_storage_accounts set one_time = '[]', discounts = c->'keep', billed_through = pt, next_invoice = crm_storage_next_date(a, pt) where id = a.id;
  return to_jsonb(inv);
end $function$;

/* what the next, the final or the first invoice after a reopening would be. Changes nothing. */
create or replace function public.crm_storage_preview(p_id uuid, p_mode text, p_day date)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare a crm_storage_accounts; bt date; pf date; pt date; pers jsonb := '[]'; c jsonb; today date := (now() at time zone 'America/Los_Angeles')::date; d date := coalesce(p_day, today); n int := 0;
begin
  select * into a from crm_storage_accounts where id = p_id; if not found then raise exception 'Storage account not found'; end if;
  bt := crm_storage_billed_to(a);
  if p_mode = 'reopen' then
    if p_day is not null or a.billed_through is null or (a.closed_at at time zone 'America/Los_Angeles')::date is distinct from today then bt := greatest(bt, d - 1); end if;
  end if;
  if p_mode = 'final' then
    pf := bt + 1;
    while pf <= d and n < 60 loop
      pt := least(crm_storage_day_after(pf, crm_storage_anchor(a)) - 1, d);
      pers := pers || jsonb_build_array(jsonb_build_object('f',pf,'t',pt)); pf := pt + 1; n := n + 1;
    end loop;
    c := case when jsonb_array_length(pers) > 0 then crm_storage_calc(a, pers, a.one_time, true) else crm_storage_calc(a, '[]', a.one_time, false) end;
    pf := bt + 1; pt := case when jsonb_array_length(pers) > 0 then d end;
  else
    pf := bt + 1; pt := crm_storage_day_after(pf, crm_storage_anchor(a)) - 1; pers := jsonb_build_array(jsonb_build_object('f',pf,'t',pt));
    c := crm_storage_calc(a, pers, a.one_time, true);
  end if;
  return (c - 'keep' - 'took') || jsonb_build_object('billed_through',bt,'from',pf,'to',pt,'periods',pers,'has_lines',jsonb_array_length(c->'lines') > 0,
    'next_invoice',case when p_mode <> 'final' then crm_storage_next_date(a, bt) end, 'after',case when p_mode <> 'final' then crm_storage_next_date(a, pt) end, 'prepay',a.prepay,
    'balance',(select coalesce(sum(balance),0) from crm_storage_invoices where account_id = a.id and status = 'Unpaid'),
    'unused',(select coalesce(sum(unapplied),0) from crm_storage_payments where account_id = a.id and status = 'Successful' and kind in ('Payment','Credit')),
    'releases',(select count(*) from crm_storage_releases where account_id = a.id and status in ('New','Scheduled','Requested','Awaiting Review','In Progress')));
end $function$;

create or replace function public.crm_storage_bill_final(p_id uuid, by_name text, p_day date)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare a crm_storage_accounts; bt date; v jsonb; c jsonb; inv crm_storage_invoices; today date := (now() at time zone 'America/Los_Angeles')::date; d date := coalesce(p_day, today); n int;
begin
  select * into a from crm_storage_accounts where id = p_id for update; if not found then raise exception 'Storage account not found'; end if;
  if a.status <> 'Active' then raise exception 'Only an active account can be billed. Reopen it first.'; end if;
  bt := crm_storage_billed_to(a); v := crm_storage_preview(p_id, 'final', d); n := jsonb_array_length(v->'periods');
  if n >= 60 then raise exception 'More than 60 months are unbilled. Check the move in date first.'; end if;
  if not (v->>'has_lines')::boolean then raise exception 'There is nothing left to bill.'; end if;
  c := crm_storage_calc(a, v->'periods', a.one_time, n > 0);
  inv := crm_storage_put(a.id, c, case when n > 0 then 'final' else 'charges' end, today, case when n > 0 then bt + 1 end, case when n > 0 then d end,
           jsonb_build_object('one_time',a.one_time,'discounts',c->'took') || case when n > 0 then jsonb_build_object('billed_through',bt) else '{}'::jsonb end, by_name);
  update crm_storage_accounts set one_time = '[]', discounts = c->'keep' where id = a.id;
  if n > 0 then update crm_storage_accounts set billed_through = d, next_invoice = crm_storage_next_date(a, d) where id = a.id; end if;
  return crm_storage_use_unused(inv.id);
end $function$;

/* Invoice Now: only the ticked one-time charges. The monthly date is left alone. items: [{idx,item,units,price}] as shown on the screen */
create or replace function public.crm_storage_bill_charges(p_id uuid, by_name text, items jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare a crm_storage_accounts; x jsonb; y jsonb; pick jsonb := '[]'; ids int[] := '{}'; c jsonb; inv crm_storage_invoices; today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  select * into a from crm_storage_accounts where id = p_id for update; if not found then raise exception 'Storage account not found'; end if;
  for x in select * from jsonb_array_elements(case when jsonb_typeof(items) = 'array' then items else '[]'::jsonb end) loop
    y := a.one_time->((x->>'idx')::int);
    if y is null or (x->>'idx')::int < 0 or (x->>'idx')::int = any(ids) or y->>'item' is distinct from x->>'item' or coalesce((y->>'price')::numeric,0) <> coalesce((x->>'price')::numeric,0)
       or coalesce((y->>'units')::numeric,1) <> coalesce((x->>'units')::numeric,1) then raise exception 'The charges on this account have changed. Open the account again and tick them once more.'; end if;
    pick := pick || jsonb_build_array(y); ids := ids || (x->>'idx')::int;
  end loop;
  if jsonb_array_length(pick) = 0 then raise exception 'Tick the charges to invoice.'; end if;
  c := crm_storage_calc(a, '[]', pick, false);
  inv := crm_storage_put(a.id, c, 'charges', today, null, null, jsonb_build_object('one_time',pick), by_name);
  update crm_storage_accounts set one_time = (select coalesce(jsonb_agg(e order by i),'[]') from jsonb_array_elements(a.one_time) with ordinality t(e,i) where not (i-1)::int = any(ids)) where id = a.id;
  return crm_storage_use_unused(inv.id);
end $function$;

/* ---------- payments to invoices ---------- */
/* an open Stripe payment page still asks for the old amount: close it when the invoice changes */
create or replace function public.crm_storage_link_expire(p_inv uuid)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare s record;
begin
  for s in select id from crm_storage_stripe where invoice_id = p_inv and status = 'open' and created_at > now() - interval '25 hours' loop
    /* when Stripe says no, the page may just have been paid: it stays open here and the sync finds the payment */
    begin perform crm_stripe_call('POST','checkout/sessions/'||s.id||'/expire',''); update crm_storage_stripe set status = 'expired' where id = s.id;
    exception when others then null; end;
  end loop;
end $function$;

/* uses the unused part of a payment or credit on open invoices: the named ones first, then (unless p_only) the oldest. Returns what is still unused. */
create or replace function public.crm_storage_apply_pay(p_pay uuid, p_invs uuid[] default null, p_only boolean default false)
 returns numeric language plpgsql security definer set search_path to 'public'
as $function$
declare pay crm_storage_payments; i record; lft numeric; take numeric; today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  select * into pay from crm_storage_payments where id = p_pay for update; if not found then return 0; end if;
  lft := coalesce(pay.unapplied,0);
  for i in select id, balance from crm_storage_invoices where account_id = pay.account_id and status = 'Unpaid' and balance > 0 and (not p_only or id = any(p_invs))
            order by array_position(p_invs, id) nulls last, invoiced, inv_no for update loop
    exit when lft <= 0;
    take := least(lft, i.balance);
    update crm_storage_invoices set balance = balance - take, status = case when balance - take <= 0.004 then 'Paid' else status end,
      paid_on = case when balance - take <= 0.004 then today else paid_on end where id = i.id;
    insert into crm_storage_applied(payment_id,invoice_id,amount) values (pay.id,i.id,take)
      on conflict (payment_id,invoice_id) do update set amount = crm_storage_applied.amount + excluded.amount;
    lft := lft - take;
    perform crm_storage_link_expire(i.id);
  end loop;
  update crm_storage_payments set unapplied = lft where id = pay.id;
  return lft;
end $function$;

/* takes up to p_max of a payment off its invoices (newest use first); those invoices are owed again. Returns the amount taken off. */
create or replace function public.crm_storage_unapply(p_pay uuid, p_max numeric)
 returns numeric language plpgsql security definer set search_path to 'public'
as $function$
declare l record; lft numeric := p_max; take numeric; today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  for l in select x.id, x.amount, x.invoice_id from crm_storage_applied x join crm_storage_invoices i on i.id = x.invoice_id where x.payment_id = p_pay and i.status <> 'Void' order by x.created_at desc loop
    exit when lft <= 0;
    take := least(l.amount, lft);
    /* an invoice that was paid and is owed again gets new days to pay */
    update crm_storage_invoices set balance = balance + take, due = case when status = 'Paid' then greatest(due, today + 10) else due end, status = 'Unpaid', paid_on = null where id = l.invoice_id;
    if take >= l.amount then delete from crm_storage_applied where id = l.id; else update crm_storage_applied set amount = amount - take where id = l.id; end if;
    perform crm_storage_link_expire(l.invoice_id);
    lft := lft - take;
  end loop;
  return p_max - lft;
end $function$;

/* gives money on an invoice back to its payments as unused, newest first. Never more than the payment still holds after refunds. */
create or replace function public.crm_storage_free(p_inv uuid, p_max numeric default null)
 returns numeric language plpgsql security definer set search_path to 'public'
as $function$
declare l record; lft numeric := coalesce(p_max, 1e12); take numeric; ok numeric; back numeric := 0;
begin
  for l in select x.id, x.amount, x.payment_id from crm_storage_applied x where x.invoice_id = p_inv order by x.created_at desc loop
    exit when lft <= 0;
    take := least(l.amount, lft);
    select greatest(0, p.amount - least(coalesce(p.refunded,0), p.amount) - coalesce(p.unapplied,0)
             - (select coalesce(sum(o.amount),0) from crm_storage_applied o where o.payment_id = p.id) + take) into ok from crm_storage_payments p where p.id = l.payment_id;
    ok := least(take, ok);
    update crm_storage_payments set unapplied = coalesce(unapplied,0) + ok where id = l.payment_id;
    if take >= l.amount then delete from crm_storage_applied where id = l.id; else update crm_storage_applied set amount = amount - take where id = l.id; end if;
    lft := lft - take; back := back + ok;
  end loop;
  return back;
end $function$;

create or replace function public.crm_storage_use_unused(p_inv uuid)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare i crm_storage_invoices; was numeric; pay record;
begin
  select * into i from crm_storage_invoices where id = p_inv; was := i.balance;
  if was > 0 and coalesce((select (value->>'auto_apply')::boolean from crm_settings where key='storage'),false) then
    for pay in select id from crm_storage_payments where account_id = i.account_id and kind in ('Payment','Credit') and status = 'Successful' and unapplied > 0 order by created_at loop
      perform crm_storage_apply_pay(pay.id, array[p_inv], true);
    end loop;
    select * into i from crm_storage_invoices where id = p_inv;
    if i.balance < was then
      update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by','System','text','$'||to_char(was - i.balance,'FM999,990.00')||' of unused payments applied to invoice '||i.inv_no)) where id = i.account_id;
    end if;
  end if;
  return to_jsonb(i);
end $function$;

create or replace function public.crm_storage_bill(p_id uuid, by_name text DEFAULT 'System'::text, force_now boolean DEFAULT false)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare inv jsonb;
begin
  inv := crm_storage_bill_core(p_id, by_name, force_now);
  if inv is null then return null; end if;
  return crm_storage_use_unused((inv->>'id')::uuid);
end $function$;

/* ---------- void and edit ---------- */
create or replace function public.crm_storage_void(p_inv uuid, by_name text, rebill boolean)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare i crm_storage_invoices; a crm_storage_accounts; back numeric; d jsonb; ds jsonb; ix int; nx date; again boolean := false; later boolean := false; bt date;
begin
  select * into i from crm_storage_invoices where id = p_inv;
  if not found then raise exception 'Invoice not found'; end if;
  select * into a from crm_storage_accounts where id = i.account_id for update;
  select * into i from crm_storage_invoices where id = p_inv for update;
  if i.status <> 'Unpaid' then raise exception 'Only unpaid invoices can be voided.'; end if;
  back := crm_storage_free(i.id);
  update crm_storage_invoices set status = 'Void', balance = 0, todo = null where id = i.id;
  perform crm_storage_link_expire(i.id);
  ds := a.discounts;
  for d in select * from jsonb_array_elements(coalesce(i.used->'discounts','[]')) loop
    if d->>'kind' = 'Credit' then ds := ds || jsonb_build_array(d); continue; end if;
    select z.n - 1 into ix from jsonb_array_elements(ds) with ordinality z(x,n) where z.x->>'kind' = d->>'kind' limit 1;
    if ix is not null then
      if ds->ix ? 'left' then ds := jsonb_set(ds, array[ix::text,'left'], to_jsonb((ds->ix->>'left')::int + 1)); end if;
    elsif d->'rule'->>'months' is not null then ds := ds || jsonb_build_array(d || '{"left":1}'::jsonb); end if;
  end loop;
  nx := a.next_invoice; bt := a.billed_through;
  if i.used ? 'billed_through' then
    later := i.period_to is distinct from a.billed_through;
    if rebill and not later then bt := (i.used->>'billed_through')::date; again := true; if a.status = 'Active' then nx := crm_storage_next_date(a, bt); end if; end if;
  end if;
  update crm_storage_accounts set one_time = coalesce(i.used->'one_time','[]') || a.one_time, discounts = ds, billed_through = bt, next_invoice = nx,
    audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',by_name,'text','Invoice '||i.inv_no||' voided.'||case when back > 0 then ' $'||to_char(back,'FM999,990.00')||' paid on it is unused money again.' else '' end
      ||case when again then ' Its days will be billed again.' when i.used ? 'billed_through' then ' Its days will not be billed again.' else '' end)) where id = a.id;
  return jsonb_build_object('ok',true,'returned',back,'rebill',again,'later',later and rebill,'next_invoice',nx);
end $function$;

/* lines: the whole new list. A line that only moved keeps its amount; one with other units or price is units x price. Tax is worked out again. */
create or replace function public.crm_storage_edit(p_inv uuid, by_name text, p_lines jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare i crm_storage_invoices; a crm_storage_accounts; tr jsonb; x jsonb; o jsonb; ln jsonb := '[]'; rate numeric; tb numeric; tax numeric := 0; tot numeric; paid numeric; back numeric := 0; u numeric; pr numeric; oldamt numeric; bal numeric; k text;
begin
  select * into i from crm_storage_invoices where id = p_inv; if not found then raise exception 'Invoice not found'; end if;
  select * into a from crm_storage_accounts where id = i.account_id for update;
  select * into i from crm_storage_invoices where id = p_inv for update;
  if i.status <> 'Unpaid' then raise exception 'Only unpaid invoices can be changed.'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'No lines were sent.'; end if;
  tr := crm_storage_tax_rule(a);
  rate := (select (l->>'rate')::numeric from jsonb_array_elements(i.lines) l where l->>'kind' = 'tax' and l ? 'rate' limit 1);
  for x in select * from jsonb_array_elements(p_lines) loop
    o := case when (x->>'i') ~ '^\d+$' then i.lines->((x->>'i')::int) end;
    if coalesce(o->>'kind',x->>'kind','') = 'tax' and coalesce(rate,0) > 0 then continue; end if;
    if nullif(trim(x->>'item'),'') is null then raise exception 'Every line needs a name.'; end if;
    u := coalesce(nullif(x->>'units','')::numeric,1); pr := coalesce(nullif(x->>'price','')::numeric,0); k := coalesce(o->>'kind','one_time');
    if o is not null and coalesce((o->>'units')::numeric,1) = u and coalesce((o->>'price')::numeric,(o->>'amount')::numeric) = pr then ln := ln || jsonb_build_array(o || jsonb_build_object('item',trim(x->>'item')));
    else
      oldamt := (o->>'amount')::numeric;
      if o is not null then
        o := o || jsonb_build_object('item',trim(x->>'item'),'units',u,'price',pr,'amount',round(u*pr,2));
        if o ? 'txa' then o := o || jsonb_build_object('txa',case when coalesce(oldamt,0) = 0 then 0 else round((o->>'txa')::numeric*round(u*pr,2)/oldamt,2) end); end if;
      else
        o := jsonb_build_object('item',trim(x->>'item'),'units',u,'price',pr,'amount',round(u*pr,2),'kind',k);
        if coalesce(rate,0) > 0 and crm_storage_taxed(tr, k, trim(x->>'item'), a.storage_type) then o := o || '{"tx":true}'::jsonb; end if;
      end if;
      ln := ln || jsonb_build_array(o);
    end if;
  end loop;
  if coalesce(rate,0) > 0 then
    select coalesce(sum(case when (l->>'tx')::boolean then (l->>'amount')::numeric else coalesce((l->>'txa')::numeric,0) end),0) into tb from jsonb_array_elements(ln) l;
    tax := round(greatest(tb,0)*rate/100,2);
    if tax > 0 then ln := ln || jsonb_build_array(jsonb_build_object('item','Tax ('||trim(to_char(rate,'FM990.999'),'.')||'%)','units',1,'price',tax,'amount',tax,'kind','tax','rate',rate)); end if;
  end if;
  if jsonb_array_length(ln) = 0 then raise exception 'An invoice needs at least one line. Use Void to cancel it.'; end if;
  tot := round((select sum((l->>'amount')::numeric) from jsonb_array_elements(ln) l),2);
  if tot < 0 then raise exception 'The total can''t be below $0.'; end if;
  paid := i.amount - i.balance; bal := tot - paid;
  if bal < -0.004 then
    if (select coalesce(sum(amount),0) from crm_storage_applied where invoice_id = i.id) < -bal - 0.004 then raise exception 'The total can''t be less than the $% already paid.', to_char(paid,'FM999,990.00'); end if;
    back := crm_storage_free(i.id, -bal); bal := 0;
  end if;
  bal := greatest(bal,0);
  update crm_storage_invoices set lines = ln, amount = tot, balance = bal, status = case when bal <= 0.004 then 'Paid' else 'Unpaid' end,
    paid_on = case when bal <= 0.004 then (now() at time zone 'America/Los_Angeles')::date end,
    used = case when used is null then null else used || jsonb_build_object('one_time',(select coalesce(jsonb_agg(jsonb_build_object('item',l->>'item','units',coalesce((l->>'units')::numeric,1),'price',coalesce((l->>'price')::numeric,0))),'[]') from jsonb_array_elements(ln) l where l->>'kind' = 'one_time')) end
   where id = i.id;
  if tot <> i.amount then perform crm_storage_link_expire(i.id); end if;
  update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',by_name,'text','Invoice '||i.inv_no||' changed: $'||to_char(i.amount,'FM999,990.00')||' > $'||to_char(tot,'FM999,990.00')||case when back > 0 then '. $'||to_char(back,'FM999,990.00')||' is unused money now' else '' end)) where id = a.id;
  return jsonb_build_object('ok',true,'amount',tot,'balance',bal,'returned',back);
end $function$;

/* ---------- the card ---------- */
/* A charge can reach Stripe while our database gives up before saving it. Before charging again, look for such a payment and record it instead. */
create or replace function public.crm_storage_lost_charge(p_acct uuid, by_name text)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare a crm_storage_accounts; j jsonb; x jsonb; base numeric; fee numeric; v_inv uuid; pid uuid; res jsonb;
begin
  select * into a from crm_storage_accounts where id = p_acct;
  if a.stripe_customer is null then return null; end if;
  j := crm_stripe_call('GET','payment_intents?customer='||a.stripe_customer||'&limit=20&expand%5B%5D=data.latest_charge');
  for x in select * from jsonb_array_elements(coalesce(j->'data','[]')) loop
    continue when x->>'status' is distinct from 'succeeded' or x#>>'{metadata,src}' is distinct from 'crm_charge' or x#>>'{metadata,storage_account_id}' is distinct from a.id::text;
    continue when coalesce((x#>>'{latest_charge,amount_refunded}')::numeric,0) > 0;
    continue when exists (select 1 from crm_storage_payments where account_id = a.id and status <> 'Failed' and description like '%'||(x->>'id')||'%');
    base := round((x#>>'{metadata,base}')::numeric/100,2); fee := round((x->>'amount')::numeric/100,2) - base;
    v_inv := (select id from crm_storage_invoices where id::text = x#>>'{metadata,invoice_id}');
    insert into crm_storage_payments(account_id,invoice_id,kind,description,status,amount,unapplied,fee,created_by)
      values (a.id,v_inv,'Payment','Credit Card - '||coalesce(a.card_on_file,'card')||case when fee > 0 then ' (+$'||to_char(fee,'FM999,990.00')||' card fee)' else '' end||' · '||(x->>'id'),'Successful',base,base,fee,by_name) returning id into pid;
    perform crm_storage_apply_pay(pid, array_remove(array[v_inv],null));
    update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by','Stripe','text','Found a card payment of $'||to_char(base+fee,'FM999,990.00')||' that Stripe had taken but the CRM had not saved ('||(x->>'id')||'). Recorded, not charged again.')) where id = a.id;
    res := jsonb_build_object('ok',true,'amount',base+fee,'fee',fee,'id',x->>'id','recovered',true,'invoice_id',v_inv);
  end loop;
  return res;
end $function$;

create or replace function public.crm_storage_charge(p_acct uuid, p_inv uuid, by_name text)
 returns jsonb language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
declare a crm_storage_accounts; amt numeric; fee numeric; pct numeric := coalesce((select (value->>'card_fee_pct')::numeric from crm_settings where key='storage'),0); j jsonb; lost jsonb; descr text; err text; pid uuid; tries int; card text;
begin
  select * into a from crm_storage_accounts where id = p_acct for update; /* two people pressing Charge: the second one waits and then finds nothing to charge */
  if a.stripe_pm is null or a.stripe_customer is null then raise exception 'No card is saved through Stripe for this account yet. Use "Add card" first.'; end if;
  if a.waive_card_fee then pct := 0; end if;
  if p_inv is not null then select balance, 'Storage invoice '||inv_no into amt, descr from crm_storage_invoices where id = p_inv and account_id = a.id and status='Unpaid';
  else select coalesce(sum(balance),0), 'Storage account '||a.acct_no||' balance' into amt, descr from crm_storage_invoices where account_id = a.id and status='Unpaid'; end if;
  if coalesce(amt,0) < 0.5 then raise exception 'Nothing to charge.'; end if;
  begin lost := crm_storage_lost_charge(a.id, by_name);
  exception when others then return jsonb_build_object('ok',false,'unreached',true,'error','Stripe did not answer, so the card was not charged. Try again in a minute. ('||sqlerrm||')'); end;
  if p_inv is not null then update crm_storage_invoices set todo = nullif(todo - 'charge','{}'::jsonb) where id = p_inv and todo ? 'charge'; end if;
  if lost is not null then return lost; end if;
  fee := round(amt*pct/100,2); card := 'Credit Card - '||coalesce(a.card_on_file,'card');
  select count(*) into tries from crm_storage_payments where account_id = a.id;
  begin
    /* the same try always has the same key, so Stripe answers a repeat with the first result instead of charging twice */
    j := crm_stripe_call('POST','payment_intents','amount='||round((amt+fee)*100)::bigint||'&currency=usd&customer='||a.stripe_customer||'&payment_method='||a.stripe_pm
          ||'&off_session=true&confirm=true&description='||urlencode(descr||case when fee>0 then ' + '||pct||'% card fee' else '' end)||'&metadata[storage_account_id]='||a.id
          ||'&metadata[src]=crm_charge&metadata[base]='||round(amt*100)::bigint||case when p_inv is not null then '&metadata[invoice_id]='||p_inv else '' end,
          'crm-storage-'||coalesce(p_inv,a.id)||'-'||round((amt+fee)*100)::bigint||'-'||tries);
  exception when others then
    err := sqlerrm;
    if err not like 'Stripe: %' then /* no answer is not a "no": see if the money was taken */
      begin lost := crm_storage_lost_charge(a.id, by_name); exception when others then lost := null; end;
      if lost is not null then return lost; end if;
      err := 'No answer from Stripe ('||err||')';
    end if;
    insert into crm_storage_payments(account_id,invoice_id,kind,description,status,amount,unapplied,fee,created_by)
      values (a.id,p_inv,'Payment',card||' · '||err,'Failed',amt,0,fee,by_name);
    update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',by_name,'text','Card charge of $'||to_char(amt+fee,'FM999,990.00')||' failed: '||err)) where id = a.id;
    return jsonb_build_object('ok',false,'error',err);
  end;
  if j->>'status' <> 'succeeded' then
    insert into crm_storage_payments(account_id,invoice_id,kind,description,status,amount,unapplied,fee,created_by)
      values (a.id,p_inv,'Payment',card||' · '||(j->>'id')||' ('||(j->>'status')||')','Failed',amt,0,fee,by_name);
    return jsonb_build_object('ok',false,'error','Stripe says: '||(j->>'status'));
  end if;
  insert into crm_storage_payments(account_id,invoice_id,kind,description,status,amount,unapplied,fee,created_by)
    values (a.id,p_inv,'Payment',card||case when fee > 0 then ' (+$'||to_char(fee,'FM999,990.00')||' card fee)' else '' end||' · '||(j->>'id'),'Successful',amt,amt,fee,by_name) returning id into pid;
  perform crm_storage_apply_pay(pid, array_remove(array[p_inv],null));
  update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',by_name,'text','Card charged $'||to_char(amt+fee,'FM999,990.00')||case when fee>0 then ' ($'||to_char(amt,'FM999,990.00')||' + $'||to_char(fee,'FM999,990.00')||' card fee)' else '' end||' ('||(j->>'id')||')')) where id = a.id;
  return jsonb_build_object('ok',true,'amount',amt+fee,'fee',fee,'id',j->>'id','livemode',(j->>'livemode')::boolean);
end $function$;

create or replace function public.crm_storage_refund(p_pay uuid, amt numeric, reopen boolean, by_name text)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare pay crm_storage_payments; pi text; mx numeric; j jsonb; part numeric; u numeric; back numeric := 0;
begin
  select * into pay from crm_storage_payments where id = p_pay for update;
  if not found or pay.kind <> 'Payment' or pay.status not in ('Successful','Refunded') then raise exception 'Only a successful card payment can be refunded.'; end if;
  pi := substring(pay.description from 'pi_[A-Za-z0-9]+');
  if pi is null then raise exception 'This payment was not taken by card through the CRM, so there is nothing to send back. Use Add Payment > Refund to record a refund made another way.'; end if;
  mx := pay.amount + coalesce(pay.fee,0) - coalesce(pay.refunded,0);
  amt := round(amt,2);
  if amt is null or amt <= 0 then raise exception 'Enter an amount.'; end if;
  if amt > mx + 0.004 then raise exception 'The most that can be refunded on this payment is $%.', to_char(mx,'FM999,990.00'); end if;
  j := crm_stripe_call('POST','refunds','payment_intent='||pi||'&amount='||round(amt*100)::bigint||'&metadata[storage_account_id]='||pay.account_id,
         'crm-storage-refund-'||pay.id||'-'||round(amt*100)::bigint||'-'||round(coalesce(pay.refunded,0)*100)::bigint);
  if coalesce(j->>'status','') not in ('succeeded','pending') then raise exception 'Stripe did not accept the refund (%).', coalesce(j->>'status','no answer'); end if;
  /* the card fee is given back last; money not used on an invoice goes first */
  part := least(amt, greatest(pay.amount - coalesce(pay.refunded,0),0)); u := least(coalesce(pay.unapplied,0), part);
  update crm_storage_payments set refunded = coalesce(refunded,0)+amt, unapplied = coalesce(unapplied,0) - u, status = case when coalesce(refunded,0)+amt >= amount+coalesce(fee,0)-0.004 then 'Refunded' else status end where id = pay.id;
  insert into crm_storage_payments(account_id,invoice_id,kind,description,status,amount,unapplied,created_by)
    values (pay.account_id,pay.invoice_id,'Refund','Refund to card · '||(j->>'id'),'Refunded',amt,0,by_name);
  if reopen and part - u > 0 then
    if exists (select 1 from crm_storage_applied where payment_id = pay.id) then back := crm_storage_unapply(pay.id, part - u);
    elsif pay.invoice_id is not null then /* a payment from before the CRM kept what it paid */
      update crm_storage_invoices set balance = least(amount, balance + part - u), status='Unpaid', paid_on=null, due = greatest(due,(now() at time zone 'America/Los_Angeles')::date + 10) where id = pay.invoice_id and status <> 'Void';
      if found then back := part - u; end if;
    end if;
  end if;
  update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',by_name,'text','Refunded $'||to_char(amt,'FM999,990.00')||' to the card ('||(j->>'id')||')'||case when back > 0 then '; $'||to_char(back,'FM999,990.00')||' put back on the invoice' else '' end)) where id = pay.account_id;
  return jsonb_build_object('ok',true,'id',j->>'id','amount',amt,'unused_used',u,'reopened',back);
end $function$;

/* ---------- the nightly run ---------- */
create or replace function public.crm_storage_night_bill(p_acct uuid, by_name text default 'Auto billing')
 returns uuid language plpgsql security definer set search_path to 'public'
as $function$
declare a crm_storage_accounts; inv jsonb;
begin
  inv := crm_storage_bill(p_acct, by_name);
  if inv is null then return null; end if;
  select * into a from crm_storage_accounts where id = p_acct;
  update crm_storage_invoices set todo = nullif(jsonb_strip_nulls(jsonb_build_object('charge',case when a.auto_collect and a.stripe_pm is not null and balance > 0 then true end,'send',case when a.auto_send and coalesce(a.email,'') <> '' then true end)),'{}'::jsonb) where id = (inv->>'id')::uuid;
  return (inv->>'id')::uuid;
end $function$;

create or replace function public.crm_storage_night_charge(p_inv uuid)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare i crm_storage_invoices; a crm_storage_accounts; r jsonb;
begin
  select * into i from crm_storage_invoices where id = p_inv;
  if not coalesce(i.todo ? 'charge',false) then return; end if;
  select * into a from crm_storage_accounts where id = i.account_id;
  if i.status = 'Unpaid' and i.balance >= 0.5 and a.auto_collect and a.stripe_pm is not null and i.created_at > now() - interval '3 days' then
    begin r := crm_storage_charge(a.id, i.id, 'Auto-collection'); exception when others then perform crm_srv_err('crm_storage_night_charge', sqlerrm, i.inv_no); end;
    if coalesce((r->>'unreached')::boolean,false) then perform crm_srv_err('crm_storage_night_charge', r->>'error', i.inv_no); return; end if; /* never charged: the next run tries, for 3 days */
  end if;
  update crm_storage_invoices set todo = nullif(todo - 'charge','{}'::jsonb) where id = i.id;
end $function$;

create or replace function public.crm_storage_night_send(p_inv uuid)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare i crm_storage_invoices; r jsonb;
begin
  select * into i from crm_storage_invoices where id = p_inv;
  if not coalesce(i.todo ? 'send',false) then return; end if;
  update crm_storage_invoices set todo = nullif(todo - 'send','{}'::jsonb) where id = i.id;
  if i.status = 'Void' or i.last_sent is not null or not exists (select 1 from crm_storage_accounts where id = i.account_id and auto_send) then return; end if;
  begin r := crm_storage_send(i.id, 'Auto billing');
    if not coalesce((r->>'ok')::boolean,false) then perform crm_srv_err('crm_storage_night_send', coalesce(r->>'error','The email did not send'), i.inv_no); end if;
  exception when others then perform crm_srv_err('crm_storage_night_send', sqlerrm, i.inv_no); end;
end $function$;

/* called by the timer. Every step is saved before the next one, so nothing that goes wrong later can undo a charge that Stripe already took. */
create or replace procedure public.crm_storage_nightly()
 language plpgsql
as $procedure$
declare ids uuid[]; x uuid;
begin
  ids := array(select id from public.crm_storage_accounts where status = 'Active' and next_invoice <= (now() at time zone 'America/Los_Angeles')::date order by acct_no);
  foreach x in array ids loop
    begin perform public.crm_storage_night_bill(x); exception when others then perform public.crm_srv_err('crm_storage_night_bill', sqlerrm, x::text); end;
    commit;
  end loop;
  ids := array(select id from public.crm_storage_invoices where todo is not null order by created_at);
  foreach x in array ids loop
    begin perform public.crm_storage_night_charge(x); exception when others then perform public.crm_srv_err('crm_storage_night_charge', sqlerrm, x::text); end;
    commit;
    begin perform public.crm_storage_night_send(x); exception when others then perform public.crm_srv_err('crm_storage_night_send', sqlerrm, x::text); end;
    commit;
  end loop;
end $procedure$;

/* the same run in one piece (kept for whoever still calls it): one account's error stays with that account */
create or replace function public.crm_storage_daily()
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare x uuid; n int := 0; today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  for x in select id from crm_storage_accounts where status = 'Active' and next_invoice <= today order by acct_no loop
    begin if crm_storage_night_bill(x) is not null then n := n + 1; end if; exception when others then perform crm_srv_err('crm_storage_night_bill', sqlerrm, x::text); end;
  end loop;
  for x in select id from crm_storage_invoices where todo is not null order by created_at loop
    begin perform crm_storage_night_charge(x); exception when others then perform crm_srv_err('crm_storage_night_charge', sqlerrm, x::text); end;
    begin perform crm_storage_night_send(x); exception when others then perform crm_srv_err('crm_storage_night_send', sqlerrm, x::text); end;
  end loop;
  return n;
end $function$;

create or replace function public.crm_storage_late_fees()
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare st jsonb; flat numeric; pct numeric; days int; r record; fee numeric; tax numeric; tr jsonb; n int := 0; today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  select value into st from crm_settings where key='storage';
  flat := coalesce(nullif(st->>'late_fee','')::numeric,0); pct := coalesce(nullif(st->>'late_fee_pct','')::numeric,0); days := coalesce(nullif(st->>'late_fee_days','')::int,5);
  if flat <= 0 and pct <= 0 then return 0; end if;
  for r in select i.id, i.inv_no, i.balance, i.account_id, a acct from crm_storage_invoices i join crm_storage_accounts a on a.id = i.account_id
            where i.status='Unpaid' and i.balance > 0 and i.late_fee_at is null and i.due + days < today
              /* never before the customer has had the invoice itself for that long */
              and (i.created_at at time zone 'America/Los_Angeles')::date + days < today
              and a.status='Active' and not coalesce(a.waive_late,false) loop
    fee := flat + round(r.balance*pct/100,2);
    continue when fee <= 0;
    tr := crm_storage_tax_rule(r.acct); tax := 0;
    if not coalesce((tr->>'all')::boolean,false) and crm_storage_taxed(tr,'late_fee','Late fee',null) then tax := round(fee*(tr->>'rate')::numeric/100,2); end if;
    update crm_storage_invoices set lines = lines || jsonb_build_array(jsonb_build_object('item','Late fee','units',1,'price',fee,'amount',fee,'kind','late_fee') || case when tax > 0 then '{"tx":true}'::jsonb else '{}'::jsonb end)
        || case when tax > 0 then jsonb_build_array(jsonb_build_object('item','Tax on late fee','units',1,'price',tax,'amount',tax,'kind','tax','rate',(tr->>'rate')::numeric)) else '[]'::jsonb end,
      amount = amount + fee + tax, balance = balance + fee + tax, late_fee_at = today where id = r.id;
    perform crm_storage_link_expire(r.id);
    update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by','System','text','Late fee of $'||to_char(fee,'FM999,990.00')||' added to invoice '||r.inv_no)) where id = r.account_id;
    n := n + 1;
  end loop;
  return n;
end $function$;

/* 1st, 2nd and 3rd reminder for unpaid invoices. Does nothing until "Payment Reminders" is on in Settings > Storage > Common. */
create or replace function public.crm_storage_reminders()
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare com jsonb; wh jsonb; w jsonb; co jsonb; r record; d1 int; d2 int; d3 int; late int; step int; t jsonb; vars jsonb; subj text; msg text; html text; j jsonb; n int := 0; today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  select value into com from crm_settings where key = 'smx:storage/common';
  if coalesce(com->>'sendReminders','') <> 'true' then return 0; end if;
  wh := crm_storage_cfg_list('warehouses','/settings/warehouses'); select value into co from crm_settings where key='company';
  for r in select i.*, a.email, a.customer_name, a.acct_no, a.warehouse from crm_storage_invoices i join crm_storage_accounts a on a.id = i.account_id
            where i.status = 'Unpaid' and i.balance > 0 and i.due < today and i.reminders < 3 and a.status = 'Active' and coalesce(a.email,'') <> '' order by i.due loop
    begin
      select x into w from jsonb_array_elements(wh) x order by (lower(trim(x->>'name')) = lower(trim(coalesce(r.warehouse,'')))) desc nulls last, coalesce((x->>'isDefault')::boolean,false) desc limit 1;
      d1 := nullif(w->>'paymentReminderFirstThresholdInDays','')::int; d2 := nullif(w->>'paymentReminderSecondThresholdInDays','')::int; d3 := nullif(w->>'paymentReminderThirdThresholdInDays','')::int;
      late := today - r.due;
      step := case when d3 > 0 and late >= d3 then 3 when d2 > 0 and late >= d2 then 2 when d1 > 0 and late >= d1 then 1 else 0 end;
      continue when step <= r.reminders;
      vars := jsonb_build_object('first_name',split_part(coalesce(r.customer_name,''),' ',1),'account_no',r.acct_no,'invoice_no',r.inv_no,'amount','$'||to_char(r.balance,'FM999,999,990.00'),
        'due_date',to_char(r.due,'FMMM/FMDD/YYYY'),'days_late',late,'company',coalesce(co->>'name','Elite Furniture Moving'),'phone',coalesce(co->>'phone','(619) 731-0745'));
      t := crm_storage_tpl('reminder', vars);
      subj := coalesce(t->>'subject','Payment reminder – storage invoice '||r.inv_no); 
      msg := coalesce(t->>'html','Hi '||replace(replace(vars->>'first_name','&','&amp;'),'<','&lt;')||', a reminder that your storage invoice '||r.inv_no||' for '||(vars->>'amount')||' was due on '||(vars->>'due_date')||'. If you have already paid, thank you, and please disregard this message.');
      html := '<div style="font-family:Arial,sans-serif;background:#f4f4f4;padding:20px"><div style="max-width:600px;margin:auto;background:#fff;padding:24px;border:1px solid #e5e5e5"><h2 style="margin:0 0 6px;color:#15803d">'||(vars->>'company')||'</h2><p>'||msg||'</p><p style="font-size:16px"><b>Amount due: '||(vars->>'amount')||'</b></p>'
        ||'<p><a href="'||crm_storage_portal_url(r.account_id)||'" style="background:#15803d;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">View and pay invoice</a></p><p>Questions? Call us at '||(vars->>'phone')||' or reply to this email.</p><p style="font-size:12px;color:#777">'||(vars->>'company')||' · '||coalesce(co->>'address','')||'</p></div></div>';
      j := crm_mail_call(jsonb_build_object('to',r.email,'bcc',coalesce(co->>'email','info@elitefurnituremoving.com'),'subject',subj,'html',html,'text',coalesce(t->>'text',regexp_replace(msg,'<[^>]+>','','g'))));
      if coalesce((j->>'ok')::boolean,false) then
        update crm_storage_invoices set reminders = step, reminded_on = today where id = r.id;
        update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by','System','text','Payment reminder '||step||' for invoice '||r.inv_no||' emailed to '||r.email)) where id = r.account_id;
        n := n + 1;
      else perform crm_srv_err('crm_storage_reminders', coalesce(j->>'error','The email did not send'), r.inv_no); end if;
    exception when others then perform crm_srv_err('crm_storage_reminders', sqlerrm, r.inv_no); end;
  end loop;
  return n;
end $function$;

/* ---------- the invoice email: right amounts when it is already paid ---------- */
CREATE OR REPLACE FUNCTION public.crm_storage_send(p_inv uuid, by_name text DEFAULT 'System'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare i crm_storage_invoices; a crm_storage_accounts; co jsonb; rows text := ''; x jsonb; html text; j jsonb; t jsonb; done boolean; pays text := ''; r record;
begin
  select * into i from crm_storage_invoices where id = p_inv; if not found then raise exception 'Invoice not found'; end if;
  select * into a from crm_storage_accounts where id = i.account_id;
  if coalesce(a.email,'') = '' then raise exception 'This account has no email address.'; end if;
  select value into co from crm_settings where key = 'company';
  if i.status = 'Void' then raise exception 'This invoice is void.'; end if;
  done := i.balance <= 0.004; /* already paid, for example by the card on file: show what was paid, not $0.00 due */
  t := crm_storage_tpl('invoice', jsonb_build_object('first_name',split_part(coalesce(a.customer_name,''),' ',1),'account_no',a.acct_no,'invoice_no',i.inv_no,
        'amount','$'||to_char(case when done then i.amount else i.balance end,'FM999,999,990.00'),'due_date',to_char(i.due,'FMMM/FMDD/YYYY'),
        'period',coalesce(to_char(i.period_from,'FMMM/FMDD/YYYY')||' – '||to_char(i.period_to,'FMMM/FMDD/YYYY'),'this period'),
        'company',coalesce(co->>'name','Elite Furniture Moving'),'phone',coalesce(co->>'phone','(619) 731-0745')));
  for x in select * from jsonb_array_elements(i.lines) loop
    rows := rows || '<tr><td style="padding:6px 8px;border-bottom:1px solid #eee">'||coalesce(x->>'item','')||coalesce(' <span style="color:#777">('||(x->>'note')||')</span>','')||'</td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">$'||to_char((x->>'amount')::numeric,'FM999,999,990.00')||'</td></tr>';
  end loop;
  for r in select p.kind, p.description, p.paid_at, x.amount from crm_storage_applied x join crm_storage_payments p on p.id = x.payment_id where x.invoice_id = i.id order by p.paid_at, p.created_at loop
    pays := pays || '<tr><td style="padding:6px 8px;border-bottom:1px solid #eee;color:#555">'||r.kind||' '||to_char(r.paid_at,'FMMM/FMDD/YYYY')||coalesce(' – '||replace(replace(regexp_replace(r.description,' · .*$',''),'&','&amp;'),'<','&lt;'),'')||'</td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right;color:#555">-$'||to_char(r.amount,'FM999,999,990.00')||'</td></tr>';
  end loop;
  html := '<div style="font-family:Arial,sans-serif;background:#f4f4f4;padding:20px"><div style="max-width:600px;margin:auto;background:#fff;padding:24px;border:1px solid #e5e5e5">'
    ||'<h2 style="margin:0 0 6px;color:#15803d">'||coalesce(co->>'name','Elite Furniture Moving')||'</h2>'
    ||'<p style="margin:0 0 16px;color:#555">Storage invoice '||i.inv_no||' · account '||a.acct_no||'</p>'
    ||'<p>'||(t->>'html')||'</p>'
    ||'<table style="width:100%;border-collapse:collapse;font-size:14px">'||rows
    ||case when i.balance < i.amount then '<tr><td style="padding:8px;font-weight:bold">Total</td><td style="padding:8px;text-align:right;font-weight:bold">$'||to_char(i.amount,'FM999,999,990.00')||'</td></tr>'||pays else '' end
    ||'<tr><td style="padding:8px;font-weight:bold">'||case when done then 'Paid in full. Nothing is due' else 'Total due by '||to_char(i.due,'FMMM/FMDD/YYYY') end||'</td><td style="padding:8px;text-align:right;font-weight:bold">$'||to_char(i.balance,'FM999,999,990.00')||'</td></tr></table>'
    ||'<p style="margin-top:18px"><a href="'||crm_storage_portal_url(a.id)||'" style="background:#15803d;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">'||case when done then 'View invoice' else 'View and pay invoice' end||'</a></p>'
    ||'<p>Questions? Call us at '||coalesce(co->>'phone','(619) 731-0745')||' or reply to this email.</p>'
    ||'<p style="font-size:12px;color:#777">'||coalesce(co->>'name','')||' · '||coalesce(co->>'address','')||'</p></div></div>';
  j := crm_mail_call(jsonb_build_object('to',a.email,'bcc',coalesce(co->>'email','info@elitefurnituremoving.com'),'subject',t->>'subject','html',html,'text',(t->>'text')||case when done then E'\n\nThis invoice is paid. Nothing is due.' else '' end));
  if coalesce((j->>'ok')::boolean,false) then
    update crm_storage_invoices set last_sent = (now() at time zone 'America/Los_Angeles')::date, todo = nullif(todo - 'send','{}'::jsonb) where id = i.id;
    update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',by_name,'text','Invoice '||i.inv_no||' emailed to '||a.email)) where id = a.id;
  end if;
  return j;
end $function$
;

/* no "declined" email when Stripe simply did not answer */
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
        ||case when coalesce(new.fee,0)>0 then '<tr><td style="padding:6px 8px;border-bottom:1px solid #eee">Credit card fee</td><td style="padding:6px 8px;border-bottom:1px solid #eee;text-align:right">$'||to_char(new.fee,'FM999,999,990.00')||'</td></tr>' else '' end
        ||'<tr><td style="padding:8px;font-weight:bold">Paid '||to_char((now() at time zone 'America/Los_Angeles')::date,'FMMM/FMDD/YYYY')||'</td><td style="padding:8px;text-align:right;font-weight:bold">$'||to_char(new.amount+coalesce(new.fee,0),'FM999,999,990.00')||'</td></tr></table>'
        ||'<p style="margin-top:16px">See your invoices and items any time: <a href="'||url||'">your storage page</a>.</p>';
    elsif new.status = 'Failed' and new.created_by = 'Auto-collection' and coalesce(new.description,'') not like '%No answer from Stripe%' and coalesce((st->>'send_declined')::boolean,true) then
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
end $function$
;

CREATE OR REPLACE FUNCTION public.crm_storage_card_link(p_id uuid, p_inv uuid, by_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare fee numeric := 0; pct numeric := coalesce((select (value->>'card_fee_pct')::numeric from crm_settings where key='storage'),0); a crm_storage_accounts; i crm_storage_invoices; cus text; site text; body text; j jsonb;
begin
  select * into a from crm_storage_accounts where id = p_id; if not found then raise exception 'Storage account not found'; end if;
  if a.waive_card_fee then pct := 0; end if;
  cus := crm_storage_stripe_customer(a.id);
  site := coalesce(nullif((select value->>'website' from crm_settings where key='company'),''),'https://elitefurnituremoving.com');
  if p_inv is null then
    body := 'mode=setup&customer='||cus||'&currency=usd&payment_method_types[0]=card'
      ||'&metadata[storage_account_id]='||a.id||'&setup_intent_data[metadata][storage_account_id]='||a.id
      ||'&setup_intent_data[description]='||urlencode('Card on file for storage account '||a.acct_no)
      ||'&success_url='||urlencode(coalesce(nullif(current_setting('crm.st_return',true),''),site||'?card=saved'))||'&cancel_url='||urlencode(coalesce(nullif(current_setting('crm.st_return',true),''),site));
  else
    select * into i from crm_storage_invoices where id = p_inv and account_id = a.id;
    if not found or i.balance <= 0 or i.status <> 'Unpaid' then raise exception 'This invoice has nothing left to pay.'; end if;
    fee := round(i.balance*pct/100,2);
    body := 'mode=payment&customer='||cus||'&payment_method_types[0]=card'
      ||'&line_items[0][quantity]=1&line_items[0][price_data][currency]=usd'
      ||'&line_items[0][price_data][unit_amount]='||round(i.balance*100)::bigint
      ||'&line_items[0][price_data][product_data][name]='||urlencode('Storage invoice '||i.inv_no)
      ||case when fee > 0 then '&line_items[1][quantity]=1&line_items[1][price_data][currency]=usd&line_items[1][price_data][unit_amount]='||round(fee*100)::bigint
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
end $function$
;

CREATE OR REPLACE FUNCTION public.crm_storage_stripe_sync()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare s record; j jsonb; pi jsonb; n int := 0; pm text; amt numeric; lbl text; pid uuid;
begin
  if not exists (select 1 from sm_private_settings where name='STRIPE_SECRET_KEY') then return 0; end if;
  for s in select * from crm_storage_stripe where status='open' and created_at > now()-interval '14 days' order by created_at loop
    begin
      j := crm_stripe_call('GET','checkout/sessions/'||s.id);
      if j->>'status' = 'complete' then
        if s.kind = 'setup' then
          pm := (crm_stripe_call('GET','setup_intents/'||(j->>'setup_intent')))->>'payment_method';
          if pm is not null then perform crm_storage_save_pm(s.account_id, pm); end if;
          update crm_storage_stripe set status='done', done_at=now() where id=s.id;
        elsif j->>'payment_status' = 'paid' then
          update crm_storage_stripe set status='done', done_at=now() where id=s.id and status='open';
          if found then
            pi := crm_stripe_call('GET','payment_intents/'||(j->>'payment_intent'));
            pm := pi->>'payment_method'; lbl := null;
            if pm is not null then lbl := crm_storage_save_pm(s.account_id, pm); end if;
            amt := (j->>'amount_total')::numeric/100 - coalesce(s.fee,0);
            insert into crm_storage_payments(account_id,invoice_id,kind,description,status,amount,unapplied,fee,created_by)
              values (s.account_id, s.invoice_id, 'Payment', 'Credit Card - '||coalesce(lbl,'Stripe')||case when coalesce(s.fee,0)>0 then ' (+$'||to_char(s.fee,'FM999,990.00')||' card fee)' else '' end||' · '||(j->>'payment_intent'), 'Successful', amt,
                      amt, coalesce(s.fee,0), 'Stripe') returning id into pid;
            perform crm_storage_apply_pay(pid, array_remove(array[s.invoice_id],null));
          end if;
        end if;
        n := n + 1;
      elsif j->>'status' = 'expired' then update crm_storage_stripe set status='expired' where id=s.id; end if;
    exception when others then perform public.crm_srv_err('crm_storage_stripe_sync', sqlerrm, s.id); end;
  end loop;
  update crm_storage_stripe set status='expired' where status='open' and created_at <= now()-interval '14 days';
  return n;
end $function$
;

/* ---------- the storage page ---------- */
CREATE OR REPLACE FUNCTION public.crm_storage(action text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
#variable_conflict use_column
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  me public.crm_users; is_admin boolean := false;
  today date := (now() at time zone 'America/Los_Angeles')::date;
  v_id uuid := nullif(p->>'id','')::uuid;
  q text := nullif(trim(p->>'q'),''); qd text;
  a crm_storage_accounts; o crm_opportunities; res jsonb; x jsonb; n int; v_no text; amt numeric; inv jsonb; lines jsonb;
  patch jsonb; k text; chg text := ''; v_acct uuid; was crm_storage_accounts; v_day date; pid uuid; r record;
begin
  if claims is null then
    is_admin := true; me.name := coalesce(nullif(p->>'by',''),'Admin'); me.role := 'admin';
  else
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id=au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list. Ask the owner to add you.'; end if;
    is_admin := me.role='admin';
  end if;
  if q is not null then qd := nullif(crm_digits(q),''); if length(qd) < 4 then qd := null; end if; end if;

  if action = 'dash' then
    with needs as (
      select o.id, o.quote_number, o.customer_name, o.service_date, o.volume, o.status, o.service_type,
             (select acct_no from crm_storage_accounts s where s.opp_id = o.id limit 1) acct_no
        from crm_opportunities o
       where (o.id in (select opp_id from crm_storage_flags)
              or (o.service_type ilike 'storage in%' and o.status in ('booked','completed') and o.service_date >= today - 30))
         and not exists (select 1 from crm_storage_accounts s where s.opp_id = o.id)
    ), ins as (
      select o.id, o.quote_number, o.customer_name, o.service_date, o.volume, o.status,
             (select acct_no from crm_storage_accounts s where s.opp_id = o.id limit 1) acct_no
        from crm_opportunities o
       where (o.id in (select id from needs) and o.service_date >= today - 30)
          or (o.service_type ilike 'storage in%' and o.status in ('booked','completed') and o.service_date between today and today + 7)
    ), outs as (
      select s.id, s.acct_no, s.customer_name, s.est_date_out d,
             (select count(*) from crm_storage_containers c where c.account_id = s.id) conts,
             (select coalesce(sum(balance),0) from crm_storage_invoices i where i.account_id = s.id and i.status = 'Unpaid') bal,
             (select jsonb_build_object('id',o2.id,'quote',o2.quote_number) from crm_opportunities o2
               where o2.service_type ilike 'storage out%' and o2.status not in ('lost','cancelled')
                 and (o2.phone = (s.phones->0->>'number') or lower(o2.email) = lower(s.email)) and o2.service_date >= today - 1
               order by o2.service_date limit 1) outbound
        from crm_storage_accounts s where s.status = 'Active' and s.est_date_out between today and today + 7
    ), months as (
      select generate_series(date_trunc('month',today) - interval '6 month', date_trunc('month',today), interval '1 month')::date m
    )
    select jsonb_build_object(
      'requests', (select coalesce(sum(release_requests),0) from crm_storage_accounts where status='Active'),
      'needs', (select count(*) from needs),
      'today_in', (select count(*) from ins where service_date = today), 'tomorrow_in', (select count(*) from ins where service_date = today + 1),
      'today_out', (select count(*) from outs where d = today), 'tomorrow_out', (select count(*) from outs where d = today + 1),
      'today_out_c', (select coalesce(sum(conts),0) from outs where d = today), 'tomorrow_out_c', (select coalesce(sum(conts),0) from outs where d = today + 1),
      'expected', (select coalesce(sum(monthly_total),0) from crm_storage_accounts where status='Active'),
      'revenue', (select jsonb_agg(jsonb_build_object('m',m,'v',(select coalesce(sum(amount),0) from crm_storage_invoices i where date_trunc('month',i.invoiced) = m and i.status <> 'Void')) order by m) from months),
      'occupancy', (select jsonb_agg(jsonb_build_object('m',m,'v',
          case when (select count(*) from crm_storage_containers) = 0 then 0 else
            round(100.0 * (select count(*) from crm_storage_containers c join crm_storage_accounts s on s.id = c.account_id
                            where s.date_in <= (m + interval '1 month - 1 day')::date and coalesce(s.date_out, s.closed_at::date, '9999-01-01') >= m)
                  / (select count(*) from crm_storage_containers)) end) order by m) from months),
      'occ_now', case when (select count(*) from crm_storage_containers) = 0 then 0 else
            round(100.0*(select count(*) from crm_storage_containers where account_id is not null)/(select count(*) from crm_storage_containers)) end,
      'aging', (select jsonb_build_object('b1',coalesce(sum(balance) filter (where today - due between 1 and 30),0),'b2',coalesce(sum(balance) filter (where today - due between 31 and 60),0),
                 'b3',coalesce(sum(balance) filter (where today - due between 61 and 90),0),'b4',coalesce(sum(balance) filter (where today - due > 90),0))
                  from crm_storage_invoices where status = 'Unpaid' and balance > 0),
      'move_ins', (select coalesce(jsonb_agg(to_jsonb(ins) order by service_date),'[]') from ins),
      'move_outs', (select coalesce(jsonb_agg(to_jsonb(outs) order by d),'[]') from outs)
    ) into res;
    return res;

  elsif action = 'accounts' then
    select coalesce(jsonb_agg(to_jsonb(z) order by z.acct_no desc),'[]') into res from (
      select s.id, s.acct_no, s.status, s.customer_name, s.customer_type, s.date_in, s.est_date_out, s.next_invoice, s.card_on_file, s.warehouse,
             s.release_requests, s.monthly_total, s.opp_id, s.job_no, s.phones->0->>'number' phone, s.email,
             (select coalesce(sum(balance),0) from crm_storage_invoices i where i.account_id = s.id and i.status='Unpaid') balance
        from crm_storage_accounts s
       where (coalesce(p->>'type','') = '' or s.customer_type = p->>'type')
         and (coalesce(p->>'status','Active') = 'Any' or s.status = coalesce(p->>'status','Active'))
         and (coalesce(p->>'card','') = '' or (p->>'card' = 'on') = (coalesce(s.card_on_file,'') <> ''))
         and (coalesce(p->>'req','') = '' or (p->>'req' = 'yes') = (coalesce(s.release_requests,0) > 0))
         and (q is null or s.customer_name ilike '%'||q||'%' or s.acct_no ilike '%'||q||'%' or s.email ilike '%'||q||'%' or s.job_no ilike q||'%'
              or (qd is not null and crm_digits(s.phones::text) like '%'||qd||'%'))
    ) z;
    return jsonb_build_object('rows',res);

  elsif action = 'account' then
    select * into a from crm_storage_accounts where id = v_id; if not found then raise exception 'Storage account not found'; end if;
    return jsonb_build_object(
      'a', to_jsonb(a),
      'lines', crm_storage_lines(a), 'handling', crm_storage_handling(a),
      'invoices', (select coalesce(jsonb_agg(to_jsonb(i) order by i.invoiced desc, i.inv_no desc),'[]') from crm_storage_invoices i where i.account_id = a.id),
      'payments', (select coalesce(jsonb_agg(to_jsonb(y) order by y.paid_at desc, y.created_at desc),'[]') from crm_storage_payments y where y.account_id = a.id),
      'containers', (select coalesce(jsonb_agg(to_jsonb(c) order by c.number),'[]') from crm_storage_containers c where c.account_id = a.id),
      'balance', (select coalesce(sum(balance),0) from crm_storage_invoices i where i.account_id = a.id and i.status='Unpaid'),
      'billed_through', case when a.status = 'Active' or a.billed_through is not null then crm_storage_billed_to(a) end,
      'applied', (select coalesce(jsonb_agg(jsonb_build_object('payment_id',l.payment_id,'invoice_id',l.invoice_id,'inv_no',i.inv_no,'amount',l.amount) order by i.inv_no),'[]') from crm_storage_applied l join crm_storage_invoices i on i.id = l.invoice_id where i.account_id = a.id),
      'opp', (select jsonb_build_object('id',o.id,'quote_number',o.quote_number,'customer_name',o.customer_name,'service_date',o.service_date,'status',o.status,'service_type',o.service_type)
                from crm_opportunities o where o.id = a.opp_id),
      'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'quote_number',o.quote_number,'service_date',o.service_date,'status',o.status,'service_type',o.service_type) order by o.service_date desc nulls last),'[]')
                 from crm_opportunities o
                where o.id = a.opp_id
                   or (coalesce(crm_digits(a.phones->0->>'number'),'') <> '' and crm_digits(o.phone) = crm_digits(a.phones->0->>'number'))
                   or (coalesce(a.email,'') <> '' and lower(o.email) = lower(a.email))),
      'settings', (select value from crm_settings where key='storage'));

  elsif action = 'for_opp' then
    select * into o from crm_opportunities where id = v_id; if not found then return jsonb_build_object('rows','[]'::jsonb); end if;
    select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'acct_no',s.acct_no,'status',s.status,'date_in',s.date_in,'monthly_total',s.monthly_total,
             'balance',(select coalesce(sum(balance),0) from crm_storage_invoices i where i.account_id=s.id and i.status='Unpaid')) order by s.acct_no desc),'[]') into res
      from crm_storage_accounts s
     where s.opp_id = o.id
        or (coalesce(crm_digits(o.phone),'') <> '' and crm_digits(s.phones->0->>'number') = crm_digits(o.phone))
        or (coalesce(o.email,'') <> '' and lower(s.email) = lower(o.email));
    return jsonb_build_object('rows',res,'flagged',exists(select 1 from crm_storage_flags f where f.opp_id = o.id));

  elsif action = 'containers' then
    select coalesce(jsonb_agg(to_jsonb(z) order by z.number),'[]') into res from (
      select c.*, s.acct_no, s.customer_name from crm_storage_containers c left join crm_storage_accounts s on s.id = c.account_id
       where (coalesce(p->>'type','') = '' or c.ctype = p->>'type')
         and (coalesce(p->>'view','all') = 'all' or (p->>'view' = 'empty') = (c.account_id is null))
         and (q is null or c.number ilike '%'||q||'%' or c.location ilike '%'||q||'%' or s.customer_name ilike '%'||q||'%' or s.acct_no ilike '%'||q||'%')
    ) z;
    return jsonb_build_object('rows',res);
  elsif action = 'container_save' then
    if nullif(trim(p->>'number'),'') is null then raise exception 'Enter a container number'; end if;
    if v_id is null then
      insert into crm_storage_containers(number,ctype,zone,location) values (trim(p->>'number'),nullif(p->>'ctype',''),nullif(p->>'zone',''),nullif(p->>'location',''));
    else
      update crm_storage_containers set number=trim(p->>'number'), ctype=nullif(p->>'ctype',''), zone=nullif(p->>'zone',''), location=nullif(p->>'location','') where id = v_id;
    end if;
    return jsonb_build_object('ok',true);
  elsif action = 'container_delete' then
    delete from crm_storage_containers where id = v_id and account_id is null;
    if not found then raise exception 'Only empty containers can be deleted.'; end if;
    return jsonb_build_object('ok',true);
  elsif action = 'container_assign' then
    update crm_storage_containers set account_id = nullif(p->>'account_id','')::uuid where id = v_id;
    if nullif(p->>'account_id','') is not null then
      update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Container '||(select number from crm_storage_containers where id=v_id)||' added.'))
       where id = (p->>'account_id')::uuid;
    end if;
    update crm_storage_accounts s set monthly_total = (select coalesce(sum((e->>'amount')::numeric),0) from jsonb_array_elements(crm_storage_lines(s)) e) where s.status='Active';
    return jsonb_build_object('ok',true);

  elsif action = 'aging' then
    select coalesce(jsonb_agg(to_jsonb(z) order by z.total desc),'[]') into res from (
      select s.id, s.acct_no, s.customer_name, s.phones->0->>'number' phone,
        coalesce(sum(i.balance) filter (where today - i.due between 1 and 30),0) b1, coalesce(sum(i.balance) filter (where today - i.due between 31 and 60),0) b2,
        coalesce(sum(i.balance) filter (where today - i.due between 61 and 90),0) b3, coalesce(sum(i.balance) filter (where today - i.due > 90),0) b4,
        coalesce(sum(i.balance) filter (where today - i.due >= 1),0) total
      from crm_storage_accounts s join crm_storage_invoices i on i.account_id = s.id and i.status='Unpaid' and i.balance > 0
      where q is null or s.customer_name ilike '%'||q||'%' or s.acct_no ilike '%'||q||'%'
      group by s.id having coalesce(sum(i.balance) filter (where today - i.due >= 1),0) > 0
    ) z;
    return jsonb_build_object('rows',res);

  elsif action = 'invoices' then
    select coalesce(jsonb_agg(to_jsonb(z) order by z.invoiced desc, z.inv_no desc),'[]') into res from (
      select i.id, i.inv_no, i.invoiced, i.due, i.status, i.amount, i.balance, i.last_sent, i.paid_on, i.viewed_at, i.account_id, s.acct_no, s.customer_name
        from crm_storage_invoices i join crm_storage_accounts s on s.id = i.account_id
       where case coalesce(p->>'view','unpaid')
               when 'all' then true when 'paid' then i.status = 'Paid'
               when 'unpaid' then i.status = 'Unpaid' and i.balance > 0
               when 'o30' then i.status='Unpaid' and today - i.due between 1 and 30
               when 'o60' then i.status='Unpaid' and today - i.due between 31 and 60
               when 'o90' then i.status='Unpaid' and today - i.due between 61 and 90
               when 'o90p' then i.status='Unpaid' and today - i.due > 90 else true end
         and (q is null or i.inv_no ilike '%'||q||'%' or s.customer_name ilike '%'||q||'%' or s.acct_no ilike '%'||q||'%')
    ) z;
    return jsonb_build_object('rows',res);
  elsif action = 'invoice' then
    select jsonb_build_object('i',to_jsonb(i),'a',jsonb_build_object('id',s.id,'acct_no',s.acct_no,'customer_name',s.customer_name,'email',s.email,
             'bill_address',s.bill_address,'bill_city',s.bill_city,'bill_state',s.bill_state,'bill_zip',s.bill_zip,'phones',s.phones,'has_card',s.stripe_pm is not null,'card_on_file',s.card_on_file,'waive_card_fee',s.waive_card_fee),
           'payments',(select coalesce(jsonb_agg(jsonb_build_object('id',y.id,'kind',y.kind,'description',y.description,'paid_at',y.paid_at,'amount',l.amount) order by y.paid_at, y.created_at),'[]') from crm_storage_applied l join crm_storage_payments y on y.id = l.payment_id where l.invoice_id = i.id),
           'company',(select value from crm_settings where key='company'))
      into res from crm_storage_invoices i join crm_storage_accounts s on s.id=i.account_id where i.id = v_id;
    return res;
  elsif action = 'invoice_send' then
    return crm_storage_send(v_id, me.name);
  elsif action = 'invoice_void' then
    return crm_storage_void(v_id, me.name, coalesce((p->>'rebill')::boolean,true));
  elsif action = 'invoice_edit' then
    return crm_storage_edit(v_id, me.name, p->'lines');
  elsif action = 'bill_now' then
    return crm_storage_bill(v_id, me.name, true);
  elsif action = 'charges_invoice' then
    return crm_storage_bill_charges(v_id, me.name, p->'items');
  elsif action = 'final_invoice' then
    return crm_storage_bill_final(v_id, me.name, nullif(p->>'date','')::date);
  elsif action = 'bill_preview' then
    return crm_storage_preview(v_id, coalesce(p->>'mode','next'), nullif(p->>'date','')::date);
  elsif action = 'bill_rules' then
    return jsonb_build_object(
      'discounts',(select coalesce(jsonb_object_agg(d,r),'{}') from (select d, crm_storage_disc_rule(d) r from (select x->>'name' d from jsonb_array_elements(crm_storage_cfg_list('storage-discounts','/settings/storage-discounts')) x union select 'First Month 50% off') n) z where r is not null),
      'tax',(select coalesce(jsonb_object_agg(x->>'name',crm_storage_warehouse_tax(x->>'name')),'{}') from jsonb_array_elements(crm_storage_cfg_list('warehouses','/settings/warehouses')) x where coalesce(x->>'name','') <> ''));

  elsif action = 'search_customers' then
    if q is null then return '[]'::jsonb; end if;
    select coalesce(jsonb_agg(t.z),'[]') into res from (
      select distinct on (lower(coalesce(o.customer_name,'')), crm_digits(coalesce(o.phone,'')))
             jsonb_build_object('opp_id',o.id,'name',o.customer_name,'phone',o.phone,'email',o.email,'quote_number',o.quote_number,
               'address',coalesce(nullif(o.dest_address,''),o.origin_address),'city',coalesce(nullif(o.dest_city,''),o.origin_city),'zip',coalesce(nullif(o.dest_zip,''),o.origin_zip),
               'service_date',o.service_date,'volume',o.volume) z
        from crm_opportunities o
       where o.customer_name ilike '%'||q||'%' or o.email ilike '%'||q||'%' or (qd is not null and crm_digits(o.phone) like '%'||qd||'%')
          or (q ~ '^\d{3,6}(-\d+)?$' and o.quote_number = split_part(q,'-',1)::int)
       order by lower(coalesce(o.customer_name,'')), crm_digits(coalesce(o.phone,'')), o.service_date desc nulls last
       limit 15) t;
    return res;
  elsif action = 'search_jobs' then
    select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'quote_number',o.quote_number,'customer_name',o.customer_name,'service_date',o.service_date,
             'status',o.status,'service_type',o.service_type,'volume',o.volume,'weight',round(coalesce(o.volume,0)*7,1),'phone',o.phone,'email',o.email,
             'address',coalesce(nullif(o.dest_address,''),o.origin_address)) order by o.service_date desc nulls last),'[]') into res
      from (select * from crm_opportunities o0
             where (nullif(p->>'phone','') is not null and crm_digits(o0.phone) = crm_digits(p->>'phone'))
                or (nullif(p->>'email','') is not null and lower(o0.email) = lower(p->>'email'))
                or (q is not null and (o0.customer_name ilike '%'||q||'%' or (q ~ '^\d{3,6}(-\d+)?$' and o0.quote_number = split_part(q,'-',1)::int)))
             order by o0.service_date desc nulls last limit 20) o;
    return res;

  elsif action = 'create' then
    if nullif(trim(p->>'customer_name'),'') is null then raise exception 'Enter the customer name.'; end if;
    if nullif(p->>'date_in','') is null then raise exception 'Enter the move in date.'; end if;
    select 'S'||(coalesce(max(substring(acct_no from 2)::int),1000)+1) into v_no from crm_storage_accounts where acct_no ~ '^S\d+$';
    insert into crm_storage_accounts(acct_no,status,customer_name,customer_type,phones,email,bill_address,bill_city,bill_state,bill_zip,
        opp_id,job_no,warehouse,storage_type,date_in,est_date_out,volume,weight,pads,storage_method,storage_rate,valuation_method,valuation_rate,
        handling_method,handling_rate,handling_units,recurring,discounts,bill_day,bill_mode,prepay,auto_collect,auto_send,card_on_file,lots,oversized,
        notes,created_by,audit)
    values (v_no,'Active',trim(p->>'customer_name'),coalesce(nullif(p->>'customer_type',''),'Residential'),coalesce(p->'phones','[]'),nullif(p->>'email',''),
        nullif(p->>'bill_address',''),nullif(p->>'bill_city',''),nullif(p->>'bill_state',''),nullif(p->>'bill_zip',''),
        nullif(p->>'opp_id','')::uuid,nullif(p->>'job_no',''),coalesce(nullif(p->>'warehouse',''),'24/7 Secure Facility'),coalesce(nullif(p->>'storage_type',''),'SIT'),
        (p->>'date_in')::date,nullif(p->>'est_date_out','')::date,nullif(p->>'volume','')::numeric,nullif(p->>'weight','')::numeric,coalesce(nullif(p->>'pads','')::int,0),
        coalesce(nullif(p->>'storage_method',''),'By Flat Rate'),coalesce(nullif(p->>'storage_rate','')::numeric,0),nullif(p->>'valuation_method',''),coalesce(nullif(p->>'valuation_rate','')::numeric,0),
        nullif(p->>'handling_method',''),coalesce(nullif(p->>'handling_rate','')::numeric,0),nullif(p->>'handling_units','')::numeric,
        coalesce(p->'recurring','[]'),crm_storage_disc_fill(p->'discounts'),nullif(p->>'bill_day','')::int,coalesce(nullif(p->>'bill_mode',''),'fixed'),coalesce(nullif(p->>'prepay',''),'Post-Pay'),
        coalesce((p->>'auto_collect')::boolean,false),coalesce((p->>'auto_send')::boolean,true),nullif(p->>'card_on_file',''),coalesce(p->'lots','[]'),coalesce(p->'oversized','[]'),
        case when nullif(trim(p->>'note'),'') is not null then jsonb_build_array(jsonb_build_object('by',me.name,'at',now(),'text',trim(p->>'note'))) else '[]'::jsonb end,
        me.name, jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Account created.')))
    returning * into a;
    if jsonb_typeof(p->'container_ids')='array' then
      update crm_storage_containers set account_id = a.id where id in (select (jsonb_array_elements_text(p->'container_ids'))::uuid) and account_id is null;
    end if;
    select * into a from crm_storage_accounts where id = a.id;
    lines := coalesce(p->'one_time','[]');
    if crm_storage_handling(a) is not null then lines := jsonb_build_array(crm_storage_handling(a)) || lines; end if;
    update crm_storage_accounts set one_time = lines,
      monthly_total = (select coalesce(sum((y->>'amount')::numeric),0) from jsonb_array_elements(crm_storage_lines(a)) y),
      billed_through = a.date_in - 1, next_invoice = crm_storage_next_date(a, a.date_in - 1)
     where id = a.id;
    if a.opp_id is not null then
      delete from crm_storage_flags where opp_id = a.opp_id;
      insert into crm_activities(opp_id,kind,body,created_by) values (a.opp_id,'note','Storage account '||a.acct_no||' created',me.name);
    end if;
    if coalesce(p->>'prepay','') = 'Pre-Pay' then inv := crm_storage_bill(a.id, me.name, true); end if;
    return jsonb_build_object('id',a.id,'acct_no',a.acct_no,'invoice',inv);

  elsif action = 'save' then
    select * into a from crm_storage_accounts where id = v_id for update; if not found then raise exception 'Storage account not found'; end if;
    patch := coalesce(p->'patch','{}'); was := a;
    if patch ? 'bill_day' and nullif(patch->>'bill_day','')::int is distinct from a.bill_day and coalesce(nullif(patch->>'bill_day','')::int,1) not between 1 and 31 then raise exception 'The billing day must be from 1 to 31.'; end if;
    for k in select jsonb_object_keys(patch) loop
      if k not in ('customer_name','customer_type','phones','email','bill_address','bill_city','bill_state','bill_zip','warehouse','storage_type','date_in','est_date_out','date_out',
                   'volume','weight','pads','storage_method','storage_rate','valuation_method','valuation_rate','handling_method','handling_rate','handling_units',
                   'recurring','one_time','discounts','bill_day','bill_mode','prepay','next_invoice','billed_through','waive_card_fee','auto_collect','auto_send','waive_late','taxable','tax_rate','card_on_file',
                   'lots','oversized','release_requests','opp_id','job_no') then raise exception 'Field % cannot be changed here', k; end if;
      chg := chg || case when chg = '' then '' else ', ' end || replace(k,'_',' ');
    end loop;
    update crm_storage_accounts s set
      customer_name = coalesce(patch->>'customer_name', s.customer_name), customer_type = coalesce(patch->>'customer_type', s.customer_type),
      phones = coalesce(patch->'phones', s.phones), email = case when patch ? 'email' then nullif(patch->>'email','') else s.email end,
      bill_address = case when patch ? 'bill_address' then nullif(patch->>'bill_address','') else s.bill_address end,
      bill_city = case when patch ? 'bill_city' then nullif(patch->>'bill_city','') else s.bill_city end,
      bill_state = case when patch ? 'bill_state' then nullif(patch->>'bill_state','') else s.bill_state end,
      bill_zip = case when patch ? 'bill_zip' then nullif(patch->>'bill_zip','') else s.bill_zip end,
      warehouse = coalesce(patch->>'warehouse', s.warehouse), storage_type = coalesce(patch->>'storage_type', s.storage_type),
      date_in = case when patch ? 'date_in' then nullif(patch->>'date_in','')::date else s.date_in end,
      est_date_out = case when patch ? 'est_date_out' then nullif(patch->>'est_date_out','')::date else s.est_date_out end,
      date_out = case when patch ? 'date_out' then nullif(patch->>'date_out','')::date else s.date_out end,
      volume = case when patch ? 'volume' then nullif(patch->>'volume','')::numeric else s.volume end,
      weight = case when patch ? 'weight' then nullif(patch->>'weight','')::numeric else s.weight end,
      pads = coalesce(nullif(patch->>'pads','')::int, s.pads),
      storage_method = coalesce(patch->>'storage_method', s.storage_method), storage_rate = coalesce(nullif(patch->>'storage_rate','')::numeric, s.storage_rate),
      valuation_method = case when patch ? 'valuation_method' then nullif(patch->>'valuation_method','') else s.valuation_method end,
      valuation_rate = coalesce(nullif(patch->>'valuation_rate','')::numeric, s.valuation_rate),
      handling_method = case when patch ? 'handling_method' then nullif(patch->>'handling_method','') else s.handling_method end,
      handling_rate = coalesce(nullif(patch->>'handling_rate','')::numeric, s.handling_rate),
      handling_units = case when patch ? 'handling_units' then nullif(patch->>'handling_units','')::numeric else s.handling_units end,
      recurring = coalesce(patch->'recurring', s.recurring), one_time = coalesce(patch->'one_time', s.one_time), discounts = coalesce(patch->'discounts', s.discounts),
      bill_day = case when patch ? 'bill_day' then nullif(patch->>'bill_day','')::int else s.bill_day end,
      bill_mode = coalesce(patch->>'bill_mode', s.bill_mode), prepay = coalesce(patch->>'prepay', s.prepay),
      waive_card_fee = coalesce((patch->>'waive_card_fee')::boolean, s.waive_card_fee),
      next_invoice = case when patch ? 'next_invoice' then nullif(patch->>'next_invoice','')::date else s.next_invoice end,
      auto_collect = coalesce((patch->>'auto_collect')::boolean, s.auto_collect), auto_send = coalesce((patch->>'auto_send')::boolean, s.auto_send),
      waive_late = coalesce((patch->>'waive_late')::boolean, s.waive_late), taxable = coalesce((patch->>'taxable')::boolean, s.taxable),
      tax_rate = coalesce(nullif(patch->>'tax_rate','')::numeric, s.tax_rate),
      card_on_file = case when patch ? 'card_on_file' then nullif(patch->>'card_on_file','') else s.card_on_file end,
      lots = coalesce(patch->'lots', s.lots), oversized = coalesce(patch->'oversized', s.oversized),
      release_requests = coalesce(nullif(patch->>'release_requests','')::int, s.release_requests),
      opp_id = case when patch ? 'opp_id' then nullif(patch->>'opp_id','')::uuid else s.opp_id end,
      job_no = case when patch ? 'job_no' then nullif(patch->>'job_no','') else s.job_no end,
      updated_at = now(),
      audit = s.audit || case when chg <> '' then jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Changed '||chg||'.')) else '[]'::jsonb end
    where s.id = a.id returning * into a;
    /* a change of the cycle never changes which days are billed: billing goes on from the last billed day */
    if a.status = 'Active' then
      v_day := crm_storage_billed_to(was);
      if a.date_in is distinct from was.date_in and a.date_in is not null and not exists (select 1 from crm_storage_invoices i where i.account_id = a.id and i.status <> 'Void' and coalesce(i.kind,'monthly') <> 'charges') then v_day := a.date_in - 1; end if;
      if nullif(patch->>'billed_through','') is not null and (patch->>'billed_through')::date is distinct from crm_storage_billed_to(was) then v_day := (patch->>'billed_through')::date; end if;
      if v_day is distinct from crm_storage_billed_to(was) or a.prepay is distinct from was.prepay or a.bill_mode is distinct from was.bill_mode or a.bill_day is distinct from was.bill_day or a.date_in is distinct from was.date_in then
        update crm_storage_accounts set billed_through = v_day,
          next_invoice = case when a.next_invoice is distinct from was.next_invoice then a.next_invoice else crm_storage_next_date(a, v_day) end where id = a.id returning * into a;
      elsif a.next_invoice is distinct from was.next_invoice then update crm_storage_accounts set billed_through = v_day where id = a.id returning * into a; end if;
    end if;
    update crm_storage_accounts set monthly_total = (select coalesce(sum((y->>'amount')::numeric),0) from jsonb_array_elements(crm_storage_lines(a)) y) where id = a.id;
    return jsonb_build_object('ok',true);

  elsif action = 'note_add' then
    if nullif(trim(p->>'text'),'') is null then raise exception 'Write a note first.'; end if;
    update crm_storage_accounts set notes = jsonb_build_array(jsonb_build_object('by',me.name,'at',now(),'text',trim(p->>'text'))) || notes where id = v_id;
    return jsonb_build_object('ok',true);
  elsif action = 'note_del' then
    update crm_storage_accounts set notes = (select coalesce(jsonb_agg(e order by i),'[]') from jsonb_array_elements(notes) with ordinality t(e,i) where i-1 <> (p->>'idx')::int) where id = v_id;
    return jsonb_build_object('ok',true);

  elsif action = 'charge_add' then
    if coalesce(nullif(p->>'item',''),'') = '' then raise exception 'Pick a charge type.'; end if;
    x := jsonb_build_object('item',p->>'item','units',coalesce(nullif(p->>'units','')::numeric,1),'price',coalesce(nullif(p->>'price','')::numeric,0));
    if p->>'kind' = 'recurring' then update crm_storage_accounts set recurring = recurring || jsonb_build_array(x) where id = v_id returning * into a;
    else update crm_storage_accounts set one_time = one_time || jsonb_build_array(x) where id = v_id returning * into a; end if;
    update crm_storage_accounts set monthly_total = (select coalesce(sum((y->>'amount')::numeric),0) from jsonb_array_elements(crm_storage_lines(a)) y),
      audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text',case when p->>'kind'='recurring' then 'Recurring' else 'One time' end||' charge added: '||(p->>'item')||' $'||((x->>'units')::numeric*(x->>'price')::numeric)))
     where id = v_id;
    return jsonb_build_object('ok',true);
  elsif action = 'charge_del' then
    if p->>'kind' = 'recurring' then
      update crm_storage_accounts set recurring = (select coalesce(jsonb_agg(e order by i),'[]') from jsonb_array_elements(recurring) with ordinality t(e,i) where i-1 <> (p->>'idx')::int) where id = v_id returning * into a;
      update crm_storage_accounts set monthly_total = (select coalesce(sum((y->>'amount')::numeric),0) from jsonb_array_elements(crm_storage_lines(a)) y) where id = v_id;
    else
      update crm_storage_accounts set one_time = (select coalesce(jsonb_agg(e order by i),'[]') from jsonb_array_elements(one_time) with ordinality t(e,i) where i-1 <> (p->>'idx')::int) where id = v_id;
    end if;
    return jsonb_build_object('ok',true);

  elsif action = 'payment_add' then
    amt := nullif(p->>'amount','')::numeric;
    if amt is null or amt <= 0 then raise exception 'Enter an amount.'; end if;
    select * into a from crm_storage_accounts where id = v_id; if not found then raise exception 'Storage account not found'; end if;
    amt := round(amt,2);
    if coalesce(p->>'kind','Payment') = 'Refund' then
      insert into crm_storage_payments(account_id,kind,description,status,paid_at,amount,created_by)
        values (a.id,'Refund',coalesce(nullif(p->>'description',''),'Refund'),'Refunded',coalesce(nullif(p->>'date','')::date,today),amt,me.name);
      /* the money going back comes out of the unused money first, so the next invoice can't use it again */
      for r in select id, unapplied from crm_storage_payments where account_id = a.id and status = 'Successful' and kind in ('Payment','Credit') and unapplied > 0 order by (kind = 'Payment') desc, created_at desc for update loop
        exit when amt <= 0;
        update crm_storage_payments set unapplied = unapplied - least(r.unapplied,amt), refunded = coalesce(refunded,0) + least(r.unapplied,amt) where id = r.id;
        amt := amt - least(r.unapplied,amt);
      end loop;
      amt := round((p->>'amount')::numeric,2);
    else
      if nullif(p->>'invoice_id','') is not null and not exists (select 1 from crm_storage_invoices where id = (p->>'invoice_id')::uuid and account_id = a.id) then raise exception 'That invoice is not on this account.'; end if;
      insert into crm_storage_payments(account_id,invoice_id,kind,description,status,paid_at,amount,unapplied,created_by)
        values (a.id,nullif(p->>'invoice_id','')::uuid,coalesce(nullif(p->>'kind',''),'Payment'),
                coalesce(nullif(p->>'description',''),case when p->>'kind'='Credit' then 'Storage Credit' else 'Payment' end),'Successful',
                coalesce(nullif(p->>'date','')::date,today),amt,amt,me.name) returning id into pid;
      perform crm_storage_apply_pay(pid, array_remove(array[nullif(p->>'invoice_id','')::uuid],null));
    end if;
    update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text',coalesce(nullif(p->>'kind',''),'Payment')||' of $'||amt||' recorded.')) where id = a.id;
    return jsonb_build_object('ok',true,'unused',(select unapplied from crm_storage_payments where id = pid));
  elsif action = 'credit_apply' then
    select account_id into v_acct from crm_storage_payments where id = (p->>'payment_id')::uuid and kind in ('Payment','Credit') and status = 'Successful' and unapplied > 0;
    if v_acct is null then raise exception 'There is no unused money left on this one.'; end if;
    perform 1 from crm_storage_accounts where id = v_acct for update;
    select unapplied into amt from crm_storage_payments where id = (p->>'payment_id')::uuid;
    amt := amt - crm_storage_apply_pay((p->>'payment_id')::uuid, array(select x::uuid from jsonb_array_elements_text(coalesce(p->'invoice_ids','[]')) x), true);
    if amt <= 0 then raise exception 'Tick an open invoice first.'; end if;
    update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','$'||to_char(amt,'FM999,990.00')||' of unused money applied to invoices.')) where id = v_acct;
    return jsonb_build_object('ok',true,'applied',amt);
  elsif action = 'credit_del' then
    select y.id, y.account_id, y.amount, y.unapplied, y.refunded, y.description into r from crm_storage_payments y where y.id = (p->>'payment_id')::uuid and y.kind = 'Credit' for update;
    if not found then raise exception 'Only a credit can be deleted.'; end if;
    perform 1 from crm_storage_accounts where id = r.account_id for update;
    select coalesce(sum(l.amount),0) into amt from crm_storage_applied l join crm_storage_invoices i on i.id = l.invoice_id and i.status <> 'Void' where l.payment_id = r.id;
    if abs(r.amount - coalesce(r.unapplied,0) - amt) > 0.004 then raise exception 'Part of this credit was used or paid out in a way the CRM did not keep, so it can''t be deleted.'; end if;
    amt := crm_storage_unapply(r.id, amt);
    delete from crm_storage_payments where id = r.id;
    update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Credit of $'||to_char(r.amount,'FM999,990.00')||' deleted ('||coalesce(r.description,'')||').'||case when amt > 0 then ' $'||to_char(amt,'FM999,990.00')||' is owed again.' else '' end)) where id = r.account_id;
    return jsonb_build_object('ok',true,'reopened',amt);

  elsif action = 'close' then
    select * into a from crm_storage_accounts where id = v_id for update; if not found then raise exception 'Storage account not found'; end if;
    select coalesce(sum(balance),0) into amt from crm_storage_invoices where account_id = a.id and status = 'Unpaid';
    if amt > 0 and not (coalesce((p->>'force')::boolean,false) and is_admin) then
      raise exception 'The account balance must be $0 before it can be closed. $% is still owed. Take the payment, or void or change the invoice first.%', to_char(amt,'FM999,990.00'), case when is_admin then ' An admin can also close it anyway in the Close window.' else ' An admin can close it anyway.' end;
    end if;
    update crm_storage_containers set account_id = null where account_id = a.id;
    update crm_storage_accounts set status='Closed', closed_at=now(), date_out=coalesce(nullif(p->>'date','')::date,date_out,today), next_invoice=null, release_requests=0,
      audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Account closed.'||case when amt > 0 then ' $'||to_char(amt,'FM999,990.00')||' was still owed.' else '' end)) where id = a.id;
    return jsonb_build_object('ok',true);
  elsif action = 'reopen' then
    select * into a from crm_storage_accounts where id = v_id for update; if not found then raise exception 'Storage account not found'; end if;
    if a.status = 'Closed' then
      /* billing starts again from the chosen day (today), never for the time it was closed. Closed by mistake today: it just goes on. */
      v_day := (crm_storage_preview(a.id, 'reopen', nullif(p->>'from','')::date)->>'billed_through')::date;
      update crm_storage_accounts set status='Active', closed_at=null, date_out=null, billed_through = v_day, next_invoice = crm_storage_next_date(a, v_day),
        audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Account reopened. Storage is billed from '||to_char(v_day + 1,'FMMM/FMDD/YYYY')||'.')) where id = a.id returning * into a;
    end if;
    return jsonb_build_object('ok',true,'next_invoice',a.next_invoice,'from',a.billed_through + 1);

  elsif action = 'flag_job' then
    insert into crm_storage_flags(opp_id) values (v_id) on conflict do nothing; return jsonb_build_object('ok',true);
  elsif action = 'unflag_job' then
    delete from crm_storage_flags where opp_id = v_id; return jsonb_build_object('ok',true);

  elsif action = 'run_billing' then
    n := 0; res := '[]'; x := '[]';
    for r in select id, acct_no from crm_storage_accounts where status = 'Active' and next_invoice <= today order by acct_no loop
      begin pid := crm_storage_night_bill(r.id, me.name);
        if pid is not null then n := n + 1; res := res || (select jsonb_build_object('id',i.id,'account_id',i.account_id,'inv_no',i.inv_no,'charge',coalesce(i.todo ? 'charge',false),'send',coalesce(i.todo ? 'send',false)) from crm_storage_invoices i where i.id = pid); end if;
      exception when others then x := x || jsonb_build_array(r.acct_no||': '||sqlerrm); perform crm_srv_err('crm_storage_night_bill', sqlerrm, r.id::text); end;
    end loop;
    return jsonb_build_object('created',n,'rows',res,'errors',x);
  elsif action = 'card_link' then
    return crm_storage_card_link(v_id, nullif(p->>'invoice_id','')::uuid, me.name);
  elsif action = 'card_check' then
    perform crm_storage_stripe_sync();
    select * into a from crm_storage_accounts where id = v_id;
    return jsonb_build_object('card_on_file',a.card_on_file,'has_card',a.stripe_pm is not null,
      'open',(select count(*) from crm_storage_stripe where account_id = v_id and status = 'open'),
      'balance',(select coalesce(sum(balance),0) from crm_storage_invoices where account_id = v_id and status='Unpaid'));
  elsif action = 'charge' then
    if nullif(p->>'amount','') is not null and (p->>'amount')::numeric <> (select coalesce(sum(balance),0) from crm_storage_invoices where account_id = v_id and status = 'Unpaid' and (nullif(p->>'invoice_id','') is null or id = (p->>'invoice_id')::uuid)) then
      raise exception 'The balance has changed since this page was opened. Open it again and check the amount.'; end if;
    return crm_storage_charge(v_id, nullif(p->>'invoice_id','')::uuid, me.name);
  elsif action = 'card_email' then
    select * into a from crm_storage_accounts where id = v_id;
    if coalesce(a.email,'') = '' then raise exception 'This account has no email address.'; end if;
    x := crm_mail_call(jsonb_build_object('to',a.email,'bcc','info@elitefurnituremoving.com',
      'subject',coalesce(crm_mail_ovr('storage_card',jsonb_build_object('first_name',split_part(coalesce(a.customer_name,''),' ',1),'customer_name',coalesce(a.customer_name,''),'account_no',a.acct_no,'company','Elite Furniture Moving'))->>'subject','Elite Furniture Moving – secure card form for your storage account'),
      'html','<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:20px"><h2 style="color:#15803d">Elite Furniture Moving</h2><p>Hi '||split_part(coalesce(a.customer_name,''),' ',1)||',</p><p>'||coalesce(crm_mail_ovr('storage_card',jsonb_build_object('first_name',split_part(coalesce(a.customer_name,''),' ',1),'customer_name',coalesce(a.customer_name,''),'account_no',a.acct_no,'company','Elite Furniture Moving'))->>'html','Please use the secure Stripe page below to '||case when nullif(p->>'invoice_id','') is null then 'save the card for your storage account '||a.acct_no||'. It will be used for your monthly storage invoices.' else 'pay your storage invoice.' end)||'</p><p style="margin:22px 0"><a href="'||(p->>'url')||'" style="background:#15803d;color:#fff;text-decoration:none;padding:13px 22px;border-radius:6px;font-weight:bold">'||case when nullif(p->>'invoice_id','') is null then 'Add my card' else 'Pay now' end||'</a></p><p style="font-size:13px;color:#555">Your card number goes straight to Stripe; we never see it. Questions? Call (619) 731-0745.</p></div>',
      'text','Secure card form: '||(p->>'url')));
    if not coalesce((x->>'ok')::boolean,false) then raise exception 'The email did not send: %', coalesce(x->>'error','unknown'); end if;
    update crm_storage_accounts set audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Card form emailed to '||a.email)) where id = a.id;
    return jsonb_build_object('ok',true);
  elsif action = 'card_remove' then
    update crm_storage_accounts set stripe_pm = null, card_on_file = null, auto_collect = false,
      audit = audit || jsonb_build_array(jsonb_build_object('at',now(),'by',me.name,'text','Card removed from the account.')) where id = v_id;
    return jsonb_build_object('ok',true);
  elsif action = 'settings_save' then
    if not is_admin then raise exception 'Only an admin can change storage settings.'; end if;
    update crm_settings set value = value || coalesce(p->'patch','{}') where key = 'storage';
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'Unknown storage action %', action;
end $function$
;

/* ---------- who may call what: all helpers are for the database itself; the page only calls crm_storage and crm_storage_more ---------- */
revoke all on function public.crm_stripe_call(text,text,text,text) from public, anon, authenticated;
revoke all on function public.crm_storage_anchor(crm_storage_accounts) from public, anon, authenticated;
revoke all on function public.crm_storage_day_after(date,int) from public, anon, authenticated;
revoke all on function public.crm_storage_billed_to(crm_storage_accounts) from public, anon, authenticated;
revoke all on function public.crm_storage_next_date(crm_storage_accounts,date) from public, anon, authenticated;
revoke all on function public.crm_storage_disc_rule(text) from public, anon, authenticated;
revoke all on function public.crm_storage_disc_fill(jsonb) from public, anon, authenticated;
revoke all on function public.crm_storage_warehouse_tax(text) from public, anon, authenticated;
revoke all on function public.crm_storage_tax_rule(crm_storage_accounts) from public, anon, authenticated;
revoke all on function public.crm_storage_taxed(jsonb,text,text,text) from public, anon, authenticated;
revoke all on function public.crm_storage_calc(crm_storage_accounts,jsonb,jsonb,boolean) from public, anon, authenticated;
revoke all on function public.crm_storage_put(uuid,jsonb,text,date,date,date,jsonb,text) from public, anon, authenticated;
revoke all on function public.crm_storage_preview(uuid,text,date) from public, anon, authenticated;
revoke all on function public.crm_storage_bill_final(uuid,text,date) from public, anon, authenticated;
revoke all on function public.crm_storage_bill_charges(uuid,text,jsonb) from public, anon, authenticated;
revoke all on function public.crm_storage_link_expire(uuid) from public, anon, authenticated;
revoke all on function public.crm_storage_apply_pay(uuid,uuid[],boolean) from public, anon, authenticated;
revoke all on function public.crm_storage_unapply(uuid,numeric) from public, anon, authenticated;
revoke all on function public.crm_storage_free(uuid,numeric) from public, anon, authenticated;
revoke all on function public.crm_storage_use_unused(uuid) from public, anon, authenticated;
revoke all on function public.crm_storage_void(uuid,text,boolean) from public, anon, authenticated;
revoke all on function public.crm_storage_edit(uuid,text,jsonb) from public, anon, authenticated;
revoke all on function public.crm_storage_lost_charge(uuid,text) from public, anon, authenticated;
revoke all on function public.crm_storage_night_bill(uuid,text) from public, anon, authenticated;
revoke all on function public.crm_storage_night_charge(uuid) from public, anon, authenticated;
revoke all on function public.crm_storage_night_send(uuid) from public, anon, authenticated;
revoke all on function public.crm_storage_reminders() from public, anon, authenticated;
revoke all on procedure public.crm_storage_nightly() from public, anon, authenticated;

/* the nightly timer now saves after every account; reminders run after the late fees and do nothing until they are turned on */
do $$
begin
  if to_regclass('cron.job') is not null then
    if exists (select 1 from cron.job where jobname = 'crm-storage-billing') then perform cron.schedule('crm-storage-billing','17 9 * * *','call public.crm_storage_nightly()'); end if;
    perform cron.schedule('crm-storage-reminders','37 9 * * *','select public.crm_storage_reminders()');
  end if;
end $$;
notify pgrst, 'reload schema';
