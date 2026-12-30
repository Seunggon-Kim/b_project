-- 계약·이적 추가입니다. scripts/contracts/entry.py 가 만들었습니다(손으로 고치지 않습니다).
-- 기사·구단 발표를 사람이 확인했습니다. 금액 단위는 만원입니다.
-- 계약 고침 0건, 새 계약 1건, 이적 0건

INSERT INTO `fa_contracts` (`contract_id`, `player_id`, `player_name`, `contract_type`, `signed_team`, `announced`, `first_season`, `last_season`, `years`, `total_manwon`, `bonus_manwon`, `salary_manwon`, `option_max_manwon`, `option_years`, `voided`, `note`, `source_title`, `source_url`, `source_date`) VALUES
(105, 79215, '박건우', '다년', 'NC', '2026-12-30', 2028, 2031, 4, 600000, NULL, 500000, 100000, NULL, 0, '비FA 다년. 2026-12-29 체결, 30일 발표. 2022~2027년 FA 계약이 끝난 뒤 이어지는 계약. 계약금 언급 없음', '[오피셜]NC, 박건우 미리 잡았다…‘4년 60억원’ 비FA 다년계약', 'https://sports.khan.co.kr/article/202612301317003/', '2026-12-30');

-- 되돌리기:
-- DELETE FROM `fa_contracts` WHERE `contract_id`=105;
