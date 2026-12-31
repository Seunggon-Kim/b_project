-- 계약·이적 추가입니다. scripts/contracts/entry.py 가 만들었습니다(손으로 고치지 않습니다).
-- 기사·구단 발표를 사람이 확인했습니다. 금액 단위는 만원입니다.
-- 계약 고침 0건, 새 계약 2건, 이적 0건

INSERT INTO `fa_contracts` (`contract_id`, `player_id`, `player_name`, `contract_type`, `signed_team`, `announced`, `first_season`, `last_season`, `years`, `total_manwon`, `bonus_manwon`, `salary_manwon`, `option_max_manwon`, `option_years`, `salary_years`, `guaranteed_manwon`, `voided`, `note`, `source_title`, `source_url`, `source_date`) VALUES
(106, 78168, '서건창', '다년', '키움', '2026-05-20', 2027, 2028, 2, 120000, NULL, 50000, 70000, NULL, NULL, NULL, 0, '비FA 다년. 2026-05-20 최대 6억원(연봉 5억, 옵션 1억)으로 발표, 2026-08-31 옵션 특약을 더해 최대 12억원으로 상향. 옵션 = 12억 - 연봉 5억. 구단은 사실상 전액을 보장한다고 설명함. 첫 발표: 스타뉴스 https://www.starnewskorea.com/sports/2026/05/20/2026052014003678230. 계약금 언급 없음 (계산값: 옵션)', '[오피셜] 키움 ''서교수'' 특별 대우 나섰다! 비FA 다년계약 특약 추가→12억원 전액 보장', 'https://www.spotvnews.co.kr/news/articleView.html?idxno=1004851', '2026-08-31');

INSERT INTO `fa_contracts` (`contract_id`, `player_id`, `player_name`, `contract_type`, `signed_team`, `announced`, `first_season`, `last_season`, `years`, `total_manwon`, `bonus_manwon`, `salary_manwon`, `option_max_manwon`, `option_years`, `salary_years`, `guaranteed_manwon`, `voided`, `note`, `source_title`, `source_url`, `source_date`) VALUES
(107, 64004, '김민혁', 'FA', 'KT', '2026-12-31', 2027, 2030, 4, 200000, 80000, 100000, 20000, NULL, NULL, NULL, 0, '내부 FA 잔류. 같은 내역: 일간스포츠 https://isplus.com/article/view/isp202612310068', '[오피셜] ''드디어'' KT, ''창단 멤버'' 김민혁과 4년 20억 잔류 계약... 김상수 이어 집토끼 또 지켰다', 'https://www.starnewskorea.com/sports/2026/12/31/2026123114012240931', '2026-12-31');

-- 되돌리기:
-- DELETE FROM `fa_contracts` WHERE `contract_id`=107;
-- DELETE FROM `fa_contracts` WHERE `contract_id`=106;
