from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Profile(Strict):
    name: str = Field(default="鱼鱼", min_length=1, max_length=24)
    breed: Literal["tuxedo", "ginger", "silver", "calico", "blue"] = "tuxedo"
    voice: Literal["observant", "playful", "practical"] = "observant"
    address: str = Field(default="", max_length=20)
    timezone: str = "Asia/Shanghai"
    chat_times: list[str] = Field(default_factory=list, max_length=3)
    paper_times: list[str] = Field(default_factory=list, max_length=3)
    quiet_start: str = "22:00"
    quiet_end: str = "08:00"
    paper_limit: int = Field(default=2, ge=0, le=10)

    @field_validator("timezone")
    @classmethod
    def valid_zone(cls, v):
        try:
            ZoneInfo(v)
        except (ZoneInfoNotFoundError, ValueError):
            raise ValueError("请选择有效的 IANA 时区")
        return v

    @model_validator(mode="after")
    def times(self):
        import re
        for t in [self.quiet_start, self.quiet_end, *self.chat_times, *self.paper_times]:
            if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", t):
                raise ValueError("时间请写成 09:30")
        if len(set(self.chat_times)) != len(self.chat_times) or len(set(self.paper_times)) != len(self.paper_times):
            raise ValueError("同一频道的时间不能重复")
        return self


class Block(Strict):
    kind: Literal["text", "heading", "check", "bar", "stamp", "pair"]
    text: str = Field(default="", max_length=160)
    right: str = Field(default="", max_length=80)
    value: int | None = Field(default=None, ge=0, le=100)

    @model_validator(mode="after")
    def content(self):
        if self.kind != "stamp" and not self.text:
            raise ValueError("缺少段落内容")
        if (self.kind == "pair") != bool(self.right):
            raise ValueError("双栏必须提供左右两侧文字")
        if self.kind == "bar" and self.value is None:
            raise ValueError("图表缺少百分比")
        return self


class Note(Strict):
    title: str = Field(min_length=1, max_length=32)
    blocks: list[Block] = Field(min_length=1, max_length=8)


class Suggestion(Strict):
    kind: Literal["remember", "remind"]
    text: str = Field(min_length=1, max_length=180)
    due: str | None = Field(default=None, max_length=48)


class Decision(Strict):
    reply: str = Field(min_length=1, max_length=600)
    note: Note | None = None
    skip: bool = False
    suggestion: Suggestion | None = None


class ComposedLetter(Strict):
    request_id: str = Field(pattern=r"^[A-Za-z0-9_-]{8,96}$")
    source: Literal["voice","chat","note"]
    raw: str = Field(min_length=1,max_length=4000)
    seconds: int = Field(default=0,ge=0,le=86400)
    note: Note


class Turn(Strict):
    voice_seconds: int = Field(default=0,ge=0,le=86400)
    request_id: str = Field(pattern=r"^[A-Za-z0-9_-]{8,96}$")
    text: str = Field(default="", max_length=2000)
    event: Literal["chat", "letter", "button", "task_done"] = "chat"


class MemoryInput(Strict):
    text: str = Field(min_length=1, max_length=180)


class ReminderInput(Strict):
    text: str = Field(min_length=1, max_length=180)
    due: str = Field(min_length=10, max_length=48)
