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
    model_used: str = ""