-- Accounting job page: the crew's clock steps and notes come with the job (reading), and one charge can be changed without finalizing the whole job again.
create or replace function pg_temp.crm_patch(fn regprocedure, pairs text[]) returns void language plpgsql as $p$
declare d text := replace(pg_get_functiondef(fn), chr(13), ''); i int; a text; b text;
begin
  for i in 1 .. array_length(pairs, 1) loop
    a := replace(pairs[i][1], chr(13), ''); b := replace(pairs[i][2], chr(13), '');
    if (length(d) - length(replace(d, a, ''))) <> length(a) then
      raise exception '% part % was not found exactly once', fn, i;
    end if;
    d := replace(d, a, b);
  end loop;
  execute d;
end $p$;

select pg_temp.crm_patch('public.crm_acct(text,jsonb)'::regprocedure, array[
  array[$a$      'crew', case when is_admin then coalesce((select jsonb_agg(to_jsonb(c)) from crm_acct_job_crew(v_id) c), '[]'::jsonb) end,$a$,
        $a$      'activity', coalesce((select jsonb_object_agg(z.kind, z.at) from (select g.kind, case when g.kind in ('load_finish','finish') then max(g.at) else min(g.at) end at
          from crm_crew_log g where g.opp_id = v_id and not coalesce(g.voided,false)
          and g.kind in ('on_the_way','arrive','start','load_start','load_finish','unload_start','finish') group by g.kind) z), '{}'::jsonb),
      'feedback', coalesce((select jsonb_agg(jsonb_build_object('at', g.at, 'by', g.name, 'text', g.data->>'text') order by g.at desc) from crm_crew_log g
          where g.opp_id = v_id and g.kind = 'note' and not coalesce(g.voided,false) and nullif(btrim(g.data->>'text'),'') is not null), '[]'::jsonb),
      'crew', case when is_admin then coalesce((select jsonb_agg(to_jsonb(c)) from crm_acct_job_crew(v_id) c), '[]'::jsonb) end,$a$],
  array[$a$  elsif action = 'job_times' then$a$,
        $a$  elsif action = 'job_charges' then
    -- one charge, a discount or the tips of a finalized job; everything else on the final bill stays
    if not exists (select 1 from crm_acct_base(v_id) b where b.stage in ('finalized','paid')) then
      raise exception 'Charges can be changed on a finalized job. Finalize the job first, or reopen it if it is closed.';
    end if;
    v_bill := nullif(p->>'final_total','')::numeric;
    if (p ? 'lines') and (v_bill is null or v_bill < 0 or jsonb_typeof(p->'lines') is distinct from 'array') then
      raise exception 'The final total is missing.';
    end if;
    if (p ? 'was') and exists (select 1 from crm_acct_base(v_id) b where abs(coalesce(b.bill,0) - (p->>'was')::numeric) > 0.01) then
      raise exception 'The bill changed on another screen. Open the job again and repeat the change.';
    end if;
    insert into crm_job_acct(opp_id) values (v_id) on conflict (opp_id) do nothing;
    update crm_job_acct set stage = 'finalized', finalized_at = coalesce(finalized_at, now()), finalized_by = coalesce(finalized_by, me.name),
      final = coalesce(final,'{}'::jsonb)
        || case when p ? 'lines' then jsonb_build_object('lines', p->'lines', 'final_total', v_bill) else '{}'::jsonb end
        || case when p ? 'tips' then jsonb_build_object('tips', nullif(p->>'tips','')::numeric) else '{}'::jsonb end,
      charges_at = now(), updated_at = now(), updated_by = me.name
    where opp_id = v_id;
    if p ? 'lines' then
      update crm_opportunities set actual_total = v_bill, updated_at = now() where id = v_id;
    end if;
    return crm_acct('job', jsonb_build_object('id', v_id, 'by', me.name));

  elsif action = 'job_times' then$a$]
]);
