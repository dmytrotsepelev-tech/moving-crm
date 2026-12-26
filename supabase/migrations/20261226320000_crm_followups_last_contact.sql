-- Follow-ups list: last contact, the next task's id and the person it is assigned to. Applied 2026-12-26.
do $d$ declare s text; r text[]; pairs text[][] := array[
 [$a$select opp_id, min(due_at) due, string_agg(coalesce(task_type,'')$a$, $b$select opp_id, min(due_at) due, (array_agg(id order by due_at nulls last))[1] tid, (array_agg(assigned_to order by due_at nulls last))[1] who, string_agg(coalesce(task_type,'')$b$],
 [$a$'task_due', k.due, 'task', k.txt)$a$, $b$'task_due', k.due, 'task', k.txt, 'task_id', k.tid, 'task_who', k.who, 'last_contact', lc.last_comm)$b$],
 [$a$left join tasks k on k.opp_id=a.id;$a$, $b$left join tasks k on k.opp_id=a.id left join crm_private.mv_crm_leads2 lc on lc.id=a.id;$b$]];
begin
  select pg_get_functiondef(oid) into s from pg_proc where proname='crm_sales' and pronamespace='public'::regnamespace;
  if position('''last_contact'', lc.last_comm' in s)>0 then return; end if;
  foreach r slice 1 in array pairs loop
    if (length(s)-length(replace(s,r[1],'')))/length(r[1]) <> 1 then raise exception 'anchor: %', r[1]; end if;
    s := replace(s,r[1],r[2]);
  end loop;
  execute s;
end $d$;
