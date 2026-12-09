import hashlib
import json
import re
from datetime import datetime
from typing import Annotated, Literal
from urllib.parse import urlsplit

from fastapi import HTTPException
from pydantic import BaseModel, Field, StringConstraints, field_validator

from . import ai, article_source, news, storage
from .schemas import ModelConfig, Task

Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=600)]
Category = Literal["education", "technology", "environment", "health", "society", "economy", "cities", "culture", "government", "other"]

# The first matching topic supplies keywords for accounts without a configured model.
TOPIC_WORDS = {
    "technology": ("artificial intelligence", "social media", "digital privacy", "technology", "automation", "digital"),
    "environment": ("climate change", "renewable energy", "carbon emissions", "plastic waste", "sustainability", "environment"),
    "education": ("higher education", "school funding", "student debt", "university", "education", "schools", "students"),
    "health": ("public health", "mental health", "healthcare", "obesity", "exercise", "health"),
    "economy": ("income inequality", "income gap", "cost of living", "minimum wage", "jobs", "wealth", "employment"),
    "cities": ("public transport", "housing costs", "affordable housing", "traffic congestion", "cities", "transport", "housing"),
    "culture": ("cultural heritage", "tourism", "museums", "arts funding", "language learning", "culture"),
    "government": ("public spending", "public services", "taxation", "government", "infrastructure"),
    "society": ("social inequality", "ageing population", "gender equality", "volunteering", "family", "society", "crime"),
}
# Translate common exam paraphrases into the phrasing reporters use.
EXAM_TOPIC_ALIASES = (
    (r"differences? in earnings|\bearnings gap\b|\brichest and poorest\b", "economy", "收入差距", ("income inequality", "income gap")),
)

CATEGORIES_DRAFT = {
    "task2": "议论文",
    "academic1": "图表描述",
    "general1": "书信",
}
PUBLICATIONS = frozenset(news.PUBLISHERS.values())


class Question(BaseModel):
    task: Task
    question: str = Field(min_length=1, max_length=30000)

    @field_validator("question")
    @classmethod
    def clean_question(cls, value):
        if not value.strip():
            raise ValueError("Question is blank")
        return value.strip()


class SearchPlan(BaseModel):
    category: Category
    topic: Short
    question_type: Short
    queries: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=80)]] = Field(min_length=1, max_length=3)


class SearchRequest(Question):
    keywords: str = Field(default="", max_length=100)
    config: ModelConfig | None = None


class Article(BaseModel):
    id: Annotated[str, StringConstraints(pattern=r"^[a-f0-9]{24}$")]
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=350)]
    source: Annotated[str, StringConstraints(min_length=1, max_length=90)]
    url: str = Field(max_length=2400)
    published: datetime
    snippet: str = Field(default="", max_length=1200)

    @field_validator("source")
    @classmethod
    def known_publisher(cls, value):
        if value not in PUBLICATIONS:
            raise ValueError("Unrecognized publisher")
        return value

    @field_validator("url")
    @classmethod
    def source_link(cls, value):
        address = urlsplit(value)
        domains = (*news.PUBLISHERS, "news.google.com")
        if (address.scheme != "https" or address.username or address.password or not address.hostname
                or not any(news.host_allowed(address.hostname, host) for host in domains)):
            raise ValueError("Unrecognized article URL")
        return value


class Line(BaseModel):
    en: Short
    zh: Short


class Expression(BaseModel):
    line: int = Field(ge=1, le=35)
    highlight: Short
    explanation: Short
    adaptation: Short
    source_quote: str = Field(default="", max_length=160)


class Viewpoint(BaseModel):
    role: Literal["support", "counter", "condition", "description", "letter"]
    point: Short
    reasoning: Short
    use: Short
    caveat: Short


class Notes(BaseModel):
    title: Short
    context: Short
    lines: list[Line] = Field(min_length=1, max_length=35)
    expressions: list[Expression] = Field(min_length=1, max_length=10)
    viewpoints: list[Viewpoint] = Field(min_length=1, max_length=10)


class AnalyzeRequest(Question):
    plan: SearchPlan
    article: Article
    excerpt: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=600)]] = Field(default_factory=list, max_length=35)
    config: ModelConfig


class Card(Question):
    plan: SearchPlan
    article: Article | None
    basis: Literal["article", "feed", "excerpt", "demo"]
    source_note: str = Field(default="", max_length=300)
    notes: Notes


class Filing(BaseModel):
    category: Category
    tags: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=28)]] = Field(default_factory=list, max_length=8)
    personal_note: str = Field(default="", max_length=2000)

    @field_validator("tags")
    @classmethod
    def unique_tags(cls, tags):
        return list(dict.fromkeys(tags))


def keywords_for_search(text):
    words = re.findall(r"[A-Za-z]+(?:[-'][A-Za-z]+)*", text.lower())
    return " ".join(words[:9])


def exam_topic(question):
    return next(((category, topic, list(terms)) for pattern, category, topic, terms in EXAM_TOPIC_ALIASES
                 if re.search(pattern, question, re.I)), None)


def fallback_plan(payload):
    alias = exam_topic(payload.question)
    if alias and not payload.keywords.strip():
        category, topic, queries = alias
        return SearchPlan(category=category, topic=topic, question_type=CATEGORIES_DRAFT[payload.task], queries=queries)
    question = payload.question.casefold()
    matches = [(key, term) for key, terms in TOPIC_WORDS.items() for term in terms
               if re.search(r"\b" + re.escape(term) + r"\b", question)]
    phrases = [term for _, term in sorted(matches, key=lambda item: len(item[1].split()), reverse=True)]
    key = next((name for name, term in matches if phrases and term == phrases[0]), "other")
    manual = keywords_for_search(payload.keywords)
    if manual:
        queries = [manual]
    elif phrases:
        queries = phrases[:2]
    else:
        stop = {"many", "people", "think", "some", "argue", "there", "what", "other", "their", "essay", "discuss",
                "disagree", "agree", "extent", "example", "examples", "reason", "reasons", "opinion", "should",
                "advantages", "disadvantages", "write", "about", "could", "would", "which", "these", "those"}
        words = [word for word in keywords_for_search(question).split() if len(word) > 4 and word not in stop]
        queries = [" ".join(words[:3])] if words else []
    if not queries or len(queries[0]) < 2:
        raise HTTPException(400, "这道题暂时无法提取英文检索词。请补充英文关键词。")
    return SearchPlan(category=key, topic=queries[0], question_type=CATEGORIES_DRAFT[payload.task], queries=queries)


async def discover(payload: SearchRequest):
    if payload.config:
        source = payload.model_dump_json(exclude={"config"})
        plan = await ai.structured(payload.config, "materials_search", source, SearchPlan)
        terms = [keywords_for_search(query) for query in plan.queries]
        terms = list(dict.fromkeys(term for term in terms if len(term) >= 2))
        if not terms:
            terms = fallback_plan(payload).queries
        alias = exam_topic(payload.question)
        if alias and not payload.keywords.strip():
            terms = list(dict.fromkeys([*terms[:1], *alias[2], *terms[1:]]))[:3]
        plan.queries = terms
    else:
        plan = fallback_plan(payload)
    if payload.keywords.strip():
        manual = keywords_for_search(payload.keywords)
        if len(manual) < 2:
            raise HTTPException(400, "请输入英文检索词，例如 income inequality。")
        plan.queries = [manual]
    return {"plan": plan, "articles": await news.topic_stories(plan.queries, plan.category)}


def validate_notes(notes):
    aligned = [item for item in notes.expressions if 1 <= item.line <= len(notes.lines)
               and item.highlight.casefold() in notes.lines[item.line - 1].en.casefold()]
    if not aligned:
        raise HTTPException(502, "模型没能准确标出学习稿中的好句，请重试。")
    notes.expressions = aligned
    return notes


def validate_source_quotes(notes, public_text):
    budget = 25
    source = " ".join(public_text.casefold().split())
    for expression in notes.expressions:
        quote = " ".join(expression.source_quote.split())
        words = len(quote.split())
        if not quote or words > min(8, budget) or quote.casefold() not in source:
            expression.source_quote = ""
            continue
        expression.source_quote = quote
        budget -= words


async def analyze(payload: AnalyzeRequest):
    if sum(map(len, payload.excerpt)) > 10000:
        raise HTTPException(400, "原文片段请控制在 10000 字符以内。")
    data = payload.model_dump(mode="json", exclude={"config"})
    source = payload.article
    basis = "excerpt" if payload.excerpt else "feed"
    source_note = ""
    if not payload.excerpt:
        public = await article_source.read(source.url, source.source, source.title)
        if public:
            basis = "article"
            source = source.model_copy(update={"url": public.url})
            data["public_article"] = public.text
            source_note = "已读取媒体公开正文。下方为双语学习稿，核对报道细节可打开媒体原文。"
        else:
            source_note = "未能读取这篇报道的公开正文，以下素材依据标题和可用摘要生成。"
    result = await ai.structured(payload.config, "materials_analysis", json.dumps(data, ensure_ascii=False), Notes)
    if payload.excerpt:
        if len(result.lines) != len(payload.excerpt) or any(line.en != en for line, en in zip(result.lines, payload.excerpt)):
            raise HTTPException(502, "模型未按顺序保留原文句子，请用较短的节选重试。")
    notes = validate_notes(result)
    validate_source_quotes(notes, data.get("public_article", ""))
    allowed_roles = {"task2": {"support", "counter", "condition"}, "academic1": {"description"}, "general1": {"letter"}}
    notes.viewpoints = [item for item in notes.viewpoints if item.role in allowed_roles[payload.task]]
    if not notes.viewpoints:
        raise HTTPException(502, "模型没有生成适合这个题型的观点或表达，请重试。")
    return Card(task=payload.task, question=payload.question, plan=payload.plan, article=source,
                basis=basis, source_note=source_note, notes=notes)


def sample():
    from . import demo

    return Card(
        task="task2", question=demo.QUESTION, article=None, basis="demo",
        plan=SearchPlan(category="economy", topic="收入差距与社会福祉", question_type="同意或不同意", queries=["income inequality"]),
        notes=Notes(
            title="提高收入怎样影响家庭的生活质量？",
            context="这是用于练习论证与表达的自编示例。它提供了可以迁移的机制和反方视角。",
            lines=[
                Line(en="Higher wages can ease financial pressure, particularly for households that struggle to cover basic expenses.",
                     zh="较高的工资能缓解财务压力，对难以负担基本开支的家庭尤为如此。"),
                Line(en="The effect, however, depends on whether gains in pay are offset by rising housing costs.",
                     zh="然而，效果取决于工资增长是否被住房成本上升抵消。"),
                Line(en="Affordable public services can complement higher wages by reducing the amount families have to spend on essentials.",
                     zh="可负担的公共服务能减少家庭的基本开支，与提高工资形成互补。"),
            ],
            expressions=[
                Expression(line=1, highlight="particularly for households that struggle to",
                           explanation="用 particularly for 加定语从句把宽泛的观点限定在受影响较大的群体。",
                           adaptation="Better public transport can widen access to jobs, particularly for residents who live far from city centres."),
                Expression(line=2, highlight="are offset by", explanation="用被动结构 are offset by 描述两种效果互相抵消。",
                           adaptation="Savings on tuition fees may be offset by rising accommodation costs."),
            ],
            viewpoints=[
                Viewpoint(role="support", point="提高低收入家庭的收入可以缓解生活压力。",
                          reasoning="较高的可支配收入可用于支付房租、食物等必要开支。",
                          use="用作支持缩小收入差距的主体段论点，加入一个具体开支作为例子。", caveat="以条件性机制表述，勿写成任何涨薪都必然提高幸福感。"),
                Viewpoint(role="counter", point="住房等必要开支的涨幅会限制加薪效果。",
                          reasoning="如果基本开支同步上涨，实际购买力可能改善有限。",
                          use="用作让步段，解释为什么提高收入未必是唯一或最佳方案。", caveat="这是一种可能的机制，示例没有提供统计或因果证据。"),
                Viewpoint(role="condition", point="公共服务和工资改善可以配合。",
                          reasoning="低价公共服务直接减少开支，提高收入使家庭有更多选择。",
                          use="比较两类政策的作用，可用于结论提出组合方案。", caveat="明确点名服务或成本，避免提出过于笼统的政策。"),
            ],
        ),
    )


def save(card: Card):
    if card.basis == "demo":
        card = sample()
    if card.article is None and card.basis != "demo":
        raise HTTPException(400, "请关联新闻来源后收藏。")
    validate_notes(card.notes)
    article_id = card.article.id if card.article else "sample-income"
    contents = " ".join(card.question.casefold().split())
    excerpt = "\n".join(line.en for line in card.notes.lines) if card.basis == "excerpt" else ""
    identity = hashlib.sha256(f"{card.task}\0{contents}\0{article_id}\0{card.basis}\0{excerpt}".encode()).hexdigest()
    filing = Filing(category=card.plan.category)
    return storage.save_material(identity, card.model_dump_json(), filing.model_dump_json())
