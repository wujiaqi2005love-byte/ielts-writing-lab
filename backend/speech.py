import base64
import binascii
import json
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field
from . import ai, usage
from .schemas import ModelConnection


class SpeechInput(BaseModel):
    config: ModelConnection
    text: str = Field(min_length=1, max_length=4000)
    model: str = Field(min_length=1, max_length=200)
    voice: str = Field(min_length=1, max_length=80)


async def synthesize(payload: SpeechInput):
    if not payload.text.strip() or not payload.model.strip() or not payload.voice.strip():
        raise HTTPException(400, "请填写语音模型、音色及要朗读的文本。")
    url = ai.endpoint(payload.config.base_url, "/audio/speech")
    model = payload.model.strip()
    voice = payload.voice.strip()
    host = urlsplit(url).hostname or ""
    mimo = model == "mimo-v2.5-tts" and (host == "api.xiaomimimo.com" or host.endswith(".xiaomimimo.com"))
    if mimo:
        url = ai.endpoint(payload.config.base_url)
        body = {"model": model, "messages": [
            {"role": "user", "content": "Read the English text clearly and at a moderate pace."},
            {"role": "assistant", "content": payload.text},
        ], "audio": {"format": "wav", "voice": voice}, "stream": False}
    else:
        body = {"model": model, "input": payload.text, "voice": voice, "response_format": "mp3"}
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(75, connect=10), follow_redirects=False, trust_env=False) as client:
            async with client.stream("POST", url, headers=ai.authorization(payload.config), json=body) as upstream:
                ai.check_status(upstream, "请确认语音模型和音色，以及服务是否支持 /audio/speech。")
                content_type = upstream.headers.get("content-type", "").split(";")[0].strip().lower()
                if not mimo and not content_type.startswith("audio/") and content_type != "application/octet-stream":
                    raise HTTPException(502, "语音服务没有返回音频，请尝试浏览器朗读。")
                data = bytearray()
                async for chunk in upstream.aiter_bytes():
                    data.extend(chunk)
                    if len(data) > (16_000_000 if mimo else 12_000_000):
                        raise HTTPException(502, "音频太长，请分句生成。")
    except (httpx.HTTPError, UnicodeError):
        raise HTTPException(502, "无法连接语音模型，请检查配置或使用浏览器朗读。") from None
    if mimo:
        try:
            reply = json.loads(data)
            data = base64.b64decode(reply["choices"][0]["message"]["audio"]["data"], validate=True)
            if data[:4] != b"RIFF" or data[8:12] != b"WAVE":
                raise ValueError()
        except (TypeError, ValueError, KeyError, IndexError, binascii.Error):
            raise HTTPException(502, "MiMo 返回了无法播放的 WAV 音频。") from None
        content_type = "audio/wav"
    if not data:
        raise HTTPException(502, "语音模型返回了空音频。")
    usage.record(url, model, characters=len(payload.text))
    return Response(bytes(data), media_type=content_type if content_type.startswith("audio/") else "audio/mpeg")
