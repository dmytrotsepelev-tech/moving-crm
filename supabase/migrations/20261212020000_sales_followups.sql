-- Sales tab (CRM side): follow-ups with title, assignee, due time and notes like Smart Moving's "Add Follow-up",
-- plus per-activity marks (pin, reviewed, edited call notes). Nothing here writes to Smart Moving.
alter table public.crm_activities add column if not exists title text;
alter table public.crm_activities add column if not exists assigned_to text;
alter table public.crm_activities add column if not exists notes text;
create table if not exists public.crm_sales_marks (
  opp_id uuid not null, act_id text not null, kind text not null, value text,
  by_name text, at timestamptz not null default now(), primary key (opp_id, act_id, kind));
alter table public.crm_sales_marks enable row level security;

create or replace function public.crm_sales_tab(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb;
  me_name text; v_opp uuid := nullif(p->>'opp_id','')::uuid; a text := p->>'action'; v_id uuid := nullif(p->>'id','')::uuid; ts timestamptz;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select u.name into me_name from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
      and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google');
  if me_name is null then raise exception 'This account is not on the CRM user list.'; end if;
  if v_id is not null then select opp_id into v_opp from crm_activities where id = v_id; end if;
  if v_opp is null or not exists (select 1 from crm_opportunities where id = v_opp) then raise exception 'Missing record'; end if;

  if a in ('fu_create','fu_edit') then
    if nullif(trim(coalesce(p->>'title','')),'') is null then raise exception 'Title is required'; end if;
    if nullif(p->>'due','') is null then raise exception 'Due date is required'; end if;
    ts := case when nullif(p->>'time','') is not null then ((p->>'due')||' '||(p->>'time'))::timestamp at time zone 'America/Los_Angeles' end;
    if a = 'fu_create' then
      insert into crm_activities(opp_id,kind,body,due_at,due_ts,task_type,title,assigned_to,notes,created_by)
      values (v_opp,'task',trim(p->>'title'),(p->>'due')::date,ts,lower(coalesce(nullif(p->>'type',''),'call')),trim(p->>'title'),
              coalesce(nullif(p->>'who',''),me_name),nullif(p->>'notes',''),me_name);
    else
      update crm_activities set body=trim(p->>'title'), title=trim(p->>'title'), due_at=(p->>'due')::date, due_ts=ts,
        task_type=lower(coalesce(nullif(p->>'type',''),task_type)), assigned_to=coalesce(nullif(p->>'who',''),assigned_to), notes=nullif(p->>'notes','')
      where id=v_id and kind='task';
    end if;
  elsif a in ('fu_done','fu_undone') then
    update crm_activities set done = (a='fu_done') where id=v_id and kind='task';
  elsif a = 'fu_delete' then
    update crm_activities set deleted = true where id=v_id and kind='task';
  elsif a in ('mark','unmark') then
    if coalesce(p->>'kind','') not in ('pin','reviewed','callnote','fudone','fuhide') or nullif(p->>'act','') is null then raise exception 'Bad request'; end if;
    if a='mark' then
      insert into crm_sales_marks(opp_id,act_id,kind,value,by_name) values (v_opp,p->>'act',p->>'kind',p->>'value',me_name)
      on conflict (opp_id,act_id,kind) do update set value=excluded.value, by_name=excluded.by_name, at=now();
    else
      delete from crm_sales_marks where opp_id=v_opp and act_id=p->>'act' and kind=p->>'kind';
    end if;
  elsif a <> 'get' then raise exception 'Unknown action';
  end if;

  if a like 'fu\_%' then
    update crm_opportunities set follow_up_at = (select min(due_at) from crm_activities where opp_id=v_opp and kind='task' and not done and not deleted), updated_at=now() where id=v_opp;
  end if;
  return jsonb_build_object(
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id',id,'type',task_type,'title',coalesce(title,body),'who',coalesce(assigned_to,created_by),
        'due',due_at,'ts',due_ts,'notes',notes,'done',done,'by',created_by,'at',created_at,'rule',auto_rule) order by coalesce(due_ts,due_at::timestamptz))
        from crm_activities where opp_id=v_opp and kind='task' and not coalesce(deleted,false)), '[]'::jsonb),
    'marks', coalesce((select jsonb_agg(jsonb_build_object('act',act_id,'kind',kind,'value',value,'by',by_name,'at',at)) from crm_sales_marks where opp_id=v_opp), '[]'::jsonb));
end $$;
revoke all on function public.crm_sales_tab(jsonb) from public;
grant execute on function public.crm_sales_tab(jsonb) to authenticated;
