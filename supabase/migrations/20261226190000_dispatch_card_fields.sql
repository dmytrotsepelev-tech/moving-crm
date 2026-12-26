-- Dispatch board: which fields the job cards show (crm_dispatch_meta key "cards"). Same function, one more allowed key.
create or replace function public.crm_dispatch_meta_save(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare w jsonb := crm_dispatch_who(true);
begin
  if coalesce(p->>'key','') not in ('templates','weekdays','schedule','strategy','smsync','cards') then raise exception 'unknown key'; end if;
  insert into crm_dispatch_meta(key,data,updated_at) values (p->>'key', coalesce(p->'data','{}'), now())
  on conflict (key) do update set data=excluded.data, updated_at=now();
  return jsonb_build_object('ok',true);
end $$;
