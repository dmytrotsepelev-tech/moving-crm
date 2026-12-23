-- Customer inventory link: the note the customer typed comes back when the link is opened again,
-- and a save that sends no note (an old open page) no longer erases it.
do $do$
declare f text; g text;
begin
  f := replace(pg_get_functiondef('public.crm_portal_inventory(text,text,jsonb)'::regprocedure), chr(13), '');
  g := replace(f, $a$'saved_at', ci->>'saved_at',$a$, $a$'saved_at', ci->>'saved_at', 'note', ci->>'note',$a$);
  if g = f then raise exception 'anchor 1 not found'; end if;
  f := replace(g, $a$left(coalesce(p->>'note',''), 1000)$a$, $a$left(coalesce(p->>'note', ci->>'note', ''), 1000)$a$);
  if g = f then raise exception 'anchor 2 not found'; end if;
  execute f;
end $do$;
