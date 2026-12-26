-- A customer who texts STOP gets no more texts from the CRM until they text START. (Smart Moving and the phone carriers work the same way.)
-- Only a message that is nothing but the stop word counts, so "please stop by at 9" or "cancel" never blocks anyone.
create or replace function public.crm_text_stopped(p_phone text) returns timestamptz
language sql stable security definer set search_path = public, pg_temp as $$
  select case when m.w ~ '^(start|unstop)' then null else m.started_at end from (
    select e.started_at, lower(regexp_replace(e.message_text,'^[^A-Za-z]+','')) w from comm_events e
     where right(crm_digits(e.client_phone),10) = right(crm_digits(p_phone),10) and length(crm_digits(p_phone)) >= 10
       and e.channel = 'sms' and e.direction = 'Inbound'
       and e.message_text ~* '^[^a-z]*(stop|stop ?all|unsubscribe|opt ?out|stop texting( me)?|start|unstop)[^a-z]*$'
     order by e.started_at desc limit 1) m
$$;
revoke all on function public.crm_text_stopped(text) from public, anon, authenticated;
do $mig$
declare d text := pg_get_functiondef('public.crm_sms_send(crm_opportunities,text,text)'::regprocedure);
  a text := $q$  if length(msg) > 1000 then$q$;
begin
  if position('crm_text_stopped' in d) > 0 then return; end if;
  if (length(d)-length(replace(d,a,''))) <> length(a) then raise exception 'crm_sms_send has changed, nothing done'; end if;
  execute replace(d, a, $q$  if crm_text_stopped(d) is not null then raise exception 'This customer texted STOP on %, so the text was not sent. Call or email instead. Texting works again if they text START.', to_char(crm_text_stopped(d) at time zone 'America/Los_Angeles','Mon FMDD, YYYY'); end if;
$q$||a);
end $mig$;
