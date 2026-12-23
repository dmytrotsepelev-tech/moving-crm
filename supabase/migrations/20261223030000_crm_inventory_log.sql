-- Inventory history + automatic re-rate (Daniel, Dec 22 2026).
-- 1. crm_inventory_log: one row per inventory change (who, before, after, what was added / removed, cubic feet, charges before and after).
--    Written by a trigger, so office, customer and mover changes are all kept, whichever screen they come from.
-- 2. The customer / mover inventory page: pressing Save now puts the list on the job and re-rates the charges that depend on
--    cubic feet (crm_inv_rerate, the same rules as crmInvRerate in estimate.js). The price is always worked out here, never sent by the page.
-- Safe to run more than once.

create table if not exists public.crm_inventory_log (
  id uuid primary key default gen_random_uuid(),
  opp_id uuid not null references public.crm_opportunities(id) on delete cascade,
  at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  source text not null,                 -- office | customer | crew | crew_check
  by_name text,
  sid text,                             -- one visit to the inventory page = one row
  job_status text,
  rooms_before jsonb, rooms_after jsonb,
  diff jsonb not null default '[]'::jsonb,   -- [{room,n,c0,c1,q0,q1}]
  items_before numeric, items_after numeric,
  cuft_before numeric, cuft_after numeric,   -- the item list
  vol_before numeric, vol_after numeric,     -- what the price uses
  total_before numeric, total_after numeric,
  lines_before jsonb, lines_after jsonb,
  note text
);
create index if not exists crm_inventory_log_opp on public.crm_inventory_log(opp_id, at desc);
alter table public.crm_inventory_log enable row level security;
revoke all on public.crm_inventory_log from anon, authenticated;

-- number the way the page reads it: "1200", "1,200.5", "" -> 0
create or replace function public.crm_inv_num(t text) returns numeric language sql immutable set search_path to 'public' as $$
  select coalesce(substring(replace(coalesce(t,''),',','') from '^\s*([-+]?(?:\d+\.?\d*|\.\d+))')::numeric, 0) $$;
create or replace function public.crm_inv_opt(t text) returns numeric language sql immutable set search_path to 'public' as $$
  select case when t is null or t = '' then null else public.crm_inv_num(t) end $$;
create or replace function public.crm_inv_arr(j jsonb) returns jsonb language sql immutable set search_path to 'public' as $$
  select case when jsonb_typeof(j) = 'array' then j else '[]'::jsonb end $$;
create or replace function public.crm_inv_txt(n numeric) returns text language sql immutable set search_path to 'public' as $$
  select case when n = trunc(n) then trunc(n)::text else rtrim(n::text,'0') end $$;

-- item list totals
create or replace function public.crm_inv_tot(rooms jsonb, out items numeric, out cuft numeric, out up numeric)
language sql immutable set search_path to 'public' as $$
  select coalesce(sum(q),0), round(coalesce(sum(q*c),0),1), round(coalesce(sum(q*c) filter (where u),0),1)
  from (select public.crm_inv_num(i->>'q') q, public.crm_inv_num(i->>'c') c,
               coalesce(i->>'up','') not in ('','false','0') or coalesce(r->>'up','') not in ('','false','0') u
        from jsonb_array_elements(public.crm_inv_arr(rooms)) r, jsonb_array_elements(public.crm_inv_arr(r->'items')) i) x $$;

create or replace function public.crm_inv_diff(a jsonb, b jsonb) returns jsonb language sql immutable set search_path to 'public' as $$
  with f as (select s.k, coalesce(r->>'name','Room') room, i->>'n' n, sum(public.crm_inv_num(i->>'q')) q, max(public.crm_inv_num(i->>'c')) c
      from (values ('a',a),('b',b)) s(k,j), jsonb_array_elements(public.crm_inv_arr(s.j)) r, jsonb_array_elements(public.crm_inv_arr(r->'items')) i
      where public.crm_inv_num(i->>'q') > 0 group by 1,2,3)
  select coalesce(jsonb_agg(jsonb_build_object('room',coalesce(x.room,y.room),'n',coalesce(x.n,y.n),'c0',x.c,'c1',y.c,'q0',coalesce(x.q,0),'q1',coalesce(y.q,0))
           order by coalesce(x.room,y.room), coalesce(x.n,y.n)),'[]'::jsonb)
  from (select * from f where k='a') x full join (select * from f where k='b') y on x.room=y.room and x.n=y.n
  where x.q is distinct from y.q or x.c is distinct from y.c $$;

-- Put a new item list on the job and work out the price again. Returns {estimate,total,vol,men,trucks,hours,priced}.
-- Follows cubic feet: moving service per cu ft, upstairs cu ft, elevator / stairs / long walk per cwt, packing per cwt, hourly labor with no typed hours.
-- Never touched: flat prices, truck fees, miles, services, valuation, and numbers someone typed that do not match the old volume.
create or replace function public.crm_inv_rerate(r public.crm_opportunities, p_rooms jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
declare
  est jsonb := case when jsonb_typeof(r.estimate)='object' then r.estimate else '{"v":2,"method":"guaranteed","services":{},"extras":[],"notes":{}}'::jsonb end;
  s jsonb; t jsonb; dep jsonb; st jsonb := coalesce(r.extra->'stops','{}'::jsonb); calc jsonb := est->'calc'; old_lines jsonb := public.crm_inv_arr(calc->'lines');
  meth text := coalesce(nullif(est->>'method',''),'guaranteed'); lcl boolean := coalesce(r.move_type,'') !~* 'inter|intra|long';
  v0 numeric; v1 numeric; up0 numeric; up1 numeric; tot0 record; tot1 record; lb numeric; mincf numeric; rs numeric; rl numeric; lg numeric; src_rate numeric; ovr numeric;
  fl numeric; el numeric; wk numeric; xs numeric; men numeric := 2; hrs numeric; trucks numeric; hc numeric; th numeric; i int; rate1 numeric; cwt numeric;
  lines jsonb := '[]'::jsonb; chs jsonb := '[]'::jsonb; ch jsonb; q jsonb; cs jsonb; old jsonb; ty text; nm text; d text; m text[]; sub numeric; disc numeric; det text;
  a1 numeric; a2 numeric; a3 numeric; a4 numeric; subtotal numeric := 0; ldisc numeric := 0; discount numeric; total numeric; deposit numeric; rng jsonb; e jsonb; un text; mi numeric; per numeric; mn numeric; lab text;
  hl boolean; own text[]; drive numeric := 0; hrate numeric;
begin
  select jsonb_object_agg(key,value) into s from crm_settings where key in ('tariff','deposits','sources','sm_est');
  t := coalesce(s->'tariff','{}'::jsonb); dep := coalesce(s->'deposits','{}'::jsonb);
  lb := coalesce(nullif(crm_inv_num(t->>'lb_per_cuft'),0),7); mincf := crm_inv_num(t->>'min_cuft'); lg := coalesce(nullif(crm_inv_num(t->>'large_threshold'),0),750);
  rs := coalesce(nullif(crm_inv_num(t->>'rate_small'),0),1.25); rl := coalesce(nullif(crm_inv_num(t->>'rate_large'),0),1.5);
  src_rate := nullif(greatest(crm_inv_num(s->'sources'->(coalesce(r.source,''))->>'rate'),0),0); ovr := nullif(crm_inv_num(est->>'rate_override'),0);

  tot0 := crm_inv_tot(est->'rooms'); tot1 := crm_inv_tot(p_rooms);
  v0 := case when crm_inv_num(est->>'manual_vol')>0 then crm_inv_num(est->>'manual_vol') else tot0.cuft end; v1 := tot1.cuft; up0 := tot0.up; up1 := tot1.up;
  hl := meth='hourly' and lcl;
  if hl and v0=0 then v0 := crm_inv_num(calc->>'vol'); end if;   -- hourly job without a list: the volume came from the move size
  est := est || jsonb_build_object('rooms',p_rooms,'manual_vol','');
  cwt := round(v1*lb)/100;

  fl := crm_inv_num(st->'origin'->>'flights')+crm_inv_num(st->'dest'->>'flights')+(select coalesce(sum(crm_inv_num(x->>'flights')),0) from jsonb_array_elements(crm_inv_arr(st->'mid')) x);
  wk := crm_inv_num(st->'origin'->>'walk')+crm_inv_num(st->'dest'->>'walk')+(select coalesce(sum(crm_inv_num(x->>'walk')),0) from jsonb_array_elements(crm_inv_arr(st->'mid')) x);
  el := (coalesce(st->'origin'->>'elevator','') not in ('','false'))::int+(coalesce(st->'dest'->>'elevator','') not in ('','false'))::int
      +(select count(*) from jsonb_array_elements(crm_inv_arr(st->'mid')) x where coalesce(x->>'elevator','') not in ('','false'));
  xs := jsonb_array_length(crm_inv_arr(st->'mid'));

  -- crew, hours, trucks: same thresholds as the estimate page
  hc := (case when fl>0 then crm_inv_num(t->>'hc_stairs') else 0 end)+(case when el>0 then crm_inv_num(t->>'hc_elevator') else 0 end)+(case when wk>0 then crm_inv_num(t->>'hc_walk') else 0 end);
  i := 0;
  for th in select crm_inv_num(x) from regexp_split_to_table(coalesce(t->>'crew_steps',''),',') x loop if th>0 and v1>th then men := i+3; end if; i := i+1; end loop;
  while v1*(1+hc/100)/(greatest(crm_inv_num(t->>'cuft_per_man_hour'),1)*men) > coalesce(nullif(crm_inv_num(t->>'max_hours'),0),8) and men<10 loop men := men+1; end loop;
  if meth='hourly' then   -- a labor line copied from Smart Moving says its own crew and trucks
    select regexp_match(x->'q'->>'detail','\((\d+)\s*trucks?,\s*(\d+)\s*(?:crew|movers?)\)','i') into own from jsonb_array_elements(crm_inv_arr(est->'charges')) with ordinality y(x,o)
      where x->>'type'='Fixed' and coalesce(x->>'cat','')||' '||coalesce(x->>'name','') ~* 'labor' and x->'q'->>'detail' ~* '\(\d+\s*trucks?,\s*\d+\s*(crew|movers?)\)' order by o limit 1;
    if own is not null then men := coalesce(nullif(crm_inv_num(own[2]),0),men); end if;
  end if;
  if hl then   -- California double drive time: twice the drive between the stops, 15 minutes at least
    select coalesce(sum(crm_inv_num(x->>'mi')),0), coalesce(sum(crm_inv_num(x->>'min')),0) into mi, drive from jsonb_array_elements(crm_inv_arr(r.extra->'legs'->'legs')) with ordinality y(x,o)
      where jsonb_array_length(crm_inv_arr(r.extra->'legs'->'legs'))>=3 and o>1 and o<jsonb_array_length(crm_inv_arr(r.extra->'legs'->'legs'));
    if mi=0 then mi := crm_inv_num(est->>'od_miles'); end if; if drive=0 then drive := mi*2; end if;
    drive := case when drive>0 then greatest(15,round(drive*2)) else 0 end;
  end if;
  if crm_inv_num(est->>'men')>0 then men := crm_inv_num(est->>'men'); end if;
  hrs := case when meth='hourly' then coalesce(nullif(crm_inv_num(est->>'hourly_hours'),0),
      case when hl and v1>0 then greatest(crm_inv_num(t->>'min_hours'),ceil((v1*(1+hc/100)/(greatest(crm_inv_num(t->>'cuft_per_man_hour'),1)*men)+drive/60)*4)/4) else crm_inv_num(t->>'min_hours') end) else ceil(v1*(1+hc/100)/(greatest(crm_inv_num(t->>'cuft_per_man_hour'),1)*men)*4)/4 end;
  if crm_inv_num(est->>'hours')>0 then hrs := crm_inv_num(est->>'hours'); end if;
  if v1=0 and meth<>'hourly' then hrs := 0; end if;
  trucks := case when own is not null then greatest(1,crm_inv_num(own[1])) else greatest(1,ceil(v1/greatest(crm_inv_num(t->>'truck_cuft'),1))) end;
  -- price per cu ft for the new volume
  rate1 := case when meth='guaranteed' then coalesce(ovr, case when v1<mincf then coalesce(src_rate,rs) when v1>=lg then rl else coalesce(src_rate,rs) end)
                else case when v1>=lg then rl else rs end end;

  if jsonb_typeof(est->'charges')='array' then
    i := -1;
    for ch in select * from jsonb_array_elements(est->'charges') loop
      i := i+1; q := coalesce(ch->'q','{}'::jsonb); cs := coalesce(ch->'s','{}'::jsonb); ty := ch->>'type'; nm := coalesce(ch->>'name',''); sub := null; det := null;
      old := (select x from jsonb_array_elements(old_lines) x where x->>'id' = ch->>'id' limit 1);
      if old is null and jsonb_array_length(old_lines)=jsonb_array_length(est->'charges') and old_lines->i->>'label'=nm then old := old_lines->i; end if;

      if ty='Guaranteed' then
        if crm_inv_opt(q->>'vol') is not null and abs(crm_inv_num(q->>'vol')-v0)<=1 then q := q||'{"vol":null}'; end if;
        a1 := coalesce(crm_inv_opt(q->>'rate'),rate1); a2 := coalesce(crm_inv_opt(q->>'min'),mincf); a3 := coalesce(crm_inv_opt(q->>'vol'),v1); a4 := greatest(a3,a2);
        sub := a4*a1; det := crm_inv_txt(round(a4,1))||' cuft @ $'||to_char(a1,'FM999990.00')||' / cuft'||case when a2>0 and a3<a2 then ' ('||crm_inv_txt(a2)||' cuft minimum)' else '' end;
      elsif ty='FlatFeeTwoFactor' and nm ~* 'upstairs' then
        if crm_inv_opt(q->>'mult') is not null and v0>0 and abs(crm_inv_num(q->>'mult')-v0)<=1 then q := q||jsonb_build_object('mult',v1);
        elsif crm_inv_opt(q->>'mult') is not null and up0>0 and up1>0 and abs(crm_inv_num(q->>'mult')-up0)<=1 then q := q||jsonb_build_object('mult',up1); end if;
        a1 := coalesce(crm_inv_opt(q->>'cost'),crm_inv_num(cs->>'costFactor')); a2 := coalesce(crm_inv_opt(q->>'mult'),nullif(up1,0),nullif(crm_inv_num(t->>'stairs_default_cuft'),0),250);
        sub := a1*a2; det := trim(regexp_replace(crm_inv_txt(round(a2,1))||' '||coalesce(cs->>'multiplierLabel','')||' @ $'||to_char(a1,case when a1<1 then 'FM999990.000' else 'FM999990.00' end)||' '||coalesce(cs->>'costLabel',''),'\s+',' ','g'));
      elsif ty='PerItemCwt' then
        un := cs->>'unit'; a1 := crm_inv_opt(q->>'units');
        if crm_inv_opt(q->>'cwt') is not null and abs(crm_inv_num(q->>'cwt')-v0*lb/100)<0.15 then q := q||'{"cwt":null}'; end if;
        if a1 is null then a1 := case un when 'PerFlightOfStairs' then coalesce(crm_inv_opt(est->'rated'->>'flights'),fl) when 'PerElevator' then coalesce(crm_inv_opt(est->'rated'->>'elev'),el)
            when 'PerLongCarrySegment' then coalesce(crm_inv_opt(est->'rated'->>'walks'),wk) when 'PerAdditionalStop' then coalesce(crm_inv_opt(est->'rated'->>'xstops'),xs) else 1 end;
          if a1=0 and coalesce(ch->>'manual','') not in ('','false','0') then a1 := 1; end if; end if;
        a2 := coalesce(crm_inv_opt(q->>'cost'),crm_inv_num(cs->>'cost')); a3 := coalesce(crm_inv_opt(q->>'cwt'),cwt); a4 := coalesce(crm_inv_opt(q->>'min'),crm_inv_num(cs->>'minimumPrice'));
        sub := case when a1>0 then greatest(a4,a1*a2*a3) else 0 end;
        un := coalesce(case un when 'PerFlightOfStairs' then 'flight of stairs' when 'PerElevator' then 'elevator' when 'PerLongCarrySegment' then 'long walk segment' when 'PerAdditionalStop' then 'stop' end,'item');
        det := crm_inv_txt(a1)||' '||un||case when a1=1 then '' else 's' end||' @ $'||to_char(a2,'FM999990.00')||' per cwt and per '||un||' ('||crm_inv_txt(round(a3,1))||' cwt'||case when a4>0 then ', $'||to_char(a4,'FM999990.00')||' min' else '' end||')';
      elsif ty='PackingCwt' then
        if crm_inv_opt(q->>'cwt') is not null and abs(crm_inv_num(q->>'cwt')-v0*lb/100)<0.15 then q := q||'{"cwt":null}'; end if;
        a1 := crm_inv_num(q->>'rate'); a2 := coalesce(crm_inv_opt(q->>'cwt'),cwt); sub := a1*a2; det := crm_inv_txt(round(a2,1))||' cwt @ $'||to_char(a1,'FM999990.00')||' per cwt';
      elsif ty='Hourly' and (crm_inv_opt(q->>'hours') is null or crm_inv_opt(q->>'crew') is null or crm_inv_opt(q->>'trucks') is null) then
        a1 := coalesce(crm_inv_opt(q->>'crew'),men); a2 := coalesce(crm_inv_opt(q->>'trucks'),trucks);
        a3 := coalesce(crm_inv_opt(q->>'rate'), coalesce(nullif(crm_inv_num(t->>'hourly_rate'),0),150)+greatest(a1-2,0)*50);
        a4 := greatest(coalesce(crm_inv_opt(q->>'hours'),greatest(hrs,coalesce(nullif(crm_inv_num(t->>'min_hours'),0),3))),crm_inv_num(q->>'minh'));
        sub := a3*a4; det := crm_inv_txt(a2)||' truck'||case when a2=1 then '' else 's' end||', '||crm_inv_txt(a1)||' movers @ $'||to_char(a3,'FM999990.00')||' / hr × '||crm_inv_txt(round(a4,2))||' hrs';
      elsif ty='Fixed' then   -- copied from Smart Moving: the rate is in the text
        d := coalesce(q->>'detail','');
        m := regexp_match(d,'^([\d.,]+) cuft( minimum)? @ \$([\d.,]+) / cuft');
        if m is not null then
          a1 := crm_inv_num(m[1]); a2 := crm_inv_num(m[3]);
          if abs(a1-v0)<=greatest(1,v0*0.35) or (m[2] is not null and a1<=mincf) then
            if lcl and ovr is null and meth='guaranteed' and abs(a2-case when a1>=lg then rl else coalesce(src_rate,rs) end)<0.005 then a2 := case when v1>=lg then rl else coalesce(src_rate,rs) end; end if;
            a3 := case when lcl or m[2] is not null then greatest(v1,mincf) else v1 end; sub := round(a3*a2,2);
            q := q||jsonb_build_object('price',sub,'detail',crm_inv_txt(a3)||' cuft'||case when a3>v1 then ' minimum' else '' end||' @ $'||to_char(a2,'FM999990.00')||' / cuft');
            if nm ~ 'Guaranteed Price \((\d+ cu ft minimum|per cu ft)\)' then
              nm := regexp_replace(nm,'\((\d+ cu ft minimum|per cu ft)\)',case when a3>v1 then '('||crm_inv_txt(mincf)||' cu ft minimum)' else '(per cu ft)' end); ch := ch||jsonb_build_object('name',nm); end if;
          end if;
        end if;
        m := regexp_match(d,'^([\d.,]+) cuft @ \$([\d.,]+) / ([\d.,]+) cuft$');
        if m is not null and crm_inv_num(m[3])>0 and abs(crm_inv_num(m[1])-v0)<=greatest(1,v0*0.35) then
          sub := round(v1*crm_inv_num(m[2])/crm_inv_num(m[3]),2); q := q||jsonb_build_object('price',sub,'detail',crm_inv_txt(v1)||regexp_replace(d,'^[\d.,]+','')); end if;
        m := regexp_match(d,'^([\d.,]+) Upstairs cu ft @ \$([\d.,]+)');
        if m is not null then a1 := crm_inv_num(m[1]); a2 := case when v0>0 and abs(a1-v0)<=1 then v1 when up0>0 and up1>0 and abs(a1-up0)<=1 then up1 end;
          if a2 is not null then sub := round(a2*crm_inv_num(m[2]),2); q := q||jsonb_build_object('price',sub,'detail',crm_inv_txt(a2)||regexp_replace(d,'^[\d.,]+','')); end if; end if;
        m := regexp_match(d,'^([\d.,]+) (elevators?|flights? of stairs|long carry segments?) @ \$([\d.,]+) per cwt[^(]*(?:\(min: \$([\d.,]+)\))?');
        if m is not null and v1<>v0 then
          a4 := coalesce(crm_inv_opt(m[4]), case when m[2] ~ '^elev' then crm_inv_num(t->>'elevator_min') when m[2] ~ '^long' then crm_inv_num(t->>'walk_min') else 0 end);
          a1 := crm_inv_num(m[1])*crm_inv_num(m[3])*cwt; sub := round(greatest(a4,a1),2);
          q := q||jsonb_build_object('price',sub,'detail',trim(regexp_replace(d,'\s*\(min: [^)]*\)',''))||case when a4>a1 then ' (min: $'||to_char(a4,'FM999990.00')||')' else '' end); end if;
        sub := crm_inv_num(q->>'price'); det := coalesce(q->>'detail','');
      elsif old is not null then sub := crm_inv_num(old->>'amount'); det := coalesce(old->>'detail','');
      elsif ty in ('Flat','DistanceRate') then sub := coalesce(crm_inv_opt(q->>'price'),crm_inv_num(cs->>'amount')); det := coalesce(q->>'note','');
      elsif ty='FlatFee' then sub := coalesce(crm_inv_opt(q->>'price'),crm_inv_num(cs->>'amount'))*coalesce(crm_inv_opt(q->>'qty'),1); det := '';
      elsif ty='Custom' then sub := crm_inv_num(q->>'price')*coalesce(crm_inv_opt(q->>'qty'),1); det := '';
      else return jsonb_build_object('estimate',est||case when jsonb_typeof(est->'rated')='object' then '{"rated":null}'::jsonb else '{}'::jsonb end,'vol',v1,'priced',false);   -- a line that was never priced: the estimate page prices it when opened
      end if;
      sub := round(sub,2);
      disc := round(least(sub, coalesce(crm_inv_opt(ch->>'disc_amt'), sub*crm_inv_num(ch->>'disc')/100)),2);
      subtotal := subtotal+sub; ldisc := ldisc+disc; chs := chs||jsonb_build_array(ch||jsonb_build_object('q',q));
      lines := lines||jsonb_build_array(coalesce(old,jsonb_build_object('k','ch','id',ch->>'id','cat',ch->>'cat','job',coalesce(ch->>'job','j1')))||jsonb_build_object('label',nm,'detail',det,'amount',sub,'disc',disc));
    end loop;
    est := est||jsonb_build_object('charges',chs);
    if jsonb_typeof(est->'rated')='object' then est := est||jsonb_build_object('rated',(est->'rated')||jsonb_build_object('vol',v1,'up',up1,'men',men,'trucks',trucks,'hours',hrs,'rate',rate1)); end if;
  else
    if jsonb_array_length(old_lines)=0 then return jsonb_build_object('estimate',est,'vol',v1,'priced',false); end if;
    if meth='guaranteed' then   -- the automatic price, same as calcEstimate in index.html
      if v1<mincf then lines := lines||jsonb_build_array(jsonb_build_object('k','move','label','Moving Service - Guaranteed Price ('||crm_inv_txt(mincf)||' cu ft minimum)','detail',crm_inv_txt(mincf)||' cuft minimum @ $'||to_char(rate1,'FM999990.00')||' / cuft','amount',round(mincf*rate1,2)));
      else lines := lines||jsonb_build_array(jsonb_build_object('k','move','label','Moving Service - Guaranteed Price (per cu ft)','detail',crm_inv_txt(v1)||' cuft @ $'||to_char(rate1,'FM999990.00')||' / cuft','amount',round(v1*rate1,2))); end if;
      a1 := crm_inv_num(est->>'up_cuft'); if a1>0 and v0>0 and abs(a1-v0)<=1 then a1 := v1; est := est||jsonb_build_object('up_cuft',v1); end if;
      if fl>0 or a1>0 or up1>0 then a1 := case when a1>0 then a1 when up1>0 then up1 else crm_inv_num(t->>'stairs_default_cuft') end;
        lines := lines||jsonb_build_array(jsonb_build_object('k','stairs','label','Stairs - upstairs items only (per cu ft)','detail',crm_inv_txt(a1)||' upstairs cuft @ $'||(t->>'stairs_per_cuft')||' / cuft','amount',round(a1*crm_inv_num(t->>'stairs_per_cuft'),2))); end if;
      cwt := v1*lb/100;
      if el>0 then lines := lines||jsonb_build_array(jsonb_build_object('k','elev','label','Elevator','detail',el||' elevator'||case when el>1 then 's' else '' end||' @ $'||to_char(crm_inv_num(t->>'elevator_per_cwt'),'FM999990.00')||' per cwt and per elevator','amount',round(greatest(crm_inv_num(t->>'elevator_min'),cwt*crm_inv_num(t->>'elevator_per_cwt')*el),2))); end if;
      if wk>0 then lines := lines||jsonb_build_array(jsonb_build_object('k','walk','label','Long Walk to Truck (per segment)','detail',crm_inv_txt(wk)||' segment'||case when wk>1 then 's' else '' end||' @ $'||to_char(crm_inv_num(t->>'walk_per_cwt'),'FM999990.00')||' per cwt','amount',round(greatest(crm_inv_num(t->>'walk_min'),cwt*crm_inv_num(t->>'walk_per_cwt')*wk),2))); end if;
      mi := crm_inv_num(est->>'rt_miles');
      if mi>=crm_inv_num(t->>'long_miles') then per := crm_inv_num(t->>'long_rate'); mn := crm_inv_num(t->>'long_min'); lab := 'Fuel & Travel (round trip '||(t->>'long_miles')||'+ mi, $'||(t->>'long_rate')||' per mile, $'||(t->>'long_min')||' min)';
      elsif v1>=lg then per := crm_inv_num(t->>'big_mile_rate'); mn := crm_inv_num(t->>'big_mile_min'); lab := 'Fuel & Travel (over '||(t->>'large_threshold')||' cu ft, round trip, $'||(t->>'big_mile_rate')||' per mile, $'||(t->>'big_mile_min')||' min)';
      else per := crm_inv_num(t->>'mile_rate'); mn := crm_inv_num(t->>'mile_min'); lab := 'Fuel & Travel (round trip, $'||(t->>'mile_rate')||' per mile, $'||(t->>'mile_min')||' min)'; end if;
      lines := lines||jsonb_build_array(jsonb_build_object('k','fuel','label',lab,'detail',case when mi>0 then crm_inv_txt(mi)||' miles @ $'||to_char(per,'FM999990.00')||' per mile ($'||to_char(mn,'FM999990.00')||' minimum)' else 'minimum charge (round-trip miles not entered)' end,'amount',round(greatest(mn,mi*per),2)));
      lines := lines||(select coalesce(jsonb_agg(x order by o),'[]'::jsonb) from jsonb_array_elements(old_lines) with ordinality y(x,o) where coalesce(x->>'k','') not in ('move','stairs','elev','walk','fuel'));
    elsif meth='hourly' then   -- the labor line follows the crew and hours for the new volume
      hrate := coalesce(nullif(crm_inv_num(est->>'hourly_rate'),0),crm_inv_num(t->>'hourly_rate')+greatest(0,men-2)*50);
      select jsonb_agg(case when x->>'k'='move' then x||jsonb_build_object('amount',round(hrate*hrs,2),'detail',crm_inv_txt(trucks)||' truck'||case when trucks>1 then 's' else '' end||', '||crm_inv_txt(men)||' movers @ $'||to_char(hrate,'FM999990.00')||' / hr × '||crm_inv_txt(round(hrs,2))||' hrs') else x end order by o)
        into lines from jsonb_array_elements(old_lines) with ordinality y(x,o);
    else lines := old_lines; end if;
    select coalesce(sum(crm_inv_num(x->>'amount')),0) into subtotal from jsonb_array_elements(lines) x;
  end if;

  discount := least(subtotal, ldisc+greatest(0,crm_inv_num(est->>'discount'))); total := round(subtotal-discount,2);
  deposit := least(total, crm_inv_num(coalesce(dep->>coalesce(nullif(r.move_type,''),'Local'),dep->>'Local')));
  select jsonb_build_array(crm_inv_num(x->>'lowValue'),crm_inv_num(x->>'highValue')) into rng from jsonb_array_elements(crm_inv_arr(s->'sm_est'->'price_ranges')) x
    where crm_inv_num(x->>'value')>=total and crm_inv_num(x->>'highValue')>0 order by crm_inv_num(x->>'value') limit 1;
  if rng is null then rng := jsonb_build_array(floor(total*0.95/50)*50,ceil(total*1.1/50)*50); end if;
  est := est||jsonb_build_object('calc',coalesce(case when jsonb_typeof(calc)='object' then calc end,'{}'::jsonb)||jsonb_build_object('lines',lines,'subtotal',round(subtotal,2),'discount',round(discount,2),'total',total,'vol',v1,
    'weight',round(v1*lb),'men',men,'hours',hrs,'trucks',trucks,'deposit',deposit,'range',case when total>0 then rng end));
  return jsonb_build_object('estimate',est,'total',total,'vol',v1,'men',men,'trucks',trucks,'hours',hrs,'priced',true);
end $function$;
revoke all on function public.crm_inv_rerate(public.crm_opportunities,jsonb) from public, anon, authenticated;

-- one row in the history for every inventory change
create or replace function public.crm_inventory_log_trg() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true),'')::jsonb; src text := nullif(current_setting('crm.inv_src', true),''); who text := nullif(current_setting('crm.inv_by', true),'');
  a jsonb := NEW.estimate->'rooms'; b jsonb := OLD.estimate->'rooms'; v_sid text := NEW.estimate->>'inv_sid'; ex public.crm_inventory_log; d jsonb; t0 record; t1 record; stg text; c jsonb; msg text;
begin
  -- movers' check at loading / drop-off: kept as its own entry, no price change (these are counts, not a new list)
  for stg in select unnest(array['load','unload']) loop
    c := NEW.extra->'crew_inventory'->stg;
    if c is not null and c is distinct from OLD.extra->'crew_inventory'->stg then
      select coalesce(jsonb_agg(jsonb_build_object('room',x->>'room','n',x->>'n','q0',crm_inv_num(x->>'exp'),'q1',crm_inv_num(x->>'q')) order by o),'[]'::jsonb) into d
        from jsonb_array_elements(crm_inv_arr(c->'items')) with ordinality y(x,o) where crm_inv_num(x->>'exp')<>crm_inv_num(x->>'q');
      d := d||(select coalesce(jsonb_agg(jsonb_build_object('room',coalesce(nullif(x->>'room',''),'Not on the list'),'n',x->>'n','q0',0,'q1',crm_inv_num(x->>'q'))),'[]'::jsonb) from jsonb_array_elements(crm_inv_arr(c->'extras')) x);
      insert into crm_inventory_log(opp_id,source,by_name,sid,job_status,diff,items_before,items_after,note)
      values (NEW.id,'crew_check',c->>'by',stg,NEW.status,d,(select sum(crm_inv_num(x->>'exp')) from jsonb_array_elements(crm_inv_arr(c->'items')) x),
        (select coalesce(sum(crm_inv_num(x->>'q')),0) from jsonb_array_elements(crm_inv_arr(c->'items')||crm_inv_arr(c->'extras')) x),nullif(c->>'note',''));
    end if;
  end loop;

  if a is not distinct from b then return NEW; end if;
  if src is null then
    if claims is null or coalesce(claims->>'role','') <> 'authenticated' then return NEW; end if;  -- copies from Smart Moving are not a change by a person
    -- a page left open from before the customer's change must not put the old list back
    if crm_inv_num(NEW.estimate->>'inv_rev') < crm_inv_num(OLD.estimate->>'inv_rev') then
      raise exception 'The customer or the crew just changed this inventory. Reload the page to see their list, then make your change.'; end if;
    src := 'office'; select u.name into who from crm_users u where lower(u.email)=lower(coalesce(claims->>'email','')) limit 1;
  end if;

  if v_sid is not null and src='office' then
    select * into ex from crm_inventory_log where opp_id=NEW.id and sid=v_sid and source='office' and by_name is not distinct from who order by at desc limit 1; end if;
  d := crm_inv_diff(case when ex.id is not null then ex.rooms_before else b end, a);
  if jsonb_array_length(d)=0 then if ex.id is not null then delete from crm_inventory_log where id=ex.id; end if; return NEW; end if;
  t0 := crm_inv_tot(b); t1 := crm_inv_tot(a);
  if crm_inv_num(NEW.estimate->>'manual_vol')>0 then msg := 'The price uses a typed-in volume of '||crm_inv_txt(crm_inv_num(NEW.estimate->>'manual_vol'))||' cu ft, not this list.'; end if;
  if ex.id is not null then
    update crm_inventory_log set updated_at=now(), rooms_after=a, diff=d, items_after=t1.items, cuft_after=t1.cuft, vol_after=NEW.volume, total_after=NEW.est_total, lines_after=NEW.estimate#>'{calc,lines}', job_status=NEW.status, note=msg where id=ex.id;
  else
    insert into crm_inventory_log(opp_id,source,by_name,sid,job_status,rooms_before,rooms_after,diff,items_before,items_after,cuft_before,cuft_after,vol_before,vol_after,total_before,total_after,lines_before,lines_after,note)
    values (NEW.id,src,who,v_sid,NEW.status,coalesce(b,'[]'::jsonb),a,d,t0.items,t1.items,t0.cuft,t1.cuft,coalesce(crm_inv_opt(OLD.estimate#>>'{calc,vol}'),OLD.volume),NEW.volume,OLD.est_total,NEW.est_total,OLD.estimate#>'{calc,lines}',NEW.estimate#>'{calc,lines}',msg);
    if src in ('customer','crew') then
      perform crm_notify('inventory_changed', case src when 'crew' then 'Crew' else 'Customer' end||' changed the inventory: #'||NEW.quote_number||' '||coalesce(NEW.customer_name,''),
        crm_inv_txt(t0.cuft)||' to '||crm_inv_txt(t1.cuft)||' cu ft'||case when NEW.est_total is distinct from OLD.est_total then ', $'||to_char(coalesce(OLD.est_total,0),'FM999,990.00')||' to $'||to_char(NEW.est_total,'FM999,990.00') else ', price not changed' end, NEW.id, null, NEW.phone);
    end if;
  end if;
  return NEW;
end $function$;
revoke all on function public.crm_inventory_log_trg() from public, anon, authenticated;
drop trigger if exists crm_inventory_log on public.crm_opportunities;
create trigger crm_inventory_log after update of estimate, extra on public.crm_opportunities for each row
  when (old.estimate->'rooms' is distinct from new.estimate->'rooms' or old.extra->'crew_inventory' is distinct from new.extra->'crew_inventory')
  execute function public.crm_inventory_log_trg();

-- the Sales tab reads the history here
create or replace function public.crm_inventory_history(p jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if nullif(current_setting('request.jwt.claims', true),'') is null then raise exception 'Please sign in'; end if;
  perform crm_me();
  return coalesce((select jsonb_agg(to_jsonb(l) order by l.at desc) from (select * from crm_inventory_log where opp_id=(p->>'opp_id')::uuid order by at desc limit 200) l),'[]'::jsonb);
end $function$;
revoke all on function public.crm_inventory_history(jsonb) from public, anon;
grant execute on function public.crm_inventory_history(jsonb) to authenticated, service_role;

-- customer / mover inventory page. save = draft while they tap; submit = they pressed Save: goes on the job, is logged and re-rated
create or replace function public.crm_portal_inventory(token text, action text, p jsonb default '{}'::jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare r public.crm_opportunities; rooms jsonb; clean jsonb := '[]'::jsonb; rm jsonb; it jsonb; items jsonb; n_items numeric := 0; cu numeric := 0; q numeric; c numeric; nm text; rname text;
  prev jsonb; merged jsonb := '[]'::jsonb; x jsonb; est jsonb; who text; ci jsonb;
begin
  if token is null or token !~* '^[0-9a-f-]{36}$' then raise exception 'This link is not valid.'; end if;
  if action in ('save','submit') then select * into r from public.crm_opportunities where portal_token::text = lower(token) for update;
  else select * into r from public.crm_opportunities where portal_token::text = lower(token); end if;
  if not found then raise exception 'This link is not valid.'; end if;
  ci := r.extra->'customer_inventory';
  if action = 'get' then
    return jsonb_build_object(
      'quote_number', r.quote_number,
      'first_name', split_part(coalesce(r.customer_name,''),' ',1),
      'service_date', r.service_date,
      'open', r.status in ('lead','opportunity','booked'),
      'saved_at', ci->>'saved_at',
      -- a draft that was not sent yet comes back; otherwise the list that is on the job now
      'rooms', coalesce(case when ci->>'applied_at' is null or (ci->>'applied_at')::timestamptz < (ci->>'saved_at')::timestamptz then ci->'rooms' end,
        (select jsonb_agg(jsonb_build_object('name', y->>'name', 'items',
           coalesce((select jsonb_agg(jsonb_build_object('n', i->>'n', 'c', i->'c', 'q', i->'q')) from jsonb_array_elements(crm_inv_arr(y->'items')) i where crm_inv_num(i->>'q') > 0), '[]'::jsonb)))
         from jsonb_array_elements(crm_inv_arr(r.estimate->'rooms')) y),
        '[]'::jsonb));
  elsif action in ('save','submit') then
    if r.status not in ('lead','opportunity','booked') then raise exception 'This move is closed. Please call us to change your inventory.'; end if;
    rooms := p->'rooms';
    if rooms is null or jsonb_typeof(rooms) <> 'array' then raise exception 'Nothing to save.'; end if;
    if jsonb_array_length(rooms) > 40 then raise exception 'Too many rooms.'; end if;
    for rm in select * from jsonb_array_elements(rooms) loop
      items := '[]'::jsonb; rname := left(coalesce(nullif(btrim(rm->>'name'),''),'Room'), 60);
      for it in select * from jsonb_array_elements(crm_inv_arr(rm->'items')) limit 400 loop
        q := least(greatest(crm_inv_num(it->>'q'), 0), 999);
        c := least(greatest(crm_inv_num(it->>'c'), 0), 500);
        nm := left(btrim(coalesce(it->>'n','')), 120);
        if q > 0 and nm <> '' then
          if c = 0 then c := 5; end if;
          -- an item that is already on the job keeps the office's size for it
          select i into prev from jsonb_array_elements(crm_inv_arr(r.estimate->'rooms')) y, jsonb_array_elements(crm_inv_arr(y->'items')) i where y->>'name' = rname and i->>'n' = nm limit 1;
          if crm_inv_num(prev->>'c') > 0 then c := crm_inv_num(prev->>'c'); end if;
          items := items || jsonb_build_array(jsonb_build_object('n', nm, 'c', c, 'q', q) || case when (it->>'custom') = 'true' then '{"custom":true}'::jsonb else '{}'::jsonb end);
          n_items := n_items + q; cu := cu + q * c;
        end if;
      end loop;
      clean := clean || jsonb_build_array(jsonb_build_object('name', rname, 'items', items));
    end loop;
    ci := jsonb_build_object('rooms', clean, 'saved_at', now(), 'items', n_items, 'cuft', round(cu, 2), 'note', left(coalesce(p->>'note',''), 1000));
    if action = 'save' then
      update public.crm_opportunities set extra = coalesce(extra,'{}'::jsonb) || jsonb_build_object('customer_inventory', ci) where id = r.id;
      return jsonb_build_object('saved', true, 'items', n_items, 'cuft', round(cu, 2), 'saved_at', now());
    end if;

    if n_items = 0 then raise exception 'Add at least one item first.'; end if;
    who := left(btrim(coalesce(p->>'by','')), 60);
    -- keep what only the office knows about an item (weight, code, upstairs, packing, notes) and its "not going" items
    for rm in select * from jsonb_array_elements(clean) loop
      x := (select y from jsonb_array_elements(crm_inv_arr(r.estimate->'rooms')) y where y->>'name' = rm->>'name' limit 1);
      items := (select coalesce(jsonb_agg(coalesce((select o from jsonb_array_elements(crm_inv_arr(x->'items')) o where o->>'n' = i->>'n' limit 1),'{}'::jsonb) || i order by n),'[]'::jsonb) from jsonb_array_elements(rm->'items') with ordinality z(i,n))
        || (select coalesce(jsonb_agg(o),'[]'::jsonb) from jsonb_array_elements(crm_inv_arr(x->'items')) o where crm_inv_num(o->>'q') = 0 and crm_inv_num(o->>'ng') > 0);
      if jsonb_array_length(items) > 0 or x is not null then merged := merged || jsonb_build_array(coalesce(x,'{}'::jsonb) || jsonb_build_object('name', rm->>'name', 'items', items)); end if;
    end loop;
    if jsonb_array_length(crm_inv_diff(r.estimate->'rooms', merged)) = 0 then   -- same list: nothing to log or re-rate
      update public.crm_opportunities set extra = coalesce(extra,'{}'::jsonb) || jsonb_build_object('customer_inventory', ci || jsonb_build_object('applied_at', now())) where id = r.id;
      return jsonb_build_object('saved', true, 'changed', false, 'items', n_items, 'cuft', round(cu, 2), 'saved_at', now());
    end if;
    x := public.crm_inv_rerate(r, merged);
    est := (x->'estimate') || jsonb_build_object('inv_rev', crm_inv_num(r.estimate->>'inv_rev') + 1, 'inv_sid', null);
    if est->>'src' = 'sm' then est := est || jsonb_build_object('src','crm','crm_edited_at', now()); end if;
    perform set_config('crm.inv_src', case when who <> '' then 'crew' else 'customer' end, true), set_config('crm.inv_by', coalesce(nullif(who,''), r.customer_name, ''), true);
    update public.crm_opportunities set
       estimate = est, volume = (x->>'vol')::numeric,
       est_total = coalesce((x->>'total')::numeric, est_total), crew = coalesce((x->>'men')::numeric::int, crew), trucks = coalesce((x->>'trucks')::numeric::int, trucks), est_hours = coalesce((x->>'hours')::numeric, est_hours),
       extra = coalesce(extra,'{}'::jsonb) || jsonb_build_object('customer_inventory', ci || jsonb_build_object('applied_at', now()), 'inv_backup', jsonb_build_object('at', now(), 'rooms', crm_inv_arr(r.estimate->'rooms'))),
       updated_at = now()
     where id = r.id;
    perform set_config('crm.inv_src', '', true), set_config('crm.inv_by', '', true);
    return jsonb_build_object('saved', true, 'changed', true, 'items', n_items, 'cuft', round(cu, 2), 'saved_at', now());
  end if;
  raise exception 'Unknown action.';
end $function$;
revoke all on function public.crm_portal_inventory(text,text,jsonb) from public;
grant execute on function public.crm_portal_inventory(text,text,jsonb) to anon, authenticated, service_role;
