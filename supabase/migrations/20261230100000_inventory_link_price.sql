-- Dec 29, 2026 (Daniel): "when the salespeople send an inventory to people and they click more items ... there's a price, and they can see the price
-- once they added more items ... make sure it's connected."
-- crm_portal_inventory gets the action "price": the price the job would have if this list were saved now. It runs the same steps as Save
-- (same cleaning, same merge with the office's list, same crm_inv_rerate) and writes nothing, so the page can never show another price than Save makes.

-- how a price is said to the customer, the same way as on the estimate page: a total, a price range, an hourly rate or a truck fee
create or replace function crm_private.inv_price(r crm_opportunities, p_est jsonb, p_total numeric) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $fn$
declare c jsonb := p_est->'calc'; tf jsonb; lab text; rate numeric; rng jsonb := c->'range'; nb boolean;
begin
  if coalesce(p_total,0) <= 0 then return null; end if;
  -- a price that is past its "good until" day is not repeated here; the estimate page asks to call as well
  if r.signed_at is null and r.status <> 'booked' and coalesce(r.extra->>'good_until','') ~ '^20\d\d-\d\d-\d\d$'
     and r.extra->>'good_until' < to_char(now() at time zone 'America/Los_Angeles','YYYY-MM-DD') then return jsonb_build_object('kind','call'); end if;
  if coalesce(p_est->>'method','') = 'hourly' and coalesce(r.move_type,'') !~* 'inter|intra|long' then
    select x->>'detail' into lab from jsonb_array_elements(crm_inv_arr(c->'lines')) with ordinality y(x,o)
      where coalesce(x->>'cat','')||' '||coalesce(x->>'label','') ~* 'labor' and x->>'detail' ~* '/\s*hr' order by o limit 1;
    rate := coalesce(nullif(crm_inv_num(substring(lab from '(?i)\$([\d,.]+)\s*/\s*hr')),0), nullif(crm_inv_num(p_est->>'hourly_rate'),0));
    if rate is null then return null; end if;
    return jsonb_build_object('kind','hourly','rate',rate,'men',coalesce(nullif(crm_inv_num(substring(lab from '(?i)(\d+)\s*(?:crew|movers?)')),0),nullif(crm_inv_num(c->>'men'),0),2));
  end if;
  r.estimate := p_est; r.est_total := p_total; tf := crm_truck_fee(r);
  if coalesce((tf->>'shown')::boolean,false) then return jsonb_build_object('kind','truck','fee',tf->'fee','rate',tf->'rate'); end if;
  nb := coalesce(p_est->>'method','') = 'hourly' or (coalesce(r.extra->>'sm_is_binding','') = 'false' and coalesce(r.move_type,'') !~* 'inter|intra|long');
  if r.signed_at is null and coalesce(nullif(p_est->>'pricing_display',''), crm_portal_type(r.portal_token)->>'pricing_display') = 'PriceRange' and crm_inv_num(rng->>1) > 0 then
    return jsonb_build_object('kind','range','lo',crm_inv_num(rng->>0),'hi',crm_inv_num(rng->>1)); end if;
  return jsonb_build_object('kind','total','total',p_total,'nb',nb);
end $fn$;
revoke all on function crm_private.inv_price(crm_opportunities,jsonb,numeric) from public, anon, authenticated, service_role;

do $do$ declare s text; a text[]; i int; begin
  s := replace(pg_get_functiondef('public.crm_portal_inventory(text,text,jsonb)'::regprocedure), chr(13), '');
  if strpos(s, 'crm_private.inv_price') = 0 then
    a := array[
      $a$  elsif action in ('save','submit') then$a$,
      $a$  elsif action in ('save','submit','price') then$a$,
      $a$    if n_items = 0 then raise exception 'Add at least one item first.'; end if;$a$,
      $a$    if n_items = 0 and action = 'price' then return jsonb_build_object('price', null); end if;
    if n_items = 0 then raise exception 'Add at least one item first.'; end if;$a$,
      $a$then   -- same list: nothing to log or re-rate$a$,
      $a$then   -- same list: nothing to log or re-rate
      if action = 'price' then return jsonb_build_object('price', crm_private.inv_price(r, r.estimate, r.est_total)); end if;$a$,
      $a$    x := public.crm_inv_rerate(r, merged);$a$,
      $a$    x := public.crm_inv_rerate(r, merged);
    prev := case when (x->>'priced')::boolean then crm_private.inv_price(r, x->'estimate', (x->>'total')::numeric) end;   -- prev: from here on the price for the customer
    if action = 'price' then return jsonb_build_object('price', prev); end if;$a$,
      $a$'changed', false, $a$,
      $a$'changed', false, 'price', case when who = '' then crm_private.inv_price(r, r.estimate, r.est_total) end, $a$,
      $a$'changed', true, $a$,
      $a$'changed', true, 'price', case when who = '' then prev end, $a$];
    for i in 1..array_length(a,1) by 2 loop
      if (length(s) - length(replace(s,a[i],''))) <> length(a[i]) then raise exception 'crm_portal_inventory: text not found (%)', i; end if;
      s := replace(s, a[i], a[i+1]);
    end loop;
    execute s;
  end if;
end $do$;
