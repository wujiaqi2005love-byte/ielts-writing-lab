"""Learning passages, offline playback and shared vocabulary reviews."""
import asyncio
from datetime import UTC, datetime, timedelta
import json
import os
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory
from typing import Literal

from fastapi import HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from . import ai, article_source, news, storage
from .schemas import ModelConfig

Level = Literal["A2", "B1", "B2", "C1"]
TOPICS = {
    "education": ("education", "schools", "students"),
    "technology": ("technology", "innovation", "digital tools"),
    "environment": ("climate change", "clean energy", "environment"),
    "society": ("public health", "communities", "public transport"),
}


class PassageRequest(BaseModel):
    level: Level
    topic: Literal["education", "technology", "environment", "society"]
    previous_url: str = Field(default="", max_length=2048)
    config: ModelConfig


class Passage(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    sentences: list[news.SentencePair] = Field(min_length=3, max_length=6)


async def find_passage(request: PassageRequest):
    stories = await news.topic_stories(TOPICS[request.topic], request.topic)
    options = [item for item in stories if item["url"] != request.previous_url]
    if not options:
        raise HTTPException(404, "暂时没有找到另一篇相关新闻。可以切换主题或用示例练习。")
    story = options[0]
    article = await article_source.read(story["url"], story["source"], story["title"])
    result = await ai.structured(request.config, "practice_passage", json.dumps({
        "level": request.level, "topic": request.topic, "headline": story["title"],
        "summary": story["snippet"], "source": story["source"],
        "article": article.text[:2600] if article else "",
    }, ensure_ascii=False), Passage)
    return result.model_dump() | {"source": story["source"], "url": article.url if article else story["url"],
                                  "published": story["published"]}


class NewWord(BaseModel):
    word: str = Field(min_length=1, max_length=80)
    context: str = Field(default="", max_length=450)
    meaning: str = Field(default="", max_length=150)


class Review(BaseModel):
    remembered: bool


INTERVALS = (1, 2, 4, 7, 15, 30, 60)


def now():
    return datetime.now(UTC)


def list_words():
    with storage.connection() as db:
        return [dict(row) for row in db.execute("SELECT * FROM vocabulary ORDER BY due, word")]


def add_word(payload: NewWord):
    word = " ".join(payload.word.replace("’", "'").strip().lower().split())
    if not re.fullmatch(r"[a-z]+(?:[ '-][a-z]+){0,5}", word):
        raise HTTPException(400, "请选择一个英文单词或长度适中的短语。")
    with storage.connection() as db:
        db.execute("""INSERT INTO vocabulary(word, context, meaning, due) VALUES(?,?,?,?)
                   ON CONFLICT(word) DO UPDATE SET
                   context=CASE WHEN vocabulary.context='' THEN excluded.context ELSE vocabulary.context END,
                   meaning=CASE WHEN vocabulary.meaning='' THEN excluded.meaning ELSE vocabulary.meaning END""",
                   (word, payload.context.strip(), payload.meaning.strip(), now().isoformat()))
        return dict(db.execute("SELECT * FROM vocabulary WHERE word=?", (word,)).fetchone())


def review_word(word_id: int, payload: Review):
    with storage.connection() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT step, due FROM vocabulary WHERE id=?", (word_id,)).fetchone()
        if not row:
            raise HTTPException(404, "未找到生词。")
        clock = now()
        if datetime.fromisoformat(row["due"]) <= clock:
            step = min(row["step"] + 1, len(INTERVALS)) if payload.remembered else 0
            wait = timedelta(days=INTERVALS[step - 1]) if step else timedelta(minutes=10)
            db.execute("UPDATE vocabulary SET step=?, due=? WHERE id=?", (step, (clock + wait).isoformat(), word_id))
        return dict(db.execute("SELECT * FROM vocabulary WHERE id=?", (word_id,)).fetchone())


class LocalSpeech(BaseModel):
    text: str = Field(min_length=1, max_length=3500)
    slow: bool = False


async def local_speech(payload: LocalSpeech):
    with TemporaryDirectory() as temp:
        destination = Path(temp, "speech.wav" if sys.platform == "win32" else "speech.aiff")
        if sys.platform == "win32":
            command = "Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; " \
                "$v=$s.GetInstalledVoices() | Where-Object {$_.Enabled -and $_.VoiceInfo.Culture.TwoLetterISOLanguageName -eq 'en'} | Select-Object -First 1; " \
                "if (!$v) {exit 2}; $s.SelectVoice($v.VoiceInfo.Name); $s.Rate=[int]$env:IELTS_SPEECH_RATE; " \
                "$s.SetOutputToWaveFile($env:IELTS_SPEECH_FILE); $s.Speak($env:IELTS_SPEECH_TEXT); $s.Dispose()"
            args = ("powershell.exe", "-NoProfile", "-NonInteractive", "-Command", command)
            env = os.environ | {"IELTS_SPEECH_FILE": str(destination), "IELTS_SPEECH_TEXT": payload.text,
                                "IELTS_SPEECH_RATE": "-3" if payload.slow else "0"}
            kwargs = {"creationflags": 0x08000000, "env": env}
            mime = "audio/wav"
        elif sys.platform == "darwin":
            # Passing text as a file avoids interpreting passage text as options.
            text_file = Path(temp, "passage.txt")
            text_file.write_text(payload.text, encoding="utf-8")
            args = ("/usr/bin/say", "-v", "Samantha", "-r", "125" if payload.slow else "165",
                    "-f", str(text_file), "-o", str(destination))
            kwargs = {}
            mime = "audio/aiff"
        else:
            raise HTTPException(503, "当前系统没有配置本机朗读。可以使用已配置的语音模型。")
        try:
            process = await asyncio.create_subprocess_exec(*args, stdout=asyncio.subprocess.DEVNULL,
                                                           stderr=asyncio.subprocess.DEVNULL, **kwargs)
            try:
                code = await asyncio.wait_for(process.wait(), timeout=25)
            except TimeoutError:
                process.kill()
                await process.wait()
                raise
            if not code and destination.is_file():
                return Response(destination.read_bytes(), media_type=mime)
        except (OSError, TimeoutError):
            pass
        raise HTTPException(503, "本机英语语音不可用。请安装英语系统语音或配置语音模型。")
