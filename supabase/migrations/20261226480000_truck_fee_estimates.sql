-- Dec 26, 2026 (Daniel): on a long-distance job with a truck fee, the truck fee is not the price of the move.
-- The customer sees the truck fee and the hourly rate for loading and unloading, never one total: estimate page, email, deposit page.
-- Same rule as truckFee() in index.html. Copies signed before this keep the page they were signed on (shown = false).
create or replace function public.crm_truck_fee(r crm_opportunities) returns jsonb
language plpgsql stable set search_path to 'public' as $f$
declare ls jsonb; fee numeric; tt text; lt text; rate text; men text; inc boolean; hr text; rest numeric; disc numeric; more text;
begin
  if coalesce(r.move_type,'') !~* '(inter|intra|long)' or jsonb_typeof(r.estimate#>'{calc,lines}') is distinct from 'array' then return null; end if;
  ls := r.estimate#>'{calc,lines}';
  with l as (select e, n, coalesce(e->>'label','') lb, coalesce(e->>'detail','') dt, coalesce(nullif(e->>'amount','')::numeric,0) amt, coalesce(nullif(e->>'disc','')::numeric,0) dsc
               from jsonb_array_elements(ls) with ordinality x(e,n) where jsonb_typeof(e)='object'),
       k as (select *, (coalesce(e->>'cat','')='MovingLabor' or (lb !~* 'truck' and lb ~* '(hourly|labor|loading and unloading)')) lab from l)
  select sum(amt-dsc) filter (where not lab and lb ~* 'truck' and amt>0),
         string_agg(lb,' ' order by n) filter (where not lab and lb ~* 'truck' and amt>0),
         (array_agg(lb||' '||dt order by n) filter (where lab))[1],
         coalesce(sum(amt-dsc) filter (where not lab and not (lb ~* 'truck' and amt>0)),0), sum(amt-dsc) - nullif((r.estimate#>>'{calc,total}')::numeric,0)
    into fee, tt, lt, rest, disc from k;
  if tt is null then return null; end if;
  rate := coalesce(substring(lt from '(?i)\$\s*([0-9,.]+)\s*(?:/|per)\s*h'), substring(tt from '(?i)\$\s*([0-9,.]+)\s*(?:/|per)\s*h'), substring(tt from '(?i)loading[^$]*\$\s*([0-9,.]+)'));
  rate := nullif(rtrim(replace(rate,',',''),'.'),'');
  if rate !~ '^[0-9]+(\.[0-9]+)?$' or rate::numeric = 0 then rate := null; end if;
  men := coalesce(substring(lt from '(?i)([0-9]+)\s*(?:movers?|men\M|crew)'), substring(tt from '(?i)([0-9]+)\s*(?:movers?|men\M|crew)'));
  inc := tt ~* '1 hour (of )?loading( and)? 1 hour (of )?unloading[^)]*(includ|free)';
  hr := case when rate is null then 'an hourly rate' else '$'||to_char(rate::numeric,'FM999,990.00')||' per hour' end||coalesce(' for '||men||' movers','')||' for loading and unloading';
  more := case when rest <> 0 then ', plus $'||to_char(rest,'FM999,990.00')||' for the other charges listed' else '' end||case when disc > 0.005 then ', less a $'||to_char(disc,'FM999,990.00')||' discount' else '' end;
  return jsonb_build_object('fee', fee, 'rate', rate::numeric, 'inc', inc,
    'text', 'a truck fee of $'||to_char(fee,'FM999,990.00')||' plus '||hr||case when inc then ', with 1 hour of loading and 1 hour of unloading included' else '' end||more,
    'cell', 'Truck fee $'||to_char(fee,'FM999,990.00')||' plus '||hr||more,
    'note', 'The final price depends on the hours it takes to load and unload.',
    'shown', not (r.signed_at is not null and r.est_total is not distinct from r.signed_total) or coalesce(r.signed_doc#>>'{answers,tf}','')='1');
end $f$;
revoke all on function public.crm_truck_fee(crm_opportunities) from public, anon, authenticated;

do $do$
declare d text; n text; pr text[]; i int;
  procedure_missing constant text := 'text to change not found in ';
begin
  -- 1. which header and footer notes the estimate page shows: a truck fee job is non-binding (his own Smart Moving notes for that)
  d := pg_get_functiondef('public.crm_portal_type(uuid)'::regprocedure);
  n := replace(d, 'select case when o.move_type = ''Interstate'' then ''Interstate''', 'select coalesce((crm_truck_fee(o)->>''shown'')::boolean,false) as tf, case when o.move_type = ''Interstate'' then ''Interstate''');
  n := replace(n, '           (coalesce(o.estimate->>''method'','''') in', '           not coalesce((crm_truck_fee(o)->>''shown'')::boolean,false) and (coalesce(o.estimate->>''method'','''') in');
  n := replace(n, 'case when o.pricing_method ilike ''mileage%'' then', 'case when o.pricing_method ilike ''mileage%'' or coalesce((crm_truck_fee(o)->>''shown'')::boolean,false) then');
  if (length(n)-length(replace(n,'crm_truck_fee','')))/length('crm_truck_fee') <> 3 then raise exception '%crm_portal_type', procedure_missing; end if;
  execute n;

  -- 2. the page is told when a copy was signed in the truck fee layout
  d := pg_get_functiondef('public.crm_portal_payload(crm_opportunities)'::regprocedure);
  n := replace(d, '''signed_inits'', case when c.cur then r.signed_doc->''answers''->''inits'' end)', '''signed_inits'', case when c.cur then r.signed_doc->''answers''->''inits'' end,'||chr(10)||'    ''signed_tf'', c.cur and coalesce(r.signed_doc#>>''{answers,tf}'','''') = ''1'')');
  if n = d then raise exception '%crm_portal_payload', procedure_missing; end if;
  execute n;

  -- 3. the estimate email
  d := pg_get_functiondef('public.crm_mail_estimate(crm_opportunities,text,text)'::regprocedure);
  pr := array[
    'declare hr text;', 'declare tf jsonb; hr text;',
    '  if kind = ''new_lead'' then'||chr(10)||'    subj', '  -- Dec 26, 2026 (Daniel): truck fee jobs show the truck fee and the hourly rate, never a total'||chr(10)||'  tf := case when kind <> ''new_lead'' then crm_truck_fee(r) end;'||chr(10)||'  if not coalesce((tf->>''shown'')::boolean,false) then tf := null; end if;'||chr(10)||'  if tf is not null then hr := tf->>''text''; end if;'||chr(10)||'  if kind = ''new_lead'' then'||chr(10)||'    subj',
    'case when hr is not null then ''hourly estimate is ready: ''||hr else', 'case when tf is not null then ''estimate is ready: ''||hr||''. ''||rtrim(tf->>''note'',''.'') when hr is not null then ''hourly estimate is ready: ''||hr else',
    'case when hr is not null then ''Hourly rate'' when', 'case when tf is not null then ''Price'' when hr is not null then ''Hourly rate'' when',
    '<b>''||coalesce(hr,total)||''</b></td></tr>'' end', '<b>''||coalesce(tf->>''cell'',hr,total)||''</b>''||coalesce(''<br><span style="font-size:13px;color:#5b6660">''||(tf->>''note'')||''</span>'','''')||''</td></tr>'' end'];
  for i in 1..array_length(pr,1)/2 loop
    n := replace(d, pr[2*i-1], pr[2*i]);
    if n = d then raise exception '%crm_mail_estimate %', procedure_missing, i; end if;
    d := n;
  end loop;
  execute d;

  -- 4. the deposit page
  d := pg_get_functiondef('public.crm_portal_pay(jsonb)'::regprocedure);
  n := replace(d, '''status'', o.status, ''total'', tot,', '''status'', o.status, ''truck_fee'', o.actual_total is null and coalesce(dep_due or (crm_truck_fee(o)->>''shown'')::boolean,false) and crm_truck_fee(o) is not null, ''total'', tot,');
  if n = d then raise exception '%crm_portal_pay', procedure_missing; end if;
  execute n;
end $do$;
