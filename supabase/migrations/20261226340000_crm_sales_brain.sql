-- Sales features taken from other CRMs (Dec 26, 2026): who to call next (lead scoring), call coach, busy and slow days, win back, territory.
-- Everything here reads the company's own history. Nothing texts, emails, charges or changes a job.

create or replace function public.crm_ph10(t text) returns text language sql immutable set search_path to 'public' as $$ select nullif(right(crm_digits(t),10),'') $$;

/* ---------- 1. lead scoring ---------- */
create table if not exists public.crm_score_w(l int, f text, v text, n int, win numeric, lo numeric, at timestamptz default now(), primary key(l,f,v));
alter table public.crm_score_w enable row level security;

/* what is known about a lead at one moment: f = fact, v = value. Same function for learning and for scoring, so the two can never drift apart */
create or replace function public.crm_score_facts(p_src text, p_mt text, p_sd date, p_cut date, p_sent boolean, p_tin boolean, p_tout boolean, p_sms boolean, p_rep boolean)
returns table(f text, v text) language sql immutable as $$
  values ('src',coalesce(nullif(p_src,''),'?')),('mt',coalesce(nullif(p_mt,''),'Local')),
   ('left',case when p_sd is null then 'none' when p_sd-p_cut<3 then 'a' when p_sd-p_cut<8 then 'b' when p_sd-p_cut<15 then 'c' when p_sd-p_cut<31 then 'd' when p_sd-p_cut<61 then 'e' else 'f' end),
   ('sent',coalesce(p_sent,false)::text),('talk',case when p_tin then 'in' when p_tout then 'out' else 'no' end),('sms',coalesce(p_sms,false)::text),('rep',coalesce(p_rep,false)::text) $$;

/* learns every night from leads made since the call log begins (Oct 20, 2025). For each age (same day, 1, 3, 7, 14 days) it looks only at leads that were
   still open at that age and at what was known then, and stores how much each fact moves the chance to book. Small groups are pulled to the average. */
create or replace function public.crm_score_fit() returns jsonb language plpgsql security definer set search_path to 'public' as $f$
#variable_conflict use_column
declare n int;
begin
  create temp table t_fit on commit drop as
  with o as materialized (select o.id,o.created_at c,o.service_date sd,o.source src,o.move_type mt,crm_ph10(o.phone) ph,o.status in('booked','completed','closed') w,o.booked_at bk,q.lost_at la,q.first_sent fs
     from crm_opportunities o left join ins_q q on q.q=o.quote_number
     where o.created_at>='2025-10-20' and o.created_at<now()-interval '30 days' and o.status in('booked','completed','closed','lost','cancelled') and coalesce(q.lost_reason,'')<>'Test Lead'),
  cm as materialized (select o.id, min(e.started_at) filter (where e.channel='call' and e.direction='Inbound' and e.duration_sec>=60) tin, min(e.started_at) filter (where e.channel='call' and e.direction='Outbound' and e.duration_sec>=90) tout,
       min(e.started_at) filter (where e.channel='sms' and e.direction='Inbound') sin
     from o join comm_events e on right(crm_digits(e.client_phone),10)=o.ph and e.started_at>=o.c-interval '1 day' where length(o.ph)=10 group by 1),
  rp as materialized (select o.id from o where length(o.ph)=10 and exists(select 1 from crm_opportunities x where right(crm_digits(x.phone),10)=o.ph and x.id<>o.id and x.status in('closed','completed') and x.created_at<o.c))
  select g.l, x.f, x.v, o.w from o left join cm on cm.id=o.id left join rp on rp.id=o.id cross join (values(0),(1),(3),(7),(14)) g(l)
   cross join lateral (select case when g.l=0 then o.c+interval '2 hours' else o.c+make_interval(days=>g.l) end cut) k
   cross join lateral crm_score_facts(o.src,o.mt,o.sd,k.cut::date,o.fs<=k.cut,cm.tin<=k.cut,cm.tout<=k.cut,cm.sin<=k.cut,rp.id is not null) x
   where (o.la is null or o.la>k.cut) and (o.sd is null or o.sd>=k.cut::date) and (g.l=0 or not o.w or o.bk::date>k.cut::date);
  select count(*) into n from t_fit where l=1 and f='src';
  if n<500 then raise exception 'Not enough history to learn from'; end if;
  delete from crm_score_w where true;
  insert into crm_score_w(l,f,v,n,win,lo) select b.l,'base','',b.c,b.win,ln(b.win/(1-b.win)) from (select l,count(*) c,(sum(w::int)+0.5)/(count(*)+1.0) win from t_fit where f='src' group by l) b;
  insert into crm_score_w(l,f,v,n,win,lo) select t.l,t.f,t.v,count(*),avg(t.w::int),ln((sum(t.w::int)+15*b.win)/(count(*)-sum(t.w::int)+15*(1-b.win)))-b.lo from t_fit t join crm_score_w b on b.l=t.l and b.f='base' group by t.l,t.f,t.v,b.win,b.lo;
  /* when customers pick up: outgoing calls of the last 180 days by hour, share that turned into a talk of a minute or more */
  insert into crm_score_w(l,f,v,n,win,lo) select extract(hour from started_at at time zone 'America/Los_Angeles')::int,'hour','',count(*),avg((duration_sec>=60)::int),0 from comm_events
     where channel='call' and direction='Outbound' and started_at>now()-interval '180 days' and length(crm_ph10(client_phone))=10 group by 1 having count(*)>=100;
  return jsonb_build_object('leads',n);
end $f$;

create table if not exists public.crm_next_skip(opp_id uuid primary key, until date not null, by_name text, at timestamptz default now());
alter table public.crm_next_skip enable row level security;

/* every open lead and quote with a future (or no) move date, scored. p_opp = just that one */
create or replace function public.crm_score_open(p_opp uuid default null) returns table(id uuid, p numeric, l int, why jsonb, last_out timestamptz, last_in timestamptz, talked timestamptz, calls int, sent timestamptz, repeat_n int)
language sql stable security definer set search_path to 'public' as $f$
  with o as materialized (select o.*, crm_ph10(o.phone) ph, (now() at time zone 'America/Los_Angeles')::date td,
      case when o.created_at>now()-interval '1 day' then 0 when o.created_at>now()-interval '3 days' then 1 when o.created_at>now()-interval '7 days' then 3 when o.created_at>now()-interval '14 days' then 7 else 14 end lm
     from crm_opportunities o where case when p_opp is not null then o.id=p_opp and o.status in('lead','opportunity') else o.status in('lead','opportunity') and coalesce((o.extra->>'test')::text,'') not in('true','1')
       and (o.service_date>=(now() at time zone 'America/Los_Angeles')::date or (o.service_date is null and o.created_at>now()-interval '45 days')) end),
  c as (select o.id, max(e.started_at) filter (where e.direction='Outbound' and not (e.channel='sms' and crm_is_auto_msg(e.message_text))) lo, max(e.started_at) filter (where e.direction='Inbound') li,
        max(e.started_at) filter (where e.channel='call' and e.duration_sec>=60) tk, count(*) filter (where e.channel='call' and e.direction='Outbound')::int n,
        bool_or(e.channel='call' and e.direction='Inbound' and e.duration_sec>=60) tin, bool_or(e.channel='call' and e.direction='Outbound' and e.duration_sec>=90) tout, bool_or(e.channel='sms' and e.direction='Inbound') sin
      from o join comm_events e on right(crm_digits(e.client_phone),10)=o.ph and e.started_at>=o.created_at-interval '1 day' where length(o.ph)=10 group by 1),
  r as (select o.id, count(*)::int n from o join crm_opportunities x on right(crm_digits(x.phone),10)=o.ph and x.id<>o.id and x.status in('closed','completed') and x.created_at<o.created_at where length(o.ph)=10 group by 1),
  z as (select o.id, o.lm, coalesce(o.sent_at,q.first_sent) snt, w.f, w.v, w.lo, w.win, w.n from o left join c on c.id=o.id left join r on r.id=o.id left join ins_q q on q.q=o.quote_number
      cross join lateral crm_score_facts(o.source,o.move_type,o.service_date,o.td,coalesce(o.sent_at,q.first_sent) is not null,c.tin,c.tout,c.sin,r.n>0) x
      left join crm_score_w w on w.l=o.lm and w.f=x.f and w.v=x.v)
  select o.id, round((1/(1+exp(-(b.lo+0.55*coalesce(s.t,0)))))::numeric,4), o.lm, s.why, c.lo, c.li, c.tk, coalesce(c.n,0), s.snt, coalesce(r.n,0)
   from o join crm_score_w b on b.l=o.lm and b.f='base' left join c on c.id=o.id left join r on r.id=o.id
   left join lateral (select sum(z.lo) t, max(z.snt) snt, jsonb_agg(jsonb_build_object('f',z.f,'v',z.v,'lo',round(z.lo,2),'win',round(z.win,3),'n',z.n) order by abs(z.lo) desc) filter (where abs(z.lo)>=0.25 and z.n>=15) why from z where z.id=o.id) s on true $f$;

create or replace function public.crm_next(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
#variable_conflict use_column
declare me crm_users := crm_me(); a text := coalesce(p->>'action','list'); td date := (now() at time zone 'America/Los_Angeles')::date; pid uuid := nullif(p->>'id','')::uuid;
begin
  if a='skip' then
    insert into crm_next_skip(opp_id,until,by_name) select o.id, td+least(greatest(coalesce((p->>'days')::int,1),0),60), me.name from crm_opportunities o where o.id=pid
      on conflict(opp_id) do update set until=excluded.until, by_name=excluded.by_name, at=now();
    if not found then raise exception 'Lead not found'; end if;
    return jsonb_build_object('ok',true);
  end if;
  if a='one' then
    return (select to_jsonb(s) from crm_score_open(pid) s);
  end if;
  return jsonb_build_object('today',td,'now',now(),
    'learned',(select jsonb_build_object('at',max(at),'n',max(n) filter (where l=0 and f='base')) from crm_score_w),
    'hours',(select jsonb_agg(jsonb_build_object('h',l,'n',n,'win',round(win,3)) order by l) from crm_score_w where f='hour'),
    'avg',(select jsonb_object_agg(mt,a) from (select coalesce(move_type,'Local') mt, round(percentile_cont(0.5) within group (order by coalesce(actual_total,est_total)))::numeric a from crm_opportunities where status in('closed','completed') and service_date>td-365 and coalesce(actual_total,est_total)>0 group by 1) q),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'q',o.quote_number,'name',o.customer_name,'phone',o.phone,'email',o.email,'st',o.status,'ls',o.lead_status,'src',o.source,'rep',o.sales_rep,'sd',o.service_date,'created',o.created_at,
        'mt',o.move_type,'size',o.move_size,'from',coalesce(nullif(o.origin_city,''),o.origin_zip),'to',coalesce(nullif(o.dest_city,''),o.dest_zip),'est',o.est_total,'viewed',o.viewed_at,
        'p',s.p,'why',s.why,'out',s.last_out,'in',s.last_in,'talked',s.talked,'calls',s.calls,'sent',s.sent,'rpt',s.repeat_n,'skip',k.until,
        'fu',(select jsonb_build_object('d',a.due_at,'t',a.title) from crm_activities a where a.opp_id=o.id and a.kind='task' and not a.done and not coalesce(a.deleted,false) and a.due_at is not null order by a.due_at limit 1)))
      from crm_score_open() s join crm_opportunities o on o.id=s.id left join crm_next_skip k on k.opp_id=o.id and k.until>td),'[]'::jsonb));
end $f$;

/* ---------- 2. call coach: what is said on sales calls ---------- */
create table if not exists public.crm_call_marks(call_id text primary key, at timestamptz, rep text, dir text, opp_id uuid, sales boolean, chars int, secs int, marks jsonb, made_at timestamptz default now());
alter table public.crm_call_marks enable row level security;
create index if not exists crm_call_marks_opp on public.crm_call_marks(opp_id);
create index if not exists crm_call_marks_at on public.crm_call_marks(at);

/* marks new transcripts: the lead the call belongs to, the salesperson (the login is shared, so the name said on the call decides when the phone system does not know), and which steps of the script were heard */
create or replace function public.crm_call_mark_run(p_all boolean default false) returns int language plpgsql security definer set search_path to 'public' as $f$
#variable_conflict use_column
declare n int;
begin
  insert into crm_call_marks(call_id,at,rep,dir,opp_id,sales,chars,secs,marks)
  select t.id, t.call_at,
    case when t.rep_name ~* 'eugene' then 'Eugene' when t.rep_name ~* 'em+an+uel' then 'Emmanuel' when nullif(trim(t.rep_name),'') is not null and t.rep_name !~* 'unknown|elite|not filled' then t.rep_name
      when left(x.t,900) ~ 'eugene|this is jean|eugen' then 'Eugene' when left(x.t,900) ~ 'em+an+uel|manuel' then 'Emmanuel' else 'Not known' end,
    t.direction, o.id, o.id is not null and x.n>=1500 and coalesce(t.quality,'ok')<>'bad-local', x.n, t.duration_sec,
    jsonb_build_object('source',x.t ~ 'how did you (hear|find)|hear about us|find us|found us|where did you (hear|find)','stairs',x.t ~ 'stair|elevator','items',x.t ~ '(couch|sofa|dresser|mattress|bed frame|night ?stand)',
      'price',x.t ~ '\$ ?\d|dollars|\d hundred|thousand','send',x.t ~ 'send (you|it|the|an|over).{0,40}(email|estimate|quote|text)','deposit',x.t ~ 'deposit',
      'ask',x.t ~ '(would you like|do you want|want me|shall|should|can|ready|let.?s) (us |me |you |to |we |i |go ahead and )*(book|reserve|secure|lock|schedule|get you on)|(book|reserve|secure|lock)( in)? (it|you|this|the (date|move|spot|day)|your)',
      'next',x.t ~ '(call|text|reach out to) you (back|tomorrow|later|on)|follow up',
      'o_price',x.t ~ 'too (much|expensive|high)|cheaper|out of my budget|over my budget|lower price|better price','o_shop',x.t ~ 'other (movers|compan|quote|estimate)|another (company|mover|quote)|shopping around','o_think',x.t ~ 'think about it|talk to my|ask my (husband|wife|partner)|let you know')
  from call_transcripts t cross join lateral (select lower(coalesce(t.transcript,'')) t, length(coalesce(t.transcript,'')) n) x
  left join lateral (select o.id from crm_opportunities o where length(crm_ph10(t.client_phone))=10 and right(crm_digits(o.phone),10)=crm_ph10(t.client_phone) and o.created_at<=t.call_at+interval '2 hours'
       and (o.booked_at is null or t.call_at::date<=o.booked_at::date) and o.created_at>t.call_at-interval '150 days' order by o.created_at desc limit 1) o on true
  where p_all or not exists(select 1 from crm_call_marks m where m.call_id=t.id and m.made_at>=t.synced_at)
  on conflict(call_id) do update set at=excluded.at,rep=excluded.rep,dir=excluded.dir,opp_id=excluded.opp_id,sales=excluded.sales,chars=excluded.chars,secs=excluded.secs,marks=excluded.marks,made_at=now();
  get diagnostics n = row_count; return n;
end $f$;

create or replace function public.crm_coach(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
#variable_conflict use_column
declare me crm_users := crm_me(); td date := (now() at time zone 'America/Los_Angeles')::date; d1 date; d2 date; rp text := nullif(p->>'rep',''); keys text[] := array['source','stairs','items','price','send','deposit','ask','next','o_price','o_shop','o_think'];
begin
  if me.role<>'admin' then raise exception 'Only an admin can open the call coach'; end if;
  if nullif(p->>'call','') is not null then
    return (select jsonb_build_object('id',t.id,'text',t.transcript,'summary',t.analysis->>'summary','score',t.score_total) from call_transcripts t where t.id=p->>'call');
  end if;
  d2 := coalesce(nullif(p->>'to','')::date,td); d1 := coalesce(nullif(p->>'from','')::date,td-30);
  return jsonb_build_object('today',td,'from',d1,'to',d2,'last',(select max(at) from crm_call_marks),
   /* one longest call per finished lead, all history: how often it booked with and without each step */
   'steps',(with b as (select distinct on (m.opp_id) m.marks, o.status in('booked','completed','closed') w from crm_call_marks m join crm_opportunities o on o.id=m.opp_id where m.sales and o.status in('booked','completed','closed','lost','cancelled') order by m.opp_id, m.chars desc)
      select jsonb_build_object('n',(select count(*) from b),'win',(select round(avg(w::int),3) from b),'k',(select jsonb_object_agg(k,jsonb_build_object('yes',y,'wy',wy,'no',n0,'wn',wn)) from (select k, count(*) filter (where (marks->>k)::boolean) y, round(avg(w::int) filter (where (marks->>k)::boolean),3) wy,
         count(*) filter (where not (marks->>k)::boolean) n0, round(avg(w::int) filter (where not (marks->>k)::boolean),3) wn from b, unnest(keys) k group by k) q))),
   'reps',(select jsonb_agg(x order by (x->>'n')::int desc) from (select jsonb_build_object('rep',m.rep,'n',count(*),'k',(select jsonb_object_agg(k,(select count(*) from crm_call_marks q where q.sales and q.rep=m.rep and (q.at at time zone 'America/Los_Angeles')::date between d1 and d2 and (q.marks->>k)::boolean)) from unnest(keys) k),
       'booked',count(distinct m.opp_id) filter (where o.status in('booked','completed','closed')),'leads',count(distinct m.opp_id)) x
      from crm_call_marks m left join crm_opportunities o on o.id=m.opp_id where m.sales and (m.at at time zone 'America/Los_Angeles')::date between d1 and d2 group by m.rep) z),
   'calls',(select coalesce(jsonb_agg(jsonb_build_object('id',c.call_id,'at',c.at,'rep',c.rep,'dir',c.dir,'secs',c.secs,'chars',c.chars,'k',c.marks,'opp',c.opp_id,'q',c.quote_number,'name',c.customer_name,'st',c.status,'sd',c.service_date,'est',c.est_total) order by c.at desc),'[]'::jsonb)
      from (select m.*, o.quote_number,o.customer_name,o.status,o.service_date,o.est_total from crm_call_marks m join crm_opportunities o on o.id=m.opp_id where m.sales and (m.at at time zone 'America/Los_Angeles')::date between d1 and d2 and (rp is null or m.rep=rp) order by m.at desc limit 200) c));
end $f$;

/* ---------- 3. busy and slow days ---------- */
create or replace function public.crm_demand(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
#variable_conflict use_column
declare me crm_users := crm_me(); td date := (now() at time zone 'America/Los_Angeles')::date; m0 date := date_trunc('month',coalesce(nullif(p->>'month','')::date,td))::date; a date; b date;
begin
  if nullif(p->>'day','') is not null then a := (p->>'day')::date; b := a; else a := m0; b := (m0+interval '1 month')::date-1; end if;
  return (with cls as (select d::date d, extract(dow from d)::int dw, case when extract(day from d)<=5 then 's' when d::date>(date_trunc('month',d)+interval '1 month')::date-6 then 'e' else 'm' end pt from generate_series(td-730,td-1,interval '1 day') d),
    asked as (select service_date d, count(*) n from crm_opportunities where service_date between td-730 and td-1 and status<>'bad_lead' group by 1),
    idx as (select c.dw,c.pt, avg(coalesce(n,0)) n from cls c left join asked k on k.d=c.d group by 1,2),
    mon as (select extract(month from c.d)::int m, avg(coalesce(n,0)) n from cls c left join asked k on k.d=c.d group by 1), al as (select avg(coalesce(n,0)) n from cls c left join asked k on k.d=c.d),
    dd as (select d::date d, extract(dow from d)::int dw, case when extract(day from d)<=5 then 's' when d::date>(date_trunc('month',d)+interval '1 month')::date-6 then 'e' else 'm' end pt from generate_series(a,b,interval '1 day') d)
   select jsonb_build_object('today',td,'month',m0,'rules',coalesce((select value from crm_settings where key='demand_rules'),'{}'::jsonb),'can_edit',me.role='admin',
    'days',jsonb_agg(jsonb_build_object('d',dd.d,'idx',round((i.n/nullif(al.n,0))::numeric,2),'mon',round((mo.n/nullif(al.n,0))::numeric,2),
      'jobs',(select count(*) from crm_opportunities o where o.service_date=dd.d and o.status in('booked','completed','closed')),'amt',(select coalesce(sum(coalesce(o.actual_total,o.est_total)),0)::numeric(12,0) from crm_opportunities o where o.service_date=dd.d and o.status in('booked','completed','closed')),
      'open',(select count(*) from crm_opportunities o where o.service_date=dd.d and o.status in('lead','opportunity')),'quoted',(select count(*) from crm_opportunities o where o.service_date=dd.d and o.status='opportunity' and o.est_total>0),
      'load',case when dd.d>=td then crm_day_load(dd.d) end) order by dd.d))
    from dd join idx i on i.dw=dd.dw and i.pt=dd.pt join mon mo on mo.m=extract(month from dd.d)::int cross join al);
end $f$;
create or replace function public.crm_demand_rules(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
#variable_conflict use_column
declare me crm_users := crm_me(); r jsonb := '{}'::jsonb; k text;
begin
  if me.role<>'admin' then raise exception 'Only an admin can change this'; end if;
  foreach k in array array['full','busy','quiet','empty'] loop if nullif(p->>k,'') is not null then r := r||jsonb_build_object(k,greatest(-30,least(50,(p->>k)::numeric))); end if; end loop;
  insert into crm_settings(key,value) values('demand_rules',r) on conflict(key) do update set value=excluded.value, updated_at=now();
  return r;
end $f$;

/* ---------- 4. win back ---------- */
create table if not exists public.crm_winback_log(id bigint generated always as identity primary key, opp_id uuid not null, phone text, result text not null, note text, by_name text, at timestamptz default now());
alter table public.crm_winback_log enable row level security;
create index if not exists crm_winback_log_phone on public.crm_winback_log(phone, at desc);
create or replace function public.crm_winback(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
#variable_conflict use_column
declare me crm_users := crm_me(); td date := (now() at time zone 'America/Los_Angeles')::date; r text := p->>'result';
begin
  if p->>'action'='log' then
    if coalesce(r,'') not in('called','no_answer','interested','no') then raise exception 'Pick a result'; end if;
    insert into crm_winback_log(opp_id,phone,result,note,by_name) select o.id,crm_ph10(o.phone),r,left(nullif(trim(p->>'note'),''),500),me.name from crm_opportunities o where o.id=(p->>'id')::uuid;
    if not found then raise exception 'Customer not found'; end if;
    return jsonb_build_object('ok',true);
  end if;
  return (with stp as materialized (select distinct crm_ph10(e.client_phone) ph from comm_events e where e.channel='sms' and e.direction='Inbound' and e.message_text ~* '^\s*(stop|unsubscribe|remove me|do not (call|text|contact))'),
    x as materialized (select x.id,crm_ph10(x.phone) ph,x.status,x.created_at from crm_opportunities x),
    c as (
     select case when o.status in('closed','completed') then case when o.service_date between td-400 and td-310 then 'year' else 'past' end when o.status='cancelled' then 'cancelled' else 'lost' end g, o.*, crm_ph10(o.phone) ph, coalesce(q.lost_reason,o.extra->>'lost_reason',q.cancel_reason) rs
      from crm_opportunities o left join ins_q q on q.q=o.quote_number
      /* phone sales rules: a past customer may be called for 18 months, someone who only asked for a price for 3 months */
      where length(crm_ph10(o.phone))=10 and ((o.status in('closed','completed') and o.service_date between td-540 and td-60)
        or (o.status='lost' and o.service_date>=td+2 and o.created_at>now()-interval '88 days' and coalesce(q.lost_reason,o.extra->>'lost_reason','') not in('Already moved','Test Lead','Sent to ProSmart Movers (too far)'))
        or (o.status='cancelled' and o.created_at>now()-interval '88 days' and o.service_date>=td-30))),
    u as (select distinct on (c.ph) c.* from c where not exists(select 1 from x where x.ph=c.ph and x.id<>c.id and (x.status in('booked','lead','opportunity') or x.created_at>c.created_at and x.status in('closed','completed')))
        and not exists(select 1 from stp where stp.ph=c.ph)
        and not exists(select 1 from crm_claims k where k.opp_id=c.id) and not exists(select 1 from mc_unhappy_contacts h where lower(h.email)=lower(c.email)) and not exists(select 1 from mc_claim_open_contacts h where lower(h.email)=lower(c.email))
        and not exists(select 1 from cust_reviews v where v.quote_number=c.quote_number and v.rating<=3) and not exists(select 1 from crm_winback_log w where w.phone=c.ph and w.result='no')
      order by c.ph, (c.g<>'lost') desc, c.service_date desc)
   select jsonb_build_object('today',td,'rows',coalesce(jsonb_agg(jsonb_build_object('g',u.g,'id',u.id,'q',u.quote_number,'name',u.customer_name,'phone',u.phone,'sd',u.service_date,'src',u.source,'size',u.move_size,'from',coalesce(nullif(u.origin_city,''),u.origin_zip),'to',coalesce(nullif(u.dest_city,''),u.dest_zip),
      'total',coalesce(u.actual_total,u.est_total),'rs',u.rs,'moves',(select count(*) from x where x.ph=u.ph and x.status in('closed','completed')),
      'stars',(select max(v.rating) from cust_reviews v where v.quote_number=u.quote_number),
      'log',(select jsonb_build_object('r',w.result,'n',w.note,'by',w.by_name,'at',w.at) from crm_winback_log w where w.phone=u.ph order by w.at desc limit 1)) order by u.service_date),'[]'::jsonb),
      'done',(select jsonb_object_agg(result,n) from (select result,count(*) n from crm_winback_log where at>now()-interval '30 days' group by 1) z)) from u);
end $f$;

/* ---------- 5. territory ---------- */
create or replace function public.crm_territory(p jsonb default '{}'::jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
#variable_conflict use_column
declare me crm_users := crm_office_me(); td date := (now() at time zone 'America/Los_Angeles')::date; d1 date := coalesce(nullif(p->>'from','')::date,td-365); d2 date := coalesce(nullif(p->>'to','')::date,td); src text := nullif(p->>'source',''); mt text := nullif(p->>'mt','');
begin
  return (with o as (select o.*, coalesce(substring(o.origin_zip from '^\d{5}'),substring(o.origin_address from '\m(9[0-6]\d{3})\M')) z, o.status in('booked','completed','closed') w from crm_opportunities o
      where (o.created_at at time zone 'America/Los_Angeles')::date between d1 and d2 and o.status<>'bad_lead' and (src is null or o.source=src) and (mt is null or coalesce(o.move_type,'Local')=mt)),
    g as (select z, count(*) n, count(*) filter (where est_total>0) quoted, count(*) filter (where w) won, coalesce(sum(coalesce(actual_total,est_total)) filter (where w),0)::numeric(12,0) amt, mode() within group (order by origin_city) city, count(*) filter (where status in('lead','opportunity')) open from o where z is not null group by z)
   select jsonb_build_object('from',d1,'to',d2,'total',(select count(*) from o),'nozip',(select count(*) from o where z is null),'won',(select count(*) from o where w),'rows',coalesce((select jsonb_agg(to_jsonb(g) order by amt desc) from g),'[]'::jsonb),
     'sources',(select jsonb_agg(s order by s) from (select distinct source s from crm_opportunities where created_at>now()-interval '2 years' and source is not null) q)));
end $f$;

/* ---------- access and jobs ---------- */
revoke all on function public.crm_ph10(text), public.crm_score_facts(text,text,date,date,boolean,boolean,boolean,boolean,boolean), public.crm_score_fit(), public.crm_score_open(uuid), public.crm_call_mark_run(boolean) from public, anon, authenticated;
revoke all on function public.crm_next(jsonb), public.crm_coach(jsonb), public.crm_demand(jsonb), public.crm_demand_rules(jsonb), public.crm_winback(jsonb), public.crm_territory(jsonb) from public, anon;
grant execute on function public.crm_next(jsonb), public.crm_coach(jsonb), public.crm_demand(jsonb), public.crm_demand_rules(jsonb), public.crm_winback(jsonb), public.crm_territory(jsonb) to authenticated;
select cron.schedule('crm-score-fit','25 10 * * *',$$set statement_timeout='10min'; select public.crm_score_fit()$$);
select cron.schedule('crm-call-marks','27 * * * *',$$set statement_timeout='5min'; select public.crm_call_mark_run()$$);
