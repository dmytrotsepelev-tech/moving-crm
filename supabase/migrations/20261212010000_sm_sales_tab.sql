-- Sales tab copy from Smart Moving (read only in Smart Moving).
-- sm_sales_extra: per opportunity, the follow-ups list and the inbound lead raw body.
-- sm_reference kind 'sm_users' key 'all': Smart Moving user id -> display name (for "who" on audit lines).
create table if not exists public.sm_sales_extra (
  opportunity_id text primary key,
  quote_number int,
  followups jsonb,
  raw_body text,
  synced_at timestamptz not null default now()
);
alter table public.sm_sales_extra enable row level security;

-- Ingest door with its own short-lived key (sm_private_settings CRM_INGEST_KEY_SALES = 'key|expires').
create or replace function public.crm_ingest_sales(k text, rows jsonb, users jsonb default null)
returns int language plpgsql security definer set search_path to 'public' as $$
declare v text; n int := 0;
begin
  select value into v from sm_private_settings where name = 'CRM_INGEST_KEY_SALES';
  if v is null or split_part(v,'|',1) is distinct from k or split_part(v,'|',2)::timestamptz < now() then
    raise exception 'not allowed';
  end if;
  if length(coalesce(rows,'[]')::text) > 4000000 then raise exception 'too large'; end if;
  if users is not null then
    insert into sm_reference(kind, key, data) values ('sm_users','all',users)
    on conflict (kind, key) do update set data = excluded.data, fetched_at = now();
  end if;
  insert into sm_sales_extra(opportunity_id, quote_number, followups, raw_body, synced_at)
  select r->>'o', nullif(r->>'q','')::int, r->'fu', r->>'raw', now() from jsonb_array_elements(coalesce(rows,'[]')) r
  where coalesce(r->>'o','') <> ''
  on conflict (opportunity_id) do update set
    quote_number = coalesce(excluded.quote_number, sm_sales_extra.quote_number),
    followups = case when excluded.followups is null then sm_sales_extra.followups else excluded.followups end,
    raw_body = coalesce(excluded.raw_body, sm_sales_extra.raw_body),
    synced_at = now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.crm_ingest_sales(text,jsonb,jsonb) from public;
grant execute on function public.crm_ingest_sales(text,jsonb,jsonb) to anon, authenticated;

-- Reader for signed-in CRM users: the job's Smart Moving activity exactly as Smart Moving lists it
-- (the newest copied batch only, so older copies of the same line don't show twice), plus follow-ups.
create or replace function public.crm_sm_sales(p jsonb)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  ok boolean; v text; mx timestamptz;
begin
  if claims is not null then
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select exists(select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email)
      where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
        and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) into ok;
    if not ok then raise exception 'This account is not on the CRM user list.'; end if;
  end if;
  select o.sm_opportunity_id::text into v from crm_opportunities o where o.id::text = p->>'id';
  if v is null then return jsonb_build_object('act','[]'::jsonb,'fu','[]'::jsonb); end if;
  select max(synced_at) into mx from cust_sm_activity where opportunity_id = v and id like 'sm\_act:%';
  return jsonb_build_object(
    'act', coalesce((select jsonb_agg(j order by at desc, ord) from (
        select a.at, row_number() over () ord, jsonb_strip_nulls(jsonb_build_object(
          'id', a.id, 'k', a.kind, 'at', a.at, 'dir', a.direction,
          't', a.raw->>'type', 'at2', a.raw->>'activityType',
          'out', a.raw->>'outcome', 'ct', a.raw->>'callType',
          'by', coalesce(a.raw->>'createdByDisplayName', a.raw->>'sentByDisplayName'),
          'byid', coalesce(a.raw->>'createdById', a.raw->>'sentById', a.raw->>'changeMadeByUserId'),
          'fn', a.raw->>'fromName', 'tn', a.raw->>'toName', 'f', a.raw->>'from', 'to', a.raw->>'to', 'cc', nullif(a.raw->>'cc',''),
          'cust', a.raw->>'customerName', 'sub', a.raw->>'subject',
          'body', left(coalesce(a.body_text, a.raw->>'message', a.raw->>'description', a.body), 6000),
          'html', case when a.kind='email' and a.body_text is null then left(a.raw->>'body', 20000) end,
          'opn', a.raw->>'openedAtUtc', 'dlv', a.raw->>'deliveredAt', 'bnc', a.raw->>'bouncedAt', 'spam', a.raw->>'markedAsSpamAt',
          'sys', case when (a.raw->>'isSystemEmail')::boolean then 1 end, 'et', a.raw->>'emailType',
          'unr', case when (a.raw->>'isUnread')::boolean then 1 end, 'pin', case when (a.raw->>'isPinned')::boolean then 1 end,
          'fno', a.raw->'ringCentralCallMetadata'->>'fromNumber', 'tno', a.raw->'ringCentralCallMetadata'->>'toNumber',
          'dur', a.raw->'ringCentralCallMetadata'->>'callDurationInSeconds',
          'rdur', a.raw->'ringCentralCallMetadata'->>'callRecordingDurationInSeconds',
          'rec', case when coalesce(a.raw->>'recordingUrl','')<>'' or coalesce(a.raw->'ringCentralCallMetadata'->>'callRecordingId','')<>'' then 1 end,
          'files', case when jsonb_typeof(a.raw->'attachments')='array' and jsonb_array_length(a.raw->'attachments')>0
                        then (select jsonb_agg(coalesce(x->>'fileName', x->>'name', 'attachment')) from jsonb_array_elements(a.raw->'attachments') x) end
        )) j
        from cust_sm_activity a
        where a.opportunity_id = v
          and ((mx is not null and a.id like 'sm\_act:%' and a.synced_at >= mx - interval '3 minutes')
               or (mx is null))
      ) z), '[]'::jsonb),
    'fu', coalesce((select followups from sm_sales_extra where opportunity_id = v), '[]'::jsonb),
    'raw', (select raw_body from sm_sales_extra where opportunity_id = v),
    'fu_synced', (select synced_at from sm_sales_extra where opportunity_id = v),
    'act_synced', mx,
    'users', (select data from sm_reference where kind='sm_users' and key='all'));
end $$;
revoke all on function public.crm_sm_sales(jsonb) from public;
grant execute on function public.crm_sm_sales(jsonb) to authenticated;
