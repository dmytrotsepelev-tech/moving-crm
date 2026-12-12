-- Emails sent straight to info@elitefurnituremoving.com (SiteGround mailbox) that are not in Smart Moving's
-- activity, shown in the job's Sales tab with a small "Sent straight to info@" label.
-- info_mail: read-only copy of the mailbox (edge function info-mail-read, folders opened read-only).
-- info_mail_link: which job (crm_opportunities.id) each customer email belongs to.
create table if not exists public.info_mail (
  id text primary key,            -- folder|uidvalidity|uid
  msg_id text, folder text, uid bigint, at timestamptz,
  from_addr text, from_name text, to_addr text, cc text, subject text, body text, files jsonb,
  synced_at timestamptz not null default now()
);
create index if not exists info_mail_from_idx on public.info_mail (lower(from_addr));
create index if not exists info_mail_at_idx on public.info_mail (at);
alter table public.info_mail enable row level security;

create table if not exists public.info_mail_link (
  mail_id text primary key references public.info_mail(id) on delete cascade,
  opp_id uuid not null,
  matched_by text not null,       -- 'email' (sender is the job's customer email) or 'quote' (job number in the subject)
  created_at timestamptz not null default now()
);
create index if not exists info_mail_link_opp on public.info_mail_link (opp_id);
alter table public.info_mail_link enable row level security;

-- Match new mails to jobs. Skips our own addresses, CRM users, Smart Moving notices, addresses used on more
-- than 5 jobs, and any email Smart Moving already shows on that job (same sender or subject within 20 minutes).
create or replace function public.crm_info_mail_match()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n_email int := 0; n_quote int := 0;
begin
  drop table if exists _em; drop table if exists _cand;
  create temp table _em on commit drop as
    select e, id, created_at from (
      select lower(trim(email)) e, id, created_at from crm_opportunities where email like '%@%'
      union
      select lower(trim(l.email)), o.id, coalesce(o.created_at, l.created_at)
        from sm_opp_list l join crm_opportunities o on o.sm_opportunity_id::text = l.sm_id::text where l.email like '%@%') x
    where e not like '%@elitefurnituremoving.com'
      and e not in (select lower(email) from crm_users where email is not null);
  delete from _em where e in (select e from _em group by e having count(distinct id) > 5);

  create temp table _cand on commit drop as
    select distinct on (m.id) m.id mail_id, em.id opp_id, 'email'::text how
    from info_mail m join _em em on em.e = m.from_addr
    where m.folder = 'INBOX' and not exists (select 1 from info_mail_link k where k.mail_id = m.id)
    order by m.id, (em.created_at <= m.at + interval '1 day') desc,
             case when em.created_at <= m.at + interval '1 day' then -extract(epoch from em.created_at) else extract(epoch from em.created_at) end;

  -- Job number in the subject from a personal mailbox whose sender isn't on any job.
  insert into _cand
    select distinct on (m.id) m.id, o.id, 'quote'
    from info_mail m
    cross join lateral (select (regexp_matches(coalesce(m.subject,''), '(?:^|[^0-9])(1[0-9]{4})(?:[^0-9]|$)'))[1]::int q) s
    join crm_opportunities o on o.quote_number = s.q
    where m.folder = 'INBOX'
      and coalesce(m.subject,'') ~* '(move|moving|job|quote|estimate|invoice|order|claim|booking|#)'
      and split_part(m.from_addr,'@',2) in ('gmail.com','yahoo.com','hotmail.com','outlook.com','icloud.com','aol.com','me.com','live.com','msn.com','comcast.net','att.net','sbcglobal.net','cox.net','ymail.com','protonmail.com')
      and m.from_addr not in (select e from _em)
      and not exists (select 1 from info_mail_link k where k.mail_id = m.id)
      and m.id not in (select mail_id from _cand)
    order by m.id;

  delete from _cand c using crm_opportunities o, info_mail m
  where o.id = c.opp_id and m.id = c.mail_id and o.sm_opportunity_id is not null
    and exists (select 1 from cust_sm_activity a
      where a.opportunity_id = o.sm_opportunity_id::text and a.kind = 'email'
        and a.at between m.at - interval '20 minutes' and m.at + interval '20 minutes'
        and (lower(coalesce(a.raw->>'from', a.from_addr, '')) like '%' || m.from_addr || '%'
             or lower(regexp_replace(coalesce(a.raw->>'subject', a.subject, ''), '^((re|fw|fwd)\s*:\s*)+', '', 'i'))
              = lower(regexp_replace(coalesce(m.subject, ''), '^((re|fw|fwd)\s*:\s*)+', '', 'i'))));

  insert into info_mail_link(mail_id, opp_id, matched_by) select mail_id, opp_id, how from _cand
  on conflict (mail_id) do nothing;
  select count(*) filter (where how='email'), count(*) filter (where how='quote') into n_email, n_quote from _cand;
  return jsonb_build_object('email', n_email, 'quote', n_quote,
    'linked_total', (select count(*) from info_mail_link), 'mails', (select count(*) from info_mail));
end $$;
revoke all on function public.crm_info_mail_match() from public, anon, authenticated;

-- Sales tab reader: same as 20261212010000_sm_sales_tab.sql plus the info@ emails.
create or replace function public.crm_sm_sales(p jsonb)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  ok boolean; v text; mx timestamptz; inf jsonb;
begin
  if claims is not null then
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select exists(select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email)
      where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
        and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) into ok;
    if not ok then raise exception 'This account is not on the CRM user list.'; end if;
  end if;
  select o.sm_opportunity_id::text into v from crm_opportunities o where o.id::text = p->>'id';
  -- Emails sent straight to info@ that Smart Moving doesn't have (info_mail_link), labeled with 'info'.
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', 'info:' || m.id, 'k', 'email', 'at', m.at, 'dir', 'inbound', 'info', 1,
      'fn', m.from_name, 'f', m.from_addr, 'to', m.to_addr, 'cc', m.cc, 'sub', m.subject,
      'body', left(m.body, 6000), 'files', m.files)) order by m.at desc)
    into inf from info_mail_link k join info_mail m on m.id = k.mail_id where k.opp_id::text = p->>'id';
  if v is null then return jsonb_build_object('act', coalesce(inf,'[]'::jsonb),'fu','[]'::jsonb); end if;
  select max(synced_at) into mx from cust_sm_activity where opportunity_id = v and id like 'sm\_act:%';
  return jsonb_build_object(
    'act', coalesce((select jsonb_agg(j order by at desc, ord) from (
        select (i->>'at')::timestamptz at, 0::bigint ord, i j from jsonb_array_elements(coalesce(inf,'[]'::jsonb)) i
        union all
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
