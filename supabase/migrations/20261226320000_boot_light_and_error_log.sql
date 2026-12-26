-- 1. Opening a page sends all settings (about 700 KB: document texts, scripts, catalogs) every time. Now each answer carries a fingerprint (sv);
--    a page that already has the same settings sends it back and gets settings = null. Pages that send nothing get the full answer, as before.
do $do$ declare d text; a1 text := $a$'settings', coalesce((select jsonb_object_agg(key,value) from crm_settings where left(key,2) <> '__'),'{}'::jsonb),$a$;
  a2 text := E') into res;\n\n  elsif action = ''sales_dash'' then'; begin
  select replace(pg_get_functiondef('public.crm_api(text,jsonb)'::regprocedure),chr(13),'') into d;
  if position('sv.h' in d) = 0 then
    if (length(d)-length(replace(d,a1,'')))/length(a1) <> 1 or (length(d)-length(replace(d,a2,'')))/length(a2) <> 1 then raise exception 'crm_api changed, patch by hand'; end if;
    d := replace(d,a1,$n$'sv', sv.h, 'settings', case when p->>'sv' = sv.h then null else coalesce((select jsonb_object_agg(key,value) from crm_settings where left(key,2) <> '__'),'{}'::jsonb) end,$n$);
    d := replace(d,a2,$n$) into res from (select coalesce(md5(string_agg(key||md5(value::text),',' order by key)),'') h from crm_settings where left(key,2) <> '__') sv;

  elsif action = 'sales_dash' then$n$);
    execute d;
  end if; end $do$;

-- 2. Error log: every CRM page reports its own errors (errlog.js). One row per different error per day, with a counter.
--    Phone numbers, emails and long numbers are blanked before saving. Read it with: select * from crm_client_errors order by last_at desc;
create table if not exists public.crm_client_errors(
  id bigint generated always as identity primary key, day date not null, hash text not null, kind text not null, msg text not null, stack text, page text, screen text,
  who text, browser text, n int not null default 1, first_at timestamptz not null default now(), last_at timestamptz not null default now(), unique(day,hash));
alter table public.crm_client_errors enable row level security;
revoke all on public.crm_client_errors from anon, authenticated;
create or replace function public.crm_err(p jsonb) returns void language plpgsql security definer set search_path to 'public' as $f$
declare c jsonb := nullif(current_setting('request.jwt.claims',true),'')::jsonb; w text := 'customer page'; e jsonb; td date := (now() at time zone 'America/Los_Angeles')::date; k text; i int := 0;
  m text; s text;
begin
  if coalesce(c->>'role','')='authenticated' then select u.name into w from crm_users u where u.auth_id=(c->>'sub')::uuid and u.active limit 1; w := coalesce(w,'staff'); end if;
  if jsonb_typeof(p->'e') is distinct from 'array' then return; end if;
  for e in select * from jsonb_array_elements(p->'e') loop
    i := i+1; exit when i > 8;
    m := left(regexp_replace(regexp_replace(coalesce(e->>'m',''),'[^\s@]+@[^\s@]+','(email)','g'),'\+?\d[\d\s().-]{6,}\d','(number)','g'),400);
    s := left(regexp_replace(coalesce(e->>'s',''),'[^\s@]+@[^\s@/]+\.[a-z]{2,}','(email)','g'),1200);
    continue when m = '';
    k := md5(coalesce(e->>'k','')||m||left(s,200)||coalesce(p->>'pg',''));
    update crm_client_errors set n=n+1, last_at=now(), who=case when position(w in coalesce(who,''))>0 or length(coalesce(who,''))>120 then who else concat_ws(', ',who,w) end where day=td and hash=k;
    if not found and (select count(*) from crm_client_errors where day=td) < 300 then
      insert into crm_client_errors(day,hash,kind,msg,stack,page,screen,who,browser) values (td,k,left(coalesce(e->>'k','error'),20),m,s,left(p->>'pg',40),left(e->>'h',60),w,left(p->>'ua',160))
        on conflict (day,hash) do update set n=crm_client_errors.n+1, last_at=now();
    end if;
  end loop;
end $f$;
revoke all on function public.crm_err(jsonb) from public;
grant execute on function public.crm_err(jsonb) to anon, authenticated;

-- 3. Facebook sends an empty answer on days without ads; that is not an error.
do $do$ declare d text; a text := E'  if kind=''fb'' then\n'; begin
  select replace(pg_get_functiondef(oid),chr(13),'') into d from pg_proc where proname='crm_mkt_ingest' and pronamespace='public'::regnamespace;
  if position('no ads that day' in d) = 0 then
    if (length(d)-length(replace(d,a,'')))/length(a) <> 1 then raise exception 'crm_mkt_ingest changed, patch by hand'; end if;
    execute replace(d,a,a||E'    if nullif(payload->>''date_start'','''') is null then return jsonb_build_object(''ok'',true,''rows'',0); end if; -- no ads that day\n');
  end if; end $do$;
