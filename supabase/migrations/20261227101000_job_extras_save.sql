-- Review requests and job extras (Dec 27, 2026)
-- 1. crm_sales extra_save refused fields the screens do save: "Omit Review Request", job expenses, file names and folders, storage estimate.
-- 2. crm_reviews: a job with "Omit Review Request" is not offered for a review text.
do $mig$
declare f text; a text; k text; n int := 0;
begin
  f := replace(pg_get_functiondef('public.crm_sales(text,jsonb)'::regprocedure), chr(13), '');
  a := $x$'survey','box_delivery','storage',$x$;
  if position(a in f)=0 then raise exception 'crm_sales extra_save changed, nothing applied'; end if;
  foreach k in array array['omit_review','job_expenses','file_meta','storage_estimate'] loop
    if position(quote_literal(k)||',' in substr(f, position($x$(p->>'key') not in ($x$ in f), 900))=0 then f := replace(f, a, quote_literal(k)||','||a); end if;
  end loop;
  execute f;
  f := replace(pg_get_functiondef('public.crm_reviews(jsonb)'::regprocedure), chr(13), '');
  a := $x$from crm_opportunities o where o.status in ('completed','closed') and o.service_date >= current_date - 45$x$;
  if position('omit_review' in f)=0 then
    if position(a in f)=0 then raise exception 'crm_reviews ask changed, nothing applied'; end if;
    execute replace(f, a, $x$from crm_opportunities o where coalesce(o.extra->>'omit_review','') <> 'true' and o.status in ('completed','closed') and o.service_date >= current_date - 45$x$);
  end if;
end $mig$;
