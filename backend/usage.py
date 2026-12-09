import asyncio
import math
from datetime import UTC, date, datetime
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException
from . import ai, storage
from .schemas import ModelConnection


def timestamp(value):
    return value.astimezone(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def safe_int(value):
    return value if type(value) is int and 0 <= value <= 2_000_000_000 else None


def safe_number(value):
    try:
        result = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    return result if math.isfinite(result) and 0 <= result <= 1_000_000_000 else None


def record(url, model, usage=None, characters=0):
    data = usage if isinstance(usage, dict) else {}
    url_parts = urlsplit(url)
    host = url_parts.netloc.lower()
    fee = safe_number(data.get("cost")) if url_parts.hostname == "openrouter.ai" else None
    with storage.connection() as db:
        db.execute("""INSERT INTO model_usage
            (happened_at, host, model, prompt_tokens, completion_tokens, characters, cost_usd)
            VALUES (?, ?, ?, ?, ?, ?, ?)""", (
                timestamp(datetime.now(UTC)), host, model, safe_int(data.get("prompt_tokens")),
                safe_int(data.get("completion_tokens")), characters, fee,
            ))


def daily(start, end):
    if start.tzinfo is None or end.tzinfo is None or not 0 < (end - start).total_seconds() <= 93600:
        raise HTTPException(400, "请选择一个有效的本地日期。")
    with storage.connection() as db:
        query = """SELECT host,model,COUNT(*) requests,
            COALESCE(SUM(prompt_tokens),0) input_tokens, COALESCE(SUM(completion_tokens),0) output_tokens,
            SUM(characters) characters, COALESCE(SUM(cost_usd),0.0) reported_usd, COUNT(cost_usd) reported_requests,
            COALESCE(SUM(CASE WHEN cost_usd IS NULL THEN prompt_tokens END),0) unpriced_input,
            COALESCE(SUM(CASE WHEN cost_usd IS NULL THEN completion_tokens END),0) unpriced_output,
            SUM(CASE WHEN cost_usd IS NULL AND characters=0 AND (prompt_tokens IS NULL OR completion_tokens IS NULL) THEN 1 ELSE 0 END) missing_usage
            FROM model_usage WHERE happened_at >= ? AND happened_at < ?
            GROUP BY host,model ORDER BY requests DESC,host,model"""
        return [dict(row) for row in db.execute(query, (timestamp(start), timestamp(end)))]


MIMO_PLANS = {f"token-plan-{region}.xiaomimimo.com" for region in ("cn", "sgp", "ams")}


async def account_get(client, config, url, params=None):
    try:
        response = await client.get(url, headers=ai.authorization(config), params=params)
        ai.check_status(response, "账户数据获取失败，请稍后重试。")
        return response.json()
    except (httpx.HTTPError, UnicodeError, ValueError):
        raise HTTPException(502, "暂时无法获取供应商账户数据。") from None


async def mimo_daily(client, config, day):
    body = await account_get(client, config, "https://api.xiaomimimo.com/v1/platform/usage/daily",
                             {"start_date": day.isoformat(), "end_date": day.isoformat()})
    totals = {}
    for row in body["data"]:
        amount = safe_number(row.get("consumed_amount"))
        currency = row.get("currency")
        if amount is not None and currency in ("CNY", "USD"):
            totals[currency] = totals.get(currency, 0.0) + amount
    return [{"currency": currency, "value": total} for currency, total in totals.items()]


async def balance(config: ModelConnection, day: date | None = None):
    host = urlsplit(ai.endpoint(config.base_url)).hostname
    targets = {
        "api.deepseek.com": "https://api.deepseek.com/user/balance",
        "openrouter.ai": "https://openrouter.ai/api/v1/key",
        "api.xiaomimimo.com": "https://api.xiaomimimo.com/v1/platform/balance",
        **{host: f"https://{host}/v1/platform/token_plan" for host in MIMO_PLANS},
    }
    if host not in targets:
        return {"kind": "unsupported", "amounts": []}
    if not config.key.get_secret_value().strip():
        raise HTTPException(400, "请先填写并应用此供应商的 API Key。")
    mimo = host == "api.xiaomimimo.com"
    day = day or datetime.now(UTC).date()
    async with httpx.AsyncClient(timeout=15, follow_redirects=False, trust_env=False) as client:
        if mimo:
            data, daily_totals = await asyncio.gather(
                account_get(client, config, targets[host]),
                mimo_daily(client, config, day), return_exceptions=True,
            )
            if isinstance(data, Exception):
                raise data
        else:
            data = await account_get(client, config, targets[host])
            daily_totals = None
    try:
        if host in MIMO_PLANS:
            credits = data["quota"]["remaining_credits"]
            return {"kind": "credits", "amounts": [],
                    "credits": credits if type(credits) is int and credits >= 0 else None}
        if host == "api.deepseek.com" or mimo:
            amounts = []
            for entry in data["balance_infos"]:
                amount = safe_number(entry["total_available"] if mimo else entry["total_balance"])
                if amount is not None and entry["currency"] in ("USD", "CNY"):
                    frozen = safe_number(entry.get("frozen_balance")) if mimo else None
                    amounts.append({"currency": entry["currency"], "value": max(0, amount - (frozen or 0))})
            return {"kind": "wallet", "amounts": amounts,
                    "daily_date": day.isoformat() if mimo else None,
                    "daily_amounts": daily_totals if isinstance(daily_totals, list) else None}
        key_info = data["data"]
        return {"kind": "key_limit", "amounts": [], "remaining": safe_number(key_info.get("limit_remaining")),
                "usage_daily": safe_number(key_info.get("usage_daily"))}
    except (TypeError, ValueError, KeyError, AttributeError):
        raise HTTPException(502, "供应商账户数据格式与预期不符。") from None
