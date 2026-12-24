# -*- coding: utf-8 -*-
"""2017 공식 타자 기록의 빈 타석·희생번트·희생플라이(28명)를 채웁니다.

2017-09-23 삼성·한화 경기는 박스 이닝 칸도 PBP 도 없어, 그 경기에 나온 타자의 시즌
칸을 비워 두었습니다. 그 경기의 희생타를 풀어냈으므로(data_collection/naver_box_stats.py
GAP_SACS) 수집 코드와 같은 계산으로 세 칸만 채웁니다. 고의4구·병살·땅볼/뜬공·XR 은
그 경기 몫을 알 수 없어 계속 비웁니다.

네이버를 부르지 않습니다. 저장해 둔 박스 파일과 DB 의 PBP 만 읽습니다.

    py migration/fill_2017_gap_batters.py            # 미리보기
    py migration/fill_2017_gap_batters.py --write    # MySQL 에 넣기(먼저 옛 값을 파일로 남김)

넣은 뒤 주간 워크플로(weekly.yml)를 돌려야 wOBA 가중치와 wRC+ 가 바뀝니다.
"""
import argparse
import collections
import datetime
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "data_collection"))

import naver_box_stats as nbx  # noqa: E402
import naver_official_stats as no  # noqa: E402
import pbp_season_stats as pss  # noqa: E402

SEASON = 2017
EXPECTED = 28
FILL = ("plate_appearance", "sacrifice_bunts", "sacrifice_fly")


def plan(rows, box_bat):
    """빈 줄 → [(선수 ID, 이름, {칸: 값})]. 아직 알 수 없는 줄이 있으면 멈춥니다."""
    out = []
    for r in rows:
        got = no.batter_extra(r, box_bat[int(r["player_id"])], collections.Counter(), False, 0, 0)
        new = {c: got[c] for c in FILL}
        if any(v is None for v in new.values()):
            raise SystemExit("%s 의 칸을 채울 수 없습니다: %s" % (r["player_name"], new))
        out.append((int(r["player_id"]), r["player_name"], new))
    return out


def write(sink, todo):
    n = 0
    for pid, _name, new in todo:
        n += sink.execute(
            "UPDATE kbo_official_batter_stats SET plate_appearance = %s, sacrifice_bunts = %s, "
            "sacrifice_fly = %s WHERE season = %s AND player_id = %s AND plate_appearance IS NULL",
            (new["plate_appearance"], new["sacrifice_bunts"], new["sacrifice_fly"], SEASON, pid))
    if n != EXPECTED:
        raise RuntimeError("%d줄이 바뀌었습니다(기대 %d). 되돌립니다." % (n, EXPECTED))
    return n


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--box-dir", default=str(no.DEFAULT_BOX_DIR))
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args(argv)
    from d1_load import query
    rows = query("SELECT * FROM kbo_official_batter_stats WHERE season = %d "
                 "AND plate_appearance IS NULL ORDER BY player_id" % SEASON)
    if len(rows) != EXPECTED:
        print("빈 줄이 %d개입니다(기대 %d). 이미 채웠거나 자료가 바뀌었습니다." % (len(rows), EXPECTED))
        return 1
    reg = no.regular_game_ids(query, SEASON)
    files = [f for f in nbx.season_files(a.box_dir, SEASON) if f.name.split(".")[0] in reg]
    if len(files) != len(reg):
        print("박스가 %d/%d 경기뿐입니다." % (len(files), len(reg)))
        return 1
    pbp = no.load_pbp(query, SEASON, reg)
    by_game = collections.defaultdict(list)
    for x in pbp:
        by_game[x["gameID"]].append(x)
    box_bat, _, _ = nbx.season(files, pss.pas_by_game_batter(pbp), by_game)
    todo = plan(rows, box_bat)
    for pid, name, new in todo:
        print("%6d %s 타석 %d · 희생번트 %d · 희생플라이 %d" % ((pid, name) + tuple(new[c] for c in FILL)))
    if not a.write:
        print("[미리보기] %d줄. 넣지 않았습니다." % len(todo))
        return 0
    keep = Path.home() / ".bstats" / "backups" / (
        "batter_2017_gap_before_%s.json" % datetime.datetime.now().strftime("%Y%m%d_%H%M%S"))
    keep.write_text(json.dumps([{k: r[k] for k in ("player_id", "season") + FILL} for r in rows]),
                    encoding="utf-8")
    print("옛 값: %s" % keep)
    from mysql_sink import mirror
    mirror("fill_2017_gap_batters", lambda sink: write(sink, todo))
    return 0


if __name__ == "__main__":
    sys.exit(main())
