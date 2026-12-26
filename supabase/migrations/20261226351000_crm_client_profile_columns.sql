-- Customer profile like Smart Moving: move size, estimate and invoice amounts per job; assignee, acknowledged and closed dates per claim.
do $m$
declare d text; n text;
begin
  select pg_get_functiondef('public.crm_client(text,jsonb)'::regprocedure) into d;
  if d like '%''siz'',o.move_size%' then return; end if;
  n := replace(d, '''svc'',o.service_type,''typ'',o.move_type,', '''svc'',o.service_type,''typ'',o.move_type,''siz'',o.move_size,''est'',o.est_total,''act'',o.actual_total,');
  if n = d then raise exception 'jobs anchor not found'; end if;
  d := n;
  n := replace(d, '''paid'',t.amount_paid,''at'',coalesce(t.opened_at,t.created_at::date))', '''paid'',t.amount_paid,''at'',coalesce(t.opened_at,t.created_at::date),''who'',t.assigned_to,''ack'',t.acknowledged_at,''closed'',t.closed_at)');
  if n = d then raise exception 'claims anchor not found'; end if;
  execute n;
end $m$;
