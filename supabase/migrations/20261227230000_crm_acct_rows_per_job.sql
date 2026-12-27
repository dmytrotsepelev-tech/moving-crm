-- Accounting, Jobs: one row per job for quotes with several jobs, like SmartMoving. Reading only; nothing stored changes.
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
  array[$a$    f as (select * from b where (q is null$a$,
        $a$    -- a quote with several SmartMoving jobs is one row per job, like SmartMoving, until it is finalized in the CRM (then it has one final bill)
    mj as (select j.quote_number, j.row->>'jobNumber' m_no, to_date(nullif(j.row->>'jobDate',''),'YYYYMMDD') m_dt, nullif(j.row->>'invoiceAmount','')::numeric m_bill,
        replace(replace(regexp_replace(j.row->>'type','([a-z])([A-Z])','\1 \2','g'),' And ',' and '),'Storage In ','Storage in ') m_ty,
        count(*) over w m_n, row_number() over (w order by j.row->>'jobNumber') m_i
      from sm_acct_jobs j where not exists (select 1 from crm_opportunities o join crm_job_acct a on a.opp_id = o.id
        where o.quote_number = j.quote_number and nullif(a.final->>'final_total','') is not null) window w as (partition by j.quote_number)),
    f as (select * from (select b0.*, coalesce(m.m_n, 1) nj from b b0 left join mj m on m.quote_number = b0.quote_number and m.m_i = 1) b where (q is null$a$],
  array[$a$or (p->>'bal' = 'paid' and balance <= 0.005)))
    select jsonb_build_object($a$,
        $a$or (p->>'bal' = 'paid' and balance <= 0.005))),
    u as (select t.id, t.quote_number, coalesce(m.m_no, t.job_number) job_number, t.customer_name, t.stage, t.move_type, coalesce(m.m_ty, t.service_type) service_type,
        coalesce(m.m_dt, t.service_date) service_date, coalesce(m.m_bill, t.bill) bill, t.paid, t.balance, t.wages_ood, coalesce(m.m_i, 1) m_i
      from t left join mj m on m.quote_number = t.quote_number and m.m_n > 1)
    select jsonb_build_object($a$],
  array[$a$'counts', (select jsonb_build_object('pending', count(*) filter (where stage='pending'), 'finalized', count(*) filter (where stage='finalized'),$a$,
        $a$'counts', (select jsonb_build_object('pending', coalesce(sum(nj) filter (where stage='pending'),0), 'finalized', coalesce(sum(nj) filter (where stage='finalized'),0),$a$],
  array[$a$'paid', count(*) filter (where stage='paid'), 'close', count(*) filter (where stage in ('finalized','paid')),$a$,
        $a$'paid', coalesce(sum(nj) filter (where stage='paid'),0), 'close', coalesce(sum(nj) filter (where stage in ('finalized','paid')),0),$a$],
  array[$a$'closed', count(*) filter (where stage='closed'), 'all', count(*), 'ood'$a$,
        $a$'closed', coalesce(sum(nj) filter (where stage='closed'),0), 'all', coalesce(sum(nj),0), 'ood'$a$],
  array[$a$'total', (select count(*) from t),
      'sums', (select jsonb_build_object('bill'$a$,
        $a$'total', (select count(*) from u),
      'sums', (select jsonb_build_object('bill'$a$],
  array[$a$(select * from t
          order by
            case when p->>'dir' = 'asc' then case p->>'sort' when 'name' then lower(customer_name)$a$,
        $a$(select * from u
          order by
            case when p->>'dir' = 'asc' then case p->>'sort' when 'name' then lower(customer_name)$a$],
  array[$a$service_date desc nulls last, quote_number desc
          limit lim offset off) x), '[]'::jsonb))
    into res;
    return res;

  elsif action = 'job' then$a$,
        $a$service_date desc nulls last, quote_number desc, m_i
          limit lim offset off) x), '[]'::jsonb))
    into res;
    return res;

  elsif action = 'job' then$a$]]);
