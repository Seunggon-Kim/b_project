# -*- coding: utf-8 -*-
"""네이버 스포츠 선수 사진을 받아 MySQL player_photos 에 둡니다(2026-12-18).

    BSTATS_MYSQL_SETTINGS=~/.bstats/mysql_loader_proxy.json \\
        py data_collection/naver_player_photos.py [--refresh] [--limit N] [--dry-run]

## 왜 받아 두나

players.image_url 은 네이버 사진 주소입니다(naver_players.py). 그런데 네이버
이미지 서버는 다른 사이트에서 온 요청(Referer)에 403 을 줍니다. 그래서 화면이
그 주소를 직접 쓰면 사진이 늘 '사진 없음'이 됩니다. 사진을 이 표에 받아 두고
Worker 가 GET /photo/:id 로 내보냅니다(src/routes/photo.js).

권리 위험(네이버 약관, 선수 초상권)은 evan 이 알고 정했습니다
(docs/superpowers/plans/2026-12-18-player-photos-mysql.md).

## 받는 방법

- 대상은 image_url 이 네이버 사진 주소인 선수입니다. 기본은 아직 사진이 없는
  선수만 받습니다. --refresh 면 모두 다시 받아 sha256 이 바뀐 것만 고칩니다.
- 요청에 Referer 를 넣지 않습니다(네이버 사이트에서 온 것처럼 꾸미지 않음).
  간격은 naver_http.MIN_GAP_SEC 입니다. 1,750명이면 30분 넘게 걸립니다.
- 받는 동안에는 트랜잭션을 열어 두지 않습니다. 다 받은 뒤 WRITE_BATCH 명씩
  나눠 씁니다. 중간에 끊겨도 쓴 만큼은 남고, 다시 돌리면 빠진 선수만 받습니다.
"""
import argparse
import datetime
import hashlib
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "data_collection"))
sys.path.insert(0, str(ROOT))

import naver_http  # noqa: E402
from mysql_sink import _connect, mirror  # noqa: E402

PHOTO_PREFIX = "https://sports-phinf.pstatic.net/player/kbo/"
DEFAULT_URL = PHOTO_PREFIX + "default/%d.png"
COLS = ["player_id", "mime", "image", "byte_size", "sha256", "source_url", "fetched_at"]
# 사진 한 장이 약 60KB 라 50장이면 한 문장이 약 3MB 입니다(max_allowed_packet 32MB).
WRITE_BATCH = 50


def _open(req):
    try:
        return urllib.request.urlopen(req, timeout=20)
    except urllib.error.HTTPError as e:
        return e


def fetch_photo(pid, opener=_open, url=None):
    """사진 (mime, 바이트) 입니다.

    없는 선수(404)는 None 입니다. 그 밖의 상태나 이미지가 아닌 응답(차단 때 오는
    HTML 등)은 ValueError 입니다. 이미지 자리에 오류 페이지를 넣지 않습니다.
    """
    u = url or DEFAULT_URL % int(pid)
    res = opener(urllib.request.Request(u, headers={"User-Agent": naver_http.UA}))
    status = getattr(res, "status", None) or getattr(res, "code", None)
    if status == 404:
        return None
    if status != 200:
        raise ValueError("%s: HTTP %s" % (u, status))
    mime = (res.headers.get("Content-Type") or "").split(";")[0].strip()
    if not mime.startswith("image/"):
        raise ValueError("%s: 이미지가 아닙니다(%s)" % (u, mime or "형식 없음"))
    return mime, res.read()


def rows_to_write(targets, existing_sha, fetched):
    """받은 사진 가운데 새것·바뀐 것만 행으로 만듭니다.

    targets 는 [(선수 ID, 주소)], existing_sha 는 {선수 ID: 표에 있는 sha256},
    fetched 는 {선수 ID: (mime, 바이트)} 입니다.
    """
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    out = []
    for pid, url in targets:
        got = fetched.get(pid)
        if not got:
            continue
        mime, data = got
        sha = hashlib.sha256(data).hexdigest()
        if existing_sha.get(pid) == sha:
            continue
        out.append({"player_id": pid, "mime": mime, "image": data, "byte_size": len(data),
                    "sha256": sha, "source_url": url, "fetched_at": now})
    return out


def chunks(rows, n):
    for i in range(0, len(rows), n):
        yield rows[i:i + n]


def read_targets(refresh, connect=_connect):
    """(대상 [(선수 ID, 주소)], {선수 ID: sha256}) 입니다. 읽기만 하고 바로 닫습니다."""
    con = connect()
    try:
        with con.cursor() as cur:
            cur.execute("SELECT player_id, image_url FROM players "
                        "WHERE image_url LIKE %s ORDER BY player_id", [PHOTO_PREFIX + "%"])
            players = cur.fetchall()
            cur.execute("SELECT player_id, sha256 FROM player_photos")
            have = {int(r[0]): r[1] for r in cur.fetchall()}
    finally:
        con.close()
    targets = [(int(pid), url) for pid, url in players if refresh or int(pid) not in have]
    return targets, have


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true", help="있는 사진도 다시 받아 대조합니다")
    ap.add_argument("--limit", type=int, default=0, help="앞의 N 명만 받습니다(시험용)")
    ap.add_argument("--dry-run", action="store_true", help="받기만 하고 쓰지 않습니다")
    args = ap.parse_args(argv)

    targets, have = read_targets(args.refresh)
    if args.limit:
        targets = targets[:args.limit]
    print("대상 %d명 (사진이 이미 있는 선수 %d명)" % (len(targets), len(have)), flush=True)

    fetched, missing, failed = {}, 0, 0
    for i, (pid, url) in enumerate(targets, 1):
        try:
            got = fetch_photo(pid, url=url)
        except (ValueError, OSError) as e:
            failed += 1
            print("  실패 %s: %s" % (pid, e), flush=True)
            got = False
        if got is None:
            missing += 1
        elif got:
            fetched[pid] = got
        if i % 100 == 0:
            print("  %d/%d" % (i, len(targets)), flush=True)
        time.sleep(naver_http.MIN_GAP_SEC)

    rows = rows_to_write(targets, have, fetched)
    size = sum(r["byte_size"] for r in rows)
    print("받음 %d, 없음(404) %d, 실패 %d, 쓸 행 %d (%.1f MB)"
          % (len(fetched), missing, failed, len(rows), size / 1e6), flush=True)
    if args.dry_run:
        print("[dry-run] 쓰지 않았습니다.")
        return 0
    for part in chunks(rows, WRITE_BATCH):
        mirror("player_photos", lambda s, p=part: s.upsert("player_photos", COLS, ["player_id"], p))
    mirror("player_photos", lambda s: s.refresh_count("player_photos"))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
