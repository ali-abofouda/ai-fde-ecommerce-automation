"""Read-only MongoDB access layer scoped strictly to the products catalog."""

from __future__ import annotations

from typing import Any

from langsmith import traceable
from pymongo import MongoClient
from pymongo.collection import Collection
from pymongo.server_api import ServerApi

from src.config import settings

_client: MongoClient | None = None


def _ensure_reliable_srv_dns() -> None:
    """Append public DNS fallbacks so intermittent ISP SRV timeouts do not break Atlas lookup."""
    try:
        import dns.resolver

        resolver = dns.resolver.get_default_resolver()
        for fallback_ns in ("8.8.8.8", "1.1.1.1"):
            if fallback_ns not in resolver.nameservers:
                resolver.nameservers.append(fallback_ns)
    except Exception:
        pass


def get_mongo_client() -> MongoClient:
    """Return a lazily initialized MongoClient singleton."""
    global _client
    if _client is None:
        kwargs: dict[str, Any] = {}
        if settings.mongodb_uri.startswith("mongodb+srv://"):
            _ensure_reliable_srv_dns()
            kwargs["server_api"] = ServerApi("1")
        _client = MongoClient(settings.mongodb_uri, **kwargs)
    return _client


def get_products_collection() -> Collection:
    """Return the products collection handle from the configured database."""
    db = get_mongo_client()[settings.mongodb_db_name]
    return db["products"]


@traceable(
    run_type="retriever",
    name="mongodb_products_find",
    process_inputs=lambda inputs: {"query": inputs.get("query"), "limit": inputs.get("limit")},
)
def _execute_products_find(
    target: Collection,
    query: dict[str, Any],
    projection: dict[str, int],
    limit: int,
) -> list[dict[str, Any]]:
    return list(target.find(query, projection).limit(limit))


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
    if collection is None:
        return _execute_products_find(target, query, projection, safe_limit)
    return list(target.find(query, projection).limit(safe_limit))