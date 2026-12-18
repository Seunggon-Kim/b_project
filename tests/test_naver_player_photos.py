import hashlib
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "data_collection"))

import naver_player_photos as m  # noqa: E402

PNG = b"\x89PNG\r\n\x1a\n" + b"x" * 100


class Resp:
    def __init__(self, status, body=b"", ctype="image/png"):
        self.status, self.body, self.headers = status, body, {"Content-Type": ctype}

    def read(self):
        return self.body


def test_fetch_sends_no_referer_and_returns_png():
    seen = {}

    def opener(req):
        seen.update(req.headers)
        seen["url"] = req.full_url
        return Resp(200, PNG)

    assert m.fetch_photo(55268, opener) == ("image/png", PNG)
    assert seen["url"] == "https://sports-phinf.pstatic.net/player/kbo/default/55268.png"
    # 네이버 사이트에서 온 것처럼 꾸미지 않습니다.
    assert not any(k.lower() == "referer" for k in seen)


def test_fetch_uses_given_url():
    seen = {}

    def opener(req):
        seen["url"] = req.full_url
        return Resp(200, PNG)

    m.fetch_photo(7, opener, url="https://sports-phinf.pstatic.net/player/kbo/default/7.png")
    assert seen["url"].endswith("/7.png")


def test_fetch_404_is_none():
    assert m.fetch_photo(1, lambda req: Resp(404)) is None


def test_fetch_rejects_html_and_other_status():
    # 403 HTML(차단)이 이미지 자리에 들어가면 안 됩니다.
    for resp in (Resp(200, b"<html>", "text/html"), Resp(403, b"<html>", "text/html"), Resp(500)):
        try:
            m.fetch_photo(1, lambda req, r=resp: r)
        except ValueError:
            continue
        raise AssertionError("이미지가 아닌 응답을 받아들이면 안 됩니다: %s" % resp.status)


def test_rows_to_write_skips_same_sha_and_missing():
    same = hashlib.sha256(PNG).hexdigest()
    rows = m.rows_to_write([(1, "u1"), (2, "u2"), (3, "u3")], {1: same},
                           {1: ("image/png", PNG), 2: ("image/png", PNG)})
    assert [r["player_id"] for r in rows] == [2]
    r = rows[0]
    assert r["sha256"] == same and r["byte_size"] == len(PNG)
    assert r["image"] == PNG and r["mime"] == "image/png" and r["source_url"] == "u2"
    assert sorted(r) == sorted(m.COLS)


def test_chunks():
    assert [len(c) for c in m.chunks(list(range(7)), 3)] == [3, 3, 1]
    assert list(m.chunks([], 3)) == []
