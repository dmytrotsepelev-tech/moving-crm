-- info@ emails: also match emails a customer sends from another address (spouse, work, second account).
-- A mail from an address that isn't on any job is linked when its subject/to/cc/body has exactly one job's
-- customer email or phone number ('other_email' / 'phone'), or, failing that, when the sender's full name is
-- one job's customer name created within 180 days before and the mail is about a move ('name').
-- Mails that point to more than one job are skipped. Smart Moving duplicates are still dropped.
create or replace function public.crm_info_mail_match()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare n_email int := 0; n_quote int := 0; n_other int := 0;
begin
  drop table if exists _em; drop table if exists _cand; drop table if exists _ph; drop table if exists _u; drop table if exists _sig;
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

  -- Other address: customer email or phone written in the mail, or the sender's name.
  create temp table _ph on commit drop as
    select p, id from (
      select right(regexp_replace(phone,'\D','','g'),10) p, id from crm_opportunities where phone is not null
      union
      select right(regexp_replace(l.phone,'\D','','g'),10), o.id
        from sm_opp_list l join crm_opportunities o on o.sm_opportunity_id::text = l.sm_id::text where l.phone is not null) x
    where length(p) = 10 and p !~ '^(\d)\1{9}$';
  delete from _ph where p in (select p from _ph group by p having count(distinct id) > 3);
  create temp table _u on commit drop as
    select m.id, m.at, m.from_name, m.files,
           coalesce(m.subject,'')||' '||coalesce(m.to_addr,'')||' '||coalesce(m.cc,'')||' '||coalesce(m.body,'') txt
    from info_mail m
    where m.folder = 'INBOX' and m.from_addr not like '%@elitefurnituremoving.com'
      and m.from_addr not in (select e from _em)
      -- people only: no system/notification senders (RingCentral, Smart Moving, no-reply) or bulk domains
      and m.from_addr !~* '^(no-?reply|do-?not-?reply|notifications?|notify|mailer|alerts?|service|support|billing|info|team|hello|news)'
      and split_part(m.from_addr,'@',2) not in ('ringcentral.com','smartmoving.com','google.com','facebookmail.com','yelp.com','thumbtack.com','angi.com')
      and (split_part(m.from_addr,'@',2) in ('gmail.com','yahoo.com','hotmail.com','outlook.com','icloud.com','aol.com','me.com','live.com','msn.com','comcast.net','att.net','sbcglobal.net','cox.net','ymail.com','protonmail.com')
           or (select count(*) from info_mail z where split_part(z.from_addr,'@',2) = split_part(m.from_addr,'@',2)) <= 20)
      and not exists (select 1 from info_mail_link k where k.mail_id = m.id)
      and m.id not in (select mail_id from _cand);
  create temp table _sig on commit drop as
    select u.id mail_id, em.id opp_id, 'other_email'::text how, 1 strong
      from _u u cross join lateral (select distinct lower(x[1]) e from regexp_matches(u.txt, '([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})', 'g') x) f
      join _em em on em.e = f.e
    union
    select u.id, ph.id, 'phone', 1
      from _u u cross join lateral (select distinct right(regexp_replace(x[1],'\D','','g'),10) p from regexp_matches(u.txt, '(\(?\d{3}\)?[-. ]?\d{3}[-. ]?\d{4})', 'g') x) f
      join _ph ph on ph.p = f.p
    union
    select u.id, o.id, 'name', 0
      from _u u join crm_opportunities o on lower(trim(o.customer_name)) = lower(trim(u.from_name))
      where u.from_name ~ '^\S{2,}\s+\S{2,}'
        and o.created_at between u.at - interval '180 days' and u.at + interval '1 day'
        and (u.txt ~* '(mov(e|ed|er|ing)|quote|estimate|truck|storage|furniture|deliver|claim|invoice|pack|cancel|book|pick ?up)' or u.files is not null);
  insert into _cand
    select mail_id, min(opp_id::text)::uuid, min(how) from _sig s
    where (strong = 1 or not exists (select 1 from _sig t where t.mail_id = s.mail_id and t.strong = 1))
    group by mail_id, strong
    having count(distinct opp_id) = 1;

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
  select count(*) filter (where how='email'), count(*) filter (where how='quote'),
         count(*) filter (where how not in ('email','quote')) into n_email, n_quote, n_other from _cand;
  return jsonb_build_object('email', n_email, 'quote', n_quote, 'other_address', n_other,
    'linked_total', (select count(*) from info_mail_link), 'mails', (select count(*) from info_mail));
end $$;
revoke all on function public.crm_info_mail_match() from public, anon, authenticated;

-- Hourly read-only copy of new info@ mail, then matching (Daniel said yes, Dec 12 2026). Runs at :07.
-- select cron.schedule('info-mail-hourly', '7 * * * *', $c$select net.http_post(url:='https://bkymlwbzrfsqdgpiyeed.supabase.co/functions/v1/info-mail-read', headers:=jsonb_build_object('Content-Type','application/json','x-ingest-token',(select value from public.comm_sync_state where name='cust_ingest_token')), body:='{"sync":true}'::jsonb, timeout_milliseconds:=140000)$c$);
