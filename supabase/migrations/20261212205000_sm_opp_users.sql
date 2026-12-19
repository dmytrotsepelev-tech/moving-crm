-- My Leads "user" filter like Smart Moving: SM's User filter returns every opportunity the user is on
-- (salesperson or another role on it), not only rows whose salesperson display name is that user.
-- Example Dec 12: Daniel's Closed is 3,632 in SM, 19 of them show another salesperson.
-- The sync script (tools/sm-leads-sync.js) now asks SM for each office user's list and stores the names here.

alter table public.sm_opp_list add column if not exists users text[] not null default '{}';
create index if not exists sm_opp_list_users_gin on public.sm_opp_list using gin (users);

-- crm_ingest_leads kind 'users': rows = {user: name, ids: [sm ids], reset: true}: a reset call (sent alone, ids []) clears the user, then batches of 250 add ids.
-- (Applied first as "sm_opp_users" with a one-call replace, then "sm_opp_users_batches" swapped the remove step for
--  "if reset then remove the user from every row" so the ids can come in batches of 300; the final text is below.)
do $$
declare d text; old text := '  elsif crm_ingest_leads.kind = ''cust'' then';
begin
  d := pg_get_functiondef('public.crm_ingest_leads(text,text,jsonb,jsonb,text)'::regprocedure);
  if position('kind = ''users''' in d) = 0 then
    if position(old in d) = 0 then raise exception 'crm_ingest_leads changed; patch not applied'; end if;
    d := replace(d, old,
'  elsif crm_ingest_leads.kind = ''users'' then
    if coalesce((rows->>''reset'')::boolean, false) then
      update sm_opp_list set users = array_remove(users, trim(rows->>''user'')) where users @> array[trim(rows->>''user'')];
    end if;
    update sm_opp_list set users = array_append(users, trim(rows->>''user''))
      where sm_id in (select jsonb_array_elements_text(rows->''ids'')) and not (trim(rows->>''user'') = any(users));
    get diagnostics n = row_count;
' || old);
    execute d;
  end if;
end $$;

-- crm_leads 'list': a user's lists also hold the opportunities SM lists for that user.
do $$
declare d text; old text := 'or $1 in (''unassigned'',''new'',''hot'') or rep=$2)';
begin
  d := pg_get_functiondef('public.crm_leads(text,jsonb)'::regprocedure);
  if position('any(users)' in d) = 0 then
    if position(old in d) = 0 then raise exception 'crm_leads changed; patch not applied'; end if;
    d := replace(d, old, 'or $1 in (''unassigned'',''new'',''hot'') or rep=$2 or quote in (select quote_number from public.sm_opp_list where $2=any(users)))');
    execute d;
  end if;
end $$;
