-- Sales tab backfill (thread o4s2ed, Dec 12): copy SmartMoving activity and follow-ups for jobs the
-- older copiers never reached. Same short-lived key as crm_ingest_sales (sm_private_settings CRM_INGEST_KEY_SALES).
-- Rows are written exactly like the cust-ingest edge function writes them (same ids), so re-runs only update.

create or replace function public.crm_sales_key_ok(k text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from sm_private_settings where name = 'CRM_INGEST_KEY_SALES'
    and split_part(value,'|',1) = k and split_part(value,'|',2)::timestamptz > now());
$$;
revoke all on function public.crm_sales_key_ok(text) from public, anon, authenticated;

-- Jobs that still need a copy: act = no activity copy yet, fu = follow-ups never copied
create or replace function public.crm_ingest_sales_missing(k text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if not crm_sales_key_ok(k) then raise exception 'not allowed'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('o', x.oid, 'q', x.qn, 'act', x.act, 'fu', x.fu) order by x.qn desc nulls last)
    from (
      select o.opportunity_id::text oid, o.quote_number qn,
        (d.opportunity_id is null or d.items = -1) act,
        (e.opportunity_id is null) fu
      from sm_opportunities o
      left join cust_sm_activity_done d on d.opportunity_id = o.opportunity_id::text
      left join sm_sales_extra e on e.opportunity_id = o.opportunity_id::text
      where o.opportunity_id is not null
        and ((d.opportunity_id is null or (d.items = -1 and d.done_at < now() - interval '1 hour')) or e.opportunity_id is null)
    ) x), '[]'::jsonb);
end $$;

-- rows: [{o, q, items:[SmartMoving activity entries]}]
create or replace function public.crm_ingest_sm_activity(k text, rows jsonb)
returns int language plpgsql security definer set search_path to 'public' as $$
begin
  if not crm_sales_key_ok(k) then raise exception 'not allowed'; end if;
  return crm_ingest_sm_activity_core(rows);
end $$;

-- Writer used by the keyed function above and by admins from SQL
create or replace function public.crm_ingest_sm_activity_core(rows jsonb)
returns int language plpgsql security definer set search_path to 'public' as $$
declare r jsonb; a jsonb; i int; n int := 0; oid text; qn int; raw_id text; at_txt text; t text; v jsonb;
  kd text; fa text; ta text;
begin
  if length(coalesce(rows,'[]')::text) > 4000000 then raise exception 'too large'; end if;
  for r in select * from jsonb_array_elements(coalesce(rows,'[]')) loop
    oid := r->>'o'; qn := nullif(r->>'q','')::int;
    if coalesce(oid,'') = '' then continue; end if;
    i := 0;
    for a in select * from jsonb_array_elements(coalesce(r->'items','[]')) loop
      raw_id := coalesce(nullif(a->>'id',''), nullif(a->>'activityId',''));
      at_txt := coalesce(nullif(a->>'activityDateTimeUtc',''), nullif(a->>'createdAtUtc',''), nullif(a->>'orderByDateUtc',''), nullif(a->>'dateUtc',''), nullif(a->>'date',''));
      t := lower(coalesce(nullif(a->>'activityType',''), nullif(a->>'type',''), nullif(a->>'kind',''), nullif(a->>'$type',''), ''));
      kd := case when t ~ 'sms|text' then 'text' when t ~ 'email' then 'email' when t ~ 'note' then 'note'
                 when t ~ 'call|phone' then 'call' when t ~ 'change|update|status|log' then 'change'
                 when t = '' then 'other' else t end;
      v := coalesce(case when jsonb_typeof(a->'from') = 'null' or a->>'from' = '' then null else a->'from' end,
                    case when jsonb_typeof(a->'fromName') = 'null' or a->>'fromName' = '' then null else a->'fromName' end);
      fa := case when v is null then null when jsonb_typeof(v) = 'string' then v #>> '{}'
                 when jsonb_typeof(v) = 'array' then (select string_agg(coalesce(e->>'email', e->>'address', e #>> '{}'), ', ') from jsonb_array_elements(v) e)
                 when jsonb_typeof(v) = 'object' then coalesce(v->>'email', v->>'address', v::text) else v #>> '{}' end;
      v := coalesce(case when jsonb_typeof(a->'to') = 'null' or a->>'to' = '' then null else a->'to' end,
                    case when jsonb_typeof(a->'toName') = 'null' or a->>'toName' = '' then null else a->'toName' end);
      ta := case when v is null then null when jsonb_typeof(v) = 'string' then v #>> '{}'
                 when jsonb_typeof(v) = 'array' then (select string_agg(coalesce(e->>'email', e->>'address', e #>> '{}'), ', ') from jsonb_array_elements(v) e)
                 when jsonb_typeof(v) = 'object' then coalesce(v->>'email', v->>'address', v::text) else v #>> '{}' end;
      insert into cust_sm_activity(id, opportunity_id, quote_number, kind, at, direction, from_addr, to_addr, subject, body, author, attachments, raw, synced_at)
      values (
        case when raw_id is not null and raw_id !~ '^0{8}-0{4}-0{4}-0{4}-0{12}$' then 'sm_act:' || raw_id
             else 'sm_act:' || oid || ':' || coalesce(nullif(a->>'type',''),'a') || ':' || coalesce(at_txt,'') || ':' || i end,
        oid, qn, kd, at_txt::timestamptz,
        case when a->'isOutbound' = 'true'::jsonb then 'outbound' when a->'isOutbound' = 'false'::jsonb then 'inbound' end,
        fa, ta,
        coalesce(nullif(a->>'subject',''), nullif(a->>'title','')),
        coalesce(nullif(a->>'message',''), nullif(a->>'body',''), nullif(a->>'note',''), nullif(a->>'text',''), nullif(a->>'description',''), nullif(a->>'content','')),
        coalesce(nullif(a->>'sentByDisplayName',''), nullif(a->>'createdByDisplayName',''), nullif(a->>'createdByName',''), nullif(a->>'userName',''), nullif(a->>'author','')),
        case when jsonb_typeof(a->'attachments') in ('array','object') then a->'attachments' end,
        a, now())
      on conflict (id) do update set opportunity_id = excluded.opportunity_id, quote_number = excluded.quote_number,
        kind = excluded.kind, at = excluded.at, direction = excluded.direction, from_addr = excluded.from_addr,
        to_addr = excluded.to_addr, subject = excluded.subject, body = excluded.body, author = excluded.author,
        attachments = excluded.attachments, raw = excluded.raw, synced_at = now();
      i := i + 1; n := n + 1;
    end loop;
    insert into cust_sm_activity_done(opportunity_id, quote_number, items, done_at)
    values (oid, qn, i, now())
    on conflict (opportunity_id) do update set items = excluded.items, done_at = now(),
      quote_number = coalesce(excluded.quote_number, cust_sm_activity_done.quote_number);
  end loop;
  return n;
end $$;

revoke all on function public.crm_ingest_sm_activity_core(jsonb) from public, anon, authenticated;
grant execute on function public.crm_ingest_sales_missing(text) to anon, authenticated;
grant execute on function public.crm_ingest_sm_activity(text, jsonb) to anon, authenticated;

-- Later the same day: the live "missing" scan timed out for the anon role, so the list is staged once
-- (from SQL, as admin) in sales_backfill_todo and the keyed function reads it. Staged list also includes
-- 2,738 jobs that only had an old-style activity copy (no sm_act rows from the API).
create table if not exists public.sales_backfill_todo(o text primary key, q int, act boolean, fu boolean);
alter table public.sales_backfill_todo enable row level security;
create or replace function public.crm_ingest_sales_missing(k text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if not crm_sales_key_ok(k) then raise exception 'not allowed'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('o', o, 'q', q, 'act', act, 'fu', fu) order by q desc nulls last)
    from sales_backfill_todo t
    where (t.act and not exists (select 1 from cust_sm_activity_done d where d.opportunity_id = t.o and d.done_at > now() - interval '30 minutes'))
       or (t.fu and not exists (select 1 from sm_sales_extra e where e.opportunity_id = t.o))), '[]'::jsonb);
end $$;
