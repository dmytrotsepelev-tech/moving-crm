-- Dec 29, 2026 (Daniel): a deposit paid by card is charged as it is ($300 stays $300) and its 3% card fee goes on the job's bill as its own line.
-- Counts only for deposits whose payment page was opened after crm_settings 'deposit_fee'.from (no value = off): earlier customers were told there is no fee.
-- The fee follows what stays on the card: a full refund takes it off, a partial refund leaves 3% of the rest.
create or replace function public.crm_dep_card(p_opp uuid, p_from timestamptz) returns numeric language sql stable security definer set search_path to 'public' as $f$
  with d as (select p.* from crm_payments p
     where p.opp_id = p_opp and p.kind = 'deposit' and p.amount > 0 and not coalesce(p.voided,false) and coalesce(p.confirmed,true)
       and p.method ~* 'card' and p.method !~* 'smart ?moving|debit' and coalesce(p.note,'') !~* 'card fee\)'
       and (p_from is null or (p.created_at >= p_from
         and not exists (select 1 from crm_stripe_sessions x where x.opp_id = p_opp and x.created_at < p_from and position(x.id in coalesce(p.note,'')) > 0)
         and not exists (select 1 from crm_pay_sessions x where x.opp_id = p_opp and x.created_at < p_from
                          and (position(x.id in coalesce(p.note,'')) > 0 or position(coalesce(x.payment_intent,'~') in coalesce(p.note,'')) > 0)))))
  select greatest(0, coalesce((select sum(amount) from d),0) + coalesce((select sum(n.amount) from crm_payments n
     where n.opp_id = p_opp and not coalesce(n.voided,false) and exists (select 1 from d) and
       (n.adj_of in (select id from d)
        or (n.adj_of is null and n.amount < 0 and n.method ~* 'card' and (n.kind = 'deposit'
            or (n.kind = 'refund' and not exists (select 1 from crm_payments q where q.opp_id = p_opp and q.amount > 0 and not coalesce(q.voided,false) and q.method ~* 'card' and q.kind not in ('deposit','tip'))))))),0)) $f$;

create or replace function public.crm_dep_fee(p_opp uuid) returns numeric language sql stable security definer set search_path to 'public' as $f$
  select coalesce((select round(crm_dep_card(o.id, (s.value->>'from')::timestamptz) * crm_fee_pct() / 100, 2)
      from crm_opportunities o, crm_settings s
     where o.id = p_opp and o.actual_total is null and s.key = 'deposit_fee' and nullif(s.value->>'from','') is not null), 0) $f$;

create or replace function public.crm_dep_fee_name(p_base numeric) returns text language sql stable set search_path to 'public' as $f$
  select 'Credit card fee '||trim_scale(crm_fee_pct())||'% (on the $'||regexp_replace(to_char(p_base,'FM999,990.00'),'\.00$','')||' card deposit)' $f$;

create or replace function public.crm_dep_fee_line(p_opp uuid) returns jsonb language sql stable security definer set search_path to 'public' as $f$
  select case when crm_dep_fee(p_opp) > 0 then jsonb_build_object('k','ch','cat','Other','disc',0,'amount',crm_dep_fee(p_opp),'detail','',
      'label',crm_dep_fee_name(crm_dep_card(p_opp,(select (value->>'from')::timestamptz from crm_settings where key='deposit_fee')))) end $f$;

-- final charges already posted: the fee line in them follows a refund too ("on the $300 card deposit" or, on job 17366, "card payment")
create or replace function public.crm_dep_fee_sync() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare a crm_job_acct; l jsonb; m text[]; base numeric; net numeric; amt numeric; ls jsonb := '[]'; diff numeric := 0; t0 numeric; t1 numeric; bn numeric;
begin
  if new.kind not in ('deposit','refund','adjustment') then return new; end if;
  select * into a from crm_job_acct where opp_id = new.opp_id;
  if a.opp_id is null or jsonb_typeof(a.final->'lines') is distinct from 'array' or a.final::text !~* 'card fee [\d.]+% \(on the \$' then return new; end if;
  net := crm_dep_card(new.opp_id, null);
  for l in select value from jsonb_array_elements(a.final->'lines') loop
    m := regexp_match(l->>'name', '^Credit card fee ([\d.]+)% \(on the \$([\d,.]+) card (deposit|payment)\)$', 'i');
    if m is not null then
      base := replace(m[2],',','')::numeric;
      if net < base then
        amt := round(net * m[1]::numeric / 100, 2);
        diff := diff + amt - coalesce((l->>'amount')::numeric,0);
        if net = 0 then continue; end if;
        l := l || jsonb_build_object('amount', amt, 'name', replace(l->>'name', '$'||m[2], '$'||regexp_replace(to_char(net,'FM999,990.00'),'\.00$','')));
      end if;
    end if;
    ls := ls || jsonb_build_array(l);
  end loop;
  if diff = 0 then return new; end if;
  select coalesce(actual_total,(a.final->>'final_total')::numeric,0) into t0 from crm_opportunities where id = new.opp_id;
  bn := (a.final->>'before_nte')::numeric;
  t1 := case when bn > t0 then least(t0, bn + diff) else t0 + diff end;
  update crm_job_acct set final = final || jsonb_build_object('lines', ls, 'final_total', t1) || case when bn is not null then jsonb_build_object('before_nte', bn + diff) else '{}'::jsonb end,
     charges_at = now(), updated_at = now(), updated_by = 'Card refund' where opp_id = new.opp_id;
  update crm_opportunities set actual_total = t1, updated_at = now() where id = new.opp_id and actual_total is not null;
  insert into crm_activities(opp_id,kind,body,created_by) values (new.opp_id,'note','Card deposit refunded: the card fee on it came off the final charges. Total $'||to_char(t0,'FM999,990.00')||' → $'||to_char(t1,'FM999,990.00')||'.','System');
  return new;
exception when others then raise warning 'crm_dep_fee_sync: %', sqlerrm; return new; -- never stop a payment from being saved
end $f$;
drop trigger if exists crm_payments_zz_dep_fee on public.crm_payments;
create trigger crm_payments_zz_dep_fee after insert or update of voided, amount on public.crm_payments for each row execute function public.crm_dep_fee_sync();

revoke all on function public.crm_dep_card(uuid,timestamptz), public.crm_dep_fee(uuid), public.crm_dep_fee_line(uuid), public.crm_dep_fee_name(numeric), public.crm_dep_fee_sync() from public, anon, authenticated;
grant execute on function public.crm_dep_card(uuid,timestamptz), public.crm_dep_fee(uuid), public.crm_dep_fee_line(uuid), public.crm_dep_fee_name(numeric) to service_role;

do $m$
declare s text; e record; n int; o oid;
begin
  for e in select * from (values
    ('crm_contract_now','r crm_opportunities',1,$a$    return jsonb_build_object('total', r.est_total, 'calc', c, 'src', 'estimate', 'paid', r.payments_total,$a$,
      $b$    x := crm_dep_fee_line(r.id);
    if x is not null and r.est_total is not null then
      s := (x->>'amount')::numeric;
      c := c || jsonb_build_object('lines', case when jsonb_typeof(c->'lines') = 'array' then c->'lines' else '[]'::jsonb end || jsonb_build_array(x), 'total', r.est_total + s)
             || case when jsonb_typeof(c->'subtotal') = 'number' then jsonb_build_object('subtotal', (c->>'subtotal')::numeric + s) else '{}'::jsonb end;
      return jsonb_build_object('total', r.est_total + s, 'dep_fee', s, 'calc', c, 'src', 'estimate', 'paid', r.payments_total,
        'at', greatest((select max(l.at) from crm_total_log l where l.opp_id = r.id), (select max(p.created_at) from crm_payments p where p.opp_id = r.id and p.kind = 'deposit')));
    end if;
    return jsonb_build_object('total', r.est_total, 'calc', c, 'src', 'estimate', 'paid', r.payments_total,$b$),
    ('crm_sign_doc','r crm_opportunities, p jsonb, via text, by_user text',1,$a$est is not null and cn->>'src' = 'final' then$a$,$b$est is not null and (cn->>'src' = 'final' or cn ? 'dep_fee') then$b$),
    ('crm_sign_ready','r crm_opportunities, p jsonb',1,$a$est is not null and cn->>'src' = 'final' then$a$,$b$est is not null and (cn->>'src' = 'final' or cn ? 'dep_fee') then$b$),
    ('crm_portal_pay','p jsonb',1,$a$  tot := coalesce(o.actual_total, o.signed_total, o.est_total, 0);$a$,$b$  tot := coalesce(o.actual_total, o.signed_total, o.est_total, 0) + crm_dep_fee(o.id);$b$),
    ('crm_portal_pay','p jsonb',1,$a$'balance', bal, 'fee', fee,$a$,$b$'balance', bal, 'dep_fee', crm_dep_fee(o.id), 'fee', fee,$b$),
    ('crm_payx','action text, p jsonb',1,$a$tot := coalesce(o.actual_total,o.signed_total,o.est_total,0); paid$a$,$b$tot := coalesce(o.actual_total,o.signed_total,o.est_total,0) + crm_dep_fee(o.id); paid$b$),
    ('crm_pay_receipt','o crm_opportunities, p_amount numeric, p_fee numeric, p_kind text, p_card text, p_ref text',1,$a$coalesce(o.actual_total,o.signed_total,o.est_total,0) - paid$a$,$b$coalesce(o.actual_total,o.signed_total,o.est_total,0) + crm_dep_fee(o.id) - paid$b$),
    ('crm_pay_receipt','o crm_opportunities, p_amount numeric, p_fee numeric, p_kind text, p_card text, p_ref text',1,$a$   ||'<tr><td style="padding:6px 0">Balance remaining</td>$a$,
      $b$   ||case when p_kind='deposit' and crm_dep_fee(o.id)>0 then '<tr><td style="padding:6px 0;border-bottom:1px solid #eee">'||trim_scale(crm_fee_pct())||'% card fee, added to your bill</td><td style="text-align:right;border-bottom:1px solid #eee">$'||to_char(crm_dep_fee(o.id),'FM999,990.00')||'</td></tr>' else '' end
   ||'<tr><td style="padding:6px 0">Balance remaining</td>$b$),
    ('crm_crew_job','r crm_opportunities, me_name text',1,$a$then coalesce(r.actual_total,r.est_total) end,'paid'$a$,$b$then coalesce(r.actual_total,r.est_total+crm_dep_fee(r.id)) end,'paid'$b$),
    ('crm_crew_job','r crm_opportunities, me_name text',1,$a$then r.estimate#>'{calc,lines}' end,'rooms'$a$,$b$then crm_contract_now(r)#>'{calc,lines}' end,'rooms'$b$),
    ('crm_trips','p jsonb',1,$a$'balance',coalesce(o.actual_total,o.est_total,0)-coalesce(o.payments_total,0),'total',coalesce(o.actual_total,o.est_total)$a$,$b$'balance',coalesce(o.actual_total,o.est_total,0)+crm_dep_fee(o.id)-coalesce(o.payments_total,0),'total',coalesce(o.actual_total,o.est_total+crm_dep_fee(o.id))$b$),
    ('crm_acct_base','p_id uuid, d1 date, d2 date',1,$a$o.actual_total, r.act, o.est_total, 0) bill_v$a$,$b$o.actual_total, r.act, o.est_total + crm_dep_fee(o.id), 0) bill_v$b$),
    ('crm_acct','action text, p jsonb',1,$a$      'estimate', (select o.estimate from crm_opportunities o where o.id = v_id),$a$,$b$      'dep_fee', crm_dep_fee_line(v_id),
      'estimate', (select o.estimate from crm_opportunities o where o.id = v_id),$b$)
  ) v(f,g,c,a,b) loop
    select p.oid into strict o from pg_proc p where p.proname=e.f and p.pronamespace='public'::regnamespace and pg_get_function_identity_arguments(p.oid)=e.g;
    s := replace(pg_get_functiondef(o),chr(13),'');
    n := (length(s)-length(replace(s,e.a,'')))/length(e.a);
    if n <> e.c then raise exception '%: expected % of "%", found %', e.f, e.c, left(e.a,70), n; end if;
    execute replace(s,e.a,e.b);
  end loop;
end $m$;

-- on from the moment it was applied (Dec 29, 2026, 5:15 PM Pacific): the new wording had been live for hours
insert into crm_settings(key,value) values ('deposit_fee', jsonb_build_object('from', now())) on conflict (key) do nothing;
