-- Home and Customers, the small SmartMoving items (Dec 29, 2026). Deletes nothing, contacts nobody.
-- 1. a contact can have several phones, each with a type, and be marked as consignee; becoming the primary contact carries them along
-- 2. the customer page gets the customer's Mailchimp status (read only)
-- 3. My Account: office number
-- 4. Job Revenue on Home: money kept from a cancelled job counts on the day it was cancelled, as in Smart Moving
alter table public.crm_contacts add column if not exists phones jsonb not null default '[]'::jsonb, add column if not exists phone_type text, add column if not exists consignee boolean not null default false;
alter table public.crm_user_prefs add column if not exists office text;

create or replace function crm_private.phone_list(p jsonb) returns jsonb language sql immutable set search_path to 'public' as $f$
  select coalesce(jsonb_agg(jsonb_build_object('n',left(trim(x->>'n'),30),'type',left(coalesce(nullif(trim(x->>'type'),''),'Other'),20)) order by o),'[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(p)='array' then p else '[]'::jsonb end) with ordinality t(x,o) where o<=5 and length(crm_digits(x->>'n'))>=10 $f$;
revoke all on function crm_private.phone_list(jsonb) from public, anon, authenticated;

do $do$
declare d text; a text; b text;
begin
  -- crm_client
  d := replace(pg_get_functiondef('public.crm_client(text,jsonb)'::regprocedure), chr(13), '');
  if position('phone_list' in d)=0 then
    a := $a$    if coalesce((p->>'primary')::boolean,false) then$a$;
    b := $b$    if p ? 'phones' then
      update crm_contacts set phones=crm_private.phone_list(p->'phones'), phone_type=nullif(left(trim(coalesce(p->>'phone_type','')),20),''), consignee=coalesce((p->>'consignee')::boolean,false) where id=c.id returning * into c;
    end if;
$b$;
    if position(a in d)=0 then raise exception 'crm_client: primary not found'; end if;
    d := replace(d, a, b||a);
    a := $a$      insert into crm_activities(opp_id,kind,body,created_by) values (v_opp,'status','Primary contact changed to '||c.name,me.name);$a$;
    b := $b$      if c.phone is not null then
        update crm_contacts set phone_type=nullif(r.extra->>'phone_type',''), consignee=false, phones=crm_private.phone_list(case when jsonb_typeof(r.extra->'phones')='array' then r.extra->'phones'
          when nullif(r.extra->>'phone2','') is not null then jsonb_build_array(jsonb_build_object('n',r.extra->>'phone2','type',r.extra->>'phone2_type')) end) where id=c.id;
        update crm_opportunities x set extra=(coalesce(x.extra,'{}'::jsonb)-'phone2'-'phone2_type')||jsonb_build_object('phone_type',coalesce(c.phone_type,'Mobile'),'phones',c.phones) where x.id=any(ids);
      end if;
$b$;
    if position(a in d)=0 then raise exception 'crm_client: activity not found'; end if;
    d := replace(d, a, b||a);
    a := $a$'primary', nullif(trim(r.extra->>'primary_name'),''),$a$;
    if position(a in d)=0 then raise exception 'crm_client: answer not found'; end if;
    d := replace(d, a, $b$'mc', (select jsonb_build_object('st',m.status,'list',m.list_name,'at',m.synced_at,'tags',m.tags) from crm_mailchimp m where lower(m.email)=lower(trim(r.email)) limit 1), $b$||a);
    execute d;
  end if;

  -- crm_my_account
  d := replace(pg_get_functiondef('public.crm_my_account(jsonb)'::regprocedure), chr(13), '');
  if position('''office''' in d)=0 then
    a := $a$(p ? 'mobile' or p ? 'off')$a$;
    if position(a in d)=0 then raise exception 'crm_my_account: save not found'; end if;
    d := replace(d, a, $b$(p ? 'mobile' or p ? 'off' or p ? 'office')$b$);
    a := $a$, updated_at = now() where email=k;$a$;
    if position(a in d)=0 then raise exception 'crm_my_account: update not found'; end if;
    d := replace(d, a, $b$, office = case when p ? 'office' then nullif(left(trim(coalesce(p->>'office','')),40),'') else office end$b$||a);
    a := $a$'mobile',r.mobile,$a$;
    if position(a in d)=0 then raise exception 'crm_my_account: answer not found'; end if;
    d := replace(d, a, a||$b$'office',coalesce(r.office,''),$b$);
    execute d;
  end if;

  -- crm_home_sm
  d := replace(pg_get_functiondef('public.crm_home_sm(jsonb)'::regprocedure), chr(13), '');
  if position('Deposit kept' in d)=0 then
    a := $a$  analyze _hs_o; analyze _hs_ev; analyze _hs_j;$a$;
    if position(a in d)=0 then raise exception 'crm_home_sm: jobs not found'; end if;
    d := replace(d, a, $b$  -- a cancelled job whose deposit was kept is revenue on the day it was cancelled (checked against Smart Moving's March and April 2026)
  insert into _hs_j select o.q, o.q||'-1', ev.d, null, true, coalesce(c.payments_total,0), 'Deposit kept'
  from _hs_o o join _hs_ev ev on ev.q=o.q and ev.k='cancel' join crm_opportunities c on c.quote_number=o.q
  where o.st=20 and coalesce(c.payments_total,0)>0;
$b$||a);
    a := $a$from _hs_j where d >= date '2026-09-01'$a$;
    if position(a in d)=0 then raise exception 'crm_home_sm: list not found'; end if;
    d := replace(d, a, a||$b$ or typ='Deposit kept'$b$);
    a := $a$'svc',coalesce(j.typ,svc),'d',j.d,'amt',j.amt)$a$;
    if position(a in d)=0 then raise exception 'crm_home_sm: row not found'; end if;
    d := replace(d, a, $b$'svc',case when j.typ='Deposit kept' then svc else coalesce(j.typ,svc) end,'d',case when j.typ='Deposit kept' then o.sd else j.d end,'cd',case when j.typ='Deposit kept' then j.d end,'amt',j.amt)$b$);
    execute d;
  end if;
end $do$;
update public.crm_home_sm_cache set at = at - interval '1 hour';
notify pgrst, 'reload schema';
