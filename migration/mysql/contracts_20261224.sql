-- 계약·이적 추가입니다. scripts/contracts/entry.py 가 만들었습니다(손으로 고치지 않습니다).
-- 기사·구단 발표를 사람이 확인했습니다. 금액 단위는 만원입니다.
-- 계약 고침 1건, 새 계약 0건, 이적 0건

UPDATE `fa_contracts` SET `last_season`=2026, `note`='2+2년. 앞 2년(2025~2026) 보장, 뒤 2년 조건은 기사에 없음. 같은 내역: 서울신문 https://m.seoul.co.kr/news/2024/11/11/20241111500215. 뒤 2년(2027~2028) 실행 발표가 없어 보장 기간까지만 적음(2026-12-24 고침)' WHERE `contract_id`=50 AND `player_name`='구승민' AND `last_season`=2028 AND `voided`=0;

-- 되돌리기:
-- UPDATE `fa_contracts` SET `last_season`=2028, `note`='2+2년. 앞 2년(2025~2026) 보장, 뒤 2년 조건은 기사에 없음. 같은 내역: 서울신문 https://m.seoul.co.kr/news/2024/11/11/20241111500215' WHERE `contract_id`=50;
