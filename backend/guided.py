import json

from pydantic import BaseModel, Field

from . import ai
from .schemas import Band, ModelConfig, Task

LAYOUTS = {
    "opinion": "Agree or disagree / To what extent",
    "discussion": "Discuss both views and give your opinion",
    "tradeoffs": "Advantages and disadvantages / Outweigh",
    "solutions": "Problems or causes and solutions",
    "two_part": "Two-part question",
    "chart": "Academic Task 1 chart or process description",
    "letter": "General Training Task 1 letter",
}


class HintRequest(BaseModel):
    task: Task
    question: str = Field(min_length=1, max_length=30000)
    layout: str = Field(min_length=1, max_length=40)
    section: str = Field(min_length=1, max_length=80)
    field: str = Field(min_length=1, max_length=80)
    goal: str = Field(min_length=1, max_length=360)
    target: Band
    fragment: str = Field(default="", max_length=2400)
    starter: str = Field(default="", max_length=200)
    context: str = Field(default="", max_length=4800)
    chart: str = Field(default="", max_length=6000)
    config: ModelConfig


class Option(BaseModel):
    title: str = Field(min_length=1, max_length=140)
    why: str = Field(min_length=1, max_length=420)
    sentence: str = Field(min_length=1, max_length=520)


class Hints(BaseModel):
    options: list[Option] = Field(min_length=1, max_length=3)


async def hints(payload: HintRequest):
    context = payload.model_dump(mode="json", exclude={"config"})
    context["layout"] = LAYOUTS.get(payload.layout, payload.layout)
    return await ai.structured(payload.config, "guided_writing", json.dumps(context, ensure_ascii=False), Hints)
