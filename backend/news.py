import asyncio
import hashlib
import json
import re
import time
from datetime import UTC, datetime, timedelta
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, Field
from . import ai
from .schemas import ModelConfig, Text

PUBLISHERS = {
    "bbc.com": "BBC News", "bbc.co.uk": "BBC News", "cnn.com": "CNN",
    "abcnews.go.com": "ABC News", "abcnews.com": "ABC News",
    "abc.net.au": "ABC Australia", "reuters.com": "Reuters", "apnews.com": "Associated Press",
    "theguardian.com": "The Guardian",
}
WORLD_FEEDS = {
    "https://feeds.bbci.co.uk/news/world/rss.xml": "BBC News",
    "https://abcnews.go.com/abcnews/internationalheadlines": "ABC News",
}
ALIASES = {
    "US": ("United States", "U.S.", "USA", "American", "Washington", "White House"),
    "GB": ("United Kingdom", "UK", "Britain", "British", "London", "England", "Scotland", "Wales"),
    "CN": ("China", "Chinese", "Beijing", "Shanghai"),
    "JP": ("Japan", "Japanese", "Tokyo"),
    "KR": ("South Korea", "Korean", "Seoul"),
    "RU": ("Russia", "Russian", "Moscow"),
    "CZ": ("Czech Republic", "Czechia", "Prague"),
    "AE": ("United Arab Emirates", "UAE", "Dubai", "Abu Dhabi"),
}
WINDOW = timedelta(days=7)
CACHE: dict[tuple[str, str], tuple[float, list[dict]]] = {}
WORLD_CACHE: tuple[float, list[dict]] = (0, [])


class PlainText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, text):
        self.parts.append(text)


def clean(text):
    parser = PlainText()
    parser.feed(text or "")
    return " ".join(" ".join(parser.parts).split())


def host_allowed(host, domain):
    return host == domain or host.endswith("." + domain)


def parse_feed(raw, publisher="", now=None, window=WINDOW):
    now = now or datetime.now(UTC)
    if b"<!DOCTYPE" in raw.upper():
        return []
    root = ET.fromstring(raw)
    items = []
    for node in root.findall("./channel/item")[:100]:
        try:
            published = parsedate_to_datetime(node.findtext("pubDate", ""))
            if published.tzinfo is None:
                published = published.replace(tzinfo=UTC)
            link = node.findtext("link", "").strip()
            url = urlsplit(link)
            source = node.find("source")
            domain = urlsplit(source.get("url", "")).hostname if source is not None else url.hostname
        except (ValueError, OverflowError):
            continue
        if (not now - window <= published <= now + timedelta(minutes=15) or url.scheme != "https"
                or url.username or url.password or not url.hostname):
            continue
        label = next((name for host, name in PUBLISHERS.items() if host_allowed(domain or "", host)), "")
        if not label or (not host_allowed(url.hostname, "news.google.com")
                         and not any(host_allowed(url.hostname, host) for host in PUBLISHERS)):
            continue
        title = clean(node.findtext("title", ""))
        source_name = clean(source.text) if source is not None else ""
        if source_name:
            title = title.removesuffix(" - " + source_name)
        if not title or re.search(r'\|\s*(latest|breaking)\b|^latest (news|updates)\b', title, re.I):
            continue
        # Google News description markup repeats the headline and includes unrelated stories.
        snippet = " ".join(clean(node.findtext("description", "")).split()[:22]) if publisher else ""
        items.append({
            "id": hashlib.sha256(link.encode()).hexdigest()[:24],
            "title": title[:350], "source": label, "url": link,
            "published": published.astimezone(UTC).isoformat(timespec="seconds"), "snippet": snippet,
        })
    return items


async def read_feed(client, url, *, publisher="", params=None, window=WINDOW):
    async with client.stream("GET", url, params=params) as response:
        response.raise_for_status()
        data = bytearray()
        async for chunk in response.aiter_bytes():
            data.extend(chunk)
            if len(data) > 2_000_000:
                raise ValueError("RSS response exceeded size limit")
    return parse_feed(bytes(data), publisher, window=window)


def unique(items):
    by_title = {}
    for item in items:
        fingerprint = re.sub(r"[^a-z0-9]+", " ", item["title"].lower()).strip()
        existing = by_title.get(fingerprint)
        if not existing or bool(item["snippet"]) > bool(existing["snippet"]):
            by_title[fingerprint] = item
    return sorted(by_title.values(), key=lambda item: item["published"], reverse=True)


async def stories(code: str, name: str, fresh: bool = False):
    global WORLD_CACHE
    terms = ALIASES.get(code, (name,))
    cache_key = (code, name)
    saved = CACHE.get(cache_key)
    if not fresh and saved and time.monotonic() - saved[0] < 600:
        return saved[1]
    query = "(" + " OR ".join('"' + term + '"' for term in terms[:3]) + ") when:7d (" + " OR ".join(
        "site:" + domain for domain in PUBLISHERS
    ) + ")"
    async with httpx.AsyncClient(timeout=9, follow_redirects=True, headers={"User-Agent": "IELTSWritingLab/0.1 (local RSS reader)"}) as client:
        jobs = [read_feed(client, "https://news.google.com/rss/search", params={"q": query, "hl": "en-US", "gl": "US", "ceid": "US:en"})]
        if time.monotonic() - WORLD_CACHE[0] >= 600 or not WORLD_CACHE[0]:
            jobs.extend(read_feed(client, url, publisher=publisher) for url, publisher in WORLD_FEEDS.items())
        found = await asyncio.gather(*jobs, return_exceptions=True)
    direct = [item for result in found[1:] if isinstance(result, list) for item in result]
    if any(isinstance(result, list) for result in found[1:]):
        WORLD_CACHE = (time.monotonic(), direct)
    haystack = re.compile(r"(?<!\w)(?:" + "|".join(re.escape(term) for term in terms) + r")(?!\w)", re.I)
    cutoff = (datetime.now(UTC) - WINDOW).isoformat(timespec="seconds")
    matched = [item for item in WORLD_CACHE[1] if item["published"] >= cutoff and haystack.search(item["title"] + " " + item["snippet"])]
    if not matched and not isinstance(found[0], list) and not WORLD_CACHE[0]:
        raise HTTPException(502, "暂时无法连接新闻源，请检查网络后刷新。")
    result = unique((found[0] if isinstance(found[0], list) else []) + matched)
    result.sort(key=lambda item: bool(haystack.search(item['title'])), reverse=True)
    result = result[:16]
    if len(CACHE) >= 300:
        CACHE.pop(next(iter(CACHE)))
    # Avoid keeping a transient failed search as a successful empty result.
    if result or isinstance(found[0], list):
        CACHE[cache_key] = (time.monotonic(), result)
    return result


TOPIC_FEEDS = {
    "education": ("https://feeds.bbci.co.uk/news/education/rss.xml", "https://www.theguardian.com/education/rss"),
    "technology": ("https://feeds.bbci.co.uk/news/technology/rss.xml", "https://www.theguardian.com/technology/rss"),
    "environment": ("https://feeds.bbci.co.uk/news/science_and_environment/rss.xml", "https://www.theguardian.com/environment/rss"),
    "health": ("https://feeds.bbci.co.uk/news/health/rss.xml", "https://www.theguardian.com/society/health/rss"),
    "economy": ("https://feeds.bbci.co.uk/news/business/rss.xml", "https://www.theguardian.com/business/economics/rss"),
    "cities": ("https://www.theguardian.com/uk/transport/rss", "https://www.theguardian.com/society/housing/rss"),
    "culture": ("https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml", "https://www.theguardian.com/culture/rss"),
}
TERM_STOP = {"the", "and", "for", "from", "to", "in", "on", "how", "with", "your", "are", "of"}


async def topic_stories(terms, category=None):
    from . import article_source

    publishers = " OR ".join("site:" + domain for domain in PUBLISHERS)
    async with httpx.AsyncClient(timeout=9, follow_redirects=True, headers={"User-Agent": "IELTSWritingLab/0.1 (local RSS reader)"}) as client:
        # Search broadly as well as by phrase: exact matching can miss a topic
        # reported under different wording. Relevance still determines result order.
        queries = list(dict.fromkeys([*terms, *(f'"{term}"' for term in terms if " " in term)]))
        jobs = [read_feed(client, "https://news.google.com/rss/search", params={
            "q": f'{query} when:30d ({publishers})', "hl": "en-US", "gl": "US", "ceid": "US:en",
        }, window=timedelta(days=30)) for query in queries]
        sources = TOPIC_FEEDS.get(category, ()) + ("https://feeds.bbci.co.uk/news/world/rss.xml",)
        jobs.extend(read_feed(client, url, publisher="direct", window=timedelta(days=30)) for url in sources)
        jobs.append(article_source.search_bbc_topics(client, terms[0]))
        results = await asyncio.gather(*jobs, return_exceptions=True)
    if not any(isinstance(result, list) for result in results):
        raise HTTPException(502, "暂时无法连接新闻源，请稍后再试。")
    term_sets = [set(re.findall(r"[a-z0-9]{2,}", term)) - TERM_STOP for term in terms]

    def relevance(article):
        title = article["title"].casefold()
        headline = set(re.findall(r"[a-z0-9]{2,}", title))
        whole = headline | set(re.findall(r"[a-z0-9]{2,}", article["snippet"].casefold()))
        exact = any(re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w)", title) for term in terms)
        overlap = max((len(whole & tokens) / len(tokens) for tokens in term_sets if tokens), default=0)
        return (int(exact), overlap, urlsplit(article['url']).hostname != 'news.google.com', bool(article['snippet']))

    found = [item for i, items in enumerate(results) if isinstance(items, list) for item in items
             if i < len(queries) or relevance(item)[1] >= .67]
    if not found and not any(isinstance(result, list) for result in results[:len(queries)]):
        raise HTTPException(502, "新闻检索暂时不可用，请稍后重试。")
    by_id = {article["id"]: article for article in found}
    ranked = unique(by_id.values())
    ranked.sort(key=relevance, reverse=True)
    return ranked[:12]


class SentencePair(BaseModel):
    en: Text
    zh: Text


class Reading(BaseModel):
    title_zh: Text
    sentences: list[SentencePair] = Field(min_length=1, max_length=12)


class ReadingRequest(BaseModel):
    title: Text
    source: Text
    snippet: str = Field(default="", max_length=1200)
    config: ModelConfig


class TranslateRequest(BaseModel):
    sentences: list[Text] = Field(min_length=1, max_length=60)
    config: ModelConfig


class Translation(BaseModel):
    zh: list[Text] = Field(min_length=1, max_length=60)


class Headline(BaseModel):
    id: str = Field(min_length=1, max_length=40)
    title: str = Field(min_length=1, max_length=350)
    source: str = Field(min_length=1, max_length=90)
    published: datetime | None = None


class RankRequest(BaseModel):
    country: str = Field(min_length=2, max_length=85)
    headlines: list[Headline] = Field(min_length=1, max_length=16)
    config: ModelConfig


class Ranking(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=16)


async def rank(payload: RankRequest):
    result = await ai.structured(payload.config, "news_rank", payload.model_dump_json(exclude={"config"}), Ranking)
    allowed = {headline.id for headline in payload.headlines}
    ids = [item for item in dict.fromkeys(result.ids) if item in allowed]
    if not ids:
        raise HTTPException(502, "模型没有返回可用的新闻排序。仍可阅读原始列表。")
    return {"ids": ids}


async def reading(payload: ReadingRequest):
    source = payload.model_dump(exclude={"config"})
    return await ai.structured(payload.config, "news", json.dumps(source, ensure_ascii=False), Reading)


async def translate(payload: TranslateRequest):
    if sum(len(sentence) for sentence in payload.sentences) > 14000:
        raise HTTPException(400, "请分段翻译，每次不超过 14000 字符。")
    result = await ai.structured(payload.config, "news_translate", json.dumps(payload.sentences, ensure_ascii=False), Translation)
    if len(result.zh) != len(payload.sentences):
        raise HTTPException(502, "模型返回的译句数量不匹配，请缩短段落后重试。")
    return {"sentences": [SentencePair(en=en, zh=zh) for en, zh in zip(payload.sentences, result.zh, strict=True)]}
