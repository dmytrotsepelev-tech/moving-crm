/* Similar moves (Dec 26, 2026): finished leads that look like this one (same type of move, close in size, for long moves the same part of the country) and what they paid. Read only. */
create or replace function public.crm_similar(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
#variable_conflict use_column
declare me crm_users := crm_me(); o crm_opportunities; pr numeric := nullif(p->>'price','')::numeric; vol numeric := nullif(p->>'vol','')::numeric; sz int; mt text; dz text;
begin
  select * into o from crm_opportunities where id = nullif(p->>'id','')::uuid;
  if not found then raise exception 'Lead not found'; end if;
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
   select jsonb_build_object('mt',mt,'vol',vol,'price',pr,'n',(select count(*) from n),'won',(select count(*) from n where w),'nb',(select count(*) from b),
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
declare me crm_users := crm_me(); cf jsonb; n jsonb := coalesce(p->'cfg','{}'::jsonb); a text := coalesce(p->>'action','get');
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
