-- Speed thread: same inbox result as before, but message bodies are read only for the final rows.
-- Applied live as migrations crm_inbox_fast_test2 + crm_inbox_use_fast (crm_inbox now calls crm_inbox_fast).
CREATE OR REPLACE FUNCTION public.crm_inbox_fast(action text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; me public.crm_users; adm boolean := true; res jsonb;
begin
  if claims is not null then
    if coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
    select u.* into me from public.crm_users u join auth.users au on lower(au.email)=lower(u.email)
     where au.id=(claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
       and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
    if not found then raise exception 'This account is not on the CRM user list.'; end if;
    adm := me.role='admin';
  end if;
  if action='read' then
    insert into crm_inbox_read(phone,read_at,read_by) values (right(crm_digits(p->>'phone'),10), now(), me.name)
      on conflict (phone) do update set read_at=now(), read_by=excluded.read_by;
  elsif action='read_all' then
    insert into crm_inbox_read(phone,read_at,read_by) select distinct right(crm_digits(client_phone),10), now(), me.name from comm_events where channel in ('sms','voicemail') and direction='Inbound' and started_at>now()-interval '30 days' and length(crm_digits(client_phone))>=10
      on conflict (phone) do update set read_at=now(), read_by=excluded.read_by;
  elsif action not in ('list','count') then raise exception 'Unknown action';
  end if;
  with ev as materialized (
    select right(crm_digits(client_phone),10) ph, direction='Inbound' inb, started_at at, id rid, 'rc' s
      from comm_events where started_at>now()-interval '30 days'
       and ((direction='Inbound' and channel in ('sms','voicemail')) or (direction='Outbound' and channel in ('sms','call')))
    union all
    select right(crm_digits(o.phone),10), a.direction='inbound', a.at, a.id, 'sm'
      from cust_sm_activity a join lateral (select o.phone from crm_opportunities o where o.quote_number=a.quote_number limit 1) o on true
     where a.kind='text' and a.at>now()-interval '30 days' and a.direction in ('inbound','outbound')),
  agg as (select ph, count(*) filter (where inb) n, max(at) filter (where inb) last_in, max(at) filter (where not inb) last_out
            from ev where length(ph)=10 group by ph having bool_or(inb)),
  lst as (select distinct on (ph) ph, rid, s, at from ev where inb and length(ph)=10 order by ph, at desc),
  t as (select l.ph, l.rid, l.s, l.at started_at, g.n, case when g.last_out>=l.at then g.last_out end answered_at,
          o.id opp_id, o.quote_number, o.customer_name, o.sales_rep, o.status,
          (select read_at from crm_inbox_read r where r.phone=l.ph) read_at
        from lst l join agg g using (ph)
        left join lateral (select o.* from crm_opportunities o where o.phone is not null and right(crm_digits(o.phone),10)=l.ph order by o.created_at desc limit 1) o on true),
  v as (select *, (answered_at is null and (read_at is null or read_at<started_at)) unread from t
        where adm or sales_rep is null or lower(sales_rep)=lower(me.name) or lower(sales_rep) like '%'||lower(split_part(me.name,' ',1))||'%'),
  d as (select v.*, coalesce(c.channel,'sms') channel, coalesce(c.message_text, a.body) message_text,
           case when v.s='rc' then c.client_name_rc else sm.customer_name end client_name_rc,
           case when v.s='rc' then 'RingCentral' else 'Smart Moving' end company_line_name, c.duration_sec
        from v left join comm_events c on v.s='rc' and c.id=v.rid
               left join cust_sm_activity a on v.s='sm' and a.id=v.rid
               left join lateral (select o.customer_name from crm_opportunities o where o.quote_number=a.quote_number limit 1) sm on v.s='sm'
        where action<>'count')
  select jsonb_build_object('unread',(select count(*) from v where unread),
    'rows', case when action='count' then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('phone',ph,'channel',channel,'at',started_at,'text',left(coalesce(message_text,''),400),'n',n,'name',coalesce(customer_name,client_name_rc),'line',company_line_name,'secs',duration_sec,
       'opp_id',opp_id,'quote',quote_number,'rep',sales_rep,'status',status,'answered',answered_at is not null,'unread',unread) order by unread desc, started_at desc) from d),'[]'::jsonb) end) into res;
  return res;
end $function$;
revoke all on function public.crm_inbox_fast(text,jsonb) from public, anon;

CREATE OR REPLACE FUNCTION public.crm_inbox(action text, p jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$ select public.crm_inbox_fast(action, p) $function$;
