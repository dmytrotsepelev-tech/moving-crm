-- Read only: the signed copy of an estimate also returns the page and the wording saved with the signature,
-- so it keeps the layout it was signed in when the Document Library changes later. Same access check as before.
create or replace function public.crm_signed_estimate(p jsonb default '{}'::jsonb)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; ok boolean; res jsonb;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select exists(select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active) into ok;
  if not ok then raise exception 'Not allowed'; end if;
  select jsonb_build_object(
      'signed_at', o.signed_at, 'signed_name', o.signed_name, 'signed_total', o.signed_total, 'signature', o.signature,
      'via', o.signed_doc->>'via', 'ip', o.signed_doc->>'ip', 'sha256', o.signed_doc->>'sha256',
      'estimate', o.signed_doc->'estimate', 'answers', o.signed_doc->'answers',
      'valuation', o.signed_doc->>'valuation', 'services', o.signed_doc->>'services',
      'tpl', o.signed_doc->'tpl'->>'body', 'tpl_edited', coalesce((o.signed_doc->'tpl'->>'edited')::boolean, false),
      'doc_text', coalesce((select jsonb_object_agg(d->>'id', d->>'body') from jsonb_array_elements(case when jsonb_typeof(o.signed_doc->'docs')='array' then o.signed_doc->'docs' else '[]'::jsonb end) d where d->>'id' like '%estimate%'),'{}'::jsonb),
      'doc_ids', coalesce((select jsonb_agg(d->>'id') from jsonb_array_elements(case when jsonb_typeof(o.signed_doc->'docs')='array' then o.signed_doc->'docs' else '[]'::jsonb end) d),'[]'::jsonb))
    into res
    from crm_opportunities o
   where o.id = nullif(p->>'id','')::uuid and o.signed_at is not null;
  return res;
end $function$;
