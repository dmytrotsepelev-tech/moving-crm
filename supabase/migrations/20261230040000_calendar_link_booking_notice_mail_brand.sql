-- Three SmartMoving gaps (Dec 30, 2026).
-- 1. Jobs and surveys in the calendar of a phone: one secret link per office person, read by the edge function "calendar".
-- 2. Minimum notice for online booking (Settings, Customer Portal, Common). Blank = off, as it is today.
-- 3. The brand page of Settings (colors, logo, footer) in the emails to customers. Nothing saved there = the same look as today.
create table if not exists public.crm_calendar_links(
  email text primary key, token uuid not null unique default gen_random_uuid(), created_at timestamptz not null default now(), used_at timestamptz);
alter table public.crm_calendar_links enable row level security;
revoke all on public.crm_calendar_links from public, anon, authenticated;

create or replace function public.crm_calendar_link(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare me crm_users := crm_me(); l crm_calendar_links;
begin
  if me.email is null then raise exception 'Please sign in'; end if;
  if p->>'a' = 'off' then delete from crm_calendar_links where email=lower(me.email);
  elsif p->>'a' = 'new' then
    insert into crm_calendar_links(email) values (lower(me.email))
      on conflict (email) do update set token=gen_random_uuid(), created_at=now(), used_at=null;
  end if;
  select * into l from crm_calendar_links where email=lower(me.email);
  return jsonb_build_object('token',l.token,'used_at',l.used_at,'all',me.role='admin');
end $f$;
revoke all on function public.crm_calendar_link(jsonb) from public, anon;
grant execute on function public.crm_calendar_link(jsonb) to authenticated;

-- an admin gets every job, everybody else the jobs they sell and the surveys they do. No prices.
create or replace function public.crm_calendar_feed(p_token uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare u crm_users; res jsonb;
begin
  select cu.* into u from crm_calendar_links l join crm_users cu on lower(cu.email)=l.email where l.token=p_token and cu.active;
  if not found then return null; end if;
  update crm_calendar_links set used_at=now() where token=p_token and (used_at is null or used_at < now()-interval '10 minutes');
  with o as (
    select x.* from crm_opportunities x where not (x.quote_number::text ~ '^9000\d\d$')
  ), ev as (
    -- the booked day itself
    select 'job-'||o.id uid, o.id, o.service_date d, greatest(o.service_date, case when o.extra->>'end_date' ~ '^\d{4}-\d\d-\d\d' then left(o.extra->>'end_date',10)::date end) d2,
      nullif(o.extra->>'arrival_window','') win, o.est_hours::numeric hrs, 'Move' what, o.origin_address loc,
      concat_ws(E'\n','Arrival: '||nullif(o.extra->>'arrival_window',''),'From: '||nullif(o.origin_address,''),'To: '||nullif(o.dest_address,''),'Phone: '||nullif(o.phone,''),
        'Movers: '||nullif(o.crew::text,'0'),'Truck: '||nullif(o.truck_names::text,''),'Crew: '||nullif(o.crew_names::text,'')) txt
    from o where o.status in ('booked','completed') and o.service_date between current_date-60 and current_date+400 and (u.role='admin' or o.sales_rep=u.name)
    union all
    select 'xj-'||o.id||'-'||x.n, o.id, left(x.j->>'date',10)::date, left(x.j->>'date',10)::date, nullif(x.j->>'window',''), case when x.j->>'hours' ~ '^\d+(\.\d+)?$' then (x.j->>'hours')::numeric end,
      coalesce(nullif(x.j->>'type',''),'Move'), o.origin_address, concat_ws(E'\n','Arrival: '||nullif(x.j->>'window',''),'From: '||nullif(o.origin_address,''),'To: '||nullif(o.dest_address,''),'Phone: '||nullif(o.phone,''))
    from o cross join lateral jsonb_array_elements(case when jsonb_typeof(o.estimate->'jobs')='array' then o.estimate->'jobs' else '[]'::jsonb end) with ordinality x(j,n)
    where o.status in ('booked','completed') and x.j->>'date' ~ '^\d{4}-\d\d-\d\d' and left(x.j->>'date',10)::date between current_date-60 and current_date+400 and (u.role='admin' or o.sales_rep=u.name)
    union all
    select 'sv-'||o.id, o.id, left(s->>'date',10)::date, left(s->>'date',10)::date, nullif(s->>'time',''), 1, 'Survey', case when s->>'kind' ~* 'person' then o.origin_address end,
      concat_ws(E'\n',nullif(s->>'kind',''),'With: '||nullif(s->>'by',''),'Phone: '||nullif(o.phone,''),nullif(s->>'note',''))
    from o cross join lateral (select o.extra->'survey' s) q
    where s->>'date' ~ '^\d{4}-\d\d-\d\d' and coalesce(s->>'done','')<>'true' and o.status in ('lead','opportunity','booked') and left(s->>'date',10)::date between current_date-60 and current_date+400
      and (u.role='admin' or o.sales_rep=u.name or s->>'by'=u.name)
    union all
    select 'bx-'||o.id, o.id, left(b->>'date',10)::date, left(b->>'date',10)::date, nullif(b->>'win',''), 1, 'Box delivery', o.origin_address,
      concat_ws(E'\n','Time: '||nullif(b->>'win',''),'Boxes: '||nullif(concat_ws(', ',nullif(b->>'s','')||' small',nullif(b->>'m','')||' medium',nullif(b->>'l','')||' large',nullif(b->>'w','')||' wardrobe'),''),'With: '||nullif(b->>'by',''),'Phone: '||nullif(o.phone,''),nullif(b->>'note',''))
    from o cross join lateral (select o.extra->'box_delivery' b) q
    where b->>'date' ~ '^\d{4}-\d\d-\d\d' and o.status in ('lead','opportunity','booked') and left(b->>'date',10)::date between current_date-60 and current_date+400
      and (u.role='admin' or o.sales_rep=u.name or b->>'by'=u.name)
  ), h as (
    select ev.*, case when win ~ '\d' and d2=d then case when win ~ '^\d\d:\d\d' then array[split_part(win,':',1)::numeric+split_part(win,':',2)::numeric/60,0] else crm_private.win_hours(win) end end wh from ev
  )
  select jsonb_build_object('name',case when u.role='admin' then 'Moving jobs' else 'My moving jobs' end,'events',coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'uid',uid,'d',d,'d2',d2,
      -- a window longer than 5 hours is not a time, so the day is shown as a whole
      'start',case when wh is not null and wh[2]-wh[1]<=5 then to_char(((d+make_interval(mins=>(wh[1]*60)::int)) at time zone 'America/Los_Angeles') at time zone 'UTC','YYYYMMDD"T"HH24MISS"Z"') end,
      'end',case when wh is not null and wh[2]-wh[1]<=5 then to_char(((d+make_interval(mins=>(wh[1]*60+60*least(greatest(coalesce(nullif(hrs,0),2),1),14))::int)) at time zone 'America/Los_Angeles') at time zone 'UTC','YYYYMMDD"T"HH24MISS"Z"') end,
      'title',what||': '||coalesce(o2.customer_name,'')||' #'||o2.quote_number,'loc',nullif(loc,''),'txt',nullif(txt,''),'job',h.id)) order by d,uid),'[]'::jsonb))
    into res from h join crm_opportunities o2 on o2.id=h.id;
  return res;
end $f$;
revoke all on function public.crm_calendar_feed(uuid) from public, anon, authenticated;
grant execute on function public.crm_calendar_feed(uuid) to service_role;

-- 2. online booking notice
create or replace function crm_private.us_holiday(d date, sel jsonb) returns boolean language sql immutable as $f$
  select coalesce(sel,'[]'::jsonb) ? (case
    when to_char(d,'MMDD')='0101' then 'NewYear' when to_char(d,'MMDD')='0619' then 'Juneteenth' when to_char(d,'MMDD')='0704' then 'IndependenceDay'
    when to_char(d,'MMDD')='1111' then 'VeteransDay' when to_char(d,'MMDD')='1225' then 'Christmas'
    when extract(isodow from d)=1 then case when m=1 and w=3 then 'MartinLutherKingDay' when m=2 and w=3 then 'PresidentsDay' when m=5 and extract(month from d+7)=6 then 'MemorialDay'
      when m=9 and w=1 then 'LaborDay' when m=10 and w=2 then 'ColumbusDay' else '-' end
    when extract(isodow from d)=4 and m=11 and w=4 then 'Thanksgiving' else '-' end)
  from (select extract(month from d) m, ((extract(day from d)::int-1)/7)+1 w) q
$f$;

-- business hours between two Pacific times, not counting past p_max (all that matters is "is it at least p_max")
create or replace function crm_private.open_hours(p_from timestamp, p_to timestamp, p_max numeric) returns numeric
language plpgsql stable set search_path to 'public' as $f$
declare bh jsonb; d date := p_from::date; s jsonb; a timestamp; b timestamp; n numeric := 0;
begin
  bh := coalesce((select value->'businessHours' from crm_settings where key='smx:company'),(select data->'data'->'/settings/company'->'businessHours' from sm_reference where kind='sms' and key='page:company'),'{}'::jsonb);
  while d <= p_to::date and n < p_max and d < p_from::date+120 loop
    s := bh->(lower(trim(to_char(d,'day')))||'Settings');
    if coalesce(s->>'isClosed','false')<>'true' and not crm_private.us_holiday(d, bh->'holidaySettings'->'americaHolidays') then
      a := greatest(p_from, d+coalesce(nullif(s->>'openingTime',''),'08:00')::time); b := least(p_to, d+coalesce(nullif(s->>'closingTime',''),'20:00')::time);
      if b > a then n := n + extract(epoch from b-a)/3600; end if;
    end if;
    d := d+1;
  end loop;
  return n;
end $f$;

-- why the customer cannot accept online now, or null. Never for a job that is booked already.
create or replace function crm_private.online_block(r public.crm_opportunities) returns text
language plpgsql stable set search_path to 'public' as $f$
declare c jsonb; n numeric; t0 timestamp := now() at time zone 'America/Los_Angeles'; ph text;
begin
  if r.status not in ('lead','opportunity') then return null; end if;
  select value->'/settings/customer-portal/common' into c from crm_settings where key='smx:customer-portal-common';
  if c is null then return null; end if;
  select coalesce(value->>'phone','(619) 731-0745') into ph from crm_settings where key='company';
  if c->>'estimateSignaturesEnabled'='false' then return 'To accept this estimate, please call us at '||ph||'.'; end if;
  if coalesce(c->>'minimumBookingNoticeBusinessHours','') !~ '^\d+(\.\d+)?$' or r.service_date is null or r.service_date < t0::date then return null; end if;
  n := (c->>'minimumBookingNoticeBusinessHours')::numeric; if n <= 0 then return null; end if;
  if crm_private.open_hours(t0, r.service_date+make_interval(mins=>(60*(crm_private.win_hours(r.extra->>'arrival_window'))[1])::int), n) >= n then return null; end if;
  return 'Your move day is very close, so please call us at '||ph||' to book it.';
exception when others then return null; -- a wrong setting must never stop a customer from signing
end $f$;

do $do$
declare s text; t text;
begin
  s := pg_get_functiondef('public.crm_sign_estimate(public.crm_opportunities,jsonb,text,text)'::regprocedure);
  if position('online_block' in s)=0 then
    t := replace(s, '  if coalesce((p->>''agree'')::boolean,false) is not true then', '  if via = ''online'' and crm_private.online_block(r) is not null then raise exception ''%'', crm_private.online_block(r); end if;'||E'\n'||'  if coalesce((p->>''agree'')::boolean,false) is not true then');
    if t = s then raise exception 'crm_sign_estimate changed, not patched'; end if; execute t;
  end if;
  s := pg_get_functiondef('public.crm_portal_type(uuid)'::regprocedure);
  if position('online_block' in s)=0 then
    t := replace(s, 'from t), ''{}''::jsonb);', 'from t), ''{}''::jsonb) || coalesce((select jsonb_build_object(''call_us'',q.m) from (select crm_private.online_block(o) m from crm_opportunities o where o.portal_token = token) q where q.m is not null),''{}''::jsonb);');
    if t = s then raise exception 'crm_portal_type changed, not patched'; end if; execute t;
  end if;
  s := pg_get_functiondef('public.crm_mail_call'::regproc);
  if position('mail_brand' in s)=0 then
    t := replace(s, 'to_jsonb(crm_private.sm_mail_skin(body->>''html''))', 'to_jsonb(crm_private.mail_brand(crm_private.sm_mail_skin(body->>''html'')))');
    if t = s then raise exception 'crm_mail_call changed, not patched'; end if;
    create or replace function crm_private.mail_brand(h text) returns text language sql stable as $x$ select h $x$;
    execute t;
  end if;
end $do$;

-- 3. the saved brand on the finished email. Only what differs from SmartMoving's copy counts, because the page saves all its fields at once.
create or replace function crm_private.mail_brand(h text) returns text
language plpgsql stable set search_path to 'public' as $f$
declare v jsonb; d jsonb; e jsonb; o jsonb; bg text; bt text; fc text; f text; lg text; i int;
  hex constant text := '^#[0-9a-fA-F]{6}$'; plain constant text := '(<[^>]*>|&nbsp;|\s|'||chr(160)||')+';
begin
  if h is null or position('sm-mail-card' in h)=0 then return h; end if;
  select value into v from crm_settings where key='smx:branding'; if v is null then return h; end if;
  select data->'data'->'/settings/branding' into d from sm_reference where kind='sms' and key='page:branding';
  e := coalesce(v->'emailSettings','{}'::jsonb); o := coalesce(d->'emailSettings','{}'::jsonb);
  bg := e->>'backgroundColor'; bt := e->>'emailButtonColor'; fc := e->>'fontColor'; f := e->>'footer'; lg := v->>'logoUrl';
  if bt ~ hex and lower(bt) is distinct from lower(o->>'emailButtonColor') then
    -- white words on a dark button, dark words on a light one
    i := (299*('x'||substr(bt,2,2))::bit(8)::int + 587*('x'||substr(bt,4,2))::bit(8)::int + 114*('x'||substr(bt,6,2))::bit(8)::int)/1000;
    h := replace(h, 'background:#146dc0;color:#ffffff', 'background:'||bt||';color:'||case when i>150 then '#1a1a1a' else '#ffffff' end);
    if i<=150 then h := replace(h, '#146dc0', bt); end if;
  end if;
  if bg ~ hex and lower(bg) is distinct from lower(o->>'backgroundColor') then h := replace(h, '#E0FFE0', bg); end if;
  if fc ~ hex and lower(fc) is distinct from lower(o->>'fontColor') then h := replace(h, '#435C75', fc); end if;
  if lg is distinct from d->>'logoUrl' then
    if lg = '' then h := regexp_replace(h, '<img src="[^"]*logo-black\.png" alt="([^"]*)"[^>]*>', '\1');
    elsif lg ~ '^https://[^\s"''<>\\]+$' then h := regexp_replace(h, '<img src="[^"]*logo-black\.png"', '<img src="'||replace(lg,'&','&amp;')||'"'); end if;
  end if;
  if f is not null and length(f)<4000 and regexp_replace(f,plain,'','g') is distinct from regexp_replace(coalesce(o->>'footer',''),plain,'','g') then
    -- only plain text marks and safe links are kept
    f := regexp_replace(f, '<(script|style)[^>]*>.*?</\1>', '', 'gi');
    f := regexp_replace(f, '<a\s[^>]*?href="((?:https?://|mailto:|tel:)[^"<>\s]*)"[^>]*>', '[[a \1]]', 'gi');
    f := regexp_replace(f, '<(/?)(div|p|br|b|strong|i|em|u|a)(\s[^>]*)?/?>', '[[\1\2]]', 'gi');
    f := regexp_replace(f, '<[^>]*>?', '', 'g');
    f := regexp_replace(f, '\[\[a ([^\]]*)\]\]', '<a href="\1" style="color:#666666">', 'gi');
    f := regexp_replace(f, '\[\[(/?(?:div|p|br|b|strong|i|em|u))\]\]', '<\1>', 'gi'); f := regexp_replace(f, '\[\[/a\]\]', '</a>', 'gi'); f := replace(f,'[[a]]','');
    h := regexp_replace(h, '(<tr><td align="center" style="padding:20px 0 50px;[^"]*">).*(</td></tr></table></td></tr></table></body></html>)$', '\1'||replace(f,'\','\\')||'\2');
  end if;
  return h;
exception when others then return h; -- the look must never stop an email
end $f$;
revoke all on function crm_private.mail_brand(text), crm_private.online_block(public.crm_opportunities), crm_private.open_hours(timestamp,timestamp,numeric), crm_private.us_holiday(date,jsonb) from public, anon, authenticated;
