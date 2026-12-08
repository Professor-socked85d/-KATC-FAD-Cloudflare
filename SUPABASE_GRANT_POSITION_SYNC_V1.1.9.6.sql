-- KATC V1.1.9.6: 편제표 기반 보직/부서 수뇌부 직책 + 상급 조직 직책 차단
-- V1.1.9.5의 육군 수뇌부 분리 기능을 유지하며, 조직별 수뇌부 직책을 해당 조직의 편제표에 한정합니다.
-- 이 스크립트는 katc_v24_apply_legacy 전체 함수 정의를 교체하므로, 실행 전 Supabase 백업을 권장합니다.
-- 조직 권한은 기존대로 즉시 부여하고, 조직별 직책의 인사 변경은 기존 결재 절차를 거칩니다.
-- 육군 수뇌부 직책은 전군 공통 권한의 부가 정보로 katc_grants.position_name에 저장합니다.

ALTER TABLE public.katc_grants ADD COLUMN IF NOT EXISTS position_name text;

ALTER TABLE public.katc_positions
 ADD COLUMN IF NOT EXISTS is_command_position boolean NOT NULL DEFAULT false;

ALTER TABLE public.katc_grants
 DROP CONSTRAINT IF EXISTS katc_grants_position_name_check;
ALTER TABLE public.katc_grants
 ADD CONSTRAINT katc_grants_position_name_check
 CHECK (
  position_name IS NULL
  OR (role='army_command' AND unit_id IS NULL AND position_name IN (
   '대통령','국무총리','국방부 장관','국방부 차관',
   '육군참모총장','육군참모차장','육군주임원사'
  ))
  OR (role IN ('unit_command','department_command') AND unit_id IS NOT NULL AND btrim(position_name)<>'')
 );

-- Current-org-chart command positions only. Entries include charted vacant slots.
-- Positions not listed in this mapping are deliberately not selectable as command posts.
DO $$
DECLARE item record; org_id uuid;
BEGIN
 UPDATE public.katc_positions SET is_command_position=false WHERE is_command_position;
 FOR item IN
  SELECT * FROM (VALUES
   ('president','비서실장'),
   ('president','정책실장'),
   ('hq-inspect','감찰실장'),
   ('hq-hr','인사참모부장'),
   ('hq-legal','법무실장'),
   ('swc-707','특수임무단장'),
   ('swc-707','부단장'),
   ('swc-707','주임원사'),
   ('swc-707-hr','인사과장'),
   ('swc-707-ops','작전과장'),
   ('swc-707-alpha','알파팀장'),
   ('swc-707-bravo','브라보팀장'),
   ('swc-707-charlie','찰리팀장'),
   ('3id','사단장'),
   ('3id','부사단장'),
   ('3id','사단참모장'),
   ('3id','사단주임원사'),
   ('3id-18','여단장'),
   ('3id-18','부여단장'),
   ('3id-18','여단참모장'),
   ('3id-18','여단주임원사'),
   ('3id-18-1','대대장'),
   ('3id-18-1','부대대장'),
   ('3id-18-1','대대주임원사'),
   ('3id-18-2','대대장'),
   ('3id-18-2','부대대장'),
   ('3id-18-2','대대주임원사'),
   ('3id-18-1-hr','인사과장'),
   ('3id-18-2-hr','인사과장'),
   ('1ab','여단장'),
   ('1ab','부여단장'),
   ('1ab','여단참모장'),
   ('1ab','여단주임원사'),
   ('1ab-19','대대장'),
   ('1ab-19','부대대장'),
   ('1ab-19','대대주임원사'),
   ('1ab-105','대대장'),
   ('1ab-105','부대대장'),
   ('1ab-105','대대주임원사'),
   ('1ab-19-1','중대장'),
   ('1ab-19-1','행정보급관'),
   ('1ab-19-2','중대장'),
   ('1ab-19-2','행정보급관'),
   ('1ab-105-3','중대장'),
   ('1ab-105-3','행정보급관'),
   ('1ab-105-4','중대장'),
   ('1ab-105-4','행정보급관'),
   ('fad-command','외무부장'),
   ('fad-command','외무차장'),
   ('fad-command','외무비서관'),
   ('fad-embassy','수석대사'),
   ('fad-embassy','대사'),
   ('milcourt','군사법원장'),
   ('5corps','군단장'),
   ('5corps','부군단장'),
   ('5corps','주임원사'),
   ('mp','군사경찰실장'),
   ('mp','군사경찰차장'),
   ('mp','군사경찰 주임원사'),
   ('mp-invest-central','중앙수사대장'),
   ('mp-invest-central','부대장'),
   ('mp-invest-central','주임'),
   ('mp-invest','과장'),
   ('mp-invest','계장'),
   ('mp-invest-cyber','과장'),
   ('mp-invest-cyber','계장'),
   ('mp-invest-plan','과장'),
   ('mp-invest-plan','계장'),
   ('mp-invest-guide','과장'),
   ('mp-invest-guide','계장'),
   ('mp-hr','인사과장'),
   ('mp-hr','계장'),
   ('mp-1','대대장'),
   ('mp-1','부대대장'),
   ('mp-1','대대주임'),
   ('mp-special','대대장'),
   ('mp-special','부대대장'),
   ('mp-special','대대주임'),
   ('mp-1-1','중대장'),
   ('mp-1-1','부중대장'),
   ('mp-1-2','중대장'),
   ('mp-1-2','부중대장'),
   ('mp-special-co1','중대장'),
   ('mp-special-co1','부중대장'),
   ('mp-special-co2','중대장'),
   ('mp-special-co2','부중대장')
  ) AS chart(code, position_name)
 LOOP
  SELECT id INTO org_id FROM public.katc_units WHERE code=item.code AND active;
  IF org_id IS NULL THEN
   RAISE EXCEPTION '편제 수뇌부 직책을 등록할 조직을 찾을 수 없습니다: %', item.code;
  END IF;
  UPDATE public.katc_positions
   SET is_command_position=true, active=true
   WHERE unit_id=org_id AND lower(btrim(name))=lower(btrim(item.position_name));
  IF NOT FOUND THEN
   INSERT INTO public.katc_positions(unit_id,category,name,active,is_command_position)
   VALUES(org_id,'장교',item.position_name,true,true);
  END IF;
 END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS katc_positions_command_lookup_idx
 ON public.katc_positions(unit_id,is_command_position,active);


CREATE OR REPLACE FUNCTION public.katc_v24_apply_legacy(actor uuid, action text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare p public.portal_profiles%rowtype; r public.katc_personnel%rowtype; u uuid; rid uuid; result jsonb; g_role text; other uuid; postrow public.katc_posts%rowtype; pos public.katc_positions%rowtype; oldunit public.katc_units%rowtype; grantrow public.katc_grants%rowtype; photo public.katc_gallery%rowtype; doc public.katc_workdocs%rowtype; before_person jsonb; ticket public.katc_tickets%rowtype; help_read boolean; help_manage boolean; help_audit boolean; clean jsonb; plan jsonb; target_username text; match_count integer; report_id uuid; report_reason text; leadership_position text;
begin
 -- Serialize draft mutations and permission decisions in this RPC.
 perform pg_advisory_xact_lock(734202601);
 select * into p from public.portal_profiles where id=actor and enabled for share;
 if not found then raise exception 'access denied' using errcode='42501'; end if;
 perform set_config('katc.actor',actor::text,true);
 help_read:=public.katc_help_access(actor,'read'); help_manage:=public.katc_help_access(actor,'manage'); help_audit:=public.katc_help_access(actor,'audit');
 if action='overview' then
  return jsonb_build_object('user',p.username,'admin',public.katc_allowed(actor,'admin',null),'organization',public.katc_allowed(actor,'organization',null),'law_manage',public.katc_allowed(actor,'law_manage',null),'account_manage',public.katc_allowed(actor,'account_manage',null),
   'can_grant',public.katc_allowed(actor,'admin',null) or public.katc_delegate(actor,'help_counselor',null) or exists(select 1 from public.katc_units z where public.katc_delegate(actor,'personnel',z.id)),
   'global_grants',coalesce((select jsonb_agg(role) from unnest(array['army_command','help_center_head','help_counselor','legal_head']) role where public.katc_delegate(actor,role,null)),'[]'::jsonb),
   'help_read',help_read,'help_manage',help_manage,'help_audit',help_audit,
   'units',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'code',x.code,'parent_id',x.parent_id,'command_parent_id',x.command_parent_id,'kind',x.kind,'introduction',x.introduction,'personnel',public.katc_allowed(actor,'personnel',x.id),'personnel_read',public.katc_allowed(actor,'personnel_read',x.id),'content',public.katc_allowed(actor,'content',x.id),'gallery',x.parent_id is null and public.katc_allowed(actor,'gallery',x.id),'organization',public.katc_allowed(actor,'organization',x.id),'tree_edit',public.katc_allowed(actor,'organization_tree',x.id),'positions',public.katc_allowed(actor,'positions',x.id),'delegate',public.katc_delegate(actor,'personnel',x.id),'grant_roles',coalesce((select jsonb_agg(role) from unnest(array['unit_command','department_command','personnel']) role where public.katc_delegate(actor,role,x.id)),'[]'::jsonb)) order by x.name) from public.katc_units x where x.active),'[]'::jsonb));
 elsif action='positions_list' then
  u=(payload->>'unit_id')::uuid;
  if not (public.katc_allowed(actor,'personnel_read',u) or public.katc_allowed(actor,'positions',u) or public.katc_delegate(actor,'unit_command',u) or public.katc_delegate(actor,'department_command',u) or public.katc_delegate(actor,'personnel',u)) then raise exception 'access denied' using errcode='42501'; end if;
  IF coalesce(payload->>'grant_role','') IN ('unit_command','department_command') THEN
   IF u IS NULL OR NOT EXISTS(
    SELECT 1 FROM public.katc_units z WHERE z.id=u AND z.active
     AND ((payload->>'grant_role'='unit_command' AND z.kind='unit')
       OR (payload->>'grant_role'='department_command' AND z.kind='department'))
   ) THEN RAISE EXCEPTION '수뇌부 권한 종류와 담당 조직이 일치하지 않습니다.' USING errcode='22023'; END IF;
   RETURN coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.category,x.name)
    FROM public.katc_positions x
    WHERE x.active AND x.unit_id=u AND x.is_command_position),'[]'::jsonb);
  END IF;
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.category,x.name)
   FROM public.katc_positions x
   WHERE x.active AND (x.unit_id IS NULL OR x.unit_id=u OR x.unit_id=public.katc_root(u))),'[]'::jsonb);
 elsif action='position_add' then
  u=(payload->>'unit_id')::uuid;
  if u is null or public.katc_root(u) is null or not public.katc_allowed(actor,'positions',u) then raise exception 'access denied' using errcode='42501'; end if;
  insert into public.katc_positions(unit_id,category,name) values(u,payload->>'category',left(trim(payload->>'name'),100)) returning id into rid;
  insert into public.portal_audit(actor,action,target) values(p.username,action,rid::text); return jsonb_build_object('ok',true);
 elsif action='membership_list' then
  if not public.katc_allowed(actor,'account_manage',null) then raise exception 'access denied' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('username',pr.username,'unit_id',m.unit_id)) from public.katc_memberships m join public.portal_profiles pr on pr.id=m.user_id),'[]'::jsonb);
 elsif action in ('membership_add','membership_remove') then
  if not public.katc_allowed(actor,'account_manage',null) then raise exception 'access denied' using errcode='42501'; end if;
  select id into other from public.portal_profiles where username=payload->>'username' and enabled and role<>'owner';
  u=(payload->>'unit_id')::uuid;
  if other is null or public.katc_root(u) is null then raise exception 'invalid membership' using errcode='22023'; end if;
  if action='membership_add' then insert into public.katc_memberships values(other,u) on conflict do nothing;
  else delete from public.katc_memberships where user_id=other and unit_id=u; end if;
  insert into public.portal_audit(actor,action,target) values(p.username,action,other::text||':'||u::text); return jsonb_build_object('ok',true);
 elsif action='fad_check' then
  return to_jsonb(exists(select 1 from public.katc_units where code='fad' and active and public.katc_allowed(actor,'fad',id)));
 elsif action='personnel_list' then
  u=(payload->>'unit_id')::uuid;
  if not public.katc_allowed(actor,'personnel_read',u) then raise exception 'access denied' using errcode='42501'; end if;
  insert into public.portal_audit(actor,action,target) values(p.username,action,u::text);
  return coalesce((select jsonb_agg(case when public.katc_allowed(actor,'personnel',u) then to_jsonb(x)-'account_id' else jsonb_build_object('nickname',x.nickname,'rank_name',x.rank_name,'position_name',x.position_name,'unit_id',x.unit_id,'status',x.status) end order by x.nickname,x.id) from public.katc_personnel x where x.unit_id=u and not x.archived),'[]'::jsonb);
 elsif action in ('personnel_save','personnel_archive') then
  u=(payload->>'unit_id')::uuid; rid=nullif(payload->>'id','')::uuid;
  if u is null or not exists(select 1 from public.katc_units where id=u and active) or not public.katc_allowed(actor,'personnel',u) then raise exception 'access denied' using errcode='42501'; end if;
  if rid is not null then
   select * into r from public.katc_personnel where id=rid and not archived for update;
   if not found or not public.katc_allowed(actor,'personnel',r.unit_id) then raise exception 'access denied' using errcode='42501'; end if;
   before_person:=to_jsonb(r);
   if r.version is distinct from (payload->>'version')::integer then raise exception 'version conflict' using errcode='40001'; end if;
  end if;
  if action='personnel_save' then
   select * into pos from public.katc_positions x where x.id=(payload->>'position_id')::uuid and x.active and (x.unit_id is null or x.unit_id=u or x.unit_id=public.katc_root(u));
   if not found then raise exception 'invalid position' using errcode='22023'; end if;
  end if;
  if action='personnel_archive' then
   if rid is null or r.unit_id<>u or not public.katc_allowed(actor,'admin',null) then raise exception 'access denied' using errcode='42501'; end if;
   update public.katc_personnel set archived=true,version=version+1,updated_at=now() where id=rid returning * into r;
  elsif rid is null then
   insert into public.katc_personnel(unit_id,nickname,rank_name,position_name,position_id,status) values(u,left(trim(payload->>'nickname'),100),left(coalesce(payload->>'rank_name',''),100),pos.name,pos.id,coalesce(payload->>'status','active')) returning * into r;
  else
   update public.katc_personnel set unit_id=u,nickname=left(trim(payload->>'nickname'),100),rank_name=left(coalesce(payload->>'rank_name',''),100),position_name=pos.name,position_id=pos.id,status=coalesce(payload->>'status','active'),version=version+1,updated_at=now() where id=rid returning * into r;
  end if;
  insert into public.katc_personnel_events(person_id,actor_name,event,old_record,new_record) values(r.id,p.username,action,before_person,to_jsonb(r));
  insert into public.portal_audit(actor,action,target) values(p.username,action,r.id::text);
  return to_jsonb(r);
 elsif action='grant_list' then
  if not (public.katc_allowed(actor,'admin',null) or public.katc_delegate(actor,'help_counselor',null) or exists(select 1 from public.katc_units z where public.katc_delegate(actor,'personnel',z.id))) then raise exception 'access denied' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'username',pr.username,'role',g.role,'unit_id',g.unit_id,'position_name',g.position_name,'descendants',g.descendants,'expires_at',g.expires_at)) from public.katc_grants g join public.portal_profiles pr on pr.id=g.user_id where pr.role<>'owner' and pr.username<>'admin' and public.katc_delegate(actor,g.role,g.unit_id)),'[]'::jsonb);
 elsif action in ('grant_add','grant_remove') then
  if action='grant_add' then
   select id into other from public.portal_profiles where username=lower(trim(payload->>'username')) and enabled and role<>'owner' and id<>actor;
   if other is null then raise exception 'invalid account' using errcode='22023'; end if;
   u=nullif(payload->>'unit_id','')::uuid; g_role=payload->>'role';
   if g_role IN ('unit_command','department_command') AND u IS NULL THEN
    RAISE EXCEPTION '보직 및 부서 수뇌부 권한은 담당 조직을 지정해야 합니다.' USING errcode='22023';
   END IF;
   if not public.katc_delegate(actor,g_role,u) then raise exception 'access denied' using errcode='42501'; end if;
   if nullif(payload->>'expires_at','') is not null and ((payload->>'expires_at')::timestamptz<=clock_timestamp() or (payload->>'expires_at')::timestamptz>clock_timestamp()+interval '90 days') then raise exception 'invalid expiry' using errcode='22023'; end if;
   report_id:=null;
   leadership_position:=null;
   if g_role='army_command' then
    if u is not null then raise exception '육군 수뇌부 권한은 전군 공통 범위로만 부여할 수 있습니다.' using errcode='22023'; end if;
    leadership_position:=nullif(btrim(payload->>'position_name'),'');
    if leadership_position is null or leadership_position not in ('대통령','국무총리','국방부 장관','국방부 차관','육군참모총장','육군참모차장','육군주임원사') then raise exception '육군 수뇌부 직책을 선택해야 합니다.' using errcode='22023'; end if;
    if nullif(payload->>'position_id','') is not null then raise exception '육군 수뇌부 직책은 전용 직책 선택란에서 지정하세요.' using errcode='22023'; end if;
   elsif nullif(payload->>'position_name','') is not null then
    raise exception '육군 수뇌부 직책은 육군 수뇌부 권한에만 지정할 수 있습니다.' using errcode='22023';
   end if;
   -- Unit-scoped grants also submit the selected personnel position through the existing HR approval workflow.
   if u is not null then
    if nullif(payload->>'position_id','') is null then raise exception '직책을 선택해야 합니다.' using errcode='22023'; end if;
    IF g_role IN ('unit_command','department_command') THEN
     IF NOT EXISTS(
      SELECT 1 FROM public.katc_units z WHERE z.id=u AND z.active
       AND ((g_role='unit_command' AND z.kind='unit')
         OR (g_role='department_command' AND z.kind='department'))
     ) THEN RAISE EXCEPTION '수뇌부 권한 종류와 담당 조직이 일치하지 않습니다.' USING errcode='22023'; END IF;
     SELECT * INTO pos FROM public.katc_positions x
      WHERE x.id=(payload->>'position_id')::uuid AND x.active
       AND x.unit_id=u AND x.is_command_position;
     IF NOT FOUND THEN RAISE EXCEPTION '선택한 직책은 해당 조직의 편제표에 등록된 수뇌부 직책이 아닙니다.' USING errcode='22023'; END IF;
     IF btrim(pos.name) IN ('국군통수권자','대통령','국무총리','국방부 장관','국방부 차관','육군참모총장','육군참모차장','육군주임원사') THEN
      RAISE EXCEPTION '국가 및 육군 최고 수뇌부 직책은 육군 수뇌부 권한에서만 지정할 수 있습니다.' USING errcode='22023';
     END IF;
     leadership_position:=pos.name;
    ELSE
     SELECT * INTO pos FROM public.katc_positions x
      WHERE x.id=(payload->>'position_id')::uuid AND x.active
       AND (x.unit_id IS NULL OR x.unit_id=u OR x.unit_id=public.katc_root(u));
     IF NOT FOUND THEN RAISE EXCEPTION '선택한 조직에서 사용할 수 없는 직책입니다.' USING errcode='22023'; END IF;
    END IF;
    select username into target_username from public.portal_profiles where id=other and enabled;
    select count(*) into match_count from public.katc_personnel q where q.unit_id=u and not q.archived and lower(trim(q.nickname))=lower(trim(target_username));
    if match_count>1 then raise exception '동일 조직에 같은 닉네임의 인사기록이 여러 건 있습니다. 인사 시트에서 중복 기록을 먼저 정리하세요.' using errcode='23505'; end if;
    if match_count=1 then
     select * into r from public.katc_personnel q where q.unit_id=u and not q.archived and lower(trim(q.nickname))=lower(trim(target_username)) for update;
     if r.position_id is distinct from pos.id or r.position_name is distinct from pos.name then
      clean:=jsonb_build_object('unit_id',u,'id',r.id,'version',r.version,'nickname',r.nickname,'rank_name',coalesce(r.rank_name,''),'position_id',pos.id,'status',coalesce(r.status,'active'));
     else
      clean:=null;
     end if;
    else
     clean:=jsonb_build_object('unit_id',u,'id',null,'version',null,'nickname',target_username,'rank_name','','position_id',pos.id,'status','active');
    end if;
    if clean is not null then
     if exists(select 1 from public.katc_v24_reports a where a.state='pending' and ((nullif(clean->>'id','') is not null and a.payload->>'id'=clean->>'id') or lower(a.payload->>'nickname')=lower(clean->>'nickname'))) then raise exception '해당 인원에 대한 인사보고가 이미 결재 대기 중입니다. 기존 보고를 먼저 확인하세요.' using errcode='23505'; end if;
     plan:=public.katc_v24_plan(actor,clean);
     report_reason:='권한 부여와 연계된 직책 등록 또는 변경';
     insert into public.katc_v24_reports(author,author_name,payload,before_data,source_unit,dest_unit,level,scope_unit,reason)
      values(actor,p.username,clean||jsonb_build_object('position_name',plan->>'position'),case when plan->'before'='null'::jsonb then null else plan->'before' end,(plan->>'source')::uuid,(plan->>'dest')::uuid,(plan->>'level')::integer,(plan->>'scope')::uuid,report_reason)
      returning id into report_id;
    end if;
   elsif nullif(payload->>'position_id','') is not null then
    raise exception '전군·헬프콜 공통 권한에는 인사 직책을 연결할 수 없습니다.' using errcode='22023';
   end if;
   delete from public.katc_grants where user_id=other and role=g_role and unit_id is not distinct from u and expires_at<=clock_timestamp();
   insert into public.katc_grants(user_id,role,unit_id,descendants,expires_at,position_name)
    values(other,g_role,u,g_role='unit_command',nullif(payload->>'expires_at','')::timestamptz,
     CASE WHEN g_role IN ('army_command','unit_command','department_command') THEN leadership_position ELSE NULL END)
    returning id into rid;
  else
   select * into grantrow from public.katc_grants where id=(payload->>'id')::uuid for update;
   if not found or exists(select 1 from public.portal_profiles z where z.id=grantrow.user_id and (z.role='owner' or z.username='admin')) or not public.katc_delegate(actor,grantrow.role,grantrow.unit_id) then raise exception 'access denied' using errcode='42501'; end if;
   delete from public.katc_grants where id=grantrow.id returning id,user_id into rid,other;
   -- A removed or disabled counselor cannot gain access through an old assignment.
   if grantrow.role in ('army_command','help_center_head','help_counselor') and not public.katc_help_access(other,'read') then
    insert into public.katc_ticket_events(ticket_id,actor_name,event,detail) select id,p.username,'unassign','상담 권한 회수' from public.katc_tickets where assigned_to=other;
    update public.katc_tickets set assigned_to=null,version=version+1,updated_at=now() where assigned_to=other;
   end if;
  end if;
  delete from public.portal_sessions where user_id=other;
  insert into public.portal_audit(actor,action,target) values(p.username,action,rid::text);
  return jsonb_strip_nulls(jsonb_build_object('ok',true,'personnel_report_state',case when report_id is not null then 'pending' else null end,'personnel_report_id',report_id));
 elsif action='unit_save' then
  rid=nullif(payload->>'id','')::uuid; u=nullif(payload->>'parent_id','')::uuid;
  if u is not null and public.katc_root(u) is null then raise exception 'invalid parent' using errcode='22023'; end if;
  if rid is null then
   if not public.katc_allowed(actor,'organization_tree',u) then raise exception 'access denied' using errcode='42501'; end if;
   insert into public.katc_units(code,name,parent_id,kind,introduction) values(gen_random_uuid()::text,left(trim(payload->>'name'),100),u,case when u is null then 'unit' else 'department' end,left(coalesce(payload->>'introduction',''),5000)) returning id into rid;
  else
   select * into oldunit from public.katc_units where id=rid and active for update;
   if not found or not public.katc_allowed(actor,'organization',rid) then raise exception 'access denied' using errcode='42501'; end if;
   if oldunit.parent_id is distinct from u then
    if not (public.katc_allowed(actor,'organization_tree',rid) and public.katc_allowed(actor,'organization_tree',u)) then raise exception 'access denied' using errcode='42501'; end if;
    -- Keep root/dept kind immutable. Cross-root moves would change inherited access; require a separate reviewed migration.
    if oldunit.kind='unit' or u is null or public.katc_root(rid) is distinct from public.katc_root(u) then raise exception 'cross-root move requires review' using errcode='22023'; end if;
    if exists(with recursive a(id) as (select u union select x.parent_id from public.katc_units x join a on x.id=a.id where x.parent_id is not null) select 1 from a where id=rid) then raise exception 'cyclic hierarchy' using errcode='22023'; end if;
   end if;
   update public.katc_units set name=left(trim(payload->>'name'),100),parent_id=u,introduction=left(coalesce(payload->>'introduction',oldunit.introduction),5000) where id=rid;
  end if;
  insert into public.portal_audit(actor,action,target) values(p.username,action,rid::text); return jsonb_build_object('ok',true);
 elsif action='post_list' then
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from public.katc_posts x where not x.archived and (x.unit_id is null or public.katc_root(x.unit_id) is not null) and (x.visibility='public' or public.katc_allowed(actor,'content',x.unit_id) or (x.category in ('notice','news') and (public.katc_allowed(actor,'personnel_read',x.unit_id) or (x.unit_id is null and exists(select 1 from public.katc_memberships m where m.user_id=actor and public.katc_root(m.unit_id) is not null)))))),'[]'::jsonb);
 elsif action in ('post_save','post_archive') then
  u=nullif(payload->>'unit_id','')::uuid; rid=nullif(payload->>'id','')::uuid;
  if not public.katc_allowed(actor,'content',u) then raise exception 'access denied' using errcode='42501'; end if;
  if rid is not null then
   select * into postrow from public.katc_posts where id=rid and not archived for update;
   if not found or not public.katc_allowed(actor,'content',postrow.unit_id) or postrow.unit_id is distinct from u then raise exception 'access denied' using errcode='42501'; end if;
   if postrow.version is distinct from (payload->>'version')::integer then raise exception 'version conflict' using errcode='40001'; end if;
   if postrow.category not in ('notice','news') and not public.katc_allowed(actor,'organization',null) then raise exception 'access denied' using errcode='42501'; end if;
  end if;
  if action='post_archive' then
   if rid is null then raise exception 'invalid post' using errcode='22023'; end if;
   update public.katc_posts set archived=true,version=version+1 where id=rid;
  else
   if payload->>'category' not in ('notice','news') and not public.katc_allowed(actor,'organization',null) then raise exception 'access denied' using errcode='42501'; end if;
   if coalesce(payload->>'visibility','internal')='public' and not public.katc_allowed(actor,'organization',null) and not (u is not null and public.katc_allowed(actor,'gallery',public.katc_root(u)) and payload->>'category' in ('notice','news')) then raise exception 'access denied' using errcode='42501'; end if;
   if rid is null then insert into public.katc_posts(unit_id,category,title,body,visibility) values(u,payload->>'category',left(trim(payload->>'title'),200),left(payload->>'body',10000),coalesce(payload->>'visibility','internal')) returning id into rid;
   else update public.katc_posts set category=payload->>'category',title=left(trim(payload->>'title'),200),body=left(payload->>'body',10000),visibility=coalesce(payload->>'visibility','internal'),version=version+1 where id=rid; end if;
  end if;
  insert into public.portal_audit(actor,action,target) values(p.username,action,rid::text); return jsonb_build_object('ok',true);
 elsif action='gallery_list' then
  return coalesce((select jsonb_agg(to_jsonb(x)-'image_data' order by x.created_at desc) from public.katc_gallery x where public.katc_allowed(actor,'gallery',x.unit_id) and public.katc_root(x.unit_id)=x.unit_id),'[]'::jsonb);
 elsif action in ('gallery_save','gallery_archive','gallery_restore') then
  u=(payload->>'unit_id')::uuid; rid=nullif(payload->>'id','')::uuid;
  if u is null or public.katc_root(u) is distinct from u or not public.katc_allowed(actor,'gallery',u) then raise exception 'access denied' using errcode='42501'; end if;
  if rid is not null then
   select * into photo from public.katc_gallery where id=rid for update;
   if not found or photo.unit_id<>u then raise exception 'access denied' using errcode='42501'; end if;
   if photo.version is distinct from (payload->>'version')::integer then raise exception 'version conflict' using errcode='40001'; end if;
  end if;
  if action='gallery_save' then
   if rid is null then
    if not (payload ? 'image') then raise exception 'image required' using errcode='22023'; end if;
    if (select count(*) from public.katc_gallery where unit_id=u)>=300 then raise exception 'gallery quota' using errcode='22023'; end if;
    insert into public.katc_gallery(unit_id,title,caption,activity_date,mime,image_data,published) values(u,left(trim(payload->>'title'),160),left(coalesce(payload->>'caption',''),2000),nullif(payload->>'activity_date','')::date,'image/jpeg',decode(payload->>'image','base64'),coalesce((payload->>'published')::boolean,false)) returning id into rid;
   else
    if photo.archived then raise exception 'restore first' using errcode='22023'; end if;
    update public.katc_gallery set title=left(trim(payload->>'title'),160),caption=left(coalesce(payload->>'caption',''),2000),activity_date=nullif(payload->>'activity_date','')::date,published=coalesce((payload->>'published')::boolean,false),image_data=case when payload ? 'image' then decode(payload->>'image','base64') else image_data end,version=version+1 where id=rid;
   end if;
   if not exists(select 1 from public.katc_gallery where id=rid and substring(image_data from 1 for 3)=decode('ffd8ff','hex') and substring(image_data from octet_length(image_data)-1 for 2)=decode('ffd9','hex')) then raise exception 'invalid JPEG' using errcode='22023'; end if;
  else
   if rid is null then raise exception 'invalid photo' using errcode='22023'; end if;
   update public.katc_gallery set archived=(action='gallery_archive'),published=false,version=version+1 where id=rid;
  end if;
  insert into public.portal_audit(actor,action,target) values(p.username,action,rid::text); return jsonb_build_object('ok',true,'id',rid);
 elsif action='gallery_image_private' then
  rid=(payload->>'id')::uuid; select * into photo from public.katc_gallery where id=rid;
  if not found or not public.katc_allowed(actor,'gallery',photo.unit_id) then raise exception 'access denied' using errcode='42501'; end if;
  return jsonb_build_object('image',encode(photo.image_data,'base64'));
 elsif action='personnel_history' then
  rid=(payload->>'id')::uuid; select * into r from public.katc_personnel where id=rid;
  if not found or not public.katc_allowed(actor,'personnel',r.unit_id) then raise exception 'access denied' using errcode='42501'; end if;
  insert into public.portal_audit(actor,action,target) values(p.username,action,rid::text);
  return coalesce((select jsonb_agg(jsonb_build_object('event',e.event,'actor_name',e.actor_name,'created_at',e.created_at,'old_record',case when public.katc_allowed(actor,'personnel',(e.old_record->>'unit_id')::uuid) then e.old_record-'account_id' else null end,'new_record',case when public.katc_allowed(actor,'personnel',(e.new_record->>'unit_id')::uuid) then e.new_record-'account_id' else null end) order by e.id desc) from public.katc_personnel_events e where person_id=rid and (public.katc_allowed(actor,'personnel',(e.old_record->>'unit_id')::uuid) and e.old_record is not null or public.katc_allowed(actor,'personnel',(e.new_record->>'unit_id')::uuid) and e.new_record is not null)),'[]'::jsonb);
 elsif action='doc_list' then
  return coalesce((select jsonb_agg(to_jsonb(x)||jsonb_build_object('author_name',pr.username,'can_review',public.katc_allowed(actor,'content',x.unit_id) and x.author<>actor) order by x.updated_at desc) from public.katc_workdocs x join public.portal_profiles pr on pr.id=x.author where ((x.author=actor and public.katc_allowed(actor,'personnel_read',x.unit_id)) or public.katc_allowed(actor,'content',x.unit_id)) and public.katc_root(x.unit_id) is not null),'[]'::jsonb);
 elsif action in ('doc_save','doc_submit','doc_review') then
  u=(payload->>'unit_id')::uuid; rid=nullif(payload->>'id','')::uuid;
  if u is null or public.katc_root(u) is null then raise exception 'invalid unit' using errcode='22023'; end if;
  if rid is not null then
   select * into doc from public.katc_workdocs where id=rid for update;
   if not found or doc.unit_id<>u or (doc.author<>actor and not public.katc_allowed(actor,'content',u)) then raise exception 'access denied' using errcode='42501'; end if;
   if doc.version is distinct from (payload->>'version')::integer then raise exception 'version conflict' using errcode='40001'; end if;
  end if;
  if action='doc_review' then
   if rid is null or doc.state<>'submitted' or doc.author=actor or not public.katc_allowed(actor,'content',u) or payload->>'state' not in ('approved','rejected') then raise exception 'access denied' using errcode='42501'; end if;
   update public.katc_workdocs set state=payload->>'state',review_note=left(coalesce(payload->>'review_note',''),2000),reviewer=actor,version=version+1,updated_at=now() where id=rid;
  else
   if not public.katc_allowed(actor,'personnel_read',u) or (rid is not null and (doc.author<>actor or doc.state not in ('draft','rejected'))) then raise exception 'access denied' using errcode='42501'; end if;
   if action='doc_submit' then
    if rid is null then raise exception 'save first' using errcode='22023'; end if;
    update public.katc_workdocs set state='submitted',version=version+1,updated_at=now() where id=rid;
   elsif rid is null then
    insert into public.katc_workdocs(unit_id,author,title,body) values(u,actor,left(trim(payload->>'title'),200),left(trim(payload->>'body'),20000)) returning id into rid;
   else update public.katc_workdocs set title=left(trim(payload->>'title'),200),body=left(trim(payload->>'body'),20000),state='draft',version=version+1,updated_at=now() where id=rid; end if;
  end if;
  insert into public.portal_audit(actor,action,target) values(p.username,action,rid::text); return jsonb_build_object('ok',true,'id',rid);
 elsif action='ticket_settings' then
  return (select to_jsonb(x)-'id' from public.katc_help_settings x where id=1);
 elsif action='ticket_settings_save' then
  if not public.katc_help_access(actor,'settings') then raise exception 'access denied' using errcode='42501'; end if;
  update public.katc_help_settings set accepting=coalesce((payload->>'accepting')::boolean,accepting),notice=left(coalesce(payload->>'notice',notice),2000) where id=1;
  insert into public.portal_audit(actor,action,target) values(p.username,action,'help center'); return jsonb_build_object('ok',true);
 elsif action='ticket_create' then
  if not (select accepting from public.katc_help_settings where id=1) and not help_manage then raise exception 'intake paused' using errcode='42501'; end if;
  insert into public.katc_tickets(requester,category,title,body) values(actor,payload->>'category',left(trim(payload->>'title'),200),left(trim(payload->>'body'),5000)) returning id into rid;
  insert into public.katc_ticket_events(ticket_id,actor_name,event) values(rid,p.username,action);
  insert into public.portal_audit(actor,action,target) values(p.username,action,rid::text); return jsonb_build_object('ok',true,'id',rid);
 elsif action='ticket_list' then
  if help_read then
   insert into public.portal_audit(actor,action,target) values(p.username,action,'help inbox');
   return coalesce((select jsonb_agg(to_jsonb(x)||jsonb_build_object('requester_name',pr.username,'assigned_name',case when public.katc_help_access(x.assigned_to,'read') then ap.username else null end) order by x.created_at desc) from (select * from public.katc_tickets where not archived or help_manage order by created_at desc) x join public.portal_profiles pr on pr.id=x.requester left join public.portal_profiles ap on ap.id=x.assigned_to),'[]'::jsonb);
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'category',x.category,'state',x.state,'created_at',x.created_at,'archived',false) order by x.created_at desc) from public.katc_tickets x where requester=actor and not archived),'[]'::jsonb);
 elsif action='ticket_staff' then
  if not help_manage then raise exception 'access denied' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',pr.id,'name',pr.username) order by pr.username) from public.portal_profiles pr where public.katc_help_access(pr.id,'read')),'[]'::jsonb);
 elsif action='ticket_stats' then
  if not help_manage then raise exception 'access denied' using errcode='42501'; end if;
  return (select jsonb_build_object('total',count(*),'pending',count(*) filter(where state in ('open','processing','waiting')),'resolved',count(*) filter(where state in ('resolved','closed')),'average_hours',round(avg(extract(epoch from (closed_at-created_at))/3600)::numeric,1),'staff',coalesce((select jsonb_agg(jsonb_build_object('name',pr.username,'assigned',q.n,'completed',q.c)) from (select assigned_to,count(*) n,count(*) filter(where state in ('resolved','closed')) c from public.katc_tickets where not archived and assigned_to is not null group by assigned_to) q join public.portal_profiles pr on pr.id=q.assigned_to),'[]'::jsonb)) from public.katc_tickets where not archived);
 elsif action in ('ticket_detail','ticket_reply','ticket_note','ticket_update','ticket_archive','ticket_restore','ticket_audit') then
  rid=(payload->>'id')::uuid;
  select * into ticket from public.katc_tickets where id=rid for update;
  if not found or (ticket.archived and not help_manage) or (not help_read and ticket.requester<>actor) then raise exception 'access denied' using errcode='42501'; end if;
  if action='ticket_detail' then
   insert into public.portal_audit(actor,action,target) values(p.username,action,rid::text);
   if help_read then insert into public.katc_ticket_events(ticket_id,actor_name,event) values(rid,p.username,action); end if;
   return jsonb_build_object('ticket',case when help_read then to_jsonb(ticket)||jsonb_build_object('requester_name',(select username from public.portal_profiles where id=ticket.requester)) else jsonb_build_object('id',ticket.id,'title',ticket.title,'body',ticket.body,'category',ticket.category,'state',ticket.state,'created_at',ticket.created_at) end,
    'messages',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'author',m.author,'body',m.body,'internal',m.internal,'created_at',m.created_at) order by m.created_at,m.id) from public.katc_ticket_messages m where m.ticket_id=rid and (not m.internal or help_read)),'[]'::jsonb));
  elsif action='ticket_audit' then
   if not help_audit then raise exception 'access denied' using errcode='42501'; end if;
   insert into public.portal_audit(actor,action,target) values(p.username,action,rid::text);
   return coalesce((select jsonb_agg(to_jsonb(e) order by e.id desc) from (select * from public.katc_ticket_events where ticket_id=rid order by id desc) e),'[]'::jsonb);
  end if;
  if not help_read or (ticket.archived and action<>'ticket_restore') then raise exception 'access denied' using errcode='42501'; end if;
  if ticket.version is distinct from (payload->>'version')::integer then raise exception 'version conflict' using errcode='40001'; end if;
  if action in ('ticket_reply','ticket_note') then
   if ticket.state='closed' and action='ticket_reply' then raise exception 'reopen before replying' using errcode='22023'; end if;
   insert into public.katc_ticket_messages(ticket_id,author,body,internal) values(rid,p.username,left(trim(payload->>'body'),5000),action='ticket_note');
  elsif action='ticket_update' then
   if (payload ? 'assigned_to' or payload ? 'priority') and not help_manage then raise exception 'access denied' using errcode='42501'; end if;
   if payload ? 'assigned_to' then
    other=nullif(payload->>'assigned_to','')::uuid;
    if other is not null and not public.katc_help_access(other,'read') then raise exception 'invalid counselor' using errcode='22023'; end if;
    update public.katc_tickets set assigned_to=other where id=rid;
   end if;
   update public.katc_tickets set state=coalesce(payload->>'state',state),priority=coalesce(payload->>'priority',priority),closed_at=case when coalesce(payload->>'state',state) in ('resolved','closed') then coalesce(closed_at,now()) else null end where id=rid;
  elsif action in ('ticket_archive','ticket_restore') then
   if not help_manage then raise exception 'access denied' using errcode='42501'; end if;
   update public.katc_tickets set archived=(action='ticket_archive') where id=rid;
  end if;
  update public.katc_tickets set updated_at=now(),version=version+1 where id=rid;
  insert into public.katc_ticket_events(ticket_id,actor_name,event,detail) values(rid,p.username,action,case when action='ticket_update' then jsonb_strip_nulls(jsonb_build_object('state',payload->>'state','priority',payload->>'priority','assigned_to',payload->>'assigned_to'))::text else '' end);
  insert into public.portal_audit(actor,action,target) values(p.username,action,rid::text); return jsonb_build_object('ok',true);
 else raise exception 'unknown action' using errcode='22023';
 end if;
end $function$;
