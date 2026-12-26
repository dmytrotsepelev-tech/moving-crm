-- Card payments made on Stripe's page are picked up by three jobs that run every minute. When recording one failed, the error was dropped,
-- and after 2 days the payment page was marked "expired", so money could be taken without the CRM ever showing it.
-- Now: every failure is written to crm_client_errors (page 'server'); after 5 failures the job gets an ATTENTION line; and a payment page
-- stays under watch for 14 days (Stripe itself closes an unused one after a day, so only unrecorded or slow bank payments stay that long).
create or replace function public.crm_srv_err(p_fn text, p_msg text, p_ref text default null, p_opp uuid default null) returns void
language plpgsql security definer set search_path = public as $f$
declare td date := (now() at time zone 'America/Los_Angeles')::date; k text := md5('server'||coalesce(p_fn,'')||coalesce(p_ref,'')); c int;
begin
  insert into crm_client_errors(day,hash,kind,msg,stack,page,screen,who,browser) values (td,k,'server',left(coalesce(p_msg,'?'),400),left(p_ref,200),'server',left(p_fn,60),'database','')
    on conflict (day,hash) do update set n = crm_client_errors.n+1, last_at = now(), msg = excluded.msg returning n into c;
  if p_opp is not null and c = 5 then
    insert into crm_activities(opp_id,kind,body,created_by) values (p_opp,'note','ATTENTION: the CRM could not check or record an online card payment of this job ('||left(coalesce(p_msg,'?'),160)||'). Look the customer up in Stripe before asking for the money again.','Stripe');
  end if;
exception when others then raise warning 'crm_srv_err: %', sqlerrm;
end $f$;
revoke all on function public.crm_srv_err(text,text,text,uuid) from public, anon, authenticated;

do $do$ declare f record; d text; a text; w text := $w$interval '2 days'$w$; begin
  for f in select * from (values
     ('crm_stripe_sync',         E'    exception when others then null;\n    end;\n  end loop;',  E'    exception when others then perform public.crm_srv_err(''crm_stripe_sync'', sqlerrm, s.id, s.opp_id);\n    end;\n  end loop;'),
     ('crm_pay_sync',            E'    exception when others then null; end;\n  end loop;',       E'    exception when others then perform public.crm_srv_err(''crm_pay_sync'', sqlerrm, s.id, s.opp_id); end;\n  end loop;'),
     ('crm_storage_stripe_sync', E'    exception when others then null; end;\n  end loop;',       E'    exception when others then perform public.crm_srv_err(''crm_storage_stripe_sync'', sqlerrm, s.id); end;\n  end loop;')) x(fn,a,b)
  loop
    select replace(pg_get_functiondef(oid),chr(13),'') into strict d from pg_proc where pronamespace='public'::regnamespace and proname=f.fn;
    if position('crm_srv_err' in d) > 0 then continue; end if;
    if (length(d)-length(replace(d,f.a,'')))/length(f.a) <> 1 or (length(d)-length(replace(d,w,'')))/length(w) <> 2 then raise exception '% changed, patch by hand', f.fn; end if;
    execute replace(replace(d,f.a,f.b),w,$n$interval '14 days'$n$);
  end loop; end $do$;
