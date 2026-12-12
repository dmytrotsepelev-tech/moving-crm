-- Smart Insights Export drawer, like SmartMoving's: send a report by email now ("One Time") or on a schedule.
-- Only CRM users (or @elitefurnituremoving.com addresses) can receive report emails, so a report can never go to a customer.

create or replace function public.ins_range(per text, today date, c_from date default null, c_to date default null)
returns date[] language sql immutable as $$
  select case per
    when 'today' then array[today,today]
    when 'yesterday' then array[today-1,today-1]
    when 'tomorrow' then array[today+1,today+1]
    when 'thisWeek' then array[today-extract(dow from today)::int, today-extract(dow from today)::int+6]
    when 'lastWeek' then array[today-extract(dow from today)::int-7, today-extract(dow from today)::int-1]
    when 'nextWeek' then array[today-extract(dow from today)::int+7, today-extract(dow from today)::int+13]
    when 'thisMonth' then array[date_trunc('month',today)::date, (date_trunc('month',today)+interval '1 month -1 day')::date]
    when 'lastMonth' then array[(date_trunc('month',today)-interval '1 month')::date, (date_trunc('month',today)-interval '1 day')::date]
    when 'nextMonth' then array[(date_trunc('month',today)+interval '1 month')::date, (date_trunc('month',today)+interval '2 month -1 day')::date]
    when 'thisQuarter' then array[date_trunc('quarter',today)::date, (date_trunc('quarter',today)+interval '3 month -1 day')::date]
    when 'lastQuarter' then array[(date_trunc('quarter',today)-interval '3 month')::date, (date_trunc('quarter',today)-interval '1 day')::date]
    when 'nextQuarter' then array[(date_trunc('quarter',today)+interval '3 month')::date, (date_trunc('quarter',today)+interval '6 month -1 day')::date]
    when 'thisYear' then array[date_trunc('year',today)::date, (date_trunc('year',today)+interval '1 year -1 day')::date]
    when 'lastYear' then array[(date_trunc('year',today)-interval '1 year')::date, (date_trunc('year',today)-interval '1 day')::date]
    when 'nextYear' then array[(date_trunc('year',today)+interval '1 year')::date, (date_trunc('year',today)+interval '2 year -1 day')::date]
    when 'last30' then array[today-29,today]
    when 'last90' then array[today-89,today]
    when 'next12' then array[today,(today+interval '12 month')::date]
    when 'custom' then array[coalesce(c_from,today),coalesce(c_to,today)]
    else array[null::date,null::date] end
$$;

-- Turns rows into a plain HTML table, columns in the given order.
create or replace function public.ins_html_table(title text, sub text, cols jsonb, rows jsonb)
returns text language sql stable as $$
  select '<div style="font:13px Arial,sans-serif;color:#1d2733"><h2 style="font-size:17px;margin:0 0 4px">'||replace(replace(coalesce(title,''),'<','&lt;'),'>','&gt;')||'</h2>'
    ||'<div style="color:#6a7684;margin-bottom:10px">'||replace(replace(coalesce(sub,''),'<','&lt;'),'>','&gt;')||'</div>'
    ||'<table style="border-collapse:collapse" cellpadding="5"><tr>'
    ||coalesce((select string_agg('<th style="border:1px solid #d5dbe2;background:#eef1f4;text-align:left;font-size:12px">'||replace(replace(c,'<','&lt;'),'>','&gt;')||'</th>','' order by i) from jsonb_array_elements_text(cols) with ordinality t(c,i)),'')
    ||'</tr>'
    ||coalesce((select string_agg('<tr>'||(select string_agg('<td style="border:1px solid #d5dbe2;font-size:12px">'||replace(replace(coalesce(r->>c,''),'<','&lt;'),'>','&gt;')||'</td>','' order by i) from jsonb_array_elements_text(cols) with ordinality t(c,i))||'</tr>','' order by n)
              from (select r, n from jsonb_array_elements(rows) with ordinality x(r,n) where n<=1000) y),'')
    ||'</table>'
    ||case when jsonb_array_length(rows)>1000 then '<p style="color:#6a7684">First 1,000 of '||jsonb_array_length(rows)||' rows. Open the report in the CRM for the rest.</p>' else '' end
    ||'<p style="color:#6a7684;font-size:11px;margin-top:14px">Sent from Smart Insights in the Elite Furniture Moving CRM.</p></div>'
$$;

-- Recipient check: comma list, each one an active CRM user or a company address. Returns the cleaned list.
create or replace function public.ins_mail_ok(lst text) returns text language plpgsql stable as $$
declare a text; out text[] := '{}';
begin
  foreach a in array regexp_split_to_array(coalesce(lst,''), '\s*[,;]\s*') loop
    a := lower(trim(a)); if a = '' then continue; end if;
    if a !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then raise exception 'Not an email address: %', a; end if;
    if not (a like '%@elitefurnituremoving.com' or exists(select 1 from crm_users u where lower(u.email)=a and u.active)) then
      raise exception 'Reports can only be emailed to people on the CRM user list (% is not one)', a; end if;
    out := out || a;
  end loop;
  if cardinality(out)=0 then raise exception 'Add at least one recipient'; end if;
  if cardinality(out)>10 then raise exception 'Ten recipients at most'; end if;
  return array_to_string(out, ', ');
end $$;

-- Sends the due scheduled report emails. Runs every 15 minutes.
create or replace function public.ins_sched_tick() returns int language plpgsql security definer set search_path to 'public','extensions' as $$
declare lst jsonb; s jsonb; i int := 0; sent int := 0; nowla timestamp := now() at time zone 'America/Los_Angeles';
  today date := (now() at time zone 'America/Los_Angeles')::date; st date; tm time; lastd date; due boolean; rg date[]; p jsonb; res jsonb; rows jsonb; r jsonb; to_ text;
begin
  select value into lst from crm_settings where key='insights_sched';
  if lst is null or jsonb_typeof(lst)<>'array' or jsonb_array_length(lst)=0 then return 0; end if;
  for i in 0..jsonb_array_length(lst)-1 loop
    s := lst->i;
    begin
      st := nullif(s->>'start','')::date; tm := coalesce(nullif(s->>'time','')::time, time '07:00'); lastd := nullif(s->>'last','')::date;
      if st is null or today < st or nowla::time < tm or lastd = today then continue; end if;
      due := case coalesce(s->>'freq','Daily')
        when 'Daily' then true
        when 'Weekdays' then extract(isodow from today) < 6
        when 'Weekly' then extract(dow from today) = extract(dow from st)
        when 'Monthly' then extract(day from today) = least(extract(day from st), extract(day from (date_trunc('month',today)+interval '1 month -1 day')))
        else false end;
      if not due then continue; end if;
      rg := ins_range(coalesce(s->'st'->>'per','thisMonth'), today, nullif(s->'st'->>'from','')::date, nullif(s->'st'->>'to','')::date);
      p := coalesce(s->'st','{}'::jsonb) || jsonb_build_object('report', s->>'k', 'from', rg[1], 'to', rg[2], 'f', coalesce(s->'f','{}'::jsonb));
      res := crm_insights('run', p);
      rows := coalesce(res->'rows','[]'::jsonb);
      to_ := ins_mail_ok(s->>'to');
      r := crm_mail_call(jsonb_build_object('to', to_, 'subject', coalesce(s->>'name','Report')||' - '||to_char(today,'Mon FMDD, YYYY'),
        'html', ins_html_table(s->>'name', case when rg[1] is null then 'All time' else to_char(rg[1],'Mon FMDD, YYYY')||' - '||to_char(rg[2],'Mon FMDD, YYYY') end||' · '||jsonb_array_length(rows)||' results',
                               coalesce(s->'cols','[]'::jsonb), rows)));
      lst := jsonb_set(lst, array[i::text], s || jsonb_build_object('last', today, 'result', case when coalesce((r->>'ok')::boolean,false) then 'Sent' else coalesce(r->>'error','Not sent') end));
      sent := sent + 1;
    exception when others then
      lst := jsonb_set(lst, array[i::text], s || jsonb_build_object('last', today, 'result', left(sqlerrm,200)));
    end;
  end loop;
  update crm_settings set value=lst where key='insights_sched';
  return sent;
end $$;
revoke all on function public.ins_sched_tick() from public, anon, authenticated;

do $$
declare d text := pg_get_functiondef('public.crm_insights(text,jsonb)'::regprocedure);
begin
  if position('''sched_set''' in d) = 0 then
    d := replace(d, '  if action <> ''run'' then raise exception ''Unknown action %'', action; end if;',
'  if action = ''email'' then
    declare to_ text := ins_mail_ok(p->>''to''); r jsonb;
    begin
      if coalesce(p->>''subject'','''') = '''' or coalesce(p->>''html'','''') = '''' then raise exception ''Nothing to send''; end if;
      if length(p->>''html'') > 3000000 then raise exception ''This report is too big to email. Narrow the dates or filters, or download it.''; end if;
      r := crm_mail_call(jsonb_build_object(''to'', to_, ''subject'', left(p->>''subject'',200), ''html'', p->>''html''));
      if not coalesce((r->>''ok'')::boolean,false) then raise exception ''%'', coalesce(r->>''error'',''The email did not go out''); end if;
      return jsonb_build_object(''ok'', true, ''to'', to_);
    end;
  end if;
  if action = ''sched_get'' then
    return jsonb_build_object(''list'', coalesce((select value from crm_settings where key=''insights_sched''),''[]''::jsonb));
  end if;
  if action = ''sched_set'' then
    if jsonb_typeof(p->''list'') <> ''array'' or jsonb_array_length(p->''list'') > 100 then raise exception ''Bad list''; end if;
    perform ins_mail_ok(x->>''to'') from jsonb_array_elements(p->''list'') x;
    insert into crm_settings(key,value) values (''insights_sched'', p->''list'') on conflict (key) do update set value=excluded.value;
    return jsonb_build_object(''list'', p->''list'');
  end if;

  if action <> ''run'' then raise exception ''Unknown action %'', action; end if;');
    if position('''sched_set''' in d) = 0 then raise exception 'crm_insights text changed; patch not applied'; end if;
    execute d;
  end if;
end $$;

select cron.unschedule('insights-scheduled-emails') where exists (select 1 from cron.job where jobname='insights-scheduled-emails');
select cron.schedule('insights-scheduled-emails', '*/15 * * * *', 'select public.ins_sched_tick()');
