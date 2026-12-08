-- KATC V1.1.9.7: 제5군단 참모장 편제 및 수뇌부 직책 반영
-- V1.1.9.6 배포 후 실행하는 추가 마이그레이션입니다.
-- katc_v24_apply_legacy 함수는 변경하지 않습니다. 기존 is_command_position 검증 로직을 그대로 사용합니다.
-- 같은 스크립트를 재실행해도 중복 직책을 만들지 않도록 작성했습니다.

DO $$
DECLARE
  corps_id uuid;
  existing_count integer;
BEGIN
  SELECT id INTO corps_id
  FROM public.katc_units
  WHERE code = '5corps' AND active;

  IF corps_id IS NULL THEN
    RAISE EXCEPTION '활성 상태의 제5군단(5corps) 조직을 찾을 수 없습니다.';
  END IF;

  SELECT count(*) INTO existing_count
  FROM public.katc_positions
  WHERE unit_id = corps_id
    AND lower(btrim(name)) = lower('참모장');

  IF existing_count > 1 THEN
    RAISE EXCEPTION '제5군단에 참모장 직책이 중복 등록되어 있습니다. 중복 자료를 확인한 뒤 다시 실행하세요.';
  ELSIF existing_count = 1 THEN
    UPDATE public.katc_positions
    SET active = true,
        is_command_position = true
    WHERE unit_id = corps_id
      AND lower(btrim(name)) = lower('참모장');
  ELSE
    INSERT INTO public.katc_positions
      (unit_id, category, name, active, is_command_position)
    VALUES
      (corps_id, '장교', '참모장', true, true);
  END IF;
END $$;

-- 결과 확인: 제5군단 수뇌부 직책은 군단에 직접 소속된 항목만 반환되어야 합니다.
SELECT u.name AS organization, p.name AS command_position, p.active, p.is_command_position
FROM public.katc_positions p
JOIN public.katc_units u ON u.id = p.unit_id
WHERE u.code = '5corps'
  AND p.is_command_position
ORDER BY p.name;
