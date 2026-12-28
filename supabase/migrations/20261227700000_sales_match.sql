-- Sales pages compared with Smart Moving, the database part (Dec 27, 2026). Nothing is deleted and nobody is contacted.
-- 1. crm_fu_list: the Follow-ups list, one row per follow-up (the CRM's own and the open ones copied from Smart Moving)
-- 2. leads lists: signed, date to be decided and customer inventory from the CRM itself; last contact from our own calls and texts; a branch for every lead
-- 3. emails from a job keep bold, lists and links; the Cc is written in the activity; the estimate email can carry the typed message
-- 4. a job that is unbooked and booked again gets the new booking date
-- 5. items pinned in Smart Moving are pinned here too
-- 6. the inventory can be locked for the customer
-- Functions are patched by text: if one of them changed, this stops with the name of the place and nothing is applied.

create or replace function public.crm_fu_list(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; ok boolean; fin boolean := coalesce((p->>'done')::boolean,false); v_who text := nullif(p->>'rep',''); res jsonb;
begin
  if claims is null or coalesce(claims->>'role','') <> 'authenticated' then raise exception 'Please sign in'; end if;
  select exists(select 1 from crm_users u join auth.users au on lower(au.email)=lower(u.email)
    where au.id = (claims->>'sub')::uuid and au.email_confirmed_at is not null and u.active
      and (u.auth_id = au.id or coalesce(au.raw_app_meta_data->'providers','[]'::jsonb) ? 'google')) into ok;
  if not ok then raise exception 'This account is not on the CRM user list.'; end if;
  with f as (
    select a.opp_id, a.id::text fid, 'crm' src, coalesce(a.task_type,'call') ftype, coalesce(a.title,a.body) title, a.due_at due, a.due_ts, coalesce(a.assigned_to,a.created_by) who
      from crm_activities a where a.kind='task' and not coalesce(a.deleted,false) and coalesce(a.done,false) = fin
    union all
    select o.id, e->>'id', 'sm', lower(coalesce(e->>'type','Call')), e->>'title', left(e->>'due',10)::date,
        case when nullif(e->>'dt','') is not null and length(e->>'due') > 10 then (e->>'due')::timestamptz end, e->>'who'
      from sm_sales_extra x join crm_opportunities o on o.sm_opportunity_id::text = x.opportunity_id::text and o.status in ('lead','opportunity')
      cross join lateral jsonb_array_elements(case when jsonb_typeof(x.followups)='array' then x.followups else '[]'::jsonb end) e
     where e->>'due' ~ '^\d{4}-\d\d-\d\d' and not exists (select 1 from crm_sales_marks m where m.opp_id=o.id and m.act_id=e->>'id' and m.kind='fuhide')
       and (coalesce(e->>'done','0') not in ('','0','false') or exists (select 1 from crm_sales_marks m where m.opp_id=o.id and m.act_id=e->>'id' and m.kind='fudone')) = fin
  ), g as (
    select f.*, o.quote_number, o.customer_name, o.phone, o.status, o.lead_status, o.sales_rep, o.service_date, o.est_total
      from f join crm_opportunities o on o.id=f.opp_id
     where v_who is null or coalesce(nullif(f.who,''),'(Unassigned)') = v_who
     order by case when fin then f.due end desc, f.due nulls last limit case when fin then 300 else 2000 end)
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',g.opp_id,'fid',g.fid,'src',g.src,'ftype',g.ftype,'title',g.title,'due',g.due,'ts',g.due_ts,'who',g.who,
      'quote_number',g.quote_number,'customer_name',g.customer_name,'phone',g.phone,'status',g.status,'lead_status',g.lead_status,'sales_rep',g.sales_rep,'service_date',g.service_date,'est_total',g.est_total,
      'last_contact', v.last_comm))),'[]'::jsonb)
    into res from g left join crm_private.v_crm_leads v on v.id=g.opp_id;
  return res;
end $function$;
revoke all on function public.crm_fu_list(jsonb) from public, anon;
grant execute on function public.crm_fu_list(jsonb) to authenticated, service_role;

/* only a short list of plain tags comes through, everything else stays visible as text */
create or replace function public.crm_mail_html(t text) returns text language sql immutable set search_path to 'public' as $function$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(
      replace(replace(replace(replace(coalesce(t,''),'&','&amp;'),'<','&lt;'),'>','&gt;'),'&lt;/a&gt;','</a>'),
      '&lt;(/?)(b|i|u|ul|ol|li|br)&gt;', '<\1\2>', 'g'),
      '&lt;a href="(https?://[^"<>[:space:]]+)"&gt;', '<a href="\1" style="color:#15803d">', 'g'),
      E'\n', '<br>', 'g'),
      '(</?(ul|ol|li)>)(<br>)+', '\1', 'g')
$function$;
revoke all on function public.crm_mail_html(text) from public, anon;

create or replace view crm_private.v_crm_leads as
 select m.id, m.quote, m.ost,
        case when m.ost = 'lead' then
            case when ((coalesce(m.lead_status, '') !~* '^(|new lead|haven.?t spoken day 1)$') or crm_lead_contacted(m.id, m.quote, m.phone_d, m.crm_created)) then 'LeadInProgress'::text else 'NewLead'::text end
            else crm_ll_status(m.ost, m.st) end as st,
    m.lead_status, m.name, m.lname, m.email, m.lemail, m.phone, m.phone_d, m.typ, m.move_size, m.service_date, m.est_rev, m.est_profit, m.o_city, m.o_zip, m.d_city, m.d_zip, m.ut, m.ue, m.created, m.crm_created,
    case when m.ost not in ('lead','opportunity','booked') then m.last_comm else greatest(m.last_comm,
      (select max(c.started_at) from public.comm_events c where length(right(m.phone_d,10)) = 10 and right(public.crm_digits(c.client_phone),10) = right(m.phone_d,10)),
      (select max(a.created_at) from public.crm_activities a where a.opp_id = m.id and a.kind in ('call','text','email') and not coalesce(a.deleted,false) and a.auto_rule is null)) end as last_comm,
    m.source,
    coalesce(m.branch, (select nullif(o.extra->>'branch','') from public.crm_opportunities o where o.id=m.id), 'San Diego') as branch,
    m.opp_type, m.rep,
    (m.crm_created > (now() - '00:05:00'::interval)) as hot,
    case when m.ost not in ('lead','opportunity') then m.flags else
      (select coalesce(array_agg(distinct x) filter (where x is not null),'{}'::text[]) from public.crm_opportunities o, lateral unnest(array_remove(m.flags,'tbd') || array[
          case when o.signed_at is not null then 'acc' end,
          case when o.service_date is null and ('tbd' = any(m.flags) or o.extra->>'date_tbd' = 'true') then 'tbd' end,
          case when o.extra->'customer_inventory'->>'applied_at' is not null then 'inv' end]) x where o.id = m.id) end as flags,
    m.is_test, m.users
   from crm_private.mv_crm_leads2 m;

do $mig$
declare d text; o text;
begin
  d := replace(pg_get_functiondef('public.crm_api'::regproc),chr(13),'');
  if position('crm_mail_html' in d) = 0 then
    o := d; d := replace(d, $a$hb := replace(replace(replace(replace(p->>'body','&','&amp;'),'<','&lt;'),'>','&gt;'), E'\n', '<br>');$a$,
      $b$hb := case when nullif(p->>'html','') is not null and length(p->>'html') <= 40000 then public.crm_mail_html(p->>'html') else replace(replace(replace(replace(p->>'body','&','&amp;'),'<','&lt;'),'>','&gt;'), E'\n', '<br>') end;$b$);
    if d = o then raise exception 'crm_api mail_send: the text part changed'; end if;
    o := d; d := replace(d, $a$'To: '||v_email||E'\n\n'||(p->>'body')$a$, $b$'To: '||v_email||coalesce(E'\nCc: '||nullif(lower(trim(coalesce(p->>'cc',''))),''),'')||E'\n\n'||(p->>'body')$b$);
    if d = o then raise exception 'crm_api mail_send: the activity line changed'; end if;
    o := d; d := replace(d, $a$if r.status = 'booked' and r.booked_at is null then r.booked_at := today; end if;$a$,
      $b$if v_id is not null and old_status in ('booked','cancelled') and r.status in ('lead','opportunity') then r.booked_at := null; end if;
    if r.status = 'booked' and r.booked_at is null then r.booked_at := today; end if;$b$);
    if d = o then raise exception 'crm_api save_opp: the booking date line changed'; end if;
    o := d; d := replace(d, $a$res := public.crm_mail_estimate(r, me.name, coalesce(nullif(p->>'kind',''),'estimate'));$a$,
      $b$perform set_config('crm.est_msg', left(coalesce(p->>'message',''),4000), true);
    res := public.crm_mail_estimate(r, me.name, coalesce(nullif(p->>'kind',''),'estimate'));
    perform set_config('crm.est_msg', '', true);$b$);
    if d = o then raise exception 'crm_api mail_estimate changed'; end if;
    execute d;
  end if;

  d := replace(pg_get_functiondef('public.crm_mail_estimate'::regproc),chr(13),'');
  if position('crm.est_msg' in d) = 0 then
    o := d; d := replace(d, $a$  if btn is not null then btn := coalesce(ov->>'button_html',btn); end if;$a$,
      $b$  if btn is not null then btn := coalesce(ov->>'button_html',btn); end if;
  -- the message a person typed in the Send Estimate window
  if kind = 'estimate' and nullif(trim(coalesce(current_setting('crm.est_msg', true),'')),'') is not null then
    lead := public.crm_mail_html(replace(replace(trim(current_setting('crm.est_msg', true)),'<',' '),'>',' '));
    ov := coalesce(ov,'{}'::jsonb) || jsonb_build_object('text', trim(current_setting('crm.est_msg', true)));
  end if;$b$);
    if d = o then raise exception 'crm_mail_estimate: the button line changed'; end if;
    execute d;
  end if;

  d := replace(pg_get_functiondef('public.crm_sales'::regproc),chr(13),'');
  if position('inv_locked' in d) = 0 then
    o := d; d := replace(d, $a$if (p->>'key') not in ($a$, $b$if (p->>'key') not in ('inv_locked',$b$);
    if d = o then raise exception 'crm_sales extra_save changed'; end if;
    execute d;
  end if;

  d := replace(pg_get_functiondef('public.crm_portal_inventory'::regproc),chr(13),'');
  if position('inv_locked' in d) = 0 then
    o := d; d := replace(d, $a$'open', r.status in ('lead','opportunity','booked'),$a$, $b$'open', r.status in ('lead','opportunity','booked') and coalesce(r.extra->>'inv_locked','') <> 'yes',$b$);
    if d = o then raise exception 'crm_portal_inventory get changed'; end if;
    o := d; d := replace(d, $a$    rooms := p->'rooms';$a$, $b$    -- locked for the customer; the movers' check (with a name) still works
    if coalesce(r.extra->>'inv_locked','') = 'yes' and btrim(coalesce(p->>'by','')) = '' then raise exception 'Your inventory is locked. Please call us to change it.'; end if;
    rooms := p->'rooms';$b$);
    if d = o then raise exception 'crm_portal_inventory save changed'; end if;
    execute d;
  end if;
end $mig$;

insert into public.crm_sales_marks(opp_id, act_id, kind, by_name)
select distinct o.id, a.id, 'pin', 'Smart Moving' from public.cust_sm_activity a join public.crm_opportunities o on o.sm_opportunity_id::text = a.opportunity_id::text
 where a.raw->>'isPinned' = 'true' on conflict (opp_id, act_id, kind) do nothing;
