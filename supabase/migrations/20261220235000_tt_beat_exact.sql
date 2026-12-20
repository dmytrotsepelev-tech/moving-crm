-- tt_api 'beat': with p.exact=true the sent values replace this source's slot values (used when the timer
-- pauses after 15 idle minutes and takes the idle minutes back off). Without it, values only go up (as before).
do $do$
declare d text := pg_get_functiondef('public.tt_api'::regproc);
  o text := 'secs=greatest(tt_slots.secs, excluded.secs), active_secs=greatest(tt_slots.active_secs, excluded.active_secs),
        kb_secs=greatest(tt_slots.kb_secs, excluded.kb_secs), mouse_secs=greatest(tt_slots.mouse_secs, excluded.mouse_secs),';
  n text := 'secs=case when coalesce((p->>''exact'')::boolean,false) then excluded.secs else greatest(tt_slots.secs, excluded.secs) end,
        active_secs=case when coalesce((p->>''exact'')::boolean,false) then excluded.active_secs else greatest(tt_slots.active_secs, excluded.active_secs) end,
        kb_secs=case when coalesce((p->>''exact'')::boolean,false) then excluded.kb_secs else greatest(tt_slots.kb_secs, excluded.kb_secs) end,
        mouse_secs=case when coalesce((p->>''exact'')::boolean,false) then excluded.mouse_secs else greatest(tt_slots.mouse_secs, excluded.mouse_secs) end,';
begin
  if position(o in d)=0 then raise exception 'beat block not found'; end if;
  execute replace(d, o, n);
end $do$;
