import json
from datetime import date, datetime
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, FileResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.staticfiles import StaticFiles

from . import ai, demo, guided, materials, memory, news, practice, speech, storage, usage
from .schemas import Draft, Grade, GradeInput, Lesson, LessonInput, ModelConfig, ModelConnection, Recognize, Transcription

DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
MAX_BODY = 42 * 1024 * 1024


@asynccontextmanager
async def lifespan(app):
    storage.initialize()
    yield


app = FastAPI(title="IELTS Writing Lab", version="0.1.0", lifespan=lifespan)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "[::1]"])


@app.middleware("http")
async def local_api(request: Request, call_next):
    if request.url.path.startswith("/api/") and request.method in {"POST", "PUT"}:
        if request.headers.get("sec-fetch-site") in {"cross-site", "same-site"}:
            return JSONResponse({"detail": "请从本地应用发起请求。"}, status_code=403)
        if not request.headers.get("content-type", "").lower().startswith("application/json"):
            return JSONResponse({"detail": "请求应使用 JSON。"}, status_code=415)
        if int(request.headers.get("content-length") or "0") > MAX_BODY:
            return JSONResponse({"detail": "图片总大小超过限制。"}, status_code=413)
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    return JSONResponse({"detail": "输入格式不正确，或超出长度限制。"}, status_code=422)


@app.get("/api/health")
def health():
    return {"status": "ok", "app": "ielts-writing-lab"}


@app.post("/api/practice/passage")
async def practice_passage(payload: practice.PassageRequest):
    return await practice.find_passage(payload)


@app.post("/api/practice/speech")
async def practice_speech(payload: practice.LocalSpeech):
    return await practice.local_speech(payload)


@app.get("/api/vocabulary")
def list_vocabulary():
    return practice.list_words()


@app.post("/api/vocabulary")
def add_vocabulary(payload: practice.NewWord):
    return practice.add_word(payload)


@app.post("/api/vocabulary/{word_id}/review")
def review_vocabulary(word_id: int, payload: practice.Review):
    return practice.review_word(word_id, payload)


@app.get("/api/draft")
def get_draft():
    return storage.load_draft()


@app.put("/api/draft")
def put_draft(draft: Draft):
    storage.save_draft(draft)
    return {"saved": True}


@app.get("/api/history")
def list_history():
    return storage.history()


@app.get("/api/history/{record_id}")
def get_history(record_id: int):
    result = storage.read_record(record_id)
    if not result:
        raise HTTPException(404, "该记录不存在。")
    return result


@app.get("/api/demo")
def sample():
    return {"question": demo.QUESTION, "reference": demo.REFERENCE, "essay": demo.ESSAY}


@app.get("/api/memory")
def learning_memory():
    return memory.profile()


@app.post("/api/models")
async def discover_models(config: ModelConnection):
    return {"models": await ai.list_models(config)}


@app.post("/api/guided/hints")
async def guided_hints(payload: guided.HintRequest):
    return await guided.hints(payload)


@app.get("/api/materials")
def list_materials():
    return {"items": storage.list_materials()}


@app.get("/api/materials/demo")
def demo_material():
    return materials.sample()


@app.post("/api/materials/discover")
async def discover_materials(payload: materials.SearchRequest):
    return await materials.discover(payload)


@app.post("/api/materials/analyze")
async def analyze_material(payload: materials.AnalyzeRequest):
    return await materials.analyze(payload)


@app.post("/api/materials")
def save_material(payload: materials.Card):
    return materials.save(payload)


@app.put("/api/materials/{material_id}")
def categorize_material(material_id: int, payload: materials.Filing):
    item = storage.file_material(material_id, payload.model_dump_json())
    if item is None:
        raise HTTPException(404, "这条素材不存在。")
    return item


@app.get("/api/news")
async def discover_news(code: str = Query(pattern=r"^[A-Z]{2}$"), name: str = Query(min_length=2, max_length=85, pattern=r"^[A-Za-zÀ-ž .’'(),-]+$"), fresh: bool = False):
    return {"stories": await news.stories(code, name, fresh)}


@app.post("/api/news/rank")
async def rank_news(payload: news.RankRequest):
    return await news.rank(payload)


@app.post("/api/news/reading")
async def news_reading(payload: news.ReadingRequest):
    return await news.reading(payload)


@app.post("/api/news/translate")
async def news_translate(payload: news.TranslateRequest):
    return await news.translate(payload)


@app.post("/api/news/speech")
async def news_speech(payload: speech.SpeechInput):
    return await speech.synthesize(payload)


@app.get("/api/usage")
def daily_usage(start: datetime, end: datetime):
    return {"rows": usage.daily(start, end)}


@app.post("/api/balance")
async def model_balance(config: ModelConnection, day: date | None = None):
    return await usage.balance(config, day)


@app.post("/api/connect")
async def connect(config: ModelConfig, kind: Literal["text", "vision"] = "text"):
    content = "Reply with the word OK."
    if kind == "vision":
        # One white pixel is sufficient to check whether the endpoint accepts image input.
        content = [{"type": "text", "text": content}, {"type": "image_url", "image_url": {"url":
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNioAAAAASUVORK5CYII="}}]
    await ai.complete(config, "This is a connection test.", content, vision=kind == "vision")
    return {"connected": True}


@app.post("/api/recognize", response_model=Transcription)
async def recognize(payload: Recognize):
    images = payload.question_images + payload.reference_images
    if not 1 <= len(images) <= 6 or sum(len(image.data) for image in images) > 41_943_040:
        raise HTTPException(400, "请选择 1 至 6 张图片，总大小不超过 30 MB。")
    parts = []
    for label, group in (("QUESTION", payload.question_images), ("REFERENCE", payload.reference_images)):
        for index, image in enumerate(group, 1):
            parts.extend([{"type": "text", "text": f"{label} page {index} of {len(group)}"}, ai.image_part(image)])
    return await ai.structured(payload.config, "recognize", parts, Transcription, vision=True)


@app.post("/api/lesson")
async def create_lesson(payload: LessonInput):
    source = payload.model_dump(exclude={"config"})
    if payload.config is None:
        if (payload.task, payload.question, payload.reference) != ("task2", demo.QUESTION, demo.REFERENCE):
            raise HTTPException(400, "示例模式只生成内置材料的报告。请载入示例，或切换到自有模型。")
        report = demo.lesson()
    else:
        report = await ai.structured(payload.config, "lesson", json.dumps(source, ensure_ascii=False), Lesson)
    report.sentences = [row for row in report.sentences if row.original in payload.reference]
    if not report.sentences:
        raise HTTPException(502, "逐句精讲未能匹配范文原句，请重试。")
    for row in report.paragraphs:
        if row.evidence not in payload.reference:
            row.evidence = ""
    return storage.record("lesson", payload.config is None, source, report)


@app.post("/api/grade")
async def create_grade(payload: GradeInput):
    source = payload.model_dump(exclude={"config"})
    if payload.config is None:
        if (payload.task, payload.question, payload.essay) != ("task2", demo.QUESTION, demo.ESSAY):
            raise HTTPException(400, "示例估分只用于示例草稿。批改自己的作文前，请切换到自有模型。")
        report = demo.grade()
    else:
        source_for_model = source | {"word_count": len(payload.essay.split())}
        report = await ai.structured(payload.config, "grade", json.dumps(source_for_model, ensure_ascii=False), Grade)
    for row in (report.criteria.task, report.criteria.coherence, report.criteria.lexical, report.criteria.grammar):
        row.evidence = [quote for quote in row.evidence if quote in payload.essay]
    report.corrections = [row for row in report.corrections if row.original in payload.essay]
    return storage.record("grade", payload.config is None, source, report)


if (DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")


@app.get("/", include_in_schema=False)
def index():
    if not (DIST / "index.html").is_file():
        raise HTTPException(503, "前端尚未构建。请运行 Start.bat，或使用 Vite 开发服务器。")
    return FileResponse(DIST / "index.html")
