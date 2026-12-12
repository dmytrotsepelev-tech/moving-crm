-- My Leads like Smart Moving, part 3 (checked side by side Dec 12):
--  * Booked rows show the job status (Booked / Scheduled / Confirmed / In Progress, SM's statusComputed) in the Opp Status
--    badge, and the Inventory Submitted, Accepted and Booked views filter by "Any Job Status".
--  * Default order is SM's: opportunity status in SM's order, then newest quote first. Sorting by Opp Status uses that order too.

alter table public.sm_opp_list add column if not exists job_st text;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.crm_ingest_leads(text,text,jsonb,jsonb,text)'::regprocedure);
  if position('job_st' in d) = 0 then
    if position('o_city,o_zip,d_city,d_zip,synced_at)' in d) = 0 or position('r#>>''{leadInfo,destinationZip}'', now()' in d) = 0
       or position('d_zip=excluded.d_zip,synced_at=now()' in d) = 0 then
      raise exception 'crm_ingest_leads changed; patch not applied';
    end if;
    d := replace(d, 'o_city,o_zip,d_city,d_zip,synced_at)', 'o_city,o_zip,d_city,d_zip,job_st,synced_at)');
    d := replace(d, 'r#>>''{leadInfo,destinationZip}'', now()', 'r#>>''{leadInfo,destinationZip}'', r->>''statusComputed'', now()');
    d := replace(d, 'd_zip=excluded.d_zip,synced_at=now()', 'd_zip=excluded.d_zip,job_st=excluded.job_st,synced_at=now()');
    execute d;
  end if;
end $$;

do $$
declare d text; ordst text := 'array_position(array[''NewLead'',''LeadInProgress'',''Opportunity'',''Booked'',''Completed'',''Closed'',''Cancelled'',''Lost'',''BadLead'']::text[], st)';
begin
  d := pg_get_functiondef('public.crm_leads(text,jsonb)'::regprocedure);
  if position('job_st' in d) = 0 then
    if position('when ''opp_status'' then ''st''' in d) = 0 or position('when ''age'' then ''created'' else ''service_date'' end;' in d) = 0
       or position('''st'',st,''lead_status''' in d) = 0 or position('into total, res using v, usr, ost, lst, src, br, ql, qd, q;' in d) = 0
       or position('and ($5 is null or coalesce(source,'''')=$5) and ($6 is null or coalesce(branch,'''')=$6)' in d) = 0 then
      raise exception 'crm_leads changed; patch not applied';
    end if;
    -- sort keys (only the list action has 'age'; customers keeps its own order)
    d := replace(d, 'when ''opp_status'' then ''st'' when ''lead_status'' then ''lead_status'' when ''name'' then ''lname''',
                    'when ''opp_status'' then ''' || replace(ordst, '''', '''''') || ''' when ''lead_status'' then ''lead_status'' when ''name'' then ''lname''');
    d := replace(d, 'when ''age'' then ''created'' else ''service_date'' end;',
                    'when ''age'' then ''created'' when ''service_date'' then ''service_date'' else ''' || replace(ordst, '''', '''''') || ''' end;');
    -- job status: shown on the row and used as a filter ($10)
    d := replace(d, '''st'',st,''lead_status''', '''st'',st,''job_st'',(select x.job_st from public.sm_opp_list x where x.quote_number=t.quote),''lead_status''');
    d := replace(d, 'and ($5 is null or coalesce(source,'''')=$5) and ($6 is null or coalesce(branch,'''')=$6)',
                    'and ($5 is null or coalesce(source,'''')=$5) and ($6 is null or coalesce(branch,'''')=$6)
        and ($10 is null or quote in (select x.quote_number from public.sm_opp_list x where x.job_st=$10))');
    d := replace(d, 'into total, res using v, usr, ost, lst, src, br, ql, qd, q;',
                    'into total, res using v, usr, ost, lst, src, br, ql, qd, q, nullif(p->>''job_status'','''');');
    execute d;
  end if;
end $$;
