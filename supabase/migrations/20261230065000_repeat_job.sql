-- Repeat a job on more dates (Daniel, Dec 29 2026: ten more SmartMoving features; SmartMoving repeats jobs for customers who book again and again).
-- Each date gets its own open quote, copied the same way as Duplicate (customer, addresses, crew, price, contacts), with the move date filled in.
-- Nothing is booked, signed or sent: a person opens each quote and books it. At most 24 dates a time, none in the past.
create or replace function public.crm_repeat_job(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare me crm_users := crm_me(); src crm_opportunities; d date; nid uuid; made jsonb := '[]'::jsonb; n int := 0;
  today date := (now() at time zone 'America/Los_Angeles')::date; who text := coalesce(nullif(me.name,''), me.email, 'Office');
begin
  select * into src from crm_opportunities where id = (p->>'id')::uuid;
  if not found then raise exception 'Record not found'; end if;
  if jsonb_typeof(p->'dates') <> 'array' or jsonb_array_length(p->'dates') = 0 then raise exception 'Pick at least one date'; end if;
  if jsonb_array_length(p->'dates') > 24 then raise exception 'At most 24 dates at a time'; end if;
  for d in select distinct x::date from jsonb_array_elements_text(p->'dates') x order by 1 loop
    if d < today then raise exception 'The date % is in the past', to_char(d,'MM/DD/YYYY'); end if;
    if d > today + 730 then raise exception 'The date % is more than two years away', to_char(d,'MM/DD/YYYY'); end if;
    nid := crm_sales_duplicate(src.id, who);
    update crm_opportunities set service_date = d, lead_status = 'Repeat', extra = coalesce(extra,'{}'::jsonb) || jsonb_build_object('repeat_of', src.quote_number) where id = nid;
    update crm_activities set body = 'Repeat of quote #'||src.quote_number||' for '||to_char(d,'MM/DD/YYYY') where opp_id = nid and kind = 'note' and body like 'Duplicated from quote #%';
    made := made || jsonb_build_object('id', nid, 'quote', (select quote_number from crm_opportunities where id = nid), 'date', d);
    n := n + 1;
  end loop;
  update crm_activities set deleted = true where opp_id = src.id and kind = 'note' and body = 'Duplicated to a new quote' and created_at > now() - interval '1 minute';
  insert into crm_activities(opp_id, kind, body, created_by) values (src.id, 'note', 'Repeated on '||n||' more date'||case when n=1 then '' else 's' end||': '||
    (select string_agg('#'||(m->>'quote')||' '||to_char((m->>'date')::date,'MM/DD/YYYY'), ', ') from jsonb_array_elements(made) m), who);
  return jsonb_build_object('made', made);
end $f$;
revoke all on function public.crm_repeat_job(jsonb) from public, anon;
grant execute on function public.crm_repeat_job(jsonb) to authenticated, service_role;
