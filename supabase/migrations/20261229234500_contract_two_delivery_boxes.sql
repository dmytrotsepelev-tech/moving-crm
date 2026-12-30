-- Dec 29, 2026 (Daniel): the contracts keep only the two delivery boxes for a customer who is there (customer and mover). The part
-- "Pre-authorization and Acceptance of Delivery" with its two boxes is left out of the page. The Smart Moving templates themselves are not
-- changed (sm_doc_templates), and contracts that are already signed keep the page stored with their signature.
create or replace function public.crm_contract_two_boxes(b text) returns text language plpgsql immutable set search_path to 'public' as $f$
declare a int; s int; e int; k int; h text; row_at int; t text; u text; stop int;
begin
  if b is null or regexp_count(b, 'class="signature fr') <> 6 then return b; end if;
  a := position('Pre-authorization and Acceptance of Delivery' in b);
  if a = 0 or position('Shipper hereby accepts delivery' in b) < a then return b; end if;
  -- the text on the left
  s := a - position(reverse('<td') in reverse(left(b, a - 1))) - 2;
  e := a + position('</td>' in substr(b, a)) + 4;
  h := left(b, s - 1) || substr(b, e);
  -- the first two boxes of the row under it
  k := position('Shipper hereby accepts delivery' in h);
  row_at := k + position('<tr' in substr(h, k)) - 1;
  t := substr(h, row_at);
  for i in 1..2 loop
    a := position('<td' in t); e := position('</td>' in t);
    if a = 0 or e < a then return b; end if;
    t := left(t, a - 1) || substr(t, e + 5);
  end loop;
  -- the two that stay use the whole width
  stop := position('</tr>' in t);
  t := regexp_replace(left(t, stop - 1), 'width: *[0-9.]+%', 'width: 50%', 'g') || substr(t, stop);
  u := substr(h, s, row_at - s);
  u := regexp_replace(u, 'width: *[0-9.]+%', 'width: 100%', 'g');
  h := left(h, s - 1) || u || t;
  if regexp_count(h, 'class="signature fr') <> 4 or position('Shipper Accepts Delivery' in h) = 0 then return b; end if;
  return h;
end $f$;

do $mig$
declare d text; n text; ids text := $a$'8bda95f0-3aa1-4425-bc77-b3e50064f192','7cb7e4f3-6900-480a-afc9-b5140059d5d4','a88c1361-d5bc-49ae-9d37-b3e500650754'$a$;
begin
  d := pg_get_functiondef('public.crm_sm_tpl(text)'::regprocedure);
  n := replace(replace(d, $a$'body',e.body,$a$, $a$'body',case when did like '%-contract' then crm_contract_two_boxes(e.body) else e.body end,$a$), $a$'body',t.body,$a$, $a$'body',case when did like '%-contract' then crm_contract_two_boxes(t.body) else t.body end,$a$);
  if n = d then raise exception 'two boxes: piece 1'; end if; execute n;
  d := pg_get_functiondef('public.crm_doc_templates(jsonb)'::regprocedure);
  n := replace(d, $a$'type',type,'body',body,$a$, $a$'type',type,'body',case when id in ($a$||ids||$a$) and not coalesce((p->>'old')::boolean,false) then crm_contract_two_boxes(body) else body end,$a$);
  if n = d then raise exception 'two boxes: piece 2'; end if; execute n;
end $mig$;
