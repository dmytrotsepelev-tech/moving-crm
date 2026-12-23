-- Customer Service thread (Dec 22, 2026, Daniel laid out the Movers Portal order himself):
-- arrive -> pictures -> contract signed -> start -> finish loading -> start driving -> start unloading -> finish unloading -> (payment) -> yard picture -> finish.
-- Steps in order: arrive and on_the_way only need clock_in; inventory checks are no longer required for load/unload finish;
-- clock_out needs unload_finish; a truck sheet that says "trash: yes" needs a picture of the trash.
do $$ declare d text; n int := 0; begin
  d := pg_get_functiondef('public.crm_crew(uuid,text,jsonb)'::regprocedure);
  if position($q$when 'arrive' then 'on_the_way'$q$ in d)>0 then d := replace(d, $q$when 'arrive' then 'on_the_way'$q$, $q$when 'arrive' then 'clock_in'$q$); n:=n+1; end if;
  if position($q$when 'on_the_way' then 'inventory_done'$q$ in d)>0 then d := replace(d, $q$when 'on_the_way' then 'inventory_done'$q$, $q$when 'on_the_way' then 'clock_in'$q$); n:=n+1; end if;
  if position($q$when 'clock_out' then 'load_start' end;$q$ in d)>0 then d := replace(d, $q$when 'clock_out' then 'load_start' end;$q$, $q$when 'clock_out' then 'unload_finish' end;$q$); n:=n+1; end if;
  if position($q$if k='load_finish' and jsonb_array_length$q$ in d)>0 then d := replace(d, $q$if k='load_finish' and jsonb_array_length$q$, $q$if false and k='load_finish' and jsonb_array_length$q$); n:=n+1; end if;
  if position($q$if k='unload_finish' and jsonb_array_length$q$ in d)>0 then d := replace(d, $q$if k='unload_finish' and jsonb_array_length$q$, $q$if false and k='unload_finish' and jsonb_array_length$q$); n:=n+1; end if;
  d := replace(d, $q$  if action='log' and p->>'kind'='load_start' and not exists$q$,
    $q$  if action='log' and k='truck_inv' and coalesce(d->>'trash','')='yes' and not exists (select 1 from crm_crew_log l where l.opp_id=r.id and l.kind='photo' and l.data->>'cat'='trash' and not l.voided) then
    raise exception 'There is trash in the truck: take a picture of it first.';
  end if;
  if action='log' and p->>'kind'='load_start' and not exists$q$); 
  if n<>5 or position('take a picture of it first' in d)=0 then raise exception 'crm_crew text changed (% of 5 found)', n; end if;
  execute d;
end $$;
