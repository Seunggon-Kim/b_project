-- fa_contracts 에 옵션이 걸친 기간(option_years)을 더합니다(2026-12-23).
-- 샐러리캡 탭 구단 카드의 '옵션을 모두 받으면'(옵션 최대 ÷ option_years)이 읽습니다. NULL 이면 보장 기간(years)을 씁니다.
-- '2+1년' 같은 계약에서 계약금 + 연봉 + 옵션이 +N년까지 포함한 총액과 같으면 옵션도 그 전체 기간의 금액으로 봅니다.
-- 기사에 옵션 기간이 분명히 적힌 것은 구창모(6+1년)뿐이고, 나머지는 이 규칙으로 정했습니다.
ALTER TABLE `fa_contracts`
  ADD COLUMN `option_years` TINYINT AFTER `option_max_manwon`,
  ALGORITHM=INSTANT;

UPDATE `fa_contracts` SET `option_years`=4 WHERE `contract_id`=15 AND `player_name` LIKE '주권%';
UPDATE `fa_contracts` SET `option_years`=3 WHERE `contract_id`=20 AND `player_name` LIKE '김진성%';
UPDATE `fa_contracts` SET `option_years`=7 WHERE `contract_id`=27 AND `player_name` LIKE '구창모%';
UPDATE `fa_contracts` SET `option_years`=3 WHERE `contract_id`=35 AND `player_name` LIKE '노경은%';
UPDATE `fa_contracts` SET `option_years`=3 WHERE `contract_id`=46 AND `player_name` LIKE '이용찬%';
UPDATE `fa_contracts` SET `option_years`=4 WHERE `contract_id`=50 AND `player_name` LIKE '구승민%';
UPDATE `fa_contracts` SET `option_years`=3 WHERE `contract_id`=51 AND `player_name` LIKE '김민성%';
UPDATE `fa_contracts` SET `option_years`=4 WHERE `contract_id`=58 AND `player_name` LIKE '한현희%';
UPDATE `fa_contracts` SET `option_years`=4 WHERE `contract_id`=62 AND `player_name` LIKE '김태훈%';
UPDATE `fa_contracts` SET `option_years`=3 WHERE `contract_id`=90 AND `player_name` LIKE '문승원%';
UPDATE `fa_contracts` SET `option_years`=4 WHERE `contract_id`=97 AND `player_name` LIKE '박상원%';
UPDATE `fa_contracts` SET `option_years`=3 WHERE `contract_id`=98 AND `player_name` LIKE '김상수%';

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- ALTER TABLE `fa_contracts` DROP COLUMN `option_years`;
