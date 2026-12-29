do $t$
declare tok uuid; r crm_opportunities; res jsonb := '{}'::jsonb; x jsonb; e text; sid uuid;
begin
  select * into r from crm_opportunities where quote_number = 900013; tok := r.portal_token;
  update crm_signatures set voided = true where opp_id = r.id and doc_id = 'local-contract' and not voided;
  x := crm_portal(tok,'doc_save',jsonb_build_object('doc','local-contract','name','Test Customer','signature','data:image/png;base64,AAAA','answers',jsonb_build_object('groups',jsonb_build_array(0,-1)),'shown_total',r.est_total));
  res := res || jsonb_build_object('a_save', x);
  x := crm_portal(tok,'get','{}');
  res := res || jsonb_build_object('b_drafts', (select jsonb_agg(d - 'signature') from jsonb_array_elements(x->'drafts') d), 'b_now', (x->'contract_now') - 'calc', 'b_sigs', jsonb_array_length(x->'signatures'));
  insert into crm_job_acct(opp_id,stage,final,charges_at) values (r.id,'finalized','{"lines":[{"qty":10,"name":"Moving Labor - Hourly","rate":150,"amount":1500}],"final_total":1500,"billable_hours":10,"crew":2,"trucks":1}'::jsonb, now())
    on conflict (opp_id) do update set final = excluded.final, charges_at = now();
  res := res || jsonb_build_object('c_total', crm_portal(tok,'doc_total','{"doc":"local-contract"}'));
  begin
    perform crm_portal(tok,'doc_sign',jsonb_build_object('doc','local-contract','name','Test Customer','agree',true,'signature','data:image/png;base64,AAAA','rendered','text','answers','{"tpl":"1"}'::jsonb,'shown_total',r.est_total));
    res := res || jsonb_build_object('d_old_total', 'SIGNED (wrong)');
  exception when others then get stacked diagnostics e = message_text; res := res || jsonb_build_object('d_old_total', e); end;
  begin
    perform crm_portal(tok,'doc_sign',jsonb_build_object('doc','local-contract','name','Test Customer','agree',true,'signature','data:image/png;base64,AAAA','rendered','text','answers','{"tpl":"1"}'::jsonb));
    res := res || jsonb_build_object('d2_no_total', 'SIGNED (wrong)');
  exception when others then get stacked diagnostics e = message_text; res := res || jsonb_build_object('d2_no_total', e); end;
  res := res || jsonb_build_object('d3_sigs_still', (select count(*) from crm_signatures where opp_id = r.id and doc_id='local-contract' and not voided), 'd3_draft_still', (select count(*) from crm_sign_drafts where opp_id = r.id));
  perform crm_portal(tok,'doc_sign',jsonb_build_object('doc','local-contract','name','Test Customer','agree',true,'signature','data:image/png;base64,AAAA','rendered','text','answers','{"tpl":"1"}'::jsonb,'shown_total',1500));
  select id into sid from crm_signatures where opp_id = r.id and doc_id='local-contract' and not voided;
  res := res || jsonb_build_object('e_sig', (select jsonb_build_object('total',total,'src',snapshot->'total_src','started',snapshot->'started_at','hours',snapshot->'hours','calc_total',snapshot#>'{estimate,calc,total}','line',snapshot#>'{estimate,calc,lines,0}') from crm_signatures where id = sid), 'e_drafts', (select count(*) from crm_sign_drafts where opp_id = r.id));
  begin perform crm_portal(tok,'doc_save',jsonb_build_object('doc','local-contract','name','X Y Z')); res := res || jsonb_build_object('f_save_after','SAVED (wrong)');
  exception when others then get stacked diagnostics e = message_text; res := res || jsonb_build_object('f_save_after', e); end;
  update crm_job_acct set final = jsonb_set(final,'{final_total}','1650'), charges_at = now() where opp_id = r.id;
  x := crm_portal(tok,'get','{}');
  res := res || jsonb_build_object('g_now', (x->'contract_now') - 'calc', 'g_adj', x#>'{contract_now,calc,lines}', 'g_sig', (select jsonb_build_object('total',s->'total','calc_total',s#>'{calc,total}','src',s->'total_src') from jsonb_array_elements(x->'signatures') s where s->>'doc_id'='local-contract'));
  res := res || jsonb_build_object('h_pulse', crm_job_pulse(r.id), 'h_bundle_keys', (select jsonb_build_object('now',(b->'contract_now')-'calc','drafts',b->'drafts') from (select crm_opp_bundle(r) b) q));
  -- a real job without final charges: amount is the estimate
  res := res || jsonb_build_object('i_17366', (select crm_contract_now(o) - 'calc' from crm_opportunities o where quote_number = 17366), 'i_17366_lines', (select crm_contract_now(o)#>'{calc,lines}' from crm_opportunities o where quote_number = 17366));
  raise exception 'RESULT %', res;
end $t$;
