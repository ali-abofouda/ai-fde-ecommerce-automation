"""Helpers for resolving product image URLs without exposing raw base64 blobs."""

from __future__ import annotations

from typing import Any


def resolve_product_image_url(document: dict[str, Any]) -> str:
    """Return a clean image URL or relative legacy endpoint for a product document."""
    existing = document.get("image")
    if isinstance(existing, str) and existing.startswith(("http://", "https://", "/products/")):
        return existing
    product_id = document.get("id") or (str(document["_id"]) if "_id" in document else "")
    if product_id:
        return f"/products/{product_id}/image"
    return ""