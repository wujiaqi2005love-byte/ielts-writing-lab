import json

from backend import ai
from test_app import CONFIG, client


def test_guided_draft_survives_reload_without_overwriting_studio(client):
    http, _ = client
    guided = {
        "question": "Should cities build more public transport?",
        "layout": "opinion",
        "slots": {"intro_context": "It is often argued that ", "intro_position": "I agree."},
    }
    response = http.put("/api/draft", json={"essay": "Independent draft.", "guided": guided})
    assert response.status_code == 200
    saved = http.get("/api/draft").json()
    assert saved["essay"] == "Independent draft."
    assert all(saved["guided"][key] == value for key, value in guided.items())


def test_hint_receives_selected_starter_and_existing_thought(client, monkeypatch):
    http, _ = client
    suggestion = {
        "title": "便捷出行",
        "why": "接着解释立场。",
        "sentence": "It is often argued that better trains make it easier to get to work.",
    }

    async def complete(config, system, content, *, vision=False):
        context = json.loads(content)
        assert context["fragment"] == "It is often argued that "
        assert context["starter"] == "It is often argued that"
        assert context["context"] == "I support public transport."
        assert context["layout"] == "Agree or disagree / To what extent"
        assert "config" not in context and CONFIG["key"] not in content
        assert config.key.get_secret_value() == CONFIG["key"] and not vision
        return json.dumps({"options": [suggestion]})

    monkeypatch.setattr(ai, "complete", complete)
    response = http.post("/api/guided/hints", json={
        "task": "task2",
        "question": "Should cities build more public transport?",
        "layout": "opinion",
        "section": "开头",
        "field": "改写题目",
        "goal": "用自己的话表达",
        "target": 7,
        "starter": "It is often argued that",
        "fragment": "It is often argued that ",
        "context": "I support public transport.",
        "config": CONFIG,
    })
    assert response.status_code == 200
    assert response.json() == {"options": [suggestion]}
