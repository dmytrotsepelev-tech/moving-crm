-- Task Report like SM: SM's own tasks (copied from SM's Task Report) plus tasks made in the CRM.
create table if not exists public.sm_insight_rows(
  report text not null, row_id text not null, data jsonb not null, synced_at timestamptz not null default now(),
  primary key(report,row_id));
alter table public.sm_insight_rows enable row level security;

insert into public.sm_insight_rows(report,row_id,data) values
 ('tasks','543a95ab-17a8-4bbc-9db2-af0200160555','{"taskName":"In person Estimate","status":"Completed","createdDate":"2022-08-31T01:20:10.5245105+00:00","dueDate":"2022-09-05T00:00:00-07:00","completedDate":"2022-09-05T18:44:38.820504+00:00","assigned":"Edgar Mendoza","priority":"NotSet","customerName":"Kevin Flanagan","quoteNumber":1843,"claimNumber":null,"type":"Todo"}'),
 ('tasks','27fad00d-de01-4446-a602-b3410128344e','{"taskName":"printing","status":"NotStarted","createdDate":"2025-08-22T17:58:26.8151167+00:00","dueDate":null,"completedDate":null,"assigned":"William Earley","priority":"NotSet","customerName":null,"quoteNumber":null,"claimNumber":null,"type":"PhoneCall"}')
on conflict (report,row_id) do update set data=excluded.data, synced_at=now();

create or replace function public.ins_humanize(t text) returns text language sql immutable as
$$ select nullif(trim(regexp_replace(coalesce(t,''),'([a-z])([A-Z])','\1 \2','g')),'') $$;

do $do$
declare f text; o text; n text;
begin
  f := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  if position('sm_insight_rows' in f)>0 then raise notice 'already applied'; return; end if;
  o := substring(f from position('elsif rpt=''tasks'' then' in f) for position('elsif rpt=''employees''' in f)-position('elsif rpt=''tasks'' then' in f));
  if o is null or length(o)<50 then raise exception 'tasks block not found'; end if;
  n := $blk$elsif rpt='tasks' then
    with tk as (
      select r.row_id id, r.data->>'taskName' tname, ins_humanize(r.data->>'status') st,
        ((r.data->>'createdDate')::timestamptz at time zone 'America/Los_Angeles')::date cd,
        ((r.data->>'dueDate')::timestamptz at time zone 'America/Los_Angeles')::date dd,
        ((r.data->>'completedDate')::timestamptz at time zone 'America/Los_Angeles')::date fd,
        trim(r.data->>'assigned') asg, ins_humanize(r.data->>'priority') pri, r.data->>'customerName' cust,
        (r.data->>'quoteNumber') qn, r.data->>'claimNumber' cn, ins_humanize(r.data->>'type') ty
      from sm_insight_rows r where r.report='tasks'
      union all
      select a.id::text, coalesce(nullif(a.task_type,''),'Task')||': '||left(coalesce(a.body,''),120), case when a.done then 'Completed' else 'Not Started' end,
        (a.created_at at time zone 'America/Los_Angeles')::date, a.due_at::date, null::date, a.created_by, 'Not Set', o.customer_name,
        o.quote_number::text, null, coalesce(nullif(a.task_type,''),'Todo')
      from crm_activities a join crm_opportunities o on o.id=a.opp_id
      where coalesce(a.deleted,false)=false and a.kind='task')
    select jsonb_agg(jsonb_build_object('_id',id,'Task Name',tname,'Status',st,'Created Date',cd,'Due Date',dd,'Completed Date',fd,'Assigned',asg,'Priority',pri,
      'Customer Name',cust,'Quote Number',qn,'Claim Number',cn,'Type',ty) order by coalesce(dd,cd) desc) into res
    from tk
    where (case df when 'created' then cd when 'completed' then fd else dd end between d1 and d2
           or (d1<=date '1990-01-01' and case df when 'created' then cd when 'completed' then fd else dd end is null))
      and (coalesce(p->>'person','')='' or trim(asg)=trim(p->>'person'));

  $blk$;
  execute replace(f, o, n);
end $do$;
