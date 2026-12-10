from datetime import UTC, datetime, timedelta
import json

from backend import ai, article_source, news, practice
from test_app import CONFIG, client


def test_shared_vocabulary_deduplicates_and_schedules_reviews(client, monkeypatch):
    http, _ = client
    clock = datetime(2026, 12, 10, 8, tzinfo=UTC)
    monkeypatch.setattr(practice, "now", lambda: clock)
    first = http.post("/api/vocabulary", json={"word": "Garden", "context": "A garden has opened."}).json()
    saved = http.post("/api/vocabulary", json={"word": " garden ", "meaning": "花园"}).json()
    assert saved["id"] == first["id"]
    assert saved["meaning"] == "花园" and saved["context"] == first["context"]
    assert http.get("/api/vocabulary").json() == [saved]

    route = f'/api/vocabulary/{saved["id"]}/review'
    remembered = http.post(route, json={"remembered": True}).json()
    assert remembered["step"] == 1 and datetime.fromisoformat(remembered["due"]) == clock + timedelta(days=1)
    assert http.post(route, json={"remembered": True}).json() == remembered
    clock += timedelta(days=1)
    forgotten = http.post(route, json={"remembered": False}).json()
    assert forgotten["step"] == 0 and datetime.fromisoformat(forgotten["due"]) == clock + timedelta(minutes=10)


def test_news_passage_uses_requested_level_and_public_source(client, monkeypatch):
    http, _ = client

    async def stories(terms, category):
        assert terms[0] == "education" and category == "education"
        return [{"title": "Schools launch new project", "snippet": "A reading project.", "source": "BBC News",
                 "url": "https://www.bbc.com/news/example", "published": "2026-12-10T08:00:00Z"}]

    async def read(url, source, title):
        return article_source.ArticleText(url, title, "Students will read at lunchtime.")

    async def complete(config, system, content, *, vision=False):
        context = json.loads(content)
        assert context["level"] == "A2" and context["article"] == "Students will read at lunchtime."
        assert "config" not in context
        return json.dumps({"title": "School Project", "sentences": [
            {"en": "Students read books.", "zh": "学生读书。"},
            {"en": "They read at lunchtime.", "zh": "他们在午餐时间读书。"},
            {"en": "It is a new project.", "zh": "这是一个新项目。"},
        ]})

    monkeypatch.setattr(news, "topic_stories", stories)
    monkeypatch.setattr(article_source, "read", read)
    monkeypatch.setattr(ai, "complete", complete)
    response = http.post("/api/practice/passage", json={"level": "A2", "topic": "education", "config": CONFIG})
    assert response.status_code == 200
    assert response.json()["source"] == "BBC News" and len(response.json()["sentences"]) == 3
