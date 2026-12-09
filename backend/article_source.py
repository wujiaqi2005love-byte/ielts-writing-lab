import asyncio
import hashlib
import re
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urljoin, urlsplit, urlunsplit
from xml.etree import ElementTree

import httpx
from bs4 import BeautifulSoup

from . import news

# Only public, known publisher hosts are usable for article-text requests.
PUBLISHER_HOSTS = {
    "BBC News": {"bbc.com", "www.bbc.com", "bbc.co.uk", "www.bbc.co.uk"},
    "CNN": {"cnn.com", "www.cnn.com", "edition.cnn.com"},
    "ABC News": {"abcnews.com", "www.abcnews.com", "abcnews.go.com"},
    "ABC Australia": {"abc.net.au", "www.abc.net.au"},
    "Reuters": {"reuters.com", "www.reuters.com"},
    "Associated Press": {"apnews.com", "www.apnews.com"},
    "The Guardian": {"theguardian.com", "www.theguardian.com"},
}
GOOGLE = "news.google.com"
BING = "www.bing.com"
ARTICLE_LIMIT = 14000
READ_LIMIT = 3_800_000
SELECTORS = {
    "BBC News": 'article [data-component="text-block"], article [data-testid="text-block"]',
    "CNN": '.article__content',
    "ABC News": '[data-testid="prism-body"], .Article__Content, [class*="Article__Content"]',
    "ABC Australia": '[data-component="ArticleBody"], [data-testid="body"], [data-component="TextBlock"]',
    "Reuters": '[data-testid="Body"], [data-testid="article-body"]',
    "Associated Press": '.RichTextStoryBody, [class*="RichTextStoryBody"]',
    "The Guardian": '[data-gu-name="body"], #maincontent',
}
JUNK = re.compile(r"\b(sign up for|subscribe to|all rights reserved|read more[: ]|follow us on|enable javascript|cookie policy)\b", re.I)


@dataclass(frozen=True)
class ArticleText:
    url: str
    title: str
    text: str


def url_host(url):
    try:
        parts = urlsplit(url)
        if (parts.scheme == "https" and not parts.username and not parts.password
                and parts.port in (None, 443) and not re.search(r"[\s\\]", url)):
            return parts.hostname or ""
    except ValueError:
        pass
    return ""


async def public_page(client, url, hosts, mime, *, params=None):
    # Validate every hop before requesting it. Do not send model credentials or cookies.
    for _ in range(5):
        if url_host(url) not in hosts:
            return None
        async with client.stream("GET", url, params=params, follow_redirects=False) as response:
            if response.status_code in (301, 302, 303, 307, 308):
                location = response.headers.get("location")
                if not location:
                    return None
                url = urljoin(str(response.url), location)
                params = None
                continue
            if response.status_code != 200 or mime not in response.headers.get("content-type", "").lower():
                return None
            chunks = bytearray()
            async for chunk in response.aiter_bytes():
                chunks.extend(chunk)
                if len(chunks) > READ_LIMIT:
                    return None
            return str(response.url), bytes(chunks)
    return None


def title_score(left, right):
    words = lambda value: set(re.findall(r"[a-z0-9]{2,}", value.lower()))
    left_words, right_words = words(left), words(right)
    if not left_words or not right_words:
        return 0.0
    common = left_words & right_words
    return 2 * len(common) / (len(left_words) + len(right_words))


def extract_text(page, publisher, expected_title):
    tree = BeautifulSoup(page, "html.parser")
    heading = tree.select_one('article h1, main h1, h1')
    metadata = tree.select_one('meta[property="og:title"]')
    title = heading.get_text(" ", strip=True) if heading else (metadata.get("content", "") if metadata else "")
    if title_score(title, expected_title) < 0.66:
        return None
    # Only visible article paragraphs are used. Do not read hidden markup or embedded full text.
    for item in tree.select('script, style, noscript, template, nav, footer, aside, figcaption, form, [hidden], [aria-hidden="true"], [style*="display:none"], [style*="display: none"], [class*="paywall"], [id*="paywall"], [data-testid*="paywall"]'):
        if item.parent:
            item.decompose()
    scopes = tree.select(SELECTORS.get(publisher, "article")) or tree.select("article") or tree.select("main, [role=main]")
    paragraphs = {}
    for scope in scopes:
        for element in scope.select("p, div.paragraph, div[data-testid^='paragraph-']"):
            text = " ".join(element.get_text(" ", strip=True).split())
            if len(text.split()) >= 8 and not JUNK.search(text):
                paragraphs[text] = None
    if len(paragraphs) < 2 or sum(len(p.split()) for p in paragraphs) < 90:
        return None
    # Keep a bounded, complete paragraph prefix for the analysis call.
    context = []
    used = 0
    for paragraph in paragraphs:
        if used + len(paragraph) > ARTICLE_LIMIT:
            break
        context.append(paragraph)
        used += len(paragraph) + 2
    return (title, "\n\n".join(context)) if context else None


def bbc_matches(html, expected_title):
    page = BeautifulSoup(html, "html.parser")
    for link in page.select('a[href*="/news/articles/"]')[:25]:
        title = link.get_text(" ", strip=True)
        if title_score(title, expected_title) >= .83:
            yield urljoin("https://www.bbc.co.uk", link["href"])


def rss_matches(xml, expected_title, hosts):
    if b"<!DOCTYPE" in xml.upper():
        return
    for item in ElementTree.fromstring(xml).findall("./channel/item")[:30]:
        title = news.clean(item.findtext("title", ""))
        if title_score(title, expected_title) < .83:
            continue
        link = item.findtext("link", "")
        if url_host(link) == BING:
            link = parse_qs(urlsplit(link).query).get("url", [""])[0]
        if url_host(link) in hosts:
            yield link


async def resolve_headline(client, title, publisher, hosts):
    # Search only public indexes. Require an exact-enough title and the same publisher.
    safe_title = " ".join(re.findall(r"[\w'-]+", title, re.UNICODE))[:225]
    if publisher == "BBC News":
        page = await public_page(client, "https://www.bbc.co.uk/search", hosts, "text/html", params={"q": safe_title})
        if page:
            matched = next(iter(bbc_matches(page[1], title)), None)
            if matched and url_host(matched) in hosts:
                return matched
    two_parts_domains = sorted(host for host in news.PUBLISHERS if news.PUBLISHERS[host] == publisher)
    query = '"' + safe_title + '" (' + " OR ".join("site:" + x for x in two_parts_domains) + ')'
    reply = await public_page(client, "https://www.bing.com/news/search", {BING}, "xml",
                              params={"q": query, "format": "rss", "setlang": "en-US"})
    return next(iter(rss_matches(reply[1], title, hosts)), None) if reply else None


def display_url(url):
    parts = urlsplit(url)
    query = "&".join(field for field in parts.query.split("&") if not field.startswith(("edgeauth=", "at_", "utm_")))
    return urlunsplit((parts.scheme, parts.netloc, parts.path, query, ""))


async def search_bbc_topics(client, term):
    hosts = PUBLISHER_HOSTS["BBC News"]
    page = await public_page(client, "https://www.bbc.co.uk/search", hosts, "text/html", params={"q": term})
    if not page:
        return []
    found = BeautifulSoup(page[1], "html.parser")
    links = {}
    for link in found.select('a[href*="/news/articles/"]'):
        url = urljoin(page[0], link["href"])
        if url_host(url) in hosts:
            links[url] = link.get_text(" ", strip=True)
        if len(links) >= 4:
            break

    async def details(url, expected):
        try:
            response = await public_page(client, url, hosts, "text/html")
            if not response:
                return None
            document = BeautifulSoup(response[1], "html.parser")
            heading = document.select_one("article h1, main h1")
            date_tag = document.select_one('meta[property="article:published_time"], article time[datetime]')
            if not heading or not date_tag:
                return None
            title = heading.get_text(" ", strip=True)
            if title_score(title, expected) < .66:
                return None
            published = datetime.fromisoformat(date_tag.get("content") or date_tag.get("datetime", ""))
            now = datetime.now(UTC)
            if not published.tzinfo or not now - timedelta(days=30) <= published <= now + timedelta(minutes=15):
                return None
            summary = document.select_one('meta[property="og:description"]')
            snippet = " ".join(summary.get("content", "").split()[:22]) if summary else ""
            link = display_url(response[0])
            return {"id": hashlib.sha256(link.encode()).hexdigest()[:24], "title": title[:350], "source": "BBC News",
                    "url": link, "published": published.astimezone(UTC).isoformat(timespec="seconds"), "snippet": snippet}
        except (httpx.HTTPError, ValueError):
            return None

    candidates = await asyncio.gather(*(details(url, headline) for url, headline in links.items()))
    return [item for item in candidates if item]


async def read(url, publisher, title):
    hosts = PUBLISHER_HOSTS.get(publisher, set())
    from_google = url_host(url) == GOOGLE
    if not hosts or (url_host(url) not in hosts and not from_google):
        return None
    try:
        async with asyncio.timeout(15):
            async with httpx.AsyncClient(timeout=6, follow_redirects=False,
                                         headers={"User-Agent": "IELTSWritingLab/0.1 (public article reader)",
                                                  "Accept": "text/html,application/rss+xml,application/xml;q=0.9"}) as client:
                result = await public_page(client, url, hosts | {GOOGLE}, "text/html")
                if result and url_host(result[0]) in hosts:
                    content = extract_text(result[1], publisher, title)
                    if content:
                        return ArticleText(display_url(result[0]), *content)
                if from_google:
                    direct = await resolve_headline(client, title, publisher, hosts)
                    if direct:
                        result = await public_page(client, direct, hosts, "text/html")
                        if result:
                            content = extract_text(result[1], publisher, title)
                            if content:
                                return ArticleText(display_url(result[0]), *content)
    except (TimeoutError, httpx.HTTPError, ElementTree.ParseError, ValueError):
        return None
    return None
