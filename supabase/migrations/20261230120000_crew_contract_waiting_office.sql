-- Movers Portal: after the customer presses Finish the contract waits for the office (admin Finish).
-- The portal had no way to know, so the mover stayed on "Open the contract to sign" with no hint.
-- job_contract now also says when the customer pressed Finish (ready_at, ready_total) while it is not signed yet.
do $$
declare s text; a text := 'else (select jsonb_build_object(''id'',d.id,''title'',d.title) from d) end';
begin
  s := pg_get_functiondef('crm_private.job_contract(crm_opportunities)'::regprocedure);
  if position('ready_at' in s) > 0 then return; end if;
  if position(a in s) = 0 then raise exception 'job_contract: text not found'; end if;
  s := replace(s, a, 'else (select jsonb_build_object(''id'',d.id,''title'',d.title)
      || coalesce((select jsonb_build_object(''ready_at'',z.ready_at,''ready_total'',z.ready_snap->''total'') from crm_sign_drafts z where z.opp_id=r.id and z.doc_id=d.id and z.ready_at is not null),''{}''::jsonb) from d) end');
  execute s;
end $$;
