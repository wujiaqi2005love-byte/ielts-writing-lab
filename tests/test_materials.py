import json
from datetime import UTC, datetime

from backend import ai, article_source, materials, news
from test_app import CONFIG, client

ARTICLE = {
    "id": "1" * 24, "title": "A new approach to public transport",
    "source": "BBC News", "url": "https://www.bbc.com/news/articles/example",
    "published": datetime.now(UTC).isoformat(), "snippet": "The report describes changes to a bus network.",
}
QUESTION = "Public transport should be free in large cities. To what extent do you agree?"


def test_topic_search_without_key_and_ai_plan(client, monkeypatch):
    http, _ = client
    searches = []

    async def topic_stories(terms, category=None):
        searches.append(list(terms))
        return [ARTICLE]

    async def complete(*args, **kwargs):
        return json.dumps({"category": "cities", "topic": "公共交通", "question_type": "同意或不同意",
                           "queries": ['public transport', 'affordable buses']})

    monkeypatch.setattr(news, "topic_stories", topic_stories)
    monkeypatch.setattr(ai, "complete", complete)

    payload = {"task": "task2", "question": QUESTION}
    fallback = http.post("/api/materials/discover", json=payload).json()
    assert fallback["plan"]["category"] == "cities"
    assert searches[0] == ["public transport", "cities"]
    assert fallback["articles"][0]["id"] == ARTICLE["id"]

    result = http.post("/api/materials/discover", json=payload | {"config": CONFIG}).json()
    assert result["plan"]["question_type"] == "同意或不同意"
    assert searches[1] == ["public transport", "affordable buses"]

    overridden = http.post("/api/materials/discover", json=payload | {"keywords": "electric bus"}).json()
    assert overridden["plan"]["queries"] == ["electric bus"]


def test_earnings_gap_exam_wording_adds_news_keywords(client, monkeypatch):
    http, _ = client
    question = ("The best way to make society happier is to ensure that the richest and poorest "
                "people have the smallest differences in earnings. To what extent do you agree?")

    async def fetch(terms, category=None):
        assert "income inequality" in terms
        assert "income gap" in terms
        return [ARTICLE]

    async def complete(*args, **kwargs):
        return json.dumps({"category": "society", "topic": "社会福祉", "question_type": "同意或不同意",
                           "queries": ["smallest differences in earnings", "equality and social happiness"]})

    monkeypatch.setattr(ai, "complete", complete)
    monkeypatch.setattr(news, "topic_stories", fetch)
    base = {"task": "task2", "question": question}
    assert http.post("/api/materials/discover", json=base).json()["plan"]["category"] == "economy"
    result = http.post("/api/materials/discover", json=base | {"config": CONFIG}).json()
    assert result["plan"]["queries"] == ["smallest differences in earnings", "income inequality", "income gap"]


def test_analysis_keeps_excerpt_and_rejects_unaligned_sentences(client, monkeypatch):
    http, _ = client
    notes = materials.sample().notes

    async def unavailable(*args):
        return None

    monkeypatch.setattr(article_source, "read", unavailable)

    async def complete(*args, **kwargs):
        return notes.model_dump_json()

    monkeypatch.setattr(ai, "complete", complete)
    payload = {
        "task": "task2", "question": QUESTION, "plan": materials.sample().plan.model_dump(),
        "article": ARTICLE, "config": CONFIG,
    }
    good = http.post("/api/materials/analyze", json=payload | {"excerpt": [line.en for line in notes.lines]})
    assert good.status_code == 200
    assert good.json()["basis"] == "excerpt"
    assert good.json()["notes"]["lines"][0]["en"] == notes.lines[0].en
    assert http.post("/api/materials/analyze", json=payload | {"excerpt": ["An altered sentence."]}).status_code == 502
    for expression in notes.expressions:
        expression.highlight = "This phrase appears nowhere."
    assert http.post("/api/materials/analyze", json=payload).status_code == 502


def test_one_click_analysis_reads_public_article_and_reports_fallback(client, monkeypatch):
    http, _ = client
    original = "City officials said that higher wages can ease financial pressure under certain conditions."
    notes = materials.sample().notes
    notes.expressions[0].source_quote = "ease financial pressure"
    notes.expressions[1].source_quote = "A phrase not supported by any original"
    seen = []

    async def reader(*args):
        return article_source.ArticleText(ARTICLE["url"], ARTICLE["title"], original)

    async def complete(config, system, content, **kwargs):
        seen.append(json.loads(content))
        return notes.model_dump_json()

    monkeypatch.setattr(article_source, "read", reader)
    monkeypatch.setattr(ai, "complete", complete)
    payload = {"question": QUESTION, "task": "task2", "article": ARTICLE, "config": CONFIG,
               "plan": materials.sample().plan.model_dump()}
    result = http.post("/api/materials/analyze", json=payload).json()
    assert result["basis"] == "article"
    assert "公开正文" in result["source_note"]
    assert seen[0]["public_article"] == original
    assert result["notes"]["expressions"][0]["source_quote"] == "ease financial pressure"
    assert result["notes"]["expressions"][1]["source_quote"] == ""
    assert original not in json.dumps(result)

    async def unavailable(*args):
        return None

    monkeypatch.setattr(article_source, "read", unavailable)
    fallback = http.post("/api/materials/analyze", json=payload).json()
    assert fallback["basis"] == "feed"
    assert "未能读取" in fallback["source_note"]
    assert "public_article" not in seen[-1]


def test_library_reopens_filed_notes_and_avoids_duplicate_saves(client):
    http, db = client
    card = http.get("/api/materials/demo").json()
    original = http.post("/api/materials", json=card | {"config": CONFIG}).json()
    filing = {"category": "society", "tags": ["收入", "收入", "反方"], "personal_note": "还可以考虑房租。"}
    filed = http.put(f"/api/materials/{original['id']}", json=filing).json()
    assert filed["filing"]["tags"] == ["收入", "反方"]
    assert filed["filing"]["category"] == "society"
    assert http.post("/api/materials", json=card).json() == filed
    assert http.get("/api/materials").json()["items"] == [filed]
    assert all(CONFIG["key"].encode() not in path.read_bytes() for path in db.parent.glob("test.sqlite3*"))
