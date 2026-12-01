"""Pydantic response schemas for the AI shopping assistant."""

from __future__ import annotations

from pydantic import BaseModel, Field


class ProductCard(BaseModel):
    """Structured product card returned to the storefront UI."""

    id: str
    name: str
    description: str = ""
    price: int = Field(ge=0)
    category: str
    size: list[str] = Field(default_factory=list)
    color: list[str] = Field(default_factory=list)
    image: str = ""


class ChatResponse(BaseModel):
    """Final response returned by the chatbot pipeline."""

    reply: str
    products: list[ProductCard] = Field(default_factory=list)
    blocked: bool = False
    block_reason: str = ""
    model_used: str = ""
    session_id: str = "default"
    run_id: str = ""
    eval_passed: bool | None = None

class ChatRequest(BaseModel):
    """Incoming user chat payload."""

    message: str = Field(min_length=1, max_length=1000)
    session_id: str = Field(default="default", min_length=1, max_length=100)