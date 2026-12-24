# -*- coding: utf-8 -*-
"""2026-07-16 이후 공 위치 보정(migration/fix_pitch_start_55ft.py)입니다. 공은 지어낸 것입니다."""
import json

import pytest

from migration import fix_pitch_start_55ft as fx

TRACK = dict(x0=-1.845, z0=6.213, vx0=4.612, vy0=-137.219, vz0=-4.471, ax=-9.112, ay=31.874, az=-13.027)


def pitch(pbp_id=1, day=20260716, y0=50.0, **kw):
    p = dict(TRACK, pbp_id=pbp_id, gameID="20260716AABB02026", game_date=day, y0=y0)
    p.update(fx.location(y0, p))
    p.update(kw)
    return p


def test_only_the_location_columns_and_the_start_change():
    before = pitch()
    after = fx.corrected(before)
    assert set(after) == {"y0"} | set(fx.LOCATION_COLS)
    assert after["y0"] == 55
    assert after["pz"] < before["pz"] - 0.3        # 시작점이 5ft 멀어 그만큼 더 떨어집니다.
    assert after == dict(fx.location(55, before), y0=55)
    assert all(round(after[k], 3) == after[k] for k in fx.LOCATION_COLS)


def test_a_row_that_does_not_match_the_old_formula_stops_the_run():
    assert fx.check_rows([pitch(), pitch(2)]) == []
    assert fx.check_rows([pitch(), pitch(2, pz=9.0)]) == [2]
    assert fx.check_rows([pitch(3, vy0=None)]) == [3]
    assert fx.check_rows([pitch(4, day=20260715)]) == [4]


def test_the_query_reads_only_rows_still_at_50_after_the_change():
    assert "game_date >= 20260716" in fx.SELECT_SQL
    assert "px IS NOT NULL" in fx.SELECT_SQL and "y0 = 50" in fx.SELECT_SQL


def test_backup_round_trip(tmp_path):
    rows = [pitch(), pitch(2)]
    path = fx.write_backup(rows, tmp_path)
    got = fx.read_backup(path)
    assert got == [{k: r[k] for k in fx.BACKUP_COLS} for r in rows]


def test_a_damaged_backup_is_refused(tmp_path):
    path = fx.write_backup([pitch(), pitch(2)], tmp_path)
    d = json.loads(path.read_text(encoding="utf-8"))
    d["rows"].pop()
    path.write_text(json.dumps(d), encoding="utf-8")
    with pytest.raises(SystemExit):
        fx.read_backup(path)


class Cur:
    """실행한 SQL 만 적어 둡니다. 실제 MySQL 연습은 따로 합니다."""

    def __init__(self, con):
        self.con, self.rowcount = con, 0

    def execute(self, sql, params=()):
        self.con.log.append(sql)
        if sql.startswith("UPDATE"):
            self.rowcount = self.con.hit if self.con.hit is not None else len(params) // (len(fx.SET_COLS) + 1)

    def fetchall(self):
        return [tuple(r[c] for c in fx.READ_COLS) for r in self.con.rows]


class Con:
    def __init__(self, rows=(), hit=None):
        self.rows, self.hit, self.log, self.end = list(rows), hit, [], None

    def cursor(self):
        return Cur(self)

    def begin(self):
        pass

    def commit(self):
        self.end = "commit"

    def rollback(self):
        self.end = "rollback"


def test_dry_run_writes_nothing(tmp_path):
    con = Con([pitch()])
    fx.run(con, "dry-run", backup_dir=tmp_path)
    assert not any(s.startswith("UPDATE") for s in con.log)
    assert con.end != "commit" and not list(tmp_path.iterdir())


def test_apply_backs_up_then_writes_in_one_transaction(tmp_path):
    con = Con([pitch(), pitch(2)])
    fx.run(con, "apply", backup_dir=tmp_path)
    assert con.end == "commit"
    assert len(fx.read_backup(next(tmp_path.iterdir()))) == 2


def test_apply_with_nothing_left_does_nothing(tmp_path):
    con = Con([])
    fx.run(con, "apply", backup_dir=tmp_path)
    assert not any(s.startswith("UPDATE") for s in con.log) and not list(tmp_path.iterdir())


def test_apply_rolls_back_when_the_row_count_differs(tmp_path):
    con = Con([pitch(), pitch(2)], hit=1)
    with pytest.raises(SystemExit):
        fx.run(con, "apply", backup_dir=tmp_path)
    assert con.end == "rollback"


def test_apply_stops_before_writing_when_a_row_looks_wrong(tmp_path):
    con = Con([pitch(), pitch(2, pz=9.0)])
    with pytest.raises(SystemExit):
        fx.run(con, "apply", backup_dir=tmp_path)
    assert not any(s.startswith("UPDATE") for s in con.log)


def test_restore_puts_the_backup_values_back(tmp_path):
    path = fx.write_backup([pitch(), pitch(2)], tmp_path)
    con = Con()
    fx.run(con, "restore", restore=path)
    assert con.end == "commit"
    assert any("y0 = 55" in s for s in con.log if s.startswith("UPDATE"))
