-- FA 계약 금액 단위 바로잡기(2026-12-23). KT·롯데 조사분 17줄이 만원이 아니라 10만원 단위로 들어가
-- 금액이 실제의 10분의 1이었습니다(예: 고영표 107억이 10.7억). 출처 기사 제목의 총액과 맞춥니다.
-- 김상수(롯데, 1년 3억, 52번)는 원래 맞아 그대로 둡니다. WHERE 에 옛 총액을 걸어 두 번 실행해도 안전합니다.
UPDATE `fa_contracts` SET `total_manwon`=1070000, `bonus_manwon`=NULL, `salary_manwon`=950000, `option_max_manwon`=120000 WHERE `contract_id`=10 AND `player_name`='고영표' AND `total_manwon`=107000;
UPDATE `fa_contracts` SET `total_manwon`=290000, `bonus_manwon`=80000, `salary_manwon`=150000, `option_max_manwon`=60000 WHERE `contract_id`=11 AND `player_name`='김상수' AND `total_manwon`=29000;
UPDATE `fa_contracts` SET `total_manwon`=500000, `bonus_manwon`=300000, `salary_manwon`=200000, `option_max_manwon`=0 WHERE `contract_id`=12 AND `player_name`='김현수' AND `total_manwon`=50000;
UPDATE `fa_contracts` SET `total_manwon`=70000, `bonus_manwon`=20000, `salary_manwon`=40000, `option_max_manwon`=10000 WHERE `contract_id`=13 AND `player_name`='우규민' AND `total_manwon`=7000;
UPDATE `fa_contracts` SET `total_manwon`=160000, `bonus_manwon`=80000, `salary_manwon`=60000, `option_max_manwon`=20000 WHERE `contract_id`=14 AND `player_name`='장성우' AND `total_manwon`=16000;
UPDATE `fa_contracts` SET `total_manwon`=160000, `bonus_manwon`=20000, `salary_manwon`=120000, `option_max_manwon`=20000 WHERE `contract_id`=15 AND `player_name`='주권' AND `total_manwon`=16000;
UPDATE `fa_contracts` SET `total_manwon`=480000, `bonus_manwon`=220000, `salary_manwon`=200000, `option_max_manwon`=60000 WHERE `contract_id`=16 AND `player_name`='최원준' AND `total_manwon`=48000;
UPDATE `fa_contracts` SET `total_manwon`=100000, `bonus_manwon`=20000, `salary_manwon`=60000, `option_max_manwon`=20000 WHERE `contract_id`=17 AND `player_name`='한승택' AND `total_manwon`=10000;
UPDATE `fa_contracts` SET `total_manwon`=400000, `bonus_manwon`=160000, `salary_manwon`=180000, `option_max_manwon`=60000 WHERE `contract_id`=18 AND `player_name`='허경민' AND `total_manwon`=40000;
UPDATE `fa_contracts` SET `total_manwon`=210000, `bonus_manwon`=30000, `salary_manwon`=120000, `option_max_manwon`=60000 WHERE `contract_id`=50 AND `player_name`='구승민' AND `total_manwon`=21000;
UPDATE `fa_contracts` SET `total_manwon`=90000, `bonus_manwon`=20000, `salary_manwon`=50000, `option_max_manwon`=20000 WHERE `contract_id`=51 AND `player_name`='김민성' AND `total_manwon`=9000;
UPDATE `fa_contracts` SET `total_manwon`=540000, `bonus_manwon`=NULL, `salary_manwon`=NULL, `option_max_manwon`=100000 WHERE `contract_id`=53 AND `player_name`='김원중' AND `total_manwon`=54000;
UPDATE `fa_contracts` SET `total_manwon`=500000, `bonus_manwon`=220000, `salary_manwon`=240000, `option_max_manwon`=40000 WHERE `contract_id`=54 AND `player_name`='노진혁' AND `total_manwon`=50000;
UPDATE `fa_contracts` SET `total_manwon`=900000, `bonus_manwon`=NULL, `salary_manwon`=700000, `option_max_manwon`=200000 WHERE `contract_id`=55 AND `player_name`='박세웅' AND `total_manwon`=90000;
UPDATE `fa_contracts` SET `total_manwon`=800000, `bonus_manwon`=400000, `salary_manwon`=340000, `option_max_manwon`=60000 WHERE `contract_id`=56 AND `player_name`='유강남' AND `total_manwon`=80000;
UPDATE `fa_contracts` SET `total_manwon`=470000, `bonus_manwon`=NULL, `salary_manwon`=NULL, `option_max_manwon`=70000 WHERE `contract_id`=57 AND `player_name`='전준우' AND `total_manwon`=47000;
UPDATE `fa_contracts` SET `total_manwon`=400000, `bonus_manwon`=30000, `salary_manwon`=150000, `option_max_manwon`=220000 WHERE `contract_id`=58 AND `player_name`='한현희' AND `total_manwon`=40000;
