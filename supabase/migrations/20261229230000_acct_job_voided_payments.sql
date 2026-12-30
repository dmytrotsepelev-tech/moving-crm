-- Accounting job page: voided payment entries (and crew money marked "not received") come back too, so the page can show them crossed out.
-- They are a separate list and are never counted. Crew money still waiting for the office is not in it.
do $do$
declare d text; a text := $a$and not coalesce(x.voided,false)), '[]'::jsonb),
      'activity',$a$;
begin
  select pg_get_functiondef('public.crm_acct(text,jsonb)'::regprocedure) into d;
  if position('''voided'', coalesce((select jsonb_agg' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'crm_acct changed: the place for voided payments was not found once'; end if;
  execute replace(d, a, $b$and not coalesce(x.voided,false)), '[]'::jsonb),
      'voided', coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'amount',x.amount,'method',x.method,'kind',x.kind,'paid_at',x.paid_at,'note',x.note,'created_at',x.created_at) order by x.paid_at)
          from crm_payments x where x.opp_id = v_id and x.voided and x.confirmed and x.adj_of is null), '[]'::jsonb),
      'activity',$b$);
end $do$;
