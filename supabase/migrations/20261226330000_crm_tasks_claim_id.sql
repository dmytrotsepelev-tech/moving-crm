-- Tasks list also returns the claim a task belongs to. Applied 2026-12-26.
do $d$ declare s text; a text := $a$'priority',a.priority,'lead_status',o.lead_status) j$a$; b text := $b$'priority',a.priority,'claim_id',a.claim_id,'lead_status',o.lead_status) j$b$;
begin
  select pg_get_functiondef(oid) into s from pg_proc where proname='crm_api' and pronamespace='public'::regnamespace;
  if position(b in s)>0 then return; end if;
  if (length(s)-length(replace(s,a,'')))/length(a) <> 1 then raise exception 'anchor not found once'; end if;
  execute replace(s,a,b);
end $d$;
