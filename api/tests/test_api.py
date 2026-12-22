import pytest
import requests

from surf import create_app
from surf.forecast import SPOTS, WIND_URL, ForecastService, ForecastUnavailable

PASSWORD = "long-enough-password"


class FakeResponse:
    def __init__(self, body):
        self.body = body

    def raise_for_status(self):
        pass

    def json(self):
        return self.body


class FakeProvider:
    def __init__(self):
        self.calls, self.down, self.wind_down = 0, False, False

    def __call__(self, url, params, timeout):
        self.calls += 1
        if self.down or (self.wind_down and url == WIND_URL):
            raise requests.ConnectionError
        fields = params["hourly"].split(",")
        hourly = {"time": ["2026-12-22T06:00"], **{f: [1.0] for f in fields}}
        return FakeResponse([{"hourly": hourly} for _ in SPOTS])


class Clock:
    now = 0

    def __call__(self):
        return self.now


@pytest.fixture
def app():
    return create_app({"SECRET_KEY": "test", "SQLALCHEMY_DATABASE_URI": "sqlite://", "SESSION_COOKIE_SECURE": False})


@pytest.fixture
def client(app):
    return app.test_client()


def signup(client, username="kai"):
    return client.post("/api/signup", json={"username": username, "password": PASSWORD})


def test_signup_login_and_logout(client):
    assert signup(client).status_code == 201
    assert client.get("/api/me").json == {"username": "kai", "favorites": []}
    assert client.post("/api/logout", json={}).status_code == 204
    assert client.get("/api/me").json is None
    assert client.post("/api/login", json={"username": "KAI", "password": PASSWORD}).status_code == 200
    assert client.post("/api/login", json={"username": "kai", "password": "wrong"}).status_code == 401


@pytest.mark.parametrize("body", [{}, [], {"username": "ab", "password": PASSWORD}, {"username": "kai", "password": "short"}, {"username": 5, "password": 5}])
def test_signup_rejects_bad_input(client, body):
    assert client.post("/api/signup", json=body).status_code == 400


def test_duplicate_username(client):
    signup(client)
    assert signup(client).status_code == 409


def test_favorites_belong_to_the_signed_in_user(app):
    kai, mele = app.test_client(), app.test_client()
    signup(kai)
    signup(mele, "mele")
    assert kai.put("/api/favorites/pipeline", json={}).json["favorites"] == ["pipeline"]
    assert kai.put("/api/favorites/pipeline", json={}).json["favorites"] == ["pipeline"]
    assert mele.get("/api/me").json["favorites"] == []
    assert kai.delete("/api/favorites/pipeline", json={}).json["favorites"] == []


def test_favorites_need_an_account_and_a_real_spot(client):
    assert client.put("/api/favorites/pipeline", json={}).status_code == 401
    signup(client)
    assert client.put("/api/favorites/nowhere", json={}).status_code == 404


def test_writes_must_be_json(client):
    assert client.post("/api/login", data={"username": "kai"}).status_code == 415


def test_forecast_is_cached_then_refreshed():
    provider, clock = FakeProvider(), Clock()
    service = ForecastService(ttl=100, get=provider, clock=clock)
    assert set(service.all()) == {s["id"] for s in SPOTS}
    service.all()
    assert provider.calls == 2  # one marine and one wind request
    clock.now = 101
    service.all()
    assert provider.calls == 4


def test_forecast_survives_an_outage_but_not_forever():
    provider, clock = FakeProvider(), Clock()
    service = ForecastService(ttl=100, retry_after=10, max_stale=1000, get=provider, clock=clock)
    service.all()
    provider.down, clock.now = True, 200
    assert service.all()
    calls = provider.calls
    service.all()
    assert provider.calls == calls  # waits before trying again
    clock.now = 1200
    with pytest.raises(ForecastUnavailable):
        service.all()


def test_waves_are_served_without_wind():
    provider = FakeProvider()
    provider.wind_down = True
    spot = ForecastService(get=provider).all()["pipeline"]
    assert spot["wave_height"] == [1.0] and spot["wind_speed_10m"] == [None]


def test_forecast_endpoint_reports_an_outage(app, client):
    provider = FakeProvider()
    provider.down = True
    app.extensions["forecast"] = ForecastService(get=provider)
    assert client.get("/api/forecast").status_code == 503


def test_missing_secret_stops_startup():
    with pytest.raises(RuntimeError):
        create_app({"SQLALCHEMY_DATABASE_URI": "sqlite://", "SECRET_KEY": None})
