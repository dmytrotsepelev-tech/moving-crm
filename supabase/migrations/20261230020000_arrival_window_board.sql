/* Standard arrival window on every job, and the Dispatch board follows it (Daniel, 2026-12-29).
   Local job: the first window in Settings, Arrival Windows (8am-10am). Shared, dedicated or any other long-distance truck: the 8am - 8pm one.
   extra.arrival_auto holds the window the CRM picked: while it equals arrival_window the CRM keeps it right when the job type changes; a window picked by hand stays. */
create or replace function crm_private.std_window(p_move text, p_ld text) returns text language sql stable security definer set search_path to 'public' as $f$
  with w as (select trim(l) l, n from regexp_split_to_table(coalesce((select value#>>'{}' from crm_settings where key='windows'),
      E'8am-10am arrival\n8am - 8pm (shared and expedited trucks)\nArrival between 1:00-5:00 PM'), E'\r?\n') with ordinality t(l,n) where trim(l)<>'')
  select case when coalesce(p_ld,'')<>'' or coalesce(p_move,'') ~* 'inter|intra|long'
    then coalesce((select l from w where l ~* 'shared|dedicated|expedited' order by n limit 1),'8am - 8pm (shared and expedited trucks)')
    else coalesce((select l from w where l !~* 'shared|dedicated|expedited' order by n limit 1),'8am-10am arrival') end
$f$;

/* "8am-10am arrival" -> {8,10}. The same reading as jWin in dispatch.js */
create or replace function crm_private.win_hours(p text) returns numeric[] language plpgsql immutable as $f$
declare m text[]; h1 int; h2 int; a boolean; s0 numeric; e0 numeric := 0;
begin
  m := regexp_match(coalesce(p,''), '(\d{1,2})(?::(\d\d))?\s*(am|pm)?(?:\s*(?:-|–|to)\s*(\d{1,2})(?::(\d\d))?\s*(am|pm)?)?', 'i');
  if m is null then return array[8,10]; end if;
  h1 := m[1]::int % 12; h2 := m[4]::int % 12;
  a := case when m[3] is not null then m[3] ~* 'pm' when m[6] is not null then m[6] ~* 'pm' and h1 <= h2 else (h1 > 0 and h1 < 7) or m[1]::int = 12 end;
  s0 := h1 + case when a then 12 else 0 end + coalesce(m[2]::numeric,0)/60;
  if m[4] is not null then e0 := h2 + case when (case when m[6] is not null then m[6] ~* 'pm' else a or h2 <= h1 end) then 12 else 0 end + coalesce(m[5]::numeric,0)/60; end if;
  return array[s0, case when e0 > s0 then e0 else s0 + 2 end];
end $f$;

/* the hour a job stands at on the board: the start of its window; inside an all-day window (over 4 hours) it may stand later in the day */
create or replace function crm_private.win_snap(p_win text, p_st numeric) returns numeric language sql immutable as $f$
  select case when w[2]-w[1] > 4 and p_st > w[1] and p_st <= w[2] then p_st else w[1] end from (select crm_private.win_hours(p_win) w) x
$f$;

create or replace function crm_private.opp_window_trg() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare w text; auto text; std text; neww boolean;
begin
  if jsonb_typeof(coalesce(new.extra,'{}'::jsonb)) <> 'object' then return new; end if;
  w := nullif(trim(new.extra->>'arrival_window'),''); auto := new.extra->>'arrival_auto';
  if new.status in ('lead','opportunity','booked') then
    if w is null or w = auto then
      std := crm_private.std_window(new.move_type, case when jsonb_typeof(new.estimate)='object' then new.estimate->>'ld' end);
      if w is distinct from std or auto is distinct from std then new.extra := coalesce(new.extra,'{}'::jsonb) || jsonb_build_object('arrival_window',std,'arrival_auto',std); w := std; end if;
    elsif auto is not null then new.extra := new.extra - 'arrival_auto'; end if;
  end if;
  if new.status = 'booked' and new.service_date >= (now() at time zone 'America/Los_Angeles')::date and coalesce(new.extra->>'start_hr','') ~ '^\d+(\.\d+)?$' then
    neww := tg_op = 'INSERT' or w is distinct from nullif(trim(old.extra->>'arrival_window'),'');
    new.extra := new.extra || jsonb_build_object('start_hr', trim_scale(crm_private.win_snap(w, case when neww then null else (new.extra->>'start_hr')::numeric end))::text);
  end if;
  return new;
end $f$;

/* a new window moves the job on the board of its day */
create or replace function crm_private.opp_window_board_trg() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  if new.status = 'booked' and new.service_date >= (now() at time zone 'America/Los_Angeles')::date and new.extra->>'arrival_window' is distinct from old.extra->>'arrival_window' then
    update crm_dispatch_days d set jobs = (select jsonb_object_agg(k, case when v->>'opp' = new.id::text then v || jsonb_build_object('st', trim_scale((crm_private.win_hours(new.extra->>'arrival_window'))[1])) else v end) from jsonb_each(d.jobs) j(k,v))
     where d.day = new.service_date and jsonb_typeof(d.jobs) = 'object' and exists (select 1 from jsonb_each(d.jobs) j(k,v) where v->>'opp' = new.id::text);
  end if;
  return null;
end $f$;

/* whatever a screen saves, booked jobs from today on stand inside their own window */
create or replace function crm_private.board_window_trg() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare j record; o record; w text; s numeric;
begin
  if new.day < (now() at time zone 'America/Los_Angeles')::date or jsonb_typeof(new.jobs) is distinct from 'object' then return new; end if;
  for j in select key, value from jsonb_each(new.jobs) where jsonb_typeof(value)='object' and coalesce(value->>'opp', value->>'xopp','') <> '' loop
    select extra, estimate, move_type into o from crm_opportunities where id::text = coalesce(nullif(j.value->>'opp',''), j.value->>'xopp') and status = 'booked';
    if not found then continue; end if;
    w := o.extra->>'arrival_window';
    if coalesce(j.value->>'opp','') = '' then
      select nullif(x->>'window','') into w from jsonb_array_elements(case when jsonb_typeof(o.estimate->'jobs')='array' then o.estimate->'jobs' else '[]'::jsonb end) x where x->>'id' = j.value->>'xj' limit 1;
    end if;
    w := coalesce(nullif(trim(w),''), crm_private.std_window(o.move_type, o.estimate->>'ld'));
    s := trim_scale(crm_private.win_snap(w, case when jsonb_typeof(j.value->'st')='number' then (j.value->>'st')::numeric end));
    if j.value->'st' is distinct from to_jsonb(s) then new.jobs := jsonb_set(new.jobs, array[j.key,'st'], to_jsonb(s)); end if;
  end loop;
  return new;
end $f$;

create trigger crm_zz_window before insert or update of extra, estimate, move_type, status on public.crm_opportunities for each row execute function crm_private.opp_window_trg();
create trigger crm_zz_window_board after update of extra, estimate, move_type, status on public.crm_opportunities for each row execute function crm_private.opp_window_board_trg();
create trigger crm_zz_window before insert or update of jobs on public.crm_dispatch_days for each row execute function crm_private.board_window_trg();

/* jobs that are open now and have no window yet */
update public.crm_opportunities set extra = coalesce(extra,'{}'::jsonb)
 where status in ('lead','opportunity','booked') and nullif(trim(extra->>'arrival_window'),'') is null and (service_date is null or service_date >= (now() at time zone 'America/Los_Angeles')::date);
/* boards from today on */
update public.crm_dispatch_days set jobs = jobs where day >= (now() at time zone 'America/Los_Angeles')::date;
