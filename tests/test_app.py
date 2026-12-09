from copy import deepcopy

import pytest
from fastapi.testclient import TestClient

from backend import ai, demo
from backend.main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    db = tmp_path / "test.sqlite3"
    monkeypatch.setenv("IELTS_DB", str(db))
    with TestClient(app, base_url="http://localhost") as client:
        yield client, db


def test_demo_workflow_and_persistence(client):
    http, _ = client
    assert http.get("/api/health").json()["status"] == "ok"
    sample = http.get("/api/demo").json()
    assert http.put("/api/draft", json=sample | {"target": 7}).status_code == 200
    assert http.get("/api/draft").json()["essay"] == sample["essay"]
    lesson = http.post("/api/lesson", json=sample).json()
    assert len(lesson["report"]["sentences"]) == 12
    assert all(s["original"] in sample["reference"] for s in lesson["report"]["sentences"])
    grade = http.post("/api/grade", json=sample).json()
    assert set(grade["report"]["criteria"]) == {"task", "coherence", "lexical", "grammar"}
    assert grade["report"]["lower"] <= grade["report"]["upper"]
    listed = http.get("/api/history").json()
    assert [h["id"] for h in listed] == [grade["id"], lesson["id"]]
    assert http.get(f'/api/history/{grade["id"]}').json()["source"]["essay"] == sample["essay"]


def test_demo_does_not_score_unrelated_draft(client):
    http, _ = client
    assert http.post("/api/grade", json={"question": demo.QUESTION, "essay": "Different essay."}).status_code == 400
    assert http.get("/api/history").json() == []


CONFIG = {"base_url": "https://example.com/v1", "text_model": "writer", "vision_model": "reader", "key": "session-test-secret"}


def test_live_workflow_filters_non_verbatim_evidence_and_excludes_config(client, monkeypatch):
    http, db = client

    async def complete(config, system, content, *, vision=False):
        report = deepcopy(demo.grade())
        report.corrections[0].original = "A quote absent from the essay."
        report.criteria.task.evidence = ["A hallucinated quote.", "I partly agree with this view."]
        return report.model_dump_json()

    monkeypatch.setattr(ai, "complete", complete)
    result = http.post("/api/grade", json={"question": demo.QUESTION, "essay": demo.ESSAY, "config": CONFIG})
    assert result.status_code == 200
    row = result.json()
    assert row["demo"] == 0
    assert "config" not in row["source"]
    assert row["report"]["criteria"]["task"]["evidence"] == ["I partly agree with this view."]
    assert len(row["report"]["corrections"]) == 2
    assert all(CONFIG["key"].encode() not in path.read_bytes() for path in db.parent.glob("test.sqlite3*"))


def test_vision_labels_pages_and_returns_unconfirmed_text(client, monkeypatch):
    http, _ = client

    async def complete(config, system, content, *, vision=False):
        assert vision and len(content) == 6
        assert content[0]["text"] == "QUESTION page 1 of 1"
        assert content[2]["text"] == "REFERENCE page 1 of 2"
        assert content[4]["text"] == "REFERENCE page 2 of 2"
        assert content[5]["image_url"]["url"].startswith("data:image/png;base64,")
        return '{"question":"Prompt","reference":"Passage","chart":"","notes":[]}'

    monkeypatch.setattr(ai, "complete", complete)
    image = {"mime": "image/png", "data": "iVBORw0KGgo="}
    reply = http.post("/api/recognize", json={"config": CONFIG, "question_images": [image], "reference_images": [image, image]})
    assert reply.json()["reference"] == "Passage"
    assert http.get("/api/draft").json() is None


def test_bad_inputs_and_upstream_output_do_not_leak_key(client, monkeypatch):
    http, _ = client
    assert http.post("/api/connect", json=CONFIG | {"base_url": "http://example.com"}).status_code == 400
    invalid = http.post("/api/connect", json=CONFIG | {"text_model": ""})
    assert invalid.status_code == 422 and CONFIG["key"] not in invalid.text
    assert http.post("/api/connect", json=CONFIG, headers={"Sec-Fetch-Site": "cross-site"}).status_code == 403

    async def complete(*args, **kwargs):
        return CONFIG["key"]

    monkeypatch.setattr(ai, "complete", complete)
    fail = http.post("/api/grade", json={"question": demo.QUESTION, "essay": demo.ESSAY, "config": CONFIG})
    assert fail.status_code == 502 and CONFIG["key"] not in fail.text


def test_openai_wire_format(client, monkeypatch):
    import httpx

    http, _ = client
    real_client = httpx.AsyncClient

    def handle(request):
        assert request.url == "https://example.com/v1/chat/completions"
        assert request.headers["authorization"] == "Bearer session-test-secret"
        import json
        body = json.loads(request.content)
        model = body["model"]
        if model == "reader":
            assert body["messages"][1]["content"][1]["type"] == "image_url"
        else:
            assert model == "writer"
        return httpx.Response(200, json={"choices": [{"message": {"content": "OK"}}]})

    monkeypatch.setattr(ai.httpx, "AsyncClient", lambda **kw: real_client(transport=httpx.MockTransport(handle), **kw))
    for kind in ("text", "vision"):
        response = http.post(f"/api/connect?kind={kind}", json=CONFIG)
        assert response.json() == {"connected": True}
