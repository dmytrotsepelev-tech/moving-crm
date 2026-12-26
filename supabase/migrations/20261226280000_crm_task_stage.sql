-- Tasks board: Not Started / In Progress / Completed, like Smart Moving
alter table public.crm_activities add column if not exists started_at timestamptz;
create or replace function public.crm_task_stage(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare me crm_users := crm_cs_me();
begin
  if nullif(p->>'id','') is not null then
    update crm_activities set started_at = case when coalesce((p->>'started')::boolean,false) then coalesce(started_at,now()) else null end
     where id=(p->>'id')::uuid and kind='task' and not deleted;
    if not found then raise exception 'Task not found'; end if;
  end if;
  return coalesce((select jsonb_agg(id) from crm_activities where kind='task' and not deleted and not done and started_at is not null),'[]'::jsonb);
end $f$;
revoke all on function public.crm_task_stage(jsonb) from public, anon;
grant execute on function public.crm_task_stage(jsonb) to authenticated;
