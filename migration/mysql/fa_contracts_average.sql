-- fa_contracts 에 한 해 평균을 세는 칸 두 개를 더합니다(2026-12-30).
-- 샐러리캡 탭의 '다음 시즌 계약'(GET /stats/cap_contracts)과 계약 입력 도구(scripts/contracts)가 읽습니다.
--   salary_years: 연봉 총액(모르면 총액)이 걸친 기간입니다. NULL 이면 보장 기간(years)을 씁니다.
--     '2+1년' 계약에서 계약금 + 연봉 + 옵션이 +N년까지 넣은 총액과 같으면 연봉도 그 전체 기간의 금액으로 봅니다.
--     구창모(6+1년)는 연봉 88억 원이 6년의 보장액이라 비워 둡니다.
--   guaranteed_manwon: 계약금과 연봉의 구분 없이 발표된 보장액입니다. 보장 기간의 금액만 적습니다.
ALTER TABLE `fa_contracts`
  ADD COLUMN `salary_years` TINYINT AFTER `option_years`,
  ADD COLUMN `guaranteed_manwon` INT AFTER `salary_years`,
  ALGORITHM=INSTANT;

UPDATE `fa_contracts` SET `salary_years`=3 WHERE `contract_id`=5 AND `player_name` LIKE '양현종%';
UPDATE `fa_contracts` SET `salary_years`=4 WHERE `contract_id`=15 AND `player_name` LIKE '주권%';
UPDATE `fa_contracts` SET `salary_years`=4 WHERE `contract_id`=19 AND `player_name` LIKE '김강률%';
UPDATE `fa_contracts` SET `salary_years`=3 WHERE `contract_id`=20 AND `player_name` LIKE '김진성%';
UPDATE `fa_contracts` SET `salary_years`=4 WHERE `contract_id`=62 AND `player_name` LIKE '김태훈%';
UPDATE `fa_contracts` SET `salary_years`=3 WHERE `contract_id`=90 AND `player_name` LIKE '문승원%';
UPDATE `fa_contracts` SET `salary_years`=4 WHERE `contract_id`=97 AND `player_name` LIKE '박상원%';
UPDATE `fa_contracts` SET `salary_years`=3 WHERE `contract_id`=98 AND `player_name` LIKE '김상수%';
UPDATE `fa_contracts` SET `guaranteed_manwon`=440000 WHERE `contract_id`=53 AND `player_name` LIKE '김원중%';
UPDATE `fa_contracts` SET `guaranteed_manwon`=400000 WHERE `contract_id`=57 AND `player_name` LIKE '전준우%';
UPDATE `fa_contracts` SET `guaranteed_manwon`=470000 WHERE `contract_id`=72 AND `player_name` LIKE '안치홍%';
