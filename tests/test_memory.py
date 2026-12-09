from backend import ai, demo, storage
from backend.schemas import Grade

from test_app import client


def add_report(essay, *, label="主谓一致错误", code="other", severity="error", demo_mode=False, include=True):
    payload = demo.grade().model_dump()
    item = payload["corrections"][0] | {
        "original": essay.split(".")[0] + ".",
        "category": label,
        "memory_category": code,
        "severity": severity,
    }
    payload["corrections"] = [item, item] if include else []
    return storage.record("grade", demo_mode, {"essay": essay, "question": demo.QUESTION}, Grade.model_validate(payload))


def test_memory_uses_latest_distinct_reports_and_supports_legacy_labels(client):
    http, _ = client
    first = add_report("People has problems. More text.")
    add_report("People has problems.  More text.", label="subject_verb_agreement")
    second = add_report("The government need action. More text.", label="谓语问题", code="agreement")
    add_report("The sample are incorrect. More text.", demo_mode=True)
    add_report("The city need a bus. More text.", severity="suggestion")
    add_report("The child know the rule. More text.")
    add_report("The child know the rule. More text.", include=False)
    profile = http.get("/api/memory").json()
    assert (profile["essays"], profile["recurring"], profile["occurrences"]) == (4, 1, 2)
    topic, = profile["topics"]
    assert topic["title"] == "主谓一致"
    assert topic["essay_count"] == 2
    assert len(topic["examples"]) == 2
    assert topic["examples"][0]["report_id"] == second["id"]
    assert first["id"] not in {e["report_id"] for e in topic["examples"]}


def test_memory_does_not_merge_unrelated_other_categories(client):
    http, _ = client
    add_report("Hello.", label="重复表达")
    add_report("World.", label="连接词误用")
    profile = http.get("/api/memory").json()
    assert profile["recurring"] == 0
    assert len(profile["topics"]) == 2


def test_model_discovery_needs_no_selected_model(client, monkeypatch):
    http, db = client
    import httpx

    real_client = httpx.AsyncClient

    def handler(request):
        assert request.method == "GET"
        assert str(request.url) == "https://provider.example/api/v1/models"
        assert request.headers.get("authorization") == "Bearer test-discovery-secret"
        return httpx.Response(200, json={"data": [
            {"id": "vision-model", "name": "Vision", "architecture": {"input_modalities": ["text", "image"]}},
            {"id": "plain", "input_modalities": ["text"]},
            {"id": "unknown"},
            {"id": "test-discovery-secret"},
            {"id": None},
        ]})

    monkeypatch.setattr(ai.httpx, "AsyncClient", lambda **kw: real_client(transport=httpx.MockTransport(handler), **kw))
    response = http.post("/api/models", json={
        "base_url": "https://provider.example/api/v1/chat/completions",
        "key": "test-discovery-secret",
    })
    assert response.status_code == 200
    assert response.json() == {"models": [
        {"id": "plain", "name": "plain", "vision": False},
        {"id": "unknown", "name": "unknown", "vision": None},
        {"id": "vision-model", "name": "Vision", "vision": True},
    ]}
    assert all(b"test-discovery-secret" not in path.read_bytes() for path in db.parent.glob("test.sqlite3*"))


def test_model_discovery_errors_allow_manual_input(client, monkeypatch):
    http, _ = client
    import httpx

    real_client = httpx.AsyncClient
    def handler(request):
        if request.url.path == "/v1/models":
            return httpx.Response(404, text="do-not-return-secret")
        return httpx.Response(200, json={"incompatible": []})

    monkeypatch.setattr(ai.httpx, "AsyncClient", lambda **kw: real_client(transport=httpx.MockTransport(handler), **kw))
    missing = http.post("/api/models", json={"base_url": "https://provider.example/v1"})
    assert missing.status_code == 502
    assert "手动" in missing.json()["detail"]
    assert "do-not-return-secret" not in missing.text
    wrong = http.post("/api/models", json={"base_url": "https://provider.example/v2"})
    assert wrong.status_code == 502
    assert "不兼容" in wrong.json()["detail"]
