-- Leads (Dec 19): rows carry 'hot' (SM shows a red "Hot" badge for hot leads), and New Leads / Hot list only
-- New Leads that nobody is on, like Smart Moving's New Leads page (criteria User != * and status NewLead).
-- Applied live by patching crm_leads in place with the same text replaces.
do $$declare d text; begin
select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname='crm_leads';
d:=replace(d,'''opp_type'',opp_type,''rep'',rep))','''opp_type'',opp_type,''rep'',rep,''hot'',hot))');
d:=replace(d,'when ''new'' then st=''NewLead'' when ''hot'' then st=''NewLead'' and hot','when ''new'' then st=''NewLead'' and cardinality(users)=0 when ''hot'' then st=''NewLead'' and hot and cardinality(users)=0');
execute d; end$$;
