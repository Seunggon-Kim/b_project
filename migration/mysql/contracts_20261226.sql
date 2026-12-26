-- 계약·이적 추가입니다. scripts/contracts/entry.py 가 만들었습니다(손으로 고치지 않습니다).
-- 기사·구단 발표를 사람이 확인했습니다. 금액 단위는 만원입니다.
-- 계약 고침 0건, 새 계약 0건, 이적 2건

INSERT INTO `player_moves` (`move_id`, `player_id`, `player_name`, `position`, `from_team`, `to_team`, `move_type`, `season`, `announced`, `note`, `source_title`, `source_url`, `source_date`) VALUES
(23, 50868, '류효승', '외야수', 'SSG', '은퇴', '은퇴', 2027, '2026-11-12', NULL, 'SSG, 김민식 등 5명 방출…류효승 은퇴', 'https://sports.khan.co.kr/article/202611121031003/', '2026-11-12');

INSERT INTO `player_moves` (`move_id`, `player_id`, `player_name`, `position`, `from_team`, `to_team`, `move_type`, `season`, `announced`, `note`, `source_title`, `source_url`, `source_date`) VALUES
(24, 62864, '김민식', '포수', 'SSG', 'LG', '방출후계약', 2027, '2026-11-26', NULL, 'LG 트윈스, 통합우승 두 차례 경험한 베테랑 포수 김민식 영입', 'https://www.topstarnews.net/news/articleView.html?idxno=16286691', '2026-11-26');

-- 되돌리기:
-- DELETE FROM `player_moves` WHERE `move_id`=24;
-- DELETE FROM `player_moves` WHERE `move_id`=23;
