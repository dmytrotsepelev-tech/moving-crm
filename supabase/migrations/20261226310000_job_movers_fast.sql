-- crm_job_movers (who worked on a job) read the whole payroll for every single job asked about, about 30 ms each.
-- Reviews asks for 100 jobs at once, so it took about 3 seconds. Same rows and columns as before, but one job is now looked up by index.
-- Undo: the previous definition is in the migration that created the view; the two indexes can be dropped.
create index if not exists pay_lines_jobno_idx on public.pay_lines (split_part(job_number,'-',1));
create index if not exists crm_opportunities_quote_text_idx on public.crm_opportunities ((quote_number::text));
create or replace view public.crm_job_movers as
 select split_part(l.job_number,'-',1) as job_no, m.id as mover_id, m.name as mover, m.role, min(l.work_date) as job_date,
        sum(case when l.kind='labor' then coalesce(l.hours,0::numeric)
                 else coalesce(nullif(pj.billed_hours,0::numeric), l.amount/nullif(m.hourly_rate,0::numeric), 8::numeric) end) as hours,
        'payroll'::text as src
   from pay_lines l join pay_movers m on m.id=l.mover_id left join pay_jobs pj on pj.job_number=l.job_number
  where l.kind = any(array['labor','flat']) and coalesce(l.amount,0::numeric)>0::numeric and l.job_number is not null and split_part(l.job_number,'-',1) ~ '^\d+$'
  group by split_part(l.job_number,'-',1), m.id, m.name, m.role
 union all
 select o.quote_number::text, null::uuid, trim(both from c.m), null::text, o.service_date,
        coalesce(nullif(o.est_hours,0::numeric),6::numeric), 'dispatch'::text
   from crm_opportunities o, lateral unnest(string_to_array(coalesce(o.crew_names,''),',')) c(m)
  where trim(both from c.m)<>'' and o.status = any(array['booked','completed','closed']) and o.service_date<=current_date
    and not exists (select 1 from pay_lines l join pay_movers m on m.id=l.mover_id
                     where split_part(l.job_number,'-',1)=o.quote_number::text and l.kind = any(array['labor','flat'])
                       and coalesce(l.amount,0::numeric)>0::numeric and l.job_number is not null);
