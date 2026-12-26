-- Earlier versions of the CRM settings (contracts, templates, tariffs, price lists): kept by themselves, an admin can put one back.
create table if not exists crm_settings_hist(id bigint generated always as identity primary key, key text not null, value jsonb, at timestamptz not null default now(), who text);
alter table crm_settings_hist enable row level security;
revoke all on crm_settings_hist from anon, authenticated;
create index if not exists crm_settings_hist_key on crm_settings_hist(key, at desc);

-- `value` is what the setting was BEFORE the change made at `at` by `who`. Several saves by one person within 10 minutes keep the first one.
create or replace function crm_settings_keep() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare w text;
begin
  -- written by the server itself every few minutes or days, or test data: not worth a history
  if old.key like '\_\_%' or old.key like 'mkt:%' or old.key in ('sms_off','insights_sched','x_test') then return null; end if;
  if tg_op='UPDATE' and new.value is not distinct from old.value then return null; end if;
  begin
    select name into w from crm_users where lower(email)=lower(auth.jwt()->>'email') limit 1;
    if coalesce(current_setting('crm.keep_now',true),'')<>'1' and exists(select 1 from crm_settings_hist h where h.key=old.key and h.who is not distinct from w and h.at>now()-interval '10 minutes'
        and h.id=(select max(id) from crm_settings_hist where key=old.key)) then return null; end if;
    insert into crm_settings_hist(key,value,who) values(old.key,old.value,w);
    delete from crm_settings_hist where key=old.key and id not in (select id from crm_settings_hist where key=old.key order by id desc limit 40);
  exception when others then null; -- the history must never stop a save
  end;
  return null;
end $f$;
drop trigger if exists crm_settings_keep on crm_settings;
create trigger crm_settings_keep after update or delete on crm_settings for each row execute function crm_settings_keep();

create or replace function crm_settings_hist(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare me crm_users := crm_me(); a text := coalesce(p->>'action','list'); h crm_settings_hist; cur jsonb;
begin
  if me.role is distinct from 'admin' then raise exception 'Only an admin can see earlier settings'; end if;
  if a='list' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'key',key,'at',at,'who',who) order by id desc),'[]'::jsonb) from (select * from crm_settings_hist order by id desc limit 300) x);
  end if;
  select * into h from crm_settings_hist where id=(p->>'id')::bigint;
  if not found then raise exception 'This version is no longer kept'; end if;
  select value into cur from crm_settings where key=h.key;
  if a='get' then return jsonb_build_object('id',h.id,'key',h.key,'at',h.at,'who',h.who,'then',h.value,'now',cur); end if;
  if a='restore' then
    perform set_config('crm.keep_now','1',true); -- always keep what is being replaced
    insert into crm_settings(key,value) values(h.key,h.value) on conflict (key) do update set value=excluded.value, updated_at=now();
    insert into crm_audit(who,role,action,detail) values(me.name,me.role,'setting_save','setting: '||h.key||' put back to the version before '||to_char(h.at at time zone 'America/Los_Angeles','Mon FMDD, FMHH12:MI AM'));
    return jsonb_build_object('ok',true,'key',h.key,'value',h.value);
  end if;
  raise exception 'Unknown action';
end $f$;
revoke execute on function crm_settings_hist(jsonb), crm_settings_keep() from public, anon;
grant execute on function crm_settings_hist(jsonb) to authenticated, service_role;
