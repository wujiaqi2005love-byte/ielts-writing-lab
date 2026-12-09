import base64
import json
from datetime import UTC, datetime, timedelta
from email.utils import format_datetime

import httpx

from backend import ai, news, usage
from test_app import CONFIG, client


def test_feed_accepts_dated_publisher_articles_and_filters_other_domains():
    now = datetime.now(UTC)

    def item(title, domain, date):
        return f"""<item><title>{title}</title><link>https://news.google.com/rss/articles/1</link>
            <source url="https://{domain}">{domain}</source><pubDate>{format_datetime(date)}</pubDate></item>"""

    raw = ("<rss><channel>" + item("Japan update - bbc.com", "bbc.com", now)
           + item("Lookalike", "malicious-bbc.com", now)
           + item("Outdated", "cnn.com", now - timedelta(days=9)) + "</channel></rss>").encode()
    rows = news.parse_feed(raw, now=now)
    assert [(item["title"], item["source"]) for item in rows] == [("Japan update", "BBC News")]


def test_sentence_translation_preserves_input_and_checks_count(client, monkeypatch):
    http, _ = client

    async def complete(config, prompt, content, **kwargs):
        assert "First sentence." in content
        return json.dumps({"zh": ["第一句。", "第二句。"]})

    monkeypatch.setattr(ai, "complete", complete)
    payload = {"config": CONFIG, "sentences": ["First sentence.", "Second sentence."]}
    assert http.post("/api/news/translate", json=payload).json()["sentences"][0] == {"en": "First sentence.", "zh": "第一句。"}
    assert http.post("/api/news/translate", json=payload | {"sentences": ["First sentence."]}).status_code == 502


def test_ranking_only_returns_existing_sources(client, monkeypatch):
    http, _ = client

    async def complete(*args, **kwargs):
        return '{"ids":["fake","b","b"]}'

    monkeypatch.setattr(ai, "complete", complete)
    result = http.post("/api/news/rank", json={"country": "United Kingdom", "config": CONFIG, "headlines": [
        {"id": "a", "title": "Title A", "source": "BBC News"}, {"id": "b", "title": "Title B", "source": "ABC News"},
    ]})
    assert result.json() == {"ids": ["b"]}


def test_usage_distinguishes_missing_tokens_reported_cost_and_speech(client):
    http, _ = client
    usage.record("https://openrouter.ai/api/v1/chat/completions", "writer", {"prompt_tokens": 2000, "completion_tokens": 300, "cost": 0.002})
    usage.record("https://openrouter.ai/api/v1/chat/completions", "writer", {"prompt_tokens": 1000, "completion_tokens": 50})
    usage.record("https://api.example.com/v1/chat/completions", "text")
    usage.record("https://api.example.com/v1/audio/speech", "speech", characters=55)
    now = datetime.now(UTC)
    result = http.get("/api/usage", params={"start": now - timedelta(hours=1), "end": now + timedelta(hours=1)})
    rows = {row["model"]: row for row in result.json()["rows"]}
    assert rows["speech"]["characters"] == 55
    assert rows["text"]["missing_usage"] == 1
    assert rows["writer"]["reported_usd"] == 0.002
    assert rows["writer"]["unpriced_input"] == 1000
    assert rows["writer"]["input_tokens"] == 3000


def test_speech_adapters_and_balance(client, monkeypatch):
    http, _ = client
    wav = b"RIFF\x24\x00\x00\x00WAVEfmt "

    def handler(request):
        assert request.headers["authorization"] == "Bearer session-test-secret"
        if request.url.path == "/v1/platform/balance":
            return httpx.Response(200, json={"balance_infos": [{"currency": "CNY", "total_available": "50.00", "frozen_balance": "0.50"}]})
        if request.url.path == "/v1/platform/usage/daily":
            assert request.url.params["start_date"] == request.url.params["end_date"] == "2026-12-01"
            return httpx.Response(200, json={"data": [
                {"currency": "CNY", "consumed_amount": "0.20", "masked_api_key": "ignored"},
                {"currency": "CNY", "consumed_amount": "0.30"},
            ]})
        if request.url.path == "/v1/platform/token_plan":
            return httpx.Response(200, json={"quota": {"remaining_credits": 3_000_000_000}})
        if request.url.host == "api.deepseek.com":
            assert request.url.path == "/user/balance"
            return httpx.Response(200, json={"balance_infos": [{"currency": "CNY", "total_balance": "9.90"}]})
        body = json.loads(request.content)
        if request.url.host == "api.xiaomimimo.com":
            assert request.url.path == "/v1/chat/completions"
            assert body["audio"]["voice"] == "Mia"
            return httpx.Response(200, json={"choices": [{"message": {"audio": {"data": base64.b64encode(wav).decode()}}}]})
        assert request.url.path == "/v1/audio/speech"
        assert body["input"] == "Hello world."
        return httpx.Response(200, content=b"ID3 audio sample", headers={"Content-Type": "audio/mpeg"})

    real_client = httpx.AsyncClient
    monkeypatch.setattr(ai.httpx, "AsyncClient", lambda **kw: real_client(transport=httpx.MockTransport(handler), **kw))
    for endpoint, model, voice, mime in (
        ("https://api.xiaomimimo.com/v1", "mimo-v2.5-tts", "Mia", "audio/wav"),
        ("https://example.com/v1", "tts", "alloy", "audio/mpeg"),
    ):
        result = http.post("/api/news/speech", json={
            "config": CONFIG | {"base_url": endpoint}, "text": "Hello world.", "model": model, "voice": voice,
        })
        assert result.headers["content-type"] == mime
    wallet = http.post("/api/balance", json=CONFIG | {"base_url": "https://api.deepseek.com/v1"})
    assert wallet.json()["amounts"] == [{"currency": "CNY", "value": 9.9}]
    mimo = http.post("/api/balance?day=2026-12-01", json=CONFIG | {"base_url": "https://api.xiaomimimo.com/v1"}).json()
    assert mimo["amounts"] == [{"currency": "CNY", "value": 49.5}]
    assert mimo["daily_amounts"] == [{"currency": "CNY", "value": 0.5}]
    assert mimo["daily_date"] == "2026-12-01"
    plan = http.post("/api/balance", json=CONFIG | {"base_url": "https://token-plan-cn.xiaomimimo.com/v1"})
    assert plan.json()["credits"] == 3_000_000_000
    assert http.post("/api/balance", json=CONFIG).json()["kind"] == "unsupported"
