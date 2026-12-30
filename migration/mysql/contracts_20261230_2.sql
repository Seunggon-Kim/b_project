-- 계약·이적 추가입니다. scripts/contracts/entry.py 가 만들었습니다(손으로 고치지 않습니다).
-- 기사·구단 발표를 사람이 확인했습니다. 금액 단위는 만원입니다.
-- 계약 고침 0건, 새 계약 0건, 이적 1건

INSERT INTO `player_moves` (`move_id`, `player_id`, `player_name`, `position`, `from_team`, `to_team`, `move_type`, `season`, `announced`, `note`, `source_title`, `source_url`, `source_date`) VALUES
(26, 60337, '김대유', '투수', 'KIA', '은퇴', '은퇴', 2027, '2026-12-29', '2026 시즌 뒤 KIA 에서 방출. 12-29 본인 SNS 로 은퇴 발표', '전격 선언! ''넥센→SK→KT→LG→KIA'' 35살 투수, 충격 방출→결국 유니폼 벗는다…"선수 김대유 시간 마무리되지만, 팬들 덕분에"', 'https://www.mydaily.co.kr/page/view/2026122923363067937', '2026-12-30');

-- 되돌리기:
-- DELETE FROM `player_moves` WHERE `move_id`=26;
