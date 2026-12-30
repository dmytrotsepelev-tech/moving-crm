-- Dec 29, 2026 (Daniel): "The customer signature box is not working. And mover signature boxes are not working."
-- The delivery box of the customer and the mover's boxes can be signed on the customer's page at any time, also before the contract itself
-- is signed. Such a signature waits with the document (doc_id, no sig_id) and joins the contract when the customer signs it. Until then it can be drawn again.
alter table public.crm_box_signs alter column sig_id drop not null;
alter table public.crm_box_signs add column if not exists doc_id text;
alter table public.crm_box_signs drop constraint if exists crm_box_signs_owner;
alter table public.crm_box_signs add constraint crm_box_signs_owner check (sig_id is not null or doc_id is not null);
create unique index if not exists crm_box_signs_waiting on public.crm_box_signs(opp_id, doc_id, box) where sig_id is null and not voided;

create or replace function public.crm_portal_mover_sign(token uuid, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare r crm_opportunities; g crm_signatures; did text := nullif(p->>'doc',''); sig text; nm text; lab text; b int; ttl text; done boolean;
begin
  select * into r from crm_opportunities where portal_token = token for update;
  if not found then raise exception 'This link is not available. Please contact us.'; end if;
  if did is null or did not like '%-contract' or did = 'storage-contract' then raise exception 'Unknown document'; end if;
  select * into g from crm_signatures where opp_id = r.id and doc_id = did and not coalesce(voided,false) order by signed_at desc limit 1;
  done := found;
  if not done then
    select e.doc->>'title' into ttl from crm_settings s, jsonb_array_elements(s.value) as e(doc) where s.key = 'docs' and jsonb_typeof(s.value) = 'array' and e.doc->>'id' = did limit 1;
    if not found then raise exception 'Unknown document'; end if;
  else ttl := g.doc_title; end if;
  if p->>'action' = 'sign' then
    if done and g.closed_at is not null then raise exception 'This document was completed by the office. Nothing can be added to it.'; end if;
    if not done and r.status not in ('lead','opportunity','booked','completed') then raise exception 'This job is no longer open. Please contact us.'; end if;
    b := (p->>'box')::int; sig := p->>'signature'; nm := trim(coalesce(p->>'name',''));
    if b is null or b not in (1,3,4,5) then raise exception 'Unknown signature box'; end if;
    lab := case b when 1 then 'Mover Signature (pickup)' when 3 then 'Mover Signature (pre-authorized delivery)' when 4 then 'Customer Signature (delivery)' else 'Mover Signature (delivery)' end;
    if length(nm) < 3 or length(nm) > 80 then raise exception 'Type the full name.'; end if;
    if sig is null or sig !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or length(sig) > 400000 then raise exception 'Please draw the signature.'; end if;
    if done then
      if exists(select 1 from crm_box_signs where sig_id = g.id and box = b and not voided) then raise exception 'This box is already signed.'; end if;
    else update crm_box_signs set voided = true where opp_id = r.id and doc_id = did and sig_id is null and box = b and not voided; end if;
    insert into crm_box_signs(sig_id,opp_id,doc_id,box,label,signed_name,signature,ip,ua,by_user) values (g.id,r.id,did,b,lab,nm,sig,crm_req_ip(),left(p->>'ua',300),case when b = 4 then 'Customer (customer page)' else 'Mover (customer page)' end);
    insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'status',coalesce(ttl,'Contract')||': '||lab||' signed by '||nm||' on the customer page'||case when done then '' else ' (the contract itself is not signed yet)' end,case when b = 4 then 'Customer' else 'Mover' end);
  end if;
  return jsonb_build_object('signed', done, 'open', case when done then g.closed_at is null else r.status in ('lead','opportunity','booked','completed') end,
    'boxes', (select coalesce(jsonb_agg(jsonb_build_object('box',x.box,'name',x.signed_name,'img',x.signature,'at',x.signed_at) order by x.box),'[]'::jsonb) from crm_box_signs x
      where not x.voided and x.opp_id = r.id and case when done then x.sig_id = g.id else x.sig_id is null and x.doc_id = did end));
end $function$;

do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('public.crm_sign_doc(public.crm_opportunities,jsonb,text,text)'::regprocedure);
  n := replace(d, $a$  return new_id;$a$, $a$  update crm_box_signs set sig_id = new_id where opp_id = r.id and doc_id = did and sig_id is null and not voided;
  return new_id;$a$);
  if n = d then raise exception 'contract_boxes: piece not found in crm_sign_doc'; end if; execute n;
end $mig$;
