-- One-time copy of Smart Moving report rows into sm_report_files/sm_report_rows,
-- sent from a Smart Moving browser tab. Guarded by a short-lived key kept in crm_private.
create table if not exists crm_private.sm_push_key(k text primary key, expires_at timestamptz not null);
revoke all on crm_private.sm_push_key from public, anon, authenticated;

create or replace function public.ins_sm_push(p_key text, p_op text, p_report text, p_period text default null,
  p_file bigint default null, p_columns jsonb default null, p_rows jsonb default null)
returns bigint language plpgsql security definer set search_path=public as $$
declare fid bigint; base int; n int;
begin
  if not exists (select 1 from crm_private.sm_push_key where k=p_key and expires_at>now()) then raise exception 'Not allowed'; end if;
  if p_report not in ('Login History','Materials Sold','Additional Services Sold','Itemized Profitability','Affiliates') then raise exception 'Unknown report'; end if;
  if p_op='begin' then
    insert into sm_report_files(report,period,source_url,columns) values (p_report,'pending:'||coalesce(p_period,'all'),'smartmoving-live:'||p_report||':'||gen_random_uuid(),p_columns) returning id into fid;
    return fid;
  elsif p_op='rows' then
    if not exists (select 1 from sm_report_files where id=p_file and report=p_report and period like 'pending:%') then raise exception 'Bad file'; end if;
    if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>2000 then raise exception 'Bad rows'; end if;
    select coalesce(max(row_n),0) into base from sm_report_rows where file_id=p_file;
    insert into sm_report_rows(file_id,report,row_n,data) select p_file,p_report,base+o::int,e from jsonb_array_elements(p_rows) with ordinality t(e,o);
    return jsonb_array_length(p_rows);
  elsif p_op='end' then
    select count(*) into n from sm_report_rows where file_id=p_file;
    update sm_report_files set period=substr(period,9), rows_n=n, imported_at=now() where id=p_file and report=p_report and period like 'pending:%';
    return n;
  end if;
  raise exception 'Bad op';
end $$;
revoke all on function public.ins_sm_push(text,text,text,text,bigint,jsonb,jsonb) from public;
grant execute on function public.ins_sm_push(text,text,text,text,bigint,jsonb,jsonb) to anon, authenticated;

create or replace function public.ins_export(p_slug text)
 returns table(file_period text, data jsonb) language sql stable as $function$
  with f as (
    select distinct on (coalesce(period,'')) id, period from public.sm_report_files
     where regexp_replace(lower(report),'[^a-z0-9]','','g') = regexp_replace(lower(p_slug),'[^a-z0-9]','','g')
       and coalesce(period,'') not like 'pending:%'
     order by coalesce(period,''), id desc)
  select f.period, r.data from f join public.sm_report_rows r on r.file_id=f.id
$function$;
