-- Edit Times on the job's Accounting tab, and the invoice PDF on invoice emails.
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
  array[$a$  elsif action = 'job_stage' then$a$, $a$  elsif action = 'job_times' then
    -- only the time fields; the stage, the charges and the bill stay as they are
    if exists (select 1 from crm_acct_base(v_id) b where b.stage = 'closed') then
      raise exception 'This job is closed. Reopen the job first to change its times.';
    end if;
    insert into crm_job_acct(opp_id) values (v_id) on conflict (opp_id) do nothing;
    update crm_job_acct set final = coalesce(final,'{}'::jsonb) || coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(coalesce(p->'times','{}'::jsonb)) e
        where e.key in ('include_travel','labor_hours','gross_labor_hours','start_at','end_at','travel_hours','deduction_list','deduct_hours','min_hours','billable_hours')),'{}'::jsonb),
      charges_at = now(), updated_at = now(), updated_by = me.name
    where opp_id = v_id;
    return crm_acct('job', jsonb_build_object('id', v_id, 'by', me.name));

  elsif action = 'job_stage' then$a$]]);

-- the PDF must be this job's own invoice file
select pg_temp.crm_patch('public.crm_payx(text,jsonb)'::regprocedure, array[
  array[$a$    if msg = '' then raise exception 'Type a message first'; end if;$a$,
        $a$    if msg = '' then raise exception 'Type a message first'; end if;
    if jsonb_typeof(p->'file') = 'object' and (v_via <> 'email' or coalesce(p->'file'->>'path','') !~ ('^'||o.quote_number||'/invoices/[0-9]+-invoice-[0-9]+\.pdf$')) then
      raise exception 'The invoice PDF does not belong to this job. Close this window and try again.';
    end if;$a$],
  array[$a$      j := crm_mail_call(jsonb_build_object('to',v_to,$a$,
        $a$      j := crm_mail_call(case when jsonb_typeof(p->'file') = 'object' then jsonb_build_object('attachments',jsonb_build_array(jsonb_build_object('name','Invoice '||o.quote_number||'.pdf','path',p->'file'->>'path'))) else '{}'::jsonb end || jsonb_build_object('to',v_to,$a$]]);
