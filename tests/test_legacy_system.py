"""Offline verification tests for the LUXE legacy e-commerce baseline."""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

LEGACY_DIR = Path(__file__).resolve().parent.parent / "legacy_system"


class _InsertOneResult:
    def __init__(self, inserted_id: ObjectId) -> None:
        self.inserted_id = inserted_id


class _InsertManyResult:
    def __init__(self, inserted_ids: list[ObjectId]) -> None:
        self.inserted_ids = inserted_ids


class _UpdateResult:
    def __init__(self, matched_count: int, modified_count: int) -> None:
        self.matched_count = matched_count
        self.modified_count = modified_count


class _DeleteResult:
    def __init__(self, deleted_count: int) -> None:
        self.deleted_count = deleted_count


class _FakeCursor:
    def __init__(self, docs: list[dict[str, Any]], projection: dict[str, int] | None = None) -> None:
        self._docs = docs
        self._projection = projection

    def sort(self, field: str, direction: int) -> "_FakeCursor":
        self._docs.sort(key=lambda d: d.get(field, ""), reverse=(direction < 0))
        return self

    def __iter__(self):
        for doc in self._docs:
            yield _apply_projection(doc, self._projection)


def _apply_projection(doc: dict[str, Any], projection: dict[str, int] | None) -> dict[str, Any]:
    copied = dict(doc)
    if projection and projection.get("_id") == 0:
        copied.pop("_id", None)
    return copied


def _matches_condition(value: Any, condition: Any) -> bool:
    if isinstance(condition, dict):
        if "$regex" in condition:
            flags = re.IGNORECASE if "i" in condition.get("$options", "") else 0
            return isinstance(value, str) and bool(re.search(condition["$regex"], value, flags))
        if "$gte" in condition and (value is None or value < condition["$gte"]):
            return False
        if "$lte" in condition and (value is None or value > condition["$lte"]):
            return False
        return True
    return value == condition


def _matches_query(doc: dict[str, Any], query: dict[str, Any]) -> bool:
    for key, condition in query.items():
        if key == "$or":
            if not any(_matches_query(doc, clause) for clause in condition):
                return False
        elif not _matches_condition(doc.get(key), condition):
            return False
    return True


class FakeCollection:
    """Minimal in-memory PyMongo collection double for offline tests."""

    def __init__(self) -> None:
        self.docs: list[dict[str, Any]] = []

    def create_index(self, field: str, unique: bool = False) -> None:
        return None

    def find_one(
        self, query: dict[str, Any], projection: dict[str, int] | None = None
    ) -> dict[str, Any] | None:
        for doc in self.docs:
            if _matches_query(doc, query):
                return _apply_projection(doc, projection)
        return None

    def find(
        self, query: dict[str, Any] | None = None, projection: dict[str, int] | None = None
    ) -> _FakeCursor:
        q = query or {}
        matched = [dict(d) for d in self.docs if _matches_query(d, q)]
        return _FakeCursor(matched, projection)

    def insert_one(self, doc: dict[str, Any]) -> _InsertOneResult:
        stored = dict(doc)
        stored.setdefault("_id", ObjectId())
        self.docs.append(stored)
        return _InsertOneResult(stored["_id"])

    def insert_many(self, docs: list[dict[str, Any]]) -> _InsertManyResult:
        ids = [self.insert_one(d).inserted_id for d in docs]
        return _InsertManyResult(ids)

    def update_one(self, query: dict[str, Any], update: dict[str, Any]) -> _UpdateResult:
        for doc in self.docs:
            if _matches_query(doc, query):
                for field, value in update.get("$set", {}).items():
                    doc[field] = value
                for field, delta in update.get("$inc", {}).items():
                    doc[field] = doc.get(field, 0) + delta
                return _UpdateResult(1, 1)
        return _UpdateResult(0, 0)

    def delete_one(self, query: dict[str, Any]) -> _DeleteResult:
        for idx, doc in enumerate(self.docs):
            if _matches_query(doc, query):
                self.docs.pop(idx)
                return _DeleteResult(1)
        return _DeleteResult(0)

    def delete_many(self, query: dict[str, Any]) -> _DeleteResult:
        before = len(self.docs)
        self.docs = [d for d in self.docs if not _matches_query(d, query)]
        return _DeleteResult(before - len(self.docs))


@pytest.fixture()
def legacy_client(monkeypatch: pytest.MonkeyPatch):
    """Mount the legacy FastAPI app with isolated in-memory MongoDB fakes."""
    monkeypatch.chdir(LEGACY_DIR)
    if str(LEGACY_DIR) not in sys.path:
        sys.path.insert(0, str(LEGACY_DIR))

    import backend.auth as auth_mod
    import backend.database as db_mod
    import backend.routes.auth as auth_routes
    import backend.routes.cart as cart_routes
    import backend.routes.google_auth as google_auth_routes
    import backend.routes.orders as orders_routes
    import backend.routes.products as products_routes
    import backend.routes.products_bulk as products_bulk_routes
    import backend.routes.profile as profile_routes
    import main as legacy_main

    fake_users = FakeCollection()
    fake_products = FakeCollection()
    fake_orders = FakeCollection()
    fake_cart = FakeCollection()

    monkeypatch.setattr(db_mod, "ensure_indexes", lambda: None)
    monkeypatch.setattr(legacy_main, "ensure_indexes", lambda: None)

    for target in (db_mod, auth_mod, auth_routes, google_auth_routes, profile_routes):
        if hasattr(target, "users_collection"):
            monkeypatch.setattr(target, "users_collection", fake_users)
    for target in (db_mod, products_routes, products_bulk_routes):
        if hasattr(target, "products_collection"):
            monkeypatch.setattr(target, "products_collection", fake_products)
    for target in (db_mod, cart_routes, profile_routes):
        if hasattr(target, "cart_collection"):
            monkeypatch.setattr(target, "cart_collection", fake_cart)
    for target in (db_mod, orders_routes):
        if hasattr(target, "orders_collection"):
            monkeypatch.setattr(target, "orders_collection", fake_orders)

    with TestClient(legacy_main.app) as client:
        yield client, {
            "users": fake_users,
            "products": fake_products,
            "orders": fake_orders,
            "cart": fake_cart,
        }


def test_config_and_storefront_root(legacy_client) -> None:
    client, _ = legacy_client
    cfg = client.get("/config")
    assert cfg.status_code == 200
    assert cfg.json() == {"ingestion_base_url": ""}

    home = client.get("/")
    assert home.status_code == 200
    assert "text/html" in home.headers["content-type"]


def test_auth_admin_gating_and_product_filters(legacy_client) -> None:
    client, collections = legacy_client

    reg = client.post(
        "/auth/register",
        json={"username": "shopper1", "email": "shopper@example.com", "password": "secret123"},
    )
    assert reg.status_code == 200

    login = client.post(
        "/auth/login",
        json={"identifier": "shopper@example.com", "password": "secret123"},
    )
    assert login.status_code == 200
    assert client.get("/auth/is-admin", params={"email": "shopper@example.com"}).json() == {"is_admin": False}

    # Non-admin bulk upload attempt must be rejected
    blocked = client.post(
        "/products/bulk",
        headers={"X-User-Email": "shopper@example.com"},
        json=[],
    )
    assert blocked.status_code == 403

    # Seed admin user and add products
    collections["users"].insert_one({"username": "admin", "email": "admin@luxe.com", "is_admin": True})
    added = client.post(
        "/products/bulk",
        headers={"X-User-Email": "admin@luxe.com"},
        json=[
            {
                "name": "Classic Denim Jeans",
                "description": "Slim fit blue denim",
                "price": 1499,
                "category": "men",
                "size": ["M", "L"],
                "color": ["Blue"],
                "image": "https://example.com/jeans.jpg",
            },
            {
                "name": "Silk Kurti",
                "description": "Festive embroidered kurti",
                "price": 2200,
                "category": "women",
                "size": ["S", "M"],
                "color": ["Red"],
                "image": "https://example.com/kurti.jpg",
            },
        ],
    )
    assert added.status_code == 200

    filtered = client.get("/products", params={"category": "men", "max_price": 1500})
    assert filtered.status_code == 200
    items = filtered.json()
    assert len(items) == 1
    assert items[0]["name"] == "Classic Denim Jeans"


def test_cart_and_order_checkout_flow(legacy_client) -> None:
    client, _ = legacy_client

    assert client.post(
        "/cart/add",
        json={"user_email": "guest@luxe.com", "product_name": "Classic Denim Jeans", "quantity": 1},
    ).status_code == 200
    assert client.post(
        "/cart/add",
        json={"user_email": "guest@luxe.com", "product_name": "Classic Denim Jeans", "quantity": 2},
    ).status_code == 200

    cart = client.get("/cart/guest@luxe.com").json()
    assert len(cart) == 1
    assert cart[0]["quantity"] == 3

    order = client.post(
        "/orders",
        json={
            "user_email": "guest@luxe.com",
            "product_name": "Classic Denim Jeans",
            "quantity": 3,
            "price": 1499,
        },
    )
    assert order.status_code == 200

    history = client.get("/orders/guest@luxe.com").json()
    assert len(history) == 1
    assert history[0]["quantity"] == 3

    cleared = client.delete("/cart/guest@luxe.com")
    assert cleared.status_code == 200
    assert client.get("/cart/guest@luxe.com").json() == []
