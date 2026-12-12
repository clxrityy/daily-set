import pytest
from fastapi.testclient import TestClient
from sqlmodel import SQLModel, Session, create_engine

from app import crud, game, models
from app.cache import get_cache, get_cached_aggregate_leaderboard
from app.main import app


@pytest.fixture
def engine(tmp_path):
    eng = create_engine(f"sqlite:///{tmp_path / 'agg.db'}", connect_args={"check_same_thread": False})
    SQLModel.metadata.create_all(eng)
    crud.engine = eng
    get_cache().clear()
    yield eng
    get_cache().clear()


def _player(s: Session, name: str) -> int:
    p = models.Player(username=name, password_hash="")
    s.add(p)
    s.commit()
    s.refresh(p)
    assert p.id is not None
    return int(p.id)


def _sets(s: Session, pid: int, date: str, n: int) -> None:
    for _ in range(n):
        s.add(models.FoundSet(player_id=pid, date=date, cards_json="[]"))
    s.commit()


# --- period_bounds -----------------------------------------------------------

@pytest.mark.parametrize("anchor,expected", [
    ("2026-12-09", ("2026-12-07", "2026-12-13")),  # Wednesday
    ("2026-12-07", ("2026-12-07", "2026-12-13")),  # Monday maps to itself
    ("2026-12-13", ("2026-12-07", "2026-12-13")),  # Sunday maps to previous Monday
    ("2027-01-01", ("2026-12-28", "2027-01-03")),  # week crosses a year boundary
])
def test_period_bounds_weekly(anchor, expected):
    assert game.period_bounds("weekly", anchor) == expected


@pytest.mark.parametrize("anchor,expected", [
    ("2028-02-15", ("2028-02-01", "2028-02-29")),  # leap year
    ("2027-02-15", ("2027-02-01", "2027-02-28")),
    ("2026-04-30", ("2026-04-01", "2026-04-30")),
    ("2026-12-01", ("2026-12-01", "2026-12-31")),
])
def test_period_bounds_monthly(anchor, expected):
    assert game.period_bounds("monthly", anchor) == expected


def test_period_bounds_defaults_to_today_and_rejects_bad_input():
    start, end = game.period_bounds("weekly")
    assert start <= game.today_str() <= end
    with pytest.raises(ValueError):
        game.period_bounds("yearly", "2026-12-01")
    with pytest.raises(ValueError):
        game.period_bounds("weekly", "2026-13-01")


# --- crud.get_aggregate_leaderboard -----------------------------------------

def test_aggregate_ranking_and_fields(engine):
    with Session(engine) as s:
        alice = _player(s, "alice")
        bob = _player(s, "bob")
        cara = _player(s, "cara")

        # alice: 3 days, slowish
        crud.record_time(s, alice, "2026-12-07", 100)
        crud.record_time(s, alice, "2026-12-07", 80)  # best of the day counts
        crud.record_time(s, alice, "2026-12-08", 120)
        crud.record_time(s, alice, "2026-12-09", 100)
        _sets(s, alice, "2026-12-07", 2)
        # bob: 2 days, very fast. Fewer days loses to alice despite the speed.
        crud.record_time(s, bob, "2026-12-07", 20)
        crud.record_time(s, bob, "2026-12-08", 30)
        # cara: 2 days, slower than bob
        crud.record_time(s, cara, "2026-12-10", 40)
        crud.record_time(s, cara, "2026-12-11", 50)
        # Outside the week: must be ignored
        crud.record_time(s, cara, "2026-12-06", 1)
        crud.record_time(s, cara, "2026-12-14", 1)
        _sets(s, cara, "2026-12-14", 5)

        leaders = crud.get_aggregate_leaderboard(s, "2026-12-07", "2026-12-13")

    assert [r["username"] for r in leaders] == ["alice", "bob", "cara"]
    a, b, c = leaders
    assert a["days_played"] == 3
    assert a["best"] == 80
    assert a["total_sets"] == 2
    # day 1 effective: 80 * 0.88 (2 sets), others have no sets -> raw best
    assert a["avg_effective"] == pytest.approx((80 * 0.88 + 120 + 100) / 3)
    assert b["days_played"] == 2 and b["avg_effective"] == pytest.approx(25)
    assert c["days_played"] == 2 and c["best"] == 40 and c["total_sets"] == 0


def test_aggregate_tiebreaks_and_limit(engine):
    with Session(engine) as s:
        x = _player(s, "xavier")
        y = _player(s, "yara")
        z = _player(s, "zed")
        # Same days and same average: falls back to best time, then username
        crud.record_time(s, x, "2026-12-01", 30)
        crud.record_time(s, x, "2026-12-02", 50)
        crud.record_time(s, y, "2026-12-01", 40)
        crud.record_time(s, y, "2026-12-02", 40)
        crud.record_time(s, z, "2026-12-03", 30)
        crud.record_time(s, z, "2026-12-04", 50)

        leaders = crud.get_aggregate_leaderboard(s, "2026-12-01", "2026-12-31")
        assert [r["username"] for r in leaders] == ["xavier", "zed", "yara"]
        assert len(crud.get_aggregate_leaderboard(s, "2026-12-01", "2026-12-31", limit=2)) == 2
        assert crud.get_aggregate_leaderboard(s, "2026-11-01", "2026-11-30") == []


# --- endpoint -----------------------------------------------------------------

def test_aggregate_endpoint_shape_and_limit(engine):
    with Session(engine) as s:
        for i in range(3):
            crud.record_time(s, _player(s, f"p{i}"), "2026-12-09", 30 + i)

    client = TestClient(app)
    r = client.get("/api/leaderboard/aggregate", params={"period": "weekly", "date": "2026-12-09", "limit": 2})
    assert r.status_code == 200
    data = r.json()
    assert data["period"] == "weekly"
    assert (data["start"], data["end"]) == ("2026-12-07", "2026-12-13")
    assert [l["username"] for l in data["leaders"]] == ["p0", "p1"]
    assert set(data["leaders"][0]) == {"username", "days_played", "avg_effective", "best", "total_sets"}

    r = client.get("/api/leaderboard/aggregate", params={"period": "monthly", "date": "2026-12-09"})
    assert r.status_code == 200
    assert (r.json()["start"], r.json()["end"]) == ("2026-12-01", "2026-12-31")
    assert len(r.json()["leaders"]) == 3


@pytest.mark.parametrize("params", [
    {"period": "yearly"},
    {"period": "weekly", "date": "2026/12/09"},
    {"period": "weekly", "date": "2026-13-40"},
    {"period": "weekly", "limit": 0},
    {"period": "monthly", "limit": 101},
])
def test_aggregate_endpoint_validation(engine, params):
    client = TestClient(app)
    assert client.get("/api/leaderboard/aggregate", params=params).status_code == 400


def test_aggregate_cache_invalidated_on_record_time(engine):
    client = TestClient(app)
    params = {"period": "weekly", "date": "2026-12-09"}
    assert client.get("/api/leaderboard/aggregate", params=params).json()["leaders"] == []
    assert get_cached_aggregate_leaderboard("weekly", "2026-12-07") == []

    with Session(engine) as s:
        crud.record_time(s, _player(s, "late"), "2026-12-12", 45)

    assert get_cached_aggregate_leaderboard("weekly", "2026-12-07") is None
    assert get_cached_aggregate_leaderboard("monthly", "2026-12-01") is None
    leaders = client.get("/api/leaderboard/aggregate", params=params).json()["leaders"]
    assert [l["username"] for l in leaders] == ["late"]


def test_daily_leaderboard_cache_respects_limit(engine):
    date = "2026-12-09"
    with Session(engine) as s:
        for i in range(5):
            crud.record_time(s, _player(s, f"d{i}"), date, 30 + i)

    client = TestClient(app)
    small = client.get("/api/leaderboard", params={"date": date, "limit": 2}).json()["leaders"]
    assert len(small) == 2
    # Previously the cached 2-row list was served for any later limit
    large = client.get("/api/leaderboard", params={"date": date, "limit": 5}).json()["leaders"]
    assert [l["username"] for l in large] == [f"d{i}" for i in range(5)]
