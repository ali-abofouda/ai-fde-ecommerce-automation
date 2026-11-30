"""Read-only MongoDB access layer scoped strictly to the products catalog."""

from __future__ import annotations

from typing import Any

from pymongo import MongoClient
from pymongo.collection import Collection
from pymongo.server_api import ServerApi

from src.config import settings

_client: MongoClient | None = None


def get_mongo_client() -> MongoClient:
    """Return a lazily initialized MongoClient singleton."""
    global _client
    if _client is None:
        kwargs: dict[str, Any] = {}
        if settings.mongodb_uri.startswith("mongodb+srv://"):
            kwargs["server_api"] = ServerApi("1")
        _client = MongoClient(settings.mongodb_uri, **kwargs)
    return _client


def get_products_collection() -> Collection:
    """Return the products collection handle from the configured database."""
    db = get_mongo_client()[settings.mongodb_db_name]
    return db["products"]


def read_only_find_products(
    query: dict[str, Any],
    limit: int = 10,
    collection: Collection | None = None,
) -> list[dict[str, Any]]:
    """
    Execute a strictly read-only find query on `products`.

    Never exposes `users`, `orders`, or `cart`, and excludes raw base64
    `image_data` bytes so LLM context stays lightweight.
    """
    target = collection if collection is not None else get_products_collection()
    safe_limit = max(1, min(limit, 20))
    projection = {"image_data": 0, "image_content_type": 0}
    return list(target.find(query, projection).limit(safe_limit))