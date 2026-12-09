from typing import Annotated, Literal
from pydantic import BaseModel, Field, SecretStr, StringConstraints, model_validator

Task = Literal["academic1", "general1", "task2"]
Band = Annotated[float, Field(ge=0, le=9, multiple_of=0.5)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30000)]


class ModelConnection(BaseModel):
    base_url: str = Field(max_length=512)
    key: SecretStr = Field(default=SecretStr(""), max_length=4096)


class ModelConfig(ModelConnection):
    text_model: str = Field(min_length=1, max_length=200)
    vision_model: str = Field(default="", max_length=200)


class Image(BaseModel):
    mime: Literal["image/png", "image/jpeg", "image/webp"]
    data: str = Field(min_length=4, max_length=7_000_000)


class Recognize(BaseModel):
    config: ModelConfig
    question_images: list[Image] = Field(default_factory=list, max_length=6)
    reference_images: list[Image] = Field(default_factory=list, max_length=6)


class Transcription(BaseModel):
    question: str
    reference: str
    chart: str
    notes: list[str]


class Source(BaseModel):
    task: Task = "task2"
    question: Text
    chart: str = Field(default="", max_length=20000)
    target: Band = 6.5
    config: ModelConfig | None = None


class LessonInput(Source):
    reference: Text


class GradeInput(Source):
    essay: Text


class Term(BaseModel):
    term: Text
    meaning: Text
    example: Text


class Position(BaseModel):
    title: Text
    advice: Text


class Paragraph(BaseModel):
    title: Text
    purpose: Text
    chain: list[Text] = Field(min_length=1)
    evidence: str


class Sentence(BaseModel):
    original: Text
    translation: Text
    function: Text
    grammar: Text
    transfer: Text


class Exercise(BaseModel):
    kind: Literal["中译英", "语法改错", "句式改写"]
    prompt: Text
    answer: Text
    explanation: Text


class Lesson(BaseModel):
    translation: Text
    question_type: Text
    keywords: list[Term] = Field(min_length=1)
    risks: list[Text] = Field(min_length=1)
    positions: list[Position] = Field(min_length=1)
    paragraphs: list[Paragraph] = Field(min_length=1)
    sentences: list[Sentence] = Field(min_length=1)
    vocabulary: list[Term] = Field(min_length=1)
    exercises: list[Exercise] = Field(min_length=1)
    strengths: list[Text]
    improvements: list[Text]
    plan: list[Text]
    revised_reference: Text


class Criterion(BaseModel):
    score: Band
    comment: Text
    evidence: list[Text]


class Criteria(BaseModel):
    task: Criterion
    coherence: Criterion
    lexical: Criterion
    grammar: Criterion


class Correction(BaseModel):
    original: Text
    corrected: Text
    category: Text
    severity: Literal["error", "suggestion", "upgrade"]
    memory_category: Literal["agreement", "tense", "articles", "number", "prepositions", "verb_forms", "sentence_structure", "word_choice", "word_form", "other"] = "other"
    explanation: Text
    transfer: Text


class Grade(BaseModel):
    lower: Band
    upper: Band
    criteria: Criteria
    summary: Text
    strengths: list[Text]
    improvements: list[Text]
    corrections: list[Correction]
    revised_essay: Text

    @model_validator(mode="after")
    def ordered_range(self):
        if self.lower > self.upper:
            raise ValueError("Reversed score interval")
        return self


class GuidedDraft(BaseModel):
    task: Task = "task2"
    question: str = Field(default="", max_length=30000)
    chart: str = Field(default="", max_length=20000)
    layout: Literal["opinion", "discussion", "tradeoffs", "solutions", "two_part", "chart", "letter"] = "opinion"
    slots: dict[Annotated[str, StringConstraints(pattern=r"^[a-z0-9_]{1,48}$")],
                Annotated[str, StringConstraints(max_length=2400)]] = Field(default_factory=dict, max_length=35)


class Draft(BaseModel):
    task: Task = "task2"
    question: str = Field(default="", max_length=30000)
    chart: str = Field(default="", max_length=20000)
    reference: str = Field(default="", max_length=30000)
    essay: str = Field(default="", max_length=30000)
    outline: str = Field(default="", max_length=10000)
    target: Band = 6.5
    mode: Literal["study", "practice", "exam"] = "practice"
    deadline: int | None = None
    paused_seconds: int | None = Field(default=None, ge=0, le=2400)
    demo: bool = True
    guided: GuidedDraft | None = None
