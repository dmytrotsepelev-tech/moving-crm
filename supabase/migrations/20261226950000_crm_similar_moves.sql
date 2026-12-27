/* Similar moves (Dec 26, 2026): finished leads that look like this one (same type of move, close in size, for long moves the same part of the country) and what they paid. Read only. */
create or replace function public.crm_similar(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
#variable_conflict use_column
declare me crm_users := crm_office_me(); o crm_opportunities; pr numeric := nullif(p->>'price','')::numeric; vol numeric := nullif(p->>'vol','')::numeric; sz int; mt text; dz text;
begin
  if nullif(p->>'id','') is null then /* Quick Price: no lead yet, only the size, the type and where to. a made up id, so no lead is left out below */
    o.id := gen_random_uuid(); o.move_type := p->>'type'; o.move_size := left(p->>'size',80); o.dest_zip := substring(p->>'to' from '\m(\d{5})\M');
    if o.dest_zip is null then select x.dest_zip into o.dest_zip from crm_opportunities x where lower(x.dest_city)=lower(trim(split_part(p->>'to',',',1))) and x.dest_zip ~ '^\d{5}' group by x.dest_zip order by count(*) desc, x.dest_zip limit 1; end if;
  else select * into o from crm_opportunities where id = (p->>'id')::uuid; if not found then raise exception 'Lead not found'; end if; end if;
  mt := coalesce(nullif(o.move_type,''),'Local'); dz := substring(o.dest_zip from '^\d{5}'); sz := crm_size_rank(o.move_size);
  vol := coalesce(nullif(vol,0), nullif(o.volume,0)); pr := coalesce(nullif(pr,0), nullif(o.est_total,0));
  return (with c as materialized (
      select x.id, x.quote_number q, x.status in('booked','completed','closed') w, coalesce(nullif(x.actual_total,0),x.est_total)::numeric paid, x.est_total::numeric est, x.volume::numeric v, x.move_size ms, x.service_date sd,
        coalesce(nullif(x.origin_city,''),x.origin_zip) a, coalesce(nullif(x.dest_city,''),x.dest_zip) b,
        case when vol>0 and x.volume>0 then abs(ln(x.volume::numeric/vol)) when sz is not null and crm_size_rank(x.move_size) is not null then .25*abs(crm_size_rank(x.move_size)-sz)+.15 else 1 end
        + case when mt='Local' then 0 when dz is null or x.dest_zip is null then .5 when left(x.dest_zip,3)=left(dz,3) then 0 when left(x.dest_zip,2)=left(dz,2) then .15 when left(x.dest_zip,1)=left(dz,1) then .35 else 1 end dist
      from crm_opportunities x where x.id<>o.id and coalesce(nullif(x.move_type,''),'Local')=mt and x.status in('booked','completed','closed','lost','cancelled')
        and x.est_total between 100 and 60000 and x.created_at>now()-interval '24 months'),
    n as (select * from c where dist<=.7 order by dist, sd desc nulls last limit 80),
    /* the paid prices come from the closest booked moves, looked up on their own so a rare kind of move still has some */
    b as (select * from c where w and paid>0 and dist<=.7 order by dist, sd desc nulls last limit 30)
   select jsonb_build_object('mt',mt,'area',dz is not null,'vol',vol,'price',pr,'n',(select count(*) from n),'won',(select count(*) from n where w),'nb',(select count(*) from b),
     'lo',(select percentile_cont(.25) within group (order by paid) from b),'mid',(select percentile_cont(.5) within group (order by paid) from b),'hi',(select percentile_cont(.75) within group (order by paid) from b),
     'paids',(select jsonb_agg(round(paid) order by paid) from b),
     'rows',(select coalesce(jsonb_agg(jsonb_build_object('id',z.id,'q',z.q,'paid',z.paid,'vol',z.v,'ms',z.ms,'sd',z.sd,'a',z.a,'b',z.b) order by z.dist, z.sd desc),'[]'::jsonb) from (select * from b order by dist, sd desc nulls last limit 8) z)));
end $f$;

create or replace function public.crm_size_rank(t text) returns int language sql immutable set search_path to 'public' as $f$
  select case when t is null or t ~* 'storage|office|commercial|other|select' then null when t ~* 'studio|room or less|partial' then 0 else substring(t from '\d')::int end
$f$;
revoke all on function public.crm_size_rank(text), public.crm_similar(jsonb) from public, anon;
revoke all on function public.crm_size_rank(text) from authenticated;
grant execute on function public.crm_similar(jsonb) to authenticated;

/* ---------- the customer picks a time for a call (like the meeting links of HubSpot and Calendly) ----------
   Switched off until an admin fills in the hours and turns it on (crm_settings key 'meet'). The page opens with the job's own private link.
   A picked time becomes one timed task on the job. Nothing is texted or emailed to the customer. */
create or replace function public.crm_meet_days(cf jsonb, but uuid default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
declare nw timestamp := now() at time zone 'America/Los_Angeles'; d date; t timestamp; e timestamp; len int := least(greatest(coalesce((cf->>'len')::int,30),10),120);
  cap int := least(greatest(coalesce((cf->>'cap')::int,1),1),10); r jsonb := '[]'::jsonb; s jsonb;
begin
  if coalesce(cf->>'from','') !~ '^\d\d:\d\d$' or coalesce(cf->>'to','') !~ '^\d\d:\d\d$' or jsonb_typeof(cf->'days') is distinct from 'array' then return r; end if;
  for i in 0..least(greatest(coalesce((cf->>'ahead')::int,14),1),30) loop
    d := nw::date+i; if not (cf->'days') @> to_jsonb(extract(dow from d)::int) or coalesce(cf->'closed','[]'::jsonb) ? d::text then continue; end if;
    s := '[]'::jsonb; t := d+(cf->>'from')::time; e := d+(cf->>'to')::time;
    while t+make_interval(mins=>len) <= e loop
      if t >= nw+make_interval(mins=>(greatest(coalesce((cf->>'notice')::numeric,2),0.25)*60)::int) and (select count(*) from crm_activities a where a.kind='task' and not a.done and not coalesce(a.deleted,false) and a.created_by='Customer' and a.id is distinct from but
           and a.due_ts > (t-make_interval(mins=>len)) at time zone 'America/Los_Angeles' and a.due_ts < (t+make_interval(mins=>len)) at time zone 'America/Los_Angeles') < cap then s := s||to_jsonb(to_char(t,'HH24:MI')); end if;
      t := t+make_interval(mins=>len);
    end loop;
    if jsonb_array_length(s)>0 then r := r||jsonb_build_object('d',d,'t',s); end if;
  end loop;
  return r;
end $f$;

create or replace function public.crm_meet_pub(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare o crm_opportunities; cf jsonb; a text := coalesce(p->>'action','get'); cur crm_activities; ph text; ts timestamptz; k text; done_n int;
begin
  select value->>'phone' into ph from crm_settings where key='company';
  select value into cf from crm_settings where key='meet';
  if coalesce(p->>'t','') ~* '^[0-9a-f-]{36}$' then select * into o from crm_opportunities where portal_token::text=lower(p->>'t'); end if;
  if o.id is null or not coalesce((cf->>'on')::boolean,false) or o.status not in('lead','opportunity','booked') then return jsonb_build_object('off',true,'phone',ph); end if;
  if a in('pick','cancel') then perform pg_advisory_xact_lock(hashtext('crm_meet')); end if;
  select * into cur from crm_activities x where x.opp_id=o.id and x.kind='task' and not x.done and not coalesce(x.deleted,false) and x.created_by='Customer' and x.due_ts>now() order by x.due_ts limit 1;
  if a='pick' then
    select count(*) into done_n from crm_activities x where x.opp_id=o.id and x.kind='status' and x.created_by='Customer' and x.created_at>now()-interval '1 day' and x.body like 'Customer % a time to talk%';
    if done_n>=8 then return jsonb_build_object('error','Please call us to change the time again.','phone',ph); end if;
    if not exists(select 1 from jsonb_array_elements(crm_meet_days(cf,cur.id)) z where z->>'d'=p->>'d' and z->'t' ? coalesce(p->>'time','')) then return jsonb_build_object('error','Someone just took this time. Please pick another one.','days',crm_meet_days(cf,cur.id)); end if;
    ts := ((p->>'d')||' '||(p->>'time'))::timestamp at time zone 'America/Los_Angeles';
    k := case when p->>'kind'='video' and coalesce((cf->>'video')::boolean,false) then 'Video call' else 'Phone call' end;
    if cur.id is null then
      insert into crm_activities(opp_id,kind,body,title,due_at,due_ts,task_type,assigned_to,notes,created_by) values(o.id,'task',k||' the customer asked for',k||' the customer asked for',(p->>'d')::date,ts,'call',nullif(o.sales_rep,''),left(nullif(trim(p->>'note'),''),500),'Customer') returning * into cur;
    else update crm_activities set body=k||' the customer asked for',title=k||' the customer asked for',due_at=(p->>'d')::date,due_ts=ts,notes=coalesce(left(nullif(trim(p->>'note'),''),500),notes) where id=cur.id returning * into cur; end if;
    insert into crm_activities(opp_id,kind,body,created_by) values(o.id,'status','Customer picked a time to talk: '||to_char(ts at time zone 'America/Los_Angeles','FMMM/FMDD FMHH12:MI AM'),'Customer');
    perform crm_notify('meeting',coalesce(o.customer_name,'Customer')||' #'||o.quote_number||' picked a time to talk',k||', '||to_char(ts at time zone 'America/Los_Angeles','Dy FMMM/FMDD FMHH12:MI AM'),o.id,null,null);
  elsif a='cancel' and cur.id is not null then
    update crm_activities set deleted=true where id=cur.id;
    insert into crm_activities(opp_id,kind,body,created_by) values(o.id,'status','Customer cancelled a time to talk: '||to_char(cur.due_ts at time zone 'America/Los_Angeles','FMMM/FMDD FMHH12:MI AM'),'Customer');
    perform crm_notify('meeting',coalesce(o.customer_name,'Customer')||' #'||o.quote_number||' cancelled the time to talk',null,o.id,null,null); cur := null;
  end if;
  if a in('pick','cancel') then update crm_opportunities set follow_up_at=(select min(due_at) from crm_activities where opp_id=o.id and kind='task' and not done and not coalesce(deleted,false)) where id=o.id; end if;
  return jsonb_build_object('name',split_part(coalesce(o.customer_name,''),' ',1),'phone',ph,'len',coalesce((cf->>'len')::int,30),'video',coalesce((cf->>'video')::boolean,false),'text',cf->>'text',
    'mine',case when cur.id is not null then jsonb_build_object('d',cur.due_at,'time',to_char(cur.due_ts at time zone 'America/Los_Angeles','HH24:MI'),'video',cur.title like 'Video%') end,'days',crm_meet_days(cf,cur.id));
end $f$;

create or replace function public.crm_meet(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare me crm_users := crm_office_me(); cf jsonb; n jsonb := coalesce(p->'cfg','{}'::jsonb); a text := coalesce(p->>'action','get');
begin
  if a in('save','try') then
    if me.role<>'admin' then raise exception 'Only an admin can change this'; end if;
    n := jsonb_build_object('on',coalesce((n->>'on')::boolean,false),'days',(select coalesce(jsonb_agg(distinct v::int),'[]'::jsonb) from jsonb_array_elements_text(case when jsonb_typeof(n->'days')='array' then n->'days' else '[]'::jsonb end) v where v ~ '^[0-6]$'),
      'from',n->>'from','to',n->>'to','len',least(greatest(coalesce((n->>'len')::int,30),10),120),'notice',least(greatest(coalesce((n->>'notice')::numeric,2),0.25),72),'ahead',least(greatest(coalesce((n->>'ahead')::int,14),1),30),
      'cap',least(greatest(coalesce((n->>'cap')::int,1),1),10),'video',coalesce((n->>'video')::boolean,false),'text',left(nullif(trim(n->>'text'),''),400),
      'closed',(select coalesce(jsonb_agg(v),'[]'::jsonb) from jsonb_array_elements_text(case when jsonb_typeof(n->'closed')='array' then n->'closed' else '[]'::jsonb end) v where v ~ '^\d{4}-\d\d-\d\d$'));
    if a='try' then return jsonb_build_object('days',crm_meet_days(n)); end if;
    if (n->>'on')::boolean and (jsonb_array_length(n->'days')=0 or coalesce(n->>'from','') !~ '^\d\d:\d\d$' or coalesce(n->>'to','') !~ '^\d\d:\d\d$' or n->>'from'>=n->>'to') then raise exception 'Fill in the days and the hours before turning it on'; end if;
    insert into crm_settings(key,value) values('meet',n) on conflict(key) do update set value=excluded.value, updated_at=now();
  end if;
  select value into cf from crm_settings where key='meet';
  return jsonb_build_object('cfg',coalesce(cf,'{}'::jsonb),'admin',me.role='admin','next',(select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'q',o.quote_number,'name',o.customer_name,'at',x.due_ts,'title',x.title,'who',x.assigned_to,'note',x.notes) order by x.due_ts),'[]'::jsonb)
     from (select * from crm_activities where created_by='Customer' and kind='task' and not done and not coalesce(deleted,false) and due_ts>now()-interval '1 hour' order by due_ts limit 50) x join crm_opportunities o on o.id=x.opp_id));
end $f$;
revoke all on function public.crm_meet_days(jsonb,uuid) from public, anon, authenticated;
revoke all on function public.crm_meet(jsonb), public.crm_meet_pub(jsonb) from public, anon;
grant execute on function public.crm_meet(jsonb) to authenticated;
grant execute on function public.crm_meet_pub(jsonb) to anon, authenticated;

/* ---------- own reports: the middle price next to the average, because one wrong price moves an average a lot ---------- */
create or replace function public.crm_reports_own(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
#variable_conflict use_column
declare me crm_users := crm_office_me(); act text := coalesce(p->>'action','run'); s jsonb := coalesce(p->'spec','{}'::jsonb); td date := (now() at time zone 'America/Los_Angeles')::date;
  k1 text := coalesce(nullif(s->>'d1',''),'source'); k2 text := coalesce(s->>'d2',''); basis text := coalesce(nullif(s->>'basis',''),'received');
  f1 date := coalesce(nullif(s->>'from','')::date,td-365); f2 date := coalesce(nullif(s->>'to','')::date,td); rid uuid := nullif(p->>'id','')::uuid;
begin
  if act='list' then
    return jsonb_build_object('saved',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'spec',spec,'by',by_name,'at',at) order by lower(name)) from crm_saved_reports),'[]'::jsonb),
      'sources',(select jsonb_agg(x order by x) from (select distinct source x from crm_opportunities where created_at>now()-interval '3 years' and source<>'') q),'reps',(select jsonb_agg(x order by x) from (select distinct sales_rep x from crm_opportunities where created_at>now()-interval '3 years' and sales_rep<>'') q));
  elsif act='save' then
    if coalesce(trim(p->>'name'),'')='' then raise exception 'Give the report a name'; end if;
    if length(s::text)>4000 then raise exception 'This report is too large to save'; end if;
    insert into crm_saved_reports(id,name,spec,by_name) values(coalesce(rid,gen_random_uuid()),left(trim(p->>'name'),80),s,me.name) on conflict(id) do update set name=excluded.name,spec=excluded.spec,at=now() returning id into rid;
    return jsonb_build_object('id',rid);
  elsif act='delete' then
    delete from crm_saved_reports where id=rid; return jsonb_build_object('ok',true);
  elsif act<>'run' then raise exception 'Unknown action'; end if;
  return (with o as materialized (select o as r, o.status in('booked','completed','closed') w, coalesce(q.lost_reason,o.extra->>'lost_reason',q.cancel_reason,o.extra->>'cancel_reason') rs, coalesce(o.actual_total,o.est_total) amt, o.est_total est
      from crm_opportunities o left join ins_q q on q.q=o.quote_number
      where (case basis when 'moved' then o.service_date when 'booked' then o.booked_at else (o.created_at at time zone 'America/Los_Angeles')::date end) between f1 and f2 and o.status<>'bad_lead'
        and (basis<>'booked' or o.status in('booked','completed','closed'))
        and (coalesce(s->>'source','')='' or o.source=s->>'source') and (coalesce(s->>'rep','')='' or o.sales_rep=s->>'rep') and (coalesce(s->>'type','')='' or coalesce(nullif(o.move_type,''),'Local')=s->>'type')
        and (coalesce(s->>'status','')='' or case s->>'status' when 'won' then o.status in('booked','completed','closed') when 'open' then o.status in('lead','opportunity') else o.status=s->>'status' end)),
    a as (select crm_report_dim(k1,o.r,o.rs) a, crm_report_dim(k2,o.r,o.rs) b, o.w, o.amt, o.est from o),
    g as (select a.a, a.b, grouping(a.a) ga, count(*) n, count(*) filter (where est>0) quoted, count(*) filter (where w) won, coalesce(sum(amt) filter (where w),0)::numeric(14,0) money, (avg(amt) filter (where w and amt>0))::numeric(14,0) avgjob, (avg(est) filter (where est>0))::numeric(14,0) avgest, (percentile_cont(0.5) within group (order by amt) filter (where w and amt>0))::numeric(14,0) midjob, (percentile_cont(0.5) within group (order by est) filter (where est>0))::numeric(14,0) midest
       from a group by grouping sets((a.a,a.b),()))
   select jsonb_build_object('from',f1,'to',f2,'groups',(select count(*) from g where ga=0),'total',(select to_jsonb(g)-'a'-'b'-'ga' from g where ga=1),
     'rows',coalesce((select jsonb_agg(to_jsonb(z)-'ga') from (select * from g where ga=0 order by n desc,a,b limit 1000) z),'[]'::jsonb)));
end $f$;
revoke all on function public.crm_reports_own(jsonb) from public, anon;
grant execute on function public.crm_reports_own(jsonb) to authenticated;

-- 4. Price options on one estimate (estoptions.js, portal.js): saved versions of the same job's estimate; the customer may pick one before signing.
--    The option marked active is the estimate that is on the job now and follows every change made to it. The others stay as they were.
create table if not exists public.crm_est_options (
  id uuid primary key default gen_random_uuid(), opp_id uuid not null references public.crm_opportunities(id) on delete cascade,
  name text not null, note text, pos int not null default 1, active boolean not null default false, shown boolean not null default false,
  estimate jsonb not null, cols jsonb not null default '{}'::jsonb, base text not null,
  picked_at timestamptz, removed_at timestamptz, created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists crm_est_options_opp on public.crm_est_options(opp_id);
create unique index if not exists crm_est_options_one on public.crm_est_options(opp_id) where active and removed_at is null;
alter table public.crm_est_options enable row level security;
revoke all on public.crm_est_options from anon, authenticated;

-- what the price depends on besides the estimate itself: when it changes, the other options have an old price and are not shown to the customer
create or replace function public.crm_opt_base(r crm_opportunities) returns text language sql stable set search_path to 'public' as $$
  select md5(concat_ws('|', r.service_date::text, r.move_type, r.origin_address, r.origin_city, r.origin_zip, r.dest_address, r.dest_city, r.dest_zip, coalesce(r.estimate->>'inv_rev','0'))) $$;
create or replace function public.crm_opt_cols(r crm_opportunities) returns jsonb language sql stable set search_path to 'public' as $$
  select jsonb_build_object('est_total',r.est_total,'volume',r.volume,'rt_miles',r.rt_miles,'crew',r.crew,'trucks',r.trucks,'est_hours',r.est_hours,'pricing_method',r.pricing_method) $$;
create or replace function public.crm_opt_sync(r crm_opportunities) returns void language sql security definer set search_path to 'public' as $$
  update crm_est_options set estimate=r.estimate, cols=crm_opt_cols(r), base=crm_opt_base(r), updated_at=now()
   where opp_id=r.id and active and removed_at is null and r.estimate is not null and (estimate is distinct from r.estimate or base<>crm_opt_base(r)) $$;
create or replace function public.crm_opt_use(r crm_opportunities, p_id uuid, who text) returns crm_opportunities language plpgsql security definer set search_path to 'public' as $$
declare x crm_est_options; n record;
begin
  perform crm_opt_sync(r);
  select * into x from crm_est_options where id=p_id and opp_id=r.id and removed_at is null;
  if not found then raise exception 'That option is not available any more. Please reload the page.'; end if;
  if x.active then return r; end if;
  select * into n from jsonb_to_record(x.cols) as c(est_total numeric, volume numeric, rt_miles numeric, crew int, trucks int, est_hours numeric, pricing_method text);
  update crm_est_options set active=false where opp_id=r.id and active;
  update crm_est_options set active=true where id=x.id;
  update crm_opportunities set estimate=(x.estimate - 'inv_rev') || case when r.estimate ? 'inv_rev' then jsonb_build_object('inv_rev', r.estimate->'inv_rev') else '{}'::jsonb end,
    est_total=n.est_total, volume=n.volume, rt_miles=n.rt_miles, crew=n.crew, trucks=n.trucks, est_hours=n.est_hours, pricing_method=n.pricing_method, updated_at=now()
   where id=r.id returning * into r;
  insert into crm_activities(opp_id,kind,body,created_by) values (r.id,'status',case when who='Customer' then 'Customer picked the price option ' else 'Price option on the estimate now: ' end||'"'||x.name||'"'||coalesce(' ($'||to_char(n.est_total,'FM999,990.00')||')',''),who);
  return r;
end $$;

create or replace function public.crm_est_options(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me crm_users := crm_office_me(); r crm_opportunities; act text := coalesce(p->>'action','get'); nm text := left(btrim(coalesce(p->>'name','')),60); k int;
begin
  select * into r from crm_opportunities where id=(p->>'id')::uuid for update;
  if not found then raise exception 'Job not found'; end if;
  if act<>'get' then
    if act<>'show' and act<>'remove' and (r.signed_at is not null or r.status not in ('lead','opportunity','booked')) then raise exception 'The estimate is signed or closed, so its options cannot change.'; end if;
    perform crm_opt_sync(r);
  end if;
  if act='add' then
    if r.estimate is null or coalesce(r.est_total,0)<=0 then raise exception 'Price the estimate first, then add options.'; end if;
    if coalesce(r.estimate->>'method','')='hourly' then raise exception 'Price options work on estimates with a set price, not on hourly ones.'; end if;
    if nm='' then raise exception 'Give the new option a name.'; end if;
    select count(*) into k from crm_est_options where opp_id=r.id and removed_at is null;
    if k>=4 then raise exception 'Four options is the most a customer can compare. Remove one first.'; end if;
    if k=0 then
      insert into crm_est_options(opp_id,name,note,pos,active,estimate,cols,base,created_by)
      values (r.id,coalesce(nullif(left(btrim(coalesce(p->>'first','')),60),''),'Option 1'),left(btrim(coalesce(p->>'first_note','')),200),1,true,r.estimate,crm_opt_cols(r),crm_opt_base(r),me.name);
    end if;
    if exists(select 1 from crm_est_options where opp_id=r.id and removed_at is null and lower(name)=lower(nm)) then raise exception 'There is already an option with that name.'; end if;
    update crm_est_options set active=false where opp_id=r.id and active;
    insert into crm_est_options(opp_id,name,note,pos,active,shown,estimate,cols,base,created_by)
    values (r.id,nm,left(btrim(coalesce(p->>'note','')),200),(select coalesce(max(pos),0)+1 from crm_est_options where opp_id=r.id),true,
      coalesce((select bool_or(shown) from crm_est_options where opp_id=r.id and removed_at is null),false),r.estimate,crm_opt_cols(r),crm_opt_base(r),me.name);
  elsif act='use' then r := crm_opt_use(r,(p->>'opt')::uuid,me.name);
  elsif act='edit' then
    if nm='' then raise exception 'Give the option a name.'; end if;
    update crm_est_options set name=nm, note=left(btrim(coalesce(p->>'note','')),200), updated_at=now() where id=(p->>'opt')::uuid and opp_id=r.id;
  elsif act='show' then update crm_est_options set shown=coalesce((p->>'on')::boolean,false) where opp_id=r.id and removed_at is null;
  elsif act='remove' then
    if exists(select 1 from crm_est_options where id=(p->>'opt')::uuid and active) and (select count(*) from crm_est_options where opp_id=r.id and removed_at is null)>1 then
      raise exception 'This option is on the estimate now. Switch to another one first.'; end if;
    update crm_est_options set removed_at=now(), active=false, shown=false where id=(p->>'opt')::uuid and opp_id=r.id;
    if (select count(*) from crm_est_options where opp_id=r.id and removed_at is null)=1 then
      update crm_est_options set removed_at=now(), active=false, shown=false where opp_id=r.id and removed_at is null; end if;
  elsif act<>'get' then raise exception 'Unknown action'; end if;
  return jsonb_build_object('signed',r.signed_at is not null,'opts',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'note',note,'active',active,'shown',shown,'picked',picked_at,
      'total',case when active then r.est_total else (cols->>'est_total')::numeric end,'vol',case when active then r.volume else (cols->>'volume')::numeric end,
      'old',not active and base<>crm_opt_base(r)) order by pos,created_at) from crm_est_options where opp_id=r.id and removed_at is null),'[]'::jsonb));
end $$;

-- the customer's page: only when the office switched it on, before signing, and only options whose price is still right
create or replace function public.crm_portal_options(token uuid) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare r crm_opportunities; a jsonb;
begin
  select * into r from crm_opportunities where portal_token=token;
  if not found or r.signed_at is not null or r.status not in ('lead','opportunity','booked') or coalesce(r.estimate->>'method','')='hourly' then return '[]'::jsonb; end if;
  select jsonb_agg(jsonb_build_object('id',id,'name',name,'note',note,'cur',active,'total',case when active then r.est_total else (cols->>'est_total')::numeric end,
      'range',case when active then r.estimate else estimate end#>'{calc,range}',
      'has',(select jsonb_agg(l) from (select distinct on (x->>'label') x->>'label' l from jsonb_array_elements(coalesce(case when active then r.estimate else estimate end#>'{calc,lines}','[]'::jsonb)) x where coalesce(x->>'label','')<>'' limit 12) z)) order by pos,created_at) into a
    from crm_est_options where opp_id=r.id and removed_at is null and shown and (active or base=crm_opt_base(r)) and coalesce(estimate->>'method','')<>'hourly';
  return case when jsonb_array_length(coalesce(a,'[]'::jsonb))>1 then a else '[]'::jsonb end;
end $$;
create or replace function public.crm_portal_option_pick(token uuid, p_id uuid) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r crm_opportunities; o jsonb;
begin
  select * into r from crm_opportunities where portal_token=token for update;
  if not found then raise exception 'This estimate link is not available. Please contact us.'; end if;
  if r.signed_at is not null then raise exception 'This estimate is already signed. Please call us to change it.'; end if;
  select x into o from jsonb_array_elements(crm_portal_options(token)) x where x->>'id'=p_id::text;
  if o is null then raise exception 'That option is not available any more. Please reload the page or call us.'; end if;
  if not (o->>'cur')::boolean then
    perform set_config('crm.inv_src','customer',true); perform set_config('crm.inv_by','Customer (price option)',true);
    r := crm_opt_use(r,p_id,'Customer');
    update crm_est_options set picked_at=now() where id=p_id;
    perform crm_notify('est_option',coalesce(r.customer_name,'Customer')||' #'||r.quote_number||' picked a price option',(o->>'name')||coalesce(', $'||to_char(r.est_total,'FM999,990.00'),''),r.id,null,null);
  end if;
  return public.crm_portal_payload(r) || jsonb_build_object('can_reserve', exists(select 1 from sm_private_settings where name='STRIPE_SECRET_KEY'), 'paid', coalesce(r.payments_total,0) > 0,
    'stripe_pk', (select value#>>'{}' from crm_settings where key='stripe_pk'), 'deposit', coalesce(nullif((r.estimate#>>'{calc,deposit}')::numeric,0),300), 'pay_terms', null, 'options', crm_portal_options(token));
end $$;
revoke all on function public.crm_opt_base(crm_opportunities), public.crm_opt_cols(crm_opportunities), public.crm_opt_sync(crm_opportunities), public.crm_opt_use(crm_opportunities,uuid,text) from public, anon, authenticated;
revoke all on function public.crm_est_options(jsonb) from public, anon;
revoke all on function public.crm_portal_options(uuid), public.crm_portal_option_pick(uuid,uuid) from public;
grant execute on function public.crm_est_options(jsonb) to authenticated;
grant execute on function public.crm_portal_options(uuid), public.crm_portal_option_pick(uuid,uuid) to anon, authenticated;

-- 5. Who is reading the estimate (estviews.js): one row per visit of the customer to the estimate link, with the time the page was really on the screen. No message or notification is made.
create table if not exists public.crm_est_visits (
  opp_id uuid not null references public.crm_opportunities(id) on delete cascade, visit uuid not null, at timestamptz not null default now(), last_at timestamptz not null default now(),
  secs int not null default 0, part text, phone boolean, total numeric, primary key (opp_id, visit));
create index if not exists crm_est_visits_last on public.crm_est_visits(last_at desc);
alter table public.crm_est_visits enable row level security;
revoke all on public.crm_est_visits from anon, authenticated;
create or replace function public.crm_portal_seen(token uuid, p jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
declare r record; v uuid; s int; pt text := p->>'part';
begin
  begin v := (p->>'visit')::uuid; s := least(greatest(coalesce((p->>'secs')::numeric,0),0),7200)::int; exception when others then return; end;
  if v is null then return; end if;
  if pt is null or pt not in ('top','options','charges','sign') then pt := 'top'; end if;
  select id, est_total into r from crm_opportunities where portal_token=token;
  if not found then return; end if;
  update crm_est_visits x set last_at=now(), secs=greatest(x.secs,least(s,extract(epoch from now()-x.at)::int+60)), part=pt where x.opp_id=r.id and x.visit=v;
  if not found and (select count(*) from crm_est_visits where opp_id=r.id)<300 then
    insert into crm_est_visits(opp_id,visit,secs,part,phone,total) values (r.id,v,least(s,60),pt,(p->>'phone')::boolean,r.est_total) on conflict do nothing;
  end if;
end $$;
create or replace function public.crm_est_visits(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me crm_users := crm_office_me();
begin
  if p->>'id' is not null then
    return coalesce((select jsonb_agg(jsonb_build_object('at',at,'last',last_at,'secs',secs,'part',part,'phone',phone,'total',total) order by at desc) from (select * from crm_est_visits where opp_id=(p->>'id')::uuid order by at desc limit 50) x),'[]'::jsonb);
  end if;
  -- open leads and quotes whose customer was on the page in the last 3 days
  return coalesce((select jsonb_object_agg(opp_id, j) from (select v.opp_id, jsonb_build_object('n',count(*),'last',max(v.last_at),'secs',sum(v.secs)) j
    from crm_est_visits v join crm_opportunities o on o.id=v.opp_id where o.status in ('lead','opportunity') and o.signed_at is null group by v.opp_id having max(v.last_at)>now()-interval '3 days') x),'{}'::jsonb);
end $$;
revoke all on function public.crm_portal_seen(uuid,jsonb) from public;
revoke all on function public.crm_est_visits(jsonb) from public, anon;
grant execute on function public.crm_portal_seen(uuid,jsonb) to anon, authenticated;
grant execute on function public.crm_est_visits(jsonb) to authenticated;

-- 6. History of changes on a job (fieldlog.js): old and new value of the fields that matter, who and when. Changes copied in from Smart Moving are not a person's change and are left out.
--    The estimate saves itself while someone types, so changes of one person to one field within 15 minutes become one line. A problem here never stops the save.
create table if not exists public.crm_field_log (
  id bigint generated always as identity primary key, opp_id uuid not null references public.crm_opportunities(id) on delete cascade,
  at timestamptz not null default now(), last_at timestamptz not null default now(), who text not null, field text not null, old text, new text);
create index if not exists crm_field_log_opp on public.crm_field_log(opp_id, last_at desc);
alter table public.crm_field_log enable row level security;
revoke all on public.crm_field_log from anon, authenticated;
create or replace function public.crm_field_log_trg() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare claims jsonb; v_role text; v_who text; f record; e record;
begin
  begin
    claims := nullif(current_setting('request.jwt.claims', true),'')::jsonb; v_role := coalesce(claims->>'role','');
    if v_role not in ('authenticated','anon') then return null; end if;
    if v_role='anon' then v_who := 'Customer or crew page';
    else select u.name into v_who from crm_users u where lower(u.email)=lower(coalesce(claims->>'email','')) limit 1; v_who := coalesce(v_who, claims->>'email', 'Unknown'); end if;
    for f in select * from (values
        ('price', trim_scale(OLD.est_total)::text, trim_scale(NEW.est_total)::text),
        ('final', trim_scale(OLD.actual_total)::text, trim_scale(NEW.actual_total)::text),
        ('discount', trim_scale(nullif(crm_inv_num(OLD.estimate#>>'{calc,discount}'),0))::text, trim_scale(nullif(crm_inv_num(NEW.estimate#>>'{calc,discount}'),0))::text),
        ('volume', trim_scale(OLD.volume)::text, trim_scale(NEW.volume)::text),
        ('date', OLD.service_date::text, NEW.service_date::text),
        ('from', nullif(concat_ws(', ',nullif(OLD.origin_address,''),nullif(OLD.origin_city,''),nullif(OLD.origin_zip,'')),''), nullif(concat_ws(', ',nullif(NEW.origin_address,''),nullif(NEW.origin_city,''),nullif(NEW.origin_zip,'')),'')),
        ('to', nullif(concat_ws(', ',nullif(OLD.dest_address,''),nullif(OLD.dest_city,''),nullif(OLD.dest_zip,'')),''), nullif(concat_ws(', ',nullif(NEW.dest_address,''),nullif(NEW.dest_city,''),nullif(NEW.dest_zip,'')),'')),
        ('type', OLD.move_type, NEW.move_type), ('size', OLD.move_size, NEW.move_size), ('pricing', OLD.pricing_method, NEW.pricing_method),
        ('rep', OLD.sales_rep, NEW.sales_rep), ('source', OLD.source, NEW.source), ('crew', OLD.crew::text, NEW.crew::text), ('trucks', OLD.trucks::text, NEW.trucks::text)
      ) as t(k,a,b) where nullif(t.a,'') is distinct from nullif(t.b,'') loop
      select * into e from crm_field_log where opp_id=NEW.id and field=f.k order by id desc limit 1;
      if e.id is not null and e.who=v_who and e.last_at>now()-interval '15 minutes' then
        if e.old is not distinct from nullif(f.b,'') then delete from crm_field_log where id=e.id;
        else update crm_field_log set new=nullif(f.b,''), last_at=now() where id=e.id; end if;
      else insert into crm_field_log(opp_id,who,field,old,new) values (NEW.id,v_who,f.k,left(nullif(f.a,''),300),left(nullif(f.b,''),300)); end if;
    end loop;
  exception when others then null; end;
  return null;
end $$;
drop trigger if exists crm_field_log on public.crm_opportunities;
create trigger crm_field_log after update of est_total, actual_total, estimate, volume, service_date, origin_address, origin_city, origin_zip, dest_address, dest_city, dest_zip, move_type, move_size, pricing_method, sales_rep, source, crew, trucks
  on public.crm_opportunities for each row execute function public.crm_field_log_trg();
create or replace function public.crm_field_history(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me crm_users := crm_office_me();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('at',last_at,'who',who,'f',field,'old',old,'new',new) order by last_at desc, id desc)
    from (select * from crm_field_log where opp_id=(p->>'id')::uuid order by last_at desc, id desc limit 200) x),'[]'::jsonb);
end $$;
revoke all on function public.crm_field_log_trg() from public, anon, authenticated;
revoke all on function public.crm_field_history(jsonb) from public, anon;
grant execute on function public.crm_field_history(jsonb) to authenticated;

-- 7. Send later (sendlater.js): a text a salesperson wrote for one customer goes out at the time they picked. Off until an admin turns it on (crm_settings send_later).
--    Never between 9 PM and 8 AM. Not sent when it is cancelled, when the job was closed or lost, or (as chosen) when the customer writes or calls first. A text is tried once, never twice.
create table if not exists public.crm_send_later (
  id uuid primary key default gen_random_uuid(), opp_id uuid not null references public.crm_opportunities(id) on delete cascade, body text not null, send_at timestamptz not null,
  stop_on_reply boolean not null default true, status text not null default 'waiting' check (status in ('waiting','sending','sent','skipped','cancelled','failed')), note text,
  created_by text not null, created_at timestamptz not null default now(), done_at timestamptz);
create index if not exists crm_send_later_due on public.crm_send_later(send_at) where status in ('waiting','sending');
create index if not exists crm_send_later_opp on public.crm_send_later(opp_id);
alter table public.crm_send_later enable row level security;
revoke all on public.crm_send_later from anon, authenticated;
create or replace function public.crm_send_later(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me crm_users := crm_office_me(); act text := coalesce(p->>'action','get'); is_on boolean := coalesce((select (value->>'on')::boolean from crm_settings where key='send_later'),false);
  v_opp uuid := (p->>'id')::uuid; ts timestamptz; r crm_opportunities; b text := btrim(coalesce(p->>'body',''));
begin
  if act='switch' then
    if me.role<>'admin' then raise exception 'Only an admin can turn this on or off'; end if;
    is_on := coalesce((p->>'on')::boolean,false);
    insert into crm_settings(key,value) values ('send_later',jsonb_build_object('on',is_on,'by',me.name,'at',now())) on conflict (key) do update set value=excluded.value;
  elsif act='add' then
    if not is_on then raise exception 'Send later is turned off.'; end if;
    select * into r from crm_opportunities where id=v_opp; if not found then raise exception 'Job not found'; end if;
    if length(right(regexp_replace(coalesce(r.phone,''),'\D','','g'),10))<>10 then raise exception 'This job has no valid phone number'; end if;
    if b='' then raise exception 'Type the text first'; end if; if length(b)>1000 then raise exception 'The text is too long (1,000 characters max)'; end if;
    if crm_text_stopped(r.phone) is not null then raise exception 'This customer texted STOP. Call or email instead.'; end if;
    ts := ((p->>'day')::date + (p->>'time')::time) at time zone 'America/Los_Angeles';
    if ts<now()+interval '1 minute' then raise exception 'Pick a time that is still ahead.'; end if;
    if ts>now()+interval '60 days' then raise exception 'Pick a time within the next 60 days.'; end if;
    if (p->>'time')::time < '08:00' or (p->>'time')::time >= '21:00' then raise exception 'Texts go out between 8 AM and 9 PM only.'; end if;
    if (select count(*) from crm_send_later where opp_id=v_opp and status='waiting')>=5 then raise exception 'Five texts are already waiting for this customer.'; end if;
    if exists(select 1 from crm_send_later where opp_id=v_opp and status='waiting' and body=b) then raise exception 'The same text is already waiting for this customer.'; end if;
    insert into crm_send_later(opp_id,body,send_at,stop_on_reply,created_by) values (v_opp,b,ts,coalesce((p->>'stop')::boolean,true),me.name);
  elsif act='cancel' then
    update crm_send_later set status='cancelled', done_at=now(), note='Cancelled by '||me.name where id=(p->>'item')::uuid and status='waiting';
    if not found then raise exception 'This text is not waiting any more. Reload the page to see what happened to it.'; end if;
  elsif act<>'get' then raise exception 'Unknown action'; end if;
  return jsonb_build_object('on',is_on,'admin',me.role='admin','rows',case when v_opp is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id',id,'body',body,'at',send_at,'stop',stop_on_reply,'st',status,'note',note,'by',created_by) order by send_at)
      from crm_send_later where opp_id=v_opp and (status in ('waiting','sending') or (status in ('failed','skipped') and done_at>now()-interval '7 days'))),'[]'::jsonb) end);
end $$;
-- every minute; each text is marked "sending" and saved before it is sent, so a crash can never send it a second time
create or replace procedure public.crm_send_later_tick() language plpgsql as $$
declare x public.crm_send_later; o public.crm_opportunities; h int; why text; v_id uuid; i int := 0;
begin
  update public.crm_send_later set status='failed', done_at=now(), note='The connection broke while it was being sent. Check in RingCentral if the customer got it.' where status='sending' and done_at<now()-interval '10 minutes';
  commit;
  loop
    i := i+1; exit when i>10; v_id := null; why := null;
    h := extract(hour from now() at time zone 'America/Los_Angeles');
    exit when h<8 or h>=21 or not coalesce((select (value->>'on')::boolean from public.crm_settings where key='send_later'),false);
    select * into x from public.crm_send_later where status='waiting' and send_at<=now() order by send_at limit 1 for update skip locked;
    exit when x.id is null; v_id := x.id;
    select * into o from public.crm_opportunities where id=x.opp_id;
    if o.status in ('lost','bad_lead','cancelled','closed') then why := 'The job is '||replace(o.status,'_',' ')||' now.';
    elsif x.send_at<now()-interval '12 hours' then why := 'Its time passed while Send later was off.';
    elsif x.stop_on_reply and exists(select 1 from public.comm_events e where e.direction='Inbound' and e.started_at>x.created_at and right(regexp_replace(coalesce(e.client_phone,''),'\D','','g'),10)=right(regexp_replace(coalesce(o.phone,''),'\D','','g'),10)) then why := 'The customer wrote or called first.'; end if;
    if why is not null then update public.crm_send_later set status='skipped', done_at=now(), note=why where id=v_id; commit; continue; end if;
    update public.crm_send_later set status='sending', done_at=now() where id=v_id; commit;
    begin perform public.crm_sms_send(o, x.body, x.created_by); exception when others then why := left(sqlerrm,300); end;
    update public.crm_send_later set status=case when why is null then 'sent' else 'failed' end, done_at=now(), note=why where id=v_id;
    if why is not null then insert into public.crm_activities(opp_id,kind,body,created_by) values (o.id,'status','A text set to go out later was not sent: '||why,'CRM'); end if;
    commit;
  end loop;
end $$;
revoke all on function public.crm_send_later(jsonb) from public, anon;
grant execute on function public.crm_send_later(jsonb) to authenticated;
revoke all on procedure public.crm_send_later_tick() from public, anon, authenticated;
do $$ begin if exists(select 1 from pg_extension where extname='pg_cron') then perform cron.schedule('crm-send-later','* * * * *','call public.crm_send_later_tick()'); end if; end $$;

-- 8. Quote form page (?quote=1), off until an admin turns it on. A new lead goes the same way as every other one (crm_intake_lead).
-- a customer's own link for friends (&by=<code>). The code is not the job's link and opens nothing.
create or replace function public.crm_ref_code(p_id uuid) returns text language sql immutable set search_path to 'public' as $$ select substr(md5('friend:'||p_id::text),1,14) $$;
revoke all on function public.crm_ref_code(uuid) from public, anon, authenticated;
create or replace function public.crm_quote_form(action text, p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare s jsonb := coalesce((select value from crm_settings where key='quote_form'),'{}'::jsonb); c jsonb := coalesce((select value from crm_settings where key='company'),'{}'::jsonb);
  is_on boolean; ph text := right(regexp_replace(coalesce(p->>'phone',''),'\D','','g'),10); nm text := left(btrim(regexp_replace(coalesce(p->>'name',''),'\s+',' ','g')),80); em text := left(lower(btrim(coalesce(p->>'email',''))),120);
  src text := left(btrim(coalesce(p->>'source','')),60); rf text := left(btrim(coalesce(p->>'ref','')),80); f text := left(btrim(coalesce(p->>'from','')),160); t text := left(btrim(coalesce(p->>'to','')),160); d date; x jsonb; r crm_opportunities; dup uuid; fr crm_opportunities;
begin
  is_on := coalesce((s->>'on')::boolean,false);
  if is_on and p->>'by' ~ '^[0-9a-f]{14}$' then select * into fr from crm_opportunities where crm_ref_code(id)=p->>'by' and status in ('booked','completed','closed') limit 1; end if;
  if action='get' then return jsonb_build_object('on',is_on,'friend',nullif(split_part(btrim(coalesce(fr.customer_name,'')),' ',1),''),'name',c->>'name','phone',c->>'phone','terms',s->>'terms','privacy',s->>'privacy'); end if;
  if action<>'send' then raise exception 'Unknown action'; end if;
  if not is_on then raise exception 'This form is closed right now. Please call us.'; end if;
  if coalesce(p->>'website','')<>'' then return jsonb_build_object('ok',true); end if;  -- a field people do not see: only robots fill it in
  if length(nm)<2 then raise exception 'Please type your name.'; end if;
  if length(ph)<>10 or ph ~ '^[01]' then raise exception 'Please type a phone number with 10 digits.'; end if;
  if em<>'' and em !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'Please check the email address.'; end if;
  if coalesce(p->>'date','')<>'' then begin d := (p->>'date')::date; exception when others then raise exception 'Please check the move date.'; end;
    if d<(now() at time zone 'America/Los_Angeles')::date or d>current_date+730 then raise exception 'Please pick a move date that is still ahead.'; end if; end if;
  if (select count(*) from crm_opportunities where created_at>now()-interval '1 hour' and extra->'intake'->>'form'='quote')>=40 then raise exception 'We could not take the form right now. Please call us.'; end if;
  select id into dup from crm_opportunities where right(crm_digits(phone),10)=ph and status in ('lead','opportunity') and created_at>now()-interval '3 days' order by created_at desc limit 1;
  if dup is not null and (select count(*) from crm_activities where opp_id=dup and created_by='Lead intake' and created_at>now()-interval '1 day')>=4 then return jsonb_build_object('ok',true); end if;
  -- only a source the office has on its own list; anything else in the link is not trusted
  src := coalesce((select o.source from crm_opportunities o where lower(o.source)=lower(src) and coalesce(o.extra->'intake'->>'form','')<>'quote' limit 1),'Your Website');
  if fr.id is not null and right(crm_digits(fr.phone),10)<>ph then src := 'Customer referral'; rf := left(coalesce(fr.customer_name,'')||' (#'||fr.quote_number||')',80); else fr := null; end if;
  x := crm_intake_lead(jsonb_strip_nulls(jsonb_build_object('source',src,'name',nm,'phone','('||left(ph,3)||') '||substr(ph,4,3)||'-'||right(ph,4),'email',nullif(em,''),'move_date',d::text,'move_size',nullif(left(btrim(coalesce(p->>'size','')),60),''),
    'origin_zip',substring(f from '(\d{5})(?!\d)'),'dest_zip',substring(t from '(\d{5})(?!\d)'),
    'notes',nullif(concat_ws(E'\n','Filled in our quote form.','From: '||nullif(f,''),'To: '||nullif(t,''),'Sent by: '||nullif(rf,''),case when d is null then 'Move date not known yet.' end,nullif(left(btrim(coalesce(p->>'notes','')),1000),'')),''),
    'raw',jsonb_strip_nulls(jsonb_build_object('form','quote','consent_at',now(),'ref',nullif(rf,''),'friend',fr.id)))));
  if coalesce((x->>'duplicate')::boolean,false) then return jsonb_build_object('ok',true); end if;   -- never the link of a job that was there before
  update crm_opportunities set origin_address=case when f ~ '^\d+\s+\D' then f end, origin_city=case when f<>'' and f !~ '^\d' then f end, dest_address=case when t ~ '^\d+\s+\D' then t end, dest_city=case when t<>'' and t !~ '^\d' then t end,
    extra=case when rf='' then extra else coalesce(extra,'{}'::jsonb)||jsonb_build_object('referral',rf) end where id=(x->>'id')::uuid returning * into r;
  if fr.id is not null then insert into crm_activities(opp_id,kind,body,created_by) values (fr.id,'status','Sent us a new customer: '||nm||' (#'||r.quote_number||')','Quote form'); end if;
  return jsonb_build_object('ok',true,'quote',r.quote_number,'list',r.portal_token);
end $$;
revoke all on function public.crm_quote_form(text,jsonb) from public;
grant execute on function public.crm_quote_form(text,jsonb) to anon, authenticated;

create or replace function public.crm_quote_form_office(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare me crm_users := crm_office_me(); s jsonb := coalesce((select value from crm_settings where key='quote_form'),'{}'::jsonb); k text;
begin
  if p->>'action'='save' then
    if me.role<>'admin' then raise exception 'Only an admin can change this'; end if;
    foreach k in array array['terms','privacy'] loop if coalesce(p->>k,'')<>'' and p->>k !~* '^https://[^\s<>"'']+$' then raise exception 'A link must start with https://'; end if; end loop;
    s := s||jsonb_build_object('on',coalesce((p->>'on')::boolean,(s->>'on')::boolean,false),'terms',coalesce(p->>'terms',s->>'terms',''),'privacy',coalesce(p->>'privacy',s->>'privacy',''),'by',me.name,'at',now());
    insert into crm_settings(key,value) values('quote_form',s) on conflict(key) do update set value=excluded.value;
  end if;
  if p->>'action'='friend' then
    return jsonb_build_object('on',coalesce((s->>'on')::boolean,false),'code',crm_ref_code((p->>'id')::uuid),
      'came',coalesce((select jsonb_agg(jsonb_build_object('id',id,'q',quote_number,'name',customer_name,'st',status,'at',created_at) order by created_at desc) from crm_opportunities where extra->'intake'->>'friend'=p->>'id'),'[]'::jsonb));
  end if;
  return jsonb_build_object('on',coalesce((s->>'on')::boolean,false),'terms',s->>'terms','privacy',s->>'privacy','admin',me.role='admin',
    'rows',coalesce((select jsonb_agg(y) from (select source src, nullif(extra->>'referral','') ref, count(*) n, count(*) filter(where status in ('booked','completed','closed')) won, max(created_at) last from crm_opportunities where extra->'intake'->>'form'='quote' and created_at>now()-interval '365 days' group by 1,2 order by 3 desc limit 60) y),'[]'::jsonb));
end $$;
revoke all on function public.crm_quote_form_office(jsonb) from public, anon;
grant execute on function public.crm_quote_form_office(jsonb) to authenticated;

-- 9. Which texts get answers: reads only
create or replace function public.crm_text_results(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me crm_users := crm_office_me(); dd int := least(greatest(coalesce((p->>'days')::int,365),7),730); res jsonb;
begin
  with j as (select distinct right(crm_digits(phone),10) ph from crm_opportunities where length(right(crm_digits(phone),10))=10),
  ev as materialized (select e.id,e.started_at at,e.direction d,right(crm_digits(e.client_phone),10) ph,e.message_text t from comm_events e where e.channel='sms' and e.started_at>now()-make_interval(days=>dd) and coalesce(e.message_text,'')<>''),
  own as (select distinct ph from ev where d='Outbound' and t ~* '^\s*you have a missed call from'),  -- phones of the office: they get the missed call notices
  o as (select ev.*, btrim(regexp_replace(lower(regexp_replace(t,'^\s*(hi|hello|hey|good (morning|afternoon|evening))[ ,]+[^ ,.!?]*[ ,.!?]*','','i')),'[^a-z]+',' ','g')) m from ev join j using(ph) where d='Outbound' and not exists(select 1 from own where own.ph=ev.ph)),
  tp as (select x->>'name' n, (select btrim(regexp_replace(lower(f),'[^a-z]+',' ','g')) from regexp_split_to_table(x->>'body','@[A-Za-z]+|\n') f order by length(f) desc limit 1) frag from crm_settings s, jsonb_array_elements(case when jsonb_typeof(s.value)='array' then s.value else '[]'::jsonb end) x where s.key='templates' and x->>'kind'='text'),
  g as (select o.*, (select n from tp where length(frag)>=12 and position(frag in o.m)>0 order by length(frag) desc limit 1) tpl, array_to_string((string_to_array(m,' '))[1:7],' ') k from o where m<>''),
  r as (select g.id, bool_or(i.t ~* '^\W*(stop|stop all|unsubscribe|opt ?out)\W*$') stop, min(i.at-g.at) w from g join ev i on i.ph=g.ph and i.d='Inbound' and i.at>g.at and i.at<g.at+interval '48 hours' group by g.id),
  z as (select tpl, count(*) sent, count(r.id) filter(where not r.stop) rep, count(*) filter(where r.stop) stop, round((percentile_cont(.5) within group(order by extract(epoch from r.w))/60)::numeric) mins, max(g.at) last, left((array_agg(g.t order by g.at desc))[1],220) sample
    from g left join r using(id) group by tpl, case when tpl is null then k end having count(*)>=5)
  select jsonb_build_object('days',dd,'all',(select jsonb_build_object('sent',count(*),'rep',count(r.id) filter(where not r.stop)) from g left join r using(id)),'rows',coalesce((select jsonb_agg(q) from (select * from z order by sent desc limit 60) q),'[]'::jsonb)) into res;
  return res;
end $$;
revoke all on function public.crm_text_results(jsonb) from public, anon;
grant execute on function public.crm_text_results(jsonb) to authenticated;

/* 9. The words of the calls with one customer, for "The customer mentioned ... not on this list" on the Inventory page (typelist.js). Read only, office people. */
create or replace function public.crm_job_calls(p_opp uuid) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me crm_users := crm_office_me(); ph text; since timestamptz;
begin
  select right(regexp_replace(coalesce(o.phone,''),'\D','','g'),10), o.created_at - interval '3 days' into ph, since from crm_opportunities o where o.id=p_opp;
  if ph is null or length(ph)<10 then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('at',q.call_at,'rep',q.rep_name,'secs',q.duration_sec,'text',q.transcript) order by q.call_at desc),'[]'::jsonb)
    from (select call_at, rep_name, duration_sec, left(transcript,20000) transcript from call_transcripts where client_phone=ph and call_at>=since and length(coalesce(transcript,''))>80 order by call_at desc limit 8) q);
end $$;
revoke all on function public.crm_job_calls(uuid) from public, anon;
grant execute on function public.crm_job_calls(uuid) to authenticated;

/* 10. How many new people are reached by the first call, week by week and by number called from (phonelines.js). A drop on one number while the callers stay the same
   often means phones show it as spam. Read only, office people. */
create or replace function public.crm_line_reach() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me crm_users := crm_office_me();
begin
  return (with a as (select distinct on (client_phone) right(regexp_replace(coalesce(company_phone,''),'\D','','g'),10) line, nullif(btrim(company_line_name),'') nm, coalesce(nullif(btrim(rep_name),''),'Nobody named') rep, started_at at, coalesce(duration_sec,0)>=60 ok
      from comm_events where channel='call' and direction='Outbound' and length(coalesce(client_phone,''))>=10 order by client_phone, started_at),
    b as (select * from a where at>now()-interval '53 weeks' and length(line)=10)
    select jsonb_build_object('today',(now() at time zone 'America/Los_Angeles')::date,
      'names',coalesce((select jsonb_object_agg(line,nm) from (select distinct on (line) line,nm from b where nm is not null order by line, at desc) q),'{}'::jsonb),
      'weeks',coalesce((select jsonb_agg(q) from (select line, date_trunc('week',at at time zone 'America/Los_Angeles')::date w, count(*) n, count(*) filter(where ok) ok from b group by 1,2 order by 1,2) q),'[]'::jsonb),
      'reps',coalesce((select jsonb_agg(q) from (select line, rep, count(*) filter(where at>now()-interval '56 days') n, count(*) filter(where ok and at>now()-interval '56 days') ok,
          count(*) filter(where at<=now()-interval '56 days' and at>now()-interval '238 days') n0, count(*) filter(where ok and at<=now()-interval '56 days' and at>now()-interval '238 days') ok0 from b group by 1,2) q),'[]'::jsonb)));
end $$;
revoke all on function public.crm_line_reach() from public, anon;
grant execute on function public.crm_line_reach() to authenticated;

/* 11. Search in everything that was said and written: call texts, text messages, emails on jobs and notes (talksearch.js). All words must be there. Read only, office people. */
create or replace function public.crm_talk_search(p jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me crm_users := crm_office_me(); w text[]; pat text[]; f text; since timestamptz := now()-make_interval(days=>least(greatest(coalesce((p->>'days')::int,365),1),3650)); kk text := coalesce(p->>'kind','');
begin
  select array_agg(x) into w from (select lower(btrim(x)) x from jsonb_array_elements_text(case when jsonb_typeof(p->'words')='array' then p->'words' else '[]'::jsonb end) x where length(btrim(x)) between 2 and 80 limit 6) q;
  if w is null then return jsonb_build_object('rows','[]'::jsonb,'n','{}'::jsonb); end if;
  select array_agg('%'||replace(replace(replace(x,'\','\\'),'%','\%'),'_','\_')||'%') into pat from unnest(w) x;
  f := w[1];
  return (with c as materialized (select 'call' k, id::text id, call_at at, right(regexp_replace(coalesce(client_phone,''),'\D','','g'),10) ph, null::uuid opp, direction dir, rep_name who, duration_sec secs, null::text subj, transcript t, count(*) over() n
        from call_transcripts where kk in ('','call') and call_at>=since and transcript ilike all(pat) order by call_at desc limit 60),
    s as materialized (select 'text' k, id::text id, started_at at, right(regexp_replace(coalesce(client_phone,''),'\D','','g'),10) ph, null::uuid opp, direction dir, rep_name who, null::int secs, null::text subj, message_text t, count(*) over() n
        from comm_events where kk in ('','text') and channel='sms' and started_at>=since and message_text ilike all(pat) order by started_at desc limit 60),
    m as materialized (select 'email' k, m.id::text id, m.at, ''::text ph, l.opp_id opp, 'Inbound'::text dir, coalesce(nullif(m.from_name,''),m.from_addr) who, null::int secs, m.subject subj, m.body t, count(*) over() n
        from info_mail m join (select distinct on (mail_id) mail_id, opp_id from info_mail_link order by mail_id, created_at desc) l on l.mail_id=m.id where kk in ('','email') and m.at>=since and concat_ws(' ',m.subject,m.body) ilike all(pat) order by m.at desc limit 60),
    a as materialized (select kind k, id::text id, created_at at, ''::text ph, opp_id opp, null::text dir, created_by who, null::int secs, null::text subj, body t, count(*) over(partition by kind) n
        from crm_activities where kk in ('',kind) and kind in ('note','email') and not coalesce(deleted,false) and created_at>=since and body ilike all(pat) order by created_at desc limit 60),
    u as (select * from (select * from c union all select * from s union all select * from m union all select * from a) y order by at desc limit 80),
    z as materialized (select id,quote_number,customer_name,status,created_at, right(regexp_replace(coalesce(phone,''),'\D','','g'),10) p10 from crm_opportunities
        where id in (select opp from u) or right(regexp_replace(coalesce(phone,''),'\D','','g'),10) in (select ph from u where length(ph)=10)),
    j as (select u.*, greatest(position(f in lower(coalesce(u.t,'')))-140,1) st, o.id oid, o.quote_number q, o.customer_name nm, o.status ost from u left join lateral (select id,quote_number,customer_name,status from z x
        where case when u.opp is not null then x.id=u.opp else length(u.ph)=10 and x.p10=u.ph end order by (x.created_at<=u.at+interval '1 day') desc, x.created_at desc limit 1) o on true)
    select jsonb_build_object('n',jsonb_build_object('call',coalesce((select max(n) from c),0),'text',coalesce((select max(n) from s),0),'email',coalesce((select max(n) from m),0)+coalesce((select max(n) from a where a.k='email'),0),'note',coalesce((select max(n) from a where a.k='note'),0)),
      'rows',coalesce((select jsonb_agg(jsonb_build_object('k',k,'id',id,'at',at,'dir',dir,'who',who,'secs',secs,'subj',subj,'ph',ph,'t',case when st>1 then '…' else '' end||substr(t,st,420)||case when length(t)>st+420 then '…' else '' end,'opp',oid,'q',q,'name',nm,'st',ost) order by at desc) from j),'[]'::jsonb)));
end $$;
revoke all on function public.crm_talk_search(jsonb) from public, anon;
grant execute on function public.crm_talk_search(jsonb) to authenticated;

/* 12. People who called, were missed, and have not been called back and not reached us since (noanswer.js). Voicemails nobody touched are already on that page, so here a voicemail counts only
   when a text went out but no call. Numbers the phone company marks as spam are left out. Read only. */
create or replace function public.crm_missed_open() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me crm_users := crm_me();
begin
  return (with e as (select right(regexp_replace(coalesce(client_phone,''),'\D','','g'),10) ph, started_at at, channel ch, direction dir, result res, company_line_name ln, client_name_rc nm from comm_events where started_at>now()-interval '14 days'),
    g as (select ph, max(at) filter (where ch='call' and dir='Inbound' and res in ('Missed','Voicemail')) li, max(at) filter (where ch='call' and (dir='Outbound' or res='Accepted')) lo, max(at) filter (where ch='sms' and dir='Inbound') ti,
        max(at) filter (where ch='sms' and dir='Outbound') t_out, count(*) filter (where ch='call' and dir='Inbound' and res in ('Missed','Voicemail')) n, bool_or(coalesce(nm,'') ilike '%spam%') spam from e where length(ph)=10 group by ph),
    r as (select g.*, x.res, x.ln from g cross join lateral (select res, ln from e where e.ph=g.ph and e.at=g.li and e.ch='call' limit 1) x where li is not null and (lo is null or lo<li) and (ti is null or ti<li) and not spam and (x.res='Missed' or t_out>li)),
    j as (select r.*, o.id oid, o.quote_number q, o.customer_name cn, o.status st, o.sales_rep rep from r left join lateral (select id,quote_number,customer_name,status,sales_rep from crm_opportunities o where right(regexp_replace(coalesce(o.phone,''),'\D','','g'),10)=r.ph order by o.created_at desc limit 1) o on true)
    select jsonb_build_object('rows',coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('phone',ph,'at',li,'n',n,'vm',case when res='Voicemail' then true end,'texted',case when t_out>li then true end,'line',nullif(btrim(ln),''),'opp_id',oid,'quote',q,'name',cn,'status',st,'rep',rep)) order by li desc),'[]'::jsonb)) from j where coalesce(st,'')<>'bad_lead');
end $$;
revoke all on function public.crm_missed_open() from public, anon;
grant execute on function public.crm_missed_open() to authenticated;

-- 14. Ask us, on the customer's estimate page (askus.js): a question, a change or "I chose another mover" becomes a task for the salesperson and a line in the bell. Nothing is sent to anybody.
create or replace function public.crm_portal_ask(token uuid, p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare o crm_opportunities; k text := p->>'kind'; msg text := left(trim(coalesce(p->>'text','')),1000); lbl text; ttl text; t crm_activities; n int; d date := (now() at time zone 'America/Los_Angeles')::date;
begin
  select * into o from crm_opportunities where portal_token=token for update;
  if not found or o.status not in ('lead','opportunity','booked') then raise exception 'Please call us and we will help.'; end if;
  lbl := case k when 'question' then 'A question' when 'date' then 'The date changed' when 'items' then 'The list of items changed' when 'price' then 'The price' when 'no' then 'Not moving with us' end;
  if lbl is null then raise exception 'Please choose what it is about.'; end if;
  if k='no' and o.status='booked' then raise exception 'Please call us to cancel a booked move.'; end if;
  if length(msg)<2 and k<>'no' then raise exception 'Please write a few words.'; end if;
  select count(*) into n from crm_activities where opp_id=o.id and kind='status' and created_by='Customer' and created_at>now()-interval '1 day' and body like 'Customer wrote on the estimate page%';
  if n>=6 then raise exception 'We have your messages. Please call us if it is urgent.'; end if;
  insert into crm_activities(opp_id,kind,body,created_by) values(o.id,'status','Customer wrote on the estimate page ('||lbl||')'||case when msg<>'' then ': '||msg else '' end,'Customer');
  ttl := case when k='no' then 'Customer says: not moving with us' else 'Answer the customer: '||lower(lbl) end;
  select * into t from crm_activities where opp_id=o.id and kind='task' and not done and not coalesce(deleted,false) and created_by='Customer' and task_type='call' and due_ts is null order by created_at desc limit 1;
  if t.id is null then
    insert into crm_activities(opp_id,kind,body,title,due_at,task_type,assigned_to,notes,created_by) values(o.id,'task',ttl,ttl,d,'call',nullif(o.sales_rep,''),nullif(msg,''),'Customer');
  else update crm_activities set body=ttl,title=ttl,due_at=least(due_at,d),notes=left(concat_ws(E'\n',nullif(notes,''),nullif(msg,'')),3000) where id=t.id; end if;
  update crm_opportunities set follow_up_at=(select min(due_at) from crm_activities where opp_id=o.id and kind='task' and not done and not coalesce(deleted,false)) where id=o.id;
  perform crm_notify('cust_ask',coalesce(o.customer_name,'Customer')||' #'||o.quote_number||': '||lower(lbl),nullif(left(msg,200),''),o.id,null,null);
  return jsonb_build_object('ok',true);
end $$;
revoke all on function public.crm_portal_ask(uuid,jsonb) from public;
grant execute on function public.crm_portal_ask(uuid,jsonb) to anon, authenticated;

-- 15. Email results (emailresults.js): emails sent from Smart Moving grouped by their subject, how many were opened, answered within three days, or came back. Read only, office people.
create or replace function public.crm_email_results(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me crm_users := crm_office_me(); dd int := least(greatest(coalesce((p->>'days')::int,365),7),730); res jsonb;
begin
  with a as materialized (select a.quote_number::text qn, a.at, a.direction d, a.subject, nullif(a.raw->>'openedAtUtc','') is not null op, nullif(a.raw->>'bouncedAt','') is not null bn, nullif(a.raw->>'markedAsSpamAt','') is not null sp from cust_sm_activity a where a.kind='email' and a.at>now()-make_interval(days=>dd)),
  e as (select a.*, btrim(regexp_replace(regexp_replace(replace(lower(a.subject),lower(coalesce(nullif(split_part(o.customer_name,' ',1),''),'~')),' '),'\m(mon|tue|wed|thu|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)\M|[^a-z]',' ','g'),'\s+',' ','g')) s
      from a join crm_opportunities o on o.quote_number::text=a.qn where a.d='outbound' and coalesce(a.subject,'')<>'' and a.subject !~* '^\s*(re|fwd?)\s*:'),
  i as (select qn, array_agg(at) t from a where d='inbound' group by qn),
  z as (select count(*) sent, count(*) filter(where op) op, count(*) filter(where exists(select 1 from unnest(i.t) x where x>e.at and x<e.at+interval '3 days')) rep, count(*) filter(where bn) bn, count(*) filter(where sp) sp, max(e.at) last, left((array_agg(e.subject order by e.at desc))[1],160) sample from e left join i using(qn) group by s having count(*)>=10)
  select jsonb_build_object('days',dd,'upto',(select max(at) from e),'all',(select jsonb_build_object('sent',count(*),'op',count(*) filter(where op),'bn',count(*) filter(where bn)) from e),'rows',coalesce((select jsonb_agg(q) from (select * from z order by sent desc limit 60) q),'[]'::jsonb)) into res;
  return res;
end $$;
revoke all on function public.crm_email_results(jsonb) from public, anon;
grant execute on function public.crm_email_results(jsonb) to authenticated;

-- 16. Photos from the customer (custphotos.js): the estimate link can add pictures to the private file storage, only in the folder of that job and at most 60, and put them in the job's files. Nothing can be read, changed or removed with the link.
create or replace function public.crm_cust_upload_ok(p_name text) returns boolean language plpgsql stable security definer set search_path to 'public' as $$
declare n int;
begin
  if coalesce(p_name,'') !~ '^customer/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9]{13}-[a-z0-9]{6}\.jpg$' then return false; end if;
  if not exists(select 1 from crm_opportunities o where o.portal_token=split_part(p_name,'/',2)::uuid and o.status in ('lead','opportunity','booked')) then return false; end if;
  select count(*) into n from storage.objects where bucket_id='crm-files' and name like 'customer/'||split_part(p_name,'/',2)||'/%';
  return n<60;
end $$;
create or replace function public.crm_portal_photos(token uuid, paths text[]) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare o crm_opportunities; f jsonb; had int; add_n int; q boolean;
begin
  select * into o from crm_opportunities where portal_token=token for update;
  if not found or o.status not in ('lead','opportunity','booked') then raise exception 'Please call us and we will help.'; end if;
  f := case when jsonb_typeof(o.extra->'files')='array' then o.extra->'files' else '[]'::jsonb end;
  select count(*) into had from jsonb_array_elements(f) x where x->>'path' like 'customer/%';
  with g as (select distinct s.name from storage.objects s where s.bucket_id='crm-files' and s.name=any(paths[1:60]) and s.name like 'customer/'||token::text||'/%' and not exists(select 1 from jsonb_array_elements(f) x where x->>'path'=s.name)),
  h as (select name, row_number() over(order by name) k from g)
  select count(*), f || coalesce(jsonb_agg(jsonb_build_object('name','Customer photo '||(had+k)||'.jpg','path',name,'bucket','crm-files','category','Customer','by','Customer','at',now()) order by k),'[]'::jsonb) into add_n, f from h;
  if add_n=0 then return jsonb_build_object('added',0); end if;
  update crm_opportunities set extra=jsonb_set(coalesce(extra,'{}'::jsonb),'{files}',f) where id=o.id;
  select not exists(select 1 from crm_activities where opp_id=o.id and kind='status' and created_by='Customer' and created_at>now()-interval '30 minutes' and body like 'Customer added%photo%') into q;
  insert into crm_activities(opp_id,kind,body,created_by) values(o.id,'status','Customer added '||add_n||case when add_n=1 then ' photo' else ' photos' end||' on the estimate page (Files & Photos)','Customer');
  if q then perform crm_notify('cust_ask',coalesce(o.customer_name,'Customer')||' #'||o.quote_number||': added photos',add_n||case when add_n=1 then ' photo' else ' photos' end||' in Files & Photos',o.id,null,null); end if;
  return jsonb_build_object('added',add_n);
end $$;
revoke all on function public.crm_cust_upload_ok(text), public.crm_portal_photos(uuid,text[]) from public;
grant execute on function public.crm_cust_upload_ok(text), public.crm_portal_photos(uuid,text[]) to anon, authenticated;
do $$ begin
  if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='crm customer photo add') then
    create policy "crm customer photo add" on storage.objects for insert to anon with check (bucket_id='crm-files' and public.crm_cust_upload_ok(name));
  end if;
end $$;
