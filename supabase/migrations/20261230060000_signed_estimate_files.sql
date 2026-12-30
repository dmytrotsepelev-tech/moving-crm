-- Signed estimates kept as a PDF in the job's Files. list = signed, not saved yet; done = the file is stored, put it on the job. Reads signatures, never changes them.
create or replace function public.crm_signed_files(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare o crm_opportunities; v_ref text; v_path text;
begin
  if not exists (select 1 from crm_users u where u.active and u.role in ('admin','sales','dispatcher','dispatch','office') and lower(u.email)=lower(coalesce(auth.jwt()->>'email',''))) then
    return '[]'::jsonb;
  end if;
  if p->>'action' = 'list' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'q',s.quote_number,'path','jobs/'||s.quote_number||'/record/signed-estimate-'||s.ref||'.pdf')) from (
      select x.id, x.quote_number, floor(extract(epoch from x.signed_at))::bigint::text ref from crm_opportunities x
       where x.signed_at is not null and x.signature is not null and jsonb_typeof(x.signed_doc->'estimate'->'calc') = 'object'
         and not exists (select 1 from crm_job_backup b where b.opp_id=x.id and b.kind='estimate' and b.ref=floor(extract(epoch from x.signed_at))::bigint::text)
       order by x.signed_at desc limit 10) s),'[]'::jsonb);
  elsif p->>'action' = 'done' then
    select * into o from crm_opportunities where id=(p->>'id')::uuid and signed_at is not null;
    if o.id is null then raise exception 'Not signed'; end if;
    v_ref := floor(extract(epoch from o.signed_at))::bigint::text;
    v_path := 'jobs/'||o.quote_number||'/record/signed-estimate-'||v_ref||'.pdf';
    if p->>'path' is distinct from v_path or not exists (select 1 from storage.objects where bucket_id='crm-files' and name=v_path) then raise exception 'File not found'; end if;
    perform crm_job_backup_file(o.id,'estimate',v_ref,v_path,left(coalesce(nullif(p->>'name',''),'Signed estimate '||o.quote_number||'.pdf'),120),null);
    return jsonb_build_object('ok',true);
  end if;
  return '[]'::jsonb;
end $function$;
revoke all on function public.crm_signed_files(jsonb) from public, anon;
grant execute on function public.crm_signed_files(jsonb) to authenticated;
