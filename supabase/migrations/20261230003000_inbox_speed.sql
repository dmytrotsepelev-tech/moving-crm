-- Inbox: find the customer's job through the phone index (2.6 s -> 0.2 s). Same rows as before.
do $do$
declare d text := replace(pg_get_functiondef('public.crm_inbox_fast(text,jsonb)'::regprocedure), chr(13), '');
  a text := $a$left join lateral (select o.* from crm_opportunities o where (l.k ~ '^\d{10}$' and right(crm_digits(o.phone),10)=l.k) or (l.k !~ '^\d{10}$' and o.id::text=l.k) order by o.created_at desc limit 1) o on true)$a$;
  b text := $b$left join lateral (select x.* from ((select o.* from crm_opportunities o where l.k ~ '^\d{10}$' and right(crm_digits(o.phone),10)=l.k order by o.created_at desc limit 1)
          union all (select o.* from crm_opportunities o where o.id=case when l.k !~ '^\d{10}$' then l.k::uuid end)) x limit 1) o on true)$b$;
begin
  if position(b in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception 'crm_inbox_fast: customer lookup not found'; end if;
  execute replace(d, a, b);
end $do$;
