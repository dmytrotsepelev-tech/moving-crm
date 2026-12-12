-- Claims Management like SM: real claim records only (SM's 4 claims + claims made in the CRM), not the settled-ticket history rows;
-- SM's columns (Complaint Type, Agency, Assigned To, Acknowledge Date, item count, amounts as $0) and SM's received time for Days Open.
insert into public.sm_insight_rows(report,row_id,data) values
 ('claims','C14232-01','{"received":"2026-06-13T22:56:53.441+00:00"}'),
 ('claims','C14642-01','{"received":"2026-06-09T17:43:46.797+00:00"}'),
 ('claims','C12937-01','{"received":"2026-03-09T15:47:00+00:00"}'),
 ('claims','C13244-01','{"received":"2026-03-09T14:56:00+00:00"}')
on conflict (report,row_id) do update set data=excluded.data, synced_at=now();

do $do$
declare f text; o text; n text;
begin
  f := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
  if position('sm_insight_rows sr2 where sr2.report=''claims''' in f)>0 then raise notice 'already applied'; return; end if;
  o := substring(f from position('elsif rpt=''claims'' then' in f) for position('elsif rpt=''tasks'' then' in f)-position('elsif rpt=''claims'' then' in f));
  if o is null or length(o)<50 then raise exception 'claims block not found'; end if;
  n := $blk$elsif rpt='claims' then
    select jsonb_agg(jsonb_build_object('_cid',c.id,'Claim Number',c.claim_no,
      'Life Cycle',case when c.closed_at is not null then 'Closed' when c.acknowledged_at is not null then 'Acknowledged' else 'New' end,'Status',c.status,
      'Customer',c.customer_name,'Complaint Type',coalesce(c.complaint_type,c.claim_type),'Agency','Unregulated','Assigned To',c.assigned_to,
      'Claim Received Date',c.opened_at,'Acknowledge Date',c.acknowledged_at,'Closed Date',c.closed_at,
      'Days Open',coalesce(floor(extract(epoch from (coalesce(c.closed_at::timestamptz,now())-(select (sr2.data->>'received')::timestamptz from sm_insight_rows sr2 where sr2.report='claims' and sr2.row_id=c.claim_no)))/86400)::int,
                          coalesce(c.closed_at,today)-c.opened_at),
      'Items',coalesce(jsonb_array_length(case when jsonb_typeof(c.item_list)='array' then c.item_list end),0),'Weight (lbs)',0,
      'Claim Amount',coalesce(c.amount_requested,0),'Settlement Amount',coalesce(c.amount_paid,0),'Branch','San Diego') order by c.opened_at desc, c.claim_no) into res
    from crm_claims c
    where coalesce(c.opened_at,(c.created_at at time zone 'America/Los_Angeles')::date) between d1 and d2
      and (c.claim_no ~ '-0[0-9]+$' or c.ticket_id is null or c.created_by is not null);

  $blk$;
  execute replace(f, o, n);
end $do$;
