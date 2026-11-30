"""Safe MongoDB filter builders and document formatters for product search."""

from __future__ import annotations

import re
from typing import Any

from src.utils.images import resolve_product_image_url


def case_insensitive_exact(value: str) -> dict[str, str]:
    """Build a safe case-insensitive exact match regex filter."""
    return {"$regex": f"^{re.escape(value.strip())}$", "$options": "i"}


def case_insensitive_contains(value: str) -> dict[str, str]:
    """Build a safe case-insensitive substring match regex filter."""
    return {"$regex": re.escape(value.strip()), "$options": "i"}


def build_product_query(
    *,
    category: str | None = None,
    min_price: int | None = None,
    max_price: int | None = None,
    color: str | None = None,
    size: str | None = None,
    keyword: str | None = None,
) -> dict[str, Any]:
    """Construct a safe read-only MongoDB query dictionary from structured search filters."""
    query: dict[str, Any] = {}

    if category and category.strip():
        query["category"] = case_insensitive_exact(category)

    if min_price is not None or max_price is not None:
        price_filter: dict[str, int] = {}
        if min_price is not None:
            price_filter["$gte"] = max(0, int(min_price))
        if max_price is not None:
            price_filter["$lte"] = max(0, int(max_price))
        query["price"] = price_filter

    if color and color.strip():
        query["color"] = case_insensitive_contains(color)

    if size and size.strip():
        query["size"] = case_insensitive_exact(size)

    if keyword and keyword.strip():
        pattern = case_insensitive_contains(keyword)
        query["$or"] = [{"name": pattern}, {"description": pattern}]

    return query


def format_product_document(doc: dict[str, Any]) -> dict[str, Any]:
    """Normalize a raw MongoDB product document into a clean JSON-serializable dict."""
    product_id = str(doc["_id"]) if "_id" in doc else str(doc.get("id", ""))
    formatted = {
        "id": product_id,
        "name": doc.get("name", ""),
        "description": doc.get("description", ""),
        "price": int(doc.get("price", 0)),
        "category": str(doc.get("category", "")).lower(),
        "size": list(doc.get("size") or []),
        "color": list(doc.get("color") or []),
        "image": resolve_product_image_url({**doc, "id": product_id}),
    }
    return formatted