import asyncio

import httpx

from backend import article_source


TITLE = "Why cities are investing in their bus networks"
TEXT = ("City officials described a plan to make the network more reliable for people who travel between residential areas and their workplaces. "
        "The report sets out how a more dependable schedule can improve access to facilities and reduce the time that commuters spend waiting each day.")
SECOND = ("A researcher cited in the report pointed out that service frequency matters when travellers decide whether to use buses. "
          "The programme also includes planned changes to routes, fares and interchanges, with a focus on places that are currently underserved by public transport. The article discusses the importance of access for both workers and students.")


def test_extracts_visible_article_and_ignores_hidden_text():
    markup = f"""<html><h1>{TITLE}</h1><article><p>{TEXT}</p><p>{SECOND}</p>
        <div hidden><p>SECRET BODY copies should never be sent to the model.</p></div>
        <aside><p>Unrelated navigation text sits here and is excluded.</p></aside></article></html>"""
    title, body = article_source.extract_text(markup, "BBC News", TITLE)
    assert title == TITLE
    assert TEXT in body and SECOND in body
    assert "SECRET BODY" not in body and "Unrelated navigation" not in body
    assert article_source.extract_text(markup, "BBC News", "A different unrelated story") is None


def test_article_fetch_rejects_unrecognized_redirect():
    called = []

    async def check():
        def respond(request):
            called.append(str(request.url))
            return httpx.Response(302, headers={"location": "https://www.bbc.com.unrelated.test/news"})
        async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
            data = await article_source.public_page(client, "https://www.bbc.com/news/article", {"www.bbc.com"}, "text/html")
            assert data is None
    asyncio.run(check())
    assert called == ["https://www.bbc.com/news/article"]
    assert article_source.url_host("https://www.bbc.com:8000/") == ""
    assert article_source.url_host("https://user@www.bbc.com/") == ""


def test_topic_search_keeps_broad_matches_when_exact_phrase_is_empty(monkeypatch):
    from backend import news

    queries = []

    async def reader(client, url, **kwargs):
        if "params" not in kwargs:
            return []
        search = kwargs["params"]["q"]
        queries.append(search)
        if search.startswith('"gap in household earnings"'):
            return []
        return [{"id": "report", "title": "New report examines household earnings gaps",
                 "source": "BBC News", "url": "https://www.bbc.com/news/articles/example",
                 "published": "2026-12-09T00:00:00+00:00", "snippet": ""}]

    async def no_bbc(*args):
        return []

    monkeypatch.setattr(news, "read_feed", reader)
    monkeypatch.setattr(article_source, "search_bbc_topics", no_bbc)
    result = asyncio.run(news.topic_stories(["gap in household earnings"], "economy"))
    assert any(query.startswith("gap in household earnings when:30d") for query in queries)
    assert any(query.startswith('"gap in household earnings" when:30d') for query in queries)
    assert [row["id"] for row in result] == ["report"]


def test_headline_resolution_checks_title_and_publisher():
    xml = f"""<rss><channel>
      <item><title>{TITLE}</title><link>https://different.test/story</link></item>
      <item><title>Something else altogether</title><link>https://www.bbc.com/news/other</link></item>
      <item><title>{TITLE}</title><link>https://www.bing.com/news/apiclick.aspx?url=https%3A%2F%2Fwww.bbc.com%2Fnews%2Factual</link></item>
      </channel></rss>""".encode()
    assert list(article_source.rss_matches(xml, TITLE, {"www.bbc.com"})) == ["https://www.bbc.com/news/actual"]
