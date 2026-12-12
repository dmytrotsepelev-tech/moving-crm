-- Smart Insights "Sent" = Smart Moving's own "Quote sent to customer." audit entry (matches SM month by month for 2026),
-- or the CRM's own sent_at for estimates sent from the CRM, whichever came first.
create index if not exists cust_sm_activity_quote_sent
  on public.cust_sm_activity (quote_number, at)
  where body like 'Quote sent to customer%';

do $$
declare d text := pg_get_viewdef('public.ins_opp'::regclass);
begin
  if position('qs.fs' in d) = 0 then
    d := replace(d, 'COALESCE(LEAST(o.sent_at, x.first_sent), o.sent_at, x.first_sent) AS sent_at',
                    'COALESCE(LEAST(o.sent_at, qs.fs), o.sent_at, qs.fs) AS sent_at');
    d := replace(d, 'LEFT JOIN sm_opportunities s ON ((s.quote_number = o.quote_number)));',
                    'LEFT JOIN sm_opportunities s ON ((s.quote_number = o.quote_number))) LEFT JOIN LATERAL (SELECT min(a.at) AS fs FROM cust_sm_activity a WHERE a.quote_number = o.quote_number AND a.body LIKE ''Quote sent to customer%'') qs ON true');
    if position('qs.fs' in d) = 0 or position('LATERAL' in d) = 0 then raise exception 'ins_opp text changed; patch not applied'; end if;
    execute 'create or replace view public.ins_opp as ' || d;
  end if;
end $$;
