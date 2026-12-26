-- New Task / New Follow-up side panels: priority, link to a claim, and one call that saves the whole form. Applied 2026-12-26.
alter table public.crm_activities add column if not exists priority text, add column if not exists claim_id uuid references public.crm_claims(id);
create or replace function public.crm_task_new(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare me crm_users := crm_cs_me(); v_opp uuid := nullif(p->>'opp_id','')::uuid; v_claim uuid := nullif(p->>'claim_id','')::uuid; ts timestamptz; v_id uuid; v_type text := lower(coalesce(nullif(p->>'type',''),'call'));
begin
  if v_claim is not null then
    select coalesce(v_opp,opp_id) into v_opp from crm_claims where id=v_claim;
    if not found then raise exception 'Claim not found'; end if;
  end if;
  if v_opp is null or not exists (select 1 from crm_opportunities where id=v_opp) then raise exception 'Pick an opportunity first'; end if;
  if nullif(trim(coalesce(p->>'title','')),'') is null then raise exception 'Title is required'; end if;
  if nullif(p->>'due','') is null then raise exception 'Due date is required'; end if;
  if nullif(p->>'time','') is not null then ts := ((p->>'due')||' '||(p->>'time'))::timestamp at time zone 'America/Los_Angeles'; end if;
  insert into crm_activities(opp_id,kind,body,title,due_at,due_ts,task_type,assigned_to,notes,created_by,priority,claim_id,started_at)
  values (v_opp,'task',trim(p->>'title'),trim(p->>'title'),(p->>'due')::date,ts,v_type,coalesce(nullif(p->>'who',''),me.name),nullif(trim(coalesce(p->>'notes','')),''),me.name,
          nullif(p->>'priority',''),v_claim,case when coalesce((p->>'started')::boolean,false) then now() end) returning id into v_id;
  update crm_opportunities set follow_up_at=(select min(due_at) from crm_activities where opp_id=v_opp and kind='task' and not done and not deleted), updated_at=now() where id=v_opp;
  return jsonb_build_object('id',v_id,'opp_id',v_opp);
end $f$;
create or replace function public.crm_claim_tasks(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
declare me crm_users := crm_cs_me();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'title',coalesce(a.title,a.body),'due',a.due_at,'ts',a.due_ts,'type',a.task_type,'priority',a.priority,'who',a.assigned_to,'done',a.done,'started',a.started_at is not null) order by a.done,a.due_at)
    from crm_activities a where a.claim_id=(p->>'claim_id')::uuid and a.kind='task' and not a.deleted),'[]'::jsonb);
end $f$;
revoke all on function public.crm_task_new(jsonb), public.crm_claim_tasks(jsonb) from public, anon;
grant execute on function public.crm_task_new(jsonb), public.crm_claim_tasks(jsonb) to authenticated;
-- the Tasks list shows the person a task is assigned to, not only the job's salesperson
do $d$ declare s text; a text := $a$'sales_rep',o.sales_rep,'lead_status',o.lead_status) j$a$; b text := $b$'sales_rep',coalesce(nullif(a.assigned_to,''),o.sales_rep),'priority',a.priority,'lead_status',o.lead_status) j$b$;
begin
  select pg_get_functiondef(oid) into s from pg_proc where proname='crm_api' and pronamespace='public'::regnamespace;
  if position(b in s)>0 then return; end if;
  if (length(s)-length(replace(s,a,'')))/length(a) <> 1 then raise exception 'anchor not found once'; end if;
  execute replace(s,a,b);
end $d$;
