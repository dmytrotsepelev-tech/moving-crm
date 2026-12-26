-- Email audiences (Dec 26, 2026): a list of past customers or people who did not book, for a Mailchimp campaign.
-- Read only, admins only. It sends nothing. One line per email address, from that person's latest job.
create or replace function public.crm_audience(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare me crm_users := crm_me(); today date := (now() at time zone 'America/Los_Angeles')::date; res jsonb;
  g text := coalesce(p->>'group','past'); d1 date := nullif(p->>'from','')::date; d2 date := nullif(p->>'to','')::date; v_mc text := coalesce(p->>'mc','any');
  src text := nullif(p->>'source',''); sz text := nullif(p->>'size',''); cty text := nullif(lower(trim(coalesce(p->>'city',''))),''); amt numeric := coalesce(nullif(p->>'min','')::numeric,0);
  lim int := case when coalesce((p->>'all')::boolean,false) then 20000 else 25 end;
begin
  if me.role is distinct from 'admin' then raise exception 'Only an admin can make email lists'; end if;
  if g not in ('past','unbooked','cancelled') then raise exception 'Choose who to include'; end if;
  with o as (select lower(trim(email)) em, x.* from crm_opportunities x where trim(x.email) ~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[A-Za-z]{2,}$'),
  per as (select em,
      bool_or(status in ('completed','closed')) moved, bool_or(status='cancelled') canc,
      bool_or(status in ('lead','opportunity') and (service_date is null or service_date >= today - 14) and created_at > now() - interval '120 days') working,
      bool_or(status='booked') booked,
      bool_and(status='bad_lead') bad,
      count(*) filter (where status in ('completed','closed')) moves from o group by em),
  last as (select distinct on (o.em) o.* from o join per on per.em=o.em
      where case g when 'past' then o.status in ('completed','closed') when 'cancelled' then o.status='cancelled' else o.status not in ('bad_lead','cancelled') end
      order by o.em, coalesce(o.service_date,o.created_at::date) desc, o.created_at desc),
  pick as (select l.em, l.id, l.quote_number q, l.customer_name as name, l.phone, coalesce(l.service_date,(l.created_at at time zone 'America/Los_Angeles')::date) dt, l.source, l.move_size size,
        case when g='past' then coalesce(l.dest_city,l.origin_city) else l.origin_city end city, coalesce(l.actual_total,l.est_total) total, per.moves, m.email is not null mc
      from last l join per on per.em=l.em left join (select distinct lower(trim(email)) email from crm_mailchimp) m on m.email=l.em
      where not per.booked and not per.working and not per.bad
        and case g when 'past' then per.moved when 'cancelled' then per.canc and not per.moved else not per.moved and not per.canc end),
  f as (select *, case v_mc when 'in' then mc when 'out' then not mc else true end mc_ok from pick where (d1 is null or dt>=d1) and (d2 is null or dt<=d2) and (src is null or source=src) and (sz is null or size=sz)
        and (cty is null or strpos(lower(coalesce(city,'')),cty)>0) and coalesce(total,0)>=amt)
  select jsonb_build_object('total',(select count(*) from f), 'in_mc',(select count(*) from f where mc), 'today', today,
    'count',(select count(*) from f where mc_ok), 'rows',(select coalesce(jsonb_agg(to_jsonb(z)-'mc_ok' order by z.dt desc nulls last),'[]') from (select * from f where mc_ok order by dt desc nulls last limit lim) z),
    'sources',(select coalesce(jsonb_agg(s order by s),'[]') from (select distinct source s from pick where source is not null) y),
    'sizes',(select coalesce(jsonb_agg(s order by s),'[]') from (select distinct size s from pick where size is not null) y),
    'synced',(select max(synced_at) from crm_mailchimp)) into res
;
  return res;
end $$;
revoke all on function public.crm_audience(jsonb) from public, anon;
grant execute on function public.crm_audience(jsonb) to authenticated, service_role;
