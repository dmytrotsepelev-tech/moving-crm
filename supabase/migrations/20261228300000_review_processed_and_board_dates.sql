create table if not exists public.crm_review_processed(review_id text primary key, at timestamptz not null default now(), by_name text);
alter table public.crm_review_processed enable row level security;
revoke all on public.crm_review_processed from anon, authenticated;
-- our own mark in the Review Inbox; nothing is sent to Google or Yelp. (crm_review_mark is another function: the review request mark)
create or replace function public.crm_review_processed_set(p jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare me crm_users := crm_cs_me(); n int; ids text[];
begin
  select array_agg(x) into ids from jsonb_array_elements_text(coalesce(p->'ids','[]')) x;
  if ids is null then return jsonb_build_object('n',0); end if;
  if coalesce((p->>'undo')::boolean,false) then delete from crm_review_processed where review_id=any(ids);
  else insert into crm_review_processed(review_id,by_name) select r.id, coalesce(me.name,me.email,'Office') from cust_reviews r where r.id=any(ids) on conflict do nothing; end if;
  get diagnostics n = row_count; return jsonb_build_object('n',n);
end $$;
revoke all on function public.crm_review_processed_set(jsonb) from public, anon;
grant execute on function public.crm_review_processed_set(jsonb) to authenticated, service_role;

-- Crew Scoreboard for any dates (board "-1" is the asked period), the processed mark on each review, and lead providers by branch
do $do$
declare d text := replace(pg_get_functiondef('public.crm_reputation'::regproc),chr(13),''); r record;
begin
  for r in select * from (values
    ('from (values (30),(90),(100000)) w(days)','from (values (30,today-30,''infinity''::date),(90,today-90,''infinity''::date),(100000,today-100000,''infinity''::date),(-1,d1-1,d2)) w(days,a,b)',1),
    ('mv.jd>today-w.days','mv.jd>w.a and mv.jd<=w.b',4),
    ('rv.d>today-w.days','rv.d>w.a and rv.d<=w.b',1),
    ('''quote'',quote_number,''match''','''processed'',exists(select 1 from crm_review_processed pr where pr.review_id=rv.id),''quote'',quote_number,''match''',1),
    ('between d1 and d2'||E'\n        group by pr.name, pr.cost','between d1 and d2'||E'\n          and (nullif(p->>''branch'','''') is null or coalesce((select l.branch from sm_opp_list l where l.quote_number::text=o.quote_number::text limit 1),''San Diego'')=p->>''branch'')\n        group by pr.name, pr.cost',1)) v(a,b,n) loop
    if (length(d)-length(replace(d,r.a,'')))/length(r.a) <> r.n then raise exception 'anchor % count %', r.a, (length(d)-length(replace(d,r.a,'')))/length(r.a); end if;
    d := replace(d,r.a,r.b);
  end loop;
  execute d;
end $do$;
